import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {transferPlan,planDriverPull,driverPose} from '../public/boarding.js'
import {frogParts} from '../public/shape.js'
import {cameraAnchor,followCamera} from '../public/camera.js'
import {cameraCar,seatPose} from '../public/rules.js'
import {lookControl} from '../public/look.js'
import {steeringHands} from '../public/first-person.js'
import {person} from '../public/people.js'

const dt=1/60
function setup(kind,side,bumper,firstPerson){
  const yaw=bumper*.38
  const v={id:'v1',kind,x:0,y:0,z:144,yaw,hp:100,speed:0,seats:['n1']}
  const x=side*(kind==='bike'?1.68:2.45),z=bumper*.225
  const foot={x:x*Math.cos(yaw)+z*Math.sin(yaw),y:0,z:v.z+z*Math.cos(yaw)-x*Math.sin(yaw),yaw:yaw-side*Math.PI/2}
  const plan=planDriverPull(transferPlan(v,0,foot,false,0),v,'n1',bumper)
  plan.retreat=1.55
  const viewer={id:'p1',hp:100,weapon:0,action:'idle',age:0,...foot}
  const view={yaw:foot.yaw,pitch:-.09,pos:foot,settings:{firstPerson,follow:'hold'}}
  const lens=new PerspectiveCamera(60,16/9,.035,330)
  const follow=followCamera(lens),look=lookControl(view,view.settings)
  const fleet=new Map([[v.id,v]]),empty=new Map()
  function frame(time){
    let me=viewer
    if(time>=0&&time<plan.duration)me={...viewer,transfer:plan}
    if(time>=plan.duration){
      me={...viewer,...seatPose(v,0),vehicle:v.id,seat:0,kind}
      look.board(time*1000,me,v)
    }
    const pos=cameraAnchor(fleet,me,view,empty,time)
    const rig=follow(pos,me,view,fleet,dt,empty)
    return {me,pos,rig}
  }
  return {frame,view,v,plan,lens,viewer}
}

for(const firstPerson of [false,true]){
  test((firstPerson?'helmet':'chase')+' tracks both bumpers, either driving side and the final seat without a cut',()=>{
    for(const [kind,side,bumper] of [['sedan',-1,-1],['sedan',-1,1],['sedan',1,1],['bike',-1,-1],['bike',1,1]]){
      const {frame,v,plan,lens,viewer}=setup(kind,side,bumper,firstPerson)
      const model=person(viewer),context=[kind,side,bumper].join('/')
      const feet=['leftFoot','rightFoot'].map(n=>model.getObjectByName(n))
      const prev=new Vector3(),dir=new Vector3(),ray=new Vector3(),body=new Vector3()
      let lastFeet,steps=0,travel=0
      if(kind==='sedan'&&side===-1)assert.ok(plan.route)
      for(let i=-1;i<=Math.ceil(plan.duration/dt);i++){
        const {me,pos,rig}=frame(i*dt)
        if(i>=0){
          const delta=lens.position.distanceTo(prev)
          assert.ok(delta<(firstPerson?.18:.34),context+' camera jumps '+delta+' at '+i)
          assert.ok(dir.angleTo(rig.dir)<.082,context+' camera turn at '+i)
        }
        dir.copy(rig.dir)
        prev.copy(lens.position)
        if(pos.phase==null)continue
        assert.equal(rig.hideSelf,firstPerson)
        model.position.copy(pos)
        model.rotation.y=pos.yaw
        model.userData.update({...me,...pos,transferPose:pos},i*dt,dt)
        const points=feet.map(f=>f.getWorldPosition(new Vector3()))
        if(lastFeet)for(const [j,p] of points.entries()){
          const delta=p.distanceTo(lastFeet[j])
          assert.ok(delta<.31,context+' shoe jumps '+delta+' at '+i)
        }
        lastFeet=points
        if(pos.routeTravel!=null){
          assert.ok(pos.routeTravel>=travel)
          travel=pos.routeTravel
          if(Math.abs(points[0].y-points[1].y)>.065)steps++
          if(firstPerson){
            assert.ok(Math.hypot(lens.position.x-pos.x,lens.position.z-pos.z)<.01)
          }else{
            body.copy(pos);body.y+=1.05
            const length=ray.subVectors(lens.position,body).length()
            assert.ok(cameraCar(body,ray.normalize(),v)>length,context+' occluded at '+i)
          }
        }
      }
      if(plan.route)assert.ok(steps>12&&travel>5)
      model.userData.dispose()
    }
  })
}

test('driver and rider turn past the player without crossing heads or losing the jacket grip',()=>{
  const up=new Vector3(0,1,0)
  for(const kind of ['sedan','bike','sport','suv'])for(const side of [-1,1]){
    const {frame,v,plan,viewer}=setup(kind,side,1,false)
    const model=person(viewer)
    const at=name=>model.getObjectByName(name).getWorldPosition(new Vector3())
    for(let i=0;i<=108;i++){
      const t=plan.approachTime+i*dt
      const {me,pos}=frame(t)
      const drag=driverPose(plan,v,t)
      model.position.copy(pos)
      model.rotation.y=pos.yaw
      model.userData.update({...me,...pos,transferPose:pos},t,dt)
      const parts=frogParts({role:kind==='bike'?'rider':'driver',variant:2,kind,seat:0,
        vehicle:v.id,hp:100,age:0,dragPose:drag})
      const world=p=>new Vector3(p.x,p.y,p.z).applyAxisAngle(up,drag.yaw).add(drag)
      const gap=at('head').distanceTo(world(parts[0]))
      assert.ok(gap>.46,kind+' side '+side+' head separation '+gap+' at '+i)
      if(drag.pull<.24||drag.pull>.67)continue
      const left=at('leftFist'),right=at('rightFist')
      const chest=world(parts.find(p=>p.part==='body'))
      const distance=Math.min(left.distanceTo(chest),right.distanceTo(chest))
      assert.ok(distance>.17&&distance<.46,kind+' chest contact '+distance+' at '+i)
      assert.ok(left.lerp(right,.5).distanceTo(pos.pullTarget)<(kind==='bike'?.13:.048))
    }
    model.userData.dispose()
  }
})

test('manual look survives the route, the pull and the move into the seat',()=>{
  const {frame,view,plan}=setup('sedan',-1,-1,true)
  for(let i=0;i<14;i++)frame(i*dt)
  const heading=view.yaw+.49,tilt=view.pitch-.127
  view.yaw=heading
  view.pitch=tilt
  for(let i=14;i*dt<plan.duration;i++){
    const {rig}=frame(i*dt)
    assert.equal(rig.yaw,heading)
    assert.equal(rig.pitch,tilt)
  }
})

test('first-person sleeves stay behind the near plane while the wrists grip the visible jacket surface',()=>{
  const up=new Vector3(0,1,0)
  for(const kind of ['sedan','bike'])for(const side of [-1,1]){
    const {frame,v,plan,viewer,lens}=setup(kind,side,-1,true)
    const model=person(viewer),kit=steeringHands(),last=[]
    for(let i=0;i*dt<plan.approachTime+1.8/rate;i++){
      const time=i*dt,{me,pos}=frame(time)
      model.position.copy(pos)
      model.rotation.y=pos.yaw
      model.userData.update({...me,...pos,transferPose:pos},time,dt)
      const driver=pos.pullTarget?driverPose(plan,v,time):null
      kit.root.visible=false
      kit.board(model,pos,lens,driver)
      for(let j=0;j<2;j++){
        const palm=kit.root.children[2*j],sleeve=kit.root.children[2*j+1]
        const start=sleeve.localToWorld(new Vector3(0,-.5,0))
        const end=sleeve.localToWorld(new Vector3(0,.5,0))
        assert.ok(lens.worldToLocal(start).z>0)
        assert.ok(end.distanceTo(palm.getWorldPosition(new Vector3()))<1e-6)
        if(last[j])assert.ok(end.distanceTo(last[j])<.16*rate,kind+' wrist jump at '+i)
        last[j]=end
        if(pos.pull>=.24&&pos.pull<=.67){
          const parts=frogParts({role:kind==='bike'?'rider':'driver',kind,vehicle:v.id,
            hp:100,seat:0,age:0,dragPose:driver})
          let closest=Infinity
          for(const p of parts){
            if(p.part!=='arm'&&p.part!=='body')continue
            const centre=new Vector3(p.x,p.y,p.z).applyAxisAngle(up,driver.yaw).add(driver)
            const gap=centre.distanceTo(end)-Math.max(p.rx,p.rz)
            closest=Math.min(closest,gap)
          }
          assert.ok(closest>.012&&closest<.117,kind+' contact '+closest+' at '+i)
        }
      }
    }
    model.userData.dispose()
  }
})

test('the pull keeps both helmets framed and separates their projected centres on both sides',()=>{
  for(const kind of ['sedan','bike','sport'])for(const side of [-1,1])for(const first of [true,false]){
    const {frame,v,plan,viewer,lens}=setup(kind,side,-1,first)
    const model=person(viewer),up=new Vector3(0,1,0)
    let low=Infinity,worst=0
    for(let i=0;i*dt<plan.approachTime+1.35;i++){
      const t=i*dt
      const {me,pos}=frame(t)
      if(pos.pull==null||pos.pull<.21||pos.pull>.67)continue
      const d=driverPose(plan,v,t)
      model.position.copy(pos);model.rotation.y=pos.yaw
      model.userData.update({...me,...pos,transferPose:pos},t,dt)
      const q=frogParts({role:kind==='bike'?'rider':'driver',kind,vehicle:v.id,hp:100,seat:0,age:0,dragPose:d})[0]
      const head=new Vector3(q.x,q.y,q.z).applyAxisAngle(up,d.yaw).add(d)
      lens.updateMatrixWorld()
      if(first)low=Math.min(low,head.distanceTo(lens.position))
      else{
        const h=model.getObjectByName('head').getWorldPosition(new Vector3())
        h.project(lens);head.project(lens)
        low=Math.min(low,Math.hypot((h.x-head.x)*lens.aspect,h.y-head.y))
        worst=Math.max(worst,Math.abs(h.x),Math.abs(h.y),Math.abs(head.x),Math.abs(head.y))
      }
    }
    const name=kind+' '+side+' '+(first?'eye':'chase')
    assert.ok(Number.isFinite(low)&&low>(first?.88:.13),name+' projected gap '+low)
    assert.ok(worst<.65,name+' screen edge '+worst)
    model.userData.dispose()
  }
})
