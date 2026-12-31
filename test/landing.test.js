import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {craftStats,vehicleHealth} from '../public/rules.js'
import {touchdown} from '../public/flight.js'
import {ground,flyoverX} from '../public/map.js'

const dt=1/30
function drop(kind,altitude,sink,extra={}){
  const w=new World(()=>0),v=w.craft.find(v=>v.kind===kind),p=w.add('p','飛行員')
  w.board(p,v,0)
  Object.assign(v,{x:0,z:144,y:altitude,yaw:Math.PI/2,grounded:false,vy:-sink,speed:kind==='jet'?22:0,...extra})
  // Stop after settling so a subsequent runway overrun is a separate impact.
  let settled=0
  for(let i=0;i<150&&v.hp&&settled<5;i++){
    w.input(p.id,{z:kind==='jet'?1:0,crouch:true})
    w.step(dt)
    if(v.grounded)settled++
  }
  const contacts=w.events.filter(e=>e.type==='crash'&&e.id===v.id&&e.landing)
  assert.equal(contacts.length,1,kind+' duplicate or missing contact')
  assert.equal(vehicleHealth(v),craftStats[kind].hp-contacts[0].damage)
  if(v.depleted)assert.deepEqual([p.vehicle,v.destroyed,v.seats[0]],[null,true,null])
  return {v,p,hit:contacts[0]}
}

test('a controlled descent flares before touchdown, but a late vertical impact is lethal',()=>{
  for(const [kind,speed] of [['heli',10],['hoverbike',13],['jet',30]]){
    const {v,hit}=drop(kind,31,5)
    assert.ok(hit.speed<speed&&hit.speed<4,kind+' flare '+hit.speed)
    assert.equal(hit.damage,0,kind+' '+hit.part)
    assert.equal(v.hp,craftStats[kind].hp)
    const crash=drop(kind,.35,30)
    assert.equal(crash.hit.landing,'crash')
    assert.equal(crash.v.hp,0)
    const soft=drop(kind,.06,2)
    assert.equal(soft.hit.landing,'buffer')
    assert.equal(soft.hit.damage,0)
    assert.ok(soft.v.grounded)
  }
})

test('wingtip, belly and gear geometry grade the same jet arrival differently',()=>{
  const jet={kind:'jet',x:0,z:0,yaw:0,pitch:0,bank:0,lateral:0,gear:1}
  const wheel=touchdown(jet,3),wing=touchdown({...jet,bank:.41},3),belly=touchdown({...jet,gear:0},3)
  assert.equal(wheel.part,'gear')
  assert.equal(wing.part,'wing')
  assert.ok(wing.x< -3&&wing.damage>0)
  assert.equal(belly.part,'belly')
  assert.ok(belly.damage>wheel.damage)
  assert.equal(drop('jet',.21,6,{bank:.41}).hit.part,'wing')
  assert.equal(drop('jet',.06,4.5).hit.landing,'scrape')
  assert.equal(drop('jet',.06,7).hit.landing,'hard')
})

test('fall injury uses touchdown speed once, respects short jumps and a downed body follows the sloping ramp',()=>{
  for(const [height,status] of [[1,'fine'],[5,'hurt'],[18,'dead']]){
    const w=new World(),p=w.add('p','落地')
    Object.assign(p,{x:4,y:height,z:128,airborne:true,protect:0})
    for(let i=0;i<78;i++)w.step(dt)
    const hits=w.events.filter(e=>e.id===p.id&&e.type==='hit'&&e.cause==='fall')
    assert.equal(hits.length,status==='fine'?0:1)
    assert.equal(p.y,0)
    if(status==='hurt')assert.ok(p.hp>0&&p.hp<100)
    if(status==='dead')assert.ok(!p.hp&&w.events.some(e=>e.type==='kill'&&e.cause==='fall'))
  }
  for(const s of [-1,1]){
    const w=new World(),p=w.add('p','匝道')
    Object.assign(p,{x:flyoverX,z:s*72,y:ground(flyoverX,72,6),protect:0})
    const old=p.y
    w.hurt(p,110,null,0)
    for(let i=0;i<30;i++)w.step(dt)
    assert.ok(p.y<old&&s*p.z>72.4)
    assert.equal(p.y,ground(p.x,p.z,6))
  }
})
