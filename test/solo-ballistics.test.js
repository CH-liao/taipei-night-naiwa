import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {lookControl} from '../public/look.js'
import {switchSeat} from '../recovery.js'
import {stationStep} from '../mounted-guns.js'
import {direction,gunPose,traverse,aimFromSight,stations} from '../public/gunnery.js'
import {vehicleHealth,roadSpecs} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'
import {movePlayer, supportHeight} from '../public/locomotion.js'
import {prediction} from '../public/motion.js'
import {audit} from '../tools/jump-audit.js'

function range(kind='tank'){
  const w=new World(),p=w.add('local','試行'),v=w.act(p.id,'callCraft',kind)
  w.actors=[p];w.npcs=[];w.craft=[];w.vehicles=[v]
  Object.assign(v,{x:485,y:0,z:-833,yaw:Math.PI/2})
  w.board(p,v,0,true)
  function step(i){
    w.input(p.id,i)
    w.time+=dt
    stationStep(w,v,w.vehicles,dt)
  }
  return {v,p,w,step}
}
test('armoured vehicle: one press, wheel cancellation, step cap, immediate weapon swap, clamped input',()=>{
  const {v,p,w,step}=range()
  const fire={fire:true,seq:7,pitch:.03,yaw:v.yaw,gunWait:0,rounds:600,aimOffset:[Infinity,-99],muzzle:{x:0,y:0,z:0}}
  w.input(p.id,fire)
  step({safe:true})
  assert.equal(w.projectiles.length,0)
  w.input(p.id,fire)
  step({...fire,wheel:true})
  assert.equal(w.projectiles.length,0)
  w.input(p.id,fire)
  step({...fire,fire:false})
  const e=w.events.find(a=>a.type==='mounted')
  assert.equal(e.trigger,7)
  assert.ok(e.x>490&&e.y>2.45&&e.y<2.95)
  const fired=gunPose({...v,recoil:0}).muzzle
  assert.ok(Math.hypot(e.x-fired.x,e.y-fired.y,e.z-fired.z)<1e-6)
  assert.equal(w.projectiles.length,1)
  const before=w.events.filter(e=>e.type==='mounted').length
  for(let i=0;i<32;i++)step({...fire,coax:true})
  assert.equal(w.events.filter(e=>e.type==='mounted').length,before+32)
  assert.equal(w.projectiles.length,1)
  for(let i=0;i<33;i++)step(fire)
  assert.equal(w.projectiles.length,1)
  step(fire)
  assert.equal(w.projectiles.length,2)
  assert.equal(v.gunWait,2.2)
  assert.equal(v.rounds,6)
  assert.ok(w.events.filter(e=>e.type==='mounted').every(a=>Number.isFinite(a.ty)))
})
test('turret follows the shorter arc in world space through 180 degrees, grades and bank',t=>{
  let peak=0,settled=0
  for(const hz of [15,24,30,60,90,120]){
    const {v}=range()
    const motor={}
    for(let i=1;i<=hz*5;i++){
      const before=gunPose(v)
      v.yaw+=.82/hz
      v.pitchRoad=.035*Math.sin(i/hz*2)
      v.bankRoad=.04*Math.cos(i/hz)
      const {dir}=traverse(v,{yaw:-1.64,pitch:.094},motor,1/hz,[],null)
      const dot=dir.x*before.dir.x+dir.y*before.dir.y+dir.z*before.dir.z
      peak=Math.max(peak,Math.acos(Math.min(1,dot)))
      if(i>1)assert.ok(dot>Math.cos(Math.hypot(4.2,4.2*.66)/hz))
      if(i>4*hz)settled=Math.max(settled,v.trackError)
    }
    assert.ok(v.trackError<.001)
  }
  t.diagnostic(JSON.stringify({peakRad:peak,settledRad:settled}))
})
test('first and third person parallax uses the physical trunnion and the actual ground hit',t=>{
  let error=0
  for(const back of [0,12])for(const pitch of [-.055,-.095])for(const turn of [0,1.54,-1.55,Math.PI]){
    const {v}=range(),motor={},yaw=v.yaw+turn,ray=direction(yaw,pitch)
    const camera={x:v.x-ray.x*back,y:3.1-ray.y*back,z:v.z-ray.z*back}
    const demand=aimFromSight(v,camera,ray,[],[],null)
    for(let n=0;n<140;n++)traverse(v,demand,motor,dt,[],null)
    const {impact,end}=aimFromSight(v,camera,ray,[],[],null)
    const gap=Math.hypot(impact.x-end.x,impact.y-end.y,impact.z-end.z)
    if(!v.limited)assert.ok(gap<.02,JSON.stringify({gap,turn,end,impact}))
    error=Math.max(error,gap)
  }
  t.diagnostic('largest centre to impact discrepancy (m): '+error)
})
test('direct mounted shell replaces splash, armored crew and damaged hull stay aboard',()=>{
  const {v,p,w}=range()
  const specs=roadSpecs.tank
  const g={id:'g',kind:'rocket',source:'test',x:v.x+5,y:1,z:v.z,weapon:20,by:null,fuse:1,
    _:{dir:{x:-1,y:0,z:0},gun:stations.tank.gun}}
  assert.equal(w.projectileStep(g,.1),false)
  assert.ok(Math.abs(specs.hp-vehicleHealth(v)-stations.tank.gun.damage*.51)<1e-6)
  assert.ok(p.hp>60&&p.vehicle===v.id)
  assert.equal(w.events.filter(e=>e.type==='boom').length,1)
})
test('one local jump does not reset if a stale ack arrives before the first press packet',()=>{
  const p={id:'a',x:0,y:0,z:0,hp:100,stamina:100,ack:0,action:'idle'}
  const pos={},local=prediction(pos),state={players:[p],npcs:[],vehicles:[],craft:[]}
  local.receive(p,state,0,true,0)
  local.frame(1/24,{jump:true},p,state,42)
  local.send({jump:true},44)
  local.receive(p,state,59,false,1)
  const y=pos.y
  local.frame(1/24,{jump:true},p,state,84)
  assert.ok(pos.y>y&&pos.airborne)
  local.receive({...p,x:6},state,90,false,0)
  assert.equal(pos.x,0)
  local.receive({...p,x:8},state,120,true,0)
  assert.equal(pos.x,8)
  assert.equal(pos.airborne,false)
})
test('simulated 15–120 FPS, 0–305 ms RTT, bursts and lost snapshots preserve two takeoffs and two landings',async()=>{
  for(const r of await audit('.')){
    assert.deepEqual([r.ups,r.lands,r.reverse],[2,2,0],JSON.stringify(r))
    assert.ok(r.correction<.06&&r.high>1.18&&r.high<1.24,JSON.stringify(r))
  }
})
test('stand on the actual low roof, walk off and land once',()=>{
  const v={id:'roof',kind:'apex',x:0,z:0,y:0,yaw:0,speed:0,hp:100}
  const a={x:-2.61,y:0,z:0,stamina:100,vy:0}
  let up=0,down=0
  for(let i=0;i<55;i++){
    const air=!!a.airborne
    movePlayer(a,{x:i<11||i>20?1:0,sprint:true},dt,[],[v],{jump:i===0})
    if(air&&!a.airborne)down++
    if(!air&&a.airborne)up++
    if(i===19){
      assert.ok(!a.airborne&&a.y>1.1&&a.y<1.2)
      assert.equal(a.y,supportHeight(a,a.y,null,[v]))
    }
  }
  assert.deepEqual([up,down,a.y],[2,2,0])
})
test('return to a parked turret without pulling the sight back to the hull',()=>{
  const {v,p}=range()
  Object.assign(v,{turret:1.4,elevation:.23})
  const view={yaw:0,pitch:0},look=lookControl(view,{follow:'delay',delay:0})
  look.board(0,p,v)
  const {dir}=gunPose(v)
  for(let i=0;i<100;i++){
    v.yaw-=.012
    look.frame(p,v,null,()=>false,i*33,dt)
    const seen=direction(view.yaw,view.pitch)
    assert.ok(Math.hypot(dir.x-seen.x,dir.y-seen.y,dir.z-seen.z)<1e-6)
  }
})

for(const kind of ['gunship','hoverbike'])test(kind+' · only missile-equipped stations can launch a seeker',()=>{
  const w=new World(),p=w.add('solo','訪客'),v=w.act(p.id,'callCraft',kind)
  const target=w.vehicles.find(a=>a.kind==='sedan'&&!a.seats.some(Boolean))
  Object.assign(v,{x:485,y:1.2,z:-833,yaw:Math.PI/2,pitch:0,bank:0})
  Object.assign(target,{x:522,y:0,z:-833,yaw:0})
  w.vehicles=[target];w.actors=[p];w.npcs=[];w.craft=[v]
  w.board(p,v,0,true)
  w.board(w.add('r','r'),target,0,true)
  const bodies=[v,target]
  for(let j=0;j<36;j++){
    w.input(p.id,{coax:true,fire:j===35,yaw:v.yaw,pitch:-.023,aimOffset:[0,.014]})
    w.time+=dt
    stationStep(w,v,bodies,dt)
    w.flightLock(v,p,bodies,dt)
  }
  const shot=w.projectiles[0],pose=gunPose(v)
  if(kind==='gunship'){
    assert.equal(shot?.kind,'rocket')
    assert.equal(shot._.gun.voice,'chain')
    assert.ok(!shot.target&&!v.lock)
  }else{
  assert.equal(shot?.kind,'bolt')
  assert.equal(w.projectiles.length,1)
  assert.equal(shot.target,target.id)
  assert.equal(w.events.filter(e=>e.type==='mounted').length,0)
  for(const k of ['x','y','z']){
    assert.ok(Math.abs(shot[k]-pose.muzzle[k])<1e-7)
    assert.ok(Math.abs(shot._.dir[k]-pose.dir[k])<1e-7)
  }
  for(let t=0;t<100&&w.boltStep(shot,dt);t++){}
  assert.equal(w.events.find(e=>e.type==='burst')?.target,target.id)
  }
  if(kind==='gunship'){
    v.grounded=true;v.speed=0;p._.lock=0
    w.input(p.id,{fire:false})
    w.input(p.id,{fire:true})
    assert.ok(p._.mountPress)
    switchSeat(w,p)
    assert.equal(p.seat,1)
    assert.equal(p._.mountPress,null)
  }
})
test('coast in reverse on the ramp and fire from the sloped chassis in either direction',()=>{
  for(const facing of [0,Math.PI]){
    const {w,v,p}=range()
    Object.assign(v,{x:-75,y:2.8,z:75,yaw:facing,speed:-3,park:false})
    for(let i=0;i<8;i++){
      w.input(p.id,{yaw:facing,pitch:.18,z:-1,aim:true,fire:i===7})
      w.step(dt)
    }
    const shot=w.events.find(e=>e.type==='mounted')
    assert.ok(shot&&v.speed<0)
    const expected=gunPose({...v,recoil:0}).muzzle
    assert.ok(Math.hypot(shot.x-expected.x,shot.y-expected.y,shot.z-expected.z)<1e-6)
  }
})
