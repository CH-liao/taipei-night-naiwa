import test from 'node:test'
import assert from 'node:assert/strict'
import {campusPOIs,campusWalks,campusLabels,schools,track} from '../public/campus.js'
import {drawCampus} from '../public/campus-art.js'
import {ground,walls} from '../public/map.js'
import {movePlayer} from '../public/locomotion.js'
import {blockedByWall} from '../public/driving.js'
import {decor,regionAt,solids} from '../public/world-regions.js'
import {moveBody,traceWall,roadSpecs} from '../public/rules.js'
import {route} from '../public/navigation.js'

function clear(points,kind){
  let y=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    const dx=b.x-a.x,dz=b.z-a.z,yaw=Math.atan2(dx,dz),n=Math.max(1,Math.ceil(Math.hypot(dx,dz)*3))
    for(let j=0;j<=n;j++){
      const x=a.x+dx*j/n,z=a.z+dz*j/n,prev=y
      y=ground(x,z,y)
      const v={x,y,z,kind,yaw}
      assert.ok(Math.abs(y-prev)<.29&&moveBody(v,0,0,.42)&&(!kind||!blockedByWall(v,roadSpecs[kind])),JSON.stringify(v))
    }
  }
}
test('the campus entrances and facilities have accessible routes in both directions',()=>{
  const home={x:16,y:0,z:-8}
  for(const p of campusPOIs){
    assert.ok(['ntu','ntust'].includes(regionAt(p.x,p.z).tag),p.name)
    for(const [a,b] of [[p,home],[home,p]]){
      const path=route(a,b)
      assert.ok(path.length>1,p.name)
      assert.equal(path.at(-1).x,b.x)
      assert.equal(path.at(-1).z,b.z)
      clear(path)
    }
  }
  for(const p of campusWalks)clear([...p.walk,p.walk[0]])
  for(const b of solids)if(b.campus)assert.ok(walls.includes(b))
})

test('the cross-campus bridge carries bikes above the boulevard, never lifting passing traffic',()=>{
  const a={x:72,z:570},b={x:72,z:678}
  for(const kind of ['bike','superbike','dirtbike']){
    clear([a,b,a],kind)
    clear([{x:46,z:624},{x:94,z:624}],kind)
  }
  assert.equal(ground(72,624,0),0)
  assert.equal(ground(72,624,6),6)
  assert.ok(Math.abs(traceWall({x:72,y:8,z:624},{x:0,y:-1,z:0})-2)<.001)
  assert.ok(Math.abs(traceWall({x:72,y:1,z:624},{x:0,y:1,z:0})-4.32)<.001)
})

test('actual player locomotion reaches the library, pavilion and both bridge ends',()=>{
  for(const [x,z,dx,dz,length,height] of [
    [189,516,1,0,15,1.92],[50,489,0,-1,23,.24],
    [72,570,0,1,108,0],[72,678,0,-1,108,0],[194,742,0,1,6.7,1.2]
  ]){
    const p={x,z,y:0,vy:0,hp:100,stamina:100}
    for(let j=0;j<1000&&Math.hypot(p.x-x,p.z-z)<length;j++){
      const prev=p.y
      movePlayer(p,{x:dx,z:dz},1/30,[],[],{})
      assert.ok(Math.abs(p.y-prev)<.3,JSON.stringify(p))
    }
    assert.ok(Math.hypot(p.x-x,p.z-z)>=length,JSON.stringify(p))
    assert.ok(Math.abs(p.y-height)<.02,JSON.stringify(p))
  }
  assert.equal(ground(28,462),-.35)
  assert.equal(traceWall({x:track.x,y:1,z:track.z},{x:0,y:1,z:0}),Infinity)
})

test('campus art batches all signs and uses finite geometry',()=>{
  const names=new Set()
  function shape(...values){assert.ok(values.flat().every(Number.isFinite))}
  const kit={bays:{panel:shape,glass:shape},box:shape,round:shape,tri:shape,quad:shape,
    light:shape,incline:shape,arc:shape,moving:shape,
    panel(x,y,z,w,h,label,yaw){shape(x,y,z,w,h,yaw);names.add(label)}}
  for(const o of decor)if(o.kind==='campus')drawCampus(o,kit)
  assert.deepEqual(names,new Set(campusLabels))
  assert.ok(names.has(schools.ai))
})
