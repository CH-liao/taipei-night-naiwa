import {test} from 'node:test'
import assert from 'node:assert/strict'
import {routeBearing} from '../public/navigation.js'

test('the up arrow points to the next waypoint in the displayed camera frame, including rear view',()=>{
  const pos={x:9.8,z:-7.7}
  for(const yaw of [0,Math.PI,1.6,-.7,13.8])for(const rear of [false,true])for(const seated of [false,true]){
    const look=yaw+(seated&&rear?Math.PI:0)
    for(const angle of [0,Math.PI/2,-Math.PI/2,Math.PI,.46]){
      const next={x:pos.x+5*Math.sin(look-angle),z:pos.z+5*Math.cos(look-angle)}
      const a=routeBearing({next},{pos,yaw,rear},seated)
      assert.ok(Math.cos(a-angle)>.9999999)
    }
  }
})
test('arriving or losing a route cannot leave a stale direction or spin over a marker',()=>{
  const pos={x:9,z:6},v={yaw:0,pos}
  for(const n of [null,{next:pos},{next:{x:9.04,z:5.98}},{unreachable:true,next:{x:9,z:8}}])assert.equal(routeBearing(n,v),null)
})
