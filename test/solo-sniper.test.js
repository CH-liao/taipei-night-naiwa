import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Vector3,Scene,Mesh,BoxGeometry,MeshBasicMaterial} from 'three'
import {weapons,groups,scopePower,scopedRifle} from '../public/arsenal.js'
import {falloff} from '../public/balance.js'
import {traceScene,combatDistance} from '../public/rules.js'
import {followCamera} from '../public/camera.js'
import {lookControl} from '../public/look.js'
import {advanceScope,changeScope,syncScope} from '../public/wheel.js'
import {thermalLens} from '../public/thermal.js'

const original={6:172,17:208,18:145}
for(const weapon of groups[5]){
  test(weapon+' · reopening a sight clears both zoom and unfinished wheel motion',()=>{
    const me={weapon,hp:100},view={aim:true,thermal:true}
    syncScope(view,me)
    for(const dt of [2,.01]){
      for(let i=0;i<12;i++)changeScope(view,{deltaY:-100})
      advanceScope(view,dt)
      assert.ok(dt===2?view.scopeZoom===16:view.scopeTarget===16)
      const power=view.scopeZoom
      syncScope(view,me)
      assert.equal(view.scopeZoom,power)
      view.aim=false
      syncScope(view,me)
      view.aim=true
      syncScope(view,me)
      assert.equal(view.scopeZoom,2)
      assert.equal(view.scopeTarget,null)
      assert.equal(view.thermal,true)
    }
    changeScope(view,{deltaY:-100})
    advanceScope(view,.3)
    syncScope(view,{...me,weapon:groups[5].find(k=>k!==weapon)})
    assert.equal(view.scopeZoom,2)
  })
  test(weapon+' · locked and dragged scope travel preserves thermal angular sensitivity',()=>{
    const me={id:'p',hp:100,weapon,x:500,y:0,z:-840,yaw:0}
    const settings={sensitivity:4,hip:1,scope:.75,horizontal:1.2,vertical:.8,fov:70,firstPerson:true}
    const empty=new Map()
    for(const locked of [true,false])for(const thermal of [false,true]){
      const view={yaw:0,pitch:0,aim:true,settings,thermal}
      const look=lookControl(view,settings),follow=followCamera(new PerspectiveCamera(70,1.6,.035,1200))
      look.reset(locked?null:{clientX:0,clientY:0},0)
      let t=0
      for(const [power,travel] of [[2,1],[4,.794],[8,.630],[16,.5],[8,.630],[4,.794],[2,1]]){
        view.scopeZoom=power
        let rig
        for(let i=0;i<18;i++)rig=follow(me,me,view,empty,1/60,empty)
        const {yaw,pitch}=view
        t++
        look.mouse({movementX:1,movementY:-1,clientX:t,clientY:-t,buttons:2,timeStamp:t},locked,me,t)
        const focalRatio=Math.tan(70*Math.PI/360)/Math.tan(rig.fov*Math.PI/360)
        for(const [angle,axis] of [[yaw-view.yaw,1.2],[view.pitch-pitch,.8]]){
          const baseline=2*Math.tan(4*.00031*.75*axis)
          const floor=thermal?focalRatio*Math.tan(4*.00059*.3*axis)/baseline:0
          assert.ok(Math.abs(focalRatio*Math.tan(angle)/baseline-Math.max(travel,floor))<.001,power+'x')
        }
      }
    }
  })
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
    const empty=new Map()
    follow(me,me,view,empty,1/60,empty)
    const axis=camera.getWorldDirection(new Vector3())
    for(const direction of [-1,1]){
      for(let tick=1;tick<=13;tick++){
        changeScope(view,{deltaY:100*direction})
        for(let frame=0;frame<20;frame++){
          const before=scopePower(view)
          advanceScope(view,1/60)
          const zoom=scopePower(view)
          assert.ok((zoom-before)*direction<=0)
          const rig=follow(me,me,view,empty,1/60,empty)
          assert.ok(Math.abs(Math.tan(70*Math.PI/360)/Math.tan(rig.fov*Math.PI/360)-zoom)<1e-8)
          assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(axis)<1e-8)
        }
        const stops=Math.min(12,tick)
        const expected=direction<0?2*2**(stops/4):16/2**(stops/4)
        assert.ok(Math.abs(scopePower(view)-expected)<1e-8)
      }
    }
    changeScope(view,{deltaY:1,deltaMode:1},true)
    assert.ok(view.scopeTarget>2&&view.scopeTarget<2.5)
    assert.ok(!scopedRifle({...me,vehicle:'car'},view))
    assert.ok(!scopedRifle({...me,weapon:5},view))
    assert.ok(!scopedRifle(me,{...view,aim:false}))
  })
}

test('fast scroll has a bounded optical speed, equal timing across refresh rates and no overshoot',()=>{
  let reference
  for(const hz of [24,30,60,90,120,144]){
    const view={}
    for(let i=0;i<20;i++)changeScope(view,{deltaY:-100})
    assert.equal(scopePower(view),2)
    assert.equal(view.scopeTarget,16)
    for(let i=1;i<=hz;i++){
      const before=scopePower(view)
      advanceScope(view,1/hz)
      const zoom=scopePower(view)
      assert.ok(zoom>=before&&zoom<=16)
      assert.ok(Math.log(zoom/before)<=4.8/hz+1e-8)
      if(i===hz/2){
        reference??=zoom
        assert.ok(Math.abs(zoom-reference)<1e-8)
      }
    }
    assert.equal(scopePower(view),16)
    assert.equal(view.scopeTarget,null)
  }
})

test('trackpad micro adjustments, quick reversals and opening the scope while scrolling',()=>{
  const me={hp:100,weapon:17,x:500,y:0,z:-840,yaw:0}
  const view={aim:false,yaw:0,pitch:0,settings:{fov:60}}
  const empty=new Map(),follow=followCamera(new PerspectiveCamera(60,1.6,.035,1200))
  const frame=()=>follow(me,me,view,empty,1/60,empty)
  frame()
  view.aim=true
  changeScope(view,{deltaY:-3})
  assert.ok(view.scopeTarget>2&&view.scopeTarget<2.02)
  for(let i=0;i<24;i++){
    changeScope(view,{deltaY:-20})
    advanceScope(view,1/60)
    const rig=frame()
    if(i>=14)assert.ok(Math.abs(Math.tan(Math.PI/6)/Math.tan(rig.fov*Math.PI/360)-scopePower(view))<1e-8)
  }
  for(let i=0;i<10;i++)changeScope(view,{deltaY:-100})
  advanceScope(view,1/60)
  const before=scopePower(view)
  changeScope(view,{deltaY:100})
  advanceScope(view,1/60)
  assert.ok(scopePower(view)<before)
})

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
