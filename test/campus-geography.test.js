import test from 'node:test'
import assert from 'node:assert/strict'
import {colleges} from '../public/college-plan.js'
import {techHalls} from '../public/tech-campus.js'
import {campusTarget,athletics} from '../public/campus-targets.js'
import {regionRoads,decor} from '../public/world-regions.js'
import {ground,taipei101,district} from '../public/map.js'
import {scenic} from '../public/scenic-roads.js'
import {vehicleStats,moveBody} from '../public/rules.js'
import {blockedByWall} from '../public/driving.js'
import {route} from '../public/navigation.js'

test('NTU courtyard order, both sides of Royal Palm Boulevard and eastern grounds',()=>{
  const by=Object.fromEntries(colleges.map(b=>[b.code,b]))
  assert.equal(Object.keys(by).length,33)
  const east=(...ids)=>ids.slice(1).forEach((id,i)=>assert.ok(by[ids[i]].x<by[id].x,id))
  const south=(...ids)=>ids.slice(1).forEach((id,i)=>assert.ok(by[ids[i]].z<by[id].z,id))
  east('M1','M3','M5','M7','M9','M11')
  east('M21','M41','M50','M54','M61','M65')
  east('N42','N43','N75','N74','E11')
  east('N52','N53','E5','E6')
  south('N13','N11','M5','M50')
  south('M41','M42')
  south('M54','M55')
  south('E11','E5','E6','E3')
  assert.ok(by.N5.z+by.N5.d/2<athletics.z-athletics.d/2)
  for(const b of colleges){
    assert.deepEqual(campusTarget(b.x,b.z),b.door,b.code)
    assert.equal(district(b.x,b.z),'國立臺灣大學',b.code)
    assert.ok((b.door.z-b.z)*b.side>b.d/2,b.name)
    assert.ok(moveBody({...b.door,y:0},0,0,.42),b.name)
    for(const r of regionRoads)assert.ok(
      b.x+b.w/2<=r.x1-r.w/2||b.x-b.w/2>=r.x2+r.w/2||
      b.z+b.d/2<=r.z1-r.w/2||b.z-b.d/2>=r.z2+r.w/2,b.code)
  }
})

test('NTUST main axis, rear residence sequence and four east/west-facing halls',()=>{
  const by=Object.fromEntries(techHalls.map(b=>[b.id,b]))
  assert.ok(by.ib.x<by.ad.x&&by.ad.x<by.rb.x&&by.rb.x<by.t1.x)
  assert.ok(by.rb.z<by.lib.z&&by.lib.z<by.t4.z&&by.t4.z<by.e1.z)
  assert.ok(by.d2.x<by.d3.x&&by.d3.x<by.guest1.x&&by.guest1.x<by.d1.x)
  for(const [id,s] of Object.entries({ma:-1,t2:1,t1:-1,au:-1})){
    const b=by[id],art=decor.find(a=>a.kind==='campus'&&a.label===b.label&&a.cross)
    assert.equal(art.cross,s)
    assert.ok((b.u-b.x)*s>b.w/2)
    assert.equal(b.v,b.z)
    assert.equal(campusTarget(b.x,b.z).x,b.u)
  }
})

test('101 map pin stops outside the Xinyi podium and every curved lane admits a car',()=>{
  const p=route({x:0,z:0},taipei101).at(-1)
  assert.equal(district(taipei101.x,taipei101.z),'信義商圈')
  assert.equal(p.name,taipei101.name)
  assert.ok(p.z-taipei101.z>taipei101.width/2&&p.z-taipei101.z<16)
  assert.ok(moveBody({...p,y:0},0,0,.42))
  for(const road of scenic){
    for(let i=1;i<road.length;i++){
      const a=road[i-1],b=road[i],yaw=Math.atan2(b.x-a.x,b.z-a.z)
      for(let j=0;j<=7;j++){
        const x=a.x+(b.x-a.x)*j/7,z=a.z+(b.z-a.z)*j/7,y=ground(x,z)
        for(const kind of ['sport','sedan'])for(const reverse of [0,Math.PI])
          assert.ok(!blockedByWall({x,z,y,yaw:yaw+reverse,kind},vehicleStats[kind]),kind+' '+x+','+z)
      }
    }
  }
})
