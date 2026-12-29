import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster} from 'three'
import {person} from '../public/people.js'
import {makeCar} from '../public/cars.js'
import {transferPlan,transferPose} from '../public/boarding.js'
import {fleetSpecs} from '../public/rules.js'

const driver={id:'p1',hp:100,weapon:6,helmet:50,pitch:0,age:0}
const joints=['leftFist','rightFist','leftFoot','rightFoot','head','leftKnee','rightKnee']

test('low cockpit palms brace against the actual car while the weight stays on a planted shoe',t=>{
  let gap=0,slip=0,maximumStep=0,cases=0
  for(const kind of ['f1','gt1','dragster','hovercar','skycar','buggy']){
    const car=makeCar(kind,3),w=fleetSpecs[kind]
    for(let seat=0;seat<w.seats;seat++)for(const side of [1,-1])for(const out of [false,true]){
      const actor=person(driver),label=[kind,seat,side,out].join(' ')
      const v={x:0,y:0,z:0,yaw:0,id:'v1',kind,hp:w.hp,speed:0,lateral:0,steer:0,rpm:0,seats:[]}
      const foot={x:side*(w.w/2+1.25),y:0,z:w.seatZ,yaw:-side*Math.PI/2}
      const plan=transferPlan(v,seat,foot,out,0)
      const at=(s,sole=false)=>actor.getObjectByName(s).localToWorld(new Vector3(0,sole?-.5:0,0))
      let prev,planted
      for(let i=0;i<=200;i++){
        const time=i/200*plan.duration,q=transferPose(plan,v,time),a=q.access
        v.boarding=q
        car.userData.update(v,time,1/60,3)
        car.updateMatrixWorld(true)
        actor.position.copy(q)
        actor.rotation.y=q.yaw
        actor.userData.update({...driver,...q,action:out?'exit':'enter',transfer:plan,transferPose:q},time,1/60)
        actor.updateMatrixWorld(true)
        const nodes=joints.map(x=>at(x))
        if(prev)nodes.forEach((joint,l)=>{
          const d=joint.distanceTo(prev[l])
          maximumStep=Math.max(maximumStep,d)
          assert.ok(d<.19,label+' '+joints[l]+' moved '+d+' at '+i)
        })
        prev=nodes
        for(const name of ['leftSole','rightSole'])assert.ok(at(name,true).y>-.002,label+' below road at '+i)
        if(q.phase>=.51&&q.phase<=.65){
          const pelvis=actor.getObjectByName('leftKnee').parent.getWorldPosition(new Vector3())
          assert.ok(pelvis.y>.32,label+' sank through sill at '+i)
          assert.ok(Math.max(nodes[0].y,nodes[1].y)<nodes[4].y+.085,label+' reaching overhead at '+i)
        }
        if(q.phase<.27||q.phase>.4)continue
        const support=['f1','skycar','dragster'].includes(kind)?side:-side
        const shoe=at(support>0?'rightSole':'leftSole',true)
        planted??=shoe
        slip=Math.max(slip,shoe.distanceTo(planted))
        assert.ok(shoe.y<.012&&shoe.distanceTo(planted)<.022,label+' support foot at '+i)
        for(const [j,m]of [a.low.back,a.low.front].entries()){
          const ray=new Raycaster(new Vector3(1.6*side,m[1],m[2]+a.z),new Vector3(-side,0,0),0,1.6)
          const hit=ray.intersectObject(car.getObjectByName('coachwork'),false)[0]
          const hand=nodes[side>0?j:1-j]
          assert.ok(hit&&hit.point.distanceTo(hand)<.035,label+' missed frame at '+i)
          gap=Math.max(gap,hit.point.distanceTo(hand))
        }
      }
      assert.ok(planted)
      cases++
      actor.userData.dispose()
    }
    car.userData.dispose?.()
  }
  assert.equal(cases,36)
  t.diagnostic(JSON.stringify({cases,gap,slip,maximumStep}))
})
