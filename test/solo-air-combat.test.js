import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parkedCraft,acquire} from '../public/flight.js'
import {flies} from '../public/flight-input.js'
import {craftSpecs} from '../public/rules.js'
import {stations,guided,traverse,missileFor} from '../public/gunnery.js'
import {killDetails} from '../public/feedback.js'

const dt=1/30
function fixture(kind){
  const w=new World(),a=w.add('a','Alpha'),b=w.add('b','Bravo')
  const spot={kind,x:500,y:120,z:-830,yaw:0}
  const v=craftSpecs[kind]?parkedCraft(spot,900):Object.assign(w.act(a.id,'callCraft',kind),spot)
  v.grounded=false
  w.craft=craftSpecs[kind]?[v]:[];w.vehicles=craftSpecs[kind]?[]:[v];w.npcs=[];w.shops=[]
  w.board(a,v,0,true)
  assert.equal(a.vehicle,v.id)
  return {w,a,b,v}
}
for(const kind of Object.keys(craftSpecs).filter(flies))test(kind+' · shootdown kills the entire crew once at altitude',()=>{
  const {w,a,b,v}=fixture(kind),crew=[a]
  if(v.seats.length>1){
    const c=w.add('c','Charlie')
    w.board(c,v,1,true)
    crew.push(c)
  }
  for(const p of crew)Object.assign(p,{protect:2,armor:100,helmet:50})
  w.dent(v,1,b,v,'heavy')
  assert.ok(a.hp&&a.vehicle)
  for(let i=0;i<2;i++)w.dent(v,100000,b,v,'heavy')
  const booms=w.events.filter(e=>e.type==='boom'&&e.wreck===v.id)
  assert.equal(booms.length,1)
  assert.ok(booms[0].shotDown&&booms[0].radius>=12)
  assert.deepEqual(booms[0].crew,crew.map(p=>p.id))
  assert.ok(v.destroyed&&!v.seats.some(Boolean))
  for(const p of crew){
    assert.deepEqual([p.hp,p.vehicle,p.respawn,p.y],[0,null,4,120])
    const kills=w.events.filter(e=>e.type==='kill'&&e.id===p.id)
    assert.equal(kills.length,1)
    const [kill]=kills
    assert.ok(kill.pvp&&kill.by===b.id&&kill.cause==='wreck')
    assert.equal(p.death,kill)
    const details=killDetails(kill)
    assert.ok(details.attacker.includes(b.name)&&details.victim.includes(p.name))
  }
})
for(const kind of Object.keys(stations).filter(guided))test(kind+' · seeker ignores pedestrians and discards stale person targets',()=>{
  const {w,a,b,v}=fixture(kind)
  Object.assign(b,{x:v.x,y:v.y,z:v.z+30,protect:0})
  const npc={...b,id:'npc',role:'ped'}
  const ray={aim:true,yaw:0,pitch:0}
  w.actors=[a,b,npc]
  assert.equal(acquire(v,v,ray,[b,npc],[v]),undefined)
  a._.input={...ray,lockRay:ray,coax:true}
  for(let i=0;i<30;i++)w.flightLock(v,a,w.craft,dt)
  assert.deepEqual([v.target,v.lock],[null,0])
  a._.launch=true
  w.flightLock(v,a,w.craft,dt)
  const g=w.projectiles[0]
  assert.equal(g.target,null)
  g.target=b.id
  w.threats()
  assert.equal(b.threat,0)
  w.boltStep(g,dt)
  assert.equal(g.target,null)
})
for(const kind of Object.keys(stations))test(kind+' · 30 Hz fine corrections use servo damping or direct aim',()=>{
  const v={kind,x:500,y:120,z:-830,yaw:0,speed:35}
  traverse(v,{yaw:.012,pitch:.012},{},dt,[])
  const error=['ufo','ufo2','hive','salvo','jet','mirage','stealth','vtol'].includes(kind)?0:.001
  assert.ok(Math.abs(.012-v.turret-error)<1e-7)
  assert.ok(Math.abs(.012-v.elevation-error)<1e-7)
})
for(const occupied of [true,false])test('seeker bracket, launch and bolt agree with '+(occupied?'a distant passenger':'NPC traffic only'),()=>{
  const {w,a,b,v}=fixture('jet')
  const npc=parkedCraft({kind:'heli',x:500,y:120,z:-791,yaw:0},901)
  npc.seats[0]='npc'
  const other=parkedCraft({kind:'heli',x:515,y:120,z:-728,yaw:0},902)
  if(occupied)w.board(b,other,1,true)
  const expected=occupied?other.id:null
  w.craft.push(npc,other)
  a._.input={aim:true,lockRay:{aim:true,yaw:0,pitch:0},coax:true}
  v.target=npc.id;v.lock=.9
  for(let i=0;i<30;i++)w.flightLock(v,a,w.craft,dt)
  assert.deepEqual([v.target,v.lock],[expected,occupied?1:0])
  a._.launch=true
  w.flightLock(v,a,w.craft,dt)
  assert.equal(w.events.findLast(e=>e.type==='launch').target,expected)
  assert.equal(w.projectiles.at(-1).target,expected)
})
for(const kind of Object.keys(stations).filter(guided))test(kind+' · selecting missiles auto-locks; guns and empty seats clear guidance',()=>{
  const {w,a,b,v}=fixture(kind)
  const other=parkedCraft({kind:'heli',x:500,y:120,z:-770,yaw:0},902)
  w.craft.push(other)
  w.board(b,other,0,true)
  w.actors=[a,b]
  function step(coax,fire=false){
    w.input(a.id,{flight:true,coax,aim:!coax,fire,yaw:0,pitch:0})
    w.flightLock(v,a,w.craft,dt)
  }
  for(let i=0;i<32;i++)step(false)
  assert.deepEqual([v.target,v.lock],[null,0])
  const ticks=['jet','mirage','stealth','vtol'].includes(kind)?2:3
  for(let i=1;i<ticks;i++){step(true);assert.ok(v.lock>0&&v.lock<1)}
  step(true)
  assert.deepEqual([v.target,v.lock],[other.id,1])
  step(false)
  assert.deepEqual([v.target,v.lock],[null,0])
  other.seats[0]=null
  step(true,true)
  const g=w.projectiles.at(-1)
  assert.equal(g.target,null)
  for(let i=0;i<3;i++)w.boltStep(g,dt)
  assert.equal(g.target,null)
})
test('a steady aircraft follows downward aim more precisely than one strafing at speed',()=>{
  const miss=lateral=>{
    const v={kind:'heli',x:500,y:120,z:-830,yaw:0,lateral,elevation:-.4}
    traverse(v,{yaw:.012,pitch:-.4},{},dt,[])
    return .012-v.turret
  }
  assert.ok(Math.abs(miss(0)*2-miss(30))<1e-8)
})

test('hoverbike · 60% more speed over the same 312 m flight, including the partial final step',()=>{
  const {w,a,v}=fixture('hoverbike'),missile=missileFor(v.kind)
  w.actors=[a]
  const g={id:'b1',kind:'bolt',source:v.id,by:a.id,x:500,y:120,z:-820,
    _:{dir:{x:0,y:0,z:1},life:missile.life,missile,mount:v.kind,owner:a,bike:true}}
  for(let i=1;i<=90;i++){
    assert.equal(w.boltStep(g,dt),i<90)
    if(i===30)assert.ok(Math.abs(g.z+820-65.278*1.6)<1e-8)
  }
  assert.ok(Math.abs(g.z+820-312)<1e-8)
})

test('guided rounds retain travel distance and let fast crossings break lock',()=>{
  for(const [kind,speed,range] of [['jet',197.064,1104],['stealth',197.064,1104],['vtol',197.064,1104],
    ['mirage',197.064,1104],['skycar',97.222,246],['hovercar',52.778,252],['hoverbike',104.4448,312]]){
    const missile=missileFor(kind)
    assert.equal(missile.speed,speed)
    assert.ok(Math.abs(missile.life*speed-range)<.001)
  }
  for(const [speed,turn] of [[0,false],[18,false],[60,false],[80,true]]){
    const {w,a,b,v}=fixture('jet')
    const target=parkedCraft({kind:'jet',x:500,y:120,z:-600,yaw:Math.PI/2},901)
    w.craft.push(target)
    w.board(b,target,0,true)
    w.actors=[a,b]
    const g={id:'b1',kind:'bolt',source:v.id,by:a.id,target:target.id,x:500,y:121,z:-830,
      _:{dir:{x:0,y:0,z:1},life:3,missile:missileFor('jet'),mount:'jet',owner:a,fighter:true,thermal:true}}
    for(let j=0;j<42;j++){
      target.speed=turn&&j<15?0:speed
      target.spin=turn&&j>=15?2:0
      target.x+=target.speed*dt
      if(!w.boltStep(g,dt))break
    }
    assert.equal(!!target.destroyed,speed<60)
    if(speed>=60)assert.equal(g.target,null)
  }
})
