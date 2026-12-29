import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {navigate} from '../public/navigation.js'
import {visibility} from '../public/weather.js'
import {uploadInstances,freezeTransform} from '../public/render-buffers.js'
import {createSectors} from '../public/world-sectors.js'

test('front uploads replace stale ranges, including colors, without touching idle buffers',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),100)
  mesh.setColorAt(0,new T.Color())
  mesh.position.set(3,4,5)
  freezeTransform(mesh)
  assert.equal(mesh.matrixAutoUpdate,false)
  assert.deepEqual(mesh.matrix.elements.slice(12,15),[3,4,5])
  for(const n of [61,3]){
    mesh.count=n
    uploadInstances(mesh)
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor])
      assert.deepEqual(attr.updateRanges,[{start:0,count:n*attr.itemSize}])
  }
  mesh.count=0
  uploadInstances(mesh)
  assert.equal(mesh.instanceMatrix.version,2)
})

test('a stationary camera still uploads a falling light and follows a mutable rear frustum',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2)
  for(let i=0;i<2;i++){
    mesh.setColorAt(i,new T.Color())
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,i?80:-80))
  }
  const slot={},cull=visibility(mesh,new Map([[0,slot]]))
  const eye=new T.Vector3(),camera=new T.PerspectiveCamera(70,1,.1,180)
  const main=new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix),rear=main.clone()
  cull(main,eye)
  assert.equal(mesh.count,1)
  const version=mesh.instanceMatrix.version
  cull(main,eye)
  assert.equal(mesh.instanceMatrix.version,version)
  slot.cell.matrices[13]=4
  slot.cell.changed=true
  cull(main,eye)
  assert.equal(mesh.instanceMatrix.array[13],4)
  cull(main,eye,rear)
  rear.setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(new T.Matrix4().makeRotationY(Math.PI)))
  cull(main,eye,rear)
  assert.equal(mesh.count,2)
  cull(main,eye)
  assert.equal(mesh.count,1)
})

test('following multiple legs retains the route, deviations and level changes replan after cooldown',()=>{
  const state={craft:new Map()},pin={x:0,y:0,z:80}
  for(const [x,y] of [[12,0],[0,2.5]]){
    const path=[0,20,40,60].map(z=>({x:0,y:0,z})).concat(pin)
    const nav={path,pin,mode:'land',tick:0},room={nav,pin,tick:60}
    navigate(room,{x:0,y:0,z:47},state)
    assert.equal(room.nav,nav)
    assert.equal(nav.next.z,60)
    assert.equal(nav.distance,33)
    navigate(room,{x,y,z:47},state)
    assert.notEqual(room.nav,nav)
    assert.equal(room.nav.tick,60)
    const rerouted=room.nav
    room.tick++
    navigate(room,{x:80,y:0,z:56},state)
    assert.equal(room.nav,rerouted)
  }
})

test('no partial district is mounted when the route changes mid-build',t=>{
  const doc=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  const root=new T.Group(),camera=new T.PerspectiveCamera(60,1,.1,330),cache=createSectors(root)
  let now=0
  t.mock.method(performance,'now',()=>now+=2)
  const initial=root.children.length
  camera.position.set(-760,2,-760)
  cache.update(camera)
  assert.ok(cache.pending>0)
  assert.equal(root.children.length,initial)
  camera.position.set(740,2,740)
  // With a 2ms step every individual facade can use an entire tick.
  for(let i=0;i<360&&root.children.length===initial;i++)cache.update(camera)
  assert.equal(root.children.length,initial+1)
  assert.ok(root.children.at(-1).children.length)
})

test('rotating or panning inside the radar cache repaints markers only, and a teleport rebases it',async t=>{
  const doc=globalThis.document,path=globalThis.Path2D
  t.after(()=>{
    if(doc)globalThis.document=doc;else delete globalThis.document
    if(path)globalThis.Path2D=path;else delete globalThis.Path2D
  })
  let fills=0,images=0,dots=0
  const ctx=methods=>new Proxy(methods,{get:(o,k)=>o[k]??(()=>{})})
  const background=ctx({fillRect(){fills++}})
  globalThis.document={getElementById(){},createElement:()=>({getContext:()=>background})}
  globalThis.Path2D=class {rect(){}}
  const {drawMap}=await import('../public/atlas.js')
  const c=ctx({drawImage(image,x,y,w,h){
    assert.ok(x>=0&&y>=0&&x+w<=image.width&&y+h<=image.height)
    images++
  },arc(){dots++}})
  const canvas={width:320,height:222,getContext:()=>c},empty=new Map()
  const state={vehicles:empty,craft:empty,items:empty,shops:empty,players:empty}
  const me={id:'p',x:0,z:0,yaw:0}
  const draw=()=>drawMap(canvas,state,me,false,{tick:1},{pos:me,yaw:me.yaw})
  draw()
  const first=fills,markers=dots
  me.x=4;me.yaw=Math.PI/2
  draw()
  assert.ok(first>0&&dots>markers)
  assert.equal(fills,first)
  me.x=800
  draw()
  assert.ok(fills>first)
  assert.equal(images,3)
})
