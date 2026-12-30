import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../sim.js'
import {transferPlan,transferPose} from '../public/boarding.js'
import {person} from '../public/people.js'
import {fleetSpecs,seatPose} from '../public/rules.js'
import {stepSeconds,wireNumber} from '../public/sync.js'

const degrees=180/Math.PI
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
function delivery(kind){
  const w=new World(),p=w.add('solo','試駕')
  const v=w.act(p.id,'callCraft',kind)
  const {x,y,z}=w.events.findLast(e=>e.type==='craftDelivery')
  Object.assign(p,{x,y,z,yaw:Math.atan2(v.x-x,v.z-z)})
  return {w,p,v}
}

test('Songshan VTOL exit · heading, hands and soles stay continuous through the reverse turn',t=>{
  const {w,p,v}=delivery('vtol')
  w.act(p.id,'enter')
  for(let i=0;p.transfer&&i<240;i++)w.step(stepSeconds)
  assert.equal(p.vehicle,v.id)
  w.act(p.id,'enter')
  const plan=p.transfer
  assert.ok(plan.out&&plan.side===1&&plan.lead)
  assert.ok(Math.hypot(plan.foot.x-300,plan.foot.z+790.48)<.001)
  assert.ok(Math.abs(plan.duration*rate-3.2-plan.lead.seconds*rate)<.0001)
  assert.ok(plan.duration>4&&plan.duration<4.2)
  assert.ok(plan.lead.points.some(([x])=>x>fleetSpecs.vtol.w/2+.7))
  const driver={id:p.id,hp:100,helmet:50,weapon:6,action:'exit',pitch:0,age:0,vehicle:v.id,kind:v.kind,seat:0}
  for(const hz of [30,60,120])for(const even of [true,false]){
    const frames=Math.ceil(plan.duration*hz),dt=even?plan.duration/frames:1/hz
    const actor=person(driver)
    const joints=['leftFist','rightFist','leftSole','rightSole'].map(name=>actor.getObjectByName(name))
    const last=joints.map(()=>new Vector3()),point=new Vector3()
    let prev,yaw=0,hand=0,sole=0
    try{
      for(let i=0;i<=frames;i++){
        const now=plan.start+Math.min(plan.duration,i*dt)
        const pose=transferPose(plan,v,now)
        actor.position.copy(pose)
        actor.rotation.y=pose.yaw
        actor.userData.update({...driver,...pose,transfer:plan,transferPose:pose},now,dt)
        actor.updateMatrixWorld(true)
        if(prev)yaw=Math.max(yaw,Math.abs(pose.yaw-prev.yaw)*degrees)
        for(const [j,node] of joints.entries()){
          node.getWorldPosition(point)
          if(prev){
            const step=point.distanceTo(last[j])
            if(j<2)hand=Math.max(hand,step)
            else sole=Math.max(sole,step)
          }
          last[j].copy(point)
        }
        prev=pose
      }
    }finally{actor.userData.dispose()}
    t.diagnostic(JSON.stringify({hz,even,yaw,hand,sole}))
    assert.ok(yaw<600*rate/hz&&hand<9*rate/hz&&sole<11*rate/hz)
    assert.ok(angle(prev.yaw,plan.foot.yaw)<1e-6)
    assert.ok(Math.hypot(prev.x-plan.foot.x,prev.z-plan.foot.z)<1e-6)
  }
})

test('delivery walks and bumper detours keep a continuous turn when sampled out of order or rounded on the wire',()=>{
  const seen=new Set(),copy=x=>JSON.parse(JSON.stringify(x,wireNumber))
  function inspect(plan,v){
    const walk=plan.lead??plan.route
    if(!walk)return
    seen.add((plan.lead?'lead':'route')+(plan.out?'Out':'In'))
    const rounded=copy(plan),car=copy({kind:v.kind,x:v.x,y:v.y,z:v.z,yaw:v.yaw})
    // Sample from the marker towards the door for both legs. Exit
    // samples therefore seek backwards through the server clock.
    const scale=plan.kind==='stealth'?.7:plan.kind==='hive'&&!plan.out?1/1.3:1
    const at=(a,b,d)=>transferPose(a,b,a.start+(a.out?a.duration-d*scale:d*scale))
    let prev=at(plan,v,0)
    const count=Math.ceil(120*walk.seconds)
    for(let i=1;i<=count+1;i++){
      const d=i*walk.seconds/count
      const pose=at(plan,v,d),client=at(rounded,car,d)
      const note=plan.kind+'#'+plan.seat+' exit='+plan.out+' t='+d
      assert.ok(Math.abs(pose.yaw-prev.yaw)*degrees<6,note)
      assert.ok(angle(pose.yaw,client.yaw)*degrees<1,note)
      if(pose.routeYaw!=null&&prev.routeYaw!=null)
        assert.ok(Math.abs(pose.routeYaw-prev.routeYaw)*degrees<4,note)
      prev=pose
    }
  }
  for(const [kind,spec] of Object.entries(fleetSpecs)){
    const {p,v}=delivery(kind)
    const parked={id:v.id,kind,x:0,y:0,z:144,yaw:0}
    for(let seat=0;seat<spec.seats;seat++)for(const out of [false,true]){
      inspect(transferPlan(v,seat,p,out,0),v)
      for(const side of [-1,1]){
        const foot={x:side*Math.min(3.8,spec.w/2+1.25),y:0,z:seatPose(parked,seat).z,yaw:-side*Math.PI/2}
        inspect(transferPlan(parked,seat,foot,out,0),parked)
      }
    }
  }
  // At the fore/aft position of the lift the first two waypoints
  // coincide. Leaving on either side needs an exact half-turn even
  // when the viewer receives a rounded orientation and path.
  for(const yaw of [0,-1.907,Math.PI,-Math.PI])for(const side of [-1,1]){
    const v={id:'jet',kind:'vtol',x:0,y:0,z:144,yaw}
    const c=Math.cos(yaw),s=Math.sin(yaw),x=side*4.48,z=1.58
    const foot={x:x*c+z*s,y:0,z:v.z+z*c-x*s,yaw:yaw-side*Math.PI/2}
    const plan=transferPlan(v,0,foot,true,0)
    assert.ok(plan.lead)
    inspect(plan,v)
  }
  assert.deepEqual([...seen].sort(),['leadIn','leadOut','routeIn','routeOut'])
})
