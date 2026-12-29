import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parkedCraft,acquire} from '../public/flight.js'
import {flies} from '../public/flight-input.js'
import {craftSpecs} from '../public/rules.js'
import {stations,guided,traverse} from '../public/gunnery.js'
import {killDetails} from '../public/feedback.js'

const dt=1/30
function fixture(kind){
  const w=new World(),a=w.add('a','Alpha'),b=w.add('b','Bravo')
  const v=parkedCraft({kind,x:500,y:120,z:-830,yaw:0},900)
  v.grounded=false
  w.craft=[v];w.vehicles=[];w.npcs=[];w.shops=[]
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
for(const kind of Object.keys(stations))test(kind+' · 30 Hz fine corrections use servo damping or instantaneous saucer aim',()=>{
  const v={kind,x:500,y:120,z:-830,yaw:0,speed:35}
  traverse(v,{yaw:.012,pitch:.012},{},dt,[])
  const error=kind==='ufo'||kind==='ufo2'?0:.001
  assert.ok(Math.abs(.012-v.turret-error)<1e-7)
  assert.ok(Math.abs(.012-v.elevation-error)<1e-7)
})
test('a steady aircraft follows downward aim more precisely than one strafing at speed',()=>{
  const miss=lateral=>{
    const v={kind:'heli',x:500,y:120,z:-830,yaw:0,lateral,elevation:-.4}
    traverse(v,{yaw:.012,pitch:-.4},{},dt,[])
    return .012-v.turret
  }
  assert.ok(Math.abs(miss(0)*2-miss(30))<1e-8)
})
