import test from 'node:test'
import assert from 'node:assert/strict'
import {frogCostume,makeFrog} from '../public/frog.js'

test('a warmed market skeleton inherits neither preview pose nor blink phase',()=>{
  for (const [role,seed,variant] of [['ped',36,41],['ped',12,21],['vendor',0,8]]) {
    assert.equal(frogCostume(role,seed),frogCostume(role,variant))
    const pooled=makeFrog(role,seed),fresh=makeFrog(role,variant)
    pooled.userData.update({role,variant:seed,action:'idle',hp:100},0,0,1)
    pooled.userData.resetPose()
    const s={role,variant,id:'n77',hp:100,action:'idle',yaw:.2,age:.3,gaze:.4}
    const [a,b]=[pooled,fresh].map(m=>m.children[0])
    assert.notEqual(a.skeleton,b.skeleton)
    for(const [t,d] of [[.02,19],[.5,8],[.7,26]]){
      for(const m of [pooled,fresh]){
        m.userData.update(s,t,1/60,d)
        m.updateMatrixWorld(true)
      }
      assert.equal(a.geometry,b.geometry)
      assert.equal(a.castShadow,b.castShadow)
      assert.deepEqual(a.skeleton.bones.map(x=>x.matrixWorld.elements),b.skeleton.bones.map(x=>x.matrixWorld.elements))
    }
    pooled.userData.dispose()
    fresh.userData.dispose()
  }
})
