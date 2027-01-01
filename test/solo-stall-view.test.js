import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Raycaster,Vector3,Box3,Matrix4,Mesh} from 'three'
import {createSectors} from '../public/world-sectors.js'
import {solids} from '../public/world-regions.js'
import {stallPlan} from '../public/market.js'
import {moveBody,traceWall} from '../public/rules.js'
import {World} from '../sim.js'
import {behindCounter} from '../street-life.js'

const stalls=solids.filter(b=>b.style==='stall').map(b=>stallPlan(b.x,b.z))

// Static sector geometry only. Keep both the near detail batch and the
// normal street batch, including the sign atlas. No browser or network.
function marketGeometry(t){
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},
    fillRect(){},fillText(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const root=new Group(),camera=new PerspectiveCamera(60,16/9,.1,330),cache=createSectors(root)
  camera.position.set(-640,2,-432)
  let runs=0
  // Test final geometry independently of CPU contention during frame slicing.
  let clock=0
  const timer=t.mock.method(performance,'now',()=>clock+=.004)
  do{
    cache.update(camera,null,600)
    assert.ok(++runs<300)
  }while(cache.pending)
  timer.mock.restore()
  const fixtures=[],covered=new Set()
  for(const group of root.children){
    const {x,z}=group.userData.sector
    const local=stalls.filter(b=>b.x>=x-64&&b.x<x+64&&b.z>=z-64&&b.z<z+64)
    if(!local.length)continue
    for(const b of local)covered.add(b.id)
    for(const batch of group.children){
      if(!batch.isInstancedMesh){
        if(batch.name==='district-signs'&&batch.material.map)fixtures.push({mesh:batch})
        continue
      }
      batch.geometry.computeBoundingBox()
      const matrix=new Matrix4(),box=new Box3(),mesh=new Mesh(batch.geometry,batch.material)
      for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,matrix)
        box.copy(batch.geometry.boundingBox).applyMatrix4(matrix)
        if(box.max.y<1.015||box.min.y>1.78)continue
        fixtures.push({mesh,box:box.clone(),matrix:matrix.clone()})
      }
    }
  }
  assert.equal(covered.size,168)
  assert.ok(fixtures.some(f=>!f.box),'signs included')
  return fixtures
}

test('士林 · 168 攤三種視高與五個方向均能看見檯內奶蛙的頭和上胸',t=>{
  const fixtures=marketGeometry(t),ray=new Raycaster()
  let rays=0
  for(const {id,x,z,front,owner} of stalls){
    const near=fixtures.filter(a=>!a.box||a.box.max.x>=x-5&&a.box.min.x<=x+5&&
      a.box.min.z<=z+5&&a.box.max.z>=z-5)
    assert.ok(near.some(f=>f.box),id)
    for(const height of [1.32,1.6,1.78])for(const angle of [-45,-30,0,30,45]){
      const from=x+front*4
      const origin=new Vector3(from,height,z+Math.tan(angle*Math.PI/180)*Math.abs(from-owner.x))
      for(const target of [1.015,1.313]){
        const dir=new Vector3(owner.x,target,z).sub(origin),distance=dir.length()
        const label=[id,height,angle,target].join('/')
        ray.set(origin,dir.normalize())
        ray.far=distance
        assert.ok(traceWall(origin,dir)>=distance,'solid '+label)
        for(const {mesh,box,matrix} of near){
          if(box&&!ray.ray.intersectsBox(box))continue
          if(box)mesh.matrixWorld.copy(matrix)
          assert.equal(ray.intersectObject(mesh,false).length,0,'mesh '+label)
        }
        rays++
      }
    }
  }
  assert.equal(rays,5040)
  t.diagnostic(JSON.stringify({stalls:stalls.length,rays}))
})

test('士林 · 伺服器讓每攤老闆從檯後走到避險處再回到原工作點',()=>{
  const world=new World(()=>0),player=world.add('p','旅客'),dt=1/30
  for(const {id,x,z,front,owner,customer} of stalls){
    assert.ok(moveBody({...owner},0,0,.56),id)
    assert.ok(moveBody({...customer},0,0,.56),id)
    if(Math.hypot(player.x-x,player.z-z)>70){
      Object.assign(player,{x:x+11*front,z,y:0})
      world.step(dt)
    }
    const n=world.npcs.find(n=>n.id===id)
    assert.ok(n?.hp&&!n._.asleep,id)
    for(const fear of [1,0]){
      n._.fear=fear
      for(let step=0;step<30;step++)behindCounter(world,n,dt,()=>{})
      assert.ok(Math.hypot(n.x-(fear?x-front*.91:owner.x),n.z-z)<.035,id)
    }
  }
})
