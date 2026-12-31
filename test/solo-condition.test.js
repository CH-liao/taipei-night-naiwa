import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {callCraft} from '../summon-system.js'
import {garage} from '../public/map.js'
import {craftSpecs, fleetSpecs, conditionPercent, vehicleHealth, repairCost, nearestCar, tach} from '../public/rules.js'
import {driverPrediction} from '../public/driver-prediction.js'
import {navigate} from '../public/flight.js'
import {drive} from '../public/driving.js'
import {operate,serviceTick} from '../fleet-operations.js'
import {wireNumber} from '../public/sync.js'

const dt=1/30
function spent(w,v){
  w.dent(v,v.hp*.5,null)
  check(v)
  assert.ok(w.events.every(e=>e.type!=='boom'))
}
function check(v){
  assert.ok(!v.depleted,v.kind)
  assert.ok(vehicleHealth(v)>0&&vehicleHealth(v)<fleetSpecs[v.kind].hp,v.kind)
  assert.ok(conditionPercent(v.hp,fleetSpecs[v.kind].hp)>0)
  assert.ok(!v.destroyed&&!v.respawn)
}
function buy(kind){
  const w=new World(),p=w.add('pilot','單人')
  Object.assign(p,{x:garage.x,z:garage.z+2,y:0})
  w.act(p.id,'order',kind)
  const v=(craftSpecs[kind]?w.craft:w.vehicles).find(a=>a.kind===kind&&a.owner===p.id)
  assert.ok(v,kind)
  return {w,p,v}
}
test('damaged but operational · all 60 purchases preserve occupants, controls, further damage and optional one-time service',()=>{
  assert.equal(Object.keys(fleetSpecs).length,68)
  for(const [kind,s] of Object.entries(fleetSpecs)){
    if(s.facility)continue
    const {w,p,v}=buy(kind)
    w.board(p,v,0)
    assert.equal(v.seats[0],p.id,kind)
    const healthy=structuredClone(v)
    spent(w,v)
    assert.deepEqual([v.seats[0],p.hp,p.vehicle],[p.id,100,v.id],kind)
    assert.ok(repairCost(v)>0)
    const collection=craftSpecs[kind]?'craft':'vehicles'
    const record=w.snapshot()[collection].find(r=>r.id===v.id)
    check(JSON.parse(JSON.stringify(record,wireNumber)))
    const depleted=structuredClone(v)
    for(let i=0;i<(['heli','tandem','gunship'].includes(kind)?123:33);i++){
      const controls={z:1,rotorStart:true,sprint:true,x:i<8?.2:0,jump:!!craftSpecs[kind]}
      for(const car of [healthy,depleted]){
        if(craftSpecs[kind])navigate(car,controls,dt,[],()=>{},()=>true)
        else drive(car,controls,dt)
      }
      for(const key of ['speed','yaw','lateral','spin','vy','y','rpm','steer','braking'])assert.equal(healthy[key],depleted[key],kind+' '+key)
    }
    assert.ok(depleted.speed>0||depleted.vy>0,kind)
    const before={...v.damage}
    w.dent(v,30,null,{x:v.x+Math.cos(v.yaw),y:v.y+.6,z:v.z-Math.sin(v.yaw)})
    assert.ok(v.damage.right>(before.right||0),kind)
    check(v)
    const price=repairCost(v)
    p.money=price-1
    w.act(p.id,'repair')
    check(v)
    p.money=price+1
    w.act(p.id,'repair')
    w.act(p.id,'repair')
    assert.equal(p.money,1,kind)
    assert.equal(vehicleHealth(v),s.hp)
    assert.equal(v.depleted,false)
    assert.equal(repairCost(v),0)
  }
})
test('damaged but operational · predicted accelerator, reverse, doors, shooting and re-entry still work',()=>{
  const {w,p,v}=buy('sedan')
  w.npcs=[];w.craft=[];w.vehicles=[v]
  Object.assign(v,{x:0,z:144,yaw:0,surface:'asphalt'})
  w.board(p,v,0)
  spent(w,v)
  const prediction=driverPrediction()
  prediction.receive(p,0,w.tick,true,[v],new Map())
  const input={z:1,sprint:true,seq:1}
  prediction.send(input,0)
  const shown=prediction.frame(dt,input,p,33)
  w.input(p.id,input);w.step(dt)
  check(shown)
  assert.ok(v.speed>0&&Math.abs(shown.speed-v.speed)<.001)
  assert.doesNotMatch(tach(shown),/熄火/)
  let stopped=false
  for(let j=0;j<20;j++){
    w.input(p.id,{z:-1});w.step(dt)
    if(v.speed===0)stopped=true
    if(v.speed<0)assert.ok(stopped)
  }
  assert.ok(stopped)
  assert.ok(v.speed<0)
  for(let j=0;j<24;j++){w.input(p.id,{brake:true});w.step(dt)}
  assert.equal(v.speed,0)
  w.act(p.id,'enter')
  const halfway=Math.floor(p.transfer.duration/(2*dt))
  for(let frame=0;frame<halfway;frame++)w.step(dt)
  assert.ok(v.door0||v.door1)
  assert.equal(p.vehicle,v.id)
  for(let frame=halfway;p.transfer&&frame<104;frame++)w.step(dt)
  assert.equal(p.vehicle,null)
  assert.equal(nearestCar(p,w.vehicles,[],w.players),v)
  assert.ok(!v.door0&&!v.door1)
  const from={x:v.x-4,y:v.y+.45,z:v.z}
  const hit=w.trace(p,from,{x:1,y:0,z:0},7)
  assert.equal(hit.target,v)
  // Wait briefly before interacting with the same vehicle again.
  for(let j=0;j<18;j++){w.input(p.id,{});w.step(dt)}
  w.act(p.id,'enter')
  for(let frame=0;p.transfer&&frame<104;frame++)w.step(dt)
  assert.equal(p.vehicle,v.id)
  check(v)
})
test('damaged but operational · private garage and M recall retain wear without triggering removal or replacement delays',()=>{
  const w=new World(),p=w.add('p','單人')
  p.garage=['apex','rally']
  const bays=[{x:-42,z:144,yaw:Math.PI/2}]
  const v=w.callCar(p,'apex',bays)
  spent(w,v);v.broken=7
  assert.equal(w.callCar(p,'rally',bays).depleted||false,false)
  const recalled=w.callCar(p,'apex',bays)
  check(recalled)
  assert.equal(recalled.broken,7)
  recalled._.abandoned=71
  w.step(dt)
  assert.ok(!w.vehicles.includes(recalled))
  check(w.callCar(p,'apex',bays))
  for(const kind of ['sedan','hoverbike','boat']){
    const a=callCraft(w,p,kind)
    assert.ok(a,kind)
    spent(w,a)
    w.time+=15
    const b=callCraft(w,p,kind)
    assert.ok(b,kind)
    assert.notEqual(a.id,b.id)
    check(b)
    assert.deepEqual(a.damage,b.damage)
    w.time+=15
  }
})
test('damaged but operational · fire engine recovery, rear wing and independent river rescue still work',()=>{
  const {w,p,v}=buy('f1')
  w.board(p,v,0);spent(w,v)
  v.speed=26
  assert.equal(v.frontWing,.875)
  operate(w,p,'mode')
  assert.equal(v.mode,1)
  Object.assign(v,{x:385,y:0,z:-940})
  const fire={kind:'firetruck',x:v.x,z:v.z-9,y:v.y,yaw:0,seats:[p.id],mode:1,_:{}}
  serviceTick(w,fire,dt)
  assert.ok(Math.abs(vehicleHealth(v)-280*.518)<1e-5)
  assert.equal(v.depleted,false)
  spent(w,v)
  Object.assign(v,{x:-103,z:102,y:0,yaw:-Math.PI/2,speed:18})
  for(let j=0;j<10;j++){w.input(p.id,{z:1});w.step(dt)}
  assert.ok(v.sinking>0&&!v.depleted)
  w.act(p.id,'enter')
  assert.ok(p.swimming&&!p.vehicle&&p.hp===100)
  for(let j=0;j<140;j++)w.step(dt)
  assert.equal(v.hp,0)
  assert.ok(v.respawn>0)
})
test('damaged but operational · ordinary impacts retain the driver, severe lateral rollover can still be righted',()=>{
  const {w,p,v}=buy('suv')
  w.vehicles=[v];w.npcs=[];w.craft=[]
  Object.assign(v,{x:0,z:144,yaw:0,speed:13})
  w.board(p,v,0)
  spent(w,v)
  w.crash(v,null,{nx:0,nz:-1},p)
  assert.ok(v.speed<0)
  assert.deepEqual([p.vehicle,p.hp,v.roll],[v.id,100,0])
  check(v)
  Object.assign(v,{speed:0,lateral:18})
  v._.crash=0
  w.crash(v,null,{nx:-1,nz:0},p)
  assert.ok(v.roll&&!p.vehicle)
  assert.equal(w.events.filter(e=>e.type==='crash').length,2)
  assert.ok(!w.events.some(e=>e.type==='boom'))
  w.act(p.id,'enter')
  assert.equal(v.roll,0)
  check(v)
  for(let i=0;i<18;i++)w.step(dt)
  w.act(p.id,'enter')
  for(let frame=0;p.transfer&&frame<104;frame++)w.step(dt)
  assert.equal(p.vehicle,v.id)
})
