import test from 'node:test'
import assert from 'node:assert/strict'
import {ShotHistory} from '../lag.js'
import {World} from '../sim.js'
import {fleetSpecs} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'
import {command} from '../missions.js'
import {Group} from 'three'
import {streetProps} from '../public/roadside.js'
import {roadConditions} from '../public/road-step.js'
import {barrierTrace,transmission} from '../public/shot-path.js'
import {weapons,WEAPON,isGun} from '../public/arsenal.js'
import {weaponTip} from '../public/stance.js'
import {wheelBrakes} from '../public/driving.js'
import {roadSpecs,craftSpecs} from '../public/rules.js'
import {dentCraft} from '../public/flight.js'
import {articulated} from '../public/ragdoll.js'
import {cooling,restoreEngine,strikeStrut} from '../public/failure.js'
import {campusPOIs} from '../public/campus.js'
import {ground} from '../public/map.js'
import {sites} from '../public/exploration.js'
import {sheltered,rainCovers} from '../public/weather.js'
import {acoustics} from '../public/sfx.js'

test('roof rain masks and audible enclosures agree at the indoor landings',()=>{
  for(const s of sites){
    const roof=Math.max(...s.floors.map(f=>f.y))
    for(const f of s.floors){
      if(s.open||s.roof&&f.y===roof)continue
      const pos={x:s.landing.x,y:f.y+1.6,z:s.landing.z}
      assert.ok(sheltered(pos),s.id+' '+f.y)
      assert.ok(rainCovers(pos).some(b=>b.base>pos.y&&Math.abs(b.x-pos.x)<b.w/2&&Math.abs(b.z-pos.z)<b.d/2),s.id)
    }
  }
  for(const pos of [{x:96,y:-6,z:-480},{x:531,y:-14,z:-1650}])
    assert.ok(acoustics(pos,0,pos).tunnel,JSON.stringify(pos))
})
import {decor} from '../public/world-regions.js'
import {roomFinish} from '../public/interior-detail.js'
const plate=streetProps.find(o=>o.kind==='panel')
const cast=(o,d,n)=>({end:{x:o.x+d.x*n,y:o.y+d.y*n,z:o.z+d.z*n}})
const dir={x:1,y:0,z:0}
test('450 m drop cannot intersect the top of a plate at 100 m',()=>{
  const origin={x:plate.x-100,y:1.55,z:plate.z}
  const hit=barrierTrace(WEAPON.MARKSMAN,origin,dir,450,cast,null,104)
  assert.ok(hit.end.y<1)
  assert.ok(!hit.cover)
})
test('stopping and piercing share a ray and respect the historical pose',()=>{
  const history=new ShotHistory(),actor={hp:100},w={time:.2,actors:[],vehicles:[],craft:[]}
  history.join(actor,{rtt:.05},0)
  for(let i=0;i<=6;i++)history.record(i/30,{players:[],npcs:[],vehicles:[],craft:[],poles:[],debris:i>3?[plate]:[]})
  const past=history.prepare(w,actor)
  assert.ok(!past.debris.has(plate.id))
  const o={x:plate.x-1,y:.71,z:plate.z}
  const stopped=barrierTrace(WEAPON.RIFLE,o,dir,3,cast,past.debris,30)
  assert.ok(stopped.blocked&&stopped.end.x<plate.x)
  assert.equal(transmission(stopped.cover,104),.34)
  assert.ok(!barrierTrace(WEAPON.RIFLE,o,dir,3,cast,new Set([plate.id]),30).blocked)
  const crate=streetProps.find(o=>o.kind==='crate')
  const thru=barrierTrace(WEAPON.RIFLE,{...o,x:crate.x-1,z:crate.z},dir,3,cast,null,30)
  assert.equal(transmission(thru.cover,30),.58)
  assert.ok(thru.end.x>crate.x)
})
test('all handheld gun tips stay finite under pitch, aim and crouch',()=>{
  const w=new World(),p=w.add('solo','probe')
  for(let k=0;k<weapons.length;k++)if(isGun(k))for(const pitch of [-.9,0,.87]){
    Object.assign(p,{pitch,weapon:k,aim:true,crouch:pitch<0})
    const a=weaponTip(p)
    assert.ok(a&&Number.isFinite(a.x+a.y+a.z),String(k))
  }
})
test('radiator damage, stopped engine cooling and repair',()=>{
  const v={_: {},damage:{front:.98},speed:21,ignition:true}
  for(let i=0;i<750;i++)cooling(v,1/30)
  assert.ok(v.coolant<22&&v.tempGauge>0)
  const hot=v.tempGauge
  v.ignition=false
  cooling(v,1)
  assert.ok(v.tempGauge<hot)
  v.ignition=true
  for(let i=0;i<720;i++)cooling(v,1/30)
  assert.ok(v.seized)
  v.speed=0;cooling(v,1/30)
  assert.equal(v.ignition,false)
  strikeStrut(v,roadSpecs.sedan,.4,.32)
  assert.ok(v.struts>0)
  restoreEngine(v)
  assert.ok(v.ignition&&!v.struts&&!v.seized&&v.coolant===100)
})
test('a hanging wheel carries no braking torque, other wheels retain rotation',()=>{
  const v={kind:'sedan',x:0,y:0,z:15,speed:12,yaw:0,_:{links:[{offset:.5}]}}
  roadConditions(v,0)
  const decel=wheelBrakes(v,roadSpecs.sedan,1500,8,1/120,false)
  const [loose,loaded]=v._.patches
  assert.equal(loose.torque,0)
  assert.ok(loaded.torque>0&&loaded.omega>0&&decel>0)
})
test('tail, left and right wings, rotor hub and tail rotor register separately',()=>{
  for(const kind of ['jet','bizjet','b2','heli','gunship']){
    const v={kind,x:0,y:17,z:0,yaw:0},s=craftSpecs[kind]
    for(const [x,z] of [[0,-1],[1,0],[-1,0]])dentCraft(v,{x,y:17+s.height,z},.1*s.hp)
    const d=v.airDamage
    assert.ok(d?.rotor&&d.tailRotor||d?.tail&&d.left&&d.right,kind)
  }
})
test('moving bonnet supports a falling body without NaN or ballistic escape',()=>{
  const root=new Group(),v={kind:'sedan',hp:110,yaw:0,x:0,y:0,z:140,speed:5}
  root.position.set(0,0,144)
  const a=articulated(false,0),b=articulated(false,0)
  let delta=0
  for(let i=0;i<135;i++){
    v.z+=v.speed/90
    a.advance(root,1/90,[v]);b.advance(root,1/90)
    for(let j=0;j<a.nodes.length;j++){
      assert.ok(a.nodes[j].x.length()<4)
      delta=Math.max(delta,a.nodes[j].x.distanceTo(b.nodes[j].x))
    }
  }
  assert.ok(delta>.1)
})
test('campus points and each venue finish resolve to finite geometry',()=>{
  assert.equal(campusPOIs.length,86)
  for(const p of campusPOIs)assert.ok(p.name&&Number.isFinite(ground(p.x,p.z)),p.name)
  const part=(x,y,z,w,h,d)=>assert.ok(Number.isFinite(x+y+z+w+h+d)&&Math.min(w,h,d)>0)
  let count=0
  for(const site of sites)for(const f of site.floors){
    const a=decor.find(o=>o.kind==='explore'&&o.id===site.id&&o.y===f.y)
    assert.ok(a,site.id)
    roomFinish(a,site,{box:part,detail:part,light:part},0xffffff)
    count++
  }
  assert.equal(count,72)
})

test('rush hour adds traffic outside the view and retires only unoccupied, undamaged pairs',()=>{
  const w=new World(),p=w.add('solo','commute')
  const cars=()=>w.vehicles.filter(v=>v._.commuter)
  w.weather={rush:1}
  for(let i=0;i<80;i++){w.commute();w.time+=2.1}
  const fleet=cars()
  assert.ok(fleet.length>=2&&fleet.length<=4)
  for(const v of fleet)assert.ok(Math.hypot(p.x-v.x,p.z-v.z)>70&&v.seats[0])
  p.x=-865;w.weather.rush=0
  fleet[0].hp-=5
  w.commute()
  assert.deepEqual(cars().map(v=>v.id),[fleet[0].id])
  w.weather.rush=1
  for(let i=0;i<50;i++){w.time+=2.1;w.commute()}
  assert.ok(cars().length>=2)
  assert.equal(new Set(w.vehicles.map(v=>v.id)).size,w.vehicles.length)
  assert.equal(new Set(w.npcs.map(n=>n.id)).size,w.npcs.length)
})

for(const [kind,s] of Object.entries(fleetSpecs))test('parked service cycle · '+kind,()=>{
  const w=new World(),p=w.add('solo','service')
  if(s.facility){
    const [x,y,z]=kind==='kraken'?[-1530,-43,94]:[1560,0,-1407]
    Object.assign(p,{x,y,z})
    w.step(dt)
  }else command({world:w},p.id,'callCraft',kind)
  const v=[...w.vehicles,...w.craft].find(v=>v.kind===kind&&(s.facility||v.summoned))
  assert.ok(v)
  const approach=s.facility?p:w.events.findLast(e=>e.type==='craftDelivery')
  const spot={x:approach.x,y:approach.y,z:approach.z}
  // The separate abyss suite exercises the consoles, timers and berth walk.
  // Here simulate a cleared driver and test the service path at rest.
  if(s.facility){
    w.board(p,v,0,true)
    assert.ok(!p.vehicle)
    if(kind==='kraken'){p.clearance=v.generation;w.abyssUnlock=w.time}
    else {p.voidAccess=v.generation;v.startEnd=w.time}
  }
  Object.assign(p,spot,{money:50000})
  w.board(p,v,0,true)
  assert.equal(v.seats[0],p.id)
  for(const [side,x,z] of [['front',0,.5],['left',-.49,0]]){
    const hp=v.hp,c=Math.cos(v.yaw),b=Math.sin(v.yaw)
    w.dent(v,s.hp*.15,null,{x:v.x+x*s.w*c+z*s.d*b,y:v.y+.38,z:v.z-x*s.w*b+z*s.d*c},'collision')
    assert.ok(v.hp>0&&v.hp<hp&&v.damage[side]>0,side)
  }
  assert.equal(p.vehicle,v.id)
  w.repair(p)
  assert.equal(v.hp,s.hp)
  assert.ok(!v.damage.front&&!v.damage.left&&!v.punctures&&!v.struts&&!v.airDamage)
  assert.ok(w.leave(p,spot))
  assert.ok(!v.seats[0]&&!p.vehicle)
})
