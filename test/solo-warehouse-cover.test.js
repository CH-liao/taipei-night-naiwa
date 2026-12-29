import test from 'node:test'
import assert from 'node:assert/strict'
import {shelter} from '../tools/smooth-replay.js'
import {moveBody,traceWall} from '../public/rules.js'
test('warehouse replay starts behind an opaque jamb and exits through a clear aisle',()=>{
  const frame=shelter()
  for(let cut=0;cut<4;cut++){
    let seen=false
    for(let i=0;i<75;i++){
      const time=i/30
      const {state,me}=frame(cut*2500+time*1000,{},{id:'solo'},{},{})
      const target=state.players.get('p9951')
      for(const actor of [me,target])assert.ok(moveBody(actor,0,0,.34,1.83))
      const dx=target.x-me.x,dz=target.z-me.z,d=Math.hypot(dx,dz)
      const visible=traceWall({...me,y:1.48},{x:dx/d,y:0,z:dz/d})>d
      if(time<1.15)assert.equal(visible,false)
      if(time>1.45||seen)assert.equal(visible,true)
      seen=visible
    }
  }
})
