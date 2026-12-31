import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { command } from '../missions.js'
import { docks, deliveries, nearbyWalls, water, ground } from '../public/map.js'
import { craftStats, entrySeat, vehicleContact, nearestCar } from '../public/rules.js'
import { blockedByWall, carsTouch } from '../public/driving.js'
import { navigate, parkedCraft } from '../public/flight.js'
import { unpack, stepSeconds as dt } from '../public/sync.js'
import { sameSlot, previewCraft, jetStarts, trainingStrip, findCraftSite } from '../public/summon-sites.js'
import { releaseSummon, stepSummons } from '../summon-system.js'

const ownerCraft = (w,p,kind='heli') => w.craft.find(v=>sameSlot(v,p.id,kind,false))
const delivery = (w,p) => w.events.findLast(e=>e.type==='craftDelivery' && e.id===p.id)

function call(w,p,kind) {
  command({world:w},p.id,'callCraft',kind)
  return ownerCraft(w,p,kind)
}

function arrive(w,p) {
  // Place the simulated tester at the proposed on-foot destination, then
  // use the real F action, seating, pilot input and collision rules.
  const {x,y,z} = delivery(w,p), v = w.craft.find(v=>v.id===delivery(w,p).vehicle)
  Object.assign(p,{x,y,z,yaw:Math.atan2(v.x-x,v.z-z)})
  assert.ok(w.free(p,{...p}),v.kind+' boarding area')
  assert.equal(nearestCar(p,w.vehicles,w.craft,w.players),v)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,v.id)
  assert.equal(v.seats[0],p.id)
}

for (const kind of Object.keys(craftStats)) {
  test(kind+' · eight same-tick free deliveries use distinct, accessible and unoccupied stands', () => {
    const w=new World(), guests=Array.from({length:8},(_,i)=>w.add('p'+i,'乘員'+i))
    const publicFleet=structuredClone(w.craft)
    for (const p of guests) {
      p.money=0
      const v=call(w,p,kind)
      assert.ok(v,p.id+' '+JSON.stringify(w.events.at(-1)))
      assert.equal(v.kind,kind)
      assert.equal(v.hp,craftStats[kind].hp)
      assert.equal(p.money,0)
      assert.deepEqual(p.garage,[])
      assert.equal(p.callCooldown,7.5)
      assert.equal(delivery(w,p).vehicle,v.id)
      assert.equal(v.y,kind==='boat'?water[0].y:ground(v.x,v.z,0))
      assert.ok(!blockedByWall(v,craftStats[kind]))
      assert.ok(!w.poleContact(v,true))
      assert.ok(!w.craft.concat(w.vehicles).some(u=>u!==v && carsTouch(v,u)))
      for (const a of [...w.players.values(), ...w.npcs]) {
        if (a.vehicle || Math.abs(v.y-a.y)>2) continue
        assert.ok(!vehicleContact(v,a,.55))
      }
      if (kind==='heli') {
        for (const b of nearbyWalls(v.x,v.z,4)) {
          if (b.base+b.h<=v.y) continue
          assert.ok(Math.hypot(Math.max(0,Math.abs(v.x-b.x)-b.w/2),Math.max(0,Math.abs(v.z-b.z)-b.d/2))>3.38)
        }
      }
      if (kind==='boat') {
        const r=water[0]
        assert.ok(Math.abs(v.x-r.x)+craftStats.boat.w/2 < r.w/2)
        assert.ok(Math.abs(v.z-r.z)+craftStats.boat.d/2 < r.d/2)
        assert.ok(r.depth>=1)
      }
      assert.equal(call(w,p,kind),v)
    }
    assert.equal(publicFleet.length,docks.length+8)
    assert.deepEqual(w.craft.slice(0,publicFleet.length),publicFleet)
    assert.equal(w.craft.length,publicFleet.length+8)
    assert.equal(new Set(w.craft.map(v=>v.id)).size,w.craft.length)
    for (const p of guests) arrive(w,p)
    if (kind==='jet' || kind==='boat') {
      for(let i=0;i<(kind==='jet'?180:45);i++) {
        for(const p of guests) w.input(p.id,{z:1,jump:kind==='jet'})
        w.step(dt)
      }
      for(const p of guests) {
        const v=ownerCraft(w,p,kind)
        assert.ok(v.speed>10 && v.hp===craftStats[kind].hp)
        if (kind==='jet') assert.ok(!v.grounded && v.y>4)
        else assert.equal(v.y,water[0].y)
      }
    } else {
      if(kind==='heli')for(let j=0;j<90;j++){for(const p of guests)w.input(p.id,{z:1});w.step(dt)}
      for(let i=0;i<36;i++) {
        for(const p of guests) w.input(p.id,{jump:true})
        w.step(dt)
      }
      for(const p of guests) {
        const v=ownerCraft(w,p,kind)
        assert.ok(!v.grounded && v.y-v._.home.y>5 && v.hp===craftStats[kind].hp)
      }
    }
  })
}

test('each departure lane clears the longer fighter roll and reaches 15 m within 220 m', () => {
  for (const base of jetStarts) {
    const v=parkedCraft({...base,kind:'jet'},0)
    let lifted,high
    for (let i=1;i<=205;i++) {
      navigate(v,{flight:true,jump:true,z:1},dt,[],()=>assert.fail('blocked takeoff'),()=>true)
      if (!v.grounded && !lifted) lifted = {i,metres:v.x-base.x}
      if (v.y>=15 && !high) high = {i,metres:v.x-base.x}
    }
    assert.equal(lifted.i,158)
    assert.ok(Math.abs(lifted.metres-154.107)<.01)
    assert.equal(high.i,183)
    assert.ok(high.metres<220)
    assert.ok(Math.abs(high.metres-211.977)<.01)
    assert.ok(base.to-base.x>=high.metres+v.speed)
  }
})

test('authoritative choice rejects forged payloads and invalid actor states, preserves private vehicles and stock', () => {
  const w=new World(),p=w.add('p','甲')
  p.garage=['apex']
  const car=w.callCar(p,'apex',deliveries)
  assert.ok(car)
  const old=structuredClone({money:p.money,garage:p.garage,inventory:p.inventory})
  for(const kind of [null,{},['jet'],'unknownCar','toString','__proto__',{kind:'heli',x:5,y:5,z:10,hp:999}])
    assert.ok(!call(w,p,kind))
  for (const key of ['airborne','swimming','parachute','bail','rescue','primed','vehicle']) {
    p[key]=1
    assert.ok(!call(w,p,'jet'))
    p[key]=0
  }
  p.hp=0
  assert.ok(!call(w,p,'jet'))
  p.hp=100
  const predicted=previewCraft(p,'hoverbike',unpack({...structuredClone(w.snapshot()),full:true},{}))
  const bike=call(w,p,'hoverbike')
  assert.ok(bike)
  assert.deepEqual(predicted,(( {x,y,z,name,distance})=>({x,y,z,name,distance}))(delivery(w,p)))
  const jet=call(w,p,'jet')
  assert.equal(jet.kind,'jet')
  assert.equal(ownerCraft(w,p,'hoverbike'),bike)
  w.time=7.499
  assert.equal(call(w,p,'heli'),jet)
  w.time=7.5
  w.dent(bike,53)
  bike.cooldown=2.4
  bike.broken=3
  const bike2=call(w,p,'hoverbike')
  assert.notEqual(bike.id,bike2.id)
  assert.equal(bike2.hp,bike.hp)
  assert.equal(bike2.broken,3)
  assert.ok(Math.abs(bike2.cooldown-2.4)<1e-6)
  w.time=30
  stepSummons(w,dt)
  assert.equal(call(w,p,'boat').kind,'boat')
  w.time=45
  assert.equal(call(w,p,'hoverbike').hp,bike.hp)
  assert.equal(w.vehicles.find(v=>v.owner===p.id),car)
  assert.deepEqual({money:p.money,garage:p.garage,inventory:p.inventory},old)
})

test('a blocked runway, a crossing car and a player on a reserved pad cause reassignment without injury', () => {
  const w=new World(),p=w.add('p','甲'),q=w.add('q','乙')
  const pick=()=>findCraftSite(p,'jet',w)?.place
  const first=pick()
  assert.ok(first)
  const n=w.npcs.find(n=>!n.vehicle)
  Object.assign(n,{x:first.x+50,y:first.y,z:first.z})
  const second=pick()
  assert.notEqual(first.z,second.z)
  Object.assign(q,second)
  const third=pick()
  assert.notEqual(third.z,second.z)
  const car=w.vehicles[0]
  Object.assign(car,{x:third.x,y:third.y,z:third.z-25,yaw:0,speed:35,lateral:0})
  const v=call(w,p,'jet')
  assert.ok(![first.z,second.z,third.z].includes(v.z))
  assert.equal(n.hp,100)
  assert.equal(q.hp,100)
  // Recompute against all occupied lanes. Failure must leave the old
  // craft usable and must not begin a new cooldown.
  w.time+=16
  for (const stand of [...jetStarts,trainingStrip]) w.craft.push(parkedCraft({...stand,kind:'jet'},100+w.craft.length))
  assert.equal(call(w,p,'jet'),v)
  assert.equal(p.callCooldown,0)
  assert.equal(w.events.filter(e=>e.type==='craftDelivery').length,1)
})

test('damage, disconnect and restoration never reset a live delivery or bypass the wreck cooldown', () => {
  const w=new World(),p=w.add('p','甲')
  const v=call(w,p,'heli')
  w.dent(v,25)
  const saved=w.disconnect(p.id)
  assert.ok(w.restore(saved))
  const bike=call(w,p,'hoverbike')
  assert.equal(bike.kind,'hoverbike')
  assert.equal(ownerCraft(w,p),v)
  assert.equal(v.hp,craftStats.heli.hp-25)
  w.time=16
  w.dent(v,v.hp)
  assert.ok(v.destroyed&&v.hp===0)
  assert.equal(call(w,p,'jet'),v)
  assert.equal(p.callCooldown,15)
  const restored=w.disconnect(p.id)
  for(let i=0;i<541;i++) stepSummons(w,dt)
  assert.equal(ownerCraft(w,p),undefined)
  assert.equal(ownerCraft(w,p,'hoverbike'),bike)
  assert.ok(w.restore(restored))
  w.time=30.999
  assert.ok(!call(w,p,'jet'))
  w.time=31
  assert.equal(call(w,p,'jet').kind,'jet')
})

test('passenger may take control after the pilot drops, without theft, eviction or an orphaned seat', () => {
  const w=new World(), p=w.add('p','甲'), b=w.add('b','乙')
  const v=call(w,p,'heli')
  assert.equal(entrySeat(b,v,w.players),-1)
  assert.equal(entrySeat(b,v,w.players,'passenger'),-1)
  w.board(b,v,1)
  assert.equal(b.vehicle,null)
  arrive(w,p)
  const {x,y,z}=delivery(w,p)
  Object.assign(b,{x,y,z})
  w.act(b.id,'enter')
  settleDoor(w,b)
  assert.deepEqual(v.seats,[p.id,b.id])
  w.time=16
  const departed=w.disconnect(p.id)
  assert.deepEqual(v.seats,[null,b.id])
  b._.lock=0
  w.act(b.id,'takeOver')
  assert.deepEqual(v.seats,[b.id,null])
  assert.equal(v.owner,p.id)
  assert.ok(w.restore(departed))
  assert.equal(call(w,p,'jet'),v)
  w.disconnect(p.id)
  releaseSummon(w,p.id)
  stepSummons(w,dt)
  assert.equal(ownerCraft(w,p),v)
  w.disconnect(b.id)
  stepSummons(w,dt)
  assert.equal(ownerCraft(w,p),undefined)
  assert.ok(v.seats.every(id=>id===null))
})

test('an unattended distant vehicle retires safely without repairing its damage', () => {
  const w=new World(),p=w.add('p','甲'),v=call(w,p,'jet')
  w.dent(v,37)
  w.time=170
  stepSummons(w,170)
  assert.equal(ownerCraft(w,p),v)
  w.time=181
  stepSummons(w,11)
  assert.equal(ownerCraft(w,p),undefined)
  assert.equal(call(w,p,'jet').hp,v.hp)
})

test('four fighters can board and take off along both axes of the street grid',()=>{
  for(const kind of ['jet','mirage','stealth','vtol'])for(const [x,z,yaw] of [[-51,-288,Math.PI/2],[192,-243,0]]){
    const w=new World(),p=w.add('p','pilot')
    Object.assign(p,{x,y:0,z,yaw})
    const marker=previewCraft(p,kind,w)
    assert.ok(marker.name.includes('大馬路')&&marker.distance<40)
    const v=call(w,p,kind)
    assert.equal(v.yaw,yaw)
    Object.assign(p,{x:marker.x,y:marker.y,z:marker.z,yaw:Math.atan2(v.x-marker.x,v.z-marker.z)})
    w.act(p.id,'enter')
    assert.equal(p.transfer?.id,v.id)
    for(let i=0;i<180&&p.transfer;i++)w.step(dt)
    assert.equal(p.vehicle,v.id)
    const hp=v.hp
    for(let i=0;i<225&&v.y<15;i++){
      w.input(p.id,{flight:true,z:1,jump:true,yaw})
      w.step(dt)
    }
    assert.ok(!v.grounded&&v.y>=15&&v.hp===hp,JSON.stringify([kind,x,z,v.y,v.hp]))
  }
})
