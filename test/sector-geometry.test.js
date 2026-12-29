import test from 'node:test'
import assert from 'node:assert/strict'
import {SphereGeometry} from 'three'
import {surfaceGeometry} from '../public/sector-geometry.js'

test('streaming normals and bounds agree with Three for shared vertices and degenerate faces',()=>{
  const ref=new SphereGeometry(2.6,180,126).translate(-38,829,10)
  ref.index.setX(1,ref.index.getX(0))
  ref.computeVertexNormals()
  ref.computeBoundingSphere()
  for(const packed of [true,false]){
    const mesh=ref.clone()
    mesh.deleteAttribute('normal')
    mesh.boundingSphere=null
    let chunks=0
    for(const _ of surfaceGeometry(mesh,packed))chunks++
    assert.ok(chunks>20)
    assert.ok(mesh.boundingSphere.equals(ref.boundingSphere))
    const actual=mesh.attributes.normal,expected=ref.attributes.normal
    for(let i=0;i<actual.count;i++)for(const axis of ['getX','getY','getZ']){
      assert.ok(Math.abs(expected[axis](i)-actual[axis](i))<(packed?.004:1e-5))
    }
  }
})
