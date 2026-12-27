import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster,PerspectiveCamera,Matrix4} from 'three'
import {fleetSpecs,seatPose} from '../public/rules.js'
import {steeringHands} from '../public/first-person.js'
import {shiftPull} from '../public/seat-posture.js'
import {followCamera} from '../public/camera.js'
import {lookControl} from '../public/look.js'
import {person} from '../public/people.js'
import {frogPose,torsoPoint} from '../public/shape.js'
import {makeCar} from '../public/cars.js'
import {riderGrip} from '../public/utility-riders.js'

const vehicle=kind=>({kind,id:'v',x:0,y:0,z:0,yaw:0,speed:0,hp:fleetSpecs[kind].hp,seats:['p1'],gearIndex:2})
const driver=v=>({...seatPose(v,0),kind:v.kind,vehicle:v.id,age:2,seat:0,hp:100,speed:v.speed,id:'p1',
  weapon:0,pitch:0,action:'drive',steer:v.steer||0,braking:0,hit:0})
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-6,JSON.stringify([a,b]))
const update=(g,v,t)=>{g.userData.update(v,t,1/60,1);g.updateMatrixWorld(true)}

test('The centre stack, dial and switches are visible through a full 21-step steering sweep',()=>{
  const hands=steeringHands()
  const samples=[[.092,.005,.022],[.092,.037,.008],[.092,-.023,.008],[.122,.005,.008],
    [-.1,.04,.008],[.031,-.029,.008],[-.03,-.029,.008],[-.091,-.029,.008],[-.117,-.042,.008],[.119,-.042,.008]]
  for(const kind of ['apex','gt','sport','viper','nova']){
    const car=makeCar(kind),v=vehicle(kind),s=driver(v)
    update(car,v,1)
    const view=new PerspectiveCamera(60,16/9,.035,330)
    followCamera(view)(s,s,{pitch:-.105,yaw:0,settings:{firstPerson:true}},new Map([['v',v]]),.016,new Map())
    view.updateMatrixWorld(true)
    const rays=samples.map(([u,h,d])=>{
      const point=new Vector3(-.106+.89*u,s.y+.504+h*.9674+.2532*d,s.z+.39+h*.2532-.9674*d)
      const ndc=point.clone().project(view)
      assert.ok(Math.abs(ndc.x)<.99&&Math.abs(ndc.y)<.99,kind)
      const range=point.distanceTo(view.position)
      const ray=new Raycaster(view.position,point.sub(view.position).normalize(),0,range+.012)
      const hit=ray.intersectObject(car.getObjectByName('coachwork'))[0]
      assert.ok(hit&&hit.distance>range-.006,kind+' panel geometry')
      ray.far=hit.distance
      return ray
    })
    for(let i=-10;i<=10;i++){
      v.steer=i/10
      hands.update(v,1)
      hands.root.updateMatrixWorld(true)
      for(const ray of rays)assert.equal(ray.intersectObject(hands.root).length,0,kind+' at '+v.steer)
    }
    car.userData.dispose()
  }
})

test('Boarding and centring show the horizon and both grips on nine saddles, with legible road displays',()=>{
  const hands=steeringHands(),transform=new Matrix4()
  for(const kind of ['bike','superbike','naked','dirtbike','cruiser','motogp','hoverbike','maglev','jetski']){
    const craft=['hoverbike','maglev','jetski'].includes(kind)
    const v={...vehicle(kind),speed:32,gearIndex:3,motorRpm:7400},s=driver(v)
    const settings={firstPerson:true,steady:true},view={pitch:-.1,yaw:0,settings}
    const controls=lookControl(view,settings)
    controls.board(0,s,v)
    for(let i=1;i<=18;i++)controls.frame(s,v,null,()=>false,i*1000/60,1/60)
    const pitch=view.pitch
    assert.ok(pitch<-.2&&pitch>-.32,kind)
    controls.frame(s,v,null,key=>key==='ArrowUp',330,1/60)
    assert.ok(view.pitch>pitch)
    controls.center(s,v,331)
    assert.ok(Math.abs(view.pitch-pitch)<1e-6)
    const vehicles=new Map([['v',v]]),empty=new Map()
    const camera=new PerspectiveCamera(60,16/9,.035,330)
    followCamera(camera)(s,s,view,craft?empty:vehicles,.016,craft?vehicles:empty)
    camera.updateMatrixWorld(true)
    const horizon=camera.position.clone().add(new Vector3(0,0,100)).project(camera)
    assert.ok(horizon.y>0&&horizon.y<.6,kind)
    const {left,right}=hands.update(v,1)
    for(const grip of [left,right]){
      const p=grip.hand.position.clone().project(camera)
      assert.ok(Math.abs(p.x)<.75&&p.y>-.92&&p.y<-.51,kind)
    }
    if(craft)continue
    const car=makeCar(kind)
    update(car,v,1)
    const panel=car.getObjectByName(kind==='bike'?'cockpitDisplay':'dashReadout')
    for(let i=0;i<panel.count;i++){
      panel.getMatrixAt(i,transform)
      const point=panel.localToWorld(new Vector3().setFromMatrixPosition(transform))
      const ndc=point.clone().project(camera)
      assert.ok(Math.abs(ndc.x)<.35&&ndc.y>-.87&&ndc.y<-.16,kind)
      const length=point.distanceTo(camera.position)
      const ray=new Raycaster(camera.position,point.sub(camera.position).normalize(),0,length-.002)
      assert.equal(ray.intersectObject(car.getObjectByName('coachwork')).length,0,kind+' segment '+i)
    }
    car.userData.dispose()
  }
})

test('Console and column selectors move under the right hand while the left holds the turning wheel',()=>{
  const avatar=person({id:'p1'})
  for(const kind of ['armored','apc','semi','bus','firetruck','ambulance','amphibian','buggy','military']){
    const car=makeCar(kind),v={...vehicle(kind),speed:18,steer:.74},hands=steeringHands()
    const bus=kind==='bus',selector=car.getObjectByName(bus?'columnShift':'shiftLever')
    const knob=bus?new Vector3(-.104,0,0):new Vector3(0,.119,0)
    const tick=t=>{
      update(car,v,t)
      const s={...driver(v),gearPull:car.userData.gearPull},seat=new Vector3().copy(s)
      update(avatar,s,t)
      const frog=frogPose(s),pose=hands.update(v,t)
      const target=selector.localToWorld(knob.clone())
      // +X is left in a forward-looking camera. The rig names refer to
      // model-space sides, so the right glove corresponds to leftFist.
      near(pose.right.hand.position,avatar.getObjectByName('leftFist').getWorldPosition(new Vector3()).add(seat))
      near(pose.left.hand.position,avatar.getObjectByName('rightFist').getWorldPosition(new Vector3()).add(seat))
      const wheel=car.getObjectByName('steering')
      near(pose.left.hand.position,wheel.localToWorld(new Vector3(.19*Math.cos(.265),.19*Math.sin(.265),0)))
      if(Math.abs(s.gearPull)>.99){
        near(pose.right.hand.position,target)
        near(new Vector3(...torsoPoint(frog,frog.sides.find(q=>q.side<0).palm)).add(seat),target)
      }
      return pose.right.hand.position.clone()
    }
    const start=tick(0),peak=bus?.145:.205
    for(const [t,gear] of [[.1,3],[.66,2]]){
      v.gearIndex=gear
      near(tick(t),start)
      const moving=tick(t+.5*peak),grip=tick(t+peak)
      assert.ok(moving.distanceTo(start)>.02&&moving.distanceTo(grip)>.014,kind)
      assert.ok((gear===3?-1:1)*car.userData.gearPull>.99)
      near(tick(t+2*peak+.01),start)
      assert.ok(Math.abs(selector.rotation[bus?'z':'x'])<1e-6)
    }
    car.userData.dispose()
  }
})

test('Riders use the left clutch and toe lever without sliding off the grips',()=>{
  const avatar=person({id:'p1'})
  for(const kind of ['superbike','naked','dirtbike','cruiser','motogp']){
    const v={...vehicle(kind),speed:18,steer:.33},car=makeCar(kind),hands=steeringHands()
    const clutch=car.getObjectByName('clutch'),pedal=car.getObjectByName('shiftPedal')
    assert.equal(clutch.parent.name,'handlebar')
    const tick=t=>{
      update(car,v,t)
      const s={...driver(v),gearPull:car.userData.gearPull}
      update(avatar,s,t)
      const pose=hands.update(v,t)
      for(const d of [-1,1]){
        const grip=new Vector3(...riderGrip(s,d))
        near(avatar.getObjectByName(d>0?'rightFist':'leftFist').getWorldPosition(new Vector3()),grip)
        near((d>0?pose.left:pose.right).hand.position,grip.add(s))
      }
      return {pitch:avatar.getObjectByName('rightFoot').rotation.x,
        frog:frogPose(s).sides.find(q=>q.side>0).ankle,wrist:pose.left.hand.rotation.x}
    }
    const rest=tick(0)
    for(const [t,gear] of [[.1,3],[.4,2]]){
      v.gearIndex=gear
      tick(t)
      const moving=tick(t+.068)
      assert.ok(clutch.rotation.y>.2&&moving.wrist<rest.wrist-.33)
      assert.ok((gear===3?-1:1)*pedal.rotation.x>.235)
      for(const k of ['pitch','frog'])assert.ok(Math.abs(moving[k]-rest[k]-pedal.rotation.x)<1e-6)
      assert.deepEqual(tick(t+.2),rest)
    }
    car.userData.dispose()
  }
})

test('Consecutive downshifts finish the current stroke before the hand returns to the wheel',()=>{
  const pull=shiftPull(),v={...vehicle('semi'),gearIndex:5}
  pull(v,0)
  v.gearIndex=4
  pull(v,.1)
  assert.ok(pull(v,.302)>.99)
  v.gearIndex=3
  assert.ok(pull(v,.33)>.94)
  assert.ok(pull(v,.51)<.01)
  assert.ok(pull(v,.715)>.99)
  assert.equal(pull(v,.93),0)
})

test('No stale selector movement after an ignition cycle, driver swap or long gap',()=>{
  const pull=shiftPull(),v=vehicle('semi')
  pull(v,0)
  v.gearIndex=3
  pull(v,.1)
  assert.ok(pull(v,.3)<-.95)
  v.ignition=false
  assert.equal(pull(v,.32),0)
  v.gearIndex=1
  v.ignition=true
  pull(v,.34)
  assert.equal(pull(v,.52),0)
  v.seats=['p2']
  v.gearIndex=2
  pull(v,.53)
  assert.equal(pull(v,.73),0)
  v.gearIndex=4
  pull(v,1.9)
  assert.equal(pull(v,2.1),0)
})
