import {Raycaster,Vector3} from 'three'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {fleetSpecs,seatSide} from '../public/rules.js'
import {transferPlan,transferPose,doorRemaining} from '../public/boarding.js'
import {accessAt} from '../public/boarding-access.js'
import assert from 'node:assert/strict'
import test from 'node:test'
test('cab doors and armoured hatches use the bodywork, a planted sole and continuous entry and exit without ladders',()=>{
for(const kind of ['b2','salvo','mammoth','apc','tank','military','excavator','semi','firetruck','ambulance','bus','amphibian'])for(let seat=0;seat<fleetSpecs[kind].seats;seat++){
  const side=seatSide(kind,seat),driver={id:'solo',hp:100,age:0,pitch:0,weapon:6,helmet:50}
  const v={kind,id:'v',x:0,y:0,z:0,yaw:0,hp:fleetSpecs[kind].hp,grounded:true,speed:0,seats:[],mode:false,deploy:0,spin:0,steer:0,lateral:0,vy:0,rpm:0,pitch:0,bank:0,turret:0,elevation:0}
  const model=makeCar(kind,3),actor=person(driver),feet=['leftSole','rightSole'].map(n=>actor.getObjectByName(n))
  const {steps}=accessAt(kind,seat,side,0).climb
  const foot={...steps[0],yaw:-side*Math.PI/2}
  for(const out of [false,true]){
    const plan=transferPlan(v,seat,foot,out,0)
    let gap=0,slip=0,last
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.18)
    for(let i=0;i<=300;i++){
      const t=plan.duration*i/300,f=transferPose(plan,v,t),phase=f.phase
      v['door'+seat]=doorRemaining(phase,kind)
      v['limit'+seat]=1.31
      v.boarding={phase,side,seat,style:plan.style}
      model.userData.update(v,t,1/60,3)
      model.updateMatrixWorld(true)
      for(const name of ['boardingEquipment','boardingSteps','boardingLift','handrail'])assert.ok(!model.getObjectByName(name))
      actor.position.copy(f)
      actor.rotation.y=f.yaw
      actor.userData.update({...driver,...f,transfer:plan,transferPose:f},t,1/60)
      actor.updateMatrixWorld(true)
      const pos=feet.map(shoe=>shoe.getWorldPosition(new Vector3()))
      if(last)slip=Math.max(slip,...pos.map((p,j)=>p.distanceTo(last[j])))
      last=pos
      if(phase<.215||phase>.51)continue
      const d=Math.min(...pos.map(p=>{
        ray.ray.origin.copy(p).y+=.07
        const hit=ray.intersectObject(model,true)[0]
        return Math.min(Math.abs(p.y-.026),hit?Math.abs(p.y-hit.point.y-.026):Infinity)
      }))
      gap=Math.max(gap,d)
    }
    assert.ok(gap<.01&&slip<.13,kind+' '+seat+' '+out+' '+gap+' '+slip)
  }
  model.userData.dispose?.();actor.userData.dispose?.()
}
})
