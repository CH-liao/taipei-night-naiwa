import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {World} from '../sim.js'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {makeFrog} from '../public/frog.js'
import {frogParts,frogPose} from '../public/shape.js'
import {humanVolumes} from '../public/stance.js'
import {seatPose,traceActor,vehiclePose} from '../public/rules.js'
import {followCamera} from '../public/camera.js'
import {delta,indexFrame,unpack,wireNumber} from '../public/sync.js'
import {busStop} from '../public/fleet-crew.js'
import {busStand,busSlots,busPoles,busFloor,poleX} from '../public/utility-bus.js'

const dt=1/30
const vehicle={id:'v1',hp:625,kind:'bus',x:0,y:0,z:0,yaw:0,speed:0,seats:Array(8).fill(null)}
const rider=(seat,v=vehicle)=>({id:'p1',vehicle:v.id,kind:v.kind,seat,hp:100,age:1,action:'drive',weapon:0,
  speed:v.speed,steer:v.steer,braking:v.braking,...seatPose(v,seat)})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
const bone=(model,name)=>model.getObjectByName(name).getWorldPosition(new Vector3())
const contains=(q,p)=>Math.hypot((p.x-q.x)/q.rx,(p.y-q.y)/q.ry,(p.z-q.z)/q.rz)<1

test('Bus has eight slots. The three aisle positions share actual floor, rails and first-person eye height',()=>{
  const bus=makeCar('bus'),body=bus.getObjectByName('coachwork')
  bus.userData.update(vehicle,0,dt,1)
  bus.updateMatrixWorld(true)
  const at=(origin,dir)=>new Raycaster(origin,dir,0,1).intersectObject(body)[0]?.point
  assert.equal(busSlots.length,8)
  for(const seat of busSlots.keys()){
    const actor=rider(seat),aisle=[1,3,5].includes(seat)
    assert.equal(busStand(actor),aisle)
    const camera=new PerspectiveCamera(65,16/9,.035,330)
    followCamera(camera)(actor,actor,{yaw:0,pitch:0,settings:{firstPerson:true}},new Map([[vehicle.id,vehicle]]),dt)
    close(camera.position.y-actor.y,aisle?1.426:1.06)
    if(!aisle)continue
    for(const d of [-1,1]){
      const floor=at(new Vector3(actor.x+d*.154,1,actor.z-d*.078),new Vector3(0,-1,0))
      close(floor.y,busFloor)
    }
    const post=at(new Vector3(actor.x,actor.y+1.201,actor.z+.36),new Vector3(-1,0,0))
    close(post.x,poleX+.0215)
    close(post.z,busPoles[(seat-1)/2])
  }
  bus.userData.dispose()
})

test('Standing people and frogs brace on turns and brakes with planted feet and a hand fixed to the pole',()=>{
  const human=person({id:'p1'}),frog=makeFrog('ped',36)
  let t=0
  for(const seat of [1,3,5])for(const speed of [17,-10,0])for(const steer of [-1,1])for(const braking of [1,0]){
    const v={...vehicle,speed,steer,braking,yaw:1.23,pitchRoad:.026,bankRoad:-.033}
    const s=rider(seat,v),n={...s,role:'ped',variant:36}
    const {pitch,lean}=vehiclePose(v)
    const rail=new Vector3(-.377,1.201,.36)
    for(const [m,a,hand,feet,volumes] of [[human,s,'leftFist',['leftFoot','rightFoot'],humanVolumes(s,false)],
        [frog,n,'hand-1',['foot-1','foot1'],frogParts(n)]]){
      m.position.copy(a)
      m.rotation.set(pitch,v.yaw,lean,'YXZ')
      m.userData.update(a,t+=dt,dt,seat===5?46:3)
      m.updateMatrixWorld(true)
      const grip=m.worldToLocal(bone(m,hand))
      close(grip.distanceTo(rail),0)
      assert.ok(volumes.some(q=>q.part==='arm'&&contains(q,grip)))
      for(const name of feet)close(m.worldToLocal(bone(m,name)).y,m===human?.089:.045)
      const head=volumes.find(q=>q.part==='head')
      if(speed)assert.ok(head.x*steer<-.071)
      if(speed&&braking)assert.ok(head.z*Math.sign(speed)>.073)
      const p=m.localToWorld(new Vector3().copy(head))
      const dir=new Vector3(1,0,0).applyQuaternion(m.quaternion)
      assert.equal(traceActor(p.addScaledVector(dir,-1),dir,a,v).part,'head')
    }
  }
  frog.userData.dispose()
})

test('Two station commuters and a player stand together, join late and release slots on leaving',()=>{
  const w=new World(),p=w.add('p1','甲')
  Object.assign(p,{x:43,y:0,z:-498})
  for(let i=0;i<390;i++)w.step(dt)
  const bus=w.vehicles.find(v=>v.id==='vStation'),driver=w.find(bus.seats[0])
  const commuters=['nShuttle','nShuttle2'].map(id=>w.find(id))
  assert.deepEqual(commuters.map(n=>n.seat).sort(),[1,3])
  assert.ok(commuters.every(busStand))
  w.board(p,bus,5)
  assert.ok(busStand(p))
  const wire=x=>JSON.parse(JSON.stringify(x,wireNumber)),client={},first=structuredClone(w.snapshot())
  unpack(wire({...first,full:true}),client)
  for(const a of [...commuters,p]){
    const copy=(a.role?client.npcs:client.players).get(a.id)
    assert.ok(busStand(copy))
    assert.equal(copy.seat,a.seat)
    assert.equal(client.vehicles.get(bus.id).seats[a.seat],a.id)
  }
  w.time+=25
  Object.assign(bus,{x:80,z:-483,yaw:-Math.PI/2,speed:0,lateral:0})
  for(let i=0;i<38;i++){w.time+=dt;busStop(bus,driver,w.time,dt,w)}
  assert.ok(w.leave(p))
  unpack(wire(delta(w.snapshot(),indexFrame(first),38,true)),client)
  for(const a of [...commuters,p]){
    const copy=(a.role?client.npcs:client.players).get(a.id)
    for(const actor of [a,copy]){
      assert.ok(!busStand(actor))
      assert.equal(actor.vehicle,null)
      assert.equal(actor.seat,-1)
      assert.equal(actor.kind,null)
      assert.equal(actor.action,'exit')
    }
    assert.ok(!bus.seats.includes(a.id))
    assert.ok(!client.vehicles.get(bus.id).seats.includes(a.id))
    assert.equal(a._.shuttle,undefined)
    assert.ok(a.z<bus.z)
    const z=bus.x-a.x
    assert.ok(Math.min(Math.abs(z-4.501),Math.abs(z+.548))<.49)
    if(a.role)assert.ok(frogPose(a).sides.every(q=>!q.grip))
  }
})
