import test from 'node:test'
import assert from 'node:assert/strict'
import {poseTrack} from '../public/camera.js'
import {World} from '../sim.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {gunOf} from '../public/gunnery.js'
import {deckTick} from '../deck-link.js'
import {callCraft} from '../summon-system.js'
const dt=1/30
function sortie(){
  const world=new World(),p=world.add('solo','solo')
  const ship=callCraft(world,p,'frigate')
  Object.assign(ship,{x:400,z:-940,y:120,yaw:0,extension:1})
  world.craft=[ship];world.vehicles=[];world.npcs=[];world.actors=[p]
  world.board(p,ship,0,true)
  const order=op=>world.act(p.id,'equipment',op)
  order('launch')
  assert.equal(world.projectiles.length,0)
  order('mode')
  order('launch')
  const g=world.projectiles.at(-1)
  assert.ok(g&&g.id===ship.linkRocket)
  const tick=(x=0,z=0,aim={})=>{
    world.input(p.id,{x,z,yaw:0,pitch:0,...aim})
    world.time+=dt
    deckTick(world,ship)
    world.projectiles=world.projectiles.filter(a=>world.projectileStep(a,dt))
  }
  return {world,p,ship,g,order,tick}
}
test('frigate launches from the forward cell, sweeps into a target and hands back both guns',()=>{
  const {world,p,ship,g,tick}=sortie()
  assert.equal(g.z,ship.z+7.91)
  assert.equal(g.x,ship.x+1.094)
  assert.equal(g.y,ship.y+2.37)
  for(let i=0;i<30;i++)tick()
  const target=Object.assign(parkedCraft({kind:'heli',x:g.x,z:g.z+60,yaw:0},930),{grounded:false,y:g.y-.5})
  world.craft.push(target)
  for(let i=0;i<35&&world.projectiles.length;i++)tick()
  assert.equal(target.hp,0)
  assert.equal(ship.linkPilot,null)
  assert.ok(world.events.some(e=>e.type==='boom'&&e.projectile===g.id&&e.radius===23))
  assert.notEqual(gunOf({...ship,coax:true}),gunOf({...ship,coax:false}))
  assert.ok(p.hp)
})
test('steering the missile does not drive the frigate and reconnect cannot bypass the 30 second timer',()=>{
  const {world,p,ship,g,order,tick}=sortie()
  for(let i=0;i<32;i++)tick()
  for(let i=0;i<5;i++)tick(1,-1)
  assert.equal(g.vx,0);assert.equal(g.vy,0)
  tick(0,0,{deckId:'old',deckYaw:1,deckPitch:1})
  assert.equal(g.vx,0);assert.equal(g.vy,0)
  const aim={deckId:g.id,deckYaw:-.3,deckPitch:-.2,safe:true}
  for(let i=0;i<5;i++)tick(0,0,aim)
  assert.ok(g.vx<0&&g.vy<0)
  const held=[g.yaw,g.pitch]
  for(let i=0;i<10;i++)tick(-1,1,aim)
  assert.deepEqual([g.yaw,g.pitch],held)
  for(let i=0;i<10;i++)tick(0,0,{...aim,deckYaw:.25,deckPitch:.1})
  assert.ok(g.vx>0&&g.vy>0)
  order('mode');tick()
  assert.ok(!world.projectiles.length&&!ship.linkPilot)
  order('mode');world.time=29.99;order('launch')
  assert.ok(!ship.linkRocket)
  world.time=30;order('launch')
  assert.ok(ship.linkRocket)
  const w=new World(),u=w.add('driver','solo'),v=callCraft(w,u,'frigate')
  v.linkPilot=u.id
  const yaw=v.yaw
  for(let i=0;i<60;i++)navigate(v,{x:1,z:1},dt,[],()=>{},()=>true)
  assert.equal(v.speed,0);assert.equal(v.yaw,yaw)
})
test('link lasts 60s, permits pitch after launch and ends safely at boundaries',()=>{
  const {ship,g,tick}=sortie()
  assert.equal(g.fuse,60)
  for(let i=0;i<25;i++)tick(0,0,{deckId:g.id,deckYaw:0,deckPitch:.25})
  assert.equal(g.pitch,0)
  tick(0,0,{deckId:g.id,deckYaw:0,deckPitch:.25})
  assert.ok(g.pitch>0)
  for(let i=26;i<1799;i++)tick(0,0,{deckId:g.id,deckYaw:i*.01,deckPitch:0})
  assert.ok(ship.linkPilot&&g.fuse<.034)
  tick()
  assert.ok(!ship.linkPilot&&!ship.linkRocket&&ship.deckWait<1e-6)
  const edge=sortie()
  edge.g.x=2500;edge.tick()
  assert.ok(!edge.ship.linkPilot&&!edge.world.projectiles.length)
})
for(const hz of [15,20,30])test('linked missile interpolates position and optical axis at '+hz+' Hz',()=>{
  const track=poseTrack(),g={kind:'rocket',id:'m',remote:true,x:0,y:40,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:68}
  const group=new Map([[g.id,g]]),step=1/hz
  track(group,1,{tick:30,received:1000,syncHz:hz})
  Object.assign(g,{z:68*step,vx:8,vy:4,vz:67.4,yaw:.12,pitch:.06})
  const pose=track(group,1+1.5*step,{tick:30+30*step,received:1000+1000*step,syncHz:hz}).get('m')
  assert.ok(pose.z>0&&pose.z<g.z&&pose.vx>0&&pose.vx<8&&pose.vy>0&&pose.vy<4)
  assert.equal(g.vx,8)
})
for(const reason of ['death','wreck','leave','timeout','disconnect'])test('deck link releases on '+reason,()=>{
  const {world,p,ship,g,tick}=sortie()
  if(reason==='death')p.hp=0
  if(reason==='wreck')ship.hp=0
  if(reason==='leave')ship.seats[0]=null
  if(reason==='timeout')g.fuse=.01
  if(reason==='disconnect')p._.offlineSince=1
  tick()
  assert.ok(!ship.linkPilot&&!ship.linkRocket&&!world.projectiles.length)
  assert.ok(ship.deckWait>29)
})