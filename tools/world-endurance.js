// Local-only test server and eight real guest sockets. The fixture positions
// actors and two empty cars, and re-injures one walker between supply laps.
// Commands, pickups, physics, replication, connection loss and restoration
// use the production handlers. No externally configurable address or DB.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { appendFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { accounts } from '../profiles.js'
import { multiplayer } from '../network.js'
import { ground, docks, water } from '../public/map.js'
import { supplyPoints, supplyById } from '../public/supply-points.js'
import { unpack } from '../public/sync.js'

const seconds=Number(process.argv[2]??1800)
// Optional field workload: delay outgoing control packets on two clients,
// in order, without delaying observation of incoming ticks. Never delay
// authentication, closing or ping messages. RTT remains a loopback value.
const actions=process.argv.includes('--actions')
const played=new Map()
let nextThrow=2,throwNumber=0,nextEquip=0
assert.ok(Number.isInteger(seconds)&&seconds>=10&&seconds<=3600,'Duration must be 10–3600 seconds')
const directory=new URL(process.env.ROUND_O?'../evidence/review-o/':'../evidence/world-expansion/',import.meta.url)
mkdirSync(directory,{recursive:true})
const log=new URL('endurance-'+Date.now()+'-'+process.pid+'.jsonl',directory)
function record(data) {
  const row=JSON.stringify({time:new Date().toISOString(),...data})
  appendFileSync(log,row+'\n',{encoding:'utf8'})
  console.log(row)
}
const profiles=await accounts({file:':memory:'}),server=createServer((req,res)=>res.end())
const wss=multiplayer(server,profiles)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const address=server.address()
assert.equal(address.address,'127.0.0.1')
const url='ws://127.0.0.1:'+address.port+'/play'
const roles=['city','mountain','jet','river','hover','industry','express','supply']
const users=roles.map((role,i)=>({
  i,role,upload:0,download:0,rtt:[],ack:[],seq:0,frames:0,full:0,maxGapMs:0
}))
const nearest=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const one=x=>Math.round(x*100)/100
const pct=(values,q)=>values.length?one([...values].sort((a,b)=>a-b)[Math.floor(q*(values.length-1))]):null
const stats={tosses:0,blasts:0,delayedInputs:0,shared:0,reconnects:0,newJoins:0,shots:0,deliveries:0,supplies:0,verifiedRefreshes:0,
  fixtureInjuries:0,jetPeak:0,hoverPeak:0,expressPeakKmh:0,mountainPeak:0,riverRange:0,
  maxStepMetres:0,simultaneous:0,invalidSeat:0,unexpectedJumps:0}
const active=Object.fromEntries(roles.map(r=>[r,0]))
const prior=new Map(),samples=new Map(),supplyUntil=new Map(),lastGrant=new Map()
let code,room,w,failure,start,firstTick,firstCPU,firstUsage,watch=false,patient,returning=false
const elapsed=()=>start?(performance.now()-start)/1000:0
function memory(){
  const m=process.memoryUsage()
  return {rssMiB:one(m.rss/1048576),heapMiB:one(m.heapUsed/1048576),externalMiB:one(m.external/1048576)}
}
function report(stage) {
  const duration=elapsed(),cpu=process.cpuUsage(firstCPU),loop=performance.eventLoopUtilization(firstUsage)
  const ticks=room.frame-firstTick
  record({stage,seconds:one(duration),online:w.players.size,ticks,physicsHz:one(ticks/duration),
    cpuCores:one((cpu.user+cpu.system)/1e6/duration),eventLoopFraction:one(loop.utilization),
    ...memory(),...stats,activeFrames:active,peers:users.map(u=>({
      role:u.role,frames:u.frames,full:u.full,maxGapMs:one(u.maxGapMs),
      upKiBps:one(u.upload/1024/duration),downKiBps:one(u.download/1024/duration),
      pingCount:u.rtt.length,pingMedianMs:pct(u.rtt,.5),pingP95Ms:pct(u.rtt,.95),
      ackCount:u.ack.length,ackMedianMs:pct(u.ack,.5),ackP95Ms:pct(u.ack,.95)
    }))})
}
function send(u,packet) {
  if (u.ws.readyState!==WebSocket.OPEN) return
  const data=JSON.stringify(packet)
  u.upload+=Buffer.byteLength(data)
  if(actions&&watch&&(u.i===0||u.i===5)&&['input','act'].includes(packet.type)){
    const now=performance.now(),socket=u.ws
    const delay=10+((u.seq*41+u.i*7)%86)
    u.due=Math.max(now+delay,(u.due??0)+1)
    if(packet.type==='input')stats.delayedInputs++
    setTimeout(()=>{
      if(watch&&!u.leaving&&u.ws===socket&&socket.readyState===WebSocket.OPEN)socket.send(data)
    },Math.ceil(u.due-now))
  }else u.ws.send(data)
}
const act=(u,action,value)=>send(u,{type:'act',action,value})
function input(u,axes) {
  const seq=++u.seq
  if (!(seq%15)) { u.pending=seq; u.sent=performance.now() }
  send(u,{type:'input',seq,...axes})
}
async function until(label,done) {
  const end=performance.now()+8000
  while (!done()) {
    if (failure) throw failure
    if (performance.now()>end) throw Error('Timeout '+label)
    await wait(12)
  }
}

function observe(u,m) {
  const s=u.state,players=s.players,craft=s.craft
  const seats=new Set(),owners=new Set()
  assert.equal(players.size,m.online.length)
  for(const id of m.online) assert.ok(players.has(id),'missing actor')
  for (const v of craft.values()) {
    if (!v.summoned) continue
    assert.ok(!owners.has(v.owner),'duplicate summon owner')
    owners.add(v.owner)
  }
  assert.equal(craft.size,owners.size+docks.length)
  for (const p of players.values()) {
    assert.ok(Number.isFinite(p.x+p.y+p.z+p.hp+p.armor+p.helmet))
    if (p.vehicle) {
      const v=craft.get(p.vehicle)??s.vehicles.get(p.vehicle)
      assert.equal(v?.seats[p.seat],p.id,'broken seat reference')
    }
    const last=prior.get(p.id)
    if(last && last.vehicle===p.vehicle && last.hp && p.hp) {
      const step=Math.hypot(last.x-p.x,last.y-p.y,last.z-p.z)/Math.max(1,m.tick-last.tick)
      stats.maxStepMetres=Math.max(stats.maxStepMetres,one(step))
      if (step>5) stats.unexpectedJumps++
    }
    prior.set(p.id,{tick:m.tick,x:p.x,y:p.y,z:p.z,hp:p.hp,vehicle:p.vehicle})
  }
  for (const id of prior.keys()) if (!players.has(id)) prior.delete(id)
  for (const group of [s.vehicles,craft]) for(const v of group.values()) {
    for (const id of v.seats) {
      if (!id || s.npcs.has(id)) continue
      if (seats.has(id) || players.get(id)?.vehicle!==v.id) stats.invalidSeat++
      seats.add(id)
    }
  }
  const [city,car,jet,boat,bike,gun,fast,walker]=users.map(a=>players.get(a.id))
  const underway=[
    city?.speed>0 && !city.vehicle,car?.kind==='sedan' && car.x>=570 && car.z>=528 && Math.abs(car.speed)>3,
    jet?.kind==='jet'&&jet.y>10&&jet.speed>25,boat?.kind==='boat'&&Math.abs(boat.speed)>3,
    bike?.kind==='hoverbike'&&bike.y>10&&bike.speed>8,gun?.weapon>=2&&gun.x>575,
    fast?.kind==='apex'&&Math.abs(fast.x+448)<10&&Math.abs(fast.speed)>8,walker?.speed>0 && !walker.vehicle
  ]
  for (let i=0;i<roles.length;i++) if(underway[i]) active[roles[i]]++
  if (underway.every(Boolean)) stats.simultaneous++
  stats.jetPeak=Math.max(stats.jetPeak,jet?.y??0)
  stats.hoverPeak=Math.max(stats.hoverPeak,bike?.y??0)
  stats.mountainPeak=Math.max(stats.mountainPeak,car?.y??0)
  stats.riverRange=Math.max(stats.riverRange,(boat?.z??-740)+740)
  stats.expressPeakKmh=Math.max(stats.expressPeakKmh,one((fast?.speed??0)*3.6))
  for (const [id] of supplyUntil) if(!s.supplyTimers.has(id)) {
    supplyUntil.delete(id)
    stats.verifiedRefreshes++
  }
  for (const e of m.events) {
    if (e.type==='craftDelivery') stats.deliveries++
    if (e.type==='shot' && e.first && e.id===gun?.id) stats.shots++
    if(actions && e.id===city?.id && e.projectile && (e.type==='shot'||e.type==='boom')) {
      if(e.type==='shot'){
        assert.ok(!played.has(e.projectile),'duplicate launch')
        played.set(e.projectile,e.weapon)
        stats.tosses++
      }else{
        assert.equal(played.get(e.projectile),e.weapon,'explosion without unique throw')
        played.delete(e.projectile)
        stats.blasts++
      }
    }
    if (e.type!=='supply') continue
    const q=supplyById.get(e.point),timer=s.supplyTimers.get(e.point)
    assert.ok(q && timer && e.amount>0,'supply event missing timer')
    // Someone may already be waiting as the cooldown expires. A new grant
    // on that same step replaces the timer without an intervening empty frame.
    const previous=lastGrant.get(e.point)
    if(previous!==undefined) assert.ok(timer.nextAt-previous>=q.seconds-.0011,
      'premature or duplicate supply grant '+[e.point,previous,timer.nextAt,q.seconds])
    if (supplyUntil.has(e.point)) stats.verifiedRefreshes++
    lastGrant.set(e.point,timer.nextAt)
    supplyUntil.set(e.point,timer.nextAt)
    if(e.id===walker?.id && q.id===patient.id) {
      returning=true
      stats.supplies++
    }
  }
}

function frame(u,m) {
  if (!m.full && u.tick) assert.equal(m.tick,u.tick+m.steps,'lost delta')
  const now=performance.now()
  if (u.last) u.maxGapMs=Math.max(u.maxGapMs,now-u.last)
  u.last=now
  u.tick=m.tick
  u.frames++
  if (m.full) u.full++
  const s=unpack(m,u.state)
  u.me=s.players.get(u.id)
  if (u.pending && u.me?.ack>=u.pending) {
    u.ack.push(now-u.sent)
    u.pending=0
  }
  for (const e of m.events) if (e.type==='craftDelivery' && e.id===u.id) u.delivery=e
  if (!watch) return
  if (!u.i) observe(u,m)
  // Compare the same server ticks across clients. Store only bounded
  // samples, not the stream of frames or their session credentials.
  const bucket=Math.floor(m.tick/30)
  if (m.online.length!==8 || (bucket===u.bucket && !m.events.some(e=>['craftDelivery','supply','boom'].includes(e.type)))) return
  u.bucket=bucket
  const rows=[...s.players.values(),...s.craft.values()].map(a=>[a.id,a.kind,a.x,a.y,a.z,a.hp,
    a.armor,a.helmet,a.vehicle,a.seat,a.seats,a.owner,a.summoned,a.callCooldown]).sort((a,b)=>a[0].localeCompare(b[0]))
  const data=JSON.stringify([rows,[...s.supplyTimers.values()].map(q=>[q.id,q.nextAt]).sort(),m.events])
  const priorSample=samples.get(m.tick)
  if (priorSample) {
    assert.ok(priorSample.data===data,'client divergence at tick '+m.tick)
    assert.ok(!priorSample.seen.has(u.i),'duplicated frame')
    priorSample.seen.add(u.i)
    if (priorSample.seen.size===8) {stats.shared++;samples.delete(m.tick)}
  } else samples.set(m.tick,{data,seen:new Set([u.i])})
  for(const tick of samples.keys()) if(tick<m.tick-120) samples.delete(tick)
}

async function join(u,resume=false) {
  const ws=new WebSocket(url),old=u.id
  Object.assign(u,{ws,state:{},me:null,last:0,tick:0,pending:0,leaving:false})
  ws.on('message',data=>{
    try {
      if (u.ws!==ws || u.leaving) return
      u.download+=data.length
      const m=JSON.parse(data)
      if (m.type==='welcome') {
        assert.equal(m.profile,false)
        u.id=m.id;u.token=m.resume;code??=m.code
      }
      if (m.type==='frame') frame(u,m)
      if (m.type==='pong') u.rtt.push(performance.now()-m.stamp)
      if (m.type==='error') throw Error(m.message)
    } catch(error) { failure??=error }
  })
  ws.on('error',error=>{failure??=error})
  ws.on('close',()=>{if (!u.leaving && u.ws===ws) failure??=Error('Unexpected close '+u.role)})
  await once(ws,'open')
  send(u,{type:'join',name:'驗收'+u.i,mode:code?'join':'create',code,sync:2,profile:false,resume:resume?u.token:undefined})
  await until('join '+u.role,()=>u.me)
  if(resume) assert.equal(old,u.id)
  else if(old) assert.notEqual(old,u.id)
}

async function leave(u,resume=false) {
  u.leaving=true
  const closed=once(u.ws,'close')
  if(resume) u.ws.terminate()
  else send(u,{type:'quit'})
  await closed
}
function position(a,x,z,yaw=0) {
  Object.assign(a,{x,z,yaw,y:ground(x,z,10)})
}
function supplyFixture() {
  const p=w.players.get(users[7].id)
  position(p,patient.access.x,patient.access.z)
  p.hp=25
  prior.delete(p.id)
  stats.fixtureInjuries++
  returning=false
}
async function rotate(resume) {
  const u=users[7], first=users[0],old=u.id
  const id=[...first.state.craft.values()].find(v=>v.owner===old)?.id
  assert.ok(id,'missing summon before reconnect')
  await leave(u,resume)
  await until('peer removal',()=>!first.state.players.has(old))
  assert.equal(first.state.craft.has(id),resume)
  await join(u,resume)
  if (resume) {
    assert.equal(u.state.craft.get(id)?.owner,u.id)
    stats.reconnects++
  } else {
    await until('fresh actor observed',()=>first.state.players.has(u.id))
    supplyFixture()
    stats.newJoins++
  }
  const waiting=!!u.me.callCooldown
  act(u,'callCraft','heli')
  await until('one owned delivery',()=>[...u.state.craft.values()].some(v=>v.owner===u.id && (waiting || v.id!==id)))
}

async function arrange() {
  const [city,car,jet,boat,bike,gun,fast]=users.map(u=>w.players.get(u.id))
  position(city,47,-40)
  for(const [driver,kind,x,z,yaw] of [[car,'sedan',660,788,Math.PI/2],[fast,'apex',-448,-644,0]]) {
    const v=w.vehicles.find(b=>b.kind===kind && !b.seats.some(Boolean))
    position(v,x,z,yaw)
    position(driver,x-2*Math.cos(yaw),z+2*Math.sin(yaw),yaw)
    assert.ok(w.free(driver,{...driver}),'fixture car door blocked')
  }
  position(jet,300,-779)
  position(boat,-103.3,-740)
  position(bike,596,-708)
  position(gun,672,288)
  patient=supplyPoints.find(q=>q.field==='hp' && q.seconds===8 && q.access && q.tag==='home' && q.y===0)
  assert.ok(patient)
  supplyFixture()
  act(users[5],'equip',2)
  for (const [i,kind] of [[2,'jet'],[3,'boat'],[4,'hoverbike'],[7,'heli']]) {
    act(users[i],'callCraft',kind)
    act(users[i],'callCraft',kind)
  }
  await until('initial deliveries',()=>[2,3,4,7].every(i=>users[i].delivery))
  for(const i of [1,2,3,4,6]) {
    const u=users[i]
    if(u.delivery) position(w.players.get(u.id),u.delivery.x,u.delivery.z)
    act(u,'enter')
  }
  await until('boarding',()=>[1,2,3,4,6].every(i=>users[i].me.vehicle))
  await until('all positions',()=>users.every(u=>u.state.players.size===8))
}

let ridge=1,highway=1,river=1,trigger=0,nextPing=0
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))
function controls(t) {
  const [city,car,jet,boat,bike,gun,fast,supply]=users
  const throwable=7+throwNumber%2
  const arm=actions&&t>=nextThrow-.75&&seconds-t>4&&throwNumber<60
  const toss=arm&&t>=nextThrow&&city.me.weapon===throwable&&!!city.me.hp
  if(arm&&city.me.weapon!==throwable&&city.me.hp&&t>=nextEquip){
    if(city.me.inventory[throwable])act(city,'equip',throwable)
    else{throwNumber++;nextThrow=t+5}
    nextEquip=t+.35
  }
  input(city,{x:Math.sin(t),z:Math.cos(t),sprint:true,jump:t%5<.18,yaw:t,pitch:actions?.34:0,fire:toss})
  if(toss){throwNumber++;nextThrow=t+(seconds>200?36:8)}
  if (car.me.x>904) ridge=-1
  if (car.me.x<657) ridge=1
  input(car,{z:ridge<0?-1:.82})
  if (fast.me.z>489) highway=-1
  if (fast.me.z< -595) highway=1
  input(fast,{z:highway})
  input(jet,{z:1,sprint:true,jump:jet.me.y<235,x:t>8?.07:0})
  const hull=boat.state.craft.get(boat.me.vehicle)
  if (hull) {
    if(hull.z>730) river=-1
    if(hull.z< -820) river=1
    const target=clamp((water[0].x-hull.x)*.024*river,-.44,.44)
    input(boat,{z:river,x:clamp((hull.yaw-target)*1.28*river,-1,1),sprint:true})
  }
  input(bike,{z:bike.me.y>125?1:0,sprint:true,jump:bike.me.y<176,x:-.035})
  const slot=gun.me.inventory[gun.me.weapon]
  let fire=false
  if (t>=trigger) {
    trigger=t+.85
    if (slot && !slot.ammo && slot.reserve) act(gun,'reload')
    else if (!slot?.ammo) act(gun,'equip',gun.me.weapon===2?3:5)
    else fire=true
  }
  input(gun,{aim:true,yaw:.9*Math.sin(t),pitch:.26,fire})
  if (!supply.leaving && supply.me) {
    const p=supply.me,target=returning?patient.access:patient,d=nearest(p,target)
    input(supply,d>.29?{x:target.x-p.x,z:target.z-p.z,sprint:true}:{})
    if (returning && d<.45 && !supply.state.supplyTimers.has(patient.id)) {
      returning=false
      if(p.hp>=75) {
        w.players.get(supply.id).hp=25
        stats.fixtureInjuries++
      }
    }
  }
  if (t>=nextPing) {
    nextPing=t+1
    for (const u of users) if(!u.leaving && u.me) send(u,{type:'ping',stamp:performance.now()})
  }
}

try {
  await join(users[0])
  await Promise.all(users.slice(1).map(u=>join(u)))
  room=[...wss.clients][0].room
  w=room.world
  await arrange()
  assert.equal(w.craft.filter(v=>v.summoned).length,4)
  stats.deliveries=4
  firstTick=room.frame
  start=performance.now()
  firstCPU=process.cpuUsage()
  firstUsage=performance.eventLoopUtilization()
  watch=true
  record({stage:'start',actions,log:fileURLToPath(log),duration:seconds,local:address.address,port:address.port,
    node:process.version,clients:users.length,guest:true,database:':memory:',initialDeliveries:stats.deliveries,
    fixtures:'Initial player, boarding, car positions and repeated supply injury. Guest rejoin resets walker position.',
    ...memory()})
  let nextReport=60,nextRotate=5,rotation,round=0
  while(elapsed()<seconds) {
    if(failure) throw failure
    const t=elapsed()
    controls(t)
    if(t>=nextReport) { report('interval');nextReport+=60 }
    if(!rotation && t>=nextRotate && seconds-t>3) {
      nextRotate+=seconds<60?6:43
      rotation=rotate(!(round++%2)).catch(e=>failure??=e).finally(()=>rotation=null)
    }
    await wait(64)
  }
  await rotation
  if(failure) throw failure
  watch=false
  report('summary')
  assert.ok(stats.shared>seconds*.65 && stats.reconnects && stats.supplies && stats.shots,'mixed coverage')
  if(actions&&seconds>=30){
    assert.ok(stats.tosses&&stats.delayedInputs)
    assert.equal(stats.blasts,stats.tosses)
    assert.equal(played.size,0)
  }
  assert.equal(stats.invalidSeat,0)
  assert.equal(stats.unexpectedJumps,0)
  assert.ok(active.mountain && active.jet && active.river && active.express && active.supply)
  if(seconds>=30) assert.ok(stats.verifiedRefreshes && active.hover && stats.simultaneous)
  if(seconds>=16) assert.ok(stats.newJoins)
  if(seconds>=60) assert.ok(stats.supplies>2)
  await Promise.all(users.map(u=>leave(u)))
  await until('empty room',()=>!w.players.size)
  assert.equal(w.craft.length,docks.length)
  for(const v of [...w.craft,...w.vehicles]) assert.ok(v.seats.every(id=>!id || !users.some(u=>u.id===id)))
  record({stage:'closed',passed:true,online:w.players.size,remainingPublicCraft:w.craft.length})
} catch(error) {
  record({stage:'failed',seconds:one(elapsed()),message:error.message,stack:error.stack?.split('\n').slice(0,5)})
  throw error
} finally {
  watch=false
  for (const u of users) if(u.ws?.readyState===WebSocket.OPEN) {u.leaving=true;u.ws.terminate()}
  server.close()
  profiles.close()
}
