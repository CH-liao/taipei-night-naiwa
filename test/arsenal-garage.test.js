import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {DatabaseSync,StatementSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {once,on} from 'node:events'
import WebSocket from 'ws'
import {accounts} from '../profiles.js'
import {encodePayload,decodePayload} from '../profile-payload.js'
import {multiplayer} from '../network.js'
import {unpack} from '../public/sync.js'
import {fleetPrices,roadSpecs,carPrices} from '../public/rules.js'
import {validKit} from '../public/sport-package.js'
import {starterKit} from '../tools/starter.js'

const secret=randomBytes(32).toString('hex')
const key='integration'
const full=()=>starterKit.map(([ammo,reserve])=>({ammo,reserve}))
function signed(data,id=key){
  const body=encodePayload(data)
  return body+'.'+createHmac('sha256',secret).update(id+'.'+body).digest('base64url')
}
function inspect(receipt,id=key){
  const body=decodePayload(receipt.split('.')[0])
  assert.equal(signed(body,id),receipt)
  return body
}
function player(lease){
  const p={}
  lease.restore(p)
  return p
}
function fleet(){
  const garage=Object.keys(fleetPrices).reverse(),mods={},styles={},kits={}
  assert.equal(garage.length,60)
  for(const [i,k] of garage.entries()){
    if(roadSpecs[k])mods[k]=i%2+1
    if(carPrices[k]){
      styles[k]=47-i%7
      kits[k]=130558-i*4-(k==='nova'?4096:0)
      assert.ok(validKit(kits[k],k))
    }else if(roadSpecs[k]?.color)styles[k]=i%6
  }
  assert.equal(Object.keys(kits).length,6)
  return {garage,mods,styles,kits,completed:823765,job:{kind:19,index:3,until:Date.now()+85000,bonus:true}}
}
function verifyGarage(p,expected){
  for(const k of ['garage','mods','styles','kits','completed','job'])assert.deepEqual(p[k],expected[k],k)
}
async function storage(t){
  const file='file:garage-'+randomBytes(16).toString('hex')+'?mode=memory&cache=shared'
  const sql=new DatabaseSync(file)
  let db=await accounts({file,secret})
  t.after(()=>{db.close();sql.close()})
  const put=sql.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?)')
  const read=sql.prepare('SELECT value FROM profiles WHERE id=?')
  return {
    set:receipt=>put.run(key,receipt),get:(suffix='')=>read.get(key+suffix)?.value,
    open:backup=>db.open(key,backup),
    async restart(){db.close();db=await accounts({file,secret})}
  }
}

test('compressed 60-title / 24-slot save survives fresh login, partial ammo, failed save retry and receipt-only restore',async t=>{
  const store=await storage(t),lease=await store.open(),p=player(lease)
  assert.equal(lease.arsenalGrant,false)
  assert.equal(p.inventory.length,24)
  assert.deepEqual(p.inventory,full())
  Object.assign(p,fleet(),{money:Number.MAX_SAFE_INTEGER,armor:100,helmet:50,weapon:21,loaded:true,holster:12,sling:18,
    slots:[10,12,13,14,16,18,21,23],heat:.8765432199999999,overheat:true})
  const first=await lease.save(p,true)
  assert.ok(first.startsWith('z1_'))
  verifyGarage(inspect(first),p)
  await store.restart()
  const second=await store.open(first)
  assert.deepEqual(player(second),p)
  p.money-=2197
  p.kits.sport=0
  p.inventory[3]={ammo:23,reserve:1771}
  p.inventory[17]={ammo:0,reserve:9}
  p.inventory[19]={ammo:123,reserve:5823}
  p.inventory[20]=null
  p.inventory[21]={ammo:0,reserve:0}
  p.inventory[23]={ammo:1,reserve:28}
  p.loaded=false
  const run=StatementSync.prototype.run,attempts=[]
  t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]===key){
      attempts.push(args[1])
      if(attempts.length===1)throw Error('unavailable')
    }
    return run.apply(this,args)
  })
  await assert.rejects(second.save(p),/unavailable/)
  assert.equal(store.get(),first)
  const paid=await second.save(p)
  assert.deepEqual(attempts,[paid,paid])
  assert.equal(inspect(paid).rev,inspect(first).rev+1)
  assert.equal(store.get(),paid)
  assert.equal(store.get(':arsenal'),paid)
  assert.equal(await second.save(p,true),paid)
  for(const receipt of [first,paid]){
    const join={type:'join',name:'蛙'.repeat(12),sync:3,mode:'join',code:'ABCDEF',resume:'a'.repeat(32),profile:true,look:23,receipt}
    assert.ok(receipt.length<=1700)
    assert.ok(Buffer.byteLength(JSON.stringify(join))<=2048)
  }
  t.diagnostic('signed bytes, full '+first.length+', used '+paid.length)
  for(const [db,backup] of [[store,first],[await storage(t),paid]]){
    const next=await db.open(backup)
    assert.equal(next.arsenalGrant,false)
    assert.equal(next.initialReceipt,paid)
    assert.deepEqual(player(next),p)
    await next.release()
  }
})

test('fleet-only signed receipt migrates once and survives a fleet rollback, repeated login and stale backup',async t=>{
  const store=await storage(t)
  const old={starterClaimed:true,money:105,armor:51,helmet:22,...fleet(),weapon:5,rev:72,inventory:full().slice(0,9)}
  old.inventory[1]=null
  old.inventory[5]={ammo:0,reserve:19}
  const legacy=signed(old)
  assert.ok(legacy.startsWith('z1_'))
  store.set(legacy)
  const run=StatementSync.prototype.run,attempts=[]
  t.mock.method(StatementSync.prototype,'run',function(...args){
    const result=run.apply(this,args)
    if(args[0]===key&&attempts.push(args[1])===1)throw Error('commit acknowledgement lost')
    return result
  })
  const [a,guest]=await Promise.all([store.open(legacy),store.open(legacy)])
  assert.equal(guest,null)
  assert.deepEqual(attempts,[a.initialReceipt,a.initialReceipt])
  assert.ok(a.arsenalGrant&&!a.starterGrant)
  assert.equal(a.rev,73)
  const p=player(a)
  assert.equal(p.money,105)
  assert.equal(p.weapon,5)
  assert.deepEqual(p.inventory,[...old.inventory,...full().slice(9)])
  verifyGarage(p,old)
  Object.assign(p,{weapon:23,slots:[10,12,13,14,16,18,21,23],sling:18,holster:12,heat:.74,overheat:true})
  p.inventory[19]={ammo:23,reserve:4111}
  p.inventory[20]=null
  p.inventory[23]={ammo:1,reserve:28}
  const paid=await a.save(p,true)
  const previous=inspect(paid)
  // A fleet-only binary reads the same z1_ envelope. Its next save preserves
  // known titles/options, but writes only slots 0..8 and no arsenal marker.
  const rollback={...old,rev:previous.rev+1,money:39,weapon:2,completed:old.completed+1,
    inventory:previous.inventory.slice(0,9),kits:{...previous.kits,gt:0}}
  rollback.inventory[2]={ammo:0,reserve:13}
  store.set(signed(rollback))
  assert.equal(store.get(':arsenal'),paid)
  await store.restart()
  const next=await store.open(a.initialReceipt)
  assert.ok(!next.arsenalGrant&&!next.starterGrant)
  assert.equal(next.rev,rollback.rev+1)
  const q=player(next)
  verifyGarage(q,rollback)
  assert.deepEqual(q.inventory,[...rollback.inventory,...p.inventory.slice(9)])
  assert.deepEqual(q.slots,[10,2,13,14,16,18,21,23])
  for(const k of ['heat','overheat','sling','holster'])assert.equal(q[k],p[k])
  assert.equal(q.money,39)
  const latest=await next.save(q,true)
  store.set(legacy)
  const restored=await store.open(a.initialReceipt)
  assert.equal(restored.initialReceipt,latest)
  assert.ok(!restored.arsenalGrant&&!restored.starterGrant)
  assert.deepEqual(player(restored),q)
  await restored.release()
})

test('loopback WS accepts a compressed fleet backup, grants once, then retains a drop across a stale join',{timeout:5000},async t=>{
  const db=await accounts({file:':memory:',secret})
  const server=createServer(),sockets=multiplayer(server,db)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const port=server.address().port
  const cookie='tn-player-'+port+'='+randomBytes(24).toString('hex')
  const id=db.cookie({headers:{cookie},socket:{localPort:port}})
  const old={...fleet(),starterClaimed:true,money:58,armor:12,helmet:0,job:null,rev:24,weapon:5,inventory:full().slice(0,9)}
  old.inventory[5].reserve=13
  const receipt=signed(old,id)
  assert.ok(receipt.startsWith('z1_'))
  t.after(async()=>{
    for(const peer of sockets.clients)peer.terminate()
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  for(const first of [true,false]){
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/play',{headers:{Cookie:cookie}})
    const state={},packets=[]
    let identity,updated,dropped,done
    try{
      await once(ws,'open')
      const send=m=>ws.send(JSON.stringify(m))
      send({type:'join',name:'試車',mode:'create',profile:true,sync:3,receipt})
      for await(const [raw] of on(ws,'message',{signal:AbortSignal.timeout(3000)})){
        const m=JSON.parse(raw)
        packets.push(m.type)
        assert.ok(!['error','save-error'].includes(m.type),m.message)
        if(m.type==='welcome'){
          assert.ok(m.profile&&m.sync===3)
          assert.equal(!!m.arsenalGrant,first)
          assert.ok(!m.starterGrant)
          identity=m.id
        }
        if(m.type==='receipt'){
          assert.ok(m.receipt.startsWith('z1_')&&m.receipt.length<=1700)
          updated=inspect(m.receipt,id)
          verifyGarage(updated,old)
          assert.equal(updated.inventory.length,24)
          assert.equal(updated.inventory[5].reserve,13)
          if(!first)assert.equal(updated.inventory[20],null)
        }
        if(m.type==='frame'){
          unpack(m,state)
          const p=state.players.get(identity)
          verifyGarage(p,old)
          assert.equal(p.inventory[5].reserve,13)
          if(first&&!dropped){
            assert.deepEqual(p.inventory[20],{ammo:1,reserve:12})
            send({type:'act',action:'equip',value:20})
            send({type:'act',action:'drop'})
            dropped=true
          }else if(!p.inventory[20]&&!done){
            send({type:'quit'})
            done=true
          }
        }
        if(m.type==='left')break
      }
      assert.deepEqual(packets.slice(0,2),['welcome','receipt'])
      assert.equal(updated.inventory[20],null)
      assert.ok(done)
    }finally{ws.terminate()}
  }
})
