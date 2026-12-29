import {test} from 'node:test'
import assert from 'node:assert/strict'
import {walls} from '../public/map.js'
import {buildWallTree} from '../public/wall-tree.js'

// Preserve the former stable median split even for coincident wall faces.
// Any change to equal-distance traversal can change the post hit by a ray.
test('all world bounds and leaf identities match the reference stable sort',()=>{
  const snapshot=walls.slice(),tree=buildWallTree(walls)
  let visited=0
  function verify(node,boxes){
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,y0=Infinity,y1=-Infinity
    for(const b of boxes){
      x0=Math.min(x0,b.x-b.w/2);x1=Math.max(x1,b.x+b.w/2)
      z0=Math.min(z0,b.z-b.d/2);z1=Math.max(z1,b.z+b.d/2)
      y0=Math.min(y0,b.base);y1=Math.max(y1,b.base+b.h)
    }
    assert.deepEqual([node.x,node.z,node.w,node.d,node.base,node.h],[(x0+x1)/2,(z0+z1)/2,x1-x0,z1-z0,y0,y1-y0])
    if(boxes.length<=8){
      assert.equal(boxes.length,node.leaf.length)
      boxes.forEach((b,i)=>assert.equal(node.leaf[i],b))
      visited+=boxes.length
      return
    }
    const axis=node.w>node.d?'x':'z',mid=boxes.length>>1
    boxes.sort((a,b)=>a[axis]-b[axis])
    verify(node.a,boxes.slice(0,mid))
    verify(node.b,boxes.slice(mid))
  }
  assert.ok(walls.every((b,i)=>b===snapshot[i]))
  verify(tree,snapshot)
  assert.equal(visited,walls.length)
})
