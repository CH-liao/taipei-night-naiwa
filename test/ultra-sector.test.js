import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSectors,prepareSectors,sectorLayout} from '../public/world-sectors.js'
import {sectorCover} from '../public/sector-cover.js'

function stage(t){
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(){},
    fillRect(){},fillText(){},drawImage(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const root=new T.Group(),camera=new T.PerspectiveCamera(60,16/9,.1,330)
  const cache=createSectors(root)
  function move(x,z,tx,tz,scope=0){
    camera.position.set(x,3,z)
    camera.lookAt(tx,5,tz)
    let n=0
    do{
      cache.update(camera,null,600,null,scope)
      assert.ok(++n<1000,'bounded queue')
    }while(cache.pending)
    assert.ok(cache.coverReady&&cache.viewReady)
    assert.ok(!root.children.some(m=>m.name==='district-cover'))
    root.updateMatrixWorld(true)
    camera.updateMatrixWorld()
    return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  return {root,camera,cache,move}
}

function measure(root,view){
  const textures=new Set(),materials=new Set()
  let tris=0,calls=0,bytes=0
  for(const s of root.children)for(const m of s.children){
    const g=m.geometry,tex=m.material.map
    materials.add(m.material)
    if(tex&&!textures.has(tex)){
      textures.add(tex)
      bytes+=tex.image.width*tex.image.height*4
    }
    if(!s.visible||!m.visible||!view.intersectsObject(m))continue
    calls++
    tris+=(g.index?.count??g.attributes.position.count)/3*(m.isInstancedMesh?m.count:1)
  }
  // Research deck finishes (384 px) are identical on all presets. Measure
  // the two decorative atlases directly, even inside the furnished venues.
  const sheets=[...textures].filter(t=>t.image.width>=1024)
  assert.equal(sheets.length,2)
  const atlasBytes=sheets.reduce((n,t)=>n+t.image.width*t.image.height*4,0)
  return {tris,calls,bytes,atlasBytes,materials:materials.size}
}

test('UltraLow · five unchanged lenses, fewer submitted triangles and smaller decorative sheets, lossless return',t=>{
  const {root,cache,move}=stage(t)
  const fence=root.getObjectByName('songshan-perimeter')
  const {material,geometry,instanceMatrix,count}=fence
  const route=[[16,-8,18,-95],[96,516,180,516],[-687,-91,-640,-90],[54,-626,54,-852],[576,-112,770,-110]]
  for(const p of route){
    cache.setQuality('low')
    const view=move(...p),before=measure(root,view)
    const batch=root.children.flatMap(s=>s.children).map(m=>({m,g:m.geometry,mat:m.material,vis:m.visible,inst:m.instanceMatrix}))
    const signs=batch.find(({m})=>m.name==='district-signs')
    const full=cache.signMaterial.map
    let freed=0
    signs.mat.map.addEventListener('dispose',()=>freed++)
    cache.setQuality('ultraLow')
    // The permanent fence must not re-upload the disposed district atlas.
    assert.equal(cache.signMaterial.map.image.width,full.image.width/2)
    assert.equal(signs.m.material.map,cache.signMaterial.map)
    assert.notEqual(fence.material,material)
    assert.equal(fence.material.customProgramCacheKey(),'district-paired-faces')
    assert.equal(fence.instanceMatrix,instanceMatrix)
    assert.equal(fence.count,count)
    const after=measure(root,view)
    assert.equal(freed,1)
    assert.equal(before.calls,after.calls)
    assert.ok(after.tris<=before.tris*.72)
    assert.equal(after.atlasBytes*4,before.atlasBytes)
    assert.ok(after.bytes-after.atlasBytes<=before.bytes-before.atlasBytes)
    assert.ok(after.bytes<before.bytes*.27)
    assert.ok(after.materials<before.materials)
    for(const {m,g,mat,vis,inst} of batch){
      assert.equal(m.visible,vis)
      assert.equal(m.instanceMatrix,inst)
      if(m.name==='district-nature'||mat.transparent){
        assert.equal(m.geometry,g)
        assert.equal(m.material,mat)
      }
    }
    cache.setQuality('ultraLow',2)
    assert.equal(freed,1)
    cache.setQuality('mid')
    cache.setQuality('high')
    assert.equal(cache.signMaterial.map,full)
    assert.equal(fence.material,material)
    assert.equal(fence.geometry,geometry)
    for(const {m,g,mat} of batch){
      assert.equal(m.geometry,g)
      assert.equal(m.material,mat)
    }
    t.diagnostic(JSON.stringify({position:p.slice(0,2),before,after}))
  }
})

// CPU geometry check of the vertex transform for oblique supports and
// nonuniform scales. Compare complete front-facing quads and winding, not
// just the projected extents of their bounding boxes.
function visibleFaces(g,m,paired){
  const p=g.attributes.position,n=g.attributes.normal
  const origin=new T.Vector3().setFromMatrixPosition(m)
  const faces=new Map()
  function point(i){
    const v=new T.Vector3().fromBufferAttribute(p,i)
    const axis=new T.Vector3().fromBufferAttribute(n,i)
    if(paired&&axis.clone().transformDirection(m).dot(origin)>0){
      v.multiply(new T.Vector3(1-2*(axis.x+axis.z),1-2*(axis.y+axis.x),1-2*(axis.z+axis.y)))
    }
    return v.applyMatrix4(m)
  }
  for(let i=0;i<g.index.count;i+=3){
    const a=point(g.index.getX(i)),b=point(g.index.getX(i+1)),c=point(g.index.getX(i+2))
    const normal=new T.Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a)).normalize()
    if(normal.dot(a)>=-1e-7)continue
    const key=normal.toArray().map(x=>Math.round(x*1e6)).join()
    if(!faces.has(key))faces.set(key,new Set())
    for(const v of [a,b,c])faces.get(key).add(v.toArray().map(x=>Math.round(x*1e6)).join())
  }
  return faces
}

test('UltraLow · paired opaque faces preserve front, rear, inside, edge and tilted slab visibility',t=>{
  const {root,cache,move}=stage(t)
  move(-687,-91,-640,-90)
  const boxes=root.children.flatMap(s=>s.children).filter(m=>m.isInstancedMesh&&m.geometry.type==='BoxGeometry'&&!m.material.transparent)
  const original=boxes[0].geometry
  cache.setQuality('ultraLow')
  const pair=boxes[0].geometry
  assert.equal(original.index.count,36)
  assert.equal(pair.index.count,18)
  for(const m of new Set(boxes.map(m=>m.material))){
    const shader={vertexShader:T.ShaderLib[m.isMeshLambertMaterial?'lambert':'basic'].vertexShader}
    m.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/dot\(faceAxis, boxOrigin\)/)
    assert.match(shader.vertexShader,/normal \+ normal.zxy/)
  }
  const model=new T.Matrix4(),matrix=new T.Matrix4()
  for(const a of [0,.31,1.9]){
    model.makeRotationFromEuler(new T.Euler(a,a*.2,a*.4)).scale(new T.Vector3(.1,8,2.6))
    for(const x of [-8,0,.05,3])for(const y of [-6,0,17])for(const z of [-3,0,3]){
      matrix.makeTranslation(x,y,z).multiply(model)
      assert.deepEqual(visibleFaces(pair,matrix,true),visibleFaces(original,matrix,false))
    }
  }
})

test('UltraLow · temporary floor follows the station trench and a hangar retains its open entrance',()=>{
  const specs=sectorLayout()
  const material=new T.MeshBasicMaterial({vertexColors:true})
  function preview(x,z){
    const s=specs.find(s=>x>=s.x-64&&x<s.x+64&&z>=s.z-64&&z<s.z+64)
    const task=sectorCover(s,material)
    let result
    do result=task.next()
    while(!result.done)
    const m=result.value
    assert.ok(m.geometry.getAttribute('position').array.every(Number.isFinite))
    return m
  }
  const floor=preview(96,-480)
  const drop=(x,z)=>new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0)).intersectObject(floor)[0].point.y
  assert.ok(drop(96,-466)<-5.9)
  assert.ok(drop(110,-466)>-.2)
  assert.ok(drop(96,-480)>0,'upper crossing remains intact')
  const hangar=preview(717,-690)
  const ray=new T.Raycaster(new T.Vector3(717,4,-743),new T.Vector3(0,0,1),0,40)
  assert.equal(ray.intersectObject(hangar).length,0)
  ray.far=60
  assert.ok(ray.intersectObject(hangar).length)
  ray.far=10
  ray.ray.origin.x=699
  assert.ok(ray.intersectObject(hangar).length,'door jamb blocks the ray')
  floor.geometry.dispose();hangar.geometry.dispose();material.dispose()
})

test('UltraLow · a route change or quality change retires unfinished shells, ready means a complete local tile',t=>{
  const {root,camera,cache,move}=stage(t)
  const steps=prepareSectors(new T.Group())
  let n=0
  while(!steps.next().done)n++
  assert.ok(n>=4)
  cache.setQuality('ultraLow')
  camera.position.set(-687,3,-91)
  camera.lookAt(-640,3,-90)
  let now=0
  const timer=t.mock.method(performance,'now',()=>now+=.004)
  cache.update(camera)
  assert.equal(cache.coverReady,false)
  assert.equal(cache.viewReady,false)
  assert.ok(cache.pending>0)
  // The geometry budget is measured per face, so a dense shell can span frames.
  let preview
  for(let frame=0;frame<8;frame++){
    preview=root.children.find(m=>m.name==='district-cover'&&m.children.length)
    if(preview)break
    cache.update(camera)
  }
  assert.ok(preview)
  const canopy=preview.children[0]
  assert.ok(canopy.material.alphaTest>0&&canopy.material.depthWrite)
  for(let n=0;n<12&&preview.parent;n++)cache.update(camera)
  const finished=root.children.find(m=>m.userData.sector.x===preview.userData.sector.x&&m.userData.sector.z===preview.userData.sector.z)
  assert.equal(finished.getObjectByName('district-nature').geometry,canopy.geometry)
  assert.ok(root.children.some(m=>m.name==='district-cover'))
  cache.setQuality('mid')
  assert.ok(!root.children.some(m=>m.name==='district-cover'))
  cache.setQuality('ultraLow')
  timer.mock.restore()
  camera.fov=12
  camera.updateProjectionMatrix()
  move(96,516,200,516,750)
  assert.equal(camera.far,774)
  assert.ok(!root.children.some(s=>s.userData.sector.x===-704&&s.userData.sector.z===-64))
})

test('UltraLow · decorative uploads slow at range, moving passenger rides still follow both lenses',t=>{
  const {root,camera,cache,move}=stage(t)
  cache.setQuality('ultraLow',1)
  const rear=move(54,-626,54,-852)
  const batches=root.children.flatMap(s=>s.children)
  const fountain=batches.find(m=>m.name==='pulse-fountain')
  const ride=batches.find(m=>m.name==='park-wheel')
  const versions=()=>[fountain.instanceMatrix.version,ride.instanceMatrix.version]
  const [a,b]=versions()
  cache.update(camera,null,600,null,0,20.01)
  assert.deepEqual(versions(),[a,b+1])
  camera.lookAt(54,3,-408)
  cache.update(camera,null,601,null,0,20.04)
  assert.deepEqual(versions(),[a,b+1])
  cache.update(camera,null,602,null,0,20.07,rear)
  assert.deepEqual(versions(),[a+1,b+2])
  cache.update(camera,null,603,null,750,20.09,rear)
  assert.deepEqual(versions(),[a+2,b+3])
})

test('the B4 gate sign, two posts and backplate disappear together and return intact',t=>{
  const {root,move}=stage(t)
  const ctx=new Proxy({
    getImageData:()=>({data:new Uint8ClampedArray(384*384*4)}),
    measureText:text=>({width:text.length*12}),
    createLinearGradient:()=>({addColorStop(){}})
  },{get:(o,key)=>o[key]??(()=>{})})
  globalThis.document.createElement=()=>({getContext:()=>ctx})
  move(1572,-1416,1572,-1420)
  const p={x:1571.84,y:-65,z:-1419.96,lab:{}}
  const eye={x:1572,y:-62.6,z:-1416}
  let cut=0,letters=0
  for(const s of root.children){
    if(!s.userData.updatePanels)continue
    const parts=[]
    for(const m of s.children){
      if(m.name==='district-signs')parts.push([m.geometry.attributes.position.array,3])
      if(m.isInstancedMesh)parts.push([m.instanceMatrix.array,16])
    }
    const originals=parts.map(([a])=>a.slice())
    s.userData.updatePanels(p,0,new Map(),eye)
    parts.forEach(([a,stride],k)=>{
      for(let j=0;j<a.length;j+=stride)if(a[j]!==originals[k][j]){
        if(stride===16)cut++
        else letters++
      }
    })
    s.userData.updatePanels(p,0,new Map(),{...eye,z:-1423})
    parts.forEach(([a],k)=>assert.ok(a.every((v,i)=>v===originals[k][i])))
  }
  assert.equal(cut,3)
  assert.equal(letters,6)
})
