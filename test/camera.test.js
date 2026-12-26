import test from 'node:test'
import assert from 'node:assert/strict'
import {cameraAnchor,vehicleTrack,closeRange} from '../public/camera.js'
import {cameraLimit,seatPose} from '../public/rules.js'

const car=()=>({id:'c1',kind:'sedan',x:0,y:0,z:0,yaw:0,speed:15})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`)

test('close combat frames a nearby opponent through knockdown, excluding guns and passers behind',()=>{
  const me={id:'p1',x:0,y:0,z:0,hp:100,weapon:0}
  const other={id:'p2',x:0,y:0,z:1.1,hp:100}
  const weight=()=>closeRange(me,0,me,{players:[me,other],npcs:[]})
  close(weight(),1)
  me.weapon=2;close(weight(),0)
  me.weapon=1;other.hp=0;other.age=.5;close(weight(),1)
  other.age=1;close(weight(),0)
  other.hp=100;other.z=-1;close(weight(),0)
  other.z=2.48;assert.ok(weight()>.4&&weight()<.6)
  me.vehicle='car';close(weight(),0)
})

test('15 Hz packets give 60 distinct, even camera steps per second at 15 m/s',()=>{
  for(const jitter of [0,.012]){
    const track=vehicleTrack(),v=car(),cars=new Map([[v.id,v]])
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
    const track=vehicleTrack(),v={...car(),kind,yaw:Math.PI-.08}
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
  const track=vehicleTrack(),v={...car(),x:13,z:-7},cars=new Map([[v.id,v]])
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
