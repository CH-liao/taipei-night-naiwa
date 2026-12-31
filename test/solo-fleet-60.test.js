import {test} from 'node:test'
import assert from 'node:assert/strict'
import {poles,breakawayPost} from '../public/map.js'
import {postImpact,postFall} from '../public/road-step.js'
import {visiblePosts} from '../public/driver-prediction.js'
import {World,bikeMissileDamage} from '../sim.js'
import {roadSpecs,vehicleContact,fleetSpecs} from '../public/rules.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {stationStep,escortStep} from '../mounted-guns.js'
import {bumpWalker,slideWalker} from '../pedestrian-impact.js'
import {gunPose,gunOf} from '../public/gunnery.js'
import {projectileTrails} from '../public/projectile-trails.js'
import {makeCar} from '../public/cars.js'
import {emergencyExit,specialMovement} from '../recovery.js'
import {findCraftSite} from '../public/summon-sites.js'
import {dashSpeed,dashLimit} from '../public/dash-speed.js'
import {callCraft} from '../summon-system.js'
const dt=1/30
test('touchdown damage follows the actual support plane, including late canopy and bailout',()=>{
  for(const [height,loss] of [[1,0],[3,0],[5,13],[8,33],[10,47],[12,60],[15,80],[18,100],[24,100],[25,0],[90,0]]){
    const w=new World(),p=w.add('solo','單人')
    w.craft=[];w.npcs=[];w.vehicles=[]
    Object.assign(p,{x:4,z:128,y:height,airborne:true,protect:0})
    for(let i=0;i<500&&p.airborne;i++)w.step(dt)
    assert.equal(100-p.hp,loss,'height '+height)
    assert.equal(w.events.filter(e=>e.type==='hit'&&e.id===p.id).length,+!!loss)
  }
  for(const mode of ['bail','canopy','water']){
    const w=new World(),p=w.add('solo','單人')
    w.craft=[];w.npcs=[];w.vehicles=[]
    Object.assign(p,{x:mode==='water'?-1240:4,z:128,y:.18,vy:-20,airborne:true,protect:0})
    if(mode==='bail'){
      p.bail=.95
      p._.bailVel={x:0,z:0,speed:10,impact:0}
    }else{
      p.parachute=p.skydive=true
      p.chuteTime=p.pendulum=p.bankInput=p.trimInput=0
      p._.descent={x:0,z:0,yaw:0,turn:0}
    }
    for(let i=0;i<8;i++)w.step(dt)
    if(mode==='water')assert.ok(p.swimming&&p.hp===100)
    else{
      assert.ok(p.hp<75&&p.hp>40)
      assert.equal(w.events.filter(e=>e.type==='hit'&&e.id===p.id).length,1)
    }
  }
})
test('death restores personal garage, recalled stock, active loans and occupied special orders once',()=>{
  const w=new World(),p=w.add('solo','單人')
  const first=callCraft(w,p,'salvo')
  Object.assign(first,{hp:1,broken:3,warningSmoke:true,punctures:1,rounds:2,gunWait:6})
  w.time+=8
  const car=callCraft(w,p,'fang')
  const jet=callCraft(w,p,'mirage',true)
  Object.assign(jet,{hp:4,gearBent:1,warningSmoke:true,rounds:3})
  Object.assign(car,{hp:2,broken:7,warningSmoke:true,pressure:[0,0,0,0],mod:2})
  p._.storedCars={sedan:{hp:3}}
  jet.seats[0]='other'
  const ready=p._.fleet.ready
  p.protect=0
  w.hurt(p,101,null,0)
  assert.equal(p.hp,0)
  assert.equal(p._.fleet.ready,ready)
  assert.equal(p._.storedCars,undefined)
  assert.equal(car.hp,fleetSpecs.fang.hp)
  assert.ok(!car.broken&&!car.warningSmoke&&car.pressure.every(x=>x===1)&&car.mod===2)
  assert.equal(jet.hp,4)
  w.time+=8;w.revive(p)
  jet.seats[0]=null
  const restored=callCraft(w,p,'mirage',true)
  assert.ok(restored.hp===fleetSpecs.mirage.hp&&!restored.gearBent&&!restored.warningSmoke)
  assert.equal(restored.rounds,3)
  const truck=callCraft(w,p,'salvo')
  assert.equal(truck.hp,fleetSpecs.salvo.hp)
  assert.ok(!truck.punctures&&!truck.broken&&!truck.warningSmoke)
  assert.equal(truck.rounds,2)
  w.time+=8
  assert.equal(callCraft(w,p,'fang').hp,fleetSpecs.fang.hp)
})
test('the W dashboard moves within ±2 only at the live ceiling, without modifying any body',()=>{
  for(const kind of Object.keys(fleetSpecs)){
    for(const discLoad of [0,1]){
      const v={kind,speed:0,lateral:0,grounded:false,discLoad}
      v.speed=dashLimit(v,false)
      const real=Math.round(v.speed*3.6)
      assert.ok(Number.isFinite(real)&&real>0,kind)
      if(kind==='ufo'||kind==='ufo2')assert.equal(real,discLoad?200:255)
      if(kind==='hoverbike')assert.equal(real,175)
      const snapshot={...v}
      const values=Array.from({length:120},(_,j)=>dashSpeed(v,true,false,j/30))
      assert.ok(Math.max(...values)===real+2&&Math.min(...values)===real-2,kind)
      assert.ok(values.every((n,i)=>!i||Math.abs(n-values[i-1])<=1))
      assert.equal(dashSpeed(v,false,false,.37),real)
      assert.deepEqual(v,snapshot)
      v.speed*=.8
      assert.equal(dashSpeed(v,true,false,.37),Math.round(v.speed*3.6))
    }
  }
})
function airborne(kind){
  const w=new World(),p=w.add('pilot','單人')
  const v=Object.assign(parkedCraft({kind,x:400,y:120,z:-940,yaw:0},320),{grounded:false,rpm:1,extension:1})
  w.craft=[v];w.actors=[p];w.npcs=[];w.vehicles=[]
  w.board(p,v,0,true)
  return {w,p,v}
}
for(const kind of ['ufo','ufo2'])test(kind+' confirmed discharge, one-second ramp, coast and recovery',()=>{
  const {w,p,v}=airborne(kind)
  const drive=(fire,z=1)=>navigate(v,{flight:true,fire,z},dt,[],()=>{},()=>true)
  v.speed=255/3.6
  drive(true)
  assert.equal(v.speed,255/3.6)
  w.input(p.id,{yaw:0,pitch:0,fire:true,flight:true,z:1})
  stationStep(w,v,[v],dt)
  const pose=gunPose({...v,recoil:0})
  const e=w.events.find(q=>q.type==='mounted')
  assert.ok(e&&Math.hypot(e.x-pose.muzzle.x,e.y-pose.muzzle.y,e.z-pose.muzzle.z)<.001)
  for(let i=0;i<30;i++){
    const old=v.speed
    drive(true)
    assert.ok(v.speed<=old+.000001&&old-v.speed<.8)
  }
  for(let i=0;i<8;i++)drive(true)
  assert.ok(Math.abs(v.speed*3.6-200)<1e-5)
  for(let i=0;i<20;i++)navigate(v,{flight:true,fire:true,z:1,nitro:true},dt,[],assert.fail,()=>true)
  assert.ok(Math.abs(v.speed*3.6-280)<1e-5)
  assert.ok(Math.abs(dashLimit(v)*3.6-280)<1e-5)
  for(let i=0;i<65;i++)drive(false)
  assert.ok(Math.abs(v.speed*3.6-255)<1e-5)
  v.speed=2;v.firingDisc=true
  drive(true,0)
  assert.ok(v.speed<2)
})
for(const kind of ['mirage','hive'])test(kind+' Q equipment, duration, cooldown and visuals',()=>{
  const {w,p,v}=airborne(kind),drone=kind==='hive'
  const equipment=()=>w.act(p.id,'equipment','mode')
  equipment()
  assert.equal(v.wingLeft,drone?10:30)
  assert.equal(w.canLock(w.add('rival','rival'),v),drone)
  const model=makeCar(kind)
  model.userData.update(v,0,dt,20)
  const children=model.children.filter(q=>q.name===(drone?'escort':'decoy'))
  assert.equal(children.length,drone?4:3)
  w.time+=v.wingLeft+.01
  escortStep(w,v,[v])
  equipment()
  assert.ok(!v.wingLeft&&v.wingWait>0)
  model.userData.update(v,1,dt,20)
  assert.ok(children.every(q=>!q.visible))
  model.userData.dispose()
})
test('projectile markers preserve the four designated trail ratios',()=>{
  const paths=projectileTrails({})
  const width=attrs=>{
    paths.update(0,null)
    paths.event({type:'mounted',voice:'rocket',projectile:'test',x:0,y:0,z:0,...attrs})
    paths.update(dt,new Map([['test',{kind:'rocket',x:0,y:0,z:2,...attrs}]]))
    return Math.abs(paths.mesh.instanceMatrix.array[15])
  }
  const ref=width({})
  assert.ok(ref>0)
  assert.ok(Math.abs(width({tankShell:true})/ref-10)<1e-5)
  assert.ok(Math.abs(width({vehicleRocket:true,salvoRocket:true})/ref-18)<1e-5)
  assert.ok(Math.abs(width({vehicleRocket:true})/ref-3)<1e-5)
  assert.ok(Math.abs(width({gravityOrb:true})/ref-5)<1e-5)
})
test('all road chassis separate living and fallen walkers on forward, reverse and side contact',()=>{
  const w=new World(),n=w.npcs.find(a=>a.role==='ped')
  for(const [kind,s] of Object.entries(roadSpecs))for(const side of [0,-1,1]){
    const v={kind,id:'fixture',x:300,y:0,z:-940,yaw:0,speed:side?44*side:0,lateral:side?0:44,spin:0}
    Object.assign(n,{x:v.x+(side?0:s.w/2+.05),z:v.z+side*(s.d/2+.05),y:0,hp:100,speed:0,vehicle:null,protect:0,hit:0})
    w.time+=2
    delete n._.tumble
    assert.ok(bumpWalker(w,v,n,null),kind)
    assert.ok(!n.hp&&n._.tumble,kind)
    assert.ok(!vehicleContact(v,n,1.04),kind)
    const vy=n._.tumble.vy
    if(side)v.z+=.05*side
    else v.x+=.05
    bumpWalker(w,v,n,null)
    assert.equal(n._.tumble.vy,vy)
    slideWalker(w,n,dt)
    assert.ok(n.y>0&&Number.isFinite(n.x+n.z),kind)
  }
})
test('a pilot can order a frigate even with seven adjacent occupied berths',()=>{
  const {w,p}=airborne('hive')
  w.craft=[]
  for(let i=0;i<8;i++){
    const site=findCraftSite(p,'frigate',w)
    assert.ok(site?.point,'berth '+i)
    w.craft.push(parkedCraft(site.place,501+i))
  }
})
test('walking-speed bus contact and landing beside a parked sedan',()=>{
  const w=new World(),n=w.npcs.find(a=>a.role==='ped')
  const bus={id:'bus',kind:'bus',x:300,y:0,z:-940,yaw:0,speed:2,lateral:0,spin:0}
  Object.assign(n,{x:300,y:0,z:bus.z+roadSpecs.bus.d/2+.08,hp:100,speed:0,vehicle:null})
  const z=n.z
  assert.ok(bumpWalker(w,bus,n,null))
  assert.ok(n.z>z&&!n._.tumble&&n.hp===100)
  const car={...bus,id:'sedan',kind:'sedan',speed:0,z:n.z+roadSpecs.sedan.d/2+1.12,hp:100}
  w.mobile=[car]
  n.hp=0;n._.tumble={x:0,z:10,vy:0,age:0}
  for(let j=0;j<30&&n._.tumble;j++)slideWalker(w,n,dt)
  assert.ok(!n._.tumble&&!vehicleContact(car,n,1.04))
})
test('fast ejection clears steering, braking settles and edge recovery preserves control',()=>{
  for(const edge of [false,true]){
    const {w,p,v}=airborne('mirage')
    Object.assign(v,{speed:132,vy:50,z:edge?1512:-940})
    p._.input={x:1,z:1,flight:true}
    assert.ok(emergencyExit(w,p,v))
    w.craft=[]
    const rig=p._.descent
    assert.ok(!p._.input.flight&&rig.z<=26&&p.vy<=5&&p.skydive)
    p._.deploy=true
    for(let j=0;j<120;j++){
      const oldZ=p.z
      specialMovement(w,p,dt)
      assert.ok(Math.abs(p.z-oldZ)<.9)
    }
    assert.ok(!p.skydive&&p.z<=1499.51&&p.speed<5)
    p._.input={glideX:1,glideZ:-1}
    for(let j=0;j<35;j++)specialMovement(w,p,dt)
    assert.ok(p.yaw<-.5&&p.speed<1)
  }
})
test('bike seeker blast has a flat inner half and no damage outside the original radius',()=>{
  for(const [range,damage] of [[0,100],[2,100],[2.001,99.95],[3,50],[3.999,.05],[4,0],[4.1,0]])
    assert.ok(Math.abs(bikeMissileDamage(range,4)-damage)<1e-8)
  const {w,p,v}=airborne('hoverbike')
  w.input(p.id,{coax:true,flight:true,fire:true,yaw:0,pitch:0})
  w.flightLock(v,p,[v],dt)
  assert.equal(w.projectiles[0]._.bike,true)
})
test('low-speed mech contact, reversing, lateral strikes, large vehicles and prediction',()=>{
  const pole=poles.find(p=>p.kind==='lamp')
  const world=new World()
  for(const [kind,speed,side] of [['mech',.17,0],['mech',-2,0],['bus',46,0],['mammoth',0,24],['salvo',-19,0],['fang',50,0]]){
    const s=roadSpecs[kind]
    const v={id:'v',kind,hp:s.hp,damage:{front:0,rear:0,left:0,right:0},seats:[],x:pole.x-(side?s.w/2+.14:0),y:0,
      z:pole.z-Math.sign(speed)*(s.d/2+.14),yaw:0,speed,lateral:side,spin:0,_:{}}
    const server=new Map(),mock={...v,speed:0,lateral:0}
    assert.ok(postImpact(mock,server,()=>assert.fail('parked')))
    if(speed)assert.ok(postImpact({...mock,lateral:22},server,()=>assert.fail('parallel')))
    const far={...v,z:v.z-Math.sign(speed),x:v.x-Math.sign(side)}
    assert.ok(!postImpact(far,server,()=>assert.fail('not touching')))
    world.poles.clear()
    world.poleContact(v)
    const snap=world.poles.get(pole.id)
    assert.ok(snap&&snap.tilt>.05&&Math.sign(speed||side)*Math.cos(snap.fallYaw-(side?Math.PI/2:0))>.99,kind)
    v._.fallen=new Map([[pole.id,{...postFall({x:side,z:speed},Math.abs(speed||side)),start:100}]])
    assert.equal(visiblePosts(server,v,100).get(pole.id).tilt,snap.tilt)
    assert.equal(visiblePosts(server,v,700).size,0)
    assert.equal(server.size,0)
  }
  const district=breakawayPost('district-lamp-0')
  assert.ok(district)
  const mech={kind:'mech',x:district.x,z:district.z-1.8,y:district.y,speed:.3,lateral:0,yaw:0,hp:100}
  let broken
  postImpact(mech,new Map(),(_,p)=>broken=p.id,{signal:district.id,nx:0,nz:-1,depth:.01})
  assert.equal(broken,district.id)
})
test('six direct cannon hits damage airborne hulls without buffing naval flak or grounded targets',()=>{
  for(const [kind,damage] of Object.entries({jet:28.5,stealth:27,vtol:25.5,mirage:30})){
    for(const grounded of [false,true]){
      const {w,p,v}=airborne(kind)
      const t=Object.assign(parkedCraft({kind:'jet',x:400,y:120,z:-866,yaw:0},32),{grounded})
      w.craft.push(t)
      w.gunRandom=()=>0
      const hp=t.hp
      for(let i=0;i<30;i++){
        w.time+=dt
        w.input(p.id,{flight:true,yaw:0,pitch:0,fire:true,aimOffset:[Math.atan2(1.45,74),0]})
        stationStep(w,v,w.craft,dt)
        if(w.events.filter(e=>e.type==='mounted').length===6)break
      }
      for(let i=0;i<15;i++)w.projectiles=w.projectiles.filter(g=>w.projectileStep(g,dt))
      assert.equal(w.events.filter(e=>e.targetId===t.id).length,6)
      assert.ok(Math.abs(hp-t.hp-6*(grounded?gunOf(v).structure:damage))<.0001)
    }
  }
  const flak=gunOf({kind:'frigate',coax:true})
  assert.deepEqual([flak.spread,flak.structure,flak.airStructure],[.014,4,undefined])
})
test('the rocket pod uses twelve distinct launch ports and the armoured car uses both guns',()=>{
  for(const [kind,count] of [['salvo',12],['fang',2]]){
    const w=new World(),p=w.add('p','單人'),v=callCraft(w,p,kind)
    w.actors=[p];w.vehicles=[v];w.craft=[]
    Object.assign(v,{x:420,z:-940,y:0,yaw:0})
    w.board(p,v,0,true)
    const ports=new Set()
    for(let i=0;i<count;i++){
      w.time+=9
      w.input(p.id,{fire:true,yaw:0,pitch:0})
      stationStep(w,v,[v],dt)
      const e=w.events.findLast(e=>e.type==='mounted')
      ports.add([e.x.toFixed(2),e.y.toFixed(2)].join('/'))
    }
    assert.equal(ports.size,count)
  }
})
test('slow contacts do not destroy a fresh car on a second strike, high energy impacts can destroy on first contact',()=>{
  for(const kind of ['sedan','tank','mammoth','bus']){
    const w=new World(),p=w.add('solo','單人')
    const v=w.act(p.id,'callCraft',kind)
    w.facadeStrike(v,p,12)
    const mild=fleetSpecs[kind].hp-v.hp
    w.time+=1;w.facadeStrike(v,p,18)
    assert.ok(v.hp>0&&fleetSpecs[kind].hp-v.hp>mild*3)
    w.time+=10;p.callCooldown=0
    v.hp=fleetSpecs[kind].hp
    w.facadeStrike(v,p,170)
    assert.ok(v.destroyed)
  }
})
