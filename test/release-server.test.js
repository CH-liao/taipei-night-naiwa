import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer} from '../network.js'
import {accounts} from '../profiles.js'
import {revisionOfSources,protocol,format} from '../release.js'
import {unpack} from '../public/sync.js'

const release='test-version-001'
const entry={type:'join',mode:'create',name:'新版本',profile:true,sync:protocol,release,recovery:false}
async function local(t,db,options={}){
  const http=createServer(async(req,res)=>{await db.prepare(req,res);res.end()})
  const game=multiplayer(http,db,{release,...options})
  http.listen(0,'127.0.0.1')
  await once(http,'listening')
  const url='ws://127.0.0.1:'+http.address().port+'/play'
  const clients=[]
  t.after(async()=>{
    for(const c of clients)c.socket.terminate()
    await game.drain()
    http.close()
    await db.close?.()
  })
  async function join(overrides={},cookie){
    const socket=new WebSocket(url,{headers:cookie?{Cookie:cookie}:{}})
    const c={events:[],socket,send:msg=>socket.send(JSON.stringify(msg))}
    clients.push(c)
    socket.on('message',raw=>c.events.push(JSON.parse(raw)))
    await once(socket,'open')
    c.send({...entry,...overrides})
    c.until=async type=>{
      const start=performance.now()
      do{
        const found=c.events.find(m=>m.type===type)
        if(found)return found
        await wait(10)
      }while(performance.now()-start<4000)
      assert.fail('Missing '+type+' after '+c.events.slice(0,3).map(m=>m.type+' '+(m.message??'')).join(','))
    }
    return c
  }
  return {game,join,http}
}

test('server release stamp is reproducible and fits the existing join budget',()=>{
  const tag=revisionOfSources()
  assert.match(tag,/^[0-9a-f]{16}$/)
  assert.equal(tag,revisionOfSources())
  const heavy={...entry,mode:'join',name:'🐸'.repeat(12),release:tag,code:'ABCDEF',resume:'a'.repeat(32),
    receipt:'x'.repeat(1700),look:23,outfit:2}
  assert.ok(Buffer.byteLength(JSON.stringify(heavy))<=2048)
})

test('stale bundle, old protocol and changed recovery mode are rejected before opening a writer',async t=>{
  let writes=0
  const {join}=await local(t,{cookie:()=>undefined,open(){writes++}})
  for(const fields of [{release:'old'},{recovery:true},{sync:2}]){
    const c=await join(fields)
    const msg=await c.until('update')
    assert.equal(msg.release,release)
    assert.equal(msg.protocol,3)
    assert.equal(msg.format,format)
    assert.equal(msg.recovery,false)
    assert.ok(!c.events.some(x=>x.type==='welcome'))
  }
  assert.match((await (await join({release:undefined,sync:2})).until('error')).message,/重新整理/)
  assert.match((await (await join()).until('error')).message,/身分/)
  assert.equal(writes,0)
})

test('a signed first visit survives room changes, excludes a concurrent writer, and rejects a lost identity without creating a profile',async t=>{
  const db=await accounts({file:':memory:'})
  const {join,http}=await local(t,db)
  const raw=await new Promise((resolve,reject)=>{
    import('node:http').then(({get})=>get('http://127.0.0.1:'+http.address().port+'/',res=>{
      res.resume()
      resolve(res.headers['set-cookie'])
    }).on('error',reject))
  })
  const cookie=raw.map(v=>v.split(';')[0]).join('; ')
  const first=await join({},cookie)
  assert.equal((await first.until('welcome')).profile,true)
  const msg=await first.until('receipt')
  assert.ok(msg.rev>0)
  const other=await join({},cookie)
  assert.match((await other.until('error')).message,/分頁/)
  first.send({type:'act',action:'equip',value:20})
  first.send({type:'act',action:'drop'})
  first.send({type:'quit'})
  await first.until('left')
  const again=await join({receipt:msg.receipt},cookie)
  assert.equal((await again.until('welcome')).profile,true)
  assert.ok((await again.until('receipt')).rev>msg.rev)
  const frame=await again.until('frame')
  assert.equal(frame.players[0].inventory[20],null)
  const fake=await join({receipt:msg.receipt},'tn-player-'+http.address().port+'='+'e'.repeat(48))
  assert.match((await fake.until('error')).message,/停止寫入/)
  assert.ok(!fake.events.some(m=>m.type==='receipt'||m.type==='welcome'))
})

test('drain waits for a pending profile open and releases it before finishing, without admitting a new member',async t=>{
  const started=Promise.withResolvers(),ready=Promise.withResolvers()
  let released=0
  const {game,join}=await local(t,{cookie:()=>1,canStart:()=>true,
    async open(){started.resolve();await ready.promise;return {async release(){await wait(30);released++}}}})
  const c=await join()
  await started.promise
  const drain=game.drain()
  ready.resolve()
  await drain
  assert.equal(released,1)
  assert.ok(!c.events.some(m=>m.type==='welcome'))
})

test('on update the final receipt is confirmed before left, even when a release must retry',async t=>{
  const gate=Promise.withResolvers()
  let attempts=0,finalMoney
  const profile={key:2,rev:3,initialReceipt:'old',restore(p){p.money=3919},
    async save(p,closing){
      if(!closing)return
      if(!attempts++)throw Error('temporary storage outage')
      await gate.promise
      finalMoney=p.money
      this.rev=4
      return 'confirmed'
    }}
  const {game,join}=await local(t,{cookie:()=>2,canStart:()=>false,async open(){return profile}})
  const c=await join()
  await c.until('frame')
  const closing=game.drain()
  assert.equal(game.drain(),closing)
  await c.until('draining')
  assert.ok(!c.events.some(m=>m.type==='left'))
  gate.resolve()
  await closing
  assert.equal((await c.until('left')).update,true)
  const last=c.events.filter(m=>m.type!=='frame').slice(-3)
  assert.deepEqual(last.map(m=>m.type),['draining','receipt','left'])
  assert.equal(last[1].rev,4)
  assert.equal(attempts,2)
  assert.equal(finalMoney,3919)
})

test('compatible recovery suspends expansion equipment but retains ownership, original pistol and ammunition use',async t=>{
  const {join}=await local(t,{cookie:()=>undefined},{recovery:true})
  const c=await join({profile:false,recovery:true})
  assert.equal((await c.until('welcome')).recovery,true)
  await c.until('frame')
  c.send({type:'act',action:'equip',value:19})
  await wait(150)
  const frames=c.events.filter(msg=>msg.type==='frame')
  assert.ok(frames.length>1)
  const state={}
  for(const frame of frames)unpack(frame,state)
  const id=c.events.find(m=>m.type==='welcome').id
  const p=state.players.get(id)
  assert.equal(p.weapon,0)
  assert.equal(p.inventory[19].ammo,300)
  c.send({type:'act',action:'equip',value:2})
  c.send({type:'input',fire:true,yaw:0,pitch:.3})
  c.send({type:'input',fire:false,yaw:0,pitch:.3})
  await wait(160)
  for(const frame of c.events.filter(m=>m.type==='frame').slice(frames.length))unpack(frame,state)
  assert.equal(state.players.get(id).inventory[2].ammo,11)
  assert.equal(state.players.get(id).inventory[19].ammo,300)
})
