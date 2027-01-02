import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {aimSight,followCamera} from '../public/camera.js'
import {lookControl} from '../public/look.js'
import {World} from '../sim.js'
import {contactRange,weapons} from '../public/rules.js'
import {barrierTrace} from '../public/shot-path.js'

const yaw=Math.PI
function fixture(wpn=2,aim=false,firstPerson=false,shoulder=1){
  const w=new World(),p=w.add('p','甲')
  Object.assign(p,{x:0,z:127,y:0,yaw,pitch:-.09,weapon:wpn,aim,protect:0})
  w.actors=[p];w.vehicles=[];w.craft=[];w.npcs=[]
  const camera=new PerspectiveCamera(60,16/9,.035,330),follow=followCamera(camera)
  const view={yaw,pitch:p.pitch,aim,settings:{firstPerson,shoulder}}
  const target=()=>{
    const state={players:w.players,npcs:new Map(w.npcs.map(a=>[a.id,a])),vehicles:new Map(w.vehicles.map(v=>[v.id,v])),craft:new Map(),poles:w.poles}
    const rig=follow(p,p,view,state.vehicles,1/60,state.craft)
    camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    return {...aimSight(camera,rig,p,state),rig}
  }
  return {w,p,view,camera,target}
}
for(const first of [false,true])for(const side of [-1,1])for(const [k,ads] of [[2,false],[2,true],[6,true]]){
  test('stable optical sight while a vehicle crosses · '+[first,side,k,ads],()=>{
    const {w,p,camera,target}=fixture(k,ads,first,side)
    const landmark=()=>new Vector3(0,1.5,71).project(camera)
    const start=target(),ref=landmark()
    let intercepted=0
    for(let i=0;i<=80;i++){
      w.vehicles=[{id:'c',kind:'sedan',x:i/10-4,y:0,z:125,yaw:Math.PI/2,hp:220,seats:[]}]
      const {rig,cross,point,bore,blocked}=target()
      // The server resolves rifle drop and cover, not one straight ray.
      const hit=barrierTrace(k,rig.origin,bore,contactRange(k),
        (o,d,l)=>w.trace(p,o,d,l),w.debris,weapons[k].damage)
      if(hit.target)intercepted++
      assert.ok(start.cross.distanceTo(cross)<1e-7&&ref.distanceTo(landmark())<1e-7)
      assert.ok(point.clone().unproject(camera).distanceTo(hit.end)<1e-6)
      if(Math.abs(point.x-cross.x)>.012)assert.ok(blocked)
    }
    assert.ok(intercepted>0)
  })
}
for(const d of [2.3,6,18,46])for(const side of [-1,1]){
  test('sight and real ADS shot agree at '+d+' m, shoulder '+side,()=>{
    const {w,p,target,view}=fixture(2,true,false,side)
    view.pitch=p.pitch=0
    const a=w.add('q','乙')
    // Align the target with both offsets of the parallel shoulder ray.
    // Leaving it at ground level sends the centre ray above its head.
    const lens=target().rig
    Object.assign(a,{x:lens.side,y:lens.lift,z:127-d,yaw:0,protect:0})
    w.actors=[p,a]
    const {dx,dy,point,cross,end}=target()
    assert.ok(Math.hypot(point.x-cross.x,point.y-cross.y)<.002)
    w.input(p.id,{aim:true,fire:true,yaw,pitch:0,zero:[dx,dy]})
    w.input(p.id,{aim:true,fire:false,yaw:yaw+.02,pitch:.04})
    w.attack(p,p._.press)
    const shot=w.events.find(e=>e.type==='shot')
    assert.equal(shot.targetId,a.id)
    assert.ok(Math.hypot(end.x-shot.tx,end.y-shot.ty,end.z-shot.tz)<1e-6)
    assert.equal(p.inventory[2].ammo,11)
  })
}
for(const aim of [true,false])test('one-tick press and release keep original sight and spread · '+aim,t=>{
  const {w,p,target,view}=fixture(2,aim,true)
  t.mock.method(Math,'random',()=>.02)
  view.pitch=p.pitch=0
  const {dx,dy}=target()
  w.input(p.id,{aim,fire:true,yaw,pitch:0,zero:[dx,dy]})
  w.input(p.id,{aim:!aim,fire:false,yaw:yaw+.21,pitch:.08})
  w.step(1/30)
  const rounds=w.events.filter(e=>e.type==='shot'&&e.id===p.id)
  assert.equal(rounds.length,1)
  const s=rounds[0]
  assert.equal(p.inventory[2].ammo,11)
  assert.equal(p.aim,!aim)
  assert.ok(aim?Math.abs(s.tx-s.x)<1e-6:s.tx-s.x>.1)
})
test('no backwards shots, no supplied position and no invalid convergence values',()=>{
  for(const zero of [[Infinity,0],[1,0],[0,-2],[Math.PI,0],[0,'0'],42]){
    const {w,p}=fixture(2,true)
    w.input(p.id,{fire:true,zero,origin:{x:300,z:20}})
    assert.equal(p._.press.bearing,undefined)
    w.attack(p,p._.press)
    const s=w.events.find(e=>e.type==='shot')
    assert.equal(s.x,p.x);assert.equal(s.z,p.z)
    assert.ok(s.tz<s.z)
  }
})
for(const hz of [24,60,120])test('align once on takeover, yield instantly to manual view · '+hz,()=>{
  for(const firstPerson of [false,true])for(const heading of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const v={id:'car',yaw:heading,speed:0},me={seat:0},view={yaw:.1,pitch:.2}
    const ctl=lookControl(view,{firstPerson,follow:'off'})
    let key=''
    const tick=i=>ctl.frame(me,v,null,k=>k===key,i*1000/hz,1/hz)
    ctl.board(0,me,v)
    for(let i=0;i<hz;i++)tick(i)
    assert.ok(Math.abs(Math.sin((view.yaw-heading)/2))<1e-7)
    const side=view.yaw
    v.yaw+=1;v.speed=21
    for(let i=0;i<hz;i++)tick(i)
    assert.equal(view.yaw,side)
    ctl.board(0,me,v);tick(1)
    key='ArrowUp';tick(2);key=''
    const held=view.yaw
    for(let i=0;i<hz;i++)tick(i)
    assert.equal(view.yaw,held)
    me.seat=1;ctl.board(0,me,v);tick(1);assert.equal(view.yaw,held)
  }
})
