import test from 'node:test'
import assert from 'node:assert/strict'
import {campusWalks,techCourts,techPlazas,track} from '../public/campus.js'
import {techPOIs} from '../public/tech-campus.js'
import {movePlayer} from '../public/locomotion.js'
import {ground} from '../public/map.js'
import {moveBody,traceWall} from '../public/rules.js'
import {decor} from '../public/world-regions.js'

function clear(x,z){
  const p={x,z,y:ground(x,z,0)}
  assert.equal(p.y,0)
  assert.ok(moveBody(p,0,0,.42,1.83),JSON.stringify({x,z}))
}
function walk(x,z,dz,frames){
  const a={x,z,y:0,vy:0,hp:100,stamina:100}
  for(let j=0;j<frames;j++){
    const y=a.y
    movePlayer(a,{z:dz},1/30,[],[],{})
    assert.ok(Math.abs(a.y-y)<.21,JSON.stringify(a))
  }
  return a
}

test('the 100 by 40 metre oval runs east to west and both joggers stay in lane through the bends',()=>{
  const field=techPlazas.find(o=>o.id==='field')
  assert.deepEqual([field.x,field.z,field.w,field.d],[187,653,100,40])
  assert.deepEqual([track.x,track.z,track.r,track.straight],[187,653,20,60])
  const laps=campusWalks.filter(o=>o.tag==='ntust'&&o.action==='jog')
  assert.equal(laps.length,2)
  const radii=new Set()
  for(const {walk} of laps){
    const radius=Math.abs(walk[0].z-653)
    radii.add(radius)
    assert.equal(Math.min(...walk.map(p=>p.x)),157-radius)
    assert.equal(Math.max(...walk.map(p=>p.x)),217+radius)
    for(const [i,a] of walk.entries()){
      const b=walk[(i+1)%walk.length],dx=b.x-a.x,dz=b.z-a.z
      const n=Math.ceil(Math.hypot(dx,dz)*4)
      for(let j=0;j<n;j++){
        const x=a.x+dx*j/n,z=a.z+dz*j/n
        const r=Math.hypot(Math.max(0,Math.abs(x-187)-30),z-653)
        assert.ok(Math.abs(r-radius)<.1)
        clear(x,z)
      }
    }
  }
  assert.deepEqual(radii,new Set([15,18]))
})

test('the rostrum faces the track with six climbable steps to a 1.2 metre platform',()=>{
  const stage=techPlazas.find(o=>o.id==='rostrum')
  assert.deepEqual([stage.x,stage.z,stage.w,stage.d],[187,676,16,4])
  for(const x of [180.5,187,193.5]){
    for(let i=0;i<6;i++){
      const z=674.25+i*.5,h=.2*(i+1)
      assert.ok(Math.abs(ground(x,z,0)-h)<.001)
      assert.ok(Math.abs(traceWall({x,z,y:3},{x:0,z:0,y:-1})-(3-h))<.001)
    }
    const a=walk(x,673,1,32)
    assert.ok(a.z>677.5&&Math.abs(a.y-1.2)<.001)
    for(let i=0;i<34;i++)movePlayer(a,{z:-1},1/30,[],[],{})
    assert.ok(a.z<673&&a.y===0)
  }
})

test('tennis and basketball entrances are reachable from both cross paths',()=>{
  const courts=techCourts.filter(o=>o.id!=='volleyball')
  assert.equal(courts.length,4)
  for(const {id,x,z,w,d} of courts){
    assert.equal(z,695)
    assert.ok(x-w/2>=137&&x+w/2<=237&&z-d/2>=680&&z+d/2<=710)
    for(const s of [-1,1]){
      const start=s>0?680:711.5
      const a=walk(x+(id==='basketball'?2:0),start,s,76)
      assert.ok((a.z-start)*s>11&&a.y===0,JSON.stringify(a))
    }
  }
  for(const z of [680,711.5])for(let x=138;x<=239;x+=.5)clear(x,z)
  for(const o of techPOIs.filter(o=>['field','rostrum','tennis','basketball','volleyball','pool'].includes(o.id)))clear(o.x,o.z)
})

test('the 50 metre pool has eight lanes, a submerged floor and a clear rear promenade',()=>{
  const pool=decor.find(o=>o.tech&&o.part==='pool')
  assert.deepEqual([pool.x,pool.z,pool.w,pool.d,pool.lanes],[234,793,50,20,8])
  for(const x of [209.01,234,258.99]){
    const y=1-traceWall({x,y:1,z:793},{x:0,y:-1,z:0})
    assert.ok(Math.abs(y-.008)<.001)
    assert.ok(Math.abs(pool.surface-y-.441)<.001)
  }
  for(let z=807.5;z<817;z++)for(let x=201.5;x<267;x++)clear(x,z)
  for(let x=261;x<=288;x+=.25)clear(x,793)
})
