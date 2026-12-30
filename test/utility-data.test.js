import test from 'node:test'
import assert from 'node:assert/strict'
import {newRoad} from '../public/utility-data.js'

test('All utility vehicles expose distinct road specs and compatible axle and seat frames',()=>{
  const rows=Object.values(newRoad)
  assert.equal(rows.length,21)
  for(const field of ['name','ability','mass'])assert.equal(new Set(rows.map(s=>s[field])).size,rows.length)
  for(const [id,s] of Object.entries(newRoad)){
    for(const n of [s.w,s.d,s.roof,s.belt,s.seats,s.price,s.hp,s.mass,s.speed,s.accel,s.brake,s.turn,s.clearance])
      assert.ok(Number.isFinite(n)&&n>0,id)
    assert.deepEqual(s.seatOffsets[0],[s.seatX,s.seatY,s.seatZ])
    assert.equal(s.seatOffsets.length,s.seats)
    assert.deepEqual(new Set(s.seatOffsets.map(String)).size,s.seats)
    for(const [x,y,z] of s.seatOffsets){
      assert.ok(Math.abs(x)+.18<s.w/2&&Math.abs(z)+.18<s.d/2&&y>0,id)
      if(!s.bike)assert.ok(y+1.06<s.roof,id+' eye height')
    }
    assert.equal(s.axles.length,s.bike?2:['apc','salvo'].includes(id)?8:4)
    assert.ok(s.axles[0][2]>s.axles[1][2])
    for(const [x,r,z,t] of s.axles){
      assert.ok(Math.abs(x)+t/2<=s.w/2+.01&&Math.abs(z)+r<=s.d/2+.01&&r>0&&t>0,id)
    }
  }
})

import {scoopPoint,trailerPose} from '../public/utility-kinematics.js'
test('Bucket endpoint and trailer hitch follow the carrier heading and articulated joints',()=>{
  const v={x:22,y:0,z:8,yaw:0}
  const p=scoopPoint(v),q=scoopPoint({...v,turret:Math.PI/2})
  assert.ok(p.y>0&&p.y<.15)
  assert.ok(Math.abs(q.x-v.x-(p.z-v.z))<1e-6)
  assert.ok(Math.abs(q.z-v.z+(p.x-v.x))<1e-6)
  assert.ok(scoopPoint({...v,boom:.32}).y>p.y+.5)
  assert.ok(scoopPoint({...v,elbow:.6}).z>p.z+.4)
  assert.ok(scoopPoint({...v,bucket:.36}).z<p.z)
  const t=trailerPose({...v,hitch:Math.PI/2})
  assert.equal(t.z,v.z+newRoad.semi.trailer.pin)
  assert.equal(t.x,v.x+newRoad.semi.trailer.z)
})
