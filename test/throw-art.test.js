import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {person,objectModel} from '../public/people.js'
import {throwEffects,previewGuide} from '../public/throwables.js'
import {ordnanceCue,recoilMotion,shotCue} from '../public/feedback.js'
import {throwCount,throwPreview,weapons} from '../public/rules.js'
import {throwFrames} from '../tools/throw-film.js'

const dt=1/30
const point=(root,name)=>root.getObjectByName(name).getWorldPosition(new T.Vector3())
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-5)
const actor=k=>({id:'p1',x:0,y:0,z:0,hp:100,speed:0,yaw:0,pitch:.1,age:0,action:'idle',
  weapon:k,inventory:{[k]:{ammo:1,reserve:2}}})
const empty={vehicles:new Map(),craft:new Map(),players:new Map(),npcs:new Map()}

test('Both throwable pickups, held items and projectiles reuse their own single packed model',()=>{
  const meshes=[]
  for(const k of [7,8]){
    const item=objectModel(k),projectile=objectModel(k)
    assert.equal(item.children.length,1)
    const mesh=item.children[0],g=mesh.geometry
    assert.equal(g,projectile.children[0].geometry)
    for(const attribute of Object.values(g.attributes))assert.ok(attribute.array.every(Number.isFinite))
    const size=new T.Box3().setFromObject(item,true).getSize(new T.Vector3())
    assert.ok(size.x>.15&&size.x<.212&&size.y>.17&&size.y<.245)
    const thrown={kind:'throwable',weapon:k,fuse:weapons[k].fuse-.17}
    projectile.userData.update(thrown)
    assert.ok(!projectile.children[0].quaternion.equals(mesh.quaternion))
    thrown.rest=true
    projectile.userData.update(thrown)
    const rest=projectile.children[0].quaternion.clone()
    projectile.userData.update({...thrown,fuse:.03})
    assert.ok(projectile.children[0].quaternion.equals(rest))
    meshes.push(g)
  }
  assert.notEqual(...meshes)
})

test('Throwing arm winds up, cancels without release, casts and waits to show the next unit',()=>{
  for(const k of [7,8]){
    const p=actor(k),model=person(p)
    function pose(action,age,primed=false){
      model.userData.update({...p,action,age,primed,charge:primed?1:0,aim:primed},age,dt)
      model.updateMatrixWorld(true)
      const held=model.getObjectByName('held'),fist=point(model,'leftFist')
      assert.ok(fist.distanceTo(point(model,'held'))<.092)
      assert.equal(held.children[0].geometry,objectModel(k).children[0].geometry)
      return {fist,visible:held.visible}
    }
    const ready=pose('idle',0),wound=pose('prime',.8,true)
    assert.ok(wound.visible&&wound.fist.y>ready.fist.y+.39)
    assert.ok(pose('cancel',.12).visible)
    near(pose('cancel',.28).fist,ready.fist)
    const release=pose('throw',0),swing=pose('throw',.129)
    assert.ok(!release.visible&&!swing.visible)
    assert.ok(swing.fist.z>release.fist.z+.6)
    assert.ok(pose('throw',.44).visible)
    p.inventory[k]={ammo:0,reserve:0}
    assert.equal(pose('idle',.7).visible,false)
    assert.equal(model.userData.barrel,null)
    model.userData.dispose?.()
  }
})

test('Predicted launch, bounces, resting point, cancellation and reload match both 30 Hz film takes',()=>{
  const guide=previewGuide(),frames=[],hits=[]
  for(const f of throwFrames()){
    const {i,k,p,q,state,input,t,frame,g,events,maxError}=f
    const path=guide.update(p,state,input,p,t)
    if(i===36){
      assert.ok(!path&&!guide.group.visible)
      assert.equal(p.action,'cancel')
      assert.equal(throwCount(p),30)
    }
    if(i===88){
      assert.equal(p.primed,true)
      assert.ok(guide.group.visible&&path.bounces.length>=1)
      assert.deepEqual(path,f.prediction)
      const mesh=guide.group.getObjectByName('throwMarks')
      const mat=new T.Matrix4()
      mesh.getMatrixAt(path.bounces.length,mat)
      const pos=new T.Vector3().setFromMatrixPosition(mat)
      pos.y-=.022
      near(pos,path.end)
      assert.equal(path.weapon,k)
    }
    if(g)assert.ok(!guide.group.visible)
    if(events.some(e=>e.type==='boom')){
      assert.equal(q.hp,0)
      assert.equal(throwCount(p),29)
      assert.deepEqual(p.inventory[k],{ammo:1,reserve:28})
      assert.equal(maxError,0)
      hits.push(k)
    }
    frames.push(frame)
  }
  assert.deepEqual(hits,[7,8])
  assert.equal(frames.length,360)
})

test('Aim changes refresh the guide, suppression hides it and empty hands cannot preview',()=>{
  const guide=previewGuide(),p={...actor(8),primed:true,charge:.61,action:'prime'}
  const view={yaw:.6,pitch:.23,aim:true}
  const uncharged=guide.update({...p,charge:0},empty,view,p,1)
  const charged=guide.update(p,empty,view,p,1)
  assert.notDeepEqual(uncharged.end,charged.end)
  view.yaw=.7
  assert.deepEqual(guide.update(p,empty,view,p,1),throwPreview(p,empty,view))
  for(const change of [{primed:false},{vehicle:'v1'},{weapon:6},{hp:0},{inventory:{}}]){
    assert.equal(guide.update({...p,...change},empty,view,p,1),undefined)
    assert.equal(guide.group.visible,false)
  }
  assert.equal(guide.update(p,empty,{...view,swing:{weapon:8}},p,1),undefined)
  assert.equal(guide.update(p,empty,{...view,aim:false},p,1),undefined)
})

test('Pulse and fragmentation effects have distinct audio, colour, smoke, reduced intensity and bounded lifetime',()=>{
  const cues=new Set(),colors=[]
  for(const weapon of [7,8]){
    const fx=throwEffects()
    const mesh=name=>fx.group.getObjectByName(name)
    const event={weapon,x:0,y:1,z:3}
    const live=new Map([['g',{...event,kind:'throwable',vx:0,vy:1,vz:16,fuse:1.2}]])
    fx.update(dt,live,false)
    assert.equal(mesh('liveThrow').count,2)
    cues.add(shotCue(event).sound)
    assert.equal(shotCue(event).kick,0)
    assert.equal(recoilMotion(weapon,.01,true),0)
    for(const type of ['bounce','boom']){
      const e={...event,type}
      cues.add(ordnanceCue(e))
      fx.emit(e)
    }
    fx.update(dt,new Map(),false)
    assert.equal(mesh('liveThrow').visible,false)
    assert.equal(mesh('smoke').visible,weapon===8)
    assert.ok(mesh('pressure').visible&&mesh('throwFlash').visible)
    const color=new T.Color()
    mesh('throwFlash').getColorAt(0,color)
    colors.push(color.getHex())
    const reduced=throwEffects()
    reduced.emit({...event,type:'boom'})
    reduced.update(dt,new Map(),true)
    const quiet=new T.Color()
    reduced.group.getObjectByName('throwFlash').getColorAt(0,quiet)
    assert.ok(quiet.g<color.g)
    for(let i=0;i<32;i++)fx.update(dt,new Map(),false)
    assert.ok(fx.group.children.every(m=>!m.visible))
    for(let i=0;i<100;i++)fx.emit({...event,type:'boom'})
    fx.update(dt,new Map(),false)
    assert.ok(fx.group.children.every(m=>m.count<=m.instanceMatrix.count))
    fx.update(dt,null,false)
    assert.ok(fx.group.children.every(m=>!m.visible))
  }
  assert.notEqual(...colors)
  assert.equal(cues.size,6)
  assert.equal(ordnanceCue({type:'boom'}),'boom')
})
