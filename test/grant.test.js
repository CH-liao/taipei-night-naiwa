import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHmac,randomBytes} from 'node:crypto'
import {DatabaseSync,StatementSync} from 'node:sqlite'
import {setTimeout as wait} from 'node:timers/promises'
import WebSocket from 'ws'
import {accounts} from '../profiles.js'
import {multiplayer} from '../network.js'
import {World} from '../sim.js'
import {throwCount} from '../public/rules.js'
import {unpack} from '../public/sync.js'

// Match c4dd8a71's signed format without using a real account or a production key.
const secret=randomBytes(32).toString('hex')
const sign=(key,body)=>createHmac('sha256',secret).update(key+'.'+body).digest('base64url')
function legacy(key,extra={}){
  const old={money:52,armor:31,helmet:13,inventory:[{ammo:0,reserve:0},null,{ammo:0,reserve:4}],
    weapon:2,garage:['sport','apex'],mods:{sport:2},styles:{apex:41},completed:7,
    job:{kind:0,index:1,until:Date.now()+90000,bonus:true},rev:42,...extra}
  const body=Buffer.from(JSON.stringify(old)).toString('base64url')
  return body+'.'+sign(key,body)
}
function inspect(key,receipt){
  const [body,tag]=receipt.split('.')
  assert.equal(tag,sign(key,body))
  return JSON.parse(Buffer.from(body,'base64url'))
}
function full(p,money=1_000_000){
  assert.equal(p.money,money)
  assert.deepEqual(p.inventory.map(slot=>[slot.ammo,slot.reserve]),[
    [0,0],[0,0],[12,720],[30,1800],[6,360],[25,1500],[5,300],[1,29],[1,29]
  ])
}
function restored(lease){
  const w=new World(),p=w.add('p','test')
  lease.restore(p)
  return {w,p}
}
async function memory(t){
  const db=await accounts({secret,file:':memory:'})
  t.after(db.close)
  return db
}

test('an old database is granted once at admission, retaining progress across store reopen and a stale receipt',async t=>{
  const key='fixture',old=legacy(key)
  const file='file:starter-'+randomBytes(16).toString('hex')+'?mode=memory&cache=shared'
  const sqlite=new DatabaseSync(file)
  sqlite.exec('CREATE TABLE profiles(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  sqlite.prepare('INSERT INTO profiles VALUES(?,?)').run(key,old)
  let db=await accounts({file,secret})
  t.after(()=>{db.close();sqlite.close()})
  const lease=await db.open(key,legacy(key,{money:4_000_000}))
  assert.equal(lease.starterGrant,true)
  assert.equal(lease.rev,43)
  const original=inspect(key,old),granted=inspect(key,lease.initialReceipt)
  assert.equal(sqlite.prepare('SELECT value FROM profiles WHERE id=?').get(key).value,lease.initialReceipt)
  full(granted)
  assert.equal(granted.starterClaimed,true)
  const {w,p}=restored(lease)
  full(p)
  for(const field of ['armor','helmet','weapon','garage','mods','styles','completed','job']){
    assert.deepEqual(p[field],original[field])
    assert.deepEqual(granted[field],original[field])
  }
  // No regular save has run. The grant must already be durable.
  db.close()
  db=await accounts({file,secret})
  const next=await db.open(key,old)
  assert.equal(next.initialReceipt,lease.initialReceipt)
  assert.equal(next.starterGrant,false)
  next.restore(p)
  Object.assign(p,{x:31,z:-12.5,protect:0})
  w.act(p.id,'buy','armor')
  assert.equal(p.money,999820)
  w.act(p.id,'drop')
  assert.equal(p.inventory[2],null)
  w.act(p.id,'equip',8)
  w.input(p.id,{fire:true,pitch:.2})
  w.step(1/30)
  assert.equal(throwCount(p,8),29)
  w.act(p.id,'equip',5)
  w.hurt(p,200,null,0)
  assert.equal(p.hp,0)
  assert.equal(p.inventory[5],null)
  const current=await next.save(w.disconnect(p.id),true)
  assert.equal(inspect(key,current).starterClaimed,true)
  db.close()
  db=await accounts({file,secret})
  for(const [store,backup] of [[db,old],[await memory(t),current]]){
    const other=await store.open(key,backup)
    assert.equal(other.starterGrant,false)
    const {p:q}=restored(other)
    assert.equal(q.money,999820)
    assert.equal(q.inventory[2],null)
    assert.equal(q.inventory[5],null)
    assert.equal(throwCount(q,8),29)
    assert.deepEqual([q.weapon,q.armor,q.helmet],[0,0,0])
    await other.release()
  }
})

test('signed legacy fallback preserves excess cash and equipped items, then a stale backup cannot reissue',async t=>{
  const db=await memory(t)
  const key='backup',old=legacy(key,{money:2_350_000,weapon:8,
    inventory:[null,null,null,null,null,null,null,null,{ammo:1,reserve:5}]})
  const owner=await db.open(key,old)
  assert.equal(owner.starterGrant,true)
  const {p}=restored(owner)
  full(p,2_350_000)
  assert.equal(p.weapon,8)
  p.money=0;p.inventory[8]=null;p.weapon=0
  await owner.save(p,true)
  const lease=await db.open(key,old)
  assert.equal(lease.starterGrant,false)
  const {p:q}=restored(lease)
  assert.equal(q.money,0)
  assert.equal(q.inventory[8],null)
  await lease.release()
})

test('new characters are already marked at creation, before a tick or manual save',async t=>{
  const db=await memory(t),key='fresh'
  const first=await db.open(key,legacy('other'))
  assert.equal(first.starterGrant,false)
  const body=inspect(key,first.initialReceipt)
  full(body)
  assert.equal(body.starterClaimed,true)
  assert.equal(body.rev,1)
  await first.release()
  const again=await db.open(key,legacy(key))
  assert.equal(again.initialReceipt,first.initialReceipt)
  assert.equal(again.starterGrant,false)
  assert.equal(restored(again).p.weapon,0)
  await again.release()
})

test('transient errors before and after commit retry exactly the same signed grant under one lease',async t=>{
  const db=await memory(t),key='retry',attempts=[]
  const run=StatementSync.prototype.run
  t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]!==key)return run.apply(this,args)
    attempts.push(args[1])
    if(attempts.length===1)throw Error('temporary write failure')
    const result=run.apply(this,args)
    if(attempts.length===2)throw Error('temporary acknowledgement failure')
    return result
  })
  const old=legacy(key)
  const [a,b]=await Promise.all([db.open(key,old),db.open(key,old)])
  assert.equal(b,null)
  assert.equal(a.starterGrant,true)
  assert.equal(attempts.length,3)
  assert.deepEqual([...new Set(attempts)],[a.initialReceipt])
  assert.equal(a.rev,43)
  await a.release()
  const next=await db.open(key,old)
  assert.equal(next.rev,43)
  assert.equal(next.starterGrant,false)
  await next.release()
})

test('a superseded writer cannot replace the committed marker or roll back the newer save',async t=>{
  const db=await memory(t),key='writer',old=legacy(key)
  const first=await db.open(key,old)
  const {p}=restored(first)
  const pending=first.save(p)
  await first.release()
  await assert.rejects(pending,/lease expired/)
  const second=await db.open(key,old)
  assert.equal(second.starterGrant,false)
  p.money=32
  const latest=await second.save(p,true)
  const final=await db.open(key,old)
  assert.equal(final.initialReceipt,latest)
  assert.equal(restored(final).p.money,32)
  await final.release()
})

async function until(label,check){
  const end=performance.now()+5000
  while(!check()){
    if(performance.now()>end)assert.fail('Timed out waiting for '+label)
    await wait(10)
  }
}

test('WS · no grant before admission and durable write, one notification and immediate backup, no replay in another tab or room',async t=>{
  const file='file:grant-ws-'+randomBytes(16).toString('hex')+'?mode=memory&cache=shared'
  const db=await accounts({file,secret})
  const sqlite=new DatabaseSync(file)
  const server=createServer(),clients=[]
  multiplayer(server,db)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    for(const c of clients)c.ws.terminate()
    await new Promise(resolve=>server.close(resolve))
    sqlite.close()
    db.close()
  })
  const port=server.address().port
  const cookie=x=>'tn-player-'+port+'='+x.repeat(48)
  const key=db.cookie({headers:{cookie:cookie('b')},socket:{localPort:port}})
  const old=legacy(key)
  sqlite.prepare('INSERT INTO profiles VALUES(?,?)').run(key,old)
  const stored=()=>sqlite.prepare('SELECT value FROM profiles WHERE id=?').get(key).value
  async function enter(identity,code,resume){
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/play',{headers:{Cookie:cookie(identity)}})
    const c={ws,state:{},packets:[],maxPlayers:0,me:()=>c.state.players?.get(c.id),
      send:m=>ws.send(JSON.stringify(m)),act:(action,value)=>c.send({type:'act',action,value})}
    clients.push(c)
    ws.on('message',data=>{
      const msg=JSON.parse(data)
      c.packets.push(msg.type)
      if(msg.type==='welcome')Object.assign(c,msg)
      if(msg.type==='receipt')c.firstReceipt??=msg.receipt
      if(msg.type==='error')c.error=msg.message
      if(msg.type==='left')c.left=true
      if(msg.type==='frame'){
        unpack(msg,c.state)
        c.maxPlayers=Math.max(c.maxPlayers,c.state.players.size)
        c.locked=msg.locked
      }
    })
    await once(ws,'open')
    c.send({type:'join',name:'同名',mode:code?'join':'create',code,resume,profile:true,
      receipt:old,starterClaimed:false,starterGrant:true})
    await until('first frame or rejection',()=>c.me()||c.error)
    return c
  }
  const leave=async c=>{c.send({type:'quit'});await until('quit acknowledgement',()=>c.left)}
  const host=await enter('a')
  assert.equal(host.profile,true)
  assert.equal(host.starterGrant,undefined)
  assert.deepEqual(host.packets.slice(0,2),['welcome','receipt'])
  assert.deepEqual((await enter('b','NO-CODE')).packets,['error'])
  host.act('lockRoom',true)
  await until('locked room',()=>host.locked)
  assert.deepEqual((await enter('b',host.code)).packets,['error'])
  assert.equal(stored(),old)
  host.act('lockRoom',false)
  await until('unlocked room',()=>!host.locked)
  let attempts=0
  const run=StatementSync.prototype.run
  const block=t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]===key){
      attempts++
      throw Error('simulated unavailable storage')
    }
    return run.apply(this,args)
  })
  const denied=await enter('b',host.code)
  assert.deepEqual(denied.packets,['error'])
  assert.match(denied.error,/存檔/)
  assert.equal(attempts,3)
  assert.equal(stored(),old)
  assert.equal(host.maxPlayers,1)
  block.mock.restore()
  const others=await Promise.all([...('cdef123')].map(id=>enter(id,host.code)))
  await until('full room',()=>host.state.players.size===8)
  assert.match((await enter('b',host.code)).error,/已滿/)
  assert.equal(stored(),old)
  await Promise.all(others.map(leave))
  await until('empty seats',()=>host.state.players.size===1)
  const owner=await enter('b',host.code)
  assert.equal(owner.profile,true)
  assert.equal(owner.starterGrant,true)
  assert.deepEqual(owner.packets.slice(0,2),['welcome','receipt'])
  const first=inspect(key,owner.firstReceipt)
  assert.equal(first.starterClaimed,true)
  assert.equal(first.rev,43)
  full(first)
  full(owner.me())
  assert.equal(owner.me().weapon,2)
  assert.equal(inspect(key,stored()).starterClaimed,true)
  const guest=await enter('b',host.code)
  assert.equal(guest.profile,false)
  assert.equal(guest.starterGrant,undefined)
  assert.equal(guest.firstReceipt,undefined)
  owner.act('equip',6);owner.act('drop')
  owner.act('equip',8)
  owner.send({type:'input',fire:true,pitch:.2,yaw:0})
  owner.send({type:'input'})
  await until('weapon use',()=>owner.me().inventory[6]===null&&throwCount(owner.me(),8)===29)
  owner.ws.terminate()
  await until('owner disconnected',()=>!host.state.players.has(owner.id))
  const resumed=await enter('b',host.code,owner.resume)
  assert.equal(resumed.id,owner.id)
  assert.equal(resumed.profile,true)
  assert.equal(resumed.starterGrant,undefined)
  assert.equal(throwCount(resumed.me(),8),29)
  assert.equal(resumed.me().inventory[6],null)
  await leave(resumed)
  // The lease is free but a guest can only resume the guest, even with a cookie.
  guest.ws.terminate()
  await until('guest disconnected',()=>!host.state.players.has(guest.id))
  const resumedGuest=await enter('b',host.code,guest.resume)
  assert.equal(resumedGuest.id,guest.id)
  assert.equal(resumedGuest.profile,false)
  assert.equal(resumedGuest.starterGrant,undefined)
  assert.equal(resumedGuest.firstReceipt,undefined)
  const changed=await enter('b')
  assert.equal(changed.profile,true)
  assert.notEqual(changed.code,host.code)
  assert.equal(changed.starterGrant,undefined)
  assert.equal(changed.me().inventory[6],null)
  assert.equal(throwCount(changed.me(),8),29)
  assert.equal(inspect(key,changed.firstReceipt).starterClaimed,true)
  await leave(changed);await leave(resumedGuest);await leave(host)
})
