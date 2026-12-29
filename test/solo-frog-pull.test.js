import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {makeFrog} from '../public/frog.js'
import {driverPose} from '../public/boarding.js'
import {frogPose,frogParts,torsoPoint} from '../public/shape.js'
import {roadSpecs} from '../public/rules.js'

const east=1,west=-1
function sample(kind,pull,side=east){
  const car={kind,x:0,y:0,z:0,yaw:0}
  const dragPose=driverPose({side,start:0,retreat:1.55},car,(.95+pull*1.8)/rate)
  const aboard=pull<.76
  return {id:'n1',role:kind==='bike'?'rider':'driver',hp:100,variant:2,
    vehicle:aboard?'v1':null,kind:aboard?kind:null,seat:aboard?0:null,
    action:aboard?'drive':'surprise',age:aboard?1:0,dragPose}
}

test('Driver releases the near grip first, ducks through the opening and catches balance on alternate feet',()=>{
  for(const side of [west,east]){
    const pose=t=>frogPose(sample('sedan',t,side))
    const lead=side===east?1:0,other=1-lead
    const start=sample('sedan',0,side),end=sample('sedan',1,side)
    assert.deepEqual(pose(0),frogPose({...start,dragPose:null}))
    assert.ok(pose(.16).sides[lead].grip<pose(.16).sides[other].grip)
    const drawn=pose(.47)
    assert.ok(drawn.lean>.29&&drawn.tilt*side<-.15&&drawn.turn*side>.35)
    assert.ok(drawn.surprise>.2&&drawn.scared===1)
    for(const arm of drawn.sides){
      assert.equal(arm.grip,0)
      assert.ok(arm.palm[1]>arm.elbow[1]+.16)
    }
    const first=pose(.79),second=pose(.91)
    assert.ok(first.sides[lead].foot[1]<first.sides[other].foot[1]-.04)
    assert.ok(second.sides[other].foot[1]<second.sides[lead].foot[1]-.04)
    assert.deepEqual(pose(1),frogPose({...end,dragPose:null}))
  }
})

test('Server and renderer match at both detail levels through the seat release, even without the vehicle field',()=>{
  for(const kind of ['sedan','apex','gt1','bike','bus','semi']){
    const role=kind==='bike'?'rider':'driver'
    const model=makeFrog(role,2),skeleton=model.children[0].skeleton
    const joint=name=>skeleton.getBoneByName(name).getWorldPosition(new Vector3())
    for(const distance of [3,60]){
      model.userData.resetPose()
      let previous
      for(let tick=0;tick<=100;tick++){
        const t=tick/100,s=sample(kind,t)
        const {dragPose,...state}=s
        const server={...state,_:{dragPose}}
        const p=frogPose(server)
        assert.deepEqual(p,frogPose(s))
        model.userData.update(s,(.95+1.8*t)/rate,.018,distance)
        model.updateMatrixWorld(true)
        const head=skeleton.getBoneByName('head').localToWorld(new Vector3(0,1.313,.05))
        const bound=frogParts(server)[0]
        assert.ok(head.distanceTo(bound)<1e-6,kind+' head '+t)
        if(previous)assert.ok(head.distanceTo(previous)<.14,kind+' discontinuity at '+t)
        previous=head
        for(const limb of p.sides){
          const hand=joint('hand'+limb.side),shoe=joint('foot'+limb.side)
          assert.ok(hand.distanceTo(new Vector3(...torsoPoint(p,limb.palm)))<1e-6)
          assert.ok(shoe.distanceTo(new Vector3(...limb.foot))<1e-6)
          assert.ok(shoe.y+dragPose.y>=.044,kind+' foot '+t)
        }
      }
    }
    model.userData.dispose()
  }
})

test('Low-roof drivers tuck the uphill arm and cap below the header until clear',()=>{
  for(const kind of ['apex','sport','gt','nova','viper']){
    const {w,roof}=roadSpecs[kind]
    for(let j=0;j<=75;j++){
      const s=sample(kind,j/100),d=s.dragPose
      for(const b of frogParts(s)){
        if(b.part!=='head'&&b.part!=='arm')continue
        const x=d.x+Math.cos(d.yaw)*b.x+Math.sin(d.yaw)*b.z
        if(Math.abs(x)-b.rx>w*.42)continue
        assert.ok(b.y+b.ry+d.y<=roof-.05,kind+' '+b.part+' '+j)
      }
    }
  }
})

test('A dead driver uses the fall animation even when a drag marker is still present',()=>{
  const s={...sample('sedan',.88),hp:0,action:'dead',age:.3}
  assert.deepEqual(frogPose(s),frogPose({...s,dragPose:null}))
  assert.ok(frogPose(s).fall>.4)
})
