import test from 'node:test'
import assert from 'node:assert/strict'
import {placementIndex} from '../public/placement-index.js'

test('placement preserves array order across cells and sees freshly appended footprints',()=>{
  const solids=[
    {x:2,z:1,w:2,d:1},
    {x:-2,z:-3,w:1,d:1},
    {x:-10,z:0,w:1362,d:50},
    {x:500,z:500,w:1,d:1}
  ]
  const near=placementIndex(solids),seen=[]
  assert.equal(near(0,0,8.86,2.56,b=>{seen.push(b);return false}),false)
  assert.deepEqual(seen,solids.slice(0,3))
  seen.length=0
  assert.ok(near(0,0,8.86,2.56,b=>{seen.push(b);return b===solids[1]}))
  assert.deepEqual(seen,solids.slice(0,2))
  const pole={x:-24.06,z:48.02,w:.13,d:.13}
  solids.push(pole)
  assert.ok(near(-23.8,47.9,.32,.32,b=>b===pole))
})

test('lamps, sign supports and plaza clearances agree with the original strict predicates',()=>{
  const solids=[],near=placementIndex(solids)
  for(const x of [-48,-24,0,24,48])for(const z of [-24,0,24]){
    solids.push({x,z,w:2,d:2,base:0,h:3},{x:x+6,z,w:2,d:2,base:3.41,h:2})
    for(const [w,d,gap,limit] of [[0,0,.32,Infinity],[0,0,.44,3.41],[17,4.4,.36,6]]){
      for(const delta of [-1e-9,0,1e-9,5]){
        const u=x+1+w/2+gap+delta,v=z-.14
        const hit=b=>b.base<limit&&b.base+b.h>0&&Math.abs(b.x-u)<(w+b.w)/2+gap&&Math.abs(b.z-v)<(d+b.d)/2+gap
        assert.equal(near(u,v,w/2+gap,d/2+gap,hit),solids.some(hit))
      }
    }
  }
})
