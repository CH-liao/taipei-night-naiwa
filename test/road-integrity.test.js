import test from 'node:test'
import assert from 'node:assert/strict'
import {audit} from '../tools/road-integrity.js'
import {World} from '../sim.js'
import {driverPrediction} from '../public/driver-prediction.js'
import {streetProps} from '../public/roadside.js'
import {chassis,impact,resetDrive,blockedByWall} from '../public/driving.js'
import {roadSpecs} from '../public/rules.js'
import {roadSweep,roadConditions} from '../public/road-step.js'
import {walls,nearbyWalls,roads} from '../public/map.js'
import {signalLocation} from '../public/road-fixtures.js'

test('combined pedals, delayed acknowledgements, vertical separation and breakaway poles',async()=>{
  const data=await audit()
  assert.equal(data.all.length,Object.keys(roadSpecs).length)
  for(const {kind,combinations,speed,seconds,stop,radius,back,sweeps} of data.all){
    for(const row of sweeps){
      if(!row.panel)assert.equal(row.embedded,false,kind+JSON.stringify(row))
      assert.equal(row.penetration,false,kind+JSON.stringify(row))
    }
    assert.ok(seconds<15&&speed>0&&stop>0,kind)
    assert.ok(radius.yaw< -3&&Math.abs(back.yaw)>3,kind)
    for(const c of combinations){
      if(!c.brake)assert.ok(c.minRoll>0&&c.first<200,kind+JSON.stringify(c))
      else assert.ok(Math.abs(c.speed)<Math.min(13,roadSpecs[kind].speed),kind)
    }
  }
  assert.ok(data.gapNormal<.101&&data.gapLateMoving<.55)
  assert.equal(data.map.signals,100)
  assert.equal(data.map.expected,data.map.signals)
  assert.equal(data.map.landingClear,true)
  assert.equal(data.map.missed,0)
  assert.ok(data.stackedOverlap)
  for(const row of data.posts){
    assert.equal(row.fallen,1)
    assert.equal(row.mutated,0)
    assert.ok(row.gap<.03&&Math.abs(row.motor-row.server)<.005)
  }
})
test('signal supports stay indexed while every through lane remains open at grade',()=>{
  const posts=walls.filter(b=>b.style==='signalPost')
  assert.equal(posts.length,100)
  for(const x of roads)for(const z of roads)for(const side of [-1,1]){
    const {px,pz,qz}=signalLocation(x,z,side)
    for(const at of [pz,qz]){
      const matching=posts.filter(post=>post.x===px&&post.z===at)
      assert.equal(matching.length,1)
      assert.equal(matching[0].w,.13)
      assert.equal(matching[0].h,5.04)
    }
  }
  assert.ok(!posts.some(post=>post.x===-102.85&&post.z===-6.85))
  for(const pole of posts){
    assert.ok(nearbyWalls(pole.x,pole.z).includes(pole))
    const v={kind:'bike',yaw:0,x:pole.x,y:0,z:pole.z}
    assert.ok(blockedByWall(v,roadSpecs.bike))
  }
  for(const kind of ['bus','bike','tank','apc','sedan']){
    for(const yaw of [0,Math.PI/2])for(let d=-9;d<=9;d+=.25){
      const v={kind,yaw,x:d*Math.sin(yaw),z:d*Math.cos(yaw),y:0}
      assert.equal(blockedByWall(v,roadSpecs[kind]),null)
    }
  }
})
test('pivot sweep, underpass grade, armour mass transfer and rollover',()=>{
  const v={kind:'tank',x:720,z:-219,y:-2.1,yaw:0},other={kind:'sedan',yaw:Math.PI/2}
  resetDrive(v);resetDrive(other)
  roadConditions(v,0)
  assert.ok(v.grade>.13&&v.grade<.15)
  assert.ok(roadSweep(v,{yaw:-.5},1/30).steps>=6)
  other.speed=34
  const result=impact(other,v,{nx:-1,nz:0})
  assert.ok(chassis.tank.mass>20*chassis.sedan.mass)
  assert.ok(result.second.delta<2)
  assert.equal(result.second.flip,0)
})

for(const kind of ['cone','bin','crush','walker'])test('single driver · local contact response matches authority without mutating '+kind,()=>{
  const w=new World(),p=w.add('road','測試'),v=w.vehicles.find(o=>o.kind==='sedan'&&!o.seats[0])
  const s=roadSpecs.sedan
  const pos=kind==='cone'?{x:16-s.d/2-.29,z:5.8,yaw:Math.PI/2}:
    kind==='bin'?{x:30,z:-7.23+s.d/2+.44,yaw:Math.PI}:{x:0,z:144,yaw:0}
  Object.assign(v,pos,{y:0,speed:7,park:false})
  const npc=w.npcs.find(o=>!o.vehicle&&o.role==='ped')
  w.board(p,v,0,true)
  w.vehicles=[v];w.craft=[];w.npcs=[];w.actors=[p]
  if(kind==='walker'){
    Object.assign(npc,{x:v.x,z:v.z+s.d/2+.41,y:0,speed:0})
    w.npcs.push(npc);w.actors.push(npc)
  }
  if(kind==='crush'){
    const prop=streetProps[0],[x,,z]=s.axles[0]
    w.debris.set(prop.id,{id:prop.id,x,y:prop.radius,z:v.z+z-prop.radius,yaw:0,tilt:Math.PI/2,_:{prop,age:4}})
  }
  const model=driverPrediction(),snap=w.snapshot(),original=JSON.stringify(snap)
  model.receive(p,0,0,true,snap.vehicles,new Map(),snap.npcs,snap.debris)
  for(let i=1;i<=5;i++){
    w.time=i/30
    w.input(p.id,{z:1})
    w.carStep(v,1/30)
    const predicted=model.frame(1/30,{z:1},p,i*1000/30)
    for(const k of ['x','y','z','speed','spring'])assert.ok(Math.abs(predicted[k]-v[k])<1e-6,
      JSON.stringify({kind,i,k,predicted:predicted[k],actual:v[k]}))
  }
  assert.equal(JSON.stringify(snap),original)
  if(kind==='walker')assert.ok(npc.hit||!npc.hp)
  else assert.equal(w.events.filter(e=>e.type==='prop').length,1)
})
for(const kind of ['gunship','hoverbike'])test('single driver · boosted powered climb under junction signals · '+kind,()=>{
  const w=new World(),p=w.add('climb','試飛')
  const v=w.act(p.id,'callCraft',kind),point=w.events.findLast(e=>e.type==='craftDelivery')
  assert.ok(v&&point.distance<19)
  Object.assign(p,{x:point.x,y:point.y,z:point.z,yaw:Math.atan2(v.x-point.x,v.z-point.z)})
  w.act(p.id,'enter')
  for(let i=0;p.transfer&&i<104;i++)w.step(1/30)
  assert.equal(p.vehicle,v.id)
  if(kind==='gunship'){
    // Warm the rotor and lift vertically clear of the junction before pitching forward.
    for(let i=0;i<90;i++){w.input(p.id,{z:1});w.step(1/30)}
    for(let i=0;i<16;i++){w.input(p.id,{jump:true});w.step(1/30)}
  }
  for(let i=0;i<36;i++){
    w.input(p.id,{sprint:true,z:1,jump:true,brake:true})
    w.step(1/30)
  }
  assert.equal(w.events.filter(e=>e.type==='crash'&&e.id===v.id).length,0)
  assert.ok(v.speed>10&&v.y>5)
})
test('a front overhang on either viaduct ramp is above the slab, while lower traffic still meets the pier',()=>{
  for(const side of [-1,1]){
    for(const kind of ['apex','tank','semi','bus'])for(let i=0;i<=340;i++){
      const z=side*(89-i*.1),v={kind,x:-75,y:Math.min(5.6,i*.02),z,yaw:side>0?Math.PI:0}
      assert.equal(blockedByWall(v,roadSpecs[kind]),null,kind+' '+z)
    }
    assert.ok(blockedByWall({kind:'apex',x:-75,y:0,z:side*59,yaw:0},roadSpecs.apex))
  }
})
