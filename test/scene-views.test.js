import test from 'node:test'
import assert from 'node:assert/strict'
import {districts} from '../tools/scene-routes.js'
import {movePlayer} from '../public/locomotion.js'
import {craftBlocked} from '../public/flight.js'
import {roadSpecs,traceWall,eyeHeight} from '../public/rules.js'
import {blockedByWall} from '../public/driving.js'
import {roadSweep,roadSample} from '../public/road-step.js'
import {PerspectiveCamera,Vector3} from 'three'
import {person} from '../public/people.js'
import {followCamera} from '../public/camera.js'
import {decor} from '../public/world-regions.js'

function driveAt(kind,x,z,yaw,speed,distance){
  const v={kind,x,z,yaw,y:0,speed,lateral:0}
  const vel={x:speed*Math.sin(yaw),z:speed*Math.cos(yaw)}
  const dt=1/30
  for(let frame=0;frame<Math.ceil(distance/speed/dt);frame++){
    const old={...v},sweep=roadSweep(v,old,dt)
    for(let i=0;i<sweep.steps;i++){
      const safe=roadSample(v,old,sweep,i,dt,vel)
      const hit=blockedByWall(v,roadSpecs[kind],safe)
      if(hit)return {...safe,hit}
    }
  }
  return v
}

test('seven districts have traversable pedestrian, car and helicopter camera runs',()=>{
  for(const [name,[x,z,yaw],d,[u,y,v,h]] of districts){
    const a={x,z,y:0,hp:100,vy:0,stamina:100}
    for(let i=0;i<35;i++)movePlayer(a,{x:Math.sin(yaw),z:Math.cos(yaw)},1/30,[],[])
    assert.ok(Math.hypot(x-a.x,z-a.z)>4.65&&a.y===0,name)
    const b=driveAt('sport',...d,32,32)
    assert.ok(!b.hit&&Math.hypot(d[0]-b.x,d[1]-b.z)>31.9,name)
    for(let i=0;i<=80;i++){
      const heli={kind:'heli',x:u+i*Math.sin(h),y,z:v+i*Math.cos(h),yaw:h,speed:16,pitch:0,bank:0,deploy:0}
      assert.ok(!craftBlocked(heli,[]),name)
    }
  }
})

test('swept car and mech stop in front of new facades and the moving attraction',()=>{
  for(const kind of ['sport','mech']){
    const speed=kind==='sport'?58:21
    for(const [x,z,limit] of [[178,726,734],[83,-866,-853-7.85]]){
      const v=driveAt(kind,x,z,0,speed,15)
      assert.ok(v.hit&&v.hit.nz<-.9&&v.z>z&&v.z+roadSpecs[kind].d/2<=limit+.01)
    }
    assert.ok(!driveAt(kind,2,840,-Math.PI/2,speed,342).hit)
  }
  assert.ok(!driveAt('sport',-38,822,0,58,37).hit)
  for(const kind of ['mech','bus'])assert.ok(driveAt(kind,-38,822,0,21,36).hit)
  const low=driveAt('sport',-38,840,Math.PI/2,58,30)
  assert.ok(low.hit&&low.hit.nx<-.9&&low.x< -26&&low.x> -28)
  const heli={kind:'heli',yaw:0,speed:22,gear:0,pitch:0,bank:0,deploy:0,x:-52,z:652}
  assert.ok(craftBlocked({...heli,y:42},[]))
  assert.ok(!craftBlocked({...heli,y:60},[]))
})

function inspectApproach(weapon,body,side,model,crouch=false){
  const edge=body.z+side*body.b.d/2,yaw=side===1?Math.PI:0
  const y=['ib','ad'].includes(body.id)?.64:0
  const s={weapon,id:'p1',x:body.x,y,z:edge+side*.3401,yaw,pitch:0,hp:100,speed:0,action:'idle',age:1,loaded:true,aim:true,crouch}
  const view=new PerspectiveCamera(65,16/9,.035,330),follow=followCamera(view)
  const eye=new Vector3(s.x,s.y+eyeHeight(s),s.z),bore=new Vector3(0,0,-side)
  s.muzzleGap=traceWall(eye,bore,.045)
  model.position.copy(s);model.rotation.y=yaw
  let lens=Infinity
  const cars=new Map()
  for(let i=0;i<=36;i++){
    model.userData.update({...s},i/60,1/60)
    const rig=follow(s,s,{yaw:yaw+i*Math.PI/18,pitch:-.12,aim:false},cars,1/60)
    if(i===0)assert.ok(rig.range>1.75,'clear chase arm at '+s.x+','+s.z)
    lens=Math.min(lens,(view.position.z-edge)*side)
  }
  model.updateMatrixWorld(true)
  let clearance=Infinity,part
  const point=new Vector3()
  model.traverseVisible(child=>{
    if(!child.isMesh||child.isInstancedMesh)return
    const pos=child.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      point.fromBufferAttribute(pos,i).applyMatrix4(child.matrixWorld)
      const gap=(point.z-edge)*side
      if(gap<clearance){clearance=gap;part=child.name||child.parent.name||child.parent.parent?.name}
    }
  })
  return {lens,clearance,part,tip:(model.userData.barrel(point).z-edge)*side}
}

test('standing and crouching rigs, muzzle tips and third-person orbit stay outside campus door and shop planes',t=>{
  const halls=decor.filter(o=>o.part==='techHall'&&!['au','third'].includes(o.id))
  const stalls=[['s',154.5],['s',178],['tr',246.15],['third',-52],['d3',71.8],['d3',52.2]].map(([id,x])=>({...decor.find(o=>o.part==='techHall'&&o.id===id),x}))
  for(const side of [-1,1])stalls.push({...decor.find(o=>o.part==='kiosk'),side})
  let n=0,minGap=Infinity,minLens=Infinity
  for(const weapon of [2,6,19]){
    const m=person({weapon,id:'p1',x:0,y:0,z:0,hp:100})
    for(const b of [...halls,...stalls])for(const crouch of [false,true]){
      const r=inspectApproach(weapon,b,b.side,m,crouch)
      assert.ok(Math.min(r.clearance,r.lens,r.tip)>=0,JSON.stringify({weapon,x:b.x,crouch,...r}))
      minGap=Math.min(minGap,r.clearance);minLens=Math.min(minLens,r.lens)
      n++
    }
  }
  assert.equal(n,174)
  t.diagnostic(JSON.stringify({n,minGap,minLens}))
})

test('walking up to the carousel rail keeps the player in view and a clear chase arm extended',()=>{
  const a={id:'p1',x:83,z:-866,y:0,hp:100,yaw:0,vy:0,weapon:0,stamina:100}
  const camera=new PerspectiveCamera(60,1,.035,330),follow=followCamera(camera),cars=new Map()
  for(let i=0;i<75;i++){
    movePlayer(a,{z:1},1/30,[],[])
    const rig=follow(a,a,{yaw:0,pitch:-.09},cars,1/30)
    assert.ok(!rig.hideSelf&&rig.range>3.8&&camera.position.z<a.z-3.6)
  }
  assert.ok(Math.abs(a.z+861.28)<.001)
})
