import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { signalAt, vendors } from '../public/urban.js'
import { moveBody, vehicleStats } from '../public/rules.js'
import { groups, delta, unpack, stepSeconds as dt } from '../public/sync.js'

function advance(w, frames) {
  for (let i=0; i<frames; i++) w.step(dt)
}

test('one uninterrupted minute of city traffic observes the signal and pedestrian phases', t => {
  const w = new World()
  const cars = w.vehicles.filter(v => v._.path && v.kind !== 'patrol')
  assert.equal(cars.length,12)
  const stops = cars.map(v => ({ id:v.id, total:0, run:0, longest:0, resumed:false }))
  const intents = new Set(), active = new Set(), staff = new Set()
  let crossings = 0
  for (let i=0; i<1800; i++) {
    w.step(dt)
    for (const n of w.npcs) {
      assert.ok(n.hp > 0)
      if (n.role === 'ped') intents.add(n.intent)
      if (n.role === 'vendor' && n.intent === 'trade') staff.add(n.id)
      if (n.intent === 'cross') {
        const {x,z} = n._.crossing
        assert.ok(signalAt(w.time,x,z).walk, n.id+' crossing at '+w.time)
        assert.ok(moveBody({...n},0,0,.46,1.55), n.id)
        active.add(n.id)
      } else if (active.delete(n.id)) crossings++
    }
    cars.forEach((v,j) => {
      const s = stops[j]
      if (v._.reason === 'signal' && Math.abs(v.speed) < .2) {
        const x = Math.round(v.x/48)*48, z = Math.round(v.z/48)*48
        const axis = Math.abs(Math.sin(v.yaw)) > .707 ? 'x' : 'z'
        assert.notEqual(signalAt(w.time,x,z)[axis],'green')
        const line = Math.abs(axis==='x'?x-v.x:z-v.z)-vehicleStats[v.kind].d/2
        assert.ok(line > 9.88, v.id + ' front of car over stop line at ' + line)
        s.total++
        s.longest=Math.max(s.longest,++s.run)
      } else {
        if (s.total && v.speed > 2) s.resumed = true
        s.run = 0
      }
    })
  }
  assert.ok(crossings >= 5)
  for (const intent of ['wait','cross','shop','queue','pair','rest']) assert.ok(intents.has(intent),intent)
  assert.equal(staff.size, vendors.length)
  for (const s of stops) assert.ok(s.longest > 30 && s.resumed, s.id)
  assert.ok(!w.events.some(e => e.type === 'crash' || e.type === 'hit'))
  t.diagnostic('Stops below 0.2 m/s, frames per car: '+stops.map(s=>s.id+'='+s.total).join(', ')+'; crossings='+crossings)
})

function approach() {
  const w = new World(), driver = w.npcs.find(n => n.role === 'driver')
  const car = w.vehicles.find(v=>v.id===driver.vehicle)
  w.npcs = w.npcs.filter(n=>n.vehicle===car.id)
  w.shops=[]
  return {w,car,driver}
}

test('turning drivers yield to a pedestrian in the outgoing street and resume only after clearance',()=>{
  const {w,car}=approach(), p=w.add('p','crossing')
  Object.assign(car,{x:36,z:-45,speed:4})
  Object.assign(p,{x:45,z:-39.7,protect:0})
  advance(w,75)
  assert.equal(car._.reason,'yield')
  assert.equal(car.speed,0)
  assert.ok(car.x<44)
  assert.equal(p.hp,100)
  p.x=39.7
  advance(w,80)
  assert.ok(car.z > -38)
  assert.equal(p.hp,100)
})

test('a live red-light queue does not sound a horn or swerve, but a wreck prompts a checked detour',()=>{
  const {w,car}=approach(), obstacle=w.vehicles[0], leader=w.add('p','stopped')
  Object.assign(obstacle, {x:car.x+9,z:car.z,yaw:car.yaw})
  w.board(leader,obstacle,0)
  obstacle._.reason='signal'
  advance(w,104)
  assert.equal(car._.reason,'queue')
  assert.equal(car.speed,0)
  assert.ok(!w.events.some(e=>e.type==='horn'))
  w.leave(leader)
  Object.assign(leader,{x:-35,z:0})
  Object.assign(obstacle,{hp:0,respawn:16})
  let reversed=false
  for(let i=0;i<240;i++){
    w.step(dt)
    if(car.speed<0) reversed=true
  }
  assert.ok(reversed && car.x>obstacle.x+2)
  assert.equal(w.events.filter(e=>e.type==='horn'&&e.id===car.id).length,1)
  assert.equal(car.hp,vehicleStats[car.kind].hp)
})

test('dispatched police still brake for a bystander and leave the pursuit when dispatch expires',()=>{
  const w=new World(), suspect=w.add('p','target'), other=w.add('q','bystander')
  const car=w.vehicles.find(v=>w.find(v.seats[0])?.role==='swat')
  Object.assign(car,{x:0,z:-25,yaw:0,speed:7})
  Object.assign(suspect,{x:0,z:0,wanted:4,dispatch:2})
  suspect._.zone={x:0,y:0,z:0}
  Object.assign(other,{x:0,z:-19,protect:0})
  advance(w,30)
  assert.ok(car.siren)
  assert.equal(car.speed,0)
  assert.equal(car._.reason,'yield')
  assert.equal(other.hp,100)
  advance(w,45)
  // A visible four-star suspect renews the pursuit. Break line of sight
  // and allow the remaining search timer to expire before checking recall.
  assert.ok(suspect.dispatch>0)
  assert.ok(car.siren||!car.seats[0])
  assert.equal(other.hp,100)
  Object.assign(suspect,{x:16,y:0,z:288})
  const remaining=suspect.dispatch
  advance(w,Math.ceil(remaining/dt)+2)
  assert.equal(suspect.dispatch,0)
  assert.ok(!w.vehicles.some(v=>v.siren))
  assert.equal(other.hp,100)
})

test('sight, occlusion, hearing and individual reaction time shape escape and recovery',()=>{
  const w=new World()
  const [front,back,close,behind,far] = w.npcs.filter(n=>n.role==='ped')
  w.npcs=[front,back,close,behind,far]
  w.vehicles=[]; w.shops=[]
  const source={x:0,z:0,y:0,weapon:0}
  Object.assign(front,{x:0,z:4,yaw:Math.PI})
  Object.assign(back,{x:0,z:-4,yaw:Math.PI})
  Object.assign(close,{x:1.8,z:0,yaw:Math.PI/2})
  Object.assign(far,{x:0,z:25,yaw:Math.PI})
  Object.assign(behind,{x:-31.5,z:-56,yaw:Math.PI})
  w.witnesses(source)
  assert.ok(front._.alert && close._.alert)
  assert.notEqual(front._.alert.at,close._.alert.at)
  assert.ok(!back._.alert && !far._.alert)
  w.witnesses({...source,weapon:2})
  assert.ok(back._.alert && !far._.alert)
  w.witnesses({x:-31.5,z:-65,y:0,weapon:2})
  assert.ok(!behind._.alert)
  const car=new World().vehicles.find(v=>v.kind==='suv')
  Object.assign(car,{x:0,z:2,yaw:Math.PI/2})
  w.vehicles.push(car)
  assert.equal(w.seesDanger(front,source,.14),false)
  w.vehicles=[]
  assert.equal(w.seesDanger(front,source,.14),true)
  const actions=new Set()
  for(let i=0;i<245;i++) {
    w.step(dt)
    actions.add(front.action)
    assert.ok(moveBody({...front},0,0,.46,1.55))
  }
  for(const action of ['surprise','scared','flee','cover']) assert.ok(actions.has(action),action)
  assert.equal(front._.fear,0)
  for(const cue of ['panic','relief']) assert.ok(w.events.some(e=>e.cue===cue && e.id===front.id))
})

test('two decoded peers agree on passenger bracing, shopping, pairs, crosswalks and shopkeeper recovery',()=>{
  const w=new World(), peers=[{},{}], seen=new Set()
  const clerk=w.npcs[0], passenger=w.npcs.find(n=>n.role==='passenger')
  const v=w.vehicles.find(v=>v.id===passenger.vehicle)
  v._.crash=.34
  w.alarm(clerk,{x:clerk.x,y:0,z:clerk.z+2})
  let previous
  for(let i=0;i<720;i+=2){
    advance(w,2)
    const frame=structuredClone(w.snapshot())
    const packet=JSON.stringify({...delta(frame,previous),full:!previous})
    previous=Object.fromEntries(groups.map(k=>[k,new Map(frame[k].map(a=>[a.id,a]))]))
    for(const state of peers) unpack(JSON.parse(packet),state)
    for(const n of w.npcs){
      if(n.intent) seen.add(n.intent)
      for(const state of peers){
        const b=state.npcs.get(n.id)
        for(const key of ['role','variant','action','intent','brace','look','x','z','hp','vehicle'])
          assert.ok(b[key] === n[key], n.id+' '+key)
      }
    }
    if(i===0) assert.ok(passenger.brace>.9)
  }
  for(const flag of ['brace','shelter','return','work','pair','shop','trade','queue','wait','cross'])
    assert.ok(seen.has(flag),flag)
  assert.equal(clerk.intent,'work')
  assert.ok(Math.abs(clerk.z-clerk._.home.z)<.11)
})
