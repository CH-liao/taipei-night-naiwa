import test from 'node:test'
import assert from 'node:assert/strict'
import {campusPOIs} from '../public/campus.js'
import {techHalls,techWings} from '../public/tech-campus.js'
import {decor,solids} from '../public/world-regions.js'
import {movePlayer} from '../public/locomotion.js'
import {traceWall,moveBody,roadSpecs} from '../public/rules.js'
import {route} from '../public/navigation.js'
import {blockedByWall} from '../public/driving.js'

function walk(x,z,dx,dz,frames){
  const p={x,z,y:0,vy:0,hp:100,stamina:100}
  for(let j=0;j<frames;j++){
    movePlayer(p,{x:dx,z:dz},1/30,[],[],{})
    assert.ok(Math.abs(p.y)<.01,JSON.stringify(p))
  }
  return (p.x-x)*dx+(p.z-z)*dz
}
test('both rear gates, court exit, field walk and north avenue remain open in both directions',()=>{
  for(const x of [-38,166]){
    assert.ok(walk(x,817,0,1,215)>32)
    assert.ok(walk(x,850,0,-1,215)>32)
  }
  for(const s of [-1,1]){
    assert.ok(walk(239,s>0?676:734,0,s,390)>58)
    assert.ok(walk(s>0?-61:42,504,s,0,690)>103)
    assert.ok(walk(94,s>0?739:770,0,s,210)>31)
  }
})
test('the diagonal connects both junctions and a car can drive the full avenue',()=>{
  const a={x:-96,z:564},b={x:-36,z:624}
  for(const [start,end] of [[a,b],[b,a]]){
    const path=route(start,end)
    assert.deepEqual(path.map(p=>[p.x,p.z]),[[start.x,start.z],[end.x,end.z]])
  }
  for(const [x,z,dx,dz,n] of [[-96,564,1,1,60],[-91,516,1,0,266]]){
    for(let i=0;i<=n;i+=.25)for(const s of [-1,1]){
      const v={kind:'sport',x:x+i*dx,z:z+i*dz,y:0,yaw:Math.atan2(s*dx,s*dz)}
      assert.ok(!blockedByWall(v,roadSpecs.sport),JSON.stringify(v))
    }
  }
})
test('distinct halls, return wings, sculpture, sail and shop identities survive the move',()=>{
  const halls=Object.fromEntries(techHalls.map(h=>[h.id,h]))
  assert.equal(techHalls.length,24)
  assert.equal(new Set(campusPOIs.map(p=>p.name)).size,campusPOIs.length)
  assert.ok(halls.lib.z<halls.ad.z&&halls.lib.x>halls.ad.x)
  assert.ok(halls.rb.z<halls.au.z&&halls.au.z<halls.t4.z)
  assert.ok(halls.tr.z<halls.ia.z&&halls.guest.x<halls.gym.x)
  assert.ok(halls.guest1.label!==halls.guest.label&&halls.btc.label.includes('浩揚實驗大樓'))
  for(const b of techWings){
    assert.equal(b.z-b.d/2,halls[b.id].z+halls[b.id].d/2)
    assert.equal(moveBody({x:b.x,y:0,z:b.z},0,0,.34),false)
  }
  const fountain=decor.find(o=>o.tech&&o.part==='fountain')
  assert.deepEqual([fountain.x,fountain.z,fountain.b.w,fountain.b.d],[24,662,20,14])
  const sail=decor.find(o=>o.tech&&o.part==='sail')
  for(const {skin,cap,top} of sail.sails){
    assert.ok(solids.includes(skin)&&solids.includes(cap))
    assert.equal(skin.base,11.5)
    assert.ok(Math.abs(50-traceWall({x:skin.x,y:50,z:skin.z},{x:0,y:-1,z:0})-top)<.001)
  }
  assert.ok(!decor.some(o=>o.part==='lamp'&&Math.abs(o.x-86)<6&&o.z>=631&&o.z<643))
})
