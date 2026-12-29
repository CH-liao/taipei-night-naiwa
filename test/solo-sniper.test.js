import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Vector3,Scene,Mesh,BoxGeometry,MeshBasicMaterial} from 'three'
import {weapons,groups,scopePower,scopedRifle} from '../public/arsenal.js'
import {falloff} from '../public/balance.js'
import {traceScene,combatDistance} from '../public/rules.js'
import {followCamera} from '../public/camera.js'
import {wheelSteps,changeScope} from '../public/wheel.js'
import {thermalLens} from '../public/thermal.js'

const original={6:172,17:208,18:145}
for(const weapon of groups[5]){
  test(weapon+' · fivefold range reaches distant actors but stops at a closer hull',()=>{
    const range=original[weapon]*5
    assert.equal(weapons[weapon].range,range)
    assert.ok(falloff(weapon,range)>.8)
    assert.equal(falloff(weapon,range+.01),0)
    // Elevate the fixture above all static buildings to isolate range.
    const p={id:'p',weapon,x:-520,y:170,z:0,hp:100,yaw:Math.PI/2}
    const target={...p,id:'target',x:p.x+range-1,action:'idle',pitch:0}
    const eye={...p,y:p.y+1.1},dir={x:1,y:0,z:0}
    const hit=(cars=[])=>traceScene(p,eye,dir,range,cars,[target])
    assert.equal(hit().target,target)
    const car={kind:'suv',x:p.x+400,y:p.y,z:0,yaw:0,hp:100,seats:[]}
    assert.equal(hit([car]).target,car)
    target.x+=2
    assert.equal(hit().target,undefined)
    assert.ok(combatDistance(p,p,eye,'low',true)>range)
  })
  test(weapon+' · zoom changes optical size without moving the central ray',()=>{
    const me={weapon,id:'p',hp:100,x:500,y:0,z:-840,yaw:0}
    const camera=new PerspectiveCamera(60,1.6,.035,1200),follow=followCamera(camera)
    const view={yaw:0,pitch:-.04,aim:true,settings:{fov:70,firstPerson:true}}
    const wheel=wheelSteps(),empty=new Map()
    let t=0,axis
    assert.ok(scopedRifle(me,view))
    for(const [dy,expected] of [[0,2],[-100,4],[-100,8],[-100,16],[-100,16],[100,8],[100,4],[100,2],[100,2]]){
      changeScope(view,wheel({timeStamp:t+=100,deltaY:dy}))
      assert.equal(scopePower(view),expected)
      let rig
      for(let i=0;i<18;i++)rig=follow(me,me,view,empty,1/60,empty)
      assert.ok(Math.abs(Math.tan(70*Math.PI/360)/Math.tan(rig.fov*Math.PI/360)-expected)<1e-8)
      axis??=camera.getWorldDirection(new Vector3())
      assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(axis)<1e-8)
    }
    changeScope(view,1,true)
    assert.equal(scopePower(view),4)
    assert.ok(!scopedRifle({...me,vehicle:'car'},view))
    assert.ok(!scopedRifle({...me,weapon:5},view))
    assert.ok(!scopedRifle(me,{...view,aim:false}))
  })
}

test('thermal pass preserves depth, only redraws selected meshes, then restores regular rendering',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  const person=new Mesh(new BoxGeometry(),new MeshBasicMaterial()),wall=new Mesh()
  scene.add(person,wall)
  const renderer={
    autoClear:true,getDrawingBufferSize:s=>s.set(320,180),copyFramebufferToTexture(){},
    render(object){
      assert.equal(this.autoClear,false)
      if(object!==scene)return
      assert.ok(camera.layers.test(person.layers))
      assert.ok(!camera.layers.test(wall.layers))
      assert.ok(scene.overrideMaterial.depthTest)
      assert.ok(!scene.overrideMaterial.depthWrite)
      throw Error('interrupted')
    }
  }
  assert.throws(()=>thermalLens()(renderer,scene,camera,[person]),/interrupted/)
  assert.equal(renderer.autoClear,true)
  assert.equal(person.layers.mask,1)
  assert.equal(camera.layers.mask,1)
  assert.equal(scene.overrideMaterial,null)
})
