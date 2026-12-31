import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {World} from '../sim.js'
import {person} from '../public/people.js'
import {makeFrog} from '../public/frog.js'
import {command} from '../missions.js'
import {diveLighting} from '../public/fleet-craft-depths.js'
import {stepDeck,deckPose,smoothDeck} from '../public/fleet-craft-deck.js'
import {followCamera,poseTrack} from '../public/camera.js'
import {lowSeat,seatedGrip} from '../public/seat-posture.js'
import {standing,saddle,riderGrip} from '../public/utility-riders.js'
import {humanVolumes,lowerStance} from '../public/stance.js'
import {frogPose,torsoPoint} from '../public/shape.js'
import {newCraft} from '../public/fleet-craft-data.js'
import {compassHeading} from '../public/fleet-craft-instruments.js'
import {craftInfo,craftTune} from '../public/fleet-craft-physics.js'
import {craftSpecs,craftPanes,seatPose,traceGlass,traceCar,nearestCar,repairCost} from '../public/rules.js'
import {parkedCraft,navigate,acquire,touchdown,dentCraft,canRollJet} from '../public/flight.js'
import {makeCar,warmCar} from '../public/cars.js'
import {delta,unpack,wireNumber} from '../public/sync.js'
import {water,airBounds} from '../public/map.js'
import {blockedByWall} from '../public/driving.js'

const river=water[0]
function fresh(kind,options={}){
  const marine=craftSpecs[kind].marine
  const site=marine?{x:river.x,y:river.y,z:-700,yaw:0}:{x:300,z:-940,y:0,yaw:Math.PI/2}
  const v=parkedCraft({kind,...site,...options},5)
  if(['gunship','tandem','heli'].includes(kind))pilot(v,{z:1},90)
  return v
}
function pilot(v,input,ticks,others=[],dt=1/30,onImpact=()=>assert.fail('unexpected impact '+v.kind)){
  for(let i=0;i<ticks;i++)navigate(v,input,dt,others,onImpact,()=>true)
}
const power={z:1,jump:true,sprint:true}
const movement=['x','y','z','yaw','pitch','bank','speed','vy','lateral','rpm','gear','deploy','energy']

for(const [kind,spec] of Object.entries(newCraft)){
  test(kind+' geometry, seats, pane damage and articulated parts',()=>{
    assert.equal(craftSpecs[kind],spec)
    const m=makeCar(kind),v=fresh(kind,{x:0,y:0,z:0,yaw:0})
    const art=warmCar(kind),body=m.getObjectByName('coachwork')
    assert.equal(body.geometry,art.closedFrame)
    assert.ok(body.geometry.index.count>950,kind+' missing hull details')
    const bbox=new T.Box3().setFromObject(body,true)
    assert.ok(bbox.max.x<=spec.w/2+.09 && bbox.min.x>=-spec.w/2-.09,kind+' width mismatch '+JSON.stringify(bbox))
    assert.ok(bbox.max.y<=spec.height+.09,kind+' height mismatch '+JSON.stringify(bbox))
    assert.ok(bbox.min.z>=-spec.d/2-.09&&bbox.max.z<=spec.d/2+.09,kind+' length mismatch '+JSON.stringify(bbox))
    for(const node of m.children)if(node.geometry){
      const g=node.geometry
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),node.name)
      assert.ok(g.index.array.every(ix=>ix<g.attributes.position.count))
    }
    assert.equal(v.seats.length,spec.seatOffsets.length)
    for(const [i,[x,y,z]] of spec.seatOffsets.entries()){
      const p=seatPose(v,i)
      assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<1e-5)
    }
    assert.ok(new Set(spec.seatOffsets.map(String)).size===spec.seats)
    const glass=m.getObjectByName('glass')
    for(const [index,g] of craftPanes(kind).entries()){
      const at=3*Math.floor(.39*g.indices.length/3)
      const triangle=new T.Triangle(...g.indices.slice(at,at+3).map(id=>new T.Vector3(...g.points[id])))
      const p=triangle.getMidpoint(new T.Vector3()),n=triangle.getNormal(new T.Vector3())
      const a=p.clone().addScaledVector(n,-.18),b=p.clone().addScaledVector(n,.18)
      assert.ok(traceGlass(a,b,[],[v]).some(h=>h.pane===index),kind+' missing glass contact '+index)
      const broken={...v,broken:1<<index}
      assert.ok(!traceGlass(a,b,[],[broken]).some(h=>h.pane===index))
      m.userData.update(broken,.25,.016,1)
      assert.equal(glass.geometry.drawRange.count,art.closedGlass.index.count-g.indices.length)
    }
    assert.ok([.25,.5,.7].some(k=>Number.isFinite(traceCar({x:0,y:k*spec.height,z:12},{x:0,y:0,z:-1},v))))
    for(const t of [0,.25,.5,.75,1]){
      m.userData.update({...v,deploy:t,gear:1-t,rpm:t,speed:t*spec.speed},t,.25,3)
      m.updateMatrixWorld(true)
      m.traverse(n=>assert.ok(n.matrixWorld.elements.every(Number.isFinite),n.name))
    }
    m.userData.dispose()
  })
  test(kind+' powered travel, deterministic integrated steps and replay',()=>{
    const v=fresh(kind)
    if(kind==='skycar')v.mode=1
    pilot(v,power,spec.runway?210:150)
    assert.ok(v.speed>2,kind+' no thrust')
    if(!spec.marine&&kind!=='maglev'&&kind!=='lumen')assert.ok(v.y>2)
    if((kind==='maglev'||kind==='lumen'))assert.ok(v.y>.1&&v.y<1)
    const visible={...v}
    delete visible._
    const split=structuredClone(v),copy=JSON.parse(JSON.stringify(visible,wireNumber))
    const input={...power,x:-.64}
    pilot(v,input,1)
    pilot(copy,input,1,[visible])
    pilot(split,input,4,[],1/120)
    for(const key of movement){
      assert.ok(Math.abs(v[key]-split[key])<1e-7,kind+' substep discrepancy '+key)
      assert.ok(Math.abs(v[key]-copy[key])<.005,kind+' replay discrepancy '+key)
    }
    assert.ok(v.spin>0)
    if(!spec.marine)assert.ok(Number.isFinite(touchdown(v,7).damage))
  })
}


test('runway lift, high pitch loss of airspeed, stall recovery and wheel contact',()=>{
  for(const kind of ['stealth','bizjet']){
    const v=fresh(kind)
    pilot(v,{jump:true},25)
    assert.equal(v.y,0)
    pilot(v,power,210)
    assert.ok(!v.grounded&&v.gear<.1&&v.vy>0)
    const disoriented={...v,y:100,speed:11,vy:15}
    pilot(disoriented,power,1)
    assert.ok(disoriented.stall)
    pilot(disoriented,power,120)
    assert.equal(disoriented.stall,false)
    const level={...v,bank:0,pitch:0,lateral:0}
    assert.ok(touchdown({...level,gear:0},3).damage>touchdown({...level,gear:1},3).damage)
  }
})

test('tandem hoist slows and lengthens braking under cargo weight',()=>{
  const empty=fresh('tandem'),loaded=fresh('tandem')
  loaded.load=1
  pilot(empty,power,85)
  pilot(loaded,power,85)
  assert.ok(loaded.y<empty.y && loaded.speed<empty.speed)
  loaded.speed=empty.speed
  pilot(empty,{},30)
  pilot(loaded,{},30)
  assert.ok(loaded.speed>empty.speed)
})

test('Ducted fighter rolls before rotation, fans rotate progressively and road wings are interlocked by obstacles',()=>{
  const v=fresh('vtol')
  pilot(v,{jump:true},40)
  assert.ok(v.grounded&&v.y===0)
  pilot(v,power,180)
  assert.ok(v.y>4)
  v.mode=1
  pilot(v,power,20)
  assert.ok(v.deploy>.1&&v.deploy<.5)
  pilot(v,power,60)
  assert.equal(v.deploy,1)
  const car=fresh('skycar')
  const neighbour=fresh('maglev',{z:-937.4})
  neighbour.id='other'
  car.mode=1
  pilot(car,{jump:true},90,[neighbour])
  assert.ok(car.grounded&&car.deploy===0)
  car.mode=1
  pilot(car,{jump:true},90)
  assert.ok(car.y>5&&car.deploy===1)
  car.mode=0
  pilot(car,{},10)
  assert.equal(car.deploy,1)
  for(let i=0;i<420&&!car.grounded;i++)
    pilot(car,{crouch:car.vy> -1.9},1,[],1/30,(_n,_u,hit)=>assert.equal(hit.damage,0))
  assert.ok(car.grounded)
  pilot(car,{},18)
  assert.ok(car.deploy>0&&car.deploy<1)
  pilot(car,{},50)
  assert.equal(car.deploy,0)
})

test('jetpack spends pack energy then limits emergency descent and recharges',()=>{
  const v=fresh('jetpack')
  pilot(v,{jump:true},40)
  v.energy=.001
  pilot(v,{jump:true},40)
  assert.equal(v.energy,0)
  assert.ok(v.vy<0&&v.vy>-3)
  pilot(v,{},280,[],1/30,(_n,_u,hit)=>assert.equal(hit.damage,0))
  assert.ok(v.grounded&&v.energy>.5)
})

test('submarine descent stops at bed, releases to neutral trim, surfaces on pilot loss',()=>{
  const v=fresh('sub')
  pilot(v,{crouch:true},210,[],1/30,n=>assert.ok(n>0))
  assert.ok(v.y<river.y-1&&v.y>river.y-river.depth)
  pilot(v,{jump:true},22)
  pilot(v,{},30)
  const y=v.y
  pilot(v,{},50)
  assert.equal(v.y,y)
  pilot(v,null,290)
  assert.equal(v.y,river.y)
  assert.ok(v.grounded)
})

test('stealth target breaks acquisition earlier than a conventional jet',()=>{
  const near=fresh('stealth',{y:60,x:0,z:30})
  const far={...near,z:140}
  const pilot={x:0,y:60,z:0,yaw:0,kind:'hoverbike'}
  const aim={aim:true,yaw:0,pitch:0}
  assert.equal(acquire(pilot,pilot,aim,[],[far]),undefined)
  assert.equal(acquire(pilot,pilot,aim,[],[near]),near)
  const jet={...far,kind:'jet'}
  assert.equal(acquire(pilot,pilot,aim,[],[jet]),jet)
})


test('deck passengers move in local coordinates on a rolling yacht and keep their reserved seats over packed snapshots',()=>{
  const v=fresh('yacht'),peers=[{},{}]
  v.seats=['captain','navigator','first','second',null,null,null,null]
  const inputs={navigator:{z:-1},first:{z:1},second:{z:-1}}
  const synchronize=()=>{
    const body={...v}
    delete body._
    const wire=JSON.stringify(delta({craft:[body]},peers[0],1,true),wireNumber)
    for(const peer of peers)unpack({...JSON.parse(wire),steps:1},peer)
    const [a,b]=peers.map(p=>p.craft.get(v.id))
    assert.deepEqual(a.deck,b.deck)
    assert.deepEqual(a.seats,v.seats)
    for(const i of [0,1,2,3]){
      const local=seatPose(v,i),remote=seatPose(a,i)
      assert.ok(Math.hypot(local.x-remote.x,local.y-remote.y,local.z-remote.z)<.004)
    }
  }
  synchronize()
  for(let j=0;j<32;j++){
    pilot(v,{z:1,x:.4},1)
    const last=v.deck
    v.deck=stepDeck(v,id=>inputs[id],1/30)
    if(last){
      assert.ok(Math.abs(smoothDeck(last,v.deck,.5)[2][2]-(last[2][2]+v.deck[2][2])*.5)<1e-6)
      assert.ok(last[2]!==v.deck[2])
    }
    synchronize()
  }
  assert.equal(deckPose(v,0),null)
  assert.ok(deckPose(v,1)[1]>3&&deckPose(v,1)[2]<0)
  assert.ok(deckPose(v,2)[2]>2.4&&deckPose(v,3)[2]<-1.7)
  inputs.first={crouch:true}
  v.deck=stepDeck(v,id=>inputs[id],1/30)
  assert.equal(deckPose(v,2)[5],0)
  v.seats[2]='new'
  assert.equal(deckPose(v,2),null)
  v.deck=stepDeck(v,()=>({}),1/30)
  synchronize()
  v.seats.fill(null)
  v.deck=stepDeck(v,()=>({}),1/30)
  assert.equal(v.deck,null)
  synchronize()
})

test('submerged camera, underwater seabed material, headlamp and resurfacing work without loading the river before a dive',()=>{
  const scene=new T.Scene(),sky=new T.Object3D(),cam=new T.PerspectiveCamera(60,16/9,.03,400)
  scene.background=new T.Color(0xcccccc)
  scene.fog=new T.FogExp2(0xcccccc,.01)
  const light=diveLighting(scene,sky,{material:{uniforms:{clock:{value:1}}}},new T.Texture())
  const v=fresh('sub'),craft=new Map([[v.id,v]])
  const me={id:'a',kind:'sub',vehicle:v.id,seat:0,hp:100}
  const chase=followCamera(cam)
  cam.position.copy(v)
  light(cam,{craft})
  assert.equal(scene.children.length,0)
  pilot(v,{crouch:true},57)
  pilot(v,{},23)
  for(const firstPerson of [false,true]){
    for(let j=0;j<35;j++)chase(seatPose(v,0),me,{settings:{firstPerson},pitch:-.17,yaw:0},new Map(),1/60,craft)
    assert.ok(cam.position.y<river.y-.03)
    light(cam,{craft})
    assert.equal(scene.children.length,1)
    assert.equal(sky.visible,false)
    const bed=scene.children[0]
    assert.ok(bed.visible)
    assert.ok(bed.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(bed.userData.lamp.distanceTo(v)<3)
    assert.ok(scene.fog.density>.029)
  }
  v.expired=true
  pilot(v,{crouch:true,brake:true},200)
  assert.equal(v.y,river.y)
  cam.position.y=3
  light(cam,{craft})
  assert.equal(sky.visible,true)
  assert.equal(scene.children[0].visible,false)
})

test('combined jump/brake binding does not arrest takeoff or prevent rotor strafing',()=>{
  for(const kind of ['heli','jet','hoverbike','gunship','tandem','vtol','jetpack','skycar','bizjet','stealth']){
    const v=fresh(kind)
    if(kind==='skycar')v.mode=1
    pilot(v,{...power,brake:true},205)
    assert.ok(v.speed>(kind==='jetpack'?11.99:15)&&v.y>3,kind)
    if(['heli','hoverbike','gunship','tandem','jetpack'].includes(kind)){
      const yaw=v.yaw
      pilot(v,{jump:true,brake:true,crouch:true,x:1},24)
      assert.equal(v.yaw,yaw)
      assert.ok(v.lateral< -1)
    }
  }
})


test('airport hangars admit aircraft at door height and block lintels, roofs, side panels and back walls',()=>{
  for(let i=0;i<4;i++){
    const x=717+i*57
    const at=(dx,y,z)=>blockedByWall(fresh('bizjet',{x:x+dx,y,z,yaw:0}),craftSpecs.bizjet,null,airBounds)
    assert.equal(at(0,0,-737),null,'centre of hangar door')
    assert.equal(at(0,0,-713),null,'parking space')
    assert.equal(at(0,14.1,-713),null,'flight above roof')
    assert.ok(at(0,10,-737),'lintel')
    assert.ok(at(0,12,-713),'roof')
    assert.ok(at(0,0,-689),'back wall')
    for(const d of [-1,1]){
      assert.ok(at(d*15,0,-737),'door jamb')
      assert.ok(at(d*21,0,-713),'side wall')
    }
    const v=fresh('bizjet',{x,y:0,z:-748,yaw:0})
    v.speed=49
    let hit=false
    pilot(v,{z:1},48,[],1/30,()=>hit=true)
    assert.ok(hit&&v.z< -689-craftSpecs.bizjet.d/2,'high-speed impact stops before the back wall')
  }
})

test('mounting the pack closes both harness halves around the standing pilot and opens them again on exit',()=>{
  const model=makeCar('jetpack'),v=fresh('jetpack')
  const straps=model.children.filter(m=>m.name==='harness')
  assert.equal(straps.length,2)
  const opening=()=>Math.abs(straps[0].rotation.y-straps[1].rotation.y)
  const open=opening()
  v.seats[0]='pilot'
  model.userData.update(v,.18,.18,0)
  assert.ok(opening()>0&&opening()<open)
  model.userData.update(v,.5,.32,0)
  assert.equal(opening(),0)
  v.seats[0]=null
  model.userData.update(v,1.1,.6,0)
  assert.equal(opening(),open)
  model.userData.dispose()
})

test('shallow banks stop five kinds of watercraft and each can reverse back to deep water',()=>{
  for(const kind of ['boat','jetski','yacht','catamaran','sub']){
    const edge=river.x+river.w/2-craftSpecs[kind].d/2
    const v=fresh(kind,{x:edge-5,yaw:Math.PI/2})
    pilot(v,{z:.33},270)
    assert.ok(v.aground&&v.x<=edge&&v.speed===0,kind)
    const start=v.x
    pilot(v,{z:-1},45)
    assert.ok(!v.aground&&v.x<start-.5,kind)
  }
})

for(const kind of Object.keys(newCraft).filter(k=>!newCraft[k].facility)){
  test(kind+' · eight same-tick craft orders, walkable delivery markers and F seat assignment',()=>{
    const w=new World()
    const pilots=Array.from({length:8},(_,i)=>w.add('pilot'+i,'試車'+i))
    for(const p of pilots){
      p.garage=[kind]
      command({world:w},p.id,'callCraft',kind)
    }
    const fleet=w.craft.filter(v=>v.summoned)
    assert.equal(fleet.length,8,'eight deliveries required')
    for(const p of pilots){
      const v=fleet.find(a=>a.owner===p.id)
      assert.equal(v.kind,kind)
      const event=w.events.findLast(e=>e.type==='craftDelivery'&&e.id===p.id)
      assert.equal(event.vehicle,v.id)
      // Feed the actual navigation marker to both the prompt and F action.
      const {x,y,z,name}=event
      Object.assign(p,{x,y,z,yaw:Math.atan2(v.x-x,v.z-z)})
      assert.ok(w.free(p,{...p}),name+' unsafe approach')
      assert.equal(nearestCar(p,w.vehicles,w.craft,w.players),v,name)
      w.act(p.id,'enter')
      settleDoor(w,p)
      assert.equal(p.vehicle,v.id,name)
      assert.equal(v.seats[0],p.id,name)
    }
    w.step(1/30)
    for(const p of pilots){
      const v=fleet.find(a=>a.owner===p.id)
      assert.equal(p.vehicle,v.id)
      assert.equal(v.seats[0],p.id)
    }
  })
}

test('fixed-wing heavy landing buckles visible struts but preserves takeoff before and after repair',()=>{
  for(const kind of ['jet','stealth','bizjet']){
    const w=new World(),p=w.add('tester','試飛員'),v=fresh(kind,{y:.06})
    v.id='c651'
    w.craft.push(v)
    w.board(p,v,0)
    Object.assign(v,{grounded:false,speed:29,vy:-10})
    const command=(input,n)=>{
      for(let j=0;j<n;j++){w.input(p.id,input);w.step(1/30)}
    }
    command({crouch:true},1)
    const landing=w.events.find(e=>e.id===v.id&&e.type==='crash')
    assert.equal(landing.part,'gear')
    assert.equal(landing.landing,'hard')
    assert.ok(v.hp&&v.hp<craftSpecs[kind].hp&&v.gearBent)
    const damaged={...v,_:{}},intact={...v,hp:craftSpecs[kind].hp,gearBent:0,_:{}}
    for(const sample of [damaged,intact])pilot(sample,power,210)
    assert.ok(damaged.y>1&&!damaged.grounded)
    for(const key of ['speed','vy','y','x','z','pitch','bank','yaw'])assert.equal(damaged[key],intact[key])
    command({brake:true},120)
    assert.ok(v.grounded&&v.gear===1&&v.gearBent&&v.speed===0)
    assert.deepEqual(touchdown(v,2),touchdown({...v,gearBent:0},2))
    const cost=repairCost(v)
    assert.ok(cost>0)
    p.money=cost
    w.act(p.id,'repair')
    assert.equal(p.money,0)
    assert.equal(v.hp,craftSpecs[kind].hp)
    assert.equal(v.gearBent,0)
    command({},50)
    assert.equal(v.gear,1)
    command(power,210)
    assert.ok(v.y>1&&!v.grounded)
  }
})

test('ducted fighter needs airspeed to recover from stall in either mode',()=>{
  const v=fresh('vtol',{y:125})
  Object.assign(v,{grounded:false,deploy:1,mode:1,speed:9})
  pilot(v,{},20)
  assert.ok(v.stall&&v.vy<0)
  const recovery=structuredClone(v)
  pilot(recovery,power,90)
  assert.ok(!recovery.stall&&recovery.vy>0)
  v.mode=0
  pilot(v,{jump:true},92)
  assert.ok(v.stall&&v.deploy===0&&v.vy<0)
})

test('new pilot and passenger seats leave headroom under the actual canopy, roof or glass',()=>{
  const pilot=person({id:'pilot'})
  let seats=0
  for(const [kind,s] of Object.entries(newCraft)){
    const model=makeCar(kind)
    model.updateMatrixWorld(true)
    for(const [seat,[x,y,z]] of s.seatOffsets.entries()){
      pilot.userData.update({id:'pilot',hp:100,speed:12,vehicle:'v',action:'drive',kind,seat,
        age:1,weapon:0,yaw:0,pitch:0},1,1/30)
      pilot.updateMatrixWorld(true)
      const box=new T.Box3().setFromObject(pilot,true)
      assert.ok(y+box.min.y>0,kind+' feet below contact')
      if(craftPanes(kind).length){
        for(const offset of [-.18,0,.18]){
          const point=new T.Vector3(x+offset,y+.924,z)
          const ray=new T.Raycaster(point,new T.Vector3(0,1,0),0,kind==='hive'?4:2)
          const hit=ray.intersectObjects(model.children.filter(m=>m.visible))[0]
          assert.ok(hit&&hit.point.y>y+box.max.y+.015,kind+' head clearance for seat '+seat)
        }
      }
      seats++
    }
    model.userData.dispose()
  }
  assert.equal(seats,50)
  pilot.userData.dispose?.()
})

test('standing saloon and bridge walkers clear the raised cabin roofs',()=>{
  const model=makeCar('yacht'),v=fresh('yacht')
  model.updateMatrixWorld(true)
  v.seats[1]='mate'
  v.seats[2]='guest'
  for(let j=0;j<89;j++){
    v.deck=stepDeck(v,id=>({z:id==='mate'?-1:1}),1/30)
    for(const seat of [1,2]){
      const [x,y,z]=deckPose(v,seat)
      const probe=new T.Raycaster(new T.Vector3(x,y+1.17,z),new T.Vector3(0,1,0),0,2)
      const hit=probe.intersectObjects(model.children.filter(m=>m.visible))[0]
      assert.ok(hit&&hit.point.y-y>1.84,'standing clearance '+JSON.stringify([seat,x,y,z,hit?.point.y]))
    }
  }
  model.userData.dispose()
})

test('the forward gunship seat controls targeting while the pilot alone steers',()=>{
  const w=new World(),v=fresh('gunship',{yaw:0})
  v.id='c651'
  w.craft.push(v)
  const pilot=w.add('pilot','駕駛'),gunner=w.add('gunner','協同'),target=w.add('target','目標')
  w.board(pilot,v,0)
  w.board(gunner,v,1)
  const bike=parkedCraft({kind:'hoverbike',x:v.x,z:v.z+27,yaw:0},902)
  w.craft.push(bike)
  w.board(target,bike,0,true)
  const aim={aim:true,yaw:0,pitch:0}
  const step=(a,b,n)=>{
    for(let i=0;i<n;i++){
      w.input(pilot.id,a)
      w.input(gunner.id,b)
      w.step(1/30)
    }
  }
  step(aim,{z:1,x:1},30)
  assert.ok(!v.speed&&!v.spin&&!v.lock)
  step({},{...aim,z:1,x:-1},29)
  assert.ok(!v.lock&&!v.target)
  step({...aim,fire:true},aim,1)
  assert.equal(w.projectiles.length,0)
  step({},{...aim,fire:true},1)
  assert.equal(w.projectiles[0]?.by,gunner.id)
  assert.equal(w.projectiles[0]._?.gun?.voice,'chain')
  assert.deepEqual([v.gunWait,v.rounds],[0,1])
})

test('bizjet passenger stair and tandem cargo ramp are pilot-operated and close under power',()=>{
  for(const kind of ['bizjet','tandem']){
    const w=new World(),v=fresh(kind)
    v.id='c651'
    w.craft.push(v)
    const pilot=w.add('pilot','駕駛'),other=w.add('other','乘客')
    w.board(pilot,v,0)
    w.board(other,v,1)
    const command=(input,n)=>{
      for(let j=0;j<n;j++){w.input(pilot.id,input);w.step(1/30)}
    }
    w.act(other.id,'equipment','mode')
    assert.equal(v.mode,0)
    w.act(pilot.id,'equipment','mode')
    command({},10)
    assert.ok(v.deploy>0&&v.deploy<.5)
    command({},33)
    assert.equal(v.deploy,1)
    if(kind==='tandem')assert.equal(v.load,1)
    const m=makeCar(kind),door=m.getObjectByName(kind==='tandem'?'tailRamp':'cabinDoor')
    m.userData.update(v,1,1/30,0)
    assert.ok(door.rotation.x< -1.5||door.rotation.z< -1.5)
    command({z:1},60)
    assert.equal(v.deploy,0)
    w.act(pilot.id,'equipment','mode')
    assert.equal(v.mode,1)
    m.userData.update(v,3,1/30,0)
    assert.equal(Math.abs(door.rotation.x)+Math.abs(door.rotation.z),0)
    m.userData.dispose()
  }
})

test('magnetic rings drift further under braking, jet-steering depends on throttle and the yacht has the largest turn radius',()=>{
  const ring=fresh('maglev')
  pilot(ring,{z:1},50)
  const dry=structuredClone(ring)
  pilot(ring,{x:-1,z:1,brake:true},26)
  pilot(dry,{x:-1,z:1},26)
  assert.ok(Math.abs(ring.lateral)>Math.abs(dry.lateral))
  const bike=fresh('jetski'),ship=fresh('yacht')
  const radius=v=>v.speed/Math.abs(v.spin)
  bike.speed=ship.speed=10
  const coasting=structuredClone(bike)
  pilot(bike,{z:.7,x:-1},13)
  pilot(coasting,{x:-1},13)
  pilot(ship,{z:.7,x:-1},13)
  assert.ok(bike.spin>coasting.spin*2)
  assert.ok(radius(ship)>radius(bike)*3)
})

test('all hull finishes respond to local impact zones without affecting another craft, repaired hulls release private geometry',()=>{
  for(const [kind,s] of Object.entries(craftSpecs)){
    const v=fresh(kind,{x:0,z:0,yaw:Math.PI/2}),first=makeCar(kind),second=makeCar(kind)
    const hull=first.getObjectByName('coachwork'),other=second.getObjectByName('coachwork')
    assert.equal(hull.geometry,other.geometry)
    dentCraft(v,{x:1,z:0},s.hp*.31)
    const previous=v.damage
    assert.equal(previous.front,.62)
    first.userData.update(v,1,1/30,0)
    assert.notEqual(hull.geometry,other.geometry,kind)
    const panel=hull.geometry.attributes
    assert.ok(panel.position.array.some((p,i)=>p!==other.geometry.attributes.position.array[i]),kind)
    assert.ok(panel.color.array.some((p,i)=>p!==other.geometry.attributes.color.array[i]),kind)
    let released=0
    hull.geometry.addEventListener('dispose',()=>released++)
    dentCraft(v,{x:0,z:1},s.hp*.23)
    assert.ok(v.damage.left>0)
    assert.equal(previous.left,undefined)
    first.userData.update(v,2,1/30,0)
    v.damage=null
    first.userData.update(v,3,1/30,0)
    assert.equal(hull.geometry,other.geometry)
    assert.equal(released,1)
    first.userData.dispose()
    second.userData.dispose()
  }
})

test('replacement deliveries retain real hull impacts and strut state until a paid repair',()=>{
  for(const kind of ['sub','bizjet']){
    const w=new World(),p=w.add('tester','測試')
    p.garage=[kind,'heli']
    const order=k=>{
      command({world:w},p.id,'callCraft',k)
      const v=w.craft.find(v=>v.owner===p.id&&v.summoned)
      assert.equal(v.kind,k)
      w.time+=16
      return v
    }
    const v=order(kind)
    w.dent(v,45,null,{x:v.x+Math.sin(v.yaw),z:v.z+Math.cos(v.yaw)})
    if(kind==='bizjet')v.gearBent=1
    assert.ok(v.damage.front>0)
    const other=order('heli')
    assert.equal(other.damage,null)
    const returned=order(kind)
    assert.equal(returned.hp,v.hp)
    assert.equal(returned.damage.front,v.damage.front)
    assert.equal(returned.gearBent,v.gearBent)
    assert.notEqual(returned.id,v.id)
    w.board(p,returned,0)
    p.money=repairCost(returned)
    w.act(p.id,'repair')
    assert.equal(p.money,0)
    assert.equal(returned.hp,craftSpecs[kind].hp)
    assert.equal(returned.damage.front,0)
    assert.ok(!returned.gearBent)
  }
})

test('VTOL rotating shrouds and their fans clear the ramp throughout the 90-degree transition',()=>{
  const v=fresh('vtol'),model=makeCar(v.kind)
  const ducts=model.children.filter(m=>m.name==='duct')
  const fans=model.children.filter(m=>m.name==='liftFan')
  assert.equal(ducts.length,2)
  assert.equal(fans.length,2)
  for(let j=0;j<=90;j++){
    v.deploy=j/90
    v.rpm=.8
    model.userData.update(v,j/30,1/30,0)
    model.updateMatrixWorld(true)
    for(const node of [...ducts,...fans]){
      const bounds=new T.Box3().setFromObject(node,true)
      assert.ok(bounds.min.y>.05&&bounds.max.y<=craftSpecs.vtol.height)
      assert.ok(Math.abs(node.rotation.x-j*Math.PI/180)<1e-6)
    }
    assert.equal(ducts[0].position.y,fans[0].position.y)
  }
  model.userData.dispose()
})

test('cockpit telemetry follows map north, depth and actual actuator state, and updates only for the pilot',t=>{
  assert.deepEqual([Math.PI,Math.PI/2,0,-Math.PI/2,-Math.PI].map(compassHeading),[0,90,180,270,0])
  const doc=globalThis.document,labels=new Set()
  t.after(()=>{if(doc===undefined)delete globalThis.document;else globalThis.document=doc})
  const ctx={save(){},restore(){},rotate(){},fillRect(){},translate(){},strokeRect(){},
    beginPath(){},arc(){},clip(){},fill(){},moveTo(){},lineTo(){},fillText(text){labels.add(text)}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  for(const kind of Object.keys(craftSpecs)){
    const m=makeCar(kind),v=fresh(kind)
    v.y=kind==='sub'?water[0].y-5:0
    v.yaw=Math.PI/2
    v.deploy=1
    labels.clear()
    m.userData.update(v,1,1/30,0,1)
    assert.equal(labels.size,0)
    m.userData.update(v,2,1/30,0,0)
    assert.ok(labels.has('KM/H'),kind)
    if(kind==='boat'||craftSpecs[kind].marine){
      for(const letter of 'NESW')assert.ok(labels.has(letter))
      assert.ok(labels.has(kind==='sub'?'5.0':90))
    }
    if(kind==='jetpack')assert.ok(labels.has(100))
    if((kind==='maglev'||kind==='lumen'))assert.ok(labels.has('GAP CM'))
    if(kind==='vtol')assert.ok(labels.has('CRUISE'))
    if(kind==='skycar')assert.ok(labels.has('FLY'))
    labels.clear()
    m.userData.update(v,2.01,1/30,0,0)
    assert.equal(labels.size,0)
    m.userData.update(v,3,1/30,0,1)
    assert.equal(m.getObjectByName('navigationDisplay').visible,false)
    m.userData.dispose()
  }
})

test('stationary magnetic cushion permits service and normal F exit, never at altitude or with speed',()=>{
  const w=new World(),p=w.add('pilot','測試'),v=fresh('maglev')
  w.craft.push(v)
  w.board(p,v,0)
  w.dent(v,39)
  p.money=repairCost(v)
  for(let j=0;j<55;j++)w.step(1/30)
  assert.ok(!v.grounded&&Math.abs(v.y-.25)<.01)
  const paid=p.money
  for(const [y,speed,vy] of [[.6,0,0],[.25,5,0],[.23,0,-2]]){
    Object.assign(v,{y,speed,vy})
    w.act(p.id,'repair')
    assert.equal(p.money,paid)
    w.act(p.id,'enter')
    settleDoor(w,p)
    assert.ok(p.exitConfirm&&p.vehicle===v.id)
    p.exitConfirm=0
  }
  Object.assign(v,{y:.25,speed:0,vy:0})
  w.act(p.id,'repair')
  assert.equal(p.money,0)
  assert.equal(v.hp,craftSpecs.maglev.hp)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.ok(!p.vehicle&&!p.parachute&&!p.swimming)
  assert.equal(p.y,0)
  for(let j=0;j<24;j++)w.step(1/30)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,v.id)
})

test('a damaged pressure dome keeps ascent, descent and thrust under pilot control',()=>{
  const v=fresh('sub',{y:river.y-8})
  const intact=fresh('sub',{y:river.y-8})
  const descend={crouch:true,z:1,sprint:true}
  v.broken=1
  for(const sample of [v,intact]){
    pilot(sample,descend,24)
    pilot(sample,{z:1,sprint:true},136)
  }
  assert.ok(v.y<river.y-8&&v.speed>craftSpecs.sub.speed*.7)
  for(const key of movement)assert.equal(v[key],intact[key])
  assert.equal(v.broken,1)
  v.broken=0
  pilot(v,{z:1,jump:true,sprint:true},30)
  pilot(v,descend,30)
  assert.ok(v.y<river.y-5&&v.speed>craftSpecs.sub.speed*.7)
  const reverse=fresh('sub',{y:river.y-8})
  pilot(reverse,{z:-1},60)
  assert.equal(reverse.speed,-5)
  reverse.broken=1
  pilot(reverse,{z:-1,crouch:true},24)
  pilot(reverse,{z:-1},96)
  assert.equal(reverse.speed,-5)
  assert.ok(reverse.y<river.y-8)
  pilot(reverse,{jump:true},180)
  assert.equal(reverse.y,river.y)
})

test('yacht route from saloon to bow and stern follows the actual teak and clears the front panes',()=>{
  const v=fresh('yacht',{x:0,y:0,z:0})
  v.seats[2]='guest'
  const m=makeCar(v.kind)
  m.userData.update(v,1,1/30,0,0)
  m.updateMatrixWorld(true)
  const solids=m.children.filter(mesh=>mesh.visible)
  function walk(command,ticks){
    for(let i=0;i<ticks;i++){
      v.deck=stepDeck(v,()=>command,1/30)
      const [x,y,z]=deckPose(v,2)
      const soles=new T.Vector3(x,y+.082,z)
      const up=new T.Raycaster(soles,new T.Vector3(0,1,0),0,1.756)
      const down=new T.Raycaster(soles,new T.Vector3(0,-1,0),0,.224)
      assert.equal(up.intersectObjects(solids).length,0,'obstruction at '+soles.toArray())
      assert.ok(down.intersectObjects(solids).length,'missing deck at '+soles.toArray())
    }
    return deckPose(v,2)
  }
  const besideDoor=walk({z:1},40)
  assert.ok(besideDoor[2]>3&&besideDoor[2]<3.05&&besideDoor[5]===0)
  assert.ok(Math.abs(walk({x:-1},11)[0])<.03)
  const bow=walk({z:1},88)
  assert.ok(bow[2]===7.94&&bow[1]>1.91)
  walk({z:-1},80)
  walk({x:1},11)
  const platform=walk({z:-1},170)
  assert.ok(platform[2]===-8.264&&platform[1]<.64)
  m.userData.dispose()
})

test('low cockpit screens are legible across the active display from the reclined eye point',t=>{
  const doc=globalThis.document
  t.after(()=>{if(doc===undefined)delete globalThis.document;else globalThis.document=doc})
  const ctx={save(){},restore(){},rotate(){},fillRect(){},translate(){},strokeRect(){},
    beginPath(){},arc(){},clip(){},fill(){},moveTo(){},lineTo(){},fillText(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  for(const kind of ['skycar','catamaran']){
    const m=makeCar(kind),v=fresh(kind,{yaw:0})
    m.userData.update(v,1,1/30,0,0)
    m.updateMatrixWorld(true)
    const display=m.getObjectByName('navigationDisplay')
    const {seatX:x,seatY:y,seatZ:z}=craftSpecs[kind]
    const camera=new T.PerspectiveCamera(60,16/9,.01,10)
    const me={vehicle:'v',kind,seat:0,hp:100}
    const input={settings:{firstPerson:true},pitch:-.105,yaw:0}
    followCamera(camera)(seatPose(v,0),me,input,new Map(),1/60,new Map([['v',v]]))
    camera.position.sub(v)
    camera.updateMatrixWorld(true)
    const visible=m.children.filter(mesh=>mesh.visible)
    function first(eye,target){
      const sight=new T.Raycaster(eye,target.clone().sub(eye).normalize(),0,eye.distanceTo(target)+.003)
      return sight.intersectObjects(visible)[0]
    }
    for(const eye of [new T.Vector3(-x,y+.905,z-.025),camera.position]){
      for(const u of [-.45,-.225,0,.225,.45])for(const w of [-.45,0,.45]){
        const target=display.localToWorld(new T.Vector3(u,w,0))
        assert.equal(first(eye,target)?.object.name,'navigationDisplay',kind+' instrument obscured at '+[u,w])
      }
    }
    for(const side of [-1,1]){
      const grip=new T.Vector3(...seatedGrip(lowSeat(kind),side,0)).add(new T.Vector3(-x,y,z))
      const contact=first(camera.position,grip)
      assert.equal(contact?.object.name,'coachwork')
      assert.ok(contact.point.distanceTo(grip)<.06,kind+' grip does not reach handle')
      const screen=grip.project(camera)
      assert.ok(Math.abs(screen.x)<1&&screen.y>-1&&screen.y<-.55,kind+' grip out of view')
    }
    m.userData.dispose()
  }
})

test('road wheels, splitter, diffuser and extended wing tips touch the ground independently',()=>{
  const car=fresh('skycar',{yaw:0}),m=makeCar('skycar')
  for(const deploy of [0,1]){
    m.userData.update({...car,deploy},1,1/30,0,0)
    const wheels=m.children.filter(n=>n.name==='roadWheel')
    const doors=m.children.filter(n=>n.name==='wheelDoor')
    assert.equal(wheels.length,4)
    assert.equal(doors.length,4)
    assert.ok(wheels.every(n=>n.visible===!deploy))
    assert.ok(doors.every(n=>n.visible===!!deploy))
    const contact=touchdown({...car,deploy},1)
    assert.equal(contact.part,'gear')
    assert.equal(contact.damage,0)
    assert.ok(wheels.some(w=>Math.hypot(w.position.x+car.x-contact.x,w.position.z+car.z-contact.z)<.001))
    for(const pitch of [-.24,.26]){
      const hit=touchdown({...car,deploy,pitch},1)
      assert.equal(hit.part,'belly')
      assert.ok(hit.damage>0&&Math.sign(hit.z-car.z)===-Math.sign(pitch))
    }
    for(const bank of [-.6,.6]){
      const hit=touchdown({...car,deploy,bank},1)
      assert.equal(hit.part,deploy?'wing':'gear')
      assert.equal(Math.sign(hit.x-car.x),-Math.sign(bank))
      assert.ok(deploy?hit.damage>0:hit.damage===0)
    }
  }
  m.userData.dispose()
})

for(const kind of Object.keys(craftSpecs)){
  test(kind+' · six real liveries, pearl, matte and tint are local to each hull',()=>{
    const model=makeCar(kind),other=makeCar(kind)
    const body=model.getObjectByName('coachwork'),glass=model.getObjectByName('glass')
    const paint=body.material,pane=glass?.material
    const panels=model.children.filter(m=>m.material===paint&&m.name!=='rotorWash')
    const v=fresh(kind)
    const update=(style,kit)=>model.userData.update({...v,style,kit},1,1/30,0)
    const swatches=new Set()
    const slots=body.geometry.attributes.uv.array
    let enamel=0
    for(let j=0;j<slots.length;j+=2)if(slots[j]>=26&&slots[j]<51)enamel++
    assert.ok(enamel>=120,kind+' has too little enamel for its livery')
    assert.equal(!!glass,craftPanes(kind).length>0)
    for(let style=0;style<6;style++){
      update(style,0)
      const map=body.material.map
      swatches.add(map.image.data.slice(4,7).join())
      update(style,1)
      const pearl=body.material
      update(style,2|128)
      assert.equal(body.material.map,map)
      assert.ok(body.material.shininess<pearl.shininess&&body.material.reflectivity<pearl.reflectivity)
      for(const m of panels)assert.equal(m.material,body.material,m.name)
      assert.equal(other.getObjectByName('coachwork').material,paint)
      if(glass){
        assert.ok(glass.material.opacity>pane.opacity)
        assert.equal(other.getObjectByName('glass').material,pane)
      }
    }
    assert.equal(swatches.size,6)
    update(0,0)
    assert.equal(body.material,paint)
    assert.equal(glass?.material,pane)
    model.userData.dispose()
    other.userData.dispose()
  })

  test(kind+' · workshop levels and upgrades change measured thrust, speed and retardation',()=>{
    const site=kind==='boat'||kind==='frigate'?{x:-1300,z:-700,y:river.y,yaw:0}:{}
    const stock=fresh(kind,site),boosted=fresh(kind,site)
    const base=craftTune(stock)
    assert.equal(base.speed,craftSpecs[kind].speed)
    assert.equal(craftTune({kind,mod:9,kit:128}),base)
    for(const mod of [0,1,2])for(const kit of [0,2048,8192,2048|8192]){
      const t=craftTune({kind,mod,kit})
      assert.equal(t.speed,base.speed*(1+.04*mod)*(kit&2048?1.025:1))
      assert.equal(t.drive,base.drive*(1+.07*mod)*(kit&2048?1.055:1))
      assert.ok(Math.abs(t.brake-base.brake*(1+.06*mod)*(kit&8192?1.067:1))<1e-10)
      assert.equal(t.yawRate,base.yawRate*(1+.03*mod))
      assert.equal(t.climb,base.climb)
      assert.ok(Object.isFrozen(t))
    }
    Object.assign(boosted,{mod:2,kit:2048|8192,style:2})
    assert.notEqual(craftInfo(kind),craftInfo(kind,boosted))
    if(kind==='skycar'||kind==='vtol')stock.mode=boosted.mode=1
    for(const body of [stock,boosted])pilot(body,power,15)
    assert.ok(boosted.speed>stock.speed*1.2)
    for(const body of [stock,boosted]){
      pilot(body,power,base.runway?350:255)
      const ratio=kind==='skycar'?1:['hoverbike','jetpack','hovercar'].includes(kind)?.6:1
      const top=kind==='ufo'||kind==='ufo2'?255/3.6:kind==='hive'?150/3.6:kind==='hoverbike'?175/3.6:kind==='jetpack'?120/3.6:kind==='heli'?50:kind==='gunship'?225.5/3.6:['jet','stealth','mirage','vtol'].includes(kind)?base.speed:craftTune(body).speed*ratio
      assert.ok(Math.abs(body.speed-top)<.001,kind+' '+body.speed+' vs '+top)
      body.speed=6
      pilot(body,{},4)
    }
    assert.ok(boosted.speed<stock.speed)
    const {_:privateData,...state}=boosted
    const replay=JSON.parse(JSON.stringify(state,wireNumber))
    assert.equal(craftTune(replay),craftTune(boosted))
    pilot(boosted,{x:.32,z:.7},1)
    pilot(replay,{x:.32,z:.7},1)
    assert.ok(Math.abs(replay.speed-boosted.speed)<.001&&Math.abs(replay.spin-boosted.spin)<.003)
  })
}
test('helmeted driver and milk frog crowns clear the roof across all 62 seats',()=>{
  const open=new Set(['boat','hoverbike','jetpack','maglev','lumen','jetski'])
  const up=new T.Vector3(0,1,0),point=new T.Vector3()
  for(const frog of [false,true]){
    const actor=frog?makeFrog('driver',0,'pilot'):person({id:'p'})
    let count=0
    for(const [kind,spec] of Object.entries(craftSpecs)){
      const craft={kind,x:0,y:0,z:0,yaw:0}
      const model=makeCar(kind)
      model.updateMatrixWorld(true)
      const visible=model.children.filter(m=>m.visible)
      for(let seat=0;seat<spec.seats;seat++){
        const state={id:'p',hp:100,helmet:50,speed:12,vehicle:'v',action:'drive',kind,seat,
          age:1,weapon:0,yaw:0,pitch:0,...(frog?{role:'driver',job:'pilot'}:{})}
        actor.userData.update(state,1,1/30,1)
        actor.updateMatrixWorld(true)
        const top=new T.Vector3(0,-1,0)
        actor.traverseVisible(mesh=>{
          if(!mesh.isMesh)return
          for(let j=0;j<mesh.geometry.attributes.position.count;j++){
            mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld)
            if(point.y>top.y)top.copy(point)
          }
        })
        assert.ok(top.y>.9,kind+' missing occupant')
        top.add(seatPose(craft,seat))
        const ray=new T.Raycaster(top.clone().addScaledVector(up,-.28),up,0,kind==='hive'?4:2)
        const hit=ray.intersectObjects(visible)[0]
        const key=kind+' seat '+seat+(frog?' frog':' helmet')
        if(open.has(kind))assert.equal(hit,undefined,key)
        else assert.ok(hit&&hit.point.y-top.y>.06,key+' roof at '+hit?.point.y+' head at '+top.y)
        count++
      }
      model.userData.dispose()
    }
    actor.userData.dispose?.()
    assert.equal(count,62)
  }
})

test('all fifteen shared craft accelerate with the occupied payload and the eight aircraft also lose climb rate',()=>{
  let craft=0,aircraft=0
  for(const [kind,spec] of Object.entries(craftSpecs)){
    if(spec.seats<2)continue
    craft++
    const wet=spec.marine||kind==='boat'
    const site=kind==='boat'||kind==='frigate'?{x:-1300,z:-700,y:river.y,yaw:0}:{}
    const solo=fresh(kind,site),full=fresh(kind,site)
    full.seats=full.seats.map((_,index)=>'p'+index)
    solo.seats[0]=full.seats[0]
    // The carrier uses clearance-dependent thrust until 9 m above ground.
    // Isolate the load ratio above that ramp, also verify the actual launch.
    if(kind==='skyfort'){
      const empty=fresh(kind),loaded=fresh(kind)
      loaded.seats=[...full.seats];empty.seats=[...solo.seats]
      for(const v of [empty,loaded])pilot(v,{z:1,sprint:true,jump:true},30)
      assert.ok(loaded.speed>0&&loaded.speed<empty.speed&&loaded.y<empty.y)
      for(const v of [solo,full])Object.assign(v,{y:16,grounded:false})
    }
    const ratio=spec.mass/(spec.mass+75*(spec.seats-1))
    const input={z:1,sprint:true,jump:!wet}
    if(kind==='skycar')solo.mode=full.mode=1
    for(const v of [solo,full])pilot(v,input,30)
    assert.ok(Math.abs(full.speed/solo.speed-ratio)<.00001,kind+' acceleration')
    if(!wet){
      aircraft++
      for(const v of [solo,full])pilot(v,input,135)
      assert.ok(full.vy>0&&full.y<solo.y,kind+' lift')
      assert.ok(Math.abs(full.vy/solo.vy-ratio)<.00001,kind+' sustained climb')
    }
    const {_:priv,...data}=full
    const peer=JSON.parse(JSON.stringify(data,wireNumber))
    for(const v of [full,peer])pilot(v,input,1)
    assert.ok(Math.abs(peer.speed-full.speed)<.002&&Math.abs(peer.vy-full.vy)<.004,kind+' replicated mass')
  }
  assert.equal(craft,15)
  assert.equal(aircraft,8)
})

test('jet speed changes lift continuously and high angle stalls while a level entry at the same speed climbs',()=>{
  const aircraft=(speed,vy=0)=>Object.assign(fresh('jet',{y:130,yaw:0}),{grounded:false,speed,vy})
  const speeds=[12,14,15,17,18]
  let last=-100
  for(const speed of speeds){
    const v=aircraft(speed)
    pilot(v,{z:speed/craftSpecs.jet.speed,jump:true,sprint:true},40)
    assert.ok(v.vy>last)
    assert.equal(v.stall,speed===12)
    assert.equal(v.vy>0,speed>12)
    last=v.vy
  }
  const steep=aircraft(14,16)
  pilot(steep,{jump:true},1)
  assert.ok(steep.stall&&steep.vy<16)
  pilot(steep,power,20)
  assert.ok(!steep.stall&&steep.vy>16)
})

test('jetski rider rises to brace at speed and tucks on the inside with feet and both hands planted',()=>{
  const rider=person({id:'p'})
  for(const [speed,steer,height] of [[0,0,0],[14,0,.0249],[28,0,.0499],[28,-1,.0125],[28,1,.0125]]){
    const s={id:'p',hp:100,age:1,vehicle:'v',seat:0,kind:'jetski',speed,steer,action:'ride',weapon:0}
    const pose=lowerStance(s,{},0,[{d:-1},{d:1}])
    assert.ok(Math.abs(pose.hip.y-.34-height)<.0002)
    if(speed>=28)assert.ok(saddle(s).lean+(standing(s)*.182)>.42)
    rider.userData.update(s,0,1/30)
    rider.updateMatrixWorld(true)
    const frog=frogPose(s),hits=humanVolumes(s,false)
    for(const d of [-1,1]){
      const side=d<0?'left':'right'
      const grip=new T.Vector3(...riderGrip(s,d))
      const fist=rider.getObjectByName(side+'Fist').getWorldPosition(new T.Vector3())
      const frogHand=new T.Vector3(...torsoPoint(frog,frog.sides.find(q=>q.side===d).palm))
      const foot=rider.getObjectByName(side+'Foot').getWorldPosition(new T.Vector3())
      const [x,y,z]=saddle(s).foot
      assert.ok(fist.distanceTo(grip)<.00001&&frogHand.distanceTo(grip)<.00001)
      assert.ok(foot.distanceTo(new T.Vector3(x*d,y+.089,z-.05))<.00001)
      assert.ok(hits.some(h=>h.part==='arm'&&fist.distanceTo(h)<.00001))
    }
  }
  rider.userData.dispose?.()
})

test('jetski rider can swim back and reboard the same coasting scooter after leaving at speed',()=>{
  for(const speed of [0,4,12,27]){
    const w=new World(),p=w.add('p','水上測試'),v=fresh('jetski')
    v.id='c986'
    w.craft.push(v)
    w.board(p,v,0)
    for(let j=0;j<26;j++)w.step(1/30)
    v.speed=speed
    w.act(p.id,'rescue')
    assert.ok(p.swimming&&!p.vehicle&&v.seats[0]===null)
    for(let j=0;j<450&&p.swimming;j++){
      const x=v.x-p.x,z=v.z-p.z,length=Math.hypot(x,z)
      w.input(p.id,{x:x/length,z:z/length,sprint:true,yaw:Math.atan2(x,z)})
      w.step(1/30)
      if(j>=16&&length<3)w.act(p.id,'enter')
    }
    // The 15-second pursuit ends at the footboard. Finish the reserved
    // boarding sequence if it has already begun at that deadline.
    for(let j=0;j<94&&p.transfer;j++)w.step(1/30)
    assert.ok(!p.swimming&&p.hp===100&&p.vehicle===v.id)
    assert.deepEqual(v.seats,[p.id])
  }
})

test('fighter rolls both ways over the server input path with seat, cockpit eye and altitude coupled',()=>{
  for(const x of [-1,1])for(const controls of [{x,sprint:true},{flight:true,x,jump:true,crouch:true}]){
    const w=new World(()=>0),p=w.add('r','飛隼'),v=w.craft.find(q=>q.kind==='jet')
    Object.assign(v,{x:300,y:90,z:-940,yaw:0,speed:50,grounded:false,gear:0})
    w.board(p,v,0)
    let arc=0
    for(let j=0;j<54;j++){
      const prior=v.bank
      w.input(p.id,controls)
      w.step(1/30)
      const change=v.bank-prior
      arc+=Math.atan2(Math.sin(change),Math.cos(change))
      assert.equal(v.yaw,0)
      const seat=seatPose(v,0)
      for(const field of ['x','y','z'])assert.equal(p[field],seat[field])
      if(j===26){
        assert.ok(Math.abs(v.bank)>3.13)
        const cam=new T.PerspectiveCamera(60,16/9,.01,10)
        followCamera(cam)(seat,p,{yaw:0,pitch:-.105,settings:{firstPerson:true}},new Map(),1/60,new Map([[v.id,v]]))
        const up=new T.Vector3(0,1,0).applyQuaternion(cam.quaternion)
        assert.ok(up.y<-.98&&cam.position.y<seat.y-1)
        const {_:privateState,...pose}=v
        const peer=JSON.parse(JSON.stringify(pose,wireNumber))
        pilot(peer,controls,1)
        assert.ok(Math.abs(peer.bank)<Math.PI&&Math.sign(peer.bank)===-x)
      }
    }
    assert.ok(arc*x>Math.PI*2&&arc*x<6.32)
    assert.ok(v.y<88&&v.y>82)
    assert.ok(Math.abs(v.bank)<.02)
    pilot(v,{},55)
    assert.equal(v.bank,0)
  }
})

test('fighter roll limits preserve low-altitude steering, recovery and the remote inverted horizon',()=>{
  const v=Object.assign(fresh('jet',{y:90,yaw:0}),{speed:50,grounded:false,gear:0,bank:Math.PI-.08})
  assert.ok(canRollJet(v))
  for(const blocked of [{kind:'stealth'},{speed:24},{y:12},{grounded:true},{stall:true},{assist:0},{returning:true}]){
    assert.equal(canRollJet({...v,...blocked}),false)
  }
  const remote=poseTrack(),craft=new Map([[v.id,v]])
  remote(craft,0,{received:0,tick:0})
  v.bank=-Math.PI+.08
  const pose=remote(craft,.1,{received:1000/15,tick:2}).get(v.id)
  assert.ok(Math.abs(Math.abs(pose.bank)-Math.PI)<1e-6)
  for(const test of [{y:9},{speed:23},{throttle:1}]){
    const low={...v,bank:0,...test}
    pilot(low,{x:1,z:test.throttle||0,sprint:true},22)
    assert.ok(Math.abs(low.bank)<.65&&Math.abs(low.yaw)>.25)
  }
  pilot(v,{x:1,sprint:true},5)
  pilot(v,{},60)
  assert.equal(v.bank,0)
})

test('rotor pressure rings follow the actual hubs and the tilted ducts lose vertical wash in cruise',()=>{
  for(const kind of ['heli','tandem','vtol','gunship']){
    const model=makeCar(kind)
    const v={...fresh(kind),x:river.x,z:-700,y:river.y+2,rpm:.91,pitch:.21,bank:-.32}
    model.userData.update(v,1,1/30,1)
    model.updateMatrixWorld(true)
    const hubs=model.children.filter(m=>['mainRotor','aftRotor','liftFan'].includes(m.name))
    const rings=model.children.filter(m=>m.name==='rotorWash')
    assert.equal(rings.length,kind==='tandem'||kind==='vtol'?2:1)
    assert.equal(rings.length,hubs.length)
    for(const [j,ring] of rings.entries()){
      assert.ok(ring.visible)
      assert.equal(ring.geometry,rings[0].geometry)
      const local=ring.getWorldPosition(new T.Vector3())
      const hub=hubs[j].position
      assert.ok(local.distanceTo(new T.Vector3(hub.x,-1.964,hub.z))<1e-5)
    }
    const material=rings[0].material
    model.userData.update({...v,x:300,z:-940,y:2},1,1/30,1)
    assert.notEqual(rings[0].material,material)
    if(kind==='vtol'){
      model.userData.update({...v,deploy:1},2,1/30,1)
      assert.ok(rings.every(m=>!m.visible))
    }
    model.userData.update({...v,y:15},2,1/30,1)
    assert.ok(rings.every(m=>!m.visible))
    model.userData.dispose()
  }
})

test('twin water jets use pump power and cut out when coasting, even with a visible wake',()=>{
  const v=fresh('catamaran'),model=makeCar(v.kind)
  const jets=model.getObjectByName('waterJets')
  pilot(v,{z:1,sprint:true},54)
  model.userData.update(v,1,1/30,1)
  assert.ok(jets.visible&&jets.scale.z>.65)
  const pos=jets.geometry.attributes.position
  for(const x of [-1.283,1.283]){
    let reached=false
    for(let j=0;j<pos.count;j++)if(Math.abs(pos.getX(j)-x)<.08&&pos.getZ(j)<-1.8)reached=true
    assert.ok(reached)
  }
  pilot(v,{},18)
  model.userData.update(v,2,1/30,1)
  assert.ok(!jets.visible&&model.getObjectByName('wake').visible&&v.speed>10)
  model.userData.dispose()
})

test('classified craft share arm buffers but actuate on independent room clocks and clearance',()=>{
  const m=makeCar('kraken'),other=makeCar('kraken')
  const arms=m.children.filter(a=>a.name.startsWith('tentacle'))
  assert.equal(arms.length,8)
  assert.equal(new Set(arms.map(a=>a.geometry)).size,1)
  const twin=other.getObjectByName('tentacle0')
  assert.equal(arms[0].geometry,twin.geometry)
  const rest=twin.morphTargetInfluences.slice()
  const v={...fresh('kraken'),armSpace:[1.7,3,3,3,3,3,3,3],waking:107}
  const update=t=>m.userData.update(v,10,1/30,5,-1,t)
  update(101)
  assert.ok(arms[1].scale.z>arms[7].scale.z)
  const start=m.getObjectByName('abyssIris').scale.x
  update(107)
  assert.ok(m.getObjectByName('abyssIris').scale.x>start)
  assert.ok(arms[0].scale.z<=1.7)
  assert.notDeepEqual(arms[0].morphTargetInfluences,rest)
  assert.deepEqual(twin.morphTargetInfluences,rest)
  v.armDamage=[250]
  update(108)
  assert.equal(arms[0].scale.z,.32)
  const ship=makeCar('voidwalker'),core=ship.getObjectByName('voidCore')
  const flight=t=>ship.userData.update({...fresh('voidwalker'),id:'cclassified',startEnd:108},12,.02,3,-1,t)
  flight(103)
  assert.ok(core.scale.x<.5)
  flight(108)
  assert.equal(core.scale.x,1)
  assert.ok(ship.getObjectByName('outerRing').rotation.y*ship.getObjectByName('innerRing').rotation.y<0)
})
