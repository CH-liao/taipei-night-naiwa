import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {World} from '../sim.js'
import {delta,indexFrame,unpack,wireNumber} from '../public/sync.js'
import {person} from '../public/people.js'
import {humanVolumes,lowerStance} from '../public/stance.js'
import {saddle,riderGrip} from '../public/utility-riders.js'
import {frogPose,torsoPoint} from '../public/shape.js'
import {newRoad} from '../public/utility-data.js'
import {linkage,scoopPoint,trailerPose} from '../public/utility-kinematics.js'
import {makeCar} from '../public/cars.js'
import {drive,resetDrive} from '../public/driving.js'
import {roadJump,suspension,healthParts} from '../public/roadside.js'
import {vehiclePose,seatSide} from '../public/rules.js'

const dt=1/30
const rig=(kind,fields={})=>({id:'p1',hp:100,age:1,vehicle:'v',seat:0,kind,action:'ride',weapon:0,...fields})
const near=(a,b,epsilon=.00001)=>assert.ok(a.distanceTo(b)<epsilon,JSON.stringify({a,b}))
test('The rider, frog and hit volumes share both grips across nine rideable saddles and the flight harness',()=>{
  const avatar=person({id:'p1'})
  for(const kind of ['bike','jetpack','hoverbike','maglev','jetski','superbike','naked','dirtbike','cruiser','motogp']){
    for(const steer of [-1,0,1])for(const speed of [0,10,23]){
      const s=rig(kind,{speed,steer})
      avatar.userData.update(s,0,dt)
      avatar.updateMatrixWorld(true)
      const frog=frogPose(s),hit=humanVolumes(s,false)
      for(const side of ['left','right']){
        const d=side==='left'?-1:1
        const palm=avatar.getObjectByName(side+'Fist').getWorldPosition(new T.Vector3())
        const target=new T.Vector3(...riderGrip(s,d))
        near(palm,target)
        const hand=frog.sides.find(q=>q.side===d).palm
        near(new T.Vector3(...torsoPoint(frog,hand)),target)
        const [x,y,z]=saddle(s).foot
        const shoe=avatar.getObjectByName(side+'Foot').getWorldPosition(new T.Vector3())
        const road=kind==='bike'||newRoad[kind]?.bike
        if(road&&speed===0&&d<0){
          const seat=kind==='bike'?.5:newRoad[kind].seatY
          assert.ok(shoe.x<-.34&&Math.abs(shoe.y+seat-.089)<.008,kind+' supporting foot '+shoe.y)
        }else near(shoe,new T.Vector3(x*d,y+.089,z-.05))
        assert.ok(hit.some(q=>q.part==='arm'&&palm.distanceTo(q)<.00001))
      }
    }
  }
  const height=speed=>lowerStance(rig('dirtbike',{speed}),{},0,[{d:-1},{d:1}]).hip.y
  assert.ok(height(20)>height(8)+.18)
})

const state=(kind,speed=0)=>({kind,hp:newRoad[kind].hp,x:12,y:0,z:2,yaw:.4,seats:['test'],speed})
function transfer(g,v){
  g.position.copy(v)
  g.rotation.y=v.yaw
  g.userData.update(v,2,dt,4)
  g.updateMatrixWorld(true)
}
test('Bucket teeth, hose, tractor pin and speedometer are tied to live state',()=>{
  const digger=makeCar('excavator'),semi=makeCar('semi'),fire=makeCar('firetruck')
  for(const yaw of [-1.2,0,.34])for(const t of [-1,0,1]){
    const v={...state('excavator'),yaw,boom:.18*t,elbow:-.31*t,bucket:.64*t,turret:1.813*t}
    transfer(digger,v)
    const tip=new T.Vector3(0,linkage.tipY,linkage.tipZ)
    near(digger.getObjectByName('bucket').localToWorld(tip),scoopPoint(v))
    const w={...state('semi'),yaw,hitch:.84*t}
    transfer(semi,w)
    const mark=new T.Vector3(0,0,newRoad.semi.trailer.z)
    near(semi.getObjectByName('trailer').localToWorld(mark),trailerPose(w))
  }
  transfer(fire,{...state('firetruck'),deploy:1})
  const stream=fire.getObjectByName('stream')
  assert.ok(stream.visible)
  near(stream.localToWorld(new T.Vector3(0,-.803,4.981)),fire.localToWorld(new T.Vector3(0,.041,9)))
  const panel=fire.getObjectByName('dashReadout'),before=panel.instanceMatrix.array.slice()
  transfer(fire,{...state('firetruck',22),motorRpm:3321,gearIndex:4})
  assert.notDeepEqual(before,panel.instanceMatrix.array)
  transfer(fire,{...state('firetruck'),ignition:false})
  assert.ok(!stream.visible&&!panel.visible)
  for(const model of [digger,semi,fire])model.userData.dispose()
})

test('A held handbrake cannot launch a jump. Shift + Space gives a single controlled hop on the three off-road rigs',()=>{
  for(const kind of ['buggy','military','dirtbike','bus'])for(const sprint of [false,true]){
    const s=newRoad[kind],v={...state(kind),...healthParts,_:{}}
    resetDrive(v)
    v.speed=9
    const input={brake:true,jump:true,sprint}
    let height=0,land=0,pitch=0
    for(let i=0;i<60;i++){
      const old={x:v.x,y:v.y,z:v.z}
      drive(v,input,dt)
      v.y=0
      v.z+=v.speed*dt
      suspension(v,s,old,1,dt)
      if(roadJump(v,old,input,dt))land++
      height=Math.max(height,v.y)
      pitch=Math.max(pitch,Math.abs(vehiclePose(v).pitch))
    }
    if(kind==='bus'||!sprint){
      assert.equal(land,0)
      assert.equal(v.speed,0)
    }else{
      assert.equal(land,1)
      assert.ok(height>.155&&pitch>.01&&v.speed>0)
      assert.equal(v.lift,0)
    }
  }
})
test('An authoritative off-road hop survives a packed update, a late join and a landing',()=>{
  const world=new World(),driver=world.add('pilot','Pilot')
  const car=world.vehicles.find(q=>q.kind==='sedan'&&!q.seats[0])
  world.vehicles=[car]
  world.craft=[]
  world.npcs=[]
  world.actors=[driver]
  Object.assign(car,{kind:'dirtbike',hp:newRoad.dirtbike.hp,x:0,y:0,z:12,yaw:0,seats:[null],speed:10})
  world.board(driver,car,0,true)
  const network=v=>JSON.parse(JSON.stringify(v,wireNumber))
  const early={},late={}
  const start=world.snapshot()
  unpack(network({full:true,...start}),early)
  let prior=indexFrame(start)
  for(let i=0;i<24;i++){
    world.input(driver.id,{jump:true,sprint:true,brake:true,z:.1})
    world.carStep(car,dt)
    const frame=world.snapshot()
    const packet={...delta(frame,prior,1,true),steps:1}
    unpack(network(packet),early)
    if(i===6){
      assert.ok(car.lift>.46)
      unpack(network({full:true,...frame}),late)
    }
    if(i>6)unpack(network(packet),late)
    for(const client of i<6?[early]:[early,late]){
      const v=client.vehicles.get(car.id)
      for(const key of ['y','lift','liftSpeed','flightPitch','takeoffGrade','jumpHeld'])
        assert.equal(v[key],wireNumber(key,car[key]))
    }
    prior=indexFrame(frame)
  }
  assert.equal(car.lift,0)
  assert.ok(car.speed>0)
})

test('Rear-seat passengers move from the door on their own side, including the bus and tandem',()=>{
  for(const [kind,count] of [['sedan',4],['bus',8],['apc',8],['tandem',8],['ambulance',3]]){
    for(let seat=0;seat<count;seat++){
      const pose=frogPose(rig(kind,{action:'enter',age:0,seat}))
      assert.equal(Math.sign(pose.x),seatSide(kind,seat),kind+' seat '+seat)
    }
  }
})
