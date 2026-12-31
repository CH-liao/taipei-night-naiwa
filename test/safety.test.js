import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {parkedCraft} from '../public/flight.js'
import { World } from '../sim.js'
import { bounds, spawns } from '../public/map.js'
import { seatPose, emptyDamage, repairCost, vehiclePerformance, vehicleStats, vehicleContact, moveBody } from '../public/rules.js'
import { drive, resetDrive } from '../public/driving.js'
import { makeCar, warmCar } from '../public/cars.js'
import { prediction } from '../public/motion.js'
import { person } from '../public/people.js'
import { delta, unpack, stepSeconds as dt } from '../public/sync.js'

function tick(w, count, input = {}) {
  for (let i = 0; i < count; i++) {
    w.input('p', input)
    w.step(dt)
  }
}

function road(kind='apex') {
  const w=new World(), p=w.add('p','甲'), q=w.add('q','乙'), v=w.vehicles.find(a=>a.kind===kind)
  w.npcs=[]; w.shops=[]; w.vehicles=[v]
  Object.assign(v,{x:-42,z:144,yaw:Math.PI/2})
  for (const a of [p,q]) {
    Object.assign(a,{x:v.x,z:v.z+(a===p?2:-2)})
    w.act(a.id,'enter')
    settleDoor(w,a)
  }
  assert.deepEqual(v.seats,[p.id,q.id])
  return {w,p,q,v}
}

function receivers(w){
  const pair=[{},{}]
  let last
  return ()=>{
    const state=structuredClone(w.snapshot())
    const bytes=JSON.stringify({...delta(state,last),full:!last})
    last=unpack({...state,full:true},{})
    for(const peer of pair) {
      unpack(JSON.parse(bytes),peer)
      for(const group of ['players','vehicles','craft','projectiles']) {
        assert.equal(peer[group].size,state[group].length)
        for(const a of state[group]) {
          const {age,...copy}=peer[group].get(a.id)
          const {age:unused,...data}=a
          assert.deepEqual(copy,JSON.parse(JSON.stringify(data)))
        }
      }
    }
    return state.events
  }
}

test('apex at 180 km/h: F once or twice in one tick stays aboard, deliberate exit carries momentum and lands once',()=>{
  const {w,p,q,v}=road(),sync=receivers(w)
  // Start at the exit speed independently of the current acceleration curve.
  tick(w,20)
  v.speed=180/3.6
  tick(w,1,{z:1})
  w.act('p','enter')
  settleDoor(w,w.players.get('p'))
  w.act('p','enter')
  settleDoor(w,w.players.get('p'))
  sync()
  assert.equal(p.exitConfirm,1.8)
  assert.equal(p.vehicle,v.id)
  tick(w,30)
  assert.equal(p.hp,100)
  assert.equal(p.vehicle,v.id)
  assert.equal(p.x,seatPose(v,0).x)
  const start=p.x
  w.act('p','enter')
  settleDoor(w,w.players.get('p'))
  assert.deepEqual(v.seats,[null,'q'])
  assert.ok(p.bail && p.airborne && p.speed>20)
  const events=sync(),pos={},client=prediction(pos)
  const mesh=person({...p,id:'p1'})
  for(let i=0;i<30;i+=2){
    w.act('p','dodge')
    w.act('p','enter')
    settleDoor(w,w.players.get('p'))
    tick(w,2,i<28?{x:-1,jump:true,fire:true}:{})
    events.push(...sync())
    assert.equal(p.vehicle,null)
    assert.equal(q.x,seatPose(v,1).x)
    if(p.bail) {
      client.receive(p,w,i*dt*1000)
      client.frame(dt,{x:-1,jump:true},p,w,(i+1)*dt*1000)
      assert.deepEqual([pos.x,pos.y,pos.z],[p.x,p.y,p.z])
      mesh.userData.update(p,i*dt,2*dt)
      assert.equal(mesh.getObjectByName('held').visible,false)
    }
    if(i<6)assert.equal(p.hp,100)
    if(i===12)assert.equal(p.action,'dodge')
  }
  assert.equal(events.filter(e=>e.type==='bail').length,1)
  assert.equal(events.filter(e=>e.type==='hit'&&e.id===p.id).length,1)
  assert.ok(!events.some(e=>e.type==='shot'||e.type==='swing'))
  assert.ok(p.x>start+8 && p.hp>0 && p.hp<35)
  assert.deepEqual([p.bail,p.airborne,p.vy,p.y,p.exitConfirm],[0,false,0,0,0])
})

test('passenger jump has its own timeout, confirmation and penalty, driver keeps steering',()=>{
  const {w,p,q,v}=road('sedan')
  tick(w,24,{z:1})
  w.act(q.id,'enter')
  settleDoor(w,q)
  tick(w,55,{z:1})
  assert.equal(q.exitConfirm,0)
  assert.equal(p.exitConfirm,0)
  w.act(q.id,'enter')
  settleDoor(w,q)
  assert.equal(q.vehicle,v.id)
  tick(w,5,{z:1})
  w.act(q.id,'enter')
  settleDoor(w,q)
  assert.ok(q.bail)
  tick(w,32,{x:.9,z:.35})
  assert.deepEqual(v.seats,[p.id,null])
  assert.ok(v.steer<-.7 && v.speed>18)
  assert.equal(p.hp,100)
  assert.ok(q.hp>40 && q.hp<77)
})

test('a pinned door cannot exit through a body or boundary until its sweep is clear',()=>{
  const {w,p,q,v}=road('suv')
  Object.assign(v,{x:bounds.maxX-1.25,z:-96,yaw:0})
  tick(w,16)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.deepEqual(v.seats,[p.id,q.id])
  assert.ok(w.events.some(e=>e.id===p.id && e.text?.includes('車門被擋住')))
  const blocker=new World().vehicles[0]
  Object.assign(blocker,{id:'blocker',x:v.x-2.6,z:v.z,yaw:0})
  w.vehicles.push(blocker)
  w.act(q.id,'enter')
  settleDoor(w,q)
  assert.deepEqual(v.seats,[p.id,q.id])
  w.vehicles.pop()
  w.act(q.id,'enter')
  settleDoor(w,q)
  assert.ok(!q.vehicle && w.free(q,{...q}))
  q.z+=3
  // Getting across the centre console would intersect the other seat.
  // Retain the driver until the exposed side has room for the door sweep.
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,v.id)
  v.x-=5
  tick(w,16)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.ok(!p.vehicle && p.x>v.x && w.free(p,{...p}))
  assert.equal(vehicleContact(v,q,.34),null)
  assert.ok(!v.door0 && v.door1)
})

test('a side-slipping scooter needs confirmation and disconnecting at speed cannot bypass landing damage',()=>{
  const {w,p,v}=road('bike')
  tick(w,14)
  v.lateral=-12
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.ok(p.exitConfirm && p.vehicle===v.id)
  const save=w.disconnect(p.id)
  assert.ok(save.bail)
  w.restore(save)
  tick(w,32)
  assert.ok(p.hp<100 && p.hp>0 && !p.bail)
})

for (const kind of ['bike','sedan','apex','suv']) test(kind+' local damage keeps handling intact, damages only private vertices and repairs atomically',()=>{
  const {w,v,p,q}=road(kind)
  const s=vehicleStats[kind],sync=receivers(w),before=sync()
  assert.ok(Array.isArray(before))
  const mesh=makeCar(kind),source=warmCar(kind).closedFrame
  const original=source.attributes.position.array.slice()
  const body=mesh.getObjectByName('coachwork')
  const originalState=w.snapshot().vehicles[0]
  const hit=(x,z)=>w.dent(v,s.hp*.1,null,{x:v.x+z,z:v.z-x})
  hit(0,2)
  assert.deepEqual(originalState.damage,emptyDamage)
  const front=vehiclePerformance(v)
  assert.deepEqual(front,vehiclePerformance({kind}))
  const limp={kind,damage:v.damage,yaw:0},intact={kind,yaw:0}
  for(const trial of [limp,intact]){
    resetDrive(trial)
    for(let i=0;i<30;i++)drive(trial,{z:1},dt)
  }
  assert.equal(limp.speed,intact.speed)
  assert.equal(v.damage.left+v.damage.right+v.damage.rear,0)
  hit(-1,0)
  assert.equal(vehiclePerformance(v).turn,s.turn)
  assert.equal(vehiclePerformance(v).pull,0)
  limp.damage=v.damage
  for(let i=0;i<15;i++)drive(limp,{z:1},dt)
  assert.equal(limp.yaw,0)
  hit(0,-2)
  assert.equal(vehiclePerformance(v).brake,s.brake)
  assert.equal(vehiclePerformance(v).rearGrip,1)
  limp.damage=v.damage
  for(const trial of [limp,intact]){
    resetDrive(trial)
    trial.speed=14
    drive(trial,{z:-1},dt)
  }
  assert.equal(limp.speed,intact.speed)
  hit(1,0)
  assert.equal(vehiclePerformance(v).pull,0)
  assert.ok(Object.values(v.damage).every(n=>n>.19))
  mesh.userData.update(v,1,dt,2)
  assert.notEqual(body.geometry,source)
  assert.ok(body.geometry.attributes.position.array.some((n,i)=>n!==original[i]))
  assert.deepEqual(source.attributes.position.array,original)
  assert.ok(body.geometry.attributes.position.array.every(Number.isFinite))
  if(kind!=='bike')v.broken=0b10000010
  sync()
  const price=repairCost(v), initial=v.hp
  w.act(q.id,'repair')
  v.speed=2
  w.act(p.id,'repair')
  v.speed=0
  p.money=price-1
  w.act(p.id,'repair')
  assert.equal(v.hp,initial)
  p.money=price+1
  w.act(p.id,'repair')
  w.act(p.id,'repair')
  assert.equal(sync().filter(e=>e.type==='repair').length,1)
  assert.deepEqual([p.money,v.hp,v.broken,repairCost(v),v.damage],[1,s.hp,0,0,emptyDamage])
  // Let the entry doors close before comparing the closed frame.
  tick(w,22)
  mesh.userData.update(v,2,dt,2)
  assert.deepEqual(body.geometry.attributes.position.array,source.attributes.position.array)
  mesh.userData.dispose()
})

test('garage call, tuning, switching and recall preserve paid mods and damage without duplicate vehicles',()=>{
  const w=new World(),p=w.add('p','甲')
  const bays=[{x:-42,z:144,yaw:Math.PI/2}]
  assert.equal(w.callCar(p,'apex',bays),null)
  p.garage=['apex','rally']
  const v=w.callCar(p,'apex',bays)
  assert.ok(v && !v.mod)
  function performance(mod){
    p.mods={apex:mod};w.applyMods(p,'apex')
    assert.equal(v.mod,mod)
    const copy={kind:v.kind,mod:v.mod,yaw:0}
    resetDrive(copy)
    for(let i=0;i<30;i++)drive(copy,{z:1},dt)
    return [copy.speed,vehiclePerformance(copy)]
  }
  const base=performance(0),mid=performance(1),top=performance(2)
  assert.ok(base[0]<mid[0] && mid[0]<top[0])
  for(const key of ['turn','accel','speed','brake','frontGrip','rearGrip'])assert.ok(base[1][key]<mid[1][key]&&mid[1][key]<top[1][key])
  w.dent(v,50)
  v.broken=2
  assert.equal(w.callCar(p,'apex',[]),null)
  const other=w.callCar(p,'rally',bays)
  assert.equal(other.mod,0)
  assert.equal(other.hp,vehicleStats.rally.hp)
  const recalled=w.callCar(p,'apex',bays)
  assert.deepEqual([recalled.mod,recalled.hp,recalled.damage,recalled.broken],[2,v.hp,v.damage,2])
  assert.equal(w.vehicles.filter(a=>a.owner===p.id).length,1)
  w.board(p,recalled,0)
  assert.equal(w.callCar(p,'rally',bays),null)
  assert.equal(p.money,1_000_000)
})

test('camped spawns fall back to free sidewalks, retaining the full immunity window',()=>{
  const w=new World(),p=w.add('p','甲')
  const campers=spawns.slice(0,7).map((s,i)=>Object.assign(w.add('c'+i,'乙'),s))
  Object.assign(w.vehicles[0],spawns[7])
  for(const a of campers)a._.recent=4
  p.hp=0
  w.revive(p)
  assert.ok(w.free(p,{...p}) && moveBody(p,0,0,.34))
  assert.ok(spawns.every(s=>Math.hypot(p.x-s.x,p.z-s.z)>3))
  assert.equal(p.protect,5)
  w.hurt(p,100,campers[0],0)
  assert.equal(p.hp,100)
  tick(w,149)
  assert.ok(p.protect>0)
  tick(w,1)
  assert.equal(p.protect,0)
})

function range(){
  const w=new World(()=>0),p=w.add('p','甲'),q=w.add('q','乙')
  const v=w.craft.find(v=>v.kind==='hoverbike')
  Object.assign(p,{x:0,z:114})
  Object.assign(q,{x:0,z:142,protect:0})
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(v.seats[0],p.id)
  return {w,v,p,q}
}
const aim={coax:true,yaw:0,pitch:0}
test('incoming lock, partial warning, countermeasure, cooldown, reacquisition and team exclusion',()=>{
  const {w,p,v,q}=range(),sync=receivers(w)
  const bike=parkedCraft({kind:'hoverbike',x:0,z:142,yaw:0},901)
  bike.hp=50
  w.craft.push(bike)
  w.board(q,bike,0,true)
  p.team=q.team='friend'
  tick(w,27,aim)
  assert.deepEqual([v.target,q.threat],[null,0])
  q.team='rival'
  tick(w,1,aim)
  sync()
  assert.ok(q.threat===1 && q.lockedBy===v.id && q.lockProgress>0 && q.lockProgress<.5)
  w.act(p.id,'jam',q.id)
  assert.equal(p.jamCooldown,0)
  w.act(q.id,'jam')
  assert.deepEqual([v.target,v.lock,q.threat,q.jam,q.jamCooldown],[null,0,0,1.6,10])
  assert.equal(sync().filter(e=>e.type==='jam').length,1)
  tick(w,46,aim)
  assert.equal(v.target,null)
  tick(w,29,aim)
  assert.equal(q.lockProgress,1)
  w.act(q.id,'jam')
  assert.equal(v.target,bike.id)
  tick(w,1,{...aim,fire:true})
  assert.equal(q.threat,2)
  tick(w,20)
  assert.equal(q.hp,0)
  assert.equal(q.threat,0)
})

test('passenger can counter a confirmed incoming missile for both occupants, stream retains unrelated projectiles',()=>{
  const {w,p,v,q}=range(),sync=receivers(w)
  const other=w.add('r','丙'),car=w.vehicles[0]
  Object.assign(car,{x:0,z:142,yaw:0})
  w.board(q,car,0)
  w.board(other,car,1)
  p.team=other.team='team1'
  tick(w,28,aim)
  assert.equal(v.target,null)
  other.team=''
  tick(w,28,aim)
  assert.equal(v.target,car.id)
  assert.deepEqual([q.threat,other.threat],[1,1])
  sync()
  tick(w,1,{...aim,fire:true})
  assert.deepEqual([q.threat,other.threat],[2,2])
  assert.equal(w.projectiles.length,1)
  const unrelated={kind:'throwable',id:'gTest',by:'p',target:null}
  w.projectiles.push(unrelated)
  w.act(other.id,'jam',p.id)
  w.act(q.id,'jam')
  assert.deepEqual(w.projectiles,[unrelated])
  assert.equal(sync().filter(e=>e.type==='jam').length,1)
  assert.deepEqual([q.threat,other.threat,q.jamCooldown,other.jamCooldown],[0,0,0,10])
  assert.equal(car.hp,vehicleStats[car.kind].hp)
})
