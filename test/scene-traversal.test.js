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
    assert.ok(high>0&&high+1.83<=(-x-.34-12)*.22-.76+1e-6)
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
      assert.ok(high===13.2&&step<.09&&a.y===0&&(a.x+168)*s>170)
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
  const street=player(-8,827)
  assert.equal(walk(street,0,1,180).high,0)
  assert.ok(street.z>853)
  for(const x of [-18,-22]){
    const a=player(x,827)
    assert.equal(walk(a,0,1,90).high,0)
    assert.ok(a.z>830&&a.z<831)
    walk(a,0,-1,30)
    assert.ok(a.z<827)
  }
  const a=player(-23,827)
  walk(a,0,1,120,{crouch:true})
  assert.ok(a.z>834)
  walk(a,0,1,30)
  assert.ok(a.crouch&&a.z>836)
  walk(a,0,1,210)
  assert.ok(a.z>850&&!a.crouch)
})

test('NTUST fountain and both 50 m pool gates use submerged floors and have working exits',()=>{
  for(const [x,z,dx,dz,tick,n,floor] of [[24,654,0,1,2,29,.19],
      [262,793,-1,0,5,30,.008],[206,793,1,0,5,30,.008]]){
    const a=player(x,z)
    const entry=walk(a,dx,dz,n,{sprint:true,jump:tick})
    assert.ok(entry.high>.55)
    assert.ok((a.x-x)*dx+(a.z-z)*dz>5)
    assert.equal(a.y,floor)
    const exit=walk(a,-dx,-dz,38,{sprint:true,jump:tick})
    assert.ok(exit.high>.55)
    assert.equal(a.y,0)
    assert.ok((a.x-x)*dx+(a.z-z)*dz<0)
  }
})

test('wading across the pool reaches each coping, and the fence protects the deck outside the gates',()=>{
  for(const s of [-1,1]){
    const a={...player(234,793),y:1,airborne:true}
    walk(a,s,0,190)
    assert.ok((a.x-234)*s>24.6&&(a.x-234)*s<24.7)
    assert.equal(a.y,.008)
    const b={...player(234,793),y:1,airborne:true}
    walk(b,0,s,88)
    assert.ok((b.z-793)*s>9.6&&(b.z-793)*s<9.7)
    assert.equal(b.y,.008)
    const c=player(234+28*s,790)
    walk(c,-s,0,28)
    assert.ok((c.x-234)*s>26.8&&(c.x-234)*s<26.95)
    const rail=player(234+28*s,793.55)
    walk(rail,-s,0,28)
    assert.ok((rail.x-234)*s>25.85&&(rail.x-234)*s<25.95)
  }
})

test('volleyball net blocks upright bodies and posts, but permits moving under the cords',()=>{
  for(const x of [180,201,222])for(const s of [-1,1]){
    const a=player(x-2*s,719)
    walk(a,s,0,26)
    assert.ok((a.x-x)*s<-.38)
    walk(a,s,0,6,{crouch:true})
    assert.ok(Math.abs(a.x-x)<.25)
    walk(a,s,0,2)
    assert.ok(a.crouch)
    walk(a,s,0,26)
    assert.ok((a.x-x)*s>2&&!a.crouch)
    const b=player(x-2*s,719+s*4.69)
    walk(b,s,0,40,{crouch:true})
    assert.ok((b.x-x)*s<-.38)
  }
})
