// Local-only mixed workload. Eight WebSockets, a single isolated in-memory
// profile database and the same room timer, commands and wire codec as play.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import WebSocket from 'ws'
import { accounts } from '../profiles.js'
import { multiplayer } from '../network.js'
import { unpack, groups } from '../public/sync.js'
import { ammoOffer, carPrices, weapons } from '../public/rules.js'
import { checkStarter } from './starter.js'
import { garage,docks } from '../public/map.js'

const runwayKinds=docks.find(d=>d.rotation).rotation
const seconds = Number(process.env.CONVOY_SECONDS ?? 180)
assert.ok(Number.isInteger(seconds) && seconds >= 30 && seconds <= 3600, 'CONVOY_SECONDS must be 30–3600')
const profiles = await accounts({file:':memory:'})
const server = createServer((req,res)=>{profiles.cookie(req,res);res.end()})
const wss = multiplayer(server,profiles)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port, url=origin.replace('http:', 'ws:')+'/play'
const users=[], samples=new Map(), dropped=new Map(), stats={
  allFrames:0, fullFrames:0, sharedTicks:0, snapshotPairs:0, movingCar:0, jet:0, heli:0,
  concurrent:0, shots:0, throws:0, explosions:0, switches:0, paidCars:0,
  commits:0, profileRestores:0, reconnects:0, interruptedSamples:0, blur:0, refocus:0, peakKmh:0
}
const one=x=>Math.round(x*10)/10
const memory=()=>{
  const {rss,heapUsed,external}=process.memoryUsage()
  return {rssMiB:one(rss/1048576),heapMiB:one(heapUsed/1048576),externalMiB:one(external/1048576)}
}
const rtts=[], inputDelay=[]
let code, room, start, stop, failure, receiving=false, bytes=0, lastTick=0
function send(peer,message){
  if(peer.ws.readyState===WebSocket.OPEN)peer.ws.send(JSON.stringify(message))
}
const act=(p,action,value)=>send(p,{type:'act',action,value})
async function until(label,done,timeout=8000) {
  const end=performance.now()+timeout
  while(!done()){
    if(failure)throw failure
    if(performance.now()>end)throw Error('Timeout: '+label)
    await wait(10)
  }
}
const pendingThrows=new Set()
function frame(peer,m,size){
  if(peer.tick && !m.full) assert.equal(m.tick,peer.tick+2,'missing packet at peer '+peer.index)
  peer.tick=m.tick
  unpack(m,peer.state)
  peer.me=peer.state.players.get(peer.id)
  if(!receiving || peer.code!==code || m.tick<=firstTick)return
  bytes+=size
  stats.allFrames++
  stats.fullFrames+=+!!m.full
  if(peer.index===0){
    lastTick=m.tick
    const players=peer.state.players
    const driver=players.get(users[0].id),jet=players.get(users[1].id),heli=players.get(users[2].id)
    const fast=driver?.kind==='apex'&&driver.speed>40
    const flying=runwayKinds.includes(jet?.kind)&&jet.y>9 && jet.speed>30
    const hover=heli?.kind==='heli'&&heli.y>9 && heli.speed>10
    stats.movingCar+=+fast
    stats.jet+=+flying
    stats.heli+=+hover
    stats.concurrent+=+(fast&&flying&&hover)
    if(driver)stats.peakKmh=Math.max(stats.peakKmh,one(driver.speed*3.6))
    for(const u of [users[3],users[4]]){
      const p=players.get(u.id)
      if(p && p.weapon!==u.weapon){if(u.weapon!==undefined)stats.switches++;u.weapon=p.weapon}
    }
    const walker=players.get(users[5].id)
    if(walker&&users[5].paused&&walker.speed===0)stats.blur++
    if(walker&&stats.blur&&!users[5].paused&&walker.speed>0)stats.refocus++
    for(const e of m.events){
      if(e.type==='delivery'&&e.price>0)stats.paidCars++
      if(e.type==='shot'&&e.first&&e.weapon>=2)stats[weapons[e.weapon].throwable?'throws':'shots']++
      if(e.type==='shot'&&e.first&&weapons[e.weapon]?.throwable){
        assert.ok(e.projectile&&!pendingThrows.has(e.projectile))
        pendingThrows.add(e.projectile)
      }
      if(e.type==='boom'&&e.weapon>=7){
        assert.ok(pendingThrows.delete(e.projectile),'unmatched or repeated blast')
        stats.explosions++
      }
    }
  }
  // Compare all gameplay fields and events across every client at each second
  // and after every event. Age is generated locally between transitions, up
  // to 1 ms apart after a new client joins an in-progress animation.
  if(m.online.length!==8 || (m.tick%30 && !m.events.length))return
  const snap=[m.host,m.locked,m.online,m.events]
  for(const k of groups){
    const rows=[...peer.state[k].values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
    if(k==='players'||k==='npcs')for(const a of rows){
      assert.ok(Number.isFinite(a.x+a.y+a.z+a.hp+a.age))
      if(a.vehicle)assert.equal((peer.state.vehicles.get(a.vehicle)??peer.state.craft.get(a.vehicle)).seats[a.seat],a.id)
    }
    snap.push(rows)
  }
  const row=samples.get(m.tick),json=JSON.stringify(snap,(k,v)=>k==='age'?Math.round(v*30):v)
  if(!row)samples.set(m.tick,{json,seen:new Set([peer.index])})
  else{
    if(row.json!==json){
      // A full refresh and an incremental patch can insert fields in different
      // order. Object comparison still requires the same values and key set.
      assert.deepEqual(JSON.parse(json),JSON.parse(row.json),'divergent gameplay at tick '+m.tick)
    }
    stats.snapshotPairs++
    assert.ok(!row.seen.has(peer.index))
    row.seen.add(peer.index)
    if(row.seen.size===8){stats.sharedTicks++;samples.delete(m.tick)}
  }
}

async function join(peer,resume=false,other=false){
  if(!peer.cookie){
    const res=await fetch(origin)
    peer.cookie=res.headers.get('set-cookie').split(';')[0]
    await res.text()
    users.push(peer)
  }
  const ws=peer.ws=new WebSocket(url,{origin,headers:{Cookie:peer.cookie}})
  const old=peer.id
  Object.assign(peer,{tick:0,code:null,state:{},me:null,leaving:false,lastSend:0})
  ws.on('error',e=>failure??=e)
  ws.on('close',()=>{if(ws===peer.ws&&!peer.leaving)failure??=Error('unexpected close '+peer.index)})
  ws.on('message',b=>{
    try{
      if(peer.ws!==ws)return
      const m=JSON.parse(b)
      if(m.type==='error'||m.type==='save-error')throw Error(m.message||m.type)
      if(m.type==='receipt')stats.commits++
      if(m.type==='pong')rtts.push(performance.now()-m.stamp)
      if(m.type==='welcome'){
        assert.ok(m.profile)
        peer.code=m.code
        peer.id=m.id
        peer.token=m.resume
      }
      if(m.type==='frame')frame(peer,m,b.length)
    }catch(err){failure??=err}
  })
  await once(ws,'open')
  send(peer,{type:'join',profile:true,mode:code&&!other?'join':'create',code:other?undefined:code,
    name:'測試員'+peer.index,resume:resume?peer.token:undefined})
  await until('first frame '+peer.index,()=>peer.me)
  if(resume)assert.equal(peer.id,old)
  else if(old)assert.notEqual(peer.id,old)
}
async function leave(u,abrupt=false){
  u.leaving=true
  const closed=once(u.ws,'close')
  // A forced network drop can strand frames in either socket buffer. Track
  // that peer only from its last received tick up to server-side removal.
  if(abrupt)u.ws.terminate()
  else send(u,{type:'quit'})
  await closed
}
async function rotate(u,resume){
  const {money,garage,mods,inventory}=u.me
  const before=u.tick
  const verify=()=>{
    assert.deepEqual([u.me.money,u.me.garage,u.me.mods,u.me.inventory],[money,garage,mods,inventory])
    stats.profileRestores++
  }
  await leave(u,resume)
  await until('member departed',()=>!users[0].state.players.has(u.id))
  if(resume){
    const absent=users[0].tick
    assert.ok(absent-before<30,'server took >= 1s to remove a closed socket')
    for(let tick=before+2;tick<absent;tick+=2)dropped.set(tick,u.index)
  }
  if(!resume){
    await join(u,false,true)
    assert.notEqual(u.code,code)
    verify()
    await leave(u)
  }
  await join(u,resume)
  assert.equal(u.code,code)
  verify()
  stats.reconnects+=+resume
}

// Fixtures exist only in this process. Read the private test server's first
// room once, then all motion, purchases and role changes go over WebSockets.
function arrange(){
  room=[...wss.clients].find(s=>s.room?.code===code).room
  const w=room.world, [driver,jet,heli,gun,thrower,walker,a,b]=users.map(u=>w.players.get(u.id))
  for(const u of users)checkStarter(u.me)
  const car=w.vehicles.find(v=>v.kind==='apex'&&!v.seats.some(Boolean))
  Object.assign(car,{x:192,z:-244,yaw:0})
  Object.assign(driver,{x:190,z:-244})
  Object.assign(jet,{x:-78,z:139})
  Object.assign(heli,{x:63,z:120})
  Object.assign(gun,{x:31,z:-12.5})
  Object.assign(thrower,{x:-57,z:264})
  Object.assign(walker,{x:132,z:192})
  for(const [i,p] of [a,b].entries())Object.assign(p,{x:garage.x-.72+1.44*i,z:garage.z+2})
  act(users[3],'equip',3)
  for(const p of [driver,jet,heli])act(users.find(u=>u.id===p.id),'enter')
  act(users[6],'buy','sport')
  act(users[7],'buy','rally')
}
let seq=0, reverse=false, nextThrow=.7, equipped=false, ordinal=0, clip=0, nextPing=0
function controls(t){
  const [car,jet,heli,gun,lob,walker]=users
  // Delay each input independently (12–112 ms) but preserve packet ordering.
  function queue(p,input){
    const at=performance.now(),scheduled=Math.max(p.lastSend+1,at+12+(seq*71%101))
    p.lastSend=scheduled
    const id=++seq,ws=p.ws
    setTimeout(()=>{
      if(ws!==p.ws||p.leaving)return
      if(id%11===0)inputDelay.push(performance.now()-at)
      send(p,{type:'input',seq:id,...input})
    },scheduled-at)
  }
  if(car.me.z>190)reverse=true
  if(car.me.z<-250)reverse=false
  queue(car,{z:reverse?-1:1})
  queue(jet,{z:1,sprint:true,jump:jet.me.y<80,x:t>5?.38:0})
  queue(heli,{z:t>3?.92:0,jump:heli.me.y<58,x:t>4?-.42:0})
  const cycle=Math.floor(t/5)
  if(cycle!==clip){clip=cycle;act(gun,'equip',clip%2?2:3)}
  if(gun.me.weapon>=2&&ammoOffer(gun.me).count&&seq%3===0)act(gun,'buy','ammo')
  queue(gun,{aim:true,yaw:.17*Math.sin(t),pitch:.73,fire:t%5<4.45})
  // Switching while holding aim is a deliberate cancel. Equip before the
  // next preparation so the throw command is unambiguous under jitter.
  if(t>=nextThrow-.68&&!equipped){
    act(lob,'equip',ordinal++%2?7:8)
    equipped=true
  }
  if(t>=nextThrow){
    queue(lob,{aim:true,fire:true,yaw:Math.PI*.5,pitch:.36})
    nextThrow=t+Math.max(2.12,seconds/54);equipped=false
  }else{
    queue(lob,{aim:nextThrow-t<.4,yaw:Math.PI*.5,pitch:.36})
  }
  const pause=t%17>5&&t%17<7
  if(pause&&!walker.paused)queue(walker,{})
  if(!pause)queue(walker,{x:Math.sin(t),z:Math.cos(t),yaw:t,sprint:true,jump:t%4<.18})
  walker.paused=pause
  if(t>=nextPing){
    nextPing=t+1
    for(const u of users)if(!u.leaving)send(u,{type:'ping',stamp:performance.now()})
  }
}
function report(final=false){
  const duration=((stop??performance.now())-start)/1000
  const pct=(arr,q)=>one([...arr].sort((a,b)=>a-b)[Math.floor(q*arr.length)])
  console.log(JSON.stringify({seconds:one(duration),...stats,online:room.world.players.size,
    framesPerSec:one((lastTick-firstTick)/duration/2),meanKiBpsPerPeer:one(bytes/8192/duration),
    p95LoopbackMs:pct(rtts,.95),p95InputDelayMs:pct(inputDelay,.95),...memory(),...(final?{passed:true}:{})}))
}
let firstTick=0
try{
  await join({index:0})
  code=users[0].code
  await Promise.all(Array.from({length:7},(_,i)=>join({index:i+1})))
  users.sort((a,b)=>a.index-b.index)
  await until('all seats',()=>users.every(u=>u.state.players.size===8))
  start=performance.now();firstTick=Math.max(...users.map(u=>u.tick));receiving=true
  console.log(JSON.stringify({local:true,profiles:':memory:',seconds,node:process.version,start:new Date().toISOString(),...memory()}))
  arrange()
  await until('board and purchase',()=>users.slice(0,3).every(u=>u.me.vehicle)&&users[3].me.weapon===3&&
    stats.paidCars===2&&users.slice(6).every(u=>u.me.garage.length===1))
  for(const [i,k] of ['sport','rally'].entries()){
    const p=users[i+6].me
    assert.deepEqual(p.garage,[k])
    assert.equal(p.money,1_000_000-carPrices[k])
  }
  let reportAt=30,rotateAt=9,n=0,rotating
  while(performance.now()-start<seconds*1000){
    if(failure)throw failure
    const t=(performance.now()-start)/1000
    controls(t)
    if(t>=reportAt){report();reportAt+=30}
    if(t>=rotateAt && seconds-t>3 && !rotating){
      const abrupt=!!(n++%2)
      rotateAt+=n===1?8:31
      rotating=rotate(users[abrupt?6:7],abrupt).catch(e=>failure??=e).finally(()=>rotating=null)
    }
    await wait(63)
  }
  await rotating
  // A final throw can still be in transit when the workload clock stops.
  const inputEnd=lastTick
  await until('pending throws settle',()=>lastTick>=inputEnd+10&&!pendingThrows.size,3500)
  assert.equal(stats.explosions,stats.throws)
  const tick=lastTick
  await until('final synchronized tick',()=>users.every(u=>u.tick>=tick&&u.state.players.size===8))
  stop=performance.now()
  if(failure)throw failure
  for(const [t,sample] of samples)if(t<=tick){
    const missing=users.filter(u=>!sample.seen.has(u.index)).map(u=>u.index)
    console.log(JSON.stringify({incompleteTick:t,missing,droppedPeer:dropped.get(t)}))
    assert.deepEqual(missing,[dropped.get(t)],'incomplete eight-client sample at tick '+t)
    stats.interruptedSamples++
  }
  assert.ok(stats.sharedTicks>seconds*.75 && stats.concurrent>=15 && stats.peakKmh>=165)
  assert.ok(stats.shots>=30 && stats.throws>=12 && stats.explosions>=11 && stats.switches>=4)
  assert.ok(stats.paidCars===2 && stats.commits>=10 && stats.profileRestores>=3 && stats.reconnects)
  assert.ok(stats.blur>=10 && stats.refocus>=10)
  report(true)
}finally{
  receiving=false
  await Promise.all(users.filter(u=>u.ws?.readyState===WebSocket.OPEN).map(u=>leave(u)))
  server.close()
  profiles.close()
}
