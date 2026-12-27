// Eight real guest sockets per private room. Local fixtures set up the
// starting positions, an existing private car and empty-wallet control.
// All delivery, approach, boarding, flight, boating and departure actions
// run through network.js. Never accepts a remote server, DB or save key.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { appendFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { accounts } from '../profiles.js'
import { multiplayer } from '../network.js'
import { docks, deliveries, marinas, water } from '../public/map.js'
import { jetStarts } from '../public/summon-sites.js'
import { craftStats, nearestCar } from '../public/rules.js'
import { carsTouch } from '../public/driving.js'
import { unpack } from '../public/sync.js'

const kinds=['jet','heli','hoverbike','boat']
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const round=n=>Math.round(n*1000)/1000
const log=new URL((process.env.ROUND_O?'../evidence/review-o/fleet-':'../evidence/world-expansion/fleet-')+Date.now()+'-'+process.pid+'.jsonl',import.meta.url)
mkdirSync(new URL('.',log),{recursive:true})
function record(row){
  const line=JSON.stringify({time:new Date().toISOString(),...row})
  appendFileSync(log,line+'\n','utf8')
  console.log(line)
}

function origin(kind,i) {
  if(kind==='boat') return {x:-103,z:marinas[i+4].z,y:0,yaw:-Math.PI/2}
  if(kind==='jet') return {x:jetStarts[i].x,z:jetStarts[i].z+7,y:0,yaw:Math.PI}
  return {x:332+i*39,z:-729,y:0,yaw:Math.PI/2}
}

async function run(label) {
  const profiles=await accounts({file:':memory:'})
  const server=createServer((req,res)=>res.end()), wss=multiplayer(server,profiles)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address=server.address()
  assert.equal(address.address,'127.0.0.1')
  const url='ws://127.0.0.1:'+address.port+'/play'
  const clients=[], samples=new Map()
  let fault,watch=false,common=0,moving=0,phase='join'
  const begin=performance.now()
  async function until(reason,done,timeout=6000) {
    const end=performance.now()+timeout
    while(!done()) {
      if(fault) throw fault
      if(performance.now()>end) throw Error('Timeout '+reason+' in '+label)
      await wait(12)
    }
    if(fault) throw fault
  }
  const act=(u,action,value)=>u.send({type:'act',action,value})
  const input=(u,axes={})=>u.send({type:'input',seq:++u.seq,...axes})
  const me=u=>u.state.players.get(u.id)
  const current=(u,p)=>u.state.craft.get(p.event.vehicle)
  const everyone=check=>clients.every(u=>clients.every(p=>check(u,p)))
  const allSynced=()=>clients.every(u=>me(u)?.ack>=u.seq)
  function compare(u,m) {
    const state=u.state
    assert.equal(state.players.size,8)
    assert.equal(m.online.length,8)
    const craft=[...state.craft.values()].filter(v=>v.summoned)
    assert.equal(state.craft.size,docks.length+craft.length)
    assert.equal(new Set(craft.map(v=>v.owner)).size,craft.length)
    const rows=clients.map(p=>{
      const actor=state.players.get(p.id)
      assert.ok(actor)
      assert.equal(actor.money,p.money)
      assert.deepEqual(actor.garage,p.garage)
      const v=craft.find(v=>v.owner===p.id)
      if(!v) return [p.i,null]
      assert.equal(v.kind,p.kind)
      assert.equal(v.seats.length,craftStats[v.kind].seats)
      assert.ok(!('_' in v))
      if(actor.vehicle) {
        assert.equal(actor.vehicle,v.id)
        assert.equal(actor.seat,0)
        assert.equal(v.seats[0],actor.id)
      }
      if(v.seats[0]) assert.equal(v.seats[0],actor.id)
      assert.ok(!v.seats[1])
      assert.ok(Number.isFinite(v.x+v.y+v.z+v.speed+v.hp+v.yaw))
      return [p.i,v.id,v.kind,v.owner,v.x,v.y,v.z,v.yaw,v.speed,v.vy,v.hp,v.seats,
        v.broken,v.grounded,v.cooldown,v.lock,actor.vehicle,actor.seat,actor.callCooldown]
    })
    const allMoving=craft.length===8 && craft.every(v=>v.seats[0]===v.owner && v.hp>0 &&
      v.speed>8 && (v.kind==='boat'?v.y===water[0].y:!v.grounded && v.y>3))
    const data=JSON.stringify(rows)
    const sample=samples.get(m.tick)
    if(!sample) samples.set(m.tick,{data,seen:new Set([u.i])})
    else {
      assert.ok(sample.data===data,'disagreement between guests at tick '+m.tick)
      assert.ok(!sample.seen.has(u.i),'duplicate client tick')
      sample.seen.add(u.i)
      if(sample.seen.size===8) {
        common++
        if(allMoving) moving++
        samples.delete(m.tick)
      }
    }
    for(const k of samples.keys()) if(k<m.tick-120) samples.delete(k)
  }

  async function connect(i,code) {
    const ws=new WebSocket(url)
    const u={i,ws,state:{},seq:0,events:[],kind:label==='mixed'?kinds[i%4]:label,
      send:data=>ws.send(JSON.stringify(data))}
    clients.push(u)
    ws.on('error',error=>{fault??=error})
    ws.on('close',()=>{if(!u.exiting)fault??=Error('unexpected close '+i)})
    ws.on('message',raw=>{
      try {
        const m=JSON.parse(raw)
        if(m.type==='error'||m.type==='save-error') throw Error(m.message||m.type)
        if(m.type==='welcome'){
          assert.equal(m.private,true)
          assert.equal(m.profile,false)
          u.id=m.id
          u.code=m.code
        }
        if(m.type!=='frame') return
        if(u.tick && !m.full) assert.equal(m.tick,u.tick+m.steps,'missed delta')
        u.tick=m.tick
        unpack(m,u.state)
        for(const e of m.events) if(e.type==='craftDelivery') {
          u.events.push(e)
          if(e.id===u.id){u.event=e;u.deliveryTick=m.tick}
        }
        if(watch) compare(u,m)
      } catch(error) {fault??=error}
    })
    await once(ws,'open')
    u.send({type:'join',mode:code?'join':'create',code,sync:2,name:'車隊'+i,profile:false})
    await until('private room '+i,()=>u.state.players?.has(u.id))
    return u
  }
  async function quit(u) {
    u.exiting=true
    const closed=once(u.ws,'close')
    u.send({type:'quit'})
    await closed
  }

  async function walk(u) {
    const d=u.event, v=current(u,u)
    const path=[d]
    // Approach the side of the skid/fan instead of cutting through its nose.
    if(u.kind==='heli'||u.kind==='hoverbike')
      path.unshift({x:u.start.x+d.x-v.x,z:u.start.z+d.z-v.z})
    let previous={...u.start}
    u.walked=0
    for(const q of path) {
      const end=performance.now()+5500
      while(distance(me(u),q)>.28) {
        if(fault) throw fault
        const p=me(u)
        assert.ok(performance.now()<end,'blocked walk '+[label,u.i,p.x,p.z,q.x,q.z])
        const x=q.x-p.x,z=q.z-p.z
        input(u,{x,z,yaw:Math.atan2(x,z)})
        await wait(40)
      }
      input(u)
      await until('walk acknowledgement',()=>me(u).ack>=u.seq)
      u.walked+=distance(previous,me(u))
      previous={...me(u)}
    }
    u.door=distance(me(u),current(u,u))
    assert.ok(distance(me(u),d)<.63,'missed boarding point')
    assert.ok(u.walked>1,'expected walking approach')
    assert.equal(nearestCar(me(u),u.state.vehicles,u.state.craft,u.state.players)?.id,d.vehicle)
  }

  try {
    const first=await connect(0)
    await Promise.all(Array.from({length:7},(_,i)=>connect(i+1,first.code)))
    await until('eight guests',()=>clients.every(u=>u.state.players.size===8 && u.code===first.code))
    const room=[...wss.clients].find(s=>s.member?.id===first.id).room
    const w=room.world,player=u=>w.players.get(u.id)
    phase='arrange'
    for(const u of clients) {
      u.start=origin(u.kind,u.i)
      Object.assign(player(u),u.start)
      assert.ok(w.free(player(u),{...u.start}),'invalid start '+u.i)
    }
    player(first).money=0
    const buyer=clients[1]
    player(buyer).garage=['apex']
    const privateCar=w.callCar(player(buyer),'apex',deliveries)
    assert.ok(privateCar)
    for(const u of clients) {
      u.money=player(u).money
      u.garage=[...player(u).garage]
    }
    await until('fixture publication',()=>everyone((u,p)=>{
      const a=u.state.players.get(p.id)
      return a?.money===p.money && distance(a,p.start)<.01 &&
        u.state.vehicles.get(privateCar.id)?.owner===buyer.id
    }))
    phase='delivery'
    watch=true
    // Burst from eight independent sockets without waiting for any result.
    // An invalid body and duplicate commands must not manufacture extras.
    for(const u of clients) {
      act(u,'callCraft',{kind:u.kind,x:0,z:0,hp:999})
      act(u,'callCraft',u.kind)
      act(u,'callCraft',u.kind)
    }
    await until('eight deliveries',()=>clients.every(u=>u.event && u.events.length===8))
    for(const u of clients){
      const v=current(u,u)
      assert.equal(v.owner,u.id)
      assert.equal(v.hp,craftStats[u.kind].hp)
      assert.equal(u.event.kind,u.kind)
      assert.ok(Math.abs(distance(u.start,u.event)-u.event.distance)<.005)
      assert.ok(u.event.distance>1 && u.event.distance<8,'unexpectedly distant delivery '+u.i)
      assert.ok(![...u.state.craft.values()].some(o=>o!==v&&carsTouch(v,o)))
      assert.equal(u.events.length,8)
      assert.equal(new Set(u.events.map(e=>e.vehicle)).size,8)
      assert.equal(new Set(u.events.map(e=>e.id)).size,8)
      u.park={x:v.x,y:v.y,z:v.z}
    }
    assert.ok(everyone((u,p)=>current(u,p)?.owner===p.id && !current(u,p).seats.some(Boolean)))

    phase='authority'
    // Negative fixtures only. Put a non-owner at the door, and the proper
    // owner 10 m away. Restore both starts before the real walking runs.
    const parked=first.park
    Object.assign(player(first),{x:parked.x+10,y:0,z:parked.z})
    Object.assign(player(buyer),{x:first.event.x,y:first.event.y,z:first.event.z})
    assert.ok(distance(player(buyer),parked)<=5.5)
    assert.ok(distance(player(first),parked)>9)
    act(first,'enter')
    act(buyer,'enter','steal')
    act(buyer,'enter','passenger')
    input(first)
    input(buyer)
    await until('denied boarding',()=>me(first).ack>=first.seq && me(buyer).ack>=buyer.seq)
    assert.ok(!me(first).vehicle && !me(buyer).vehicle)
    assert.ok(w.craft.every(v=>!v.seats.some(Boolean)))
    for(const u of [first,buyer]) Object.assign(player(u),u.start)
    await until('restored starts',()=>clients.every(u=>distance(me(u),u.start)<.05))

    phase='walk'
    await Promise.all(clients.map(walk))
    assert.ok(allSynced())
    phase='board'
    for(const u of clients) act(u,'enter')
    await until('all drivers confirmed',()=>everyone((u,p)=>current(u,p)?.seats[0]===p.id &&
      u.state.players.get(p.id)?.vehicle===p.event.vehicle))
    phase='drive'
    // Keep the command active until every client has received at least
    // 5 common moving frames. Bounded duration keeps boats off end banks.
    const turn=performance.now()
    while(moving<5 || performance.now()-turn<1750) {
      if(fault) throw fault
      assert.ok(performance.now()-turn<3900,'no common moving frames')
      for(const u of clients) input(u,{z:1,jump:u.kind!=='boat'})
      await wait(64)
    }
    for(const u of clients) {
      act(u,'callCraft','heli')
      input(u)
    }
    await until('all input acknowledgements',allSynced)
    assert.ok(everyone((u,p)=>current(u,p)?.seats[0]===p.id && current(u,p).hp===craftStats[p.kind].hp))
    assert.ok(clients.every(u=>u.events.length===8 && u.state.vehicles.get(privateCar.id)?.owner===buyer.id))
    assert.equal(w.vehicles.find(v=>v.owner===buyer.id),privateCar)
    assert.equal(w.craft.length,docks.length+8)
    assert.ok(w.craft.slice(0,docks.length).every(v=>!v.summoned))
    const readings=clients.map(u=>{
      const v=current(u,u)
      assert.ok(distance(u.park,v)>8)
      if (u.kind==='boat') assert.equal(v.y,water[0].y)
      else assert.ok(v.y>3 && !v.grounded)
      return {index:u.i,kind:u.kind,site:u.event.name,deliveryTick:u.deliveryTick,
        origin:[u.start.x,u.start.z],approachMetres:round(u.walked),boardMetres:round(u.door),
        drivenMetres:round(distance(u.park,v)),height:v.y,speed:v.speed,hp:v.hp}
    })
    watch=false
    phase='isolation'
    // Reuse one guest slot in an unrelated private room. No ninth player.
    const eighth=clients[7]
    await quit(eighth)
    await until('released seat',()=>!first.state.players.has(eighth.id)&&!first.state.craft.has(eighth.event.vehicle))
    const separate=await connect(8)
    assert.notEqual(separate.code,first.code)
    assert.equal(separate.state.players.size,1)
    assert.equal(separate.state.craft.size,docks.length)
    assert.ok(!separate.events.length && !first.state.players.has(separate.id))
    await quit(separate)
    await Promise.all(clients.slice(0,7).map(quit))
    await until('empty fleet',()=>w.players.size===0 && w.craft.length===docks.length)
    if(fault) throw fault
    const ticks=readings.map(r=>r.deliveryTick)
    record({stage:'round',label,seconds:round((performance.now()-begin)/1000),guests:8,
      deliveryTickSpan:Math.max(...ticks)-Math.min(...ticks),matchedTicks:common,allDrivingTicks:moving,
      rejections:['forged position','duplicate call','out of range','non-owner driver','empty passenger'],
      unchangedWallets:8,privateCarPreserved:true,roomIsolation:true,remainingPublic:docks.length,readings})
  } catch(error) {
    record({stage:'failed',label,phase,message:error.message})
    throw error
  } finally {
    watch=false
    for(const u of clients) {u.exiting=true;u.ws.terminate()}
    for(const ws of wss.clients) ws.terminate()
    server.close()
    profiles.close()
  }
}

record({stage:'start',log:fileURLToPath(log),node:process.version,host:'127.0.0.1',database:':memory:',
  fixtures:'Initial approach positions, one empty wallet, one private Apex, temporary negative boarding checks. All successful approaches walked by guest inputs.'})
for (const label of [...kinds,'mixed']) await run(label)
record({stage:'complete',passed:true,rounds:5,deliveries:40})
