import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {airSeaSlot} from '../public/summon-sites.js'
import {fleetMenu} from '../public/summon-ui.js'
import {fleetSpecs,traceWall} from '../public/rules.js'
import {airportGates,secureAirfield,renderPerimeter} from '../public/songshan-perimeter.js'
import {taipei101,walls,airBounds} from '../public/map.js'
import {callCraft,releaseSummon,stepSummons} from '../summon-system.js'
import {transferPose,transferPlan} from '../public/boarding.js'

test('storm shares the boat slot but retains its amphibious road delivery',()=>{
  const w=new World(),p=w.add('solo','solo')
  const car=callCraft(w,p,'sedan')
  const storm=callCraft(w,p,'storm')
  assert.ok(car&&storm&&w.vehicles.includes(car)&&w.vehicles.includes(storm))
  assert.ok(p.airSeaCooldown>0)
  assert.ok(!callCraft(w,p,'boat'))
  w.time+=8
  const boat=callCraft(w,p,'boat')
  assert.ok(boat&&w.craft.includes(boat)&&!w.vehicles.includes(storm)&&w.vehicles.includes(car))
})

test('all catalogue branches map to exactly two independent loan slots',()=>{
  for(const g of fleetMenu)for(const k of g.models)assert.equal(airSeaSlot(k),['飛機','船'].includes(g.title),k)
  const w=new World(),p=w.add('solo','solo')
  const call=k=>callCraft(w,p,k)
  const car=call('sedan')
  assert.equal(p.airSeaCooldown,0)
  w.time+=1
  const jet=call('heli')
  assert.ok(car&&jet&&w.vehicles.includes(car))
  assert.equal(p.roadCooldown,6.5)
  assert.equal(p.airSeaCooldown,7.5)
  assert.ok(!call('boat')&&!call('ufo'))
  w.time+=7
  jet.seats[0]='occupied'
  const saucer=call('ufo')
  assert.ok(saucer&&!w.vehicles.includes(car)&&w.craft.includes(jet))
  w.time+=1
  call('boat')
  assert.ok(w.craft.includes(jet))
  jet.seats[0]=null
  jet.hp=5
  const boat=call('boat')
  assert.ok(boat&&!w.craft.includes(jet)&&w.craft.includes(saucer))
  w.time+=8
  const next=call('apex')
  assert.ok(next&&w.craft.includes(boat)&&!w.craft.includes(saucer))
  boat.hp=next.hp=4;p.protect=0;w.hurt(p,110,null,0)
  assert.equal(boat.hp,fleetSpecs.boat.hp)
  assert.equal(next.hp,fleetSpecs.apex.hp)
  assert.equal(p._.airSeaFleet.stock.heli.hp,fleetSpecs.heli.hp)
  next.seats[0]='occupied'
  releaseSummon(w,p.id)
  assert.ok(!w.craft.includes(boat)&&w.vehicles.includes(next))
  next.seats[0]=null;stepSummons(w,.03)
  assert.ok(!w.vehicles.includes(next))
})

test('stealth scales both direct legs, including the release and seat handoff',()=>{
  const v={id:'jet',kind:'stealth',x:0,y:0,z:0,yaw:0}
  for(const out of [true,false]){
    const a=transferPlan(v,0,{x:1.5,y:0,z:1,yaw:0},out,0)
    assert.ok(Math.abs(a.duration-(a.lead?.seconds||0)-(out?1.3328:1.15899))<1e-6)
    assert.ok(Math.abs(transferPose(a,v,a.duration).phase-(out?0:1))<1e-5)
  }
})

test('Songshan barrier and art reach 26.8 m together while existing gate lanes stay clear',()=>{
  const strips=[],lights=[],panels=[]
  secureAirfield((x,z,w,d,h,b,c,k)=>{if(k==='perimeter')strips.push({x,z,w,d,h});return {}},
    (part,x,z,y,a)=>{if(part==='fence')renderPerimeter({part,x,z,...a},{box(x,y,z,w,h,d){if(h>20)panels.push(y+h/2)},detail(){},light(x,y,z,w,h){lights.push(y-h/2)}})})
  assert.ok(lights.length&&lights.every(y=>Math.abs(y-26.8)<1e-6))
  assert.ok(panels.length&&panels.every(y=>Math.abs(y-26.8)<1e-6))
  assert.ok(strips.length&&strips.every(s=>s.h===26.8))
  for(const g of airportGates)assert.ok(!strips.some(s=>Math.abs(s.x-g.x)<s.w/2+3&&Math.abs(s.z-g.z)<s.d/2+2))
})

test('landmark dominates Xinyi and eight bays, with solid spire and open air above',()=>{
  const {x,z,roof,tip,base,module}=taipei101
  assert.equal(base+8*module,roof)
  const tallest=Math.max(...walls.filter(w=>Math.hypot(w.x-x,w.z-z)<500&&w.x!==x&&w.facade?.x!==x&&w.site!=='tower').map(w=>w.base+w.h))
  assert.ok(tip/tallest>1.75&&tip/tallest<1.76)
  assert.ok(airBounds.maxY>tip+200)
  assert.equal(traceWall({x,y:tip+10,z},{x:0,y:-1,z:0}),10)
  assert.ok(traceWall({x,y:tip+1,z:z-10},{x:0,y:0,z:1})>20)
})
