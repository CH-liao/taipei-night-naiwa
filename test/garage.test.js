import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { garage, deliveries } from '../public/map.js'
import { carPrices, vehicleStats, useTarget } from '../public/rules.js'
import { drive, resetDrive } from '../public/driving.js'
import { stepSeconds as dt, delta, unpack } from '../public/sync.js'

const owned = (w, p) => w.vehicles.find(v => v.owner === p.id)
function visit(w, id = 'p', x = 0) {
  const p = w.add(id, id)
  p.money = 1200
  Object.assign(p, { x: garage.x + x, z: garage.z + 2 })
  return p
}
function tick(w, seconds) {
  for (let i = 0; i < seconds * 30; i++) w.step(dt)
}

test('showroom performance, dry-road braking, acceleration and server prices', () => {
  // Top speed, peak thrust, dry service deceleration, steering, and measured
  // speed after a one-second launch through the actual gearbox and tyre solver.
  const tuning = {
    sport:[49,21.2,11.7,2.24,12.97], apex:[60,27.84,12.8,2.12,16.04],
    gt:[53,20.4,11.45,1.92,11.91], rally:[47,27.4,11.3,2.73,17.95],
    nova:[57,28.5,12.35,2.05,15.28], viper:[56,24.2,13.15,2.39,15.90]
  }
  assert.deepEqual(new Set(garage.displays.map(d => d.kind)), new Set(Object.keys(tuning)))
  for (const [kind, [speed,accel,brake,turn,launch]] of Object.entries(tuning)) {
    const s = vehicleStats[kind]
    assert.deepEqual([s.speed,s.accel,s.brake,s.turn],[speed,accel,brake,turn])
    const v = { kind, yaw: 0 }
    resetDrive(v)
    for (let i = 0; i < 30; i++) drive(v, { z: 1 }, dt)
    assert.ok(Math.abs(v.speed-launch)<.05,kind)
    resetDrive(v)
    v.speed=20
    for(let i=0;i<30;i++)drive(v,{z:-1},dt)
    const afterBrake={sport:4.345,apex:2.909,gt:4.658,rally:4.898,nova:3.574,viper:2.380}
    assert.ok(Math.abs(afterBrake[kind]-v.speed)<.01,kind+' service braking '+v.speed)
    const w = new World(), p = visit(w)
    p.money += 3 * 650
    const balance = p.money
    w.act(p.id, 'buy', kind)
    assert.equal(owned(w,p).kind, kind)
    assert.equal(p.money, balance - carPrices[kind])
    assert.ok(p.money >= 0)
  }
})

test('same-tick buyers reserve distinct clear bays and the third buyer never loses money', () => {
  const w = new World(), peers = [{}, {}]
  const buyers = [visit(w,'p',-1), visit(w,'q'), visit(w,'r',1)]
  const baseline = structuredClone(w.snapshot())
  const initial = unpack({ ...baseline, full: true }, {})
  assert.equal(useTarget(buyers[0],initial).shop.type, 'garage')
  assert.ok(useTarget(buyers[0],initial).open)
  for (const buyer of buyers) w.act(buyer.id, 'buy', 'sport')
  const frame = w.snapshot()
  const wire = JSON.stringify(delta(frame, initial))
  for (const peer of peers) {
    unpack({ ...structuredClone(baseline), full: true }, peer)
    unpack(JSON.parse(wire), peer)
    assert.equal(peer.vehicles.size, baseline.vehicles.length + 2)
    for (const [index,buyer] of buyers.entries()) {
      const p = peer.players.get(buyer.id)
      const v = [...peer.vehicles.values()].find(v => v.owner === p.id)
      if (index < 2) {
        assert.equal(p.money, 100)
        assert.deepEqual(p.garage, ['sport'])
        assert.deepEqual([v.kind, v.x, v.z], ['sport', deliveries[index].x, deliveries[index].z])
        assert.ok(frame.events.some(e => e.type === 'delivery' && e.id === p.id && e.vehicle === v.id && e.price === 1100))
        assert.ok(frame.events.some(e => e.id === p.id && e.text?.includes(index ? '東側' : '西側')))
      } else assert.deepEqual([p.money, p.garage, v], [1200, [], undefined])
    }
  }
})

test('location, NPC health, item identity, funds and occupancy gate the entire purchase', () => {
  const w = new World(), p = w.add('p','p')
  p.money = 1200
  w.act(p.id,'buy','sport')
  Object.assign(p, { x: garage.x, z: garage.z + 2 })
  const dealer = w.npcs.find(a => a.garageShop)
  assert.equal(dealer.role, 'dealer')
  for (const kind of [null, 0, ['sport'], { kind:'sport', price:1 }, '__proto__','constructor','apex','bike','ammo']) {
    w.act(p.id,'buy',kind)
  }
  w.act(p.id,'deliver','sport')
  const blockers = deliveries.map((d,i) => Object.assign(w.add('q'+i,'乙'),{x:d.x,z:d.z}))
  w.act(p.id,'buy','sport')
  for (const b of blockers) w.remove(b.id)
  w.give(p,6)
  w.input(p.id,{yaw:Math.PI,pitch:-.12,aim:true,fire:true})
  w.step(dt)
  assert.equal(dealer.hp,0)
  assert.ok(p.wanted)
  w.input(p.id,{})
  w.act(p.id,'buy','sport')
  assert.deepEqual([p.money,p.garage,owned(w,p)],[1200,[],undefined])
  tick(w,10)
  assert.equal(dealer.hp,100)
  w.act(p.id,'buy','sport')
  assert.equal(p.money,100)
})

test('private ownership, passenger access, reconnect, repair and storage preserve currency', () => {
  const w = new World(), p = visit(w), b = visit(w, 'b', 1)
  p.money = 2500
  w.act(p.id,'buy','sport')
  let v = owned(w,p)
  assert.ok(v)
  tick(w,2.1)
  w.act(p.id,'buy','sport')
  assert.equal(p.money,1400)
  assert.equal(owned(w,p),v)
  Object.assign(b,{x:v.x + 1.9,z:v.z})
  w.act(b.id,'enter','steal')
  settleDoor(w,b)
  assert.equal(b.vehicle,null)
  w.act(b.id,'enter','passenger')
  settleDoor(w,b)
  assert.equal(b.vehicle,v.id)
  w.act(p.id,'deliver','sport')
  assert.equal(owned(w,p),v)
  Object.assign(p,{x:v.x - 1.9,z:v.z})
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.deepEqual(v.seats,[p.id,b.id])
  assert.equal(p.wanted,0)
  w.leave(b)
  const saved = w.disconnect(p.id)
  tick(w,3)
  assert.equal(w.restore(saved),p)
  assert.equal(owned(w,p),v)
  Object.assign(p,{x:garage.x,z:garage.z+2})
  w.dent(v,v.hp-1)
  w.act(p.id,'deliver','sport')
  assert.equal(owned(w,p).hp,1)
  tick(w,16)
  assert.equal(owned(w,p).hp,1)
  w.act(p.id,'deliver','sport')
  assert.notEqual(owned(w,p).id,v.id)
  assert.equal(owned(w,p).hp,1)
  assert.equal(p.money,1400)
  w.disconnect(p.id)
  tick(w,17)
  assert.equal(owned(w,p),undefined)
})
