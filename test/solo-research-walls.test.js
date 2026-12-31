import test from 'node:test'
import assert from 'node:assert/strict'
import {posterPlan} from '../public/research-walls.js'
import {buildSites,structureWalls} from '../public/site-layout.js'

test('44 distinct room-specific plates all have solid support clear of the door openings',()=>{
  const decor=[]
  buildSites(decor)
  const p=decor.flatMap(posterPlan)
  assert.equal(p.length,88)
  assert.equal(new Set(p.map(q=>q.spec[2])).size,44)
  for(const {x,y,z,face,w,label} of p){
    const dx=Math.sin(face),dz=Math.cos(face)
    for(const offset of [-.49,0,.49]){
      const u=x+offset*w*dz-.16*dx,v=z-offset*w*dx-.16*dz
      assert.ok(structureWalls.some(b=>Math.abs(b.x-u)<=b.w*.5&&Math.abs(b.z-v)<=b.d*.5&&
        b.base<=y&&b.base+b.h>=y),JSON.stringify({label,u,y,v}))
    }
  }
})

test('optics diagram clears cabinet handles and side walls fit between columns',()=>{
  const plan=posterPlan({id:'lab',x:1560,y:7,z:-1444})
  const screen=plan.find(q=>q.label==='光學實驗室'&&!q.face)
  assert.ok(screen.z> -1477.15&&screen.y-7-screen.w*272/1344>2.86)
  for(const q of plan.filter(q=>Math.abs(q.face)===Math.PI/2)){
    for(let i=-3;i<=3;i++)assert.ok(Math.abs(q.z-(-1444+i*10))>q.w/2+.2)
  }
})
