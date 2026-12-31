import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,resetDrive,velocity} from '../public/driving.js'
import {roadSpecs,vehiclePose} from '../public/rules.js'
import {World} from '../sim.js'
const dt=1/120
function start(kind,speed,surface='asphalt'){
  const v={kind,surface,x:0,y:0,z:0,yaw:0}
  resetDrive(v)
  v.speed=speed
  return v
}
function measure(v,input,hz=120){
  const dt=1/hz
  let distance=0,stop=0,peak=0
  const direction=Math.sign(v.speed)
  for(let i=0;i<hz*8;i++){
    drive(v,input,dt)
    distance+=velocity(v,dt).z*dt*direction
    peak=Math.max(peak,vehiclePose(v).pitch*direction)
    if(v.speed===0){stop=(i+1)*dt;break}
  }
  assert.ok(stop>0)
  return {distance,stop,peak}
}
for(const kind of Object.keys(roadSpecs))test(kind+' · service stop, intentional reverse, damped rebound and independent parking brake',()=>{
  const v=start(kind,8),dry=measure(v,{z:-1})
  const wet=measure(start(kind,8,'wet'),{z:-1})
  assert.ok(wet.distance>dry.distance)
  if(kind!=='hovercar'){
    assert.ok(dry.peak>.006)
    assert.ok(v.dive>0)
    assert.ok(dry.stop>(kind==='mammoth'?.24:kind==='fang'||kind==='spider'?.30:.35))
    const coarse=measure(start(kind,8),{z:-1},30)
    assert.ok(Math.abs(coarse.distance-dry.distance)<.01)
  }
  for(let i=0;i<240;i++){
    drive(v,{footBrake:true},dt)
    assert.equal(v.speed,0)
    assert.equal(v.power,0)
  }
  assert.ok(Math.abs(vehiclePose(v).pitch)<.0001)
  drive(v,{},dt)
  for(let i=0;i<100;i++)drive(v,{z:-1},dt)
  assert.ok(v.speed<0)
  assert.ok(measure(v,{footBrake:true}).peak>0)
  drive(v,{z:1,sprint:true,brake:true},dt)
  assert.equal(v.speed,0)
  assert.equal(v.handbrake,true)
})
test('single driver · holding S crosses zero and engages reverse without another keydown',()=>{
  const w=new World(()=>.5),p=w.add('driver','測試')
  const v=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats[0])
  w.vehicles=[v]; w.npcs=[];w.craft=[]
  Object.assign(v,{x:620,y:0,z:-940,yaw:Math.PI/2})
  w.board(p,v,0)
  v.speed=3
  let stopped=false
  for(let i=0;i<30;i++){
    w.input(p.id,{z:-1});w.step(1/30)
    if(v.speed===0)stopped=true
    if(v.speed<0)assert.ok(stopped)
  }
  assert.ok(stopped)
  assert.ok(v.speed<0)
})
test('slope drag and torque limit leave an overspeeding car free to coast',()=>{
  const down=start('sedan',28),up={...down},flat={...down}
  down.grade=-.18;up.grade=.18
  for(const v of [down,up,flat])drive(v,{},1/30)
  assert.ok(up.speed<flat.speed&&flat.speed<down.speed)
  const drag=.78+.034*28+.00155*28**2
  assert.ok(flat.speed>=28-drag/30&&flat.speed<28)
})
