import {sprintSpeed} from '../public/locomotion.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {prediction} from '../public/motion.js'
import {poseTrack,cameraAnchor,followCamera} from '../public/camera.js'
import {PerspectiveCamera} from 'three'
import {seatPose} from '../public/rules.js'
import {displayDrive} from '../public/driver-prediction.js'
import {drivingStage,driveTrial,walkTrial,remoteTrial} from '../tools/motion-replay.js'

// The server integrates a 78 ms acceleration ramp from rest.
const distanceFromRest=t=>sprintSpeed*(t<.078?t*t/(2*.078):t-.039)

test('a stale stationary ack does not drag back a new sprint before its first confirmed press',()=>{
  const p={id:'p',x:192,y:0,z:-220,hp:100,speed:0,weapon:0,action:'idle',ack:0,stamina:100}
  const pos={},m=prediction(pos),state={players:[p],npcs:[],vehicles:[],craft:[]}
  m.receive(p,state,0,true,0)
  const sprint={x:0,z:1,sprint:true}
  for(let i=1;i<=15;i++){
    const time=i*1000/60
    if(i%2)m.send({...sprint},time-1000/60)
    if(i%4===0)m.receive(p,state,time,false,i/2)
    m.frame(1/60,sprint,p,state,time)
    assert.ok(Math.abs(pos.z-p.z-distanceFromRest(i/60))<1e-8)
  }
  const old=pos.z
  const back=m.send({...sprint,z:-1},250)
  m.frame(1/60,back,p,state,1000*16/60)
  assert.ok(pos.z<old)
})

for(const syncHz of [15,20,30]){
  test(syncHz+' Hz · sprints, turns and jumps survive lost snapshots and high input jitter',()=>{
    for(const hz of [30,60,120])for(const turn of [0,1.7]){
      const input={hz,syncHz,rtt:305,jitter:80,turn,loss:true}
      const r=walkTrial(input)
      assert.ok(Math.abs(r.first-distanceFromRest(1/hz))<1e-8)
      assert.ok(r.final<.003&&r.pull<1)
      const jump=walkTrial({...input,jump:true})
      assert.equal(jump.firstJump,0)
      assert.deepEqual([jump.takeoffs,jump.landings],[1,1])
      assert.ok(jump.apex>1.19&&jump.apex<1.25)
      assert.ok(jump.final<.003)
    }
  })
  test(syncHz+' Hz · local steering, brake, sliding and reverse begin before the server reply',()=>{
    for(const hz of [30,60,120]){
      const run=driveTrial({hz,syncHz,rtt:305,jitter:80,loss:true})
      assert.ok(run.throttle<=1000/hz+.001&&run.reverse<=1000/hz+.001)
      assert.ok(run.steer===0&&run.brake===0&&run.hand===0)
      assert.ok(run.slip>.5&&run.frames.some(a=>a.speed<-5))
      assert.ok(run.seatError<1e-6&&run.peak<18/hz)
      assert.ok(run.skipped>=4&&run.collisions===0&&run.misses===0)
      assert.ok(run.final<.002)
    }
  })
  test(syncHz+' Hz · predictions stop at the hangar wall and a parked car, damage is resolved on the server',()=>{
    for(const scene of ['wall','car'])for(const kind of ['sedan','sport']){
      const r=driveTrial({scene,kind,hz:120,syncHz,rtt:305,jitter:80,loss:true})
      assert.equal(r.collisions,0,scene+' '+kind)
      assert.ok(r.damage>0&&r.final<.005)
    }
  })
  test(syncHz+' Hz · remote passenger stays with the car through jitter and bunched snapshots',()=>{
    for(const hz of [30,60,120]){
      const steady=remoteTrial({hz,syncHz})
      assert.ok(steady.min>14.99&&steady.max<15.01)
      for(const gap of [0,.15,.2]){
        const result=remoteTrial({hz,syncHz,gap,jitter:gap?0:80})
        assert.ok(result.min>=-1e-8&&result.max<=21.001,JSON.stringify(result))
        assert.ok(result.frozen<hz*.25)
      }
    }
  })
}

test('prediction stops on a lost link, driver handoff, boarding as a passenger or a vehicle wreck',()=>{
  const {w,p,v,r}=drivingStage()
  const state={players:w.players,npcs:[],vehicles:new Map([[v.id,v]]),craft:[]}
  const m=prediction({}),dt=1/60,me={...p}
  m.receive(me,state,0,true,0)
  const raw={...v,_:{...v._}},input=m.send({z:1,x:-.7},0)
  let shown
  for(let i=1;i<18;i++)shown=m.frame(dt,input,me,state,i*1000/60)
  assert.ok(shown.speed>1&&shown.yaw!==v.yaw)
  assert.deepEqual(v,raw)
  const stop=[shown.x,shown.z,shown.yaw]
  for(let i=18;i<50;i++){
    shown=m.frame(dt,input,me,state,i*1000/60)
    assert.deepEqual([shown.x,shown.z,shown.yaw],stop)
  }
  const visuals=new Map([[v.id,{...v}]])
  displayDrive(visuals,shown)
  assert.deepEqual(cameraAnchor(visuals,me,{}),seatPose(shown,0))
  assert.deepEqual(cameraAnchor(visuals,r,{}),seatPose(shown,1))
  v.seats=[r.id,p.id]
  me.seat=1
  m.receive(me,state,900,false,27)
  assert.equal(m.frame(dt,input,me,state,910),null)
  v.seats=[p.id,r.id]
  me.seat=0
  m.receive(me,state,1000,false,30)
  assert.equal(m.frame(dt,{},me,state,1010).speed,0)
  for(const key of ['roll','sinking','hp']){
    Object.assign(v,{roll:0,sinking:0,hp:100},key==='hp'?{hp:0}:{[key]:1})
    m.receive(me,state,1100,false,33)
    assert.equal(m.frame(dt,input,me,state,1110),null)
  }
})

test('remote hands, head, gaze and gait interpolate across the cyclic seam, death remains immediate',()=>{
  const s={id:'p',x:0,y:0,z:0,yaw:3.13,action:'walk',hp:100,age:2,steer:-1,
    braking:0,pitch:.4,look:.8,gaitPhase:.95}
  const actors=new Map([[s.id,s]]),sample=poseTrack()
  sample(actors,0,{received:0,tick:0})
  Object.assign(s,{yaw:-3.13,age:2+1/15,steer:1,braking:1,pitch:-.4,look:-.8,gaitPhase:.05})
  const pose=sample(actors,.1,{received:1000/15,tick:2}).get(s.id)
  for(const k of ['steer','pitch','look'])assert.ok(Math.abs(pose[k])<1e-7)
  assert.ok(Math.abs(pose.yaw-Math.PI)<1e-7)
  assert.ok(Math.abs(pose.sampleAge-2-1/30)<1e-7)
  assert.ok(Math.abs(pose.braking-.5)<1e-7&&Math.abs(pose.gaitPhase)<1e-7)
  assert.equal(s.steer,1)
  Object.assign(s,{action:'dead',hp:0,age:0})
  assert.equal(sample(actors,.14,{received:2000/15,tick:4}).get(s.id).action,'dead')
})

test('remote extrapolation stops at the hangar and a seat change retains the current view angle',()=>{
  const {p,v}=drivingStage('wall')
  v.speed=15;v.z=124.8
  const track=poseTrack(),cars=new Map([[v.id,v]])
  track(cars,0,{tick:0,received:0})
  v.z=123.8
  const shown=track(cars,.16,{tick:2,received:1000/15})
  assert.equal(shown.get(v.id).z,123.8)
  const camera=new PerspectiveCamera(60,16/9,.035,330),follow=followCamera(camera)
  const view={yaw:Math.PI,pitch:-.09,aim:false}
  const frame=()=>follow(cameraAnchor(shown,p,view),p,view,shown,1/60)
  frame()
  const previous=camera.position.clone(),angle=camera.quaternion.clone()
  p.seat=1
  const changed=frame()
  assert.equal(changed.origin.x,seatPose(v,1).x)
  assert.ok(previous.distanceTo(camera.position)<.32)
  for(let i=0;i<45;i++)frame()
  assert.ok(Math.abs(camera.position.x-seatPose(v,1).x)<.001)
  assert.ok(camera.quaternion.angleTo(angle)<1e-6)
})
