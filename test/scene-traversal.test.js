import test from 'node:test'
import assert from 'node:assert/strict'
import {movePlayer} from '../public/locomotion.js'
import {riverZ} from '../public/world-regions.js'

const player=(x,z)=>({x,z,y:0,vy:0,hp:100,stamina:100})
function walk(a,x,z,n,{jump=-1,sprint=false,crouch=false}={}){
  let high=0,step=0
  for(let i=0;i<n;i++){
    const y=a.y
    movePlayer(a,{x,z,sprint,crouch},1/30,[],[],{jump:i===jump})
    high=Math.max(high,a.y)
    step=Math.max(step,Math.abs(a.y-y))
  }
  return {high,step}
}

test('rear gate stays on the lower street in seven lanes both ways, including jump clearance',()=>{
  for(let x=-41;x<=-35;x++){
    const a=player(x,827)
    assert.equal(walk(a,0,1,180).step,0)
    assert.ok(a.z>853)
    assert.equal(walk(a,0,-1,180).step,0)
    assert.ok(a.z<828)
    const {high}=walk(a,0,1,180,{jump:42})
    assert.ok(high>0&&high+1.83<=(-x-.34)/12-.76+1e-6)
    assert.ok(a.z>853&&a.y===0)
  }
})

test('river and expressway approaches allow continuous crossings both on and underneath the slab',()=>{
  for(const s of [-1,1]){
    for(const k of riverZ){
      for(const x of [-298,-38]){
        const a=player(x,k+s*12)
        assert.equal(walk(a,0,-s,165).high,0)
        assert.ok((a.z-k)*s< -11)
      }
      const a=player(s===1?-338:2,k)
      const {high,step}=walk(a,s,0,2300)
      assert.ok(high===6&&step<.05&&a.y===0&&(a.x+168)*s>170)
    }
    for(const z of [-731,731]){
      const a=player(-448+12*s,z)
      assert.equal(walk(a,-s,0,165).high,0)
      assert.ok((a.x+448)*s< -11)
    }
    const a=player(-448,-770*s)
    const {high,step}=walk(a,0,s,10400)
    assert.ok(high===8&&step<.05&&a.y===0&&a.z*s>769)
  }
})

test('low sections stop a standing player and allow backing out, even at the ramp toe',()=>{
  for(const x of [-8,-28]){
    const a=player(x,827)
    assert.equal(walk(a,0,1,90).high,0)
    assert.ok(a.z>830&&a.z<831)
    walk(a,0,-1,30)
    assert.ok(a.z<827)
  }
  const a=player(-28,827)
  walk(a,0,1,120,{crouch:true})
  assert.ok(a.z>834)
  walk(a,0,1,30)
  assert.ok(a.crouch&&a.z>836)
  walk(a,0,1,210)
  assert.ok(a.z>850&&!a.crouch)
})

test('NTUST fountain and pool use submerged floors and have a working exit',()=>{
  for(const [x,z,dx,dz,tick,n,floor] of [[20,640,0,1,2,29,.19],[239,788,-1,0,5,30,.008]]){
    const a=player(x,z)
    walk(a,dx,dz,n,{sprint:true,jump:tick})
    assert.ok((a.x-x)*dx+(a.z-z)*dz>5)
    assert.equal(a.y,floor)
    walk(a,-dx,-dz,38,{sprint:true,jump:tick})
    assert.equal(a.y,0)
    assert.ok((a.x-x)*dx+(a.z-z)*dz<0)
  }
})

test('volleyball net blocks upright bodies and posts, but permits moving under the cords',()=>{
  for(const x of [180,201,222]){
    const a=player(x-2,719)
    walk(a,1,0,26)
    assert.ok(a.x<x-.38)
    walk(a,1,0,6,{crouch:true})
    assert.ok(Math.abs(a.x-x)<.25)
    walk(a,1,0,2)
    assert.ok(a.crouch)
    walk(a,1,0,26)
    assert.ok(a.x>x+2&&!a.crouch)
    const b=player(x-2,719+4.69)
    walk(b,1,0,40,{crouch:true})
    assert.ok(b.x<x-.38)
  }
})
