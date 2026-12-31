import {craftSpecs} from '../public/rules.js'
import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {parkedCraft} from '../public/flight.js'
import { World } from '../sim.js'
import { airBounds, docks, water } from '../public/map.js'
import { craftStats, seatPose, nearestCar, traceScene, vehicleContact } from '../public/rules.js'
import { prediction } from '../public/motion.js'
import { blockedByWall } from '../public/driving.js'
import { delta, unpack, stepSeconds as dt } from '../public/sync.js'

const stands = { heli:[63,120], jet:[-78,139], boat:[-105.1,-7], hoverbike:[0,114] }
function start(kind, passenger = false) {
  const w = new World(()=>0), p = w.add('p','駕駛'), v = w.craft.find(v => v.kind === kind)
  const [x,z] = stands[kind]
  Object.assign(p, { x,z })
  assert.equal(nearestCar(p, w.vehicles, w.craft),v)
  w.act(p.id, 'enter', passenger ? 'passenger' : undefined)
  settleDoor(w,p)
  assert.equal(p.vehicle, v.id)
  return { w,p,v }
}
function go(w, count, controls = {}) {
  for (let i = 0; i < count; i++) {
    w.input('p', controls)
    w.step(dt)
  }
}
function checkedPose(p, v) {
  const pose = seatPose(v, p.seat)
  for (const key of ['x','y','z','yaw']) assert.equal(p[key], pose[key])
  assert.equal(p.speed,v.speed)
}

for (const kind of Object.keys(craftStats)) test(kind + ' · production dock, boarding, propulsion, pose, stopping and safe exit', () => {
  const { w,p,v } = start(kind)
  const home = docks.find(d => d.kind === kind)
  assert.equal(blockedByWall(v, craftStats[kind], null, airBounds), null)
  assert.equal(v.seats[0], p.id)
  assert.equal(v.seats.length, craftStats[kind].seats)
  const controls = { z:1, jump:kind!=='boat', x:0, speed:999, altitude:999, vy:999 }
  if(kind==='heli')go(w,90,{z:1})
  go(w, 20, controls)
  if (kind === 'jet') assert.ok(v.grounded && Math.abs(v.speed-9.25)<.01)
  go(w, kind==='jet'?155:kind==='boat'?12:20, controls)
  checkedPose(p,v)
  assert.ok(v.speed > 10 && v.rpm > .4)
  assert.ok(Math.hypot(v.x-home.x,v.z-home.z)>6)
  if (kind === 'boat') assert.equal(v.y,water[0].y)
  else assert.ok(!v.grounded && v.y > 3 && v.vy > 0)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,v.id)
  go(w, 90, { z:kind==='jet'?-1:0, crouch:true, brake:true })
  go(w, 50)
  assert.equal(v.grounded,true)
  assert.equal(v.speed,0)
  assert.equal(v.vy,0)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,null)
  assert.equal(v.seats[0],null)
  assert.equal(p.y,0)
  assert.ok(w.free(p,{...p}))
})

test('passengers cannot steer, inject commands or displace a pilot in flight', () => {
  const { w,p,v } = start('heli', true)
  go(w, 30, { x:1,z:1,jump:true,fire:true })
  assert.equal(v.speed,0)
  assert.equal(v.y,0)
  const pilot = w.add('pilot','甲')
  Object.assign(pilot, { x:59, z:120 })
  w.act(pilot.id,'enter')
  settleDoor(w,pilot)
  assert.deepEqual(v.seats,[pilot.id,p.id])
  for(let i=0;i<90;i++){w.input(pilot.id,{z:1});go(w,1)}
  for (let i=0;i<30;i++) {
    w.input(pilot.id, { jump:true, x:-1 })
    go(w,1,{ crouch:true, x:1 })
  }
  assert.ok(v.y>6 && v.yaw>0 && v.bank<0)
  checkedPose(p,v)
  checkedPose(pilot,v)
  const saved = w.disconnect(pilot.id)
  assert.equal(saved.vehicle,null)
  assert.equal(saved.y,0)
  assert.ok(w.restore(saved))
  assert.equal(saved.vehicle,null)
  go(w,100)
  assert.ok(v.grounded && !v.seats[0])
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,null)
})

test('jet cannot take off vertically, assisted hover stays level and all airborne bounds hold', () => {
  const jet = start('jet')
  go(jet.w,60,{jump:true})
  assert.equal(jet.v.y,0)
  for (const kind of ['heli','hoverbike']) {
    const { w,v } = start(kind)
    if(kind==='heli')go(w,90,{z:1})
    go(w,36,{jump:true})
    go(w,30)
    const height = v.y
    go(w,20)
    assert.equal(v.y,height)
    assert.ok(height>8 && v.vy===0 && !v.grounded)
    go(w,30*Math.ceil(airBounds.maxY/10+2),{jump:true})
    assert.equal(v.y + craftStats[kind].height,airBounds.maxY)
    assert.equal(v.vy,0)
    go(w,80,{z:1,sprint:true})
    assert.ok(v.z+craftStats[kind].d/2<=airBounds.maxZ)
    assert.ok(!w.events.some(e=>e.type==='crash'&&e.id===v.id))
    assert.equal(v.hp,craftStats[kind].hp)
  }
})

test('boat steers under power and cannot leave the river or disembark offshore', () => {
  const {w,p,v} = start('boat')
  const r = water[0]
  go(w,47,{x:1,z:1})
  assert.ok(v.yaw<0 && v.bank>0)
  for (let i=0;i<110;i++) {
    go(w,1,{z:1,sprint:true})
    const { w:width,d } = craftStats.boat
    const extent = (width*Math.abs(Math.cos(v.yaw))+d*Math.abs(Math.sin(v.yaw)))/2
    assert.ok(Math.abs(v.x-r.x)+extent <= r.w/2+1e-7)
    assert.equal(v.y,r.y)
  }
  go(w,45,{brake:true})
  assert.equal(v.speed,0)
  assert.ok(v.x < -120)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,v.id)
})

test('prediction and server walk against the same landed aircraft', () => {
  const w = new World(()=>0), p = w.add('p','甲')
  Object.assign(p,{ x:63,z:120 })
  const state = unpack({ ...structuredClone(w.snapshot()), full:true }, {})
  const pos={}, predict=prediction(pos)
  predict.receive(p,state,0,true)
  const c={x:-1,z:0}
  for(let i=0;i<10;i++){
    predict.frame(dt,c,p,state,20)
    go(w,1,c)
    assert.ok(Math.abs(pos.x-p.x)<1e-6)
  }
  assert.ok(p.x>62.2 && p.x<62.6)
  assert.equal(vehicleContact(w.craft[0],p,.34),null)
})

test('each seated pilot is exposed above the hull and shooting through a canopy breaks glass', () => {
  for (const kind in craftStats) {
    const {w,v,p}=start(kind), shooter=w.add('s','射手')
    const side=kind==='boat'?1:-1
    const yaw=kind==='boat'?Math.PI:v.yaw-side*Math.PI/2
    Object.assign(shooter,{x:p.x-5*Math.sin(yaw),z:p.z-5*Math.cos(yaw)})
    const y=p.y+1.11
    const o={x:shooter.x,y,z:shooter.z},dir={x:Math.sin(yaw),y:0,z:Math.cos(yaw)}
    const hit=traceScene(shooter,o,dir,9,w.vehicles,[p],w.craft)
    assert.equal(hit.target,p,kind)
    assert.equal(hit.part,'head')
    // Isolate canopy penetration from the default helmet's extra absorption.
    p.helmet=0
    w.give(shooter,6)
    w.input(shooter.id,{yaw,pitch:Math.atan2(y-1.48,5),aim:true,fire:true})
    w.step(dt)
    // A shot through intact glass is attenuated. Keep the full loss
    // check for the open deck and the open bike.
    assert.equal(p.hp,({heli:25,jet:47})[kind]??0,kind)
    assert.equal(v.seats[0],p.hp?p.id:null)
    if(kind==='heli'||kind==='jet')assert.ok(v.broken && w.events.some(e=>e.type==='glass'&&e.id===v.id))
  }
})

test('depletion stops thrust, ejects pilot and wrecks wait for a clear dock before respawn', () => {
  const {w,v,p}=start('hoverbike')
  go(w,30,{jump:true})
  w.dent(v,500,p)
  assert.ok(v.destroyed&&v.depleted&&p.hp<100)
  assert.equal(w.events.filter(e=>e.wreck===v.id).length,1)
  assert.equal(p.vehicle,null)
  assert.equal(v.hp,0)
  assert.equal(v.vy,0)
  const blocker=w.add('b','乙')
  Object.assign(blocker,{x:0,z:116})
  go(w,550)
  assert.equal(v.hp,0)
  blocker.z=125
  go(w,8)
  const fresh=w.craft.find(a=>a.x===0&&a.z===116)
  assert.notEqual(fresh.kind,v.kind)
  assert.equal(fresh.hp,craftSpecs[fresh.kind].hp)
  assert.ok(!fresh.depleted&&!fresh.broken&&!fresh.target&&!fresh.cooldown)
})

function range() {
  const {w,p,v}=start('hoverbike')
  const q=w.add('q','乙')
  Object.assign(q,{x:0,z:142,protect:0})
  const target=parkedCraft({kind:'hoverbike',x:0,z:142,yaw:0},901)
  target.hp=50
  w.craft.push(target)
  w.board(q,target,0,true)
  return {w,p,v,q,target}
}
const aim={coax:true,yaw:0,pitch:0}
test('server rejects spoofed guidance, fires straight before lock, loses lock on occlusion, angular exit or release', () => {
  const {w,v,target:q}=range()
  go(w,2,{...aim,target:q.id,lock:1,fire:true})
  assert.ok(v.lock>0&&v.lock<.5)
  assert.equal(w.projectiles.length,1)
  assert.equal(w.projectiles[0].target,null)
  // Move the bike clear of the untracked round before reacquiring.
  q.x=6
  go(w,1,{...aim,yaw:Math.PI})
  assert.equal(v.target,null)
  assert.ok(w.events.some(e=>e.type==='lost'&&e.target===q.id))
  go(w,27)
  q.x=0
  go(w,27,aim)
  assert.equal(v.lock,1)
  go(w,1,{})
  assert.equal(v.lock,0)
  go(w,27,aim)
  Object.assign(w.vehicles[0],{x:0,z:126,yaw:0})
  go(w,1,{...aim,fire:true})
  assert.notEqual(v.target,q.id)
  assert.ok(v.lock<.05)
  assert.ok(w.projectiles.every(g=>g.target!==q.id))
})

test('two independent decoders see the lock, launch, turning bolt, damage and cooldown', () => {
  const {w,p,v,q,target}=range(), peers=[{},{}], events=[]
  let prior,turn=0
  function sync(){
    const frame=structuredClone(w.snapshot())
    const bytes=JSON.stringify({...delta(frame,prior),full:!prior})
    prior=unpack({...frame,full:true},{})
    for(const c of peers){
      unpack(JSON.parse(bytes),c)
      assert.deepEqual(c.craft.get(v.id),frame.craft.find(a=>a.id===v.id))
      assert.deepEqual([...c.projectiles.values()],frame.projectiles)
      assert.equal(c.players.get(q.id).hp,q.hp)
    }
    events.push(...frame.events)
  }
  sync()
  for(let i=0;i<26;i+=2){go(w,2,aim);sync()}
  assert.equal(v.target,target.id)
  assert.equal(v.lock,1)
  go(w,2,{...aim,fire:true})
  sync()
  assert.equal(w.projectiles.length,1)
  assert.equal(w.projectiles[0].kind,'bolt')
  assert.ok(Math.abs(v.gunWait-(1-dt))<1e-8)
  for(let i=0;i<24;i+=2){
    target.x+=.42
    go(w,1,aim)
    go(w,1,{...aim,fire:true})
    sync()
    turn=Math.max(turn,w.projectiles[0]?.x??events.find(e=>e.type==='burst')?.x??0)
  }
  // Measure steering from the offset launch rail. The faster bike round
  // reaches the target before it can move as far to the right.
  const rail=events.find(e=>e.type==='launch').x
  assert.ok(turn>rail+.2&&turn<target.x&&q.hp===0&&p.wanted>0)
  assert.equal(q.death.by,p.id)
  for(const type of ['locked','launch','burst','kill'])assert.equal(events.filter(e=>e.type===type).length,type==='locked'?2:1)
  assert.equal(w.projectiles.length,0)
  assert.ok(Math.abs(v.gunWait-(1-25*dt))<1e-8)
})

for(const restore of [false,true])test('a launched bolt remains owned and live '+(restore?'after reconnect':'while the pilot is gone'),()=>{
  const {w,p,q,v,target}=range()
  go(w,27,aim)
  go(w,1,{...aim,fire:true})
  const launched=w.snapshot().projectiles[0]
  assert.equal(launched.by,p.id)
  assert.equal(launched._,undefined)
  const saved=w.disconnect(p.id)
  assert.equal(v.seats[0],null)
  go(w,3)
  assert.equal(w.projectiles[0].id,launched.id)
  assert.ok(w.projectiles[0].z>launched.z)
  if(restore)w.restore(saved)
  go(w,25)
  assert.equal(w.projectiles.length,0)
  assert.equal(q.hp,0)
  assert.equal(w.events.filter(e=>e.type==='burst'&&e.projectile===launched.id&&e.by===p.id&&e.target===target.id).length,1)
  assert.ok(w.events.some(e=>e.type==='hit'&&e.id===q.id&&e.by===p.id))
  assert.equal(w.events.filter(e=>e.type==='kill'&&e.id===q.id&&e.by===p.id).length,1)
  assert.ok(Math.abs(v.gunWait-(1-28*dt))<1e-8)
  assert.ok(saved.wanted>0)
})

test('after pilot departure an intervening car still intercepts the missile',()=>{
  const {w,p,q,v}=range(), car=w.vehicles[0], hp=car.hp
  go(w,27,aim)
  go(w,1,{...aim,fire:true})
  w.remove(p.id)
  Object.assign(car,{x:0,z:128,yaw:0})
  go(w,25)
  assert.ok(Math.abs(v.gunWait-(1-25*dt))<1e-8)
  assert.equal(car.hp,hp-100)
  assert.equal(q.hp,100)
  assert.equal(w.events.filter(e=>e.type==='burst'&&e.by===p.id&&e.target===car.id).length,1)
})

test('a vehicle crossing after launch intercepts the projectile before the selected target', () => {
  const {w,q}=range(),car=w.vehicles[0]
  go(w,27,aim)
  go(w,2,{...aim,fire:true})
  Object.assign(car,{x:0,z:128,yaw:0})
  const hp=car.hp
  go(w,20)
  assert.equal(car.hp,hp-100)
  assert.equal(q.hp,100)
  assert.ok(w.events.some(e=>e.type==='burst'&&e.target===car.id))
  assert.equal(w.projectiles.length,0)
})

test('airport tower blocks acquisition and also stops a launched bolt at its actual face', () => {
  const {w,q,v,target}=range()
  w.vehicles=[]
  w.npcs=[]
  w.shops=[]
  Object.assign(v,{x:-11.5,z:98})
  Object.assign(target,{x:-11.5,z:119})
  go(w,27,aim)
  assert.equal(v.target,null)
  assert.equal(v.lock,0)
  target.z=108
  go(w,27,aim)
  assert.equal(v.lock,1)
  go(w,1,{...aim,fire:true})
  target.z=119
  go(w,18)
  const burst=w.events.find(e=>e.type==='burst')
  assert.equal(burst.target,null)
  assert.equal(burst.z,112.6)
  assert.equal(q.hp,100)
  assert.equal(w.projectiles.length,0)
})

test('low flight knocks down a lamp while high flight passes safely overhead', () => {
  for (const y of [1.5,8]) {
    const {w,v}=start('hoverbike')
    w.npcs=[]
    w.shops=[]
    w.vehicles=[]
    Object.assign(v,{x:6.86,z:-26,y,grounded:false,speed:20})
    go(w,5,{z:1})
    assert.equal(w.events.some(e=>e.type==='pole'&&e.id===v.id),y<5.6)
    assert.equal(v.hp,craftStats.hoverbike.hp-(y<5.6?7*.99:0))
  }
})
