import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {buildOxHead} from '../public/ox-head.js'

function fixture(){
  const head=new T.Group(),fur=new T.MeshStandardMaterial({vertexColors:true})
  const update=buildOxHead(head,fur)
  head.updateMatrixWorld()
  const cast=(x,y,z,direction=-1)=>new T.Raycaster(
    new T.Vector3(x,y,z),new T.Vector3(0,0,direction)
  ).intersectObjects(head.children)[0]
  return {head,fur,update,cast,coat:head.children[0],face:head.children[1]}
}

test('ox head uses two shared surfaces with character-specific fur and animation',()=>{
  const a=fixture(),b=fixture()
  assert.equal(a.head.children.length,2)
  assert.equal(a.coat.material,a.fur)
  assert.equal(b.coat.material,b.fur)
  assert.equal(a.face.material,b.face.material)
  let triangles=0
  for(const mesh of ['coat','face']){
    const g=a[mesh].geometry
    assert.equal(g,b[mesh].geometry)
    triangles+=g.index.count/3
    for(const attr of [...Object.values(g.attributes),...g.morphAttributes.position]){
      assert.equal(attr.count,g.attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    assert.equal(g.attributes.uv.itemSize,2)
    assert.equal(g.attributes.color.itemSize,3)
    assert.notEqual(a[mesh].morphTargetInfluences,b[mesh].morphTargetInfluences)
  }
  assert.ok(triangles<26000)
})

test('ox anatomy fits the head joint with solid cheeks, sculpted nostrils, ear backs and curved horns',()=>{
  const {coat,face,cast}=fixture()
  const skin=new T.Box3().setFromBufferAttribute(face.geometry.attributes.position)
  const skull=new T.Box3().setFromBufferAttribute(coat.geometry.attributes.position)
  assert.ok(Math.abs(skull.max.y-.207)<.001)
  assert.ok(Math.abs(skin.max.y-.311)<.001)
  assert.ok(Math.abs(skin.min.y+.233)<.001)
  assert.ok(Math.abs(skin.max.z-.30)<.002)
  assert.ok(cast(0,.02,-1,1).point.z<-.195)
  const bridge=cast(0,-.101,1).point.z
  for(const side of [-1,1]){
    const cheek=new T.Raycaster(new T.Vector3(side,.008,-.045),new T.Vector3(-side,0,0)).intersectObject(coat)[0]
    assert.ok(cheek.point.x*side>.222&&cheek.point.x*side<.2425)
    assert.equal(cast(.247*side,.23,1).object,face)
    assert.equal(cast(.288*side,.042,1).object,face)
    assert.equal(cast(.288*side,.042,-1,1).object,coat)
    assert.equal(cast(.088*side,.066,1).object,face)
    assert.equal(cast(.092*side,0,1).object,face)
    const cavity=cast(.046*side,-.101,1)
    assert.equal(cavity.object,face)
    assert.ok(bridge-cavity.point.z>.033)
  }
})

test('idle blink, gaze, ear flick, breathing, gesture, injury and death do not displace the head joint',()=>{
  const {head,coat,face,update}=fixture(),other=fixture()
  const weights=face.morphTargetInfluences
  assert.equal(coat.morphTargetInfluences,weights)
  const frame=(t,s={})=>update({id:'',hp:100,...s},t,1/60)
  frame(.22)
  assert.ok(weights[2]>.25&&weights[4]>.4)
  for(let i=0;i<15;i++)frame(.8+i/60)
  assert.ok(weights[0]<.01&&weights[1]>.45)
  frame(3.75)
  assert.ok(weights[0]>.99)
  for(let i=0;i<15;i++)frame(4.4+i/60,{action:'wave'})
  assert.ok(weights[1]<-.65&&weights[3]>.77)
  frame(5,{hit:.34,action:'hurt',age:0})
  assert.ok(weights[0]>.9&&weights[3]>.8)
  frame(6,{hp:0})
  assert.equal(weights[0],1)
  assert.equal(weights[2],0)
  assert.equal(weights[4],0)
  assert.deepEqual(other.coat.morphTargetInfluences,[0,0,0,0,0])
  assert.equal(head.position.length(),0)
  assert.equal(head.quaternion.w,1)
})
