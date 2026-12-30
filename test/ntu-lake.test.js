import test from 'node:test'
import assert from 'node:assert/strict'
import {decor} from '../public/world-regions.js'
import {ground,nearbyWalls} from '../public/map.js'
import {movePlayer} from '../public/locomotion.js'
import {drawLake,lake,lakeSurface,lakeMap,moonHeight} from '../public/ntu-lake.js'
import {campusPOIs,campusWalks} from '../public/campus.js'
import {createSectors} from '../public/world-sectors.js'
import * as T from 'three'

const sites=decor.filter(a=>a.kind==='campus'&&a.part.startsWith('lake'))
function walk(x,z,dx,dz,distance){
  const p={x,z,y:ground(x,z),weapon:0}
  let low=p.y,high=p.y
  for(let i=0;i<Math.ceil(distance/.15)+1;i++){
    movePlayer(p,{x:dx,z:dz},1/30,[],[])
    low=Math.min(low,p.y);high=Math.max(high,p.y)
  }
  assert.ok(Math.abs(Math.hypot(p.x-x,p.z-z)-distance)<.16,'blocked near '+[p.x,p.z])
  return {low,high,p}
}
test('the lake destination, timber bridge and island can be reached on foot in either direction',()=>{
  const poi=campusPOIs.find(p=>p.name==='醉月湖')
  assert.equal(poi.x,50)
  assert.ok(poi.z>=lake.bridgeEnd&&poi.z<=lake.z1)
  assert.ok(campusWalks.some(p=>p.walk.some(a=>a.x===50&&a.z===399)))
  for(const [z,dir] of [[421,-1],[399,1]]){
    const {low,high,p}=walk(50,z,0,dir,22)
    assert.ok(high>.89&&low>=0)
    assert.equal(p.y,dir<0?.18:0)
  }
  for(const a of sites){
    for(const b of [a.b,...a.posts??[],...a.crown??[]].filter(Boolean)){
      assert.ok(nearbyWalls(b.x,b.z).includes(b))
    }
  }
  assert.equal(walk(28,419,1,0,44).low,0)
  assert.equal(lakeSurface(50,432),undefined)
  assert.equal(lakeSurface(50,466),undefined)
})

test('three ponds and the southern canal have submerged, walkable beds and continuous exits',()=>{
  for(const [x,z,dx,dz,d] of [[18,367,1,0,28],[46,367,1,0,35],[20,399,1,0,25],
    [78,399,-1,0,23],[40,418,0,-1,7]]){
    for(const dir of [1,-1]){
      const from=dir<0?d:0
      const {p,low}=walk(x+dx*from,z+dz*from,dx*dir,dz*dir,d)
      assert.ok(low<lake.water-.15&&low>-.86)
      assert.equal(p.y,0)
    }
  }
})

test('upward shoreline triangles tile the sector cut and the atlas follows the same waterline',()=>{
  let area=0
  const tri=(a,b,c)=>{
    const twice=(b[2]-a[2])*(c[0]-a[0])-(c[2]-a[2])*(b[0]-a[0])
    assert.ok(twice>0)
    area+=twice/2
  }
  const noop=()=>{}
  for(const o of sites.filter(a=>a.part==='lakeBank'))drawLake(o,{tri,detail:noop,arc:noop,round:noop,quad:noop})
  assert.ok(Math.abs(area-(lake.x1-lake.x0)*(lake.z1-lake.z0))<1e-5)
  const paths=[],boxes=[]
  const ctx={beginPath(){paths.push([])},moveTo(x,z){paths.at(-1).push([x,z])},
    lineTo(x,z){this.moveTo(x,z)},fill:noop,fillRect(...args){boxes.push(args)}}
  lakeMap(ctx)
  assert.equal(paths.length,6)
  for(const path of paths.slice(0,5))for(const [x,z] of path){
    if(Math.abs(x-50)<=2.4&&z>=403&&z<=418)continue
    assert.ok(Math.abs(ground(x,z)-lake.water)<.00001)
  }
  assert.deepEqual(boxes,[[47.6,403,4.8,15]])
})

test('the loaded district has exposed water, a solid pavilion and matching bridge heights',t=>{
  const doc=globalThis.document
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  const root=new T.Group(),camera=new T.PerspectiveCamera(60,16/9,.1,330),cache=createSectors(root)
  camera.position.set(50,6,424)
  camera.lookAt(50,1,377)
  let n=0
  // Test final geometry independently of CPU contention during frame slicing.
  let clock=0
  const timer=t.mock.method(performance,'now',()=>clock+=.004)
  do{
    cache.update(camera,null,600)
    assert.ok(++n<300)
  }while(cache.pending)
  timer.mock.restore()
  root.updateMatrixWorld()
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,2.5)
  function top(x,z,y,epsilon=.0001){
    ray.ray.origin.set(x,1.1,z)
    const hit=ray.intersectObject(root,true)[0]
    assert.ok(hit&&Math.abs(hit.point.y-y)<epsilon,'surface '+[x,z,hit?.point.y])
  }
  for(const [x,z] of [[30,367],[63,367],[38,398],[61,400],[27,414.6]])top(x,z,lake.water)
  top(50,399,.18)
  for(let z=403.25;z<418;z+=.75)top(50,z,moonHeight(z),.011)
})
