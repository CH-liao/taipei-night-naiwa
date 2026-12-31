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
      close(x(0),0);close(x(1),0)
      // Show the opponent above our head instead of displacing the player.
      const y=(z,h)=>new Vector3(0,h,z).project(camera).y
      assert.ok((y(1.45,1.82)-y(0,1.82))*360>12)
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

test('aimed fists and baton project from the same eye ray as contact and stop at reach',()=>{
  for(const [weapon,reach] of [[0,1.87],[1,2.37]]){
    const {camera,peer,me,step,view,state}=scene(weapon,true)
    const world=new World()
    world.actors=[me,peer]
    world.vehicles=[]
    for(const [z,pitch,region] of [[1.5,.09,'head'],[1.5,-.29,'belly'],[reach+.6,.07,undefined]]){
      peer.z=z;view.pitch=pitch
      const rig=step()
      const hit=world.trace(me,rig.origin,rig.dir,reach)
      assert.equal(rig.part,region)
      assert.equal(rig.target,hit.target)
      close(rig.point.clone().unproject(camera).distanceTo(hit.end),0)
    }
    state.players.delete(peer.id)
    assert.equal(step().target,undefined)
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
    close(Math.tan(camera.fov*Math.PI/360)*2,Math.tan(Math.PI/6))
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

const direction=({yaw,pitch})=>new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
const pixels=(p,q)=>Math.hypot(640*(p.x-q.x),360*(p.y-q.y))

test('airport reference stays on the same bearing when changing hands, weapons, ADS, throwing, landing or respawning',()=>{
  const {me,view,step,camera}=scene(0)
  Object.assign(me,{z:127,yaw:Math.PI})
  Object.assign(view,{yaw:Math.PI,pitch:-.09})
  const ref=()=>new Vector3(0,1.5,71).project(camera)
  step()
  const start=ref(),axis=direction(view)
  for(const weapon of [1,2,4,6,7,8,0]){
    me.weapon=weapon
    for(let frame=0;frame<20;frame++){
      const rig=step()
      close(rig.dir.distanceTo(axis),0)
      close(camera.getWorldDirection(new Vector3()).distanceTo(axis),0)
      assert.ok(pixels(ref(),start)<1)
    }
  }
  let prior=ref(),maxChange=0
  for(const [weapon,aim,action] of [
    [2,true,'shoot'],[2,true,'reload'],[6,true,'idle'],[6,false,'reload'],[8,true,'prime'],
    [8,false,'throw'],[7,true,'prime'],[7,false,'cancel'],[0,false,'hurt'],[1,false,'punch']
  ]){
    Object.assign(me,{weapon,action,crouch:action==='reload'})
    view.aim=aim
    for(let k=0;k<22;k++){
      const t=k/30
      me.y=action==='shoot'?Math.max(0,6.5*t-9.5*t*t):0
      me.airborne=me.y>0
      const rig=step(1/30)
      // Remove intentional lens magnification before measuring screen drift.
      const point=ref().multiplyScalar(Math.tan(camera.fov*Math.PI/360)/Math.tan(Math.PI/6))
      maxChange=Math.max(maxChange,pixels(point,prior))
      prior=point
      close(camera.getWorldDirection(new Vector3()).distanceTo(axis),0)
      close(rig.dir.distanceTo(axis),0)
      assert.ok(Math.abs(rig.fov-camera.fov)<1e-9)
    }
  }
  assert.ok(maxChange<9)
  me.hp=0
  me.crouch=true
  step()
  Object.assign(me,{hp:100,crouch:false,x:2,z:128,action:'idle'})
  const respawn=step()
  close(camera.getWorldDirection(new Vector3()).distanceTo(axis),0)
  close(camera.position.x,me.x)
  assert.ok(!respawn.hideSelf)
})

test('arcade walk at 4.5 m/s anticipates both columns without clipping or repeated visibility switches',()=>{
  for(const hz of [30,60,120])for(const weapon of [0,2])for(const shoulder of [-1,1]){
    const {me,view,step,camera}=scene(weapon)
    Object.assign(view,{yaw:Math.PI,pitch:-.09,settings:{shoulder}})
    me.z=6
    let last,prior,peak=0,snap=0,transitions=0,hidden
    for(let i=0;i<hz*2;i++){
      me.x=10+i*4.5/hz
      const {origin,range,hideSelf}=step(1/hz)
      const point=new Vector3(16,1.6,-3.5).project(camera)
      const arm=camera.position.clone().sub(origin)
      assert.ok(cameraLimit(origin,arm.normalize(),[])>range)
      if(last){
        peak=Math.max(peak,last.distanceTo(camera.position))
        snap=Math.max(snap,pixels(point,prior))
        transitions+=Number(hideSelf!==hidden)
      }
      hidden=hideSelf
      last=camera.position.clone()
      prior=point
    }
    assert.ok(peak<.17*60/hz,'camera translation '+peak)
    assert.ok(snap<9*60/hz,'reference motion '+snap)
    assert.ok(transitions<=4)
  }
})

test('both shoulders project hits on the same world ray, with lens limits, first-person sight and quick return',()=>{
  for(const aspect of [16/9,390/844]){
    const {camera,me,peer,view,step}=scene(2)
    camera.aspect=aspect
    const settings=view.settings={shoulder:1,distance:1,fov:60}
    assert.equal(step().fov,60)
    function settle(){
      let rig
      for(let i=0;i<36;i++)rig=step()
      return rig
    }
    const right=camera.position.clone()
    settings.shoulder=-1
    let prev=right
    for(let i=0;i<18;i++){
      const {point,target,origin,dir}=step()
      const hit=point.clone().unproject(camera)
      close(hit.clone().sub(origin).normalize().distanceTo(dir),0)
      assert.equal(target,peer)
      assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1)
      assert.ok(camera.position.distanceTo(prev)<.25)
      prev=camera.position.clone()
    }
    close(camera.position.x,-right.x)
    settings.firstPerson=true
    const eye=settle()
    assert.ok(eye.hideSelf&&eye.firstPerson)
    close(eye.range,0)
    close(camera.position.distanceTo(eye.origin),0)
    close(eye.point.x,0)
    close(eye.point.y,0)
    view.aim=true
    me.weapon=6
    close(Math.tan(settle().fov*Math.PI/360)*2,Math.tan(Math.PI/6))
    me.weapon=2
    view.aim=false
    Object.assign(settings,{firstPerson:false,distance:3,fov:150})
    const far=settle()
    close(far.fov,85)
    close(camera.position.z,-3.92*1.4)
    assert.ok(!far.hideSelf)
    Object.assign(settings,{distance:-2,fov:3})
    close(settle().fov,50)
    close(camera.position.z,-3.92*.65)
    view.rear=true
    step()
    close(camera.getWorldDirection(new Vector3()).z,1)
  }
})

test('a door jamb, wall-hugging turns and a passing vehicle tail never let a wall through the camera ray',()=>{
  const {camera,me,view,state,step}=scene(2)
  view.yaw=Math.PI
  view.pitch=-.09
  for(const hz of [30,60,120]){
    for(let i=0;i<hz*4;i++){
      const t=i/hz
      me.x=16+1.17*Math.sin(t*4)
      me.z=-10.3-2.02*Math.sin(t*2)
      view.yaw=Math.PI+2.9*Math.sin(t*6)
      view.pitch=.69*Math.cos(t*4)
      if(i%17===0)view.aim=!view.aim
      const {origin,range}=step(1/hz)
      const arm=camera.position.clone().sub(origin)
      assert.ok(cameraLimit(origin,arm.normalize(),[])>range)
      close(camera.position.distanceTo(origin),range)
      close(camera.getWorldDirection(new Vector3()).distanceTo(direction(view)),0)
    }
  }
  me.x=0;me.z=127;view.yaw=0;view.pitch=0;view.aim=false
  for(let i=0;i<90;i++)step()
  const rest=camera.position.clone(),v={...car(),z:124.7}
  state.vehicles.set(v.id,v)
  let was=false,swaps=0
  for(let i=0;i<180;i++){
    v.x=4*Math.cos(i*Math.PI/30)
    const blocked=step().foreground.has(v.id)
    swaps+=Number(was!==blocked)
    was=blocked
    close(rest.distanceTo(camera.position),0)
  }
  assert.equal(swaps,12)
})

test('driver and passenger can board, check behind from both views and exit through delayed snapshots',()=>{
  for(const seat of [0,1]){
    const camera=new PerspectiveCamera(60,16/9,.035,330),follow=followCamera(camera)
    const v={...car(),z:120,speed:5},cars=new Map([[v.id,v]]),track=poseTrack()
    const view={yaw:0,pitch:-.11,pos:{x:seat?2:-2,y:0,z:120},settings:{firstPerson:false}}
    const me={hp:100,weapon:2},axis=direction(view)
    let packet=0,prev,prevRear
    for(let i=0;i<240;i++){
      const t=i/60,arrival=packet/15+(packet%3===1?.023:0)
      if(t>=arrival){
        view.received=1000*arrival
        view.tick=2*packet
        v.z=120+packet*5/15
        packet++
      }
      const frame=track(cars,t,view)
      const seated=i>=18&&i<210
      Object.assign(me,{seat,vehicle:seated?v.id:null})
      view.settings.firstPerson=i>=97&&i<171
      view.rear=i>=56&&i<76||i>=138&&i<154
      if(i===210)view.pos.z=v.z
      const pos=cameraAnchor(frame,me,view)
      const rig=follow(pos,me,view,frame,1/60)
      const dir=camera.getWorldDirection(new Vector3())
      close(dir.z,view.rear?-axis.z:axis.z)
      close(dir.y,axis.y)
      if(i===125){
        assert.ok(rig.firstPerson&&rig.hideSelf)
        close(camera.position.x,pos.x)
        close(camera.position.y,pos.y+1.06)
      }
      if(view.rear)assert.ok(camera.position.z>pos.z+4&&!rig.firstPerson)
      if(prev&&prevRear===view.rear)assert.ok(camera.position.distanceTo(prev)<1.25)
      prev=camera.position.clone()
      prevRear=view.rear
    }
    assert.equal(view.rideYaw,undefined)
    assert.ok(Math.abs(camera.position.z-(view.pos.z-axis.z*3.92))<1e-6)
  }
})

test('Kraken clears the dock lintel in chase view and extends to sea without hiding its hull',()=>{
  const camera=new PerspectiveCamera(65,16/9,.035,330),follow=followCamera(camera),cars=new Map()
  const v={id:'cabyss',kind:'kraken',x:-1455,y:-43,z:125,hp:2400,yaw:0,bank:0,speed:0,seats:['p1',null]}
  const craft=new Map([[v.id,v]]),me={id:'p1',vehicle:v.id,kind:v.kind,hp:100,seat:0,weapon:0}
  const view={yaw:0,pitch:-.12}
  const step=()=>follow(cameraAnchor(cars,me,view,craft),me,view,cars,1/60,craft)
  for(let i=0;i<=220;i++){
    v.z=125+i/4
    const rig=step(),lens=camera.position
    if(v.z===125)assert.ok(rig.dockReveal>.9&&rig.foreground.has(v.id))
    if(v.z>=141)assert.ok(!rig.dockReveal)
    if(v.z<=160){
      assert.equal(rig.exterior,null)
      assert.ok(lens.z>115.25&&lens.z<v.z-8)
      assert.ok(lens.y>v.y+7.5&&lens.y< -34)
    }
    assert.ok(lens.distanceTo(rig.origin)<=cameraLimit(rig.origin,lens.clone().sub(rig.origin).normalize(),[],v)+.001)
  }
  assert.ok(camera.position.z<v.z-23&&camera.position.y> -34)
  v.z=125
  view.yaw=Math.PI/2
  for(let i=0;i<40;i++)step()
  assert.ok(camera.position.x> -1463.5)
  view.settings={firstPerson:true}
  assert.equal(step().firstPerson,true)
})

test('walking through both lab turns eases the camera before the corner',()=>{
  const cases=[[1582.54,-65,-1432.46,Math.PI/2],[1570.17,7,-1419.17,Math.PI],[-1457.68,-43,114.81,0]]
  for(const [x,y,z,yaw] of cases){
   const c=new PerspectiveCamera(60,16/9,.035,330),follow=followCamera(c),cars=new Map()
   const p={id:'walk',x,y,z,yaw,hp:100,weapon:0},view={yaw,pitch:-.09,shoulder:1,distance:1,fov:60}
   let peak=0,frame
   for(let i=-42;i<24;i++){
     const d=Math.max(-17,i)*.075
     p.x=x+d*Math.sin(yaw);p.z=z+d*Math.cos(yaw)
     const prev=c.position.clone(),rig=follow(p,p,view,cars,1/60)
     const move=prev.distanceTo(c.position)
     if(move>peak&&i>-17){peak=move;frame=[i,prev.toArray(),c.position.toArray(),rig.range]}
   }
   assert.ok(peak<.2,JSON.stringify(frame))
  }
})
