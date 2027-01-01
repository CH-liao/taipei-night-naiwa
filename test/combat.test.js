import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { groups, delta, unpack, stepSeconds, ticksPerPacket } from '../public/sync.js'
import { moveBody, seatSide, vehicleStats } from '../public/rules.js'

const roles = ['ped', 'clerk', 'dealer', 'driver', 'rider', 'passenger', 'cop', 'swat', 'vendor',
  'office','runner','tea','courier']
const districts = { office:12, runner:24, tea:36, courier:48 }
const modes = ['fists', 'baton', 'pistol', 'vehicle']
const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

// Two independently decoded streams. The real-socket cases are in online.test.js.
function receivers(w, target, shooter, observer) {
  const peers = [{}, {}]
  let previous
  return () => {
    const frame = structuredClone(w.snapshot())
    const data = JSON.stringify({ ...delta(frame, previous), full: !previous })
    previous = Object.fromEntries(groups.map(key => [key, new Map(frame[key].map(a => [a.id, a]))]))
    for (const peer of peers) {
      unpack(JSON.parse(data), peer)
      const actual = peer.npcs.get(target.id)
      for (const key of ['role', 'variant', 'hp', 'action', 'hit', 'respawn', 'vehicle', 'seat', 'x', 'y', 'z']) {
        assert.equal(actual[key], target[key], key)
      }
      assert.equal(peer.players.get(shooter.id).wanted, shooter.wanted)
      assert.equal(peer.players.get(observer.id).wanted, 0)
      assert.equal(peer.players.get(observer.id).dispatch, 0)
      for (const v of w.vehicles) assert.deepEqual(peer.vehicles.get(v.id).seats, v.seats)
      assert.equal(peer.npcs.size, w.npcs.filter(a=>!a._.asleep).length)
    }
    return frame.events
  }
}

function offset(a, from, yaw, d) {
  a.x = from.x + Math.sin(yaw) * d
  a.z = from.z + Math.cos(yaw) * d
  a.yaw = yaw + Math.PI
}

// Each pass starts 20 cm from contact. Only the attacking vehicle is staged.
function approach(car, n, cabin, side) {
  const size = vehicleStats[car.kind]
  const width = n.vehicle ? vehicleStats[cabin.kind].w / 2 : .46
  const yaw = n.vehicle ? side : cabin ? bearing(cabin, n) : side
  offset(car, n.vehicle ? cabin : n, yaw, size.d / 2 + width + .2)
  const r = size.w / 2
  for (const t of [r - size.d / 2, 0, size.d / 2 - r]) {
    const probe = { ...car }
    offset(probe, car, yaw, t)
    assert.ok(moveBody(probe, 0, 0, r, 1.85))
  }
  car.speed = 12
}

for (const role of roles) for (const mode of modes) {
  test(role + ' · ' + mode + ' · nonlethal, lethal, respawn, two replicas', () => {
    const w = new World(undefined,()=>.8), p = w.add('p', '甲'), observer = w.add('b', '乙')
    const n = w.npcs.find(a => districts[role] ?
      a.role === 'ped' && a.variant >= districts[role] && a.variant < districts[role]+12 : a.role === role)
    const { hp, seat } = n
    const cabin = w.vehicles.find(v => v.id === n.vehicle)
    // Keep the approach clear of the tea district wall and the runner’s corner.
    const side = cabin ? cabin.yaw + seatSide(cabin.kind, seat) * Math.PI / 2 : (role === 'tea' || ['courier','runner'].includes(role) && mode === 'vehicle' ? -1 : 1) * Math.PI / 2
    const riding = mode === 'vehicle', aiming = mode === 'pistol'
    const car = w.vehicles.find(v => v.kind === (['clerk', 'dealer', 'vendor', 'courier'].includes(role) ? 'bike' : 'sedan'))
    // Retain the actual cabin, crew, shop and map geometry, isolate unrelated traffic.
    w.npcs = w.npcs.filter(a => a === n || (cabin && a.vehicle === cabin.id))
    w.vehicles = [riding && car, cabin].filter(Boolean)
    w.shops = w.shops.filter(s => s.clerk === n.id)
    Object.assign(observer, { x: -40, z: -48 })
    if (riding) {
      offset(p, car, Math.PI, 1.7)
      w.act(p.id, 'enter')
      settleDoor(w,p)
      assert.equal(p.vehicle, car.id)
    } else {
      if (mode !== 'fists') {
        const weapon = aiming ? 2 : 1
        const item = w.items.find(item => item.weapon === weapon)
        p.inventory[weapon]=null
        Object.assign(p, { x: item.x, z: item.z })
        w.act(p.id, 'use')
        assert.equal(p.weapon, weapon)
      }
      offset(p, n, side, aiming ? 3.2 : 1.2)
      assert.ok(moveBody(p, 0, 0, .34))
    }
    w.items = []
    const receive = receivers(w, n, p, observer)
    receive()
    let injuries = 0, deaths = 0, last = hp
    const deadline = riding && role === 'swat' ? 360 : 240
    for (let tick = 0; tick < deadline && n.hp; tick += ticksPerPacket) {
      for (let i = 0; i < ticksPerPacket; i++) {
        if (riding) {
          // The vendor stays at the counter. Back away between passes so
          // the next approach is a new impact, not a continuous shove.
          if(role==='vendor'&&(tick+i)%24===12){
            offset(car,n,side,3)
            car.speed=0
          }
          if ((tick + i) % 24 === 0) approach(car, n, cabin, role === 'swat' ? Math.PI / 2 : side)
          w.input(p.id, { brake: true })
        } else {
          const yaw = bearing(p, n), d = distance(p, n), follow = !aiming && d > 1.4
          // Aim low enough for ordinary damage. In a car, the shoulder
          // just above the sill is exposed while the abdomen is covered.
          const pitch = Math.atan2(n.y + (n.vehicle ? n.kind==='bike'?.5:.69 : .73) - 1.48, d)
          w.input(p.id, { yaw, pitch, fire: true, aim: aiming, sprint: true,
            x: follow ? Math.sin(yaw) : 0, z: follow ? Math.cos(yaw) : 0 })
        }
        w.step(stepSeconds)
      }
      const events = receive()
      for (const e of events.filter(e => e.id === n.id)) {
        if (e.type === 'kill') {assert.equal(e.by,p.id); deaths++}
        if (e.type !== 'hit') continue
        assert.equal(e.hp, Math.max(0, last - e.damage))
        assert.ok(e.hp < last)
        // An ejected rider can also be clipped by the now driverless bike.
        if(e.by!==p.id)assert.ok(role==='rider'&&riding&&!e.by&&e.cause==='vehicle')
        if (!riding) assert.ok(events.some(s => s.type === 'shot' && s.id === p.id && s.targetId === n.id))
        if (e.hp) {
          if (!injuries && cabin) assert.equal(n.vehicle, cabin.id)
          assert.ok(n.hit > 0)
          assert.equal(n.action, 'hurt')
          injuries++
        }
        last = e.hp
      }
    }
    assert.ok(injuries > 0)
    assert.equal(deaths, 1)
    assert.equal(last, 0)
    assert.equal(n.action, 'dead')
    assert.equal(n.vehicle, null)
    assert.ok(!w.vehicles.some(v => v.seats.includes(n.id)))
    // Isolated civilian reports stay under the threshold. Repeated hits on
    // the officer form a new incident after each two-second interval.
    const level=role==='swat'&&riding?4:role==='swat'&&mode==='fists'?2:
      role==='cop'||role==='swat'||role==='courier'&&riding?1:0
    assert.equal(p.wanted,level)
    assert.equal(p.dispatch>0,role==='swat'&&riding)
    const revive=w.revive
    let restored=false
    w.revive=function(a){
      revive.call(this,a)
      if(a===n&&a.hp&&cabin?.hp){
        assert.equal(cabin.seats[seat],n.id)
        restored=true
      }
    }
    w.input(p.id, {})
    for (let i = 0; i < 306; i += ticksPerPacket) {
      for (let j = 0; j < ticksPerPacket; j++) w.step(stepSeconds)
      assert.ok(!receive().some(e => e.type === 'kill' && e.id === n.id))
    }
    assert.equal(w.npcs.filter(a => a.id === n.id).length, 1)
    assert.equal(n.hp, hp)
    if(cabin?.hp){
      assert.ok(restored)
      if(role==='swat'&&riding){
        // An active four-star response can dismount the revived officer
        // before the end of the first snapshot interval.
        assert.equal(n.action,'exit')
        assert.equal(cabin.seats[seat],null)
      }else assert.equal(cabin.seats[seat],n.id)
    }
  })
}
