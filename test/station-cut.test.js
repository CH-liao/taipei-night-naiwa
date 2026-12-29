import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Raycaster,Vector3,Box3} from 'three'
import {createSectors} from '../public/world-sectors.js'
import {movePlayer} from '../public/locomotion.js'
import {person} from '../public/people.js'
import {roadSweep,roadSample} from '../public/road-step.js'
import {roadSpecs} from '../public/rules.js'
import {blockedByWall} from '../public/driving.js'
import {stationWalks} from '../tools/scene-routes.js'

// Use the real road and terrain triangles emitted by the sector builder.
// Canvas drawing is irrelevant to their height. Keep this test offline.
function stationSurfaces(t){
  const old=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const root=new Group(),camera=new PerspectiveCamera(64,16/9,.035,330)
  camera.position.set(96,2,-480)
  const sectors=createSectors(root)
  let n=0
  do{
    sectors.update(camera,null,600)
    assert.ok(++n<500,'station sectors loaded')
  }while(sectors.pending)
  root.updateMatrixWorld(true)
  const surfaces=[]
  for(const group of root.children){
    const p=group.userData.sector
    if(!p||Math.abs(p.x-96)>105||Math.abs(p.z+480)>170)continue
    for(const mesh of group.children){
      if(!mesh.isInstancedMesh&&mesh.material?.isMeshPhongMaterial&&mesh.material.vertexColors)surfaces.push(mesh)
    }
  }
  assert.ok(surfaces.length)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,10)
  return (x,z,top=1.5)=>{
    ray.ray.origin.set(x,top,z)
    const hit=ray.intersectObjects(surfaces,false)[0]
    assert.ok(hit,'missing surface at '+[x,z])
    return hit.point.y
  }
}
const player=(x,z)=>({id:'p1',x,y:0,z,hp:100,stamina:100,vy:0,weapon:0})
const walk=(a,input,jump=false)=>movePlayer(a,input,1/30,[],[],{jump})

test('station shoulders follow rendered paving on both approaches and both sides',t=>{
  const floor=stationSurfaces(t)
  const model=person(player(0,0))
  for(const {name,x,z,dx,steps,rest} of stationWalks){
    const a=player(x,z)
    for(let frame=0;frame<steps+rest;frame++){
      walk(a,frame<steps?{x:dx}:{})
      if(frame%10===0)assert.ok(Math.abs(a.y-floor(a.x,a.z))<.061,name+' tick '+frame)
    }
    assert.ok(Math.abs(a.x-(96-dx*8.74))<.002,name)
    assert.equal(a.y,0)
    model.position.copy(a)
    model.rotation.y=dx*Math.PI/2
    model.userData.update({...a,yaw:model.rotation.y,action:'idle',age:1},1,1/30)
    model.updateMatrixWorld(true)
    const body=new Box3().setFromObject(model,true)
    const h=floor(a.x,a.z)
    assert.ok(Math.abs(h-a.y)<.061&&body.max.y-h>1.65,name+' head above paving')
    for(let i=0;i<26;i++)walk(a,{x:-dx})
    assert.ok((96-a.x)*dx>12,name+' can back away')
  }
  // Check the outside of the complete cut, including the two ramp breakpoints.
  for(const side of [-1,1])for(const dir of [-1,1]){
    const a=player(96+side*8.8,-480-dir*88)
    for(let i=0;i<1180;i++){
      walk(a,{z:dir})
      assert.equal(a.y,0)
      if(i%35===0)assert.ok(Math.abs(floor(a.x,a.z)-a.y)<.061)
    }
    assert.ok((a.z+480)*dir>87)
  }
  for(const dir of [-1,1]){
    for(const x of [88.5,96,103.5]){
      const a=player(x,-480-dir*90)
      for(let i=0;i<1210;i++){
        walk(a,{z:dir})
        // Stay below the cross street when looking for the carriageway.
        if(i%30===0)assert.ok(Math.abs(floor(a.x,a.z,a.y+1.5)-a.y)<.061,JSON.stringify(a))
        if(Math.abs(a.z+480)<10)assert.equal(a.y,-6)
      }
      assert.ok((a.z+480)*dir>90&&a.y===0)
    }
    const b=player(96-dir*16,-480)
    for(let i=0;i<220;i++){
      walk(b,{x:dir})
      assert.ok(b.y===0)
      if(i%12===0)assert.ok(Math.abs(floor(b.x,b.z))<.061)
    }
    assert.ok((b.x-96)*dir>16)
  }
})

test('station rails stop running jumps and swept cars without closing either level',()=>{
  function drive(x,z,dx,dz,frames){
    const v={kind:'sport',x,y:0,z,yaw:Math.atan2(dx,dz),speed:30,lateral:0}
    for(let i=0;i<frames;i++){
      const old={...v},sweep=roadSweep(v,old,1/30)
      for(let j=0;j<sweep.steps;j++){
        const safe=roadSample(v,old,sweep,j,1/30,{x:dx*30,z:dz*30})
        if(blockedByWall(v,roadSpecs.sport,safe))return {...safe,blocked:true}
      }
    }
    return v
  }
  for(const {x,z,dx} of stationWalks){
    const a=player(x,z)
    for(let i=0;i<75;i++)walk(a,{x:dx,sprint:true,jump:true},i===9)
    assert.ok((96-a.x)*dx>8.73&&a.y===0)
    const v=drive(x,z,dx,0,12)
    assert.ok(v.blocked&&v.y===0&&(96-v.x)*dx>=8.4+roadSpecs.sport.d/2-.01,JSON.stringify(v))
  }
  for(const dir of [-1,1]){
    const below=drive(96,-480-dir*90,0,dir,180)
    const above=drive(96-dir*16,-480,dir,0,32)
    assert.ok(!below.blocked&&below.y===0&&(below.z+480)*dir>89)
    assert.ok(!above.blocked&&above.y===0&&(above.x-96)*dir>15)
  }
})
