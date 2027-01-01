import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {World} from '../sim.js'
import {ShotHistory} from '../lag.js'
import {absorption,stationStep} from '../mounted-guns.js'
import {serviceTick,operate} from '../fleet-operations.js'
import {stepSummons} from '../summon-system.js'
import {fleetSpecs,weapons,conditionPercent,seatPose} from '../public/rules.js'
import {flightKeys} from '../public/flight-input.js'
import {navigate} from '../public/flight.js'
import {followCamera} from '../public/camera.js'
import {stations,gunOf,gunPose,bombImpact,aimFromSight} from '../public/gunnery.js'
import {autoFullscreen,exitScreen} from '../public/fullscreen.js'
import {driverPrediction} from '../public/driver-prediction.js'
const dt=1/30
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
function setup(kind){
  const w=new World(),p=w.add('pilot','測試'),v=w.act(p.id,'callCraft',kind)
  Object.assign(v,{x:385,y:0,z:-940,yaw:Math.PI/2,extension:1})
  w.vehicles=w.vehicles.filter(u=>u===v)
  w.craft=w.craft.filter(u=>u===v)
  w.npcs=[];w.actors=[p]
  w.board(p,v,0,true)
  assert.equal(p.vehicle,v.id)
  return {w,p,v}
}
for(const kind of ['heli','gunship','tandem'])test(kind+' · W warmup, predicted RPM, hover and shutdown',()=>{
  const {w,p,v}=setup(kind)
  const prediction=driverPrediction()
  prediction.receive(p,0,w.tick,true,[v],new Map())
  const tick=(i,j)=>{
    w.input(p.id,i)
    const shown=prediction.frame(dt,i,p,1000*dt*j)
    w.step(dt)
    near(v.rpm,shown.rpm)
    prediction.receive(p,1000*dt*j,j,false,[v],new Map())
  }
  const pos=[v.x,v.y,v.z]
  tick(flightKeys(kind,k=>k==='ControlLeft'),0)
  assert.equal(v.rpm,0)
  for(let j=1;j<=90;j++){
    tick({z:j===1?1:0,flight:true,jump:true},j)
    near(v.rpm,j/90)
    assert.deepEqual([v.x,v.y,v.z],pos)
  }
  for(let j=91;j<120;j++)tick({jump:true},j)
  assert.ok(v.y>1&&!v.grounded)
  w.act(p.id,'vehicle','engine')
  for(let j=120;j<165;j++)tick({},j)
  assert.equal(v.rpm,1)
  assert.ok(v.y>1&&!v.grounded)
  for(let j=0;j<100&&!v.grounded;j++)navigate(v,{crouch:true},dt,[],()=>{},()=>true)
  assert.ok(v.grounded)
  w.act(p.id,'vehicle','engine')
  for(let j=0;j<65;j++)navigate(v,{},dt,[],()=>{},()=>true)
  assert.equal(v.rpm,0)
})
test('single HP, exact vehicle-only multipliers and destruction once',()=>{
  for(const kind of ['tank','gunship','mech','apc','railtank','armored','military','spider']){
    const {w,v}=setup(kind)
    assert.equal(absorption(v,'bullet'),kind==='tank'?.4:.21)
    const before=v.hp
    w.dent(v,30,null,v,'bullet')
    near(before-v.hp,kind==='tank'?12:6.3)
    assert.equal(v.structure,undefined)
  }
  assert.equal(absorption({kind:'tank'},'gatling'),.78)
  assert.equal(weapons[19].damage,12)
  assert.deepEqual([weapons[20].damage,weapons[20].blast],[250,150])
  for(const [kind,count,rail] of [['tank',7,false],['gunship',2,false],['tank',4,true]]){
    const {w,p,v}=setup(kind)
    for(let i=0;i<count;i++){
      assert.ok(conditionPercent(v.hp,fleetSpecs[kind].hp)>0)
      const before=v.hp
      const g={id:'shot',kind:'rocket',weapon:20,by:p.id,x:v.x-7,y:1,z:v.z,fuse:1,
        _:{owner:p,dir:{x:1,y:0,z:0},gun:rail?stations.railtank.gun:undefined}}
      w.projectileStep(g,.2)
      if(i===0)near(before-v.hp,rail?380:kind==='tank'?178.5:301)
    }
    assert.ok(v.destroyed&&!v.hp)
    assert.equal(w.events.filter(e=>e.wreck===v.id).length,1)
    assert.ok(!p.vehicle)
  }
})
test('spider · separate magazines, hits, stacking, expiry and owner credit',()=>{
  const {w,p,v}=setup('spider')
  const target=w.loanVehicle('tank',{x:403,y:0,z:-940,yaw:0})
  w.vehicles=[v,target]
  const shoot=(time,coax=true,fire=true)=>{
    w.time=time
    w.input(p.id,{fire,coax,yaw:v.yaw,pitch:-.11})
    stationStep(w,v,w.vehicles,dt)
    const g=w.projectiles.pop()
    if(g?.venom)w.projectileStep(g,.3)
    return g
  }
  for(let i=0;i<18;i++)shoot(i/30,true,false)
  assert.ok(shoot(1).venom)
  assert.equal(shoot(1.59),undefined)
  assert.ok(shoot(1.6).venom)
  assert.ok(shoot(2.2).venom)
  assert.equal(v.rounds,0)
  near(v.gunWait,4)
  assert.equal(target.poisoned,3)
  assert.equal(target.hp,1232-195)
  assert.ok(shoot(2.3,false).web)
  assert.equal(shoot(6.19),undefined)
  shoot(6.2,true,false)
  assert.equal(v.rounds,3)
  w.tickPoison(target)
  assert.equal(target.poisoned,2)
  w.time=7.21;w.tickPoison(target)
  assert.equal(target.poisoned,0)
  assert.equal(target.hp,1232-195-480)
  const n=new World().npcs.find(a=>a.role==='ped'&&!a.vehicle)
  Object.assign(n,{hp:5,protect:0,poisoned:1})
  n._.poisons=[{owner:p,next:w.time,left:1,damage:5}]
  w.tickPoison(n)
  assert.ok(w.events.some(e=>e.type==='kill'&&e.by===p.id))
})
test('B-2 lens tracks simulated release, blast and safe height',()=>{
  const {w,p,v}=setup('b2')
  const drop=()=>{w.input(p.id,{fire:true,coax:true,yaw:v.yaw});stationStep(w,v,[v],dt)}
  drop()
  assert.equal(w.projectiles.length,0)
  Object.assign(v,{y:60,speed:42,vy:2,lateral:1,grounded:false})
  const camera=new PerspectiveCamera(),follow=followCamera(camera)
  const rig=follow(seatPose(v,0),p,{yaw:v.yaw,pitch:0,bombSight:true,settings:{}},new Map(),1/120,new Map([[v.id,v]]))
  assert.equal(rig.fov,25)
  const impact=bombImpact(v)
  const time=(Math.sqrt(36+176.58*(v.y-.18))-6)/88.29
  near(impact.x,v.x+(42*Math.sin(v.yaw)+Math.cos(v.yaw))*time,.1)
  near(impact.z,v.z+(42*Math.cos(v.yaw)-Math.sin(v.yaw))*time,.1)
  near(rig.dir.y,-1,1e-7)
  drop()
  const g=w.projectiles.pop()
  for(let t=0;t<420&&w.projectileStep(g,dt);t++){}
  near(g.x,impact.x,.1)
  assert.equal(w.events.find(e=>e.type==='boom').radius,17.6)
})
test('100 ms rewind excludes own hull and crew and respects current cover',()=>{
  const {w,p,v}=setup('tank')
  const target=w.loanVehicle('sedan',{x:405,y:0,z:-940,yaw:0})
  const lag=new ShotHistory()
  lag.join(p,{rtt:.1},0,30)
  const crew={...p,id:'crew',seat:1,x:392,y:0,z:-940}
  w.actors=[p,crew];w.vehicles=[v,target]
  for(let i=0;i<8;i++)lag.record(i/30,{vehicles:[v,{...target}],players:w.actors,npcs:[],craft:[],poles:[]})
  w.time=.21
  target.z+=4
  const shoot=()=>lag.prepare(w,p,{ignoreVehicle:v}).trace(p,{x:385,y:.8,z:-940},{x:1,y:0,z:0},50)
  assert.equal(shoot().target,target)
  const shield={...target,id:'shield',x:396,z:-940}
  w.vehicles.push(shield)
  assert.equal(shoot().target,shield)
})
test('fire suppression, repair cap, F1 front wing and DRS',()=>{
  const {w,p,v}=setup('f1')
  w.dent(v,30,null,v,'collision')
  assert.ok(!v.frontWing)
  w.dent(v,40,null,v,'collision')
  near(v.frontWing,.25)
  v.speed=16;v.steer=.48;operate(w,p,'mode')
  assert.equal(v.mode,1)
  Object.assign(v,{hp:25,warningSmoke:true})
  const truck={kind:'firetruck',x:v.x-9,y:0,z:v.z,yaw:v.yaw,mode:1,seats:[p.id],_:{}}
  w.projectiles=[{kind:'flame',x:v.x,y:0,z:v.z,fuse:5}]
  for(let j=0;j<40;j++){w.time+=.2;serviceTick(w,truck,dt)}
  assert.equal(w.projectiles[0].fuse,0)
  assert.ok(!v.warningSmoke)
  near(v.hp,168)
})
test('fullscreen reserves W and R only and releases on exit',async()=>{
  const calls=[],page=new EventTarget()
  page.defaultView={navigator:{keyboard:{lock:async keys=>calls.push(keys),unlock:()=>calls.push('exit')}},addEventListener(){},removeEventListener(){}}
  page.documentElement={requestFullscreen:async()=>{page.fullscreenElement=true}}
  page.exitFullscreen=async()=>{page.fullscreenElement=false;page.dispatchEvent(new Event('fullscreenchange'))}
  await autoFullscreen(page)()
  await exitScreen(page)
  assert.deepEqual(calls[0],['KeyW','KeyR'])
  assert.ok(calls.includes('exit'))
})

test('wreck cooldown applies once and stays in sync with the menu',()=>{
  for(const kind of ['tank','railtank','apc','mech','spider','gunship','skyfort','ufo2','jet','stealth','vtol','b2','sedan','ufo']){
    const {w,p,v}=setup(kind)
    w.leave(p,null,true)
    const seconds=['sedan','ufo'].includes(kind)?15:30
    w.dent(v,99999,null,v,'heavy')
    stepSummons(w,dt)
    assert.equal(p.callCooldown,seconds,kind)
    w.time+=seconds-1
    stepSummons(w,dt)
    assert.equal(p.callCooldown,1)
    w.time+=1
    stepSummons(w,dt)
    assert.equal(p.callCooldown,0)
  }
})
test('B-2 V drops vertically from a moving belly, then returns to inertial release',()=>{
  const {w,p,v}=setup('b2')
  Object.assign(v,{grounded:false,y:100,speed:61,lateral:7})
  w.input(p.id,{fire:true,coax:true,bombSight:true})
  stationStep(w,v,[v],dt)
  const g=w.projectiles.pop()
  assert.deepEqual([g.vx,g.vz],[0,0])
  const aim=bombImpact(v,null,true)
  for(let i=0;i<120&&w.projectileStep(g,dt);i++);
  near(g.x,v.x,.001);near(g.z,v.z,.001);near(g.y,aim.y,.1)
  assert.ok(Math.abs(bombImpact(v).x-v.x)>10)
})
test('automatic server spread affects both tracer and actual shot, except pulse',()=>{
  for(const kind of ['gunship','apc','railtank','tank','heli','ufo','jetpack']){
    const {w,p,v}=setup(kind)
    Object.assign(v,{y:110,grounded:false})
    w.gunRandom=()=>.5
    w.input(p.id,{yaw:v.yaw,pitch:0,fire:true,coax:kind==='railtank'||kind==='tank'})
    stationStep(w,v,[v],dt)
    const shot=w.events.find(e=>e.type==='mounted')
    const angle=Math.abs(Math.atan2(shot.tz-shot.z,shot.tx-shot.x))
    near(angle,gunOf(v).spread*Math.sqrt(.5))
    if(shot.projectile)near(w.projectiles[0].vz/w.projectiles[0].vx,(shot.tz-shot.z)/(shot.tx-shot.x))
    if(kind==='jetpack')assert.ok(v.speed<0)
  }
})
test('no fore/aft discontinuity during a full traverse',()=>{
  for(const kind of ['ufo','mech','skyfort','ufo2']){
    const v={kind,x:0,y:0,z:0,yaw:0}
    const {pivot}=gunPose(v)
    for(let degree=-180;degree<=180;degree++){
      v.turret=Math.PI*degree/180
      assert.deepEqual(gunPose(v).pivot,pivot)
    }
  }
})

for(const kind of ['ufo2','skyfort'])test(kind+' · ground reticle, impact dot and server field agree in a dive',()=>{
  for(const [height,tilt,bank] of [[3,0,0],[36,.1,-.12]]){
    for(const firstPerson of [false,true])for(const aim of [false,true])for(const pitch of [-.43,-.8,-1.18])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
      const {w,p,v}=setup(kind)
      Object.assign(v,{x:520,y:height,z:-840,grounded:false,yaw:0,pitch:tilt,bank})
      const camera=new PerspectiveCamera(60,1.6,.05,700)
      const view={pitch,yaw,aim,settings:{firstPerson,distance:1}}
      const rig=followCamera(camera)(seatPose(v,0),p,view,new Map(),dt,new Map([[v.id,v]]))
      camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
      const sight=()=>aimFromSight(v,camera.position,rig.dir,[],[],w.poles)
      const goal=sight(),delta=goal.yaw-yaw
      const aimOffset=[Math.atan2(Math.sin(delta),Math.cos(delta)),goal.pitch-pitch]
      for(let j=0;j<45;j++){
        w.time+=dt
        w.input(p.id,{pitch,yaw,aim,aimOffset,fire:j===44})
        stationStep(w,v,[v],dt)
      }
      const hit=sight(),projected=new Vector3().copy(hit.impact).project(camera)
      const g=w.projectiles[0]
      for(let j=0;g&&!g.field&&j<75;j++)w.projectileStep(g,dt)
      const gap=g?new Vector3().copy(g).distanceTo(hit.impact):Infinity
      const pixels=Math.hypot(projected.x*864,projected.y*540)
      const info=JSON.stringify({height,firstPerson,aim,yaw,pitch,pixels,gap})
      assert.ok(!v.limited&&v.extension===1,info)
      assert.ok(pixels<1,info)
      assert.equal(g?.field,kind==='ufo2'?'gravity':'strike',info)
      assert.ok(gap<.03,info)
    }
  }
})

test('sealed tanks protect HP and equipment until hull loss, including lingering damage',()=>{
  for(const kind of ['tank','railtank']){
    const {w,p,v}=setup(kind)
    p.helmet=50;p.armor=80
    for(const contact of [{weapon:2,part:'head'},{blast:20},{cause:'crash'},{cause:'venom'},{cause:'bolt'},{}]){
      w.hurt(p,300,null,0,contact)
      assert.deepEqual([p.hp,p.armor,p.helmet],[100,80,50])
    }
    w.dent(v,v.hp-1,null)
    assert.deepEqual([p.hp,v.hp],[100,1])
    w.dent(v,1,null)
    assert.ok(v.destroyed&&!p.hp)
  }
})
test('gunship rounds deal 50% more damage to ground vehicles after armor',()=>{
  for(const [kind,loss,splash] of [['tank',8.38134,.945],['railtank',10.098,1.215],
      ['apc',7.47252,1.107],['armored',8.17938,1.566],['sedan',7.48,2]]){
    const {w,v}=setup(kind),before=v.hp
    const gun=gunOf({kind:'gunship'})
    const g={kind:'rocket',x:v.x-8,y:.86,z:v.z,fuse:1,weapon:20,
      _:{dir:{x:1,y:0,z:0},mount:'gunship',gun}}
    w.projectileStep(g,.15)
    near(before-v.hp,loss*1.5)
    const hp=v.hp
    w.dent(v,4,null,null,'chainBlast',undefined,false,{mount:'gunship'})
    near(hp-v.hp,4*splash*1.5)
    const after=v.hp
    w.dent(v,4,null,null,'chainBlast',undefined,false,{mount:'kraken'})
    near(after-v.hp,4*splash)
    assert.equal(absorption(v,'chainBlast'),splash)
  }
})
