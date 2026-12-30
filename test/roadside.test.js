import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { World } from '../sim.js'
import { vehicleStats, vehiclePerformance, seatPose, repairCost, vehicleContact, moveBody, doorAngle } from '../public/rules.js'
import { person } from '../public/people.js'
import { stepSeconds as dt, delta, unpack } from '../public/sync.js'
import { makeCar, warmCar } from '../public/cars.js'
import { buildRoadside } from '../public/props.js'
import { streetProps, curbHeight } from '../public/roadside.js'

function setup(kind='sedan',init={}){
  const w=new World(), p=w.add('a','甲'), v=w.vehicles.find(u=>u.kind===kind)
  Object.assign(v,{x:0,y:0,z:144,yaw:0},init)
  w.npcs=[]
  w.vehicles=[v]
  w.craft=[]
  return {w,p,v}
}
function step(w,n=1){for(let j=0;j<n;j++)w.step(dt)}
function receivers(w){
  let prior
  const a={},b={}
  return ()=>{
    const frame=w.snapshot()
    const packet=JSON.stringify(delta(frame,prior))
    prior=unpack(JSON.parse(packet),prior??{})
    for(const peer of [a,b])unpack(JSON.parse(packet),peer)
    assert.deepEqual(a,b)
    for(const key of ['vehicles','debris','players'])for(const row of frame[key]){
      const remote=a[key].get(row.id)
      for(const attr of Object.keys(row)){
        if(attr==='age'||attr==='inventory')continue
        assert.deepEqual(remote[attr],row[attr],attr)
      }
    }
    return a
  }
}

test('every tyre takes an aimed shot, progressive pressure loss is visual and steering stays straight',()=>{
  let shots=0
  for(const [kind,s] of Object.entries(vehicleStats))for(const [i,[x,r,z,t]] of s.axles.entries()){
    assert.deepEqual(s.axles,warmCar(kind).axles)
    const {w,p,v}=setup(kind)
    const send=receivers(w),side=x<0?-1:1
    Object.assign(p,{x:side*4,y:0,z:v.z+z})
    w.give(p,2)
    send()
    const original=v.pressure
    w.input(p.id,{yaw:-side*Math.PI/2,pitch:Math.atan2(r-1.48,4-Math.abs(x)-t/2),aim:true,fire:true})
    step(w)
    assert.equal(w.events.find(e=>e.type==='tyre')?.wheel,i,kind)
    assert.equal(v.punctures,1<<i)
    assert.equal(v.hp,s.hp-35)
    w.input(p.id,{})
    step(w,11)
    send()
    assert.ok(v.pressure[i]>.6&&v.pressure[i]<.8)
    assert.equal(original[i],1)
    step(w,42)
    send()
    for(let j=0;j<4;j++)assert.equal(v.pressure[j],j===i?0:1)
    const flat=vehiclePerformance(v)
    assert.deepEqual(flat,vehiclePerformance({kind}))
    assert.equal(flat.frontGrip,1)
    assert.equal(flat.rearGrip,1)
    assert.equal(flat.pull,0)
    const mesh=makeCar(kind),m=new T.Matrix4()
    mesh.userData.update(v,1,dt,1)
    mesh.getObjectByName('wheels').getMatrixAt(i,m)
    assert.ok(m.elements[5]<r*.82)
    mesh.userData.dispose()
    shots++
  }
  assert.equal(shots,42)
})

test('curb rise and rebound move both riders with the sprung cabin; rapid crossings are still sampled',()=>{
  for(const speed of [6,52]){
    const {w,p,v}=setup('apex',{x:19,z:-3,speed,yaw:Math.PI})
    const q=w.add('b','乙')
    w.board(p,v,0);w.board(q,v,1)
    assert.equal(curbHeight(v.x,-6.66),.082)
    let lift=0,dive=0
    for(let j=0;j<20;j++){
      step(w)
      lift=Math.max(lift,v.spring)
      dive=Math.min(dive,v.pitchRoad)
      for(const a of [p,q])assert.equal(a.y,seatPose(v,a.seat).y)
      if(v.z< -5.8)break
    }
    assert.ok(lift>.001&&dive<-.001)
  }
})

test('cone and bin contacts kick the springs, topple once, synchronize snapshots and restore only in clear space',()=>{
  const scene=new T.Group(),update=buildRoadside(scene),initial=new World()
  for(const prop of streetProps){
    assert.ok(moveBody({...prop},0,0,prop.radius))
    assert.ok(!initial.vehicles.some(v=>vehicleContact(v,prop,prop.radius)),prop.id)
  }
  for(const [kind,x,z,yaw] of [['cone',12,5.8,Math.PI/2],['bin',30,-3,Math.PI]]){
    const {w,p,v}=setup('sedan',{x,z,yaw,speed:7})
    w.board(p,v,0)
    const send=receivers(w)
    send()
    let lift=0
    for(let j=0;j<24;j++){step(w);lift=Math.max(lift,v.spring)}
    assert.ok(w.events.some(e=>e.type==='prop'&&e.kind===kind))
    assert.ok(lift>0)
    const prop=streetProps.find(o=>o.kind===kind)
    const before=send()
    update(before.debris)
    const mesh=scene.getObjectByName(kind),m=new T.Matrix4()
    mesh.getMatrixAt(0,m)
    assert.ok(Math.abs(m.elements[5])<.001)
    assert.equal(before.debris.get(prop.id).tilt,Math.PI/2)
    Object.assign(v,{x:prop.x,z:prop.z})
    w.roadsideStep(25)
    assert.ok(w.debris.has(prop.id))
    Object.assign(v,{x:44,z:0})
    w.roadsideStep(dt)
    assert.equal(send().debris.size,0)
    update(before.debris)
    mesh.getMatrixAt(0,m)
    assert.equal(m.elements[5],1)
  }
})

test('a fallen cone clears the centre tunnel, then a wheel flattens it only once',()=>{
  const {w,p,v}=setup('sedan',{x:0,z:144,speed:6})
  const prop=streetProps[0]
  const [x,,z]=vehicleStats.sedan.axles[0]
  const item={id:prop.id,x:0,y:prop.radius,z:v.z+z-prop.radius,yaw:0,tilt:Math.PI/2,
    _:{prop,age:4,vx:0,vy:0,vz:0}}
  w.debris.set(prop.id,item)
  w.board(p,v,0)
  step(w)
  assert.equal(item.crushed,undefined)
  item.x=x
  step(w,3)
  assert.ok(item.crushed&&item.y<.1&&v.spring>.005)
  assert.equal(w.events.filter(e=>e.crushed).length,1)
})

test('hard crash breaks the impacted screen and headlights, emits real shards and smoke, repair restores the cached body',()=>{
  const {w,p,v}=setup('apex',{x:13,z:4.4,speed:60})
  w.board(p,v,0)
  step(w)
  const e=w.events.find(e=>e.type==='glass')
  assert.equal(e.pane,0)
  assert.equal(v.broken,1)
  assert.equal(v.lightsBroken,3)
  assert.equal(v.damage.front,1)
  const mesh=makeCar(v.kind),body=mesh.getObjectByName('coachwork')
  const original=warmCar(v.kind).closedFrame
  mesh.userData.shatter(e)
  mesh.userData.update(v,.01,dt,4)
  assert.ok(mesh.getObjectByName('glassDebris').count>0)
  assert.ok(mesh.getObjectByName('engineSmoke').visible)
  assert.equal(mesh.getObjectByName('headlightPool').visible,false)
  assert.notEqual(body.geometry,original)
  // Damage deforms the panel and darkens the glass without remapping the paint atlas.
  for(const channel of ['position','color'])
    assert.notDeepEqual(body.geometry.attributes[channel].array,original.attributes[channel].array)
  Object.assign(v,{speed:0,spin:0,lateral:0,pressure:[0,1,1,1],punctures:1})
  p.money=5000
  const price=repairCost(v)
  w.act(p.id,'repair')
  assert.equal(p.money,5000-price)
  assert.deepEqual([v.lightsBroken,v.punctures,v.broken],[0,0,0])
  assert.deepEqual(v.pressure,[1,1,1,1])
  step(w,16)
  mesh.userData.update(v,.61,dt,4)
  assert.equal(mesh.getObjectByName('vehicleSignals').count,15)
  assert.equal(mesh.getObjectByName('engineSmoke').visible,false)
  assert.equal(body.geometry,original)
  step(w,24)
  mesh.userData.update(v,1.41,dt,4)
  assert.equal(mesh.getObjectByName('vehicleSignals').visible,false)
  mesh.userData.dispose()
})

test('blocked opening is a short tug only, the hinge stops at the true clearance and both peers keep the seat',()=>{
  const {w,p,v}=setup(),q=w.add('b','乙'),u=new World().vehicles[0]
  const send=receivers(w)
  w.board(p,v,0);w.board(q,v,1)
  step(w,16)
  Object.assign(u,{id:'other',x:v.x+vehicleStats[v.kind].w+.125,y:v.y,z:v.z,yaw:0})
  w.vehicles.push(u)
  w.act(p.id,'enter')
  step(w,5)
  const peer=send().vehicles.get(v.id),angle=doorAngle(peer.door1,1,peer)
  assert.ok(v.stuck1>0 && angle<-.01 && angle>-.095)
  assert.deepEqual(peer.seats,[p.id,q.id])
  const mesh=makeCar(v.kind)
  mesh.userData.update(peer,dt,dt,1)
  assert.equal(mesh.getObjectByName('door1').rotation.y,angle)
  step(w,8)
  assert.equal(doorAngle(v.door1,1,v),0)
  u.x+=1.03
  w.act(p.id,'enter')
  assert.ok(p.transfer?.out)
  step(w,Math.ceil(p.transfer.duration/dt))
  assert.equal(p.vehicle,null)
  assert.ok(v.limit1>.5&&v.limit1<1.31)
  assert.equal(send().vehicles.get(v.id).limit1,v.limit1)
  mesh.userData.dispose()
})

test('low/high/off, engine, reverse, indicators, hazards, braking and a single broken corner stay independent',()=>{
  for(const kind of Object.keys(vehicleStats)){
    const {w,v,p}=setup(kind), car=makeCar(kind)
    w.board(p,v,0)
    const render=(time=.1)=>car.userData.update(v,time,dt,4)
    const pool=car.getObjectByName('headlightPool')
    const paint=car.getObjectByName('coachwork').material
    const source=paint.emissiveMap.image.data.slice()
    const act=value=>w.act(p.id,'vehicle',value)
    render()
    const dim=pool.scale.y
    assert.ok(pool.visible)
    act('beam');render()
    assert.ok(pool.visible&&pool.scale.y>dim*1.8)
    act('beam');render()
    assert.equal(pool.visible,false)
    assert.deepEqual(paint.emissiveMap.image.data,source)
    const dark=car.getObjectByName('coachwork').material.emissiveMap.image.data
    assert.equal(dark[20]+dark[21]+dark[22],0)
    act('beam');act('engine');render()
    assert.equal(pool.visible,false)
    act('engine');act(1);render()
    const signals=car.getObjectByName('vehicleSignals'),m=new T.Matrix4()
    assert.equal(signals.count,2)
    for(let i=0;i<signals.count;i++){signals.getMatrixAt(i,m);assert.ok(m.elements[12]<0)}
    render(.6)
    assert.equal(signals.count,0)
    act(2);render()
    for(let i=0;i<signals.count;i++){signals.getMatrixAt(i,m);assert.ok(m.elements[12]>0)}
    act(3);render()
    assert.equal(signals.count,4)
    v.lightsBroken=1
    render()
    assert.equal(signals.count,3)
    assert.ok(pool.position.x>0)
    act(3)
    v.speed=-1
    render()
    assert.equal(signals.count,2)
    v.braking=1
    render()
    assert.equal(signals.count,4)
    car.userData.dispose()
  }
})

test('right seat looks outside, turns toward driver, gestures, braces and pitches forward when braking',()=>{
  const model=person({id:'r'})
  const pose=(age,extra={})=>{
    const s={id:'r',vehicle:'v',seat:1,kind:'sedan',action:'drive',hp:100,age,weapon:0,yaw:0,speed:8,...extra}
    model.userData.update(s,age,dt)
    model.updateMatrixWorld()
    const at=name=>model.getObjectByName(name).getWorldPosition(new T.Vector3())
    return {look:model.getObjectByName('head').rotation.y,head:at('head'),fist:at('leftFist')}
  }
  const rest=pose(4)
  assert.ok(pose(2).look>.5&&pose(6).look<-.3)
  assert.ok(pose(6).fist.distanceTo(rest.fist)>.2)
  assert.ok(pose(4,{braking:1}).head.z>rest.head.z+.05)
  assert.ok(Math.abs(pose(4,{steer:1}).head.x-rest.head.x)>.035)
  assert.ok(pose(4,{hit:.36}).fist.y>rest.fist.y+.2)
})

for(const op of ['enter','rescue'])test('river entry floats then sinks; '+op+' frees one seat and the passenger auto-escapes before respawn',()=>{
  const {w,p,v}=setup('sedan',{x:-103,z:188,yaw:-Math.PI/2,speed:18})
  const q=w.add('b','乙')
  w.board(p,v,0);w.board(q,v,1)
  const send=receivers(w)
  send()
  step(w,10)
  assert.ok(v.sinking>0&&v.y>-.9&&v.hp)
  assert.equal(w.events.filter(e=>e.type==='splash').length,1)
  assert.ok(send().vehicles.get(v.id).sinking>0)
  w.act(p.id,op)
  assert.ok(p.swimming&&!p.vehicle)
  assert.equal(q.vehicle,v.id)
  assert.deepEqual(v.seats,[null,q.id])
  assert.notEqual(w.board(p,v,0),true)
  assert.ok(!p.vehicle)
  step(w,80)
  assert.ok(q.swimming&&!q.vehicle&&q.hp===100&&p.hp===100)
  assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>.68)
  assert.ok(send().vehicles.get(v.id).y< -1)
  step(w,65)
  assert.ok(!v.hp&&v.y< -3&&v.respawn>0)
  assert.ok(!w.events.some(e=>e.type==='boom'))
  step(w,480)
  assert.equal(v.sinking,0)
  assert.equal(v.hp,vehicleStats[v.kind].hp)
  assert.equal(v.x,v._.home.x)
  assert.equal(v.z,v._.home.z)
  send()
})
