import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {person} from '../public/people.js'
import {transferPlan,transferPose} from '../public/boarding.js'
import {roadSpecs} from '../public/rules.js'

const actor={id:'p1',hp:100,weapon:21,helmet:50,armor:100,age:0,action:'enter',pitch:0}
function pullScene(kind,yaw=0,side=1){
  const v={id:'v1',kind,x:0,y:0,z:0,yaw,speed:0,seats:['n1']}
  const edge=side*(roadSpecs[kind].w/2+.8)
  const foot={x:edge*Math.cos(yaw),y:0,z:-edge*Math.sin(yaw),yaw:yaw-side*Math.PI/2}
  const plan={...transferPlan(v,0,foot,false,0),duration:4.7/rate,victim:'n1',retreat:1.55}
  const model=person(actor)
  const part=name=>model.getObjectByName(name)
  function sample(u){
    const time=(.95+1.8*u)/rate
    const frame=transferPose(plan,v,time)
    model.position.copy(frame)
    model.rotation.y=frame.yaw
    model.userData.update({...actor,...frame,transfer:plan,transferPose:frame},time,1/60)
    model.updateMatrixWorld(true)
    return frame
  }
  return {model,part,sample}
}
const at=node=>node.getWorldPosition(new Vector3())
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)

test('both hands follow the departing driver on rotated vehicles without changing bone lengths',()=>{
  for(const [kind,yaw,side] of [['sedan',0],['taxi',.87],['sport',-2.29],['suv',1.54],['semi',-1.5],['bike',2.03,-1]]){
    const {model,part,sample}=pullScene(kind,yaw,side)
    const hands=[part('leftFist'),part('rightFist')]
    let last
    for(let j=0;j<=100;j++){
      const frame=sample(j/100)
      const points=hands.map(at)
      for(const [i,hand] of hands.entries()){
        const elbow=at(hand.parent)
        close(elbow.distanceTo(points[i]),.288)
        close(elbow.distanceTo(at(hand.parent.parent)),.294)
        if(last)assert.ok(points[i].distanceTo(last[i])<.191,kind+' wrist jump at '+j)
      }
      if(j>=24&&j<=67){
        const centre=points[0].clone().lerp(points[1],.5)
        const miss=centre.distanceTo(frame.pullTarget)
        assert.ok(miss<(kind==='bike'?.13:.048),kind+' off target at '+j+' by '+miss)
        assert.ok(points[0].distanceTo(points[1])>.195)
        assert.equal(part('held').visible,false)
      }
      for(const leg of ['left','right']){
        const foot=at(part(leg+'Foot')),knee=part(leg+'Knee')
        close(at(knee).distanceTo(at(knee.parent)),.384)
        close(at(knee).distanceTo(foot),.358)
        assert.ok(foot.y>.079,kind+' foot through road')
      }
      last=points
    }
    model.userData.dispose()
  }
})

test('the player bends in, plants a foot, pulls back and releases the grip before boarding',()=>{
  const {model,part,sample}=pullScene('sedan')
  const local=name=>model.worldToLocal(at(part(name)))
  sample(0)
  const start=local('leftFist')
  const thumb=part('leftFist').getObjectByName('ox-thumb')
  const rest=thumb.rotation.x
  sample(.26)
  const reach=local('head').z
  assert.ok(thumb.rotation.x<rest-.3)
  assert.ok(reach>.263)
  assert.ok(local('leftFist').z>start.z+.29)
  sample(.46)
  assert.ok(Math.abs(local('leftFoot').y-local('rightFoot').y)>.053)
  sample(.79)
  assert.ok(local('head').z<reach-.35)
  close(thumb.rotation.x,rest)
  sample(1)
  assert.ok(local('leftFist').distanceTo(start)<.003)
  model.userData.dispose()
})
