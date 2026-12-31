import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {basins,poolAt} from '../public/exploration.js'
import {marinas,water,ground} from '../public/map.js'
import {craftStats,traceScene,eyeHeight} from '../public/rules.js'
import {delta,unpack,stepSeconds as dt} from '../public/sync.js'
import {person} from '../public/people.js'
import {prediction} from '../public/motion.js'
import {Box3} from 'three'

// Door/ladder transitions are authoritative. Let them complete before
// issuing a second boarding request or inspecting the new seat.
function finishTransfer(world,p){
  for(let n=0;p.transfer&&n<240;n++)world.step(dt)
  assert.ok(!p.transfer)
}
function cabin(kind){
  const world=new World(()=>0),pilot=world.add('p1','駕駛'),passenger=world.add('p2','乘客')
  const v=world.craft.find(v=>v.kind===kind)
  const start=kind==='boat'?{x:-105.1,z:-7}:{x:63,z:120}
  for(const p of [pilot,passenger]){
    Object.assign(p,start)
    world.act(p.id,'enter')
    finishTransfer(world,p)
  }
  assert.deepEqual(v.seats,[pilot.id,passenger.id])
  for(let i=0;i<15;i++)world.step(dt)
  Object.assign(v,kind==='boat'?{x:-115.38,z:3.17}:{x:-124,z:20,y:20,grounded:false})
  world.step(dt)
  return {world,pilot,passenger,v}
}

function verifyPeers(world){
  const peers=[{},{}]
  let previous
  return ()=>{
    const frame=structuredClone(world.snapshot()),wire=JSON.stringify({...delta(frame,previous),full:!previous})
    previous=unpack({...frame,full:true},{})
    for(const remote of peers){
      unpack(JSON.parse(wire),remote)
      for(const p of frame.players){
        const a=remote.players.get(p.id)
        for(const key of ['vehicle','seat','swimming','parachute','rescue','hp'])assert.equal(a[key],p[key])
      }
      for(const v of frame.craft){
        const craft=remote.craft.get(v.id)
        assert.deepEqual(craft.seats,v.seats)
        assert.equal(craft.returning,v.returning)
        for(const [i,id] of craft.seats.entries())if(id){
          assert.equal(remote.players.get(id).seat,i)
          assert.equal(remote.players.get(id).vehicle,v.id)
        }
      }
    }
  }
}

for(const kind of ['boat','heli']){
  test(kind+' · disconnected pilot, passenger retained for 80 s, safe return and free exit',()=>{
    const {world,pilot,passenger,v}=cabin(kind),sync=verifyPeers(world)
    sync()
    const offline=world.disconnect(pilot.id)
    assert.equal(offline.vehicle,null)
    world.step(dt)
    assert.equal(v.returning,true)
    sync()
    let arrived
    for(let t=0;t<80;t++){
      for(let i=0;i<30;i++)world.step(dt)
      if(!v.returning&&v.grounded&&world.exitSpot(passenger,v))arrived??=t+1
      assert.deepEqual(v.seats,[null,passenger.id])
      assert.equal(passenger.vehicle,v.id)
      if(t%10===0)sync()
    }
    assert.ok(arrived<45,'return delay '+arrived)
    assert.equal(v.hp,craftStats[v.kind].hp)
    assert.ok(world.restore(offline))
    assert.equal(offline.vehicle,null)
    assert.deepEqual(v.seats,[null,passenger.id])
    world.act(passenger.id,'enter')
    finishTransfer(world,passenger)
    assert.equal(passenger.vehicle,null)
    assert.equal(passenger.y,0)
    assert.ok(world.free(passenger,{...passenger}))
    sync()
  })

  test(kind+' · death, quit and transient disconnect allow a single transfer without stealing a seat on restore',()=>{
    for(const reason of ['death','quit','disconnect']){
      const {world,pilot,passenger,v}=cabin(kind)
      const sync=verifyPeers(world)
      sync()
      world.act(passenger.id,'takeOver')
      assert.deepEqual(v.seats,[pilot.id,passenger.id])
      if(reason==='death')world.hurt(pilot,150,null,0)
      if(reason==='quit')world.remove(pilot.id)
      if(reason==='disconnect')world.disconnect(pilot.id)
      world.step(dt)
      assert.deepEqual(v.seats,[null,passenger.id])
      world.act(passenger.id,reason==='death'?'enter':'takeOver')
      assert.equal(passenger.seat,0)
      assert.deepEqual(v.seats,[passenger.id,null])
      if(reason==='disconnect'){
        assert.ok(world.restore(pilot))
        assert.equal(world.restore(pilot),undefined)
        assert.equal(pilot.vehicle,null)
      }
      sync()
      for(let i=0;i<140;i++){
        world.input(passenger.id,{z:1,jump:true})
        world.step(dt)
      }
      assert.equal(v.returning,false)
      assert.deepEqual(v.seats,[passenger.id,null])
      assert.equal(passenger.vehicle,v.id)
      if(reason==='death')assert.ok(pilot.hp&&!pilot.vehicle)
      if(reason==='quit')assert.ok(!world.players.has(pilot.id))
      sync()
    }
  })
}

test('a two-press exit opens the chute, transitions to swimming and gets a swimmer back to a pier without healing',()=>{
  const {world,passenger:p,v}=cabin('heli'),sync=verifyPeers(world)
  world.act(p.id,'enter')
  world.act(p.id,'enter')
  assert.ok(p.exitConfirm>0&&p.vehicle)
  for(let n=0;n<6;n++)world.step(dt)
  world.act(p.id,'enter')
  assert.equal(p.vehicle,null)
  assert.ok(p.parachute&&p.airborne&&v.seats[1]===null)
  sync()
  const x=p.x
  for(let n=0;n<240;n++){
    world.input(p.id,{x:-1,glideX:1,glideZ:0,yaw:0})
    world.step(dt)
  }
  assert.ok(p.swimming&&!p.parachute&&!p.airborne&&p.x<x-16)
  assert.ok(p.y<water[0].y)
  sync()
  p.hp=61
  world.input(p.id,{})
  world.act(p.id,'rescue')
  assert.ok(p.rescue>0)
  for(let i=0;i<91;i++)world.step(dt)
  assert.ok(!p.swimming&&!p.rescue)
  assert.ok(marinas.some(m=>Math.hypot(m.x-p.x,m.z-p.z)<=3.1))
  assert.equal(p.hp,61)
  sync()
})

test('emergency exit to the river, reboarding and climbing to a pier all release exactly one seat',()=>{
  const {world,pilot,passenger:p,v}=cabin('boat')
  world.act(p.id,'rescue')
  assert.ok(p.swimming&&!p.vehicle)
  assert.deepEqual(v.seats,[pilot.id,null])
  for(let i=0;i<16;i++)world.step(dt)
  world.act(p.id,'enter')
  finishTransfer(world,p)
  assert.equal(p.vehicle,v.id)
  assert.ok(!p.swimming&&!p.parachute)
  assert.deepEqual(v.seats,[pilot.id,p.id])
  world.act(p.id,'rescue')
  Object.assign(p,{x:-110,z:-7})
  for(let i=0;i<30;i++){
    world.input(p.id,{x:1})
    world.step(dt)
  }
  assert.ok(p.swimming&&!p.climb&&p.x< -107.5)
  for(let i=0;i<40;i++){
    world.input(p.id,{x:1,jump:true})
    world.step(dt)
  }
  assert.ok(!p.swimming&&!p.vehicle&&p.x>=-105.1)
  assert.ok(!p.airborne&&p.y===0)
})

test('a chute lands on dry ground, interrupted requests never teleport or refill the player',()=>{
  const {world,passenger:p,v}=cabin('heli')
  Object.assign(v,{x:4,z:122,y:13})
  world.act(p.id,'rescue')
  assert.ok(p.parachute)
  for(let i=0;i<210&&p.parachute;i++)world.step(dt)
  assert.ok(!p.airborne&&!p.parachute&&!p.swimming)
  assert.equal(p.y,0)
  for(let i=0;i<26;i++)world.step(dt)
  world.act(p.id,'rescue')
  assert.ok(p.rescue>0)
  world.input(p.id,{x:1})
  world.step(dt)
  assert.equal(p.rescue,0)
  world.input(p.id,{})
  world.step(dt)
  world.act(p.id,'rescue')
  assert.ok(p.rescue>0)
  world.hurt(p,14,null,0)
  world.step(dt)
  assert.ok(!p.rescue&&p.hp===86)
  for(let i=0;i<30;i++)world.step(dt)
  world.act(p.id,'rescue')
  const prior={...p}
  for(let i=0;i<91;i++)world.step(dt)
  assert.ok(!p.rescue&&p.hp===86)
  assert.ok(Math.hypot(p.x-prior.x,p.z-prior.z)>.5)
})

test('swimming and canopy models animate and local prediction never places a swimmer on the road',()=>{
  const {world,passenger:p}=cabin('heli'),model=person(p)
  world.act(p.id,'rescue')
  model.userData.update(p,.1,dt)
  const chute=model.getObjectByName('parachute')
  assert.ok(chute.visible)
  p.chuteTime=p.age=.55
  model.userData.update(p,.55,dt)
  assert.ok(new Box3().setFromObject(chute).max.y>4.2)
  for(let i=0;i<240&&!p.swimming;i++)world.step(dt)
  assert.ok(p.swimming)
  const fist=model.getObjectByName('leftFist')
  model.userData.update(p,6,dt)
  assert.ok(!chute.visible&&!model.getObjectByName('held').visible)
  model.updateMatrixWorld()
  const first=fist.matrixWorld.clone()
  model.userData.update(p,6.3,dt)
  model.updateMatrixWorld()
  assert.notDeepEqual(first.elements,fist.matrixWorld.elements)
  const pos={},motion=prediction(pos)
  motion.receive(p,world,0,true)
  for(let i=0;i<12;i++)motion.frame(dt,{x:1},p,world,i*33)
  assert.equal(pos.y,p.y)
  assert.equal(pos.x,p.x)
})

test('autopilot clears the quay pier before turning and lands under the bridge or away from overhead hazards',()=>{
  for(const [kind,x,y,z,yaw] of [
    ['boat',-113,-.52,-74,0],['boat',-112,-.52,-20,0],['boat',-111,-.52,-17,Math.PI/2],
    ['heli',-75,.5,0,0],['heli',6.86,10,-24,0],['heli',151,10,132,0]
  ]){
    const {world,pilot,passenger,v}=cabin(kind)
    Object.assign(v,{x,y,z,yaw})
    world.step(dt)
    world.disconnect(pilot.id)
    for(let i=0;i<45*30;i++){
      world.step(dt)
      assert.deepEqual(v.seats,[null,passenger.id])
      if(v.grounded&&!v.returning&&world.exitSpot(passenger,v))break
    }
    const label=[kind,x,y,z].join(' ')
    assert.ok(!v.returning&&v.grounded,label)
    assert.equal(v.hp,craftStats[kind].hp,label)
    assert.equal(passenger.hp,100)
    world.act(passenger.id,'enter')
    finishTransfer(world,passenger)
    assert.equal(passenger.vehicle,null,label)
    assert.ok(world.free(passenger,{...passenger}),label)
  }
})

test('a shot from the bank reaches a swimmer at the waterline, including the forward head during a stroke',()=>{
  for(const [speed,aimZ,part] of [[0,0,'chest'],[0,.29,'head'],[2.6,.63,'head']]){
    const w=new World(),p=w.add('p','射手'),q=w.add('q','泳者')
    Object.assign(p,{x:-103,y:0,z:0,protect:0})
    Object.assign(q,{x:-123,y:water[0].y-1.18,z:0,yaw:0,speed,armor:0,helmet:0,protect:0,swimming:true})
    w.give(p,2)
    const input={fire:true,aim:true,yaw:Math.atan2(-20,aimZ),pitch:Math.atan2(-.15-eyeHeight(p),Math.hypot(20,aimZ))}
    w.input(p.id,input)
    w.step(dt)
    const hit=w.events.find(e=>e.type==='hit'&&e.id===q.id)
    assert.equal(hit?.part,part)
    assert.ok(hit.distance>19.8&&hit.distance<20.2)
    // Pistol at 20 m, halfway through its first 12–32 m falloff band.
    assert.equal(hit.damage,part==='head'?81:32)
    assert.ok(hit.point.y<0&&hit.point.y>water[0].y)
    assert.equal(q.hp,100-hit.damage)
    verifyPeers(w)()
  }
  const downward=x=>traceScene(null,{x,y:1.6,z:0},{x:0,y:-1,z:0},5,[],[]).end.y
  assert.equal(downward(-103),0)
  assert.ok(Math.abs(downward(-123)-water[0].y)<1e-6)
})

test('U returns to a clear rim of the same pool or hot spring, including while bathing',()=>{
  const w=new World(),p=w.add('p','泳客')
  for(const [cx,cz] of basins){
    const bath=cz<0
    Object.assign(p,{x:cx+5.19,z:cz+.58,y:bath?36:-1.3,swimming:!bath,airborne:false,speed:0})
    p._.rescueDelay=0
    if(bath){w.act(p.id,'use');assert.ok(p.bathing)}
    w.act(p.id,'rescue')
    for(let i=0;i<92;i++)w.step(dt)
    const r=Math.hypot(p.x-cx,p.z-cz)
    assert.ok(r>=13.39&&r<=14.61)
    assert.ok(!poolAt(p.x,p.z)&&!p.swimming&&!p.bathing&&!p.rescue&&!p.ring)
    assert.equal(p.y,ground(p.x,p.z))
    assert.ok(w.free(p,{x:p.x,y:p.y,z:p.z}))
  }
})

test('a blocked pool bank never falls through to a marina or unrelated spawn',()=>{
  const w=new World(),p=w.add('p','泳客')
  Object.assign(p,{x:150,z:1697,y:-1.06,swimming:true})
  w.act(p.id,'rescue')
  const clear=w.safeAt.bind(w)
  w.safeAt=()=>false
  for(let i=0;i<91;i++)w.step(dt)
  assert.ok(!p.rescue&&p.swimming&&poolAt(p.x,p.z))
  w.safeAt=clear
  w.act(p.id,'rescue')
  for(let i=0;i<91;i++)w.step(dt)
  assert.ok(!p.swimming&&Math.abs(p.x-150)>4.55&&Math.abs(p.z-1704)<15)
})
