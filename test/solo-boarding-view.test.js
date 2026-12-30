import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {craftSpecs,roadSpecs,seatPose,carShell} from '../public/rules.js'
import {cameraAnchor,followCamera,boardingPlayers} from '../public/camera.js'
import {person} from '../public/people.js'
import {steeringHands} from '../public/first-person.js'
import {lookControl} from '../public/look.js'
import {transferPlan,transferPose} from '../public/boarding.js'

const dt=1/60,player={id:'p1',hp:100,weapon:21,helmet:75,action:'idle',age:0,pitch:0}
function scene(kind,seat=0){
  const v={kind,id:'v1',x:0,y:0,z:0,yaw:0,hp:100,speed:0,seats:[],mode:true,deploy:1,turret:0,elevation:0}
  const spec=craftSpecs[kind]??roadSpecs[kind],end=seatPose(v,seat)
  const x=seat===2?.4:Math.sign(end.x||1)*Math.min(2.84,spec.w*.5+.87)
  const z=seat===2?-spec.d/2-2:end.z-.45
  const foot={x,z,y:0,yaw:Math.atan2(x,z)}
  const plan=transferPlan(v,seat,foot,false,10),out=transferPlan(v,seat,foot,true,10)
  const cars=new Map(),craft=new Map()
  if(craftSpecs[kind])craft.set(v.id,v)
  else cars.set(v.id,v)
  const outside={...player,...foot},inside={...player,...end,vehicle:v.id,kind,seat,action:'drive'}
  return {v,plan,out,cars,craft,outside,inside,foot}
}
const parts=['head','leftFist','rightFist','leftKnee','rightKnee','leftFoot','rightFoot']
function pose(model,s,t){
  model.position.copy(s)
  model.rotation.y=s.yaw
  model.userData.update(s,t,dt)
  return parts.map(name=>model.getObjectByName(name).getWorldPosition(new Vector3()))
}

test('boarding and dismount connect the same joints, including the stowed rifle and driver grips',()=>{
  const actor=person(player),hands=steeringHands(),styles=new Set()
  for(const [kind,seat] of [['sedan'],['sport'],['superbike'],['bus',1],['apc',2],['heli'],['boat'],['jetpack']]){
    const {v,plan,out,outside,inside}=scene(kind,seat)
    styles.add(plan.style)
    const samples=[]
    let last=pose(actor,outside,0)
    for(let i=0;i<=150;i++){
      const t=plan.start+plan.duration*i/150,frame=transferPose(plan,v,t)
      const now=pose(actor,{...outside,...frame,transfer:plan,transferPose:frame},t)
      const delta=Math.max(...now.map((point,j)=>point.distanceTo(last[j])))
      assert.ok(delta<.325,kind+' discontinuity at '+i+': '+delta)
      assert.ok(now[5].y>.044&&now[6].y>.044,kind+' shoe below road')
      if(i===90){
        assert.equal(actor.getObjectByName('held').visible,false)
        hands.root.visible=false
        hands.board(actor,frame)
        assert.ok(hands.root.visible)
        assert.ok(hands.root.children[0].getWorldPosition(new Vector3()).distanceTo(now[2])<1e-6)
      }
      samples.push(now)
      last=now
    }
    const final=pose(actor,inside,14)
    for(const [i,p] of final.entries())assert.ok(p.distanceTo(last[i])<.002,kind+' seat '+parts[i])
    last=final
    for(let i=150;i>=0;i--){
      const t=out.start+out.duration*(1-i/150),frame=transferPose(out,v,t)
      const now=pose(actor,{...inside,...frame,transfer:out,transferPose:frame},t)
      assert.ok(now[5].y>.044&&now[6].y>.044,kind+' dismount shoe below road')
      for(const [j,p] of now.entries()){
        assert.ok(p.distanceTo(last[j])<.325,kind+' dismount '+parts[j]+' at '+i)
        if(i===0||i===150)assert.ok(p.distanceTo(samples[i][j])<.002,kind+' endpoint '+parts[j])
      }
      last=now
    }
  }
  assert.deepEqual([...styles].sort(),['bike','boat','climb','craft','door','pack','ramp'])
  actor.userData.dispose()
})

test('the head tucks under the low cabin before crossing the roof line',()=>{
  const model=person(player)
  for(const kind of ['apex','sport','gt1','skycar','hovercar','jet']){
    const {v,plan,outside}=scene(kind)
    const spec=craftSpecs[kind]??roadSpecs[kind]
    for(let i=42;i<=100;i++){
      const t=plan.start+plan.duration*i/100,frame=transferPose(plan,v,t)
      const [head]=pose(model,{...outside,...frame,transfer:plan,transferPose:frame},t)
      if(Math.abs(head.x)<spec.w*.5)assert.ok(head.y+.23<spec.height,kind+' at '+i)
    }
  }
  model.userData.dispose()
})

test('both sides clear the sedan roof seal, door posts and floor as the arm folds back',()=>{
  const model=person(player),head=model.getObjectByName('head').children[0]
  for(const kind of ['sedan','sport','apex','suv'])for(const seat of [0,1]){
    const {v,plan,outside}=scene(kind,seat),shell=carShell(kind)
    for(let i=47;i<=86;i++){
      const t=plan.start+plan.duration*i/100,frame=transferPose(plan,v,t)
      const [,left,right,kneeA,kneeB]=pose(model,{...outside,...frame,transfer:plan,transferPose:frame},t)
      for(const side of [-1,1]){
        const horn=head.localToWorld(new Vector3(.252*side,.311,-.003))
        const [edge,height]=shell.eave(horn.z,1)
        if(Math.abs(Math.abs(horn.x)-edge)<.067)assert.ok(horn.y<height-.04,kind+' horn '+seat+' '+i)
      }
      for(const knee of [kneeA,kneeB])if(Math.abs(knee.x)<shell.hingeX)assert.ok(knee.y>shell.base+.1)
      for(const wrist of [left,right])if(Math.abs(Math.abs(wrist.x)-shell.hingeX)<.09){
        assert.ok(wrist.z>shell.doorStart&&wrist.z<shell.doorEnd,kind+' post '+seat+' '+i)
      }
    }
  }
  model.userData.dispose()
})

test('first-person and chase lenses cross the sill continuously, even on tall and long mounts',()=>{
  for(const kind of ['sedan','superbike','gt','semi','mech','yacht','heli','skyfort']){
    const {v,plan,out,cars,craft,outside,inside,foot}=scene(kind)
    for(const firstPerson of [false,true]){
      const camera=new PerspectiveCamera(65,16/9,.035,330),follow=followCamera(camera)
      const view={yaw:0,pitch:-.07,pos:foot,settings:{firstPerson}}
      const look=lookControl(view,view.settings)
      let last,priorFov
      function step(actor,t){
        const pos=cameraAnchor(cars,actor,view,craft,t)
        const rig=follow(pos,actor,view,cars,dt,craft)
        if(last){
          const shift=camera.position.distanceTo(last)
          assert.ok(shift<(firstPerson?.303:.723),kind+' '+firstPerson+' lens at '+t+': '+shift)
          assert.ok(Math.abs(priorFov-rig.fov)<.57)
        }
        assert.equal(!!rig.hideSelf,firstPerson)
        priorFov=rig.fov
        last=camera.position.clone()
      }
      step(outside,9)
      const count=Math.max(180,Math.ceil(plan.duration/dt))
      for(let i=0;i<=count;i++)step({...outside,transfer:plan},plan.start+plan.duration*i/count)
      look.board(14000,inside,v)
      step(inside,14)
      for(let i=0;i<=count;i++)step({...inside,transfer:out},out.start+out.duration*i/count)
      step(outside,18)
    }
  }
})

test('rendering a partial route neither mutates a snapshot nor snaps a departing passenger back into the seat',()=>{
  const {out,cars,craft,inside}=scene('sedan',1)
  const p=Object.freeze({...inside,transfer:out}),source=new Map([[p.id,p]])
  const t=out.start+.65*out.duration
  const rendered=boardingPlayers(source,cars,craft,t,player).get(p.id)
  assert.notEqual(rendered,p)
  assert.equal(p.transferPose,undefined)
  assert.ok(Math.abs(rendered.x-inside.x)>.5)
  assert.equal(rendered.transferPose.x,rendered.x)
  assert.equal(rendered.transferPose.yaw,rendered.yaw)
  assert.equal(inside.weapon,21)
})
