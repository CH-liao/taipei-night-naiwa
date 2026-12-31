import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {killDetails} from '../public/feedback.js'
import {gunOf,stations,fighterMissile} from '../public/gunnery.js'
import {navigate as radar} from '../public/navigation.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {fleetSpecs,lockPoint} from '../public/rules.js'
import {bridgeY} from '../public/world-regions.js'
import {sailings,passage} from '../public/harbor-life.js'
import {waters} from '../public/world-coast.js'

const dt=1/30
test('a lethal facade hit resolves once at the wreck, including during spawn protection',()=>{
  for(const kind of ['hoverbike','skycar','jet','mirage','b2','mammoth','tank']){
    const w=new World(),p=w.add('pilot','guest'),v=w.act(p.id,'callCraft',kind)
    const y=['tank','mammoth'].includes(kind)?0:55
    Object.assign(v,{x:520,y,z:-940,grounded:y===0,hp:1})
    w.board(p,v,0,true)
    p.protect=2
    w.facadeStrike(v,p,56)
    w.facadeStrike(v,p,56)
    assert.equal(p.hp,0,kind)
    assert.equal(p.vehicle,null)
    assert.ok(Math.hypot(p.x-v.x,p.z-v.z)<1,kind)
    assert.equal(w.events.filter(e=>e.type==='boom'&&e.wreck===v.id).length,1)
    assert.equal(p.death.cause,'buildingImpact')
  }
})

test('after leaving a mount the delayed gravity blast still names the UFO and weapon',()=>{
  const w=new World(),p=w.add('pilot','guest'),q=w.add('target','dummy')
  Object.assign(q,{x:520,y:0,z:-940,hp:1,protect:0})
  w.craft=[];w.vehicles=[];w.actors=[p,q]
  const g={x:521,y:1,z:-940,weapon:20,kind:'rocket',by:p.id,field:'gravity',fuse:dt,
    _:{owner:p,mount:'ufo2',gun:stations.ufo2.gun}}
  assert.equal(w.projectileStep(g,dt),false)
  assert.equal(killDetails(q.death).reason,fleetSpecs.ufo2.name+' · 重力黑洞彈')
  assert.equal(q.death.weapon,undefined)
  assert.equal(killDetails({mount:'gunship',armament:stations.gunship.gun.name}).reason,
    fleetSpecs.gunship.name+' · 旋轉機砲')
})

test('web stalls the engine once, venom corrodes a hull over five seconds',()=>{
  const w=new World(),p=w.add('pilot','guest')
  const v=w.loanVehicle('tank',{x:520,y:0,z:-940,yaw:0})
  v.speed=25
  w.actors=[p];w.craft=[];w.vehicles=[v]
  function shoot(coax){
    const b=lockPoint(v),gun=gunOf({kind:'spider',coax})
    const g={...b,x:b.x-2.5,weapon:20,kind:'rocket',by:p.id,fuse:1,source:'spider',
      _:{owner:p,mount:'spider',gun,dir:{x:1,y:0,z:0}}}
    assert.equal(w.projectileStep(g,dt),false)
  }
  shoot(false)
  assert.equal(v.engineLock,1.65)
  assert.equal(v.speed,8)
  shoot(false)
  assert.equal(v.speed,8)
  const hp=v.hp
  shoot(true)
  assert.equal(hp-v.hp,65)
  for(let j=1;j<=5;j++){w.time+=1;w.tickPoison(v)}
  assert.equal(hp-v.hp,225)
})

test('S during a dive slows each fighter more than level braking',()=>{
  for(const kind of ['jet','vtol','mirage','stealth']){
    const speed=vy=>{
      const v=parkedCraft({x:500,y:120,z:-940,yaw:0,kind},1)
      Object.assign(v,{grounded:false,speed:90,vy,mode:1,deploy:1})
      navigate(v,{z:-1,flight:true,crouch:vy<0},dt,[],()=>assert.fail(kind),()=>true)
      return v.speed
    }
    assert.ok(speed(-10)<speed(0),kind)
    assert.equal(stations[kind].gun.burstRadius,5.1)
  }
  assert.equal(fighterMissile.speed,197.064)
  assert.equal(fighterMissile.radius,5.88)
  assert.equal(fighterMissile.damage,143)
})

test('a mounted waypoint gets a street path, and crossing lanes remain level',()=>{
  const v={x:560,y:0,z:-120,id:'ride',kind:'sedan'}
  const room={pin:{x:0,z:0,name:'street'},tick:1}
  radar(room,{...v,y:1.6,vehicle:v.id},{craft:new Map(),vehicles:new Map([[v.id,v]])})
  assert.ok(room.nav.path.length>=2&&!room.nav.unreachable)
  for(const x of [-336,-326,-10,0])assert.equal(bridgeY(x),0)
  assert.equal(bridgeY(-38),26*.22)
})
test('all marine zones have local animated traffic within the water',()=>{
  const inside=(w,p)=>Math.abs(p.x-w.x)<w.w/2&&Math.abs(p.z-w.z)<w.d/2
  for(const w of waters)assert.ok(sailings.some(p=>inside(w,p)))
  for(const lane of sailings)for(let t=0;t<100;t+=3)
    assert.ok(waters.some(w=>inside(w,passage(lane,t))))
})

test('public wreck clears after a minute, then returns only to an open bay',()=>{
  const w=new World(),v=w.vehicles.find(v=>!v.owner&&v.kind==='sedan'&&!v.seats.some(Boolean))
  w.destroyHull(v,null)
  assert.equal(v.respawn,60)
  for(let j=0;j<1799;j++)w.carStep(v,dt)
  assert.ok(v.respawn>0&&!v._.hiddenWreck)
  w.step(dt)
  assert.ok(!w.vehicles.includes(v))
  const pending=w.vaporized.find(entry=>entry.body===v)
  assert.equal(pending.when,w.time+12)
  w.time=pending.when
  w.step(dt)
  assert.ok(w.vehicles.includes(v)&&v.hp===fleetSpecs.sedan.hp)
})
