import {World} from '../sim.js'
import {stationStep} from '../mounted-guns.js'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {followCamera} from '../public/camera.js'
import {movePlayer} from '../public/locomotion.js'
import {seatPose} from '../public/rules.js'
import {craftBlocked,parkedCraft,navigate} from '../public/flight.js'
import {rotationSpeed} from '../public/fleet-craft-physics.js'
import {bomberTail} from '../public/fleet-craft-data.js'
import {transferPose} from '../public/boarding.js'
import {gunOf,bombImpact} from '../public/gunnery.js'
import test from 'node:test'
import assert from 'node:assert/strict'

const dt=1/30
for(const kind of ['jet','stealth','vtol','bizjet','b2'])test(kind+' must roll on the runway, even with boost held',t=>{
  for(const mode of kind==='vtol'?[0,1]:[0]){
    const v=parkedCraft({kind,x:370,z:-940,y:0,yaw:Math.PI/2},1)
    v.mode=mode
    function step(z){
      navigate(v,{flight:true,z,jump:true,nitro:true},dt,[],()=>assert.fail('collision'),()=>true)
    }
    for(let i=0;i<70;i++)step(0)
    assert.ok(v.grounded&&v.y===0&&v.x===370&&v.charge===1)
    for(let i=0;i<210&&v.grounded;i++)step(1)
    assert.ok(!v.grounded&&v.speed>=rotationSpeed(v)-.01&&v.x>385)
    t.diagnostic(JSON.stringify({mode,speed:v.speed,run:v.x-370}))
  }
})

for(const kind of ['mech','spider','skyfort','b2','railtank','ufo2'])test(kind+' retains the exterior under compression then releases',()=>{
  const v={id:'local',kind,hp:100,x:31.5,y:0,z:kind==='skyfort'?46.5:kind==='b2'?42.5:40,yaw:0,seats:['pilot'],_:{}}
  const p={id:'pilot',seat:0,hp:100,vehicle:v.id,kind,_:{input:{}}}
  const camera=new PerspectiveCamera(60,1914/1198,.05,700)
  const follow=followCamera(camera),cars=new Map([[v.id,v]])
  const view={aim:false,pitch:-.08,yaw:0,settings:{distance:1}}
  const frame=()=>follow(seatPose(v,0),p,view,cars,1/60,new Map())
  if(['skyfort','b2','ufo2'].includes(kind))assert.ok(!craftBlocked(v,[]))
  const tight=frame()
  assert.equal(tight.concealed,null)
  assert.ok(tight.exterior)
  const body=new Group()
  body.position.copy(v)
  assert.ok(tight.foreground.has(v.id)&&tight.exterior.ratio<1)
  camera.fov=tight.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const centre=body.position.clone()
  centre.y+=body.scale.y*1.9
  centre.project(camera)
  assert.ok(Number.isFinite(centre.z))
  assert.ok(body.position.distanceTo(v)===0&&body.scale.x===1)
  assert.ok(camera.position.z>=37)
  assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(tight.dir)<1e-6)
  Object.assign(v,{x:485,z:-833})
  for(let i=0;i<90;i++)frame()
  assert.equal(frame().concealed,null)
})

function fixture(kind){
  const w=new World(),p=w.add('solo','test'),v=w.act(p.id,'callCraft',kind)
  Object.assign(v,{x:485,y:0,z:-833,yaw:0})
  w.board(p,v,0,true)
  w.actors=[p];w.events=[]
  w.craft=kind==='b2'?[v]:[]
  w.vehicles=kind==='spider'?[v]:[]
  function tick(fire){
    w.time+=dt
    w.input(p.id,{fire,coax:kind==='b2',yaw:0,pitch:-.11})
    stationStep(w,v,[v],dt)
  }
  for(let i=0;i<18;i++)tick(false)
  return {w,p,v,tick}
}

test('tail and oblique approaches round the swept wings in vehicle space',()=>{
  for(const yaw of [0,.78,2.41])for(const x of [0,4,-4]){
    const w=new World(),p=w.add('solo','test'),v=w.act(p.id,'callCraft','b2')
    const c=Math.cos(yaw),s=Math.sin(yaw)
    Object.assign(v,{x:345,z:-885,y:0,yaw})
    w.craft=[v];w.vehicles=[];w.npcs=[]
    Object.assign(p,{x:v.x+x*c-5.3*s,z:v.z-5.3*c-x*s,y:0,yaw})
    w.act(p.id,'enter')
    const plan=p.transfer
    assert.ok(plan?.lead)
    for(let i=0;i<200;i++){
      const a=transferPose(plan,v,plan.start+plan.lead.seconds*i/200)
      const u=Math.abs((a.x-v.x)*c-(a.z-v.z)*s),z=(a.x-v.x)*s+(a.z-v.z)*c
      assert.ok(u>8.8||z<bomberTail(u)||z>4.55-.94*u)
    }
  }
})
test('bomb sight is instant and vertical through turns, climb and a roof strike',()=>{
  const {w,v,tick}=fixture('b2'),p=w.actors[0]
  const camera=new PerspectiveCamera(),follow=followCamera(camera)
  const view={yaw:0,pitch:0,bombSight:false,settings:{}}
  const frame=()=>follow(seatPose(v,0),p,view,new Map(),1/120,new Map([[v.id,v]]))
  Object.assign(v,{grounded:false,x:360,z:-1445,speed:61,lateral:9,vy:15,y:99,yaw:2.35})
  frame();view.bombSight=true
  for(const y of [99,65,26]){
    Object.assign(v,{y,yaw:v.yaw+.5,x:v.x+1})
    Object.assign(p,seatPose(v,0))
    const f=frame(),aim=bombImpact(v)
    assert.ok(f.dir.y<0&&Math.abs(camera.position.x-v.x)<1e-6)
    assert.ok(Math.hypot(aim.x-v.x,aim.z-v.z)>10)
    assert.ok(aim.y<v.y)
    assert.equal(w.projectiles.length,0)
    tick(true)
    const b=w.projectiles.pop()
    assert.equal(b.vy,-6)
    assert.ok(Math.abs(Math.hypot(b.vx,b.vz)-Math.hypot(v.speed,v.lateral))<1e-6)
    for(let j=0;j<200&&w.projectileStep(b,dt);j++);
    assert.ok(Math.hypot(b.x-aim.x,b.z-aim.z)<.2&&Math.abs(b.y-aim.y)<.2)
    for(let i=0;i<12;i++)tick(false)
  }
  view.bombSight=false
  assert.equal(frame().impact,null)
})
test('B-2 interlock, vertical release, gravity, one impact and automatic reload',()=>{
  const {w,v,tick}=fixture('b2')
  assert.equal(gunOf({...v,coax:false}).voice,'mountedMG')
  tick(true)
  assert.ok(!w.projectiles.length&&v.rounds===16)
  Object.assign(v,{grounded:false,y:20,speed:24,vy:0})
  Object.assign(w.actors[0],seatPose(v,0))
  tick(true)
  const bomb=w.projectiles[0]
  assert.ok(bomb.bomb&&bomb.vy<0&&Math.abs(Math.hypot(bomb.vx,bomb.vz)-24)<.001&&bomb.y<v.y)
  for(let j=0;j<150&&w.projectileStep(bomb,dt);j++);
  assert.ok(Math.hypot(bomb.z+833,bomb.x-485)>10&&bomb.kind==='flame'&&Math.abs(bomb.y-.045)<.01)
  assert.equal(w.events.filter(e=>e.type==='boom').length,1)
  for(let i=0;i<157;i++)tick(true)
  assert.equal(v.rounds,1)
  tick(true)
  assert.equal(w.projectiles.length,16)
  assert.equal(v.gunWait,2)
  assert.equal(v.rounds,0)
  for(let i=0;i<59;i++)tick(false)
  assert.equal(v.rounds,0)
  tick(false)
  assert.equal(v.rounds,16)
})

test('web catches a frog, blocks travel and jumping, releases without damage and resists immediate chaining',()=>{
  const {w,tick}=fixture('spider')
  const n=w.npcs.find(a=>!a.vehicle&&a.hp)
  Object.assign(n,{x:485,y:0,z:-809,hp:100,protect:0})
  w.actors.push(n)
  tick(true)
  const net=w.projectiles[0]
  assert.ok(net.web)
  const original={...net}
  for(let i=0;i<60&&w.projectileStep(net,dt);i++);
  assert.equal(n.webbed,3.2)
  assert.equal(w.events.find(e=>e.type==='web').radius,8.4)
  assert.equal(w.events.filter(e=>e.type==='web').length,1)
  assert.equal(w.events.filter(e=>e.type==='boom').length,0)
  const actor={...n,airborne:false,stamina:100,weapon:0}
  movePlayer(actor,{z:1,x:0,sprint:true,yaw:0},dt,[],[],{jump:true})
  assert.ok(!actor.airborne&&actor.z===-809&&actor.speed===0)
  for(let i=0;i<95;i++){
    w.time+=dt
    w.npcStep(n,dt)
    assert.ok(n.webbed>0)
    assert.equal(n.speed,0)
    assert.equal(n.z,-809)
  }
  w.time+=dt;w.npcStep(n,dt)
  assert.equal(n.webbed,0)
  for(let i=0;i<60&&w.projectileStep(original,dt);i++);
  assert.ok(!n.webbed&&n.hp===100)
})

test('spider web expands to 8.4 m without binding protected or mounted targets',()=>{
  const {w,p,v,tick}=fixture('spider')
  const gun=gunOf({...v,coax:false})
  assert.equal(gun.interval,2.4)
  assert.equal(gunOf({...v,coax:true}).venom,true)
  tick(true)
  const net=w.projectiles[0]
  // Let the actual shot expire just above open ground with a known centre.
  const d=net._.dir,travel=gun.speed*dt-.012
  Object.assign(net,{x:485-d.x*travel,y:.93-d.y*travel,z:-809-d.z*travel,fuse:dt})
  const targets=w.npcs.filter(a=>!a.vehicle&&a.hp).slice(0,4)
  assert.equal(targets.length,4)
  for(const [i,n] of targets.entries()){
    Object.assign(n,{x:485+[8.39,-8.41,7,-7][i],y:0,z:-809,hp:100,protect:i===2?1:0,
      vehicle:i===3?v.id:null,crouch:false,swimming:false,parachute:false,bail:false})
  }
  w.actors.push(...targets)
  assert.equal(w.projectileStep(net,dt),false)
  assert.deepEqual(targets.map(n=>n.webbed||0),[3.2,0,0,0])
  assert.equal(targets[0]._.webReady,w.time+3.2+1.25)
  assert.ok(!p.webbed)
})
