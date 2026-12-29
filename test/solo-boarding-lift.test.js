import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {fleetSpecs,seatPose} from '../public/rules.js'
import {hasAccess,accessAt} from '../public/boarding-access.js'
import {transferPlan,transferPose} from '../public/boarding.js'

for(const kerb of [false,true])test('five powered lifts carry both feet and both hands on entry and exit from either side '+(kerb?'at kerbs':'on flat ground'),()=>{
  const driver={id:'solo',weapon:21,helmet:75,hp:100,age:0,pitch:0}
  const actor=person(driver)
  const pairs=['left','right'].map(side=>({
    shoe:actor.getObjectByName(side+'Sole'),hand:actor.getObjectByName(side+'Fist'),
    knee:actor.getObjectByName(side+'Knee')
  }))
  const ray=new Raycaster(),p=new Vector3(),down=new Vector3(0,-1,0)
  const offsets=[[0,0],[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]
  for(const kind of ['mech','spider','skyfort','ufo','ufo2']){
    assert.ok(hasAccess(kind),kind)
    const spec=fleetSpecs[kind]
    const car=makeCar(kind)
    const v={kind,id:'v',x:0,y:0,z:144,yaw:1.43,hp:spec.hp,grounded:true,speed:0,
      seats:[],mode:false,deploy:0,spin:0,steer:0,lateral:0,vy:0,rpm:0,pitch:0,bank:0,turret:0,elevation:0}
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
    const end=seatPose(v,0),z=(end.x-v.x)*s+(end.z-v.z)*c-.45
    car.rotation.y=v.yaw
    for(const side of [-1,1])for(const out of [false,true]){
      const {outer,landing}=accessAt(kind,0,side,0)
      if(kerb){
        // Place the rear edge of the pad diagonally over Ximen's
        // 82 mm raised strip, including the UFO 2 delivery case.
        v.x=24
        v.z=6.52+s*outer*side-c*landing
      }
      car.position.copy(v)
      const x=side*(kerb?outer+.3:Math.min(2.84,spec.w*.5+.87))
      const foot={x:v.x+c*x+s*z,z:v.z-s*x+c*z,y:0,yaw:v.yaw+Math.atan2(x,z)}
      const plan=transferPlan(v,0,foot,out,0)
      assert.equal(plan.side,side)
      let grips=0,highest=-Infinity,lowest=Infinity,last,mount
      const knees=pairs.map(()=>({lo:Infinity,hi:-Infinity}))
      // Keep the same sampling density when the route begins at a wingtip.
      const steps=Math.max(120,Math.ceil(40*plan.duration*rate-1e-7))
      for(let i=0;i<=steps;i++){
        const time=plan.duration*i/steps,frame=transferPose(plan,v,time)
        const {phase}=frame
        v.boarding={phase,side:plan.side,seat:0,style:plan.style}
        car.userData.update(v,time,1/60,3)
        car.updateMatrixWorld(true)
        const deck=car.getObjectByName('boardingLift')
        assert.equal(car.getObjectByName('boardingSteps'),undefined,kind)
        if(phase>=.215&&phase<=.565)assert.ok(deck?.parent.visible&&deck.visible,kind+' missing deck')
        if(!deck?.parent.visible)continue
        actor.position.copy(frame)
        actor.rotation.y=frame.yaw
        actor.userData.update({...driver,...frame,transfer:plan,transferPose:frame},time,1/60)
        actor.updateMatrixWorld(true)
        const note=kind+' '+side+' '+(out?'exit':'entry')+' at '+phase
        assert.ok(frame.access&&!frame.access.climb,note)
        const h=deck.getWorldPosition(p).y
        assert.ok(Math.abs(h-frame.access.height)<1e-5,note+' lift height')
        if(kerb){
          const pad=deck.getObjectByName('tractionDeck')
          const base=new Box3().setFromObject(pad,true).min.y
          assert.ok(base>.082,note+' deck buried in kerb '+base)
        }
        if(last!==undefined)assert.ok((out?-1:1)*(h-last)>=-1e-6,note+' reversed lift')
        last=h
        const drive=car.getObjectByName('boardingDrive')
        const chassis=drive?.getObjectByName('chassisMount')
        const ram=drive?.getObjectByName('telescopingRam')
        assert.ok(chassis?.visible&&ram?.visible&&drive.visible,note+' missing drive')
        mount??=chassis.matrixWorld.clone()
        assert.ok(chassis.matrixWorld.equals(mount),note+' loose mounting')
        // Both ends of the ram must meet the outboard sockets as the
        // deck unfolds, changes height and slides back into the vehicle.
        for(const d of [-1,1]){
          const socket=deck.localToWorld(new Vector3(-.475,-.023,d*.467))
          const tip=ram.localToWorld(new Vector3(0,-1,d*.467))
          assert.ok(tip.distanceTo(socket)<.001,note+' disconnected actuator')
        }
        const carrying=phase>=.25&&phase<=.44
        const poles=deck.children.filter(m=>m.name==='handrail'&&m.visible&&m.scale.y>.8)
        const tread=deck.children.filter(m=>m.visible&&(m.name==='tractionDeck'||m.name==='gangway'))
        let nearest=Infinity
        if(carrying){
          assert.equal(poles.length,2,note+' poles')
          highest=Math.max(highest,h)
          lowest=Math.min(lowest,h)
          grips++
        }
        for(const [j,{shoe,hand,knee}] of pairs.entries()){
          if(carrying){
            const q=deck.worldToLocal(hand.getWorldPosition(p))
            const pole=poles.find(m=>Math.hypot(q.x-m.position.x,q.z-m.position.z)<.005)
            assert.ok(pole&&q.y>0&&q.y<pole.position.y+pole.scale.y/2,note+' grip '+j)
          }
          if(phase>.1&&phase<.56){
            knees[j].lo=Math.min(knees[j].lo,knee.rotation.x)
            knees[j].hi=Math.max(knees[j].hi,knee.rotation.x)
          }
          for(const [u,w] of offsets){
            shoe.localToWorld(p.set(u,u?-.5:0,w))
            const y=p.y
            ray.set(p.setY(10),down)
            const hit=ray.intersectObjects(tread)[0],gap=y-(hit?.point.y??0)
            if(hit&&!u)nearest=Math.min(nearest,gap)
            if(carrying&&!u)assert.ok(hit&&gap<.045,note+' planted foot '+j)
            if(hit)assert.ok(gap>=(u?-.001:.022),note+' shoe '+j+' gap '+gap)
          }
        }
        // The supporting leg stays on a real tread or the inboard link
        // throughout the transfer of weight, including the widest lifts.
        if(phase>=.52&&phase<=.625)assert.ok(nearest<.08,note+' missing support')
      }
      assert.ok(grips>18&&highest-lowest>.065,kind+' moving deck')
      assert.ok(knees.every(k=>k.hi-k.lo>.28),kind+' knees')
      v.boarding=null
      car.userData.update(v,plan.duration,1/60,3)
      assert.equal(car.getObjectByName('boardingLift'),undefined,kind+' left a deployed lift')
    }
    car.userData.dispose?.()
  }
  actor.userData.dispose()
})
