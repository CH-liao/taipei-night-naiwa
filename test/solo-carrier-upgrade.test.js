import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parkedCraft} from '../public/flight.js'
import {gunOf,beamReach,aimFromSight} from '../public/gunnery.js'
import {forceShot,sortie} from '../mother-ship.js'
import {airBounds,taipei101} from '../public/map.js'
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
const dt=1/30
function scene(){
  const w=new World(),p=w.add('a','pilot')
  const v=Object.assign(parkedCraft({kind:'hive',x:400,z:-940,yaw:0},320),{grounded:false,y:120,rpm:1,extension:1,coax:true})
  w.board(p,v,0,true)
  w.actors=[p];w.vehicles=[];w.npcs=[];w.craft=[v]
  return {w,v,p}
}
const heli=(id,x,z,y=120)=>Object.assign(parkedCraft({kind:'heli',x,z,yaw:0},id),{grounded:false,y})
const forward={x:0,y:0,z:1}
function fire(muzzle,dir=forward,targets=[]){
  const {w,v,p}=scene()
  w.craft.push(...targets)
  forceShot(w,v,p,w.craft,{muzzle,dir},gunOf(v))
  return w.events.find(e=>e.forceBeam)
}
test('carrier beam pierces distant hulls and a tower, stopping only at terrain or flight boundary',()=>{
  const near=heli(1,400,260),far=heli(2,400,530)
  const e=fire({x:400,y:120.74,z:-940},forward,[near,far])
  assert.ok(e.ash&&e.targetId===near.id&&!near.hp&&!far.hp&&e.tz===airBounds.maxZ)
  const {x}=taipei101,cover=heli(3,x,130,149)
  const wall=fire({x,y:150,z:-510},forward,[cover])
  assert.ok(wall.tz===airBounds.maxZ&&wall.ash&&!cover.hp)
  const ground=fire({x:400,y:442,z:-940},{x:0,y:-1,z:0})
  close(ground.ty,0)
  const up=fire({x:0,y:225,z:0},{x:0,y:1,z:0})
  close(up.ty,airBounds.maxY)
  const a=Math.SQRT1_2,dir={x:a,y:0,z:a},o={x:-1990,y:370,z:-1990}
  const diagonal=fire(o,dir)
  assert.ok(beamReach(o,dir)>5000)
  close(diagonal.tx,airBounds.maxX);close(diagonal.tz,airBounds.maxZ)
  const {v}=scene()
  const aim=aimFromSight(v,{x:400,y:121,z:-976},forward,[],[],[])
  close(aim.impact.z,airBounds.maxZ)
})
test('escorts prefer live hostile players beyond ten blocked options and return to NPC targets',()=>{
  const {w,v,p}=scene()
  p.team='blue';v.wingLeft=8;v._.wingShot=0
  const npc=heli(40,430,-940);npc.seats=['npc']
  const ally=heli(41,385,-940),friend=w.add('ally','ally')
  friend.team='blue';ally.seats=[friend.id]
  const blocker=heli(42,400,-919)
  const hidden=Array.from({length:11},(_,i)=>{
    const a=heli(i+60,400,-909+i*4)
    const crew=w.add('red'+i,'hidden'+i)
    a.seats=[crew.id];return a
  })
  const bodies=[v,ally,npc,blocker,...hidden]
  const scan=()=>{w.time+=.21;v.escorts=null;sortie(w,v,p,bodies,dt);return v._.wingTarget}
  assert.equal(scan(),npc.id)
  const enemy=heli(43,400,-1040),passenger=w.add('hostile','enemy')
  enemy.seats=['npc2',passenger.id];bodies.push(enemy)
  assert.equal(scan(),enemy.id)
  enemy.hp=0
  const walker=w.add('walker','walker')
  Object.assign(walker,{x:319,z:-979,y:120,protect:0})
  w.actors.push(walker)
  assert.equal(scan(),walker.id)
  walker.team=p.team
  assert.equal(scan(),npc.id)
})
test('each carrier escort hit deals four to a player and 4.8 to a light hull',()=>{
  for(const seated of [false,true]){
    const {w,v,p}=scene()
    const a=w.add('target','target')
    Object.assign(a,{x:400,y:120,z:-892,protect:0})
    const target=seated?heli(2,a.x,a.z):a
    if(seated){target.seats=[a.id];w.craft.push(target)}
    else w.actors.push(a)
    v.wingLeft=8;v._.wingShot=0
    const hp=target.hp
    for(let j=0;j<75&&!w.events.some(e=>e.escort);j++){w.time+=dt;sortie(w,v,p,w.craft,dt)}
    assert.equal(w.events.filter(e=>e.escort).length,1)
    close(hp-target.hp,seated?4.8:4)
  }
})
function damage(kind,offset=0,role,vehicle){
  const {w,p,v}=scene()
  const a=w.add('dummy','dummy')
  Object.assign(a,{hp:1000,protect:0,x:400+offset,y:120,z:-900,role,vehicle})
  w.actors=[p,a]
  const gun=gunOf({kind,coax:false})
  const g={x:400,y:120.93,z:-901,vx:0,vy:0,vz:gun.speed,kind:'rocket',weapon:20,
    by:p.id,source:v.id,fuse:1/gun.speed,_:{owner:p,dir:forward,gun}}
  w.projectileStep(g,1/gun.speed)
  return 1000-a.hp
}
test('tank shell infantry reduction applies once after distance falloff, never to the crew or naval cannon',()=>{
  const gun=gunOf({kind:'tank'})
  assert.deepEqual([gun.damage,gun.blast,gun.speed,gun.radius],[300,150,188,8.6])
  for(const role of [undefined,'ped']){
    assert.equal(damage('tank',0,role),255)
    assert.equal(damage('tank',2,role),128)
    assert.equal(damage('tank',6.45,role),64)
    assert.equal(damage('tank',9,role),0)
  }
  assert.equal(damage('frigate'),244)
  assert.equal(damage('tank',2,undefined,'passenger'),150)
})
test('a direct tank hit still removes 300 hull HP, an ordinary wreck still deals 72',()=>{
  const {w,v,p}=scene()
  const a=heli(9,400,-900)
  a.hp=1000
  w.craft.push(a)
  const gun=gunOf({kind:'tank'})
  w.projectileStep({x:400,y:120.8,z:-904,vx:0,vy:0,vz:gun.speed,kind:'rocket',weapon:20,
    by:p.id,source:v.id,fuse:1,_:{owner:p,dir:forward,gun}},dt)
  assert.equal(a.hp,700)
  const sedan=new World().vehicles.find(b=>b.kind==='sedan')
  w.vehicles.push(sedan)
  const rider=w.add('driver','driver')
  w.board(rider,sedan,0,true)
  w.destroyHull(sedan,p)
  assert.equal(rider.hp,28)
})
test('plasma damage, splash and cadence are independent of the beam',()=>{
  const g=gunOf({kind:'hive'})
  assert.deepEqual([g.damage,g.blast,g.structure,g.speed,g.radius,g.interval,g.range],[74.4,38.4,62.4,180,4.2,.5,155])
  assert.equal(damage('hive'),75)
  assert.equal(damage('hive',1.9),39)
})
