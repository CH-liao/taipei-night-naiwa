import test from 'node:test'
import assert from 'node:assert/strict'
import {traceDeck} from '../public/rules.js'
import {poseTrack} from '../public/camera.js'
import {objectModel,person} from '../public/people.js'
import {warmFrogs,makeFrog} from '../public/frog.js'
import {nearestCar,rayBox,traceWall,vehicleStats} from '../public/rules.js'
import {walls} from '../public/map.js'

test('early wall rejection exactly matches the full ray test for weapon, camera and interaction rays',()=>{
  for(let i=0;i<2500;i++){
    const o={x:103*Math.cos(i*.32),z:105*Math.sin(i*.53),y:(i%17)*.4}
    const d={x:i%7?Math.sin(i*.2):0,z:i%13?Math.cos(i*.2):0,y:(i%8-4)*.1}
    const pad=i%2?.07:0
    const brute=walls.reduce((m,w)=>Math.min(m,rayBox(o,d,w,pad)),traceDeck(o,d,pad))
    assert.equal(traceWall(o,d,pad),brute)
  }
})

test('car prompt and server skip an unreachable, rolling, destroyed or fast car',()=>{
  const p={x:0,y:0,z:0},v={x:2,y:0,z:0,hp:50,roll:0,speed:0}
  for(const bad of [{roll:1},{hp:0},{speed:-20},{y:1.5}]){
    const first={...v,x:1,...bad}
    assert.equal(nearestCar(p,[first,v]),v)
    assert.equal(nearestCar(p,new Map([['a',first],['b',v]])),v)
  }
  assert.equal(nearestCar({x:19.9,y:0,z:-15},[{...v,x:22,z:-15}]),undefined)
})

test('one shared coloured buffer per rigid joint or pickup, independent movable fists',()=>{
  const a=person({id:'p1'}),b=person({id:'p5'}),c=person({id:'p2'})
  const mesh=p=>p.getObjectByName('head').children[0]
  assert.equal(mesh(a).geometry,mesh(b).geometry)
  assert.equal(mesh(a).geometry,mesh(c).geometry)
  const parts=[]
  a.traverse(m=>{if(m.isMesh)parts.push(m)})
  assert.ok(parts.length<=18)
  for(const m of parts)if(m.material.vertexColors){
    const {normal,position,color}=m.geometry.attributes
    assert.equal(normal.count,position.count)
    assert.equal(color.count,position.count)
  }
  for(const side of ['left','right']){
    const name=side+'Fist'
    assert.notEqual(a.getObjectByName(name),b.getObjectByName(name))
  }
  for(const w of [1,2,3,4,5,6,7,'armor','helmet','ammo','med']){
    const g=objectModel(w)
    assert.equal(g.children.length,1)
    assert.equal(g.children[0].geometry,objectModel(w).children[0].geometry)
  }
})

test('warmup shares both rigs with gameplay across jobs and keeps bones separate',()=>{
  const buffers=new Set(warmFrogs())
  for(const role of ['ped','dealer','clerk','rider','swat','cop','driver','passenger']){
    const a=makeFrog(role,12),mesh=a.children[0]
    assert.ok(buffers.has(mesh.geometry))
    a.userData.update({action:'idle',age:0},1,1/60,2)
    assert.ok(buffers.has(mesh.geometry))
    assert.notEqual(mesh.skeleton,makeFrog(role).children[0].skeleton)
    a.userData.dispose()
  }
})

test('fast cars interpolate across a lost snapshot without retaining old passengers or despawned cars',()=>{
  const display=poseTrack()
  const v={id:'v1',kind:'apex',x:0,y:0,z:0,yaw:0,hp:200,speed:vehicleStats.apex.speed,seats:[null,null]}
  const objects=new Map([[v.id,v]])
  display(objects,0,{tick:0,received:0})
  v.z=v.speed*4/30;v.seats=['p2',null]
  const view={tick:4,received:4000/30}
  const mid=display(objects,4/30,view).get(v.id)
  assert.ok(Math.abs(mid.z-v.z/2)<1e-6)
  assert.equal(mid.seats[0],'p2')
  assert.equal(mid,display(objects,.15,view).get(v.id))
  assert.equal(v.z,v.speed*4/30)
  objects.clear()
  assert.equal(display(objects,.2,{tick:6,received:200}).size,0)
})
