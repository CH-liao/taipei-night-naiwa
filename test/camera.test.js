import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {World} from '../sim.js'
import {cameraAnchor,poseTrack,followCamera,sight} from '../public/camera.js'
import {cameraLimit,seatPose} from '../public/rules.js'

const car=()=>({id:'c1',kind:'sedan',x:0,y:0,z:0,yaw:0,speed:15})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`)

function scene(weapon,aim=false){
  const camera=new PerspectiveCamera(65,16/9,.035,330),follow=followCamera(camera)
  const me={id:'p1',x:0,y:0,z:0,yaw:0,hp:100,weapon}
  const peer={id:'p2',x:0,y:0,z:2,yaw:0,hp:100}
  const state={players:new Map([['p1',me],['p2',peer]]),vehicles:new Map(),npcs:new Map()}
  const view={yaw:0,pitch:0,aim}
  const step=(dt=1/60)=>{
    const rig=follow(me,me,view,state.vehicles,dt)
    camera.fov=rig.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return {...sight(camera,rig,me,state),...rig}
  }
  return {camera,me,peer,state,view,step}
}

test('traffic and targets do not shift the background, including melee, ADS and scope',()=>{
  for(const [weapon,aim] of [[0,false],[1,false],[2,false],[2,true],[6,true]]){
    const {camera,step,state,peer}=scene(weapon,aim)
    const first=step()
    const landmark=()=>new Vector3(0,1.48,55).project(camera)
    const ref=landmark()
    if(weapon<2){
      const x=z=>new Vector3(0,1,z).project(camera).x
      assert.ok(Math.abs(x(1)-x(0))*640>60)
      assert.ok(Math.abs(x(0))<.85&&Math.abs(x(1))<.85)
    }else assert.equal(first.target,peer)
    state.vehicles.set('c1',{...car(),yaw:Math.PI/2,z:-2.25})
    for(let i=0;i<120;i++){
      peer.x=i/30
      peer.hp=i<90?100:0
      const rig=step()
      if(weapon===2)assert.ok(rig.foreground.has('c1'))
      close(landmark().distanceTo(ref),0)
    }
    state.vehicles.clear()
    assert.equal(step().target,undefined)
    close(landmark().distanceTo(ref),0)
  }
})

test('reticle unprojects to the server centre ray through zoom, crouch, wall and car occlusion',()=>{
  const {camera,me,peer,step,state,view}=scene(2)
  const world=new World()
  world.actors=[me,peer]
  for(let i=0;i<105;i++){
    if(i===8)view.aim=true
    if(i===23)me.crouch=true
    if(i===40)me.weapon=6
    if(i===55)state.vehicles.set('c1',{...car(),z:4,seats:[]})
    if(i===72){state.vehicles.clear();Object.assign(me,{x:13,z:-7});Object.assign(peer,{x:13,z:-14});view.yaw=Math.PI}
    world.vehicles=[...state.vehicles.values()]
    const {target,point,origin,dir}=step()
    const hit=world.trace(me,origin,dir,me.weapon===6?172:64)
    assert.equal(target,hit.target?.seats?undefined:hit.target)
    close(point.clone().unproject(camera).distanceTo(hit.end),0)
    assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1)
  }
})

test('frame-rate independent lens and crouch transitions, stable heading through wall recovery',()=>{
  let baseline
  for(const hz of [30,60,120]){
    const {step,view,camera,me}=scene(6)
    step()
    view.aim=true;me.crouch=true
    for(let i=0;i<hz/10;i++)step(1/hz)
    assert.ok(camera.fov<65&&camera.fov>23)
    if(baseline)close(camera.position.distanceTo(baseline),0)
    baseline=camera.position.clone()
    for(let i=0;i<hz;i++)step(1/hz)
    close(camera.fov,23)
    close(camera.getWorldDirection(new Vector3()).z,1)
  }
  const {step,view,camera,me}=scene(2)
  Object.assign(me,{x:13,z:-10.6})
  let r=step().range
  assert.ok(r<.5)
  for(let i=0;i<60;i++){
    me.z+=.08
    const {origin,range}=step()
    assert.ok(range>=r-.0001&&range-r<.18)
    const arm=camera.position.clone().sub(origin).normalize()
    assert.ok(cameraLimit(origin,arm,[])>range)
    close(camera.getWorldDirection(new Vector3()).z,1)
    r=range
  }
  assert.ok(r>3.4)
  for(const pitch of [-1.18,.97]){
    view.pitch=pitch
    for(let i=0;i<40;i++){
      view.yaw=i*1.31
      step()
      assert.ok(camera.position.y>=.12)
      close(camera.getWorldDirection(new Vector3()).y,Math.sin(pitch))
    }
  }
})

test('15 Hz packets give 60 distinct, even camera steps per second at 15 m/s',()=>{
  for(const jitter of [0,.012]){
    const track=poseTrack(),v=car(),cars=new Map([[v.id,v]])
    const me={vehicle:v.id,seat:0},view={pos:{}}
    let next=0,previous
    for(let i=0;i<=60;i++){
      const t=i/60,arrival=next/15+(next%2)*jitter
      if(t>=arrival){
        view.received=arrival*1000
        view.tick=next*2
        v.z=view.pos.z=next++ // unpack reuses the same object
      }
      const frame=track(cars,t,view)
      const p=cameraAnchor(frame,me,view)
      close(p.z,frame.get(v.id).z-.08)
      if(i)assert.ok(Math.abs(p.z-previous-.25)<(jitter?.012:1e-8))
      previous=p.z
      assert.equal(v.z,view.pos.z)
    }
  }
})

test('driver and passenger track the same turning chassis across the yaw seam and release on exit',()=>{
  for(const kind of ['bike','sedan']){
    const track=poseTrack(),v={...car(),kind,yaw:Math.PI-.08}
    const cars=new Map([[v.id,v]]),view={pos:{x:3,y:0,z:5}}
    track(cars,0,{received:0,tick:0})
    Object.assign(v,{z:-1,y:.2,yaw:-Math.PI+.08})
    const frame=track(cars,.1,{received:1000/15,tick:2})
    for(const seat of [0,1]){
      const p=cameraAnchor(frame,{vehicle:v.id,seat},view)
      const expected=seatPose({...v,yaw:Math.PI,y:.1,z:-.5},seat)
      for(const key of ['x','y','z','yaw'])close(p[key],expected[key])
      close(view.rideYaw,Math.PI)
    }
    assert.equal(cameraAnchor(frame,{vehicle:null},view),view.pos)
    assert.equal(view.rideYaw,undefined)
  }
})

test('bounded interpolation handles stalls, wall and traffic occlusion, resets and offline replay',()=>{
  const track=poseTrack(),v={...car(),x:13,z:-7},cars=new Map([[v.id,v]])
  const view={received:0,tick:0}
  track(cars,0,view)
  close(track(cars,2,view).get(v.id).z,-6.5)
  v.z=-8
  const frame=track(cars,2,{received:2000,tick:60})
  const origin=cameraAnchor(frame,{vehicle:v.id,seat:0},view)
  origin.y+=1.5
  const dir={x:0,y:0,z:-1}
  const wall=cameraLimit(origin,dir,frame.values(),v.id)
  assert.ok(wall>2.8&&wall<3.1)
  assert.equal(cameraLimit(origin,dir,frame.values()),0)
  const traffic={...v,id:'c2',z:-12}
  assert.ok(cameraLimit(origin,dir,[v,traffic],v.id)<wall)
  v.z=60
  close(track(cars,2+1/15,{received:2000+1000/15,tick:62}).get(v.id).z,60)
  assert.equal(track(cars,3,{}),cars)
})

test('remote jump follows the interpolated feet while the upper body shoots',()=>{
  const track=poseTrack(),p={id:'p2',x:0,y:0,z:0,hp:100,action:'shoot',yaw:0,speed:3,airborne:false,vy:0}
  const actors=new Map([[p.id,p]])
  const samples=[]
  for(let i=0;i<=16;i++){
    const packet=Math.floor(i/4)
    if(i%4===0)Object.assign(p,{x:packet*.2,y:[0,.3,.3,0,0][packet],
      airborne:packet===1||packet===2,vy:[0,4,-4,0,0][packet]})
    const pose=track(actors,i/60,{tick:2*packet,received:packet*1000/15}).get(p.id)
    if(i>=4)close(pose.x,(i-4)*.05)
    assert.equal(pose.action,'shoot')
    assert.equal(pose.airborne,pose.y>0)
    samples.push(pose.vy)
  }
  assert.ok(samples[5]>0&&samples[15]<0&&samples[16]===0)
})
