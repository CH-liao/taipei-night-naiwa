import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera} from 'three'
import {followCamera} from '../public/camera.js'
import {World} from '../sim.js'
import {roadSpecs,seatPose,spiderOrigin} from '../public/rules.js'
import {blockedByWall} from '../public/driving.js'
const dt=1/30
function drive(x,z,yaw){
  const w=new World(),p=w.add('driver','visitor')
  const v=w.loanVehicle('spider',{x,z,y:0,yaw})
  w.actors=[p];w.vehicles=[v];w.craft=[];w.board(p,v,0,true)
  const camera=new PerspectiveCamera(60,16/9,.05,700),follow=followCamera(camera)
  const cars=new Map([[v.id,v]])
  let frames=0
  function step(z){
    const {pitchRoad=0,yaw:before}=v
    w.input(p.id,{z});w.step(dt)
    const prior=camera.position.clone()
    follow(seatPose(v,0),p,{pitch:-.09,yaw,settings:{distance:1}},cars,dt,new Map())
    assert.ok(!blockedByWall(v,roadSpecs.spider),'overlap at step '+frames)
    assert.ok(Math.abs((v.pitchRoad||0)-pitchRoad)<.24,'pitch step '+frames)
    assert.ok(Math.cos(v.yaw-before)>.98,'yaw step '+frames)
    if(frames++)assert.ok(camera.position.distanceTo(prior)<1.6,'camera step '+frames+' moved '+camera.position.distanceTo(prior))
  }
  return {step,v}
}
test('East post perimeter supports the rear legs until the machine clears and drives away',()=>{
  for(const [x,z,yaw] of [[1965,-280,Math.PI/2],[1715,-206,0],[1680,-1200,Math.PI],[1515,-350,-Math.PI/2]]){
    const {step,v}=drive(x,z,yaw)
    v.speed=17
    let height=0,landed=false
    for(let i=0;i<100;i++){
      step(1)
      height=Math.max(height,v.y)
      if(height>=7.4&&v.y===0){landed=true;break}
    }
    assert.ok(landed&&!v.cling)
    assert.ok((v.x-x)*Math.sin(yaw)+(v.z-z)*Math.cos(yaw)>20)
    step(-1)
  }
})
test('spider settles on a vertical wall, holds, and backs out smoothly',()=>{
  const {step,v}=drive(1615,-1104,.22)
  for(let i=0;i<70&&v.y<10;i++){step(1);assert.ok(v.z< -1096&&v.speed>=0)}
  const y=v.y
  for(let i=0;i<10;i++)step(0)
  assert.equal(v.y,y)
  assert.equal(v.pitchRoad,-Math.PI/2)
  assert.ok(Math.abs(spiderOrigin(v).z+1096)<.05)
  for(let i=0;i<40;i++)step(-1)
  assert.ok(!v.cling&&v.y===0&&Math.abs(v.pitchRoad)<.08)
})
