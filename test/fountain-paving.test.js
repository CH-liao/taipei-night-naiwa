import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createSectors} from '../public/world-sectors.js'

// Keep the indexed pavement and nearby instances with their actual sector
// transforms. A ray from ankle height ignores the ride, railings and jets.
function pavement(root){
  const parts=[],matrix=new T.Matrix4()
  root.updateMatrixWorld()
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh)return
    if(!mesh.isInstancedMesh){
      if(mesh.material.isMeshPhongMaterial)parts.push(mesh)
      return
    }
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      matrix.premultiply(mesh.matrixWorld)
      const p=matrix.elements
      if(Math.abs(p[13])>.1||Math.abs(p[12]-50)>26||Math.abs(p[14]+811)>30)continue
      const part=new T.Mesh(mesh.geometry,mesh.material)
      part.matrixWorld.copy(matrix)
      parts.push(part)
    }
  })
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,.225)
  return (x,z,y)=>{
    ray.ray.origin.set(x,.1,z)
    const first=ray.intersectObjects(parts,false)[0]
    assert.ok(first&&Math.abs(first.point.y-y)<.00001,
      'at ('+x+', '+z+') expected '+y+', found '+first?.point.y)
    return first.object
  }
}

test('the fountain paving, illuminated kerb and wheel halos remain exposed by day and night',t=>{
  const doc=globalThis.document
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  const root=new T.Group(),camera=new T.PerspectiveCamera(60,16/9,.1,330),cache=createSectors(root)
  camera.position.set(50,3,-790)
  camera.lookAt(50,1,-830)
  for(const seconds of [480,0]){
    let n=0
    do{
      cache.update(camera,null,seconds*30)
      assert.ok(++n<300,'bounded park preload')
    }while(cache.pending)
    const top=pavement(root)
    for(const [x,z] of [[40,-809],[54,-802],[60,-815]]){
      assert.equal(top(x,z,-.012).geometry.type,'CylinderGeometry')
    }
    // Check every facet from the stone joint out to the two edge bands.
    for(let i=0;i<12;i++){
      const a=(i+.5)*Math.PI/6
      const at=(r,y)=>top(50+r*Math.sin(a),-811+r*Math.cos(a),y)
      at(10.5,.0045)
      assert.ok(at(11.45,.013).material.isMeshBasicMaterial)
      at(11.82,-.016)
      at(12,-.02)
    }
    top(42,-838,.007) // Boarding apron
    top(35,-822,-.036) // West approach
    for(let i=0;i<48;i++)for(const r of [3.08,4.27]){
      const a=i*Math.PI/24
      assert.ok(top(42+r*Math.sin(a),-828.87+r*Math.cos(a),.028).material.isMeshBasicMaterial)
    }
  }
})
