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
import {starterKit} from '../tools/starter.js'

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
  assert.deepEqual(p.inventory.map(slot=>[slot.ammo,slot.reserve]),starterKit)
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
  w.act(p.id,'drop')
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

test('O to P expansion is committed once, preserves nine existing ids and survives a rollback write and stale browser backups',async t=>{
  const key='migration',file='file:arsenal-'+randomBytes(16).toString('hex')+'?mode=memory&cache=shared'
  const sqlite=new DatabaseSync(file)
  sqlite.exec('CREATE TABLE profiles(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const put=sqlite.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?)')
  const read=()=>sqlite.prepare('SELECT value FROM profiles WHERE id=?').get(key).value
  const inventory=[{ammo:0,reserve:0},null,{ammo:0,reserve:1},null,null,null,{ammo:5,reserve:37},{ammo:1,reserve:2},null]
  const old=legacy(key,{starterClaimed:true,inventory,weapon:7,money:0})
  put.run(key,old)
  let db=await accounts({file,secret})
  t.after(()=>{db.close();sqlite.close()})
  const run=StatementSync.prototype.run
  const fail=t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]===key)throw Error('unavailable')
    return run.apply(this,args)
  })
  await assert.rejects(db.open(key),/unavailable/)
  assert.equal(fail.mock.calls.filter(call=>call.arguments[0]===key).length,3)
  assert.equal(read(),old)
  fail.mock.restore()
  const [a,guest]=await Promise.all([db.open(key),db.open(key,old)])
  assert.equal(guest,null)
  assert.ok(a.arsenalGrant&&!a.starterGrant)
  assert.equal(a.initialReceipt,read())
  assert.equal(a.rev,43)
  const data=inspect(key,read())
  assert.equal(data.arsenalVersion,1)
  assert.equal(data.money,0)
  assert.equal(data.weapon,7)
  assert.deepEqual(data.inventory.slice(0,9),inventory)
  assert.deepEqual(data.inventory.slice(9).map(i=>[i.ammo,i.reserve]),starterKit.slice(9))
  const {w,p}=restored(a)
  assert.equal(p.slots[7],7)
  for(const k of [9,12,13,14,16,18,21,23])w.act(p.id,'equip',k)
  assert.deepEqual(p.slots,[9,12,13,14,16,18,21,23])
  p.inventory[23]={ammo:0,reserve:29}
  p.inventory[19]={ammo:210,reserve:5790}
  p.inventory[20]=null
  p.heat=.81;p.overheat=true;p.spin=.26
  const paid=await a.save(p,true)
  assert.ok(paid.length<1700)
  db.close()
  db=await accounts({file,secret})
  const next=await db.open(key,old)
  assert.ok(!next.starterGrant&&!next.arsenalGrant)
  const q=restored(next).p
  assert.deepEqual(q.slots,p.slots)
  assert.deepEqual([q.weapon,throwCount(q,23),q.inventory[20],q.inventory[19]],[23,29,null,p.inventory[19]])
  assert.deepEqual([q.heat,q.overheat,q.spin,q.sling,q.holster],[.81,true,0,p.sling,p.holster])
  const revision=next.rev
  await next.release()
  // Match an O server rewriting only known fields after a rollback.
  put.run(key,legacy(key,{rev:revision+1,starterClaimed:true,inventory,weapon:6,money:93,completed:81}))
  const reup=await db.open(key,a.initialReceipt)
  const r=restored(reup).p
  assert.equal(reup.rev,revision+2)
  assert.ok(!reup.arsenalGrant&&!reup.starterGrant)
  assert.deepEqual([r.weapon,r.slots[5],r.money,r.completed],[6,6,93,81])
  assert.deepEqual(r.inventory.slice(0,9),inventory)
  assert.deepEqual([r.slots[6],r.slots[7],r.inventory[19],r.inventory[20],throwCount(r,23)],[21,23,p.inventory[19],null,29])
  await reup.release()
  // A restored older database row must not supersede the newer server copy.
  put.run(key,old)
  const kept=await db.open(key,a.initialReceipt)
  assert.equal(kept.rev,reup.rev)
  assert.equal(restored(kept).p.money,93)
  assert.equal(restored(kept).p.inventory[20],null)
  await kept.release()
  put.run(key,legacy(key,{rev:kept.rev+1,inventory,money:12}))
  const bothStripped=await db.open(key,old)
  assert.ok(!bothStripped.arsenalGrant&&!bothStripped.starterGrant)
  assert.equal(restored(bothStripped).p.money,12)
  assert.equal(restored(bothStripped).p.inventory[20],null)
  await bothStripped.release()
})

test('the largest ordinary 24-slot signed receipt fits a reconnect and restores all empty and dropped slots',async t=>{
  const key='big',db=await memory(t),a=await db.open(key)
  const {p}=restored(a)
  const garage=['sport','rally','gt','nova','viper','apex']
  Object.assign(p,{money:Number.MAX_SAFE_INTEGER,garage,styles:Object.fromEntries(garage.map(k=>[k,47])),
    mods:Object.fromEntries(garage.map(k=>[k,2])),armor:100,helmet:50,holster:12,sling:18,
    completed:9999999,job:{kind:10,index:2,until:Date.now()+90000,bonus:true},
    slots:[10,12,13,14,16,18,21,23],weapon:23,heat:.8765432199999999,overheat:true})
  const receipt=await a.save(p)
  assert.ok(receipt.length<=1700)
  const join={type:'join',mode:'join',sync:3,release:'a'.repeat(16),recovery:false,look:23,outfit:2,name:'🐸'.repeat(12),code:'ABCDEF',resume:'x'.repeat(32),receipt,profile:true}
  assert.ok(Buffer.byteLength(JSON.stringify(join))<=2048)
  p.inventory[20]=null;p.inventory[23]=null;p.inventory[21]={ammo:0,reserve:0}
  p.weapon=21;p.slots[7]=99
  const updated=await a.save(p,true)
  const again=await (await memory(t)).open(key,updated)
  assert.equal(again.arsenalGrant,false)
  const q=restored(again).p
  assert.deepEqual(q.inventory,p.inventory)
  assert.deepEqual(q.slots,[10,12,13,14,16,18,21,8])
  assert.equal(q.loaded,false)
  await again.release()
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
  async function enter(identity,code,resume,backup=old){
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
      receipt:backup,starterClaimed:false,starterGrant:true,arsenalGrant:true,sync:identity==='9'?3:undefined})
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
  await leave(changed);await leave(resumedGuest)
  const modernKey=db.cookie({headers:{cookie:cookie('9')},socket:{localPort:port}})
  const signed=legacy(modernKey,{starterClaimed:true,money:42,weapon:2})
  sqlite.prepare('INSERT INTO profiles VALUES(?,?)').run(modernKey,signed)
  const modern=await enter('9',host.code,undefined,signed)
  assert.deepEqual(modern.packets.slice(0,2),['welcome','receipt'])
  assert.equal(modern.sync,3)
  assert.equal(modern.arsenalGrant,true)
  assert.equal(modern.starterGrant,undefined)
  const expanded=inspect(modernKey,modern.firstReceipt)
  assert.equal(expanded.rev,43)
  assert.equal(expanded.arsenalVersion,1)
  assert.equal(expanded.money,42)
  assert.deepEqual(expanded.inventory[2],{ammo:0,reserve:4})
  assert.deepEqual(expanded.inventory[19],{ammo:300,reserve:6000})
  const parallel=await enter('9',host.code,undefined,signed)
  assert.equal(parallel.profile,false)
  assert.equal(parallel.arsenalGrant,undefined)
  assert.equal(parallel.firstReceipt,undefined)
  await leave(parallel)
  modern.act('equip',20);modern.act('drop')
  modern.act('equip',22)
  modern.send({type:'input',fire:true,pitch:.2,yaw:0})
  modern.send({type:'input'})
  await until('new weapon dropped; smoke used',()=>[modern,host].every(peer=>{
    const p=peer.state.players.get(modern.id)
    return p&&p.inventory[20]===null&&throwCount(p,22)===29
  }))
  modern.ws.terminate()
  await until('v3 detaches',()=>!host.state.players.has(modern.id))
  const v3=await enter('9',host.code,modern.resume,signed)
  assert.equal(v3.arsenalGrant,undefined)
  assert.equal(v3.me().inventory[20],null)
  assert.equal(throwCount(v3.me(),22),29)
  assert.equal(v3.me().slots[7],22)
  await leave(v3)
  const after=await enter('9',undefined,undefined,signed)
  assert.equal(after.arsenalGrant,undefined)
  assert.equal(after.me().inventory[20],null)
  assert.equal(throwCount(after.me(),22),29)
  assert.equal(after.me().money,42)
  assert.deepEqual(after.me().inventory[2],{ammo:0,reserve:4})
  await leave(after);await leave(host)
})
