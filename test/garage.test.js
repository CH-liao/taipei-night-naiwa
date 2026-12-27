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

test('all showroom cars have improved acceleration, steering, top speed, brakes and server prices', () => {
  const before = {
    sport:[46,18.5,28,2.06], apex:[57,22,33,1.96], gt:[49,17.5,26,1.77],
    rally:[43,19,30,2.42], nova:[55,25,35,1.91], viper:[53,21,37,2.22]
  }
  assert.deepEqual(new Set(garage.displays.map(d => d.kind)), new Set(Object.keys(before)))
  for (const [kind, old] of Object.entries(before)) {
    const s = vehicleStats[kind]
    for (const [i,k] of ['speed','accel','brake','turn'].entries()) assert.ok(s[k] > old[i])
    const v = { kind, yaw: 0 }
    resetDrive(v)
    for (let i = 0; i < 30; i++) drive(v, { z: 1 }, dt)
    assert.ok(v.speed > old[1] * .95)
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
  assert.equal(b.vehicle,null)
  w.act(b.id,'enter','passenger')
  assert.equal(b.vehicle,v.id)
  w.act(p.id,'deliver','sport')
  assert.equal(owned(w,p),v)
  Object.assign(p,{x:v.x - 1.9,z:v.z})
  w.act(p.id,'enter')
  assert.deepEqual(v.seats,[p.id,b.id])
  assert.equal(p.wanted,0)
  w.leave(b)
  const saved = w.disconnect(p.id)
  tick(w,3)
  assert.equal(w.restore(saved),p)
  assert.equal(owned(w,p),v)
  Object.assign(p,{x:garage.x,z:garage.z+2})
  w.dent(v,1000)
  w.act(p.id,'deliver','sport')
  assert.equal(owned(w,p).depleted,true)
  tick(w,16)
  assert.equal(owned(w,p).depleted,true)
  w.act(p.id,'deliver','sport')
  assert.notEqual(owned(w,p).id,v.id)
  assert.equal(owned(w,p).depleted,true)
  assert.equal(p.money,1400)
  w.disconnect(p.id)
  tick(w,17)
  assert.equal(owned(w,p),undefined)
})
