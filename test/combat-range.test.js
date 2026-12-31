import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Matrix4,Frustum,Sphere,Raycaster} from 'three'
import {World} from '../sim.js'
import {makeFrog} from '../public/frog.js'
import {person} from '../public/people.js'
import {combatDistance,eyeHeight,weapons} from '../public/rules.js'
import {followCamera,sight} from '../public/camera.js'
import {unpack,stepSeconds as dt} from '../public/sync.js'

function runway(weapon,range,role,cover=false){
  const w=new World(),p=w.add('p1','甲')
  const target=role?w.npcs.find(n=>n.role==='ped'):w.add('p2','乙')
  if(role)Object.assign(target,{variant:0,form:'frog'})
  w.npcs=role?[target]:[]
  w.shops=[]
  w.craft=[]
  const v=w.vehicles.find(v=>v.kind==='suv')
  w.vehicles=cover?[v]:[]
  Object.assign(v,{x:-74+range-2.8,z:139,yaw:0})
  Object.assign(target,{x:-74+range,y:0,z:139,protect:0,yaw:-Math.PI/2,action:'idle'})
  target._.wait=5
  Object.assign(p,{x:-74,y:0,z:139,yaw:Math.PI/2})
  w.give(p,weapon)
  p.pitch=Math.atan2(.93-eyeHeight(p),range)
  const state=unpack({...structuredClone(w.snapshot()),full:true},{})
  const me=state.players.get(p.id)
  const view={yaw:p.yaw,pitch:p.pitch,aim:true}
  const camera=new PerspectiveCamera(65,16/9,.035,330)
  const rig=followCamera(camera)(me,me,view,state.vehicles,dt,state.craft)
  camera.fov=rig.fov
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return {w,p,target,v,camera,rig,view,me,...{reticle:sight(camera,rig,me,state)}}
}

for(const [weapon,range] of [[2,58],[3,53],[4,29],[5,87],[6,169]])
  for(const role of [false,true])test(weapons[weapon].name+' at '+range+'m sees, intersects and damages '+(role?'frog':'player'),()=>{
    const {w,p,me,target,camera,rig,view,reticle}=runway(weapon,range,role)
    assert.equal(reticle.target?.id,target.id)
    const dist=Math.hypot(camera.position.x-target.x,camera.position.z-target.z)
    if(weapon===2)assert.ok(dist>45)
    if(weapon===5)assert.ok(dist>84)
    const model=role?makeFrog(target.role,target.variant):person(target)
    model.position.copy(target)
    model.rotation.y=target.yaw
    model.userData.update(target,.1,dt,dist)
    model.updateMatrixWorld()
    const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const box=new Sphere(new Vector3(target.x,1,target.z),2.5)
    for (const quality of ['ultraLow','low','mid','high']) {
      assert.ok(dist<combatDistance(me,me,camera.position,quality,true))
      assert.ok(frustum.intersectsSphere(box))
    }
    // Intersect the actual skinned frog or articulated person from the
    // projected reticle. A matching label by itself would not pass.
    const ray=new Raycaster()
    ray.setFromCamera(reticle.point,camera)
    assert.ok(ray.intersectObject(model,true).length)
    w.input(p.id,{...view,fire:true})
    w.step(dt)
    const shot=w.events.find(e=>e.type==='shot')
    assert.equal(shot.targetId,target.id)
    assert.ok(target.hp<100)
    if(weapon===2){
      assert.equal(shot.part,role?'body':'belly')
      assert.equal(target.hp,role?65:76)
      if(!role)assert.equal(target.armor,93)
    }
    const end=new Vector3(shot.tx,shot.ty,shot.tz).project(camera)
    assert.ok(end.distanceTo(reticle.point)<1e-6)
    assert.ok(rig.range>=0)
    model.userData.dispose?.()
  })

test('an intervening hull at range also stays visible and blocks the reticle and server ray',()=>{
  const {w,p,me,target,v,camera,view,reticle}=runway(5,87,true,true)
  const hp=v.hp
  assert.ok(Math.hypot(v.x-camera.position.x,v.z-camera.position.z)<combatDistance(me,me,camera.position,'low',true))
  assert.equal(reticle.target,undefined)
  w.input(p.id,{...view,fire:true})
  w.step(dt)
  assert.ok(v.hp<hp)
  assert.equal(target.hp,100)
  assert.equal(w.events.find(e=>e.type==='shot').targetId,v.id)
})
