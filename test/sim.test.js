import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { weapons, moveBody, seatPose } from '../public/rules.js'
import { bounds } from '../public/map.js'

const advance = (w, frames = 1) => {
  for (let i = 0; i < frames; i++) w.step(1 / 30)
}

test('only a claimed gun can shoot, each hit is authoritative, and the same clerk revives', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  const clerk = w.find(w.shops[0].clerk)
  const count = w.npcs.length
  const input = { yaw: Math.PI, pitch: -.09, fire: true, aim: true }
  w.act('p', 'equip', 2)
  assert.equal(p.weapon, 0)
  w.act('p', 'use')
  assert.equal(p.weapon, 2)
  for (let i = 0; i < 50; i++) w.input('p', input)
  advance(w)
  assert.equal(clerk.hp, 65)
  assert.equal(clerk.action, 'hurt')
  assert.equal(p.inventory[2].ammo, 11)
  assert.ok(clerk.hit > 0 && p.wanted > 0)
  assert.equal(b.wanted, 0)
  assert.equal(p.protect, 0)
  advance(w, 17)
  w.input('p', {})
  assert.equal(clerk.action, 'dead')
  assert.equal(clerk.hp, 0)
  const events = w.snapshot().events
  assert.equal(events.filter(e => e.type === 'hit' && e.id === clerk.id).length, 3)
  assert.equal(events.filter(e => e.type === 'kill' && e.id === clerk.id).length, 1)
  assert.equal(w.snapshot().events.length, 0)
  advance(w, 305)
  assert.equal(w.npcs.length, count)
  assert.equal(w.find(clerk.id), clerk)
  assert.equal(clerk.hp, 100)
  assert.ok(w.events.some(e => e.type === 'hit' && e.id === p.id && w.find(e.by)?.role === 'cop'))
})

for (const role of ['ped', 'clerk', 'dealer', 'driver', 'rider', 'passenger', 'cop', 'swat']) {
  test('head hit and same-ID respawn for ' + role + ' including occupied seat poses', () => {
    const w = new World(), p = w.add('p', '甲')
    const a = w.npcs.find(n => n.role === role)
    const { vehicle, seat, hp } = a
    const store = w.shops.find(s => s.type === 'arms')
    Object.assign(p, { x: store.x, z: store.z + 2 })
    w.act('p', 'buy', 6)
    assert.equal(p.weapon, 6)
    const yaw = a.yaw + (a.vehicle ? (a.seat ? 1 : -1) * Math.PI / 2 : 0)
    p.x = a.x + Math.sin(yaw) * 3.2
    p.z = a.z + Math.cos(yaw) * 3.2
    assert.ok(moveBody(p, 0, 0, .34))
    const pitch = Math.atan2(a.y + (a.vehicle ? .99 : 1.30) - 1.48, 3.2)
    w.input('p', { yaw: yaw + Math.PI, pitch, aim: true, fire: true })
    advance(w)
    assert.equal(a.hp, 0)
    assert.equal(a.action, 'dead')
    assert.equal(a.vehicle, null)
    assert.ok(!w.vehicles.some(v => v.seats.includes(a.id)))
    assert.ok(w.snapshot().events.some(e => e.type === 'kill' && e.id === a.id && e.by === 'p'))
    assert.ok(p.wanted)
    w.remove('p')
    advance(w, 305)
    assert.equal(w.npcs.filter(n => n.id === a.id).length, 1)
    assert.equal(w.find(a.id).hp, hp)
    assert.equal(a.role, role)
    assert.equal(a.vehicle, vehicle)
    assert.equal(a.seat, seat)
    if (vehicle) assert.equal(w.vehicles.find(v => v.id === vehicle).seats[seat], a.id)
  })
}

test('walls and car body stop shots before the intended target', () => {
  const w = new World(), p = w.add('p', '甲')
  w.act('p', 'use')
  const clerk = w.find(w.shops[0].clerk)
  Object.assign(p, { x: clerk.x - 5.8, z: clerk.z })
  w.input('p', { yaw: Math.PI / 2, pitch: -.1, fire: true, aim: true })
  advance(w)
  assert.equal(clerk.hp, 100)
  assert.equal(p.wanted, 0)
  assert.ok(w.events.find(e => e.type === 'shot').tx < clerk.x - 4)
  const v = w.vehicles[0], hp = v.hp
  Object.assign(p, { x: v.x, z: v.z - 3 })
  w.input('p', { yaw: 0, pitch: -.39, fire: true, aim: true })
  advance(w, 8)
  assert.ok(v.hp < hp)
})

for (const k of [0, 1]) test('close range hit, fright and escape with ' + weapons[k].name, () => {
  const w = new World(), p = w.add('p', '甲')
  const n = w.npcs.find(n => n.role === 'ped')
  if (k) w.give(p, k)
  Object.assign(p, { x: n.x + 1.2, z: n.z })
  w.input('p', { yaw: -Math.PI / 2, fire: true })
  advance(w)
  w.input('p', {})
  assert.equal(n.hp, 100 - weapons[k].damage)
  assert.ok(p.wanted)
  advance(w, 10)
  assert.equal(n.action, 'scared')
  advance(w, 28)
  assert.equal(n.action, 'flee')
  assert.ok(n.x < 12)
})

test('driving collision damages a frog, occupant slots are exclusive and disconnect releases the seat', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙'), c = w.add('c', '丙')
  const v = w.vehicles[0], n = w.npcs.find(n => n.role === 'ped')
  Object.assign(v, { x: 5, z: 0, yaw: Math.PI / 2 })
  for (const a of [p, b, c]) {
    Object.assign(a, { x: 5, z: -2 })
    w.act(a.id, 'enter')
  }
  assert.deepEqual(v.seats, ['p', 'b'])
  assert.equal(c.vehicle, null)
  Object.assign(n, { x: 13, z: 0 })
  n._.wait = 3
  for (let i = 0; i < 36; i++) {
    w.input('p', { z: 1 })
    advance(w)
  }
  assert.ok(n.hp < 100)
  assert.ok(w.events.some(e => e.type === 'hit' && e.by === p.id && e.id === n.id))
  assert.equal(b.x, seatPose(v, 1).x)
  assert.equal(b.wanted, 0)
  w.remove('p')
  assert.deepEqual(v.seats, [null, 'b'])
})

test('commerce checks distance, type, stock and funds. Robbery cancels on disconnect and only pays once', () => {
  const w = new World(), p = w.add('p', '甲')
  const store = w.shops[1]
  w.act('p', 'buy', 2)
  assert.equal(p.weapon, 0)
  Object.assign(p, { x: store.x, z: store.z + 2 })
  for (const bad of ['__proto__', 'constructor', -1, 10, [1], 'food', {}]) w.act('p', 'buy', bad)
  assert.equal(p.money, 1200)
  w.act('p', 'buy', 3)
  w.act('p', 'buy', 3)
  w.act('p', 'buy', 6)
  assert.equal(p.weapon, 3)
  const cash = 1200 - weapons[3].price
  assert.equal(p.money, cash)
  w.act('p', 'rob')
  advance(w, 30)
  assert.ok(store.progress > 0 && store.robber === 'p')
  w.disconnect('p')
  assert.equal(store.robber, null)
  assert.equal(store.progress, 0)
  w.act('p', 'rob')
  advance(w, 122)
  assert.equal(p.money, cash + 650)
  assert.ok(p.wanted && store.cooldown > 0)
  w.act('p', 'rob')
  assert.equal(store.robber, null)
})

test('PvP blocks, stamina, protection and re-entry in the same world', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  Object.assign(b, { x: p.x + 1.2, z: p.z })
  const attack = { yaw: Math.PI / 2, fire: true }
  w.input('p', attack)
  advance(w)
  assert.equal(b.hp, 100)
  b.protect = 0
  w.input('b', { yaw: -Math.PI / 2, aim: true })
  advance(w, 11)
  assert.ok(b.hp > 90 && b.hp < 100 && b.stamina < 100)
  w.input('p', {})
  w.input('b', {})
  advance(w, 12)
  w.give(p, 6)
  w.input('p', { ...attack, aim: true, pitch: -.24 })
  advance(w)
  assert.equal(b.hp, 0)
  assert.ok(b.respawn > 0)
  advance(w, 122)
  assert.equal(b.hp, 100)
  assert.ok(b.protect > 0)
  assert.equal(w.players.get('b'), b)
})

test('one world pickup has one owner, dropped magazines conserve ammunition and reload is timed', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  b.x = p.x + .8
  w.act('p', 'use')
  w.act('b', 'use')
  assert.equal(b.weapon, 0)
  w.input('p', { yaw: 0, pitch: 1, fire: true })
  advance(w)
  w.input('p', {})
  w.act('p', 'drop')
  w.act('b', 'use')
  assert.equal(p.inventory[2], null)
  assert.equal(b.inventory[2].ammo, 11)
  w.act('b', 'reload')
  assert.ok(b.reload > 0)
  advance(w, 41)
  assert.equal(b.inventory[2].ammo, 12)
  assert.equal(b.inventory[2].reserve, 23)
})

test('a seated driver is vulnerable through the open side and evacuates the vehicle', () => {
  const w = new World(), p = w.add('p', '甲')
  const driver = w.npcs.find(a => a.role === 'driver')
  const v = w.vehicles.find(v => v.id === driver.vehicle)
  p.x = driver.x
  p.z = driver.z + 1.2
  w.input('p', { fire: true, yaw: Math.PI })
  advance(w)
  w.input('p', {})
  assert.equal(driver.hp, 81)
  assert.equal(driver.action, 'hurt')
  advance(w, 12)
  assert.equal(driver.vehicle, null)
  assert.equal(v.seats[0], null)
  assert.equal(driver.action, 'exit')
})

test('an NPC driver and then a human driver can each be displaced exactly once', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  const driver = w.npcs.find(a => a.role === 'driver')
  const v = w.vehicles.find(v => v.id === driver.vehicle)
  Object.assign(p, { x: v.x, z: v.z + 2 })
  Object.assign(b, { x: v.x, z: v.z - 2 })
  w.act('p', 'enter')
  assert.equal(driver.vehicle, null)
  assert.equal(driver.action, 'exit')
  assert.equal(v.seats[0], 'p')
  w.act('b', 'enter', 'steal')
  assert.equal(v.seats[0], 'b')
  assert.equal(p.vehicle, null)
  assert.ok(p.wanted && b.wanted)
  advance(w, 14)
  assert.equal(v.seats[1], null)
})

test('throwables expend a round, move, then emit a single explosion', () => {
  const w = new World(), p = w.add('p', '甲')
  w.give(p, 7)
  w.input('p', { fire: true, yaw: Math.PI, pitch: -.25 })
  advance(w)
  assert.equal(w.snapshot().projectiles.length, 1)
  w.input('p', {})
  assert.equal(p.inventory[7].ammo, 0)
  advance(w, 45)
  assert.equal(w.projectiles.length, 0)
  assert.equal(w.events.filter(e => e.type === 'boom').length, 1)
})

test('a blocked route backs out, passes the obstacle and keeps its original driver', () => {
  const w = new World(), n = w.npcs.find(a => a.role === 'driver')
  const v = w.vehicles.find(v => v.id === n.vehicle), parked = w.vehicles[0]
  Object.assign(parked, { x: v.x + 9, z: v.z, yaw: v.yaw })
  let reversed = false
  for (let i = 0; i < 255; i++) {
    advance(w)
    if (v.speed < 0) reversed = true
  }
  assert.ok(reversed && v.x > parked.x + 4)
  assert.equal(v.seats[0], n.id)
  assert.equal(n.vehicle, v.id)
})

test('a new driver cancels pending return. An occupied seat or speeding car cannot be boarded directly', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙'), v = w.vehicles[0]
  Object.assign(v, { x: 14, z: -6, speed: 17 })
  w.act('p', 'enter')
  assert.equal(p.vehicle, null)
  v.speed = 0
  v._.abandoned = 71
  w.act('p', 'enter')
  w.board(b, v, 0)
  advance(w)
  assert.equal(v.seats[0], p.id)
  assert.equal(b.vehicle, null)
  assert.equal(v.x, 14)
  assert.equal(v._.abandoned, 0)
})

test('SWAT retaliates against a close attacker below the normal reinforcement threshold', () => {
  const w = new World(), p = w.add('p', '甲'), n = w.npcs.find(a => a.role === 'swat')
  w.leave(n)
  Object.assign(n, { x: 20, z: -8.2, yaw: Math.PI })
  Object.assign(p, { x: 20, z: -9.5 })
  w.input('p', { fire: true, yaw: 0 })
  advance(w)
  w.input('p', {})
  assert.equal(n.action, 'hurt')
  assert.equal(p.wanted, 2)
  advance(w, 30)
  assert.ok(w.events.some(e => e.type === 'hit' && e.by === n.id && e.id === p.id))
})

test('at level four and five the patrol leads a moving target and increases interception distance', () => {
  const runs = [3, 4, 5].map(stars => {
    const w = new World(), p = w.add('p', '甲')
    const v = w.vehicles.find(v => w.find(v.seats[0])?.role === 'swat')
    Object.assign(v, { x: 0, z: -25, yaw: 0, speed: 0 })
    Object.assign(p, { x: 0, z: 0 })
    w.crime(p, stars)
    w.input('p', { x: 1, sprint: true })
    advance(w, 8)
    return { siren: v.siren, yaw: v.yaw, direct: Math.atan2(p.x - v.x, p.z - v.z) }
  })
  assert.equal(runs[0].siren, false)
  assert.ok(runs.slice(1).every(r => r.siren && r.yaw > r.direct))
  assert.ok(runs[2].yaw > runs[1].yaw)
})

test('wet street high-speed boundary crash stops at the map edge, ejects crew and allows a nearby driver reset', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙'), v = w.vehicles[0]
  Object.assign(v, { x: 78, z: -96, yaw: Math.PI / 2 })
  for (const a of [p, b]) {
    Object.assign(a, { x: 78, z: -94 })
    w.act(a.id, 'enter')
  }
  for (let i = 0; i < 100; i++) {
    if (!v.roll) w.input('p', { z: 1 })
    advance(w)
  }
  assert.ok(v.x <= bounds.maxX - 2.25 && v.x > 100)
  assert.equal(v.speed, 0)
  assert.equal(Math.abs(w.snapshot().vehicles[0].roll), Math.PI)
  assert.deepEqual(v.seats, [null, null])
  assert.ok(!b.vehicle && !p.vehicle)
  w.act('b', 'reset')
  w.act('p', 'enter')
  assert.ok(v.roll && !p.vehicle)
  w.act('p', 'reset')
  assert.equal(v.roll, 0)
  w.act('p', 'enter')
  assert.equal(v.seats[0], p.id)
})
