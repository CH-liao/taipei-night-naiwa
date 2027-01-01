import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../sim.js'
import {stationStep} from '../mounted-guns.js'
import {forceShot} from '../mother-ship.js'
import {craftSpecs,fleetSpecs,conditionPercent} from '../public/rules.js'
import {makeCar} from '../public/cars.js'
import {projectileModel} from '../public/weapon-model.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {boostStep,nitrous} from '../public/flight-input.js'
import {gunOf,gunPose,stations} from '../public/gunnery.js'
import {sizeProjectile,projectileScale,forceLayers,projectileTrails} from '../public/projectile-trails.js'
import {lookControl} from '../public/look.js'
import {Vector3} from 'three'

const dt=1/30
const close=(a,b,epsilon=.00001)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
function rig(kind){
  const w=new World(),p=w.add('p','pilot'),v=w.act(p.id,'callCraft',kind)
  const air=!!craftSpecs[kind]
  w.npcs=[];w.actors=[p];w.vehicles=air?[]:[v];w.craft=air?[v]:[]
  Object.assign(v,{x:435,y:air?130:0,z:-863,yaw:0,rpm:1,grounded:false,extension:1})
  w.board(p,v,0,true)
  function tick(fire=true,pitch=0,yaw=0){
    w.time+=dt
    w.input(p.id,{fire,pitch,yaw})
    stationStep(w,v,[...w.craft,...w.vehicles],dt)
    return w.events.findLast(e=>e.type==='mounted')
  }
  return {w,p,v,tick}
}

test('salvo keyboard, cradle and physical projectile reach 80 degrees and 768 m',()=>{
  const {w,p,v,tick}=rig('salvo'),view={yaw:0,pitch:0}
  const look=lookControl(view,{keyTurn:1})
  for(let i=0;i<80;i++){
    look.frame(p,v,null,k=>k==='ArrowUp',i*1000/30,dt)
    tick(false,view.pitch)
  }
  close(v.elevation,80*Math.PI/180)
  const m=makeCar('salvo')
  m.userData.update(v,1,dt,8,-1)
  m.updateMatrixWorld()
  const dir=m.getObjectByName('cradle').getWorldDirection(new Vector3())
  close(-m.getObjectByName('cradle').rotation.x,v.elevation)
  const e=tick(true,view.pitch),g=w.projectiles[0]
  close(dir.distanceTo(new Vector3(g.vx,g.vy,g.vz).normalize()),0)
  close(g.pitch,Math.asin(dir.y))
  assert.ok(g.salvoRocket&&e.salvoRocket)
  for(let i=0;i<85&&w.projectileStep(g,dt);i++){}
  const blast=w.events.findLast(e=>e.type==='boom')
  assert.equal(blast.salvoRocket,true)
  close(blast.radius,8.4)
  close(Math.hypot(g.x-e.x,g.y-e.y,g.z-e.z),768,.013)
  m.userData.dispose()
})
test('nitro duration and full recovery match the per-class specification',()=>{
  for(const kind of Object.keys(fleetSpecs).filter(nitrous)){
    const v={kind,hp:100,charge:0,deploy:1}
    const research=kind==='voidwalker'
    boostStep(v,{},4);close(v.charge,kind==='kraken'?.5:research?1/3:.675)
    boostStep(v,{},(kind==='kraken'?8:research?12:8/1.35)-4+.00001);close(v.charge,1)
    boostStep(v,{nitro:true},dt);close(v.boost,(kind==='kraken'?3.5:kind==='voidwalker'?3:1.45)-dt);close(v.charge,kind==='kraken'?dt/8:0)
  }
})
test('airborne glow and independent flywheel leave seats and weapon direction fixed',()=>{
  for(const kind of ['hive','gunship']){
    const {v}=rig(kind),m=makeCar(kind),before=gunPose(v)
    const rotor=m.getObjectByName(kind==='hive'?'flywheel':'mainRotor')
    const field=m.getObjectByName('driveField')
    if(field){
      m.userData.update({...v,grounded:true},0,dt,28,-1)
      assert.ok(!field.visible)
      close(rotor.rotation.y,0)
    }
    m.userData.update(v,dt,dt,28,-1)
    if(kind==='gunship')close(rotor.rotation.y,15*dt)
    else{
      assert.ok(field.visible&&rotor.rotation.y>0)
      assert.deepEqual(gunPose(v),before)
      close(m.rotation.y,0)
      close(craftSpecs.hive.w,30)
    }
    m.userData.dispose()
  }
})
test('force beam hits successive players once and its afterglow is visual only',()=>{
  const {v,w,p}=rig('hive')
  v.coax=true
  const targets=[40,82,136].map((dz,i)=>Object.assign(w.add('p'+i,'target'+i),
    {x:v.x,y:0,z:v.z+dz,protect:1,hp:100}))
  w.actors=[p,...targets]
  forceShot(w,v,p,[v],{muzzle:{x:v.x,y:1,z:v.z},dir:{x:0,y:0,z:1}},gunOf(v))
  assert.deepEqual(targets.map(t=>t.hp),[0,0,0])
  assert.equal(w.events.filter(e=>e.type==='kill').length,3)
  assert.deepEqual(forceLayers.map(a=>a[1]),[.905,.95,1])
  assert.equal(w.projectiles.length,0)
})
test('tank and salvo projectile and trail scales keep standard rockets intact',()=>{
  for(const [flags,scale,width] of [[{tankShell:true},5,-.52],[{vehicleRocket:true,salvoRocket:true},4.5,.936],[{vehicleRocket:true},3,.156]]){
    const e={type:'mounted',id:'p',projectile:'g',x:10,y:6,z:0,...flags}
    close(projectileScale(e),scale)
    const model=projectileModel(20)
    sizeProjectile(model,e)
    const dimensions=model.children[0].getWorldScale(new Vector3()).divideScalar(1.8)
    close(dimensions.x,scale);close(dimensions.y,scale)
    close(dimensions.z,flags.tankShell?2.5:flags.salvoRocket?1.5:3)
    const fx=projectileTrails()
    fx.event(e)
    fx.update(dt,new Map([['g',{...e,id:'g',z:3,kind:'rocket',weapon:20}]]))
    close(fx.mesh.instanceMatrix.array[15],width)
  }
})
test('summoned mechanical spider shares its 1300 HP capacity with both durability displays',()=>{
  const {v}=rig('spider')
  assert.equal(v.hp,1300)
  assert.equal(conditionPercent(v.hp,fleetSpecs.spider.hp),100)
  assert.equal(conditionPercent(650,fleetSpecs.spider.hp),50)
})

test('gunship chain covers 360° from the outer wing, alternating fore and aft bursts without extra rounds',()=>{
  assert.equal(stations.gunship.arc,Math.PI)
  for(const yaw of [0,.45,Math.PI/2,2.7,Math.PI,-2.7,-Math.PI/2,-.45]){
    const {w,v,tick}=rig('gunship')
    w.gunRandom=()=>0
    for(let burst=0;burst<2;burst++){
      for(let i=0;i<38;i++)tick(false,0,yaw)
      w.events.length=0
      for(let i=0;i<30;i++)tick(true,0,yaw)
      const rounds=w.events.filter(e=>e.type==='mounted')
      assert.equal(rounds.length,77)
      for(const e of rounds){
        assert.equal(e.voice,'chain')
        const side=Math.abs(Math.sin(yaw))>.17?Math.sign(Math.sin(yaw)):burst?1:-1
        assert.ok((e.x-v.x)*side>2)
        assert.ok(Math.cos(Math.atan2(e.tx-e.x,e.tz-e.z)-yaw)>.9999)
      }
    }
  }
})

test('fang roof station fires both weapon modes through all quadrants',()=>{
  assert.equal(stations.fang.arc,Math.PI)
  for(const coax of [false,true])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const {w,p,v}=rig('fang')
    w.gunRandom=()=>0
    for(let i=0;i<=35;i++){
      w.time+=dt
      w.input(p.id,{yaw,pitch:0,fire:i===35,coax})
      stationStep(w,v,[v],dt)
    }
    const e=w.events.findLast(e=>e.type==='mounted')
    assert.equal(v.coax,coax)
    assert.ok(e&&e.y>fleetSpecs.fang.roof&&!v.limited)
    assert.equal(e.voice,gunOf(v).voice)
    const heading=Math.atan2(e.tx-e.x,e.tz-e.z)
    assert.ok(Math.cos(heading-yaw)>.9999)
    assert.equal(w.projectiles.length,coax?1:0)
  }
})
test('fang primary fires 33 rounds in one second at 30 Hz',()=>{
  const {w,tick}=rig('fang')
  for(let i=0;i<30;i++)tick()
  assert.equal(w.events.filter(e=>e.type==='mounted').length,33)
  const {damage,structure,splash}=stations.fang.gun
  assert.deepEqual([damage,structure,splash],[9,2.86,2])
})
test('UFO pulse resumes per hull after a miss without counting time off target',()=>{
  const {v,w,tick}=rig('ufo')
  const a=Object.assign(parkedCraft({kind:'hive',x:v.x,z:v.z+53,yaw:0},345),{grounded:false,y:v.y-2})
  w.craft.push(a)
  let e
  for(let i=0;i<13;i++)e=tick()
  assert.ok(e.heat>25&&e.heat<45)
  for(let i=0;i<18;i++)tick(true,0,1.54)
  const again=tick()
  assert.ok(again.heat>e.heat&&again.heat<e.heat+5)
  for(let i=0;i<95;i++)tick(false)
  assert.equal(tick().heat,0)
})

test('all four fighters gain manual turn authority at the same altitude and input',()=>{
  // Angular speeds measured from 7490fc1 after one second, in radians/s.
  for(const [kind,baseline] of Object.entries({jet:.90371,stealth:.71318,mirage:.79454,vtol:.60998})){
    const v=parkedCraft({kind,x:400,z:-940,y:148,yaw:0},1)
    Object.assign(v,{speed:64,grounded:false,mode:1,deploy:1,rpm:1})
    for(let i=0;i<30;i++)navigate(v,{z:1,x:.8,flight:true},dt,[],()=>assert.fail(kind),()=>true)
    assert.ok(v.assist==null&&v.yaw<0)
    close(-v.spin/baseline,kind==='mirage'?1.901:1.15,.002)
  }
})
