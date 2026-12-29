import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { weapons, eyeHeight, moveBody, seatSide, seatPose, traceCar, walkBody } from '../public/rules.js'
import { bounds } from '../public/map.js'

const advance = (w, frames = 1) => {
  for (let i = 0; i < frames; i++) w.step(1 / 30)
}

test('only a claimed gun can shoot, each hit is authoritative, and the same clerk revives', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  p.inventory[2]=null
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
  assert.equal(p.dispatch, 0)
  assert.ok(!w.events.some(e => e.type === 'shot' && w.find(e.id)?.role))
})

for (const role of ['ped', 'clerk', 'dealer', 'driver', 'rider', 'passenger', 'cop', 'swat']) {
  test('head hit and same-ID respawn for ' + role + ' including occupied seat poses', () => {
    const w = new World(), p = w.add('p', '甲')
    p.inventory[6]=null
    const a = w.npcs.find(n => n.role === role)
    const { vehicle, seat, hp } = a
    // Start wounded inside a closed vehicle. Even the least penetrating
    // head hit must kill and the replacement must regain its full health.
    if(vehicle)a.hp=40
    const store = w.shops.find(s => s.type === 'arms')
    Object.assign(p, { x: store.x, z: store.z + 2 })
    w.act('p', 'buy', 6)
    assert.equal(p.weapon, 6)
    const yaw = a.yaw + (a.vehicle ? seatSide(a.kind, a.seat) * Math.PI / 2 : 0)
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
  w.act('p', 'equip',2)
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
  assert.equal(n.hp, 100)
  advance(w, k ? 4 : 3)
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
    settleDoor(w,a)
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
  p.inventory.fill(null,1);p.money=1200
  const store = w.shops[1]
  w.act('p', 'buy', 2)
  assert.equal(p.weapon, 0)
  Object.assign(p, { x: store.x, z: store.z + 2 })
  for (const bad of ['__proto__', 'constructor', -1, weapons.length, 10.1, [1], 'food', {}]) w.act('p', 'buy', bad)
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
  assert.equal(w.players.has(p.id),false)
  w.restore(p)
  w.act('p', 'rob')
  advance(w, 122)
  assert.equal(p.money, cash + 650)
  assert.ok(p.wanted && store.cooldown > 0)
  assert.equal(p.dispatch, 0)
  assert.ok(!w.vehicles.some(v => v.siren))
  w.act('p', 'rob')
  assert.equal(store.robber, null)
})

test('PvP blocks, protection and re-entry in the same world', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  Object.assign(b, { x: p.x + 1.2, z: p.z })
  const attack = { yaw: Math.PI / 2, fire: true }
  w.input('p', attack)
  advance(w)
  w.input('p', {})
  advance(w, 2)
  assert.equal(b.hp, 100)
  b.protect = 0
  w.input('b', { yaw: -Math.PI / 2, aim: true })
  w.input('p', attack)
  advance(w)
  w.input('p', {})
  advance(w, 2)
  assert.equal(w.events.filter(e=>e.type==='hit'&&e.guard&&e.id===b.id).length,1)
  assert.ok(b.hp > 90 && b.hp < 100 && !('stamina' in b))
  w.input('p', {})
  w.input('b', {})
  advance(w, 12)
  w.give(p, 6)
  w.input('p', { ...attack, aim: true, pitch: Math.atan2(1.6 - eyeHeight(p), b.x - p.x) })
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
  p.inventory[2]=b.inventory[2]=null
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
  p.z = driver.z - 1.2
  w.input('p', { fire: true, yaw: 0 })
  advance(w, 4)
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
  settleDoor(w,w.players.get('p'))
  assert.equal(driver.vehicle, null)
  assert.equal(driver.action, 'surprise')
  assert.equal(v.seats[0], 'p')
  w.act('b', 'enter', 'steal')
  settleDoor(w,w.players.get('b'))
  assert.equal(v.seats[0], 'b')
  assert.equal(p.vehicle, null)
  assert.ok(p.wanted && b.wanted)
  assert.equal(p.dispatch + b.dispatch, 0)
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
  settleDoor(w,w.players.get('p'))
  assert.equal(p.vehicle, null)
  v.speed = 0
  v._.abandoned = 71
  w.act('p', 'enter')
  settleDoor(w,w.players.get('p'))
  w.board(b, v, 0)
  advance(w)
  assert.equal(v.seats[0], p.id)
  assert.equal(b.vehicle, null)
  assert.equal(v.x, 14)
  assert.equal(v._.abandoned, 0)
})

test('a lone assault on SWAT and accumulated minor offences cannot dispatch police', () => {
  const w = new World(), p = w.add('p', '甲'), n = w.npcs.find(a => a.role === 'swat')
  w.leave(n)
  Object.assign(n, { x: 20, z: -8.2, yaw: Math.PI })
  Object.assign(p, { x: 20, z: -9.5 })
  w.input('p', { fire: true, yaw: 0 })
  advance(w, 4)
  w.input('p', {})
  assert.equal(n.action, 'hurt')
  assert.equal(p.wanted, 2)
  for (let i = 0; i < 10; i++) w.crime(p, 1)
  advance(w, 120)
  assert.equal(p.wanted, 5)
  assert.equal(p.dispatch, 0)
  assert.ok(!w.vehicles.some(v => v.siren))
  assert.ok(!w.events.some(e => e.type === 'shot' && e.id !== p.id))
})

test('only dispatched patrols intercept a moving target', () => {
  const runs = [3, 4, 5].map(stars => {
    const w = new World(), p = w.add('p', '甲')
    const v = w.vehicles.find(v => w.find(v.seats[0])?.role === 'swat')
    Object.assign(v, { x: 0, z: -25, yaw: 0, speed: 0 })
    Object.assign(p, { x: 0, z: 0 })
    w.crime(p, stars)
    if (stars >= 4) {
      p.dispatch = 8
      p._.zone = { x: p.x, z: p.z }
    }
    w.input('p', { x: 1, sprint: true })
    advance(w, 8)
    return { siren: v.siren, yaw: v.yaw, direct: Math.atan2(p.x - v.x, p.z - v.z) }
  })
  assert.equal(runs[0].siren, false)
  assert.ok(runs.slice(1).every(r => r.siren && r.yaw > r.direct))
  assert.ok(runs[2].yaw > runs[1].yaw)
})

for (const count of [1, 2]) test('dispatch requires sustained local gunfire with confirmed hits from ' + count + ' shooter(s)', () => {
  const w = new World()
  const shooters = Array.from({ length: count }, (_, i) => w.add('p' + i, '射手'))
  const observer = w.add('observer', '旁觀者')
  shooters.forEach((p, i) => {
    w.give(p, 3)
    p.x = w.shops[i].x
  })
  let t = 0
  while (!shooters[0].dispatch && t < 400) {
    assert.ok(!w.vehicles.some(v => v.siren))
    for (const p of shooters) w.input(p.id, { fire: t<20||t>=150, aim: true, yaw: Math.PI, pitch: t < 16 ? -.09 : 1.3 })
    advance(w)
    t++
  }
  assert.ok(t >= (count === 1 ? 240 : 180) && t < 400)
  const live = w.snapshot()
  assert.ok(live.vehicles.some(v => v.siren))
  assert.ok(live.events.filter(e => e.type === 'shot' && e.first).length >= (count === 1 ? 75 : 45))
  assert.equal(observer.dispatch, 0)
  for (const p of shooters) {
    assert.ok(p.dispatch > 0 && p.wanted >= 4)
    assert.ok(live.events.filter(e => e.type === 'hit' && e.by === p.id).length >= (count === 1 ? 6 : 2))
    w.input(p.id, {})
  }
  advance(w, 245)
  assert.ok(w.events.some(e => e.type === 'hit' && w.find(e.by)?.role === 'cop' && shooters.some(p => e.id === p.id)))
  assert.equal(observer.hp, 100)
  assert.equal(observer.wanted, 0)
  assert.ok(shooters.every(p => !p.dispatch))
  assert.ok(!w.vehicles.some(v => v.siren))
  w.snapshot()
  advance(w, 60)
  assert.ok(!w.events.some(e => e.type === 'shot'))
})

test('misses, scatter pellets and stale history do not produce a false alarm', () => {
  const w = new World(), a = w.add('a', '甲'), b = w.add('b', '乙')
  w.give(a, 4)
  w.input(a.id, { fire: true, pitch: 1.2 })
  advance(w)
  w.input(a.id, {})
  const shots = w.snapshot().events.filter(e => e.type === 'shot')
  assert.equal(shots.length, 7)
  assert.equal(shots.filter(e => e.first).length, 1)
  assert.equal(a._.rounds.length, 1)
  for (const p of [a, b]) w.give(p, 3)
  for (let t = 0; t < 230; t++) {
    for (const p of [a, b]) w.input(p.id, { fire: true, aim: true, pitch: 1.3 })
    advance(w)
  }
  assert.ok(a._.rounds.length + b._.rounds.length > 75)
  assert.equal(a.dispatch + b.dispatch, 0)
  for (const p of [a, b]) w.input(p.id, {})
  advance(w, 245)
  assert.equal(a._.rounds.length + b._.rounds.length, 0)
})

test('only local shooters with enough hits can cross the group threshold and leaving the area ends pursuit', () => {
  const w = new World(), a = w.add('a', '甲'), b = w.add('b', '乙'), c = w.add('c', '丙')
  c.x = -40
  for (let i = 0; i < 22; i++) {
    w.gunfire(a, i < 2)
    w.gunfire(b, i < 2)
    w.gunfire(c, i < 2)
    advance(w, 10)
  }
  assert.equal(a.dispatch + b.dispatch + c.dispatch, 0)
  w.gunfire(a, false)
  assert.ok(a.dispatch > 0 && b.dispatch > 0)
  assert.equal(c.dispatch, 0)
  b.x = -35
  advance(w)
  assert.equal(b.dispatch, 0)
  assert.equal(b._.rounds.length, 0)
})

test('window, headrest, panel, roof and bike front distinguish exposed from covered areas', () => {
  const v = { x: 0, y: 0, z: 0, yaw: 0, kind: 'sedan' }
  const across = { x: 1, y: 0, z: 0 }, forward = { x: 0, y: 0, z: 1 }
  assert.equal(traceCar({ x: -3, y: 1.33, z: -.08 }, across, v), Infinity)
  for (const y of [.75, 1.756]) assert.ok(traceCar({ x: -3, y, z: -.08 }, across, v) < 2.2)
  assert.equal(traceCar({ x: -3, y: 1.84, z: -.08 }, across, v), Infinity)
  assert.ok(traceCar({ x: -.49, y: 1.2, z: -3 }, forward, v) < 2.5)
  assert.ok(traceCar({ x: -3, y: 1.12, z: .75 }, across, { ...v, kind: 'bike' }) < 3)
})

test('prediction ignores the same player by id and matches the server at actor and car contacts', () => {
  const w = new World(), p = w.add('p', '甲')
  advance(w)
  for (const target of [w.npcs.find(n => n.role === 'ped'), w.vehicles[0]]) {
    Object.assign(p, { x: target.x, z: target.z - (target.role ? .85 : 1.5) })
    const predicted = { ...p }
    const state = w.snapshot()
    walkBody(predicted, 0, .25, [...state.players, ...state.npcs].values(), state.vehicles.values())
    w.walk(p, 0, .25)
    assert.equal(predicted.z, p.z)
    assert.equal(predicted.x, p.x)
  }
})

test('wet street boundary rebounds head-on, only a severe lateral trip ejects crew and allows nearby driver reset', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙'), v = w.vehicles[0]
  Object.assign(v, { x: bounds.maxX - 28, z: -96, yaw: Math.PI / 2 })
  for (const a of [p, b]) {
    Object.assign(a, { x: v.x, z: -94 })
    w.act(a.id, 'enter')
    settleDoor(w,a)
  }
  let rebound = false
  for (let i = 0; i < 100; i++) {
    w.input('p', { z: 1 })
    advance(w)
    assert.ok(v.x <= bounds.maxX - 2.25)
    if (v.speed < -3) rebound = true
  }
  assert.ok(rebound && v.x > bounds.maxX - 6)
  assert.equal(v.roll, 0)
  assert.deepEqual(v.seats, [p.id, b.id])
  assert.ok(w.events.some(e => e.type === 'crash' && e.face === 'front' && e.speed > 20))
  Object.assign(v, { x: bounds.maxX - 1.3, yaw: 0, speed: 4, lateral: 23 })
  w.input('p', {})
  advance(w, 35)
  assert.ok(w.events.some(e => e.type === 'crash' && e.face === 'side' && e.speed > 20))
  assert.equal(v.speed, 0)
  assert.equal(Math.abs(w.snapshot().vehicles[0].roll), Math.PI)
  assert.deepEqual(v.seats, [null, null])
  assert.ok(!b.vehicle && !p.vehicle)
  w.act('b', 'reset')
  w.act('p', 'enter')
  settleDoor(w,w.players.get('p'))
  assert.ok(v.roll && !p.vehicle)
  w.act('p', 'reset')
  assert.equal(v.roll, 0)
  // Righting never teleports through the boundary. The driver-side
  // opening still faces the wall and the other side is occupied.
  w.act('p','enter')
  settleDoor(w,p)
  assert.ok(!p.vehicle&&w.events.some(e=>e.text?.includes('兩側通道受阻')))
  // Tow clear and approach from the now accessible driver's door.
  v.x-=4
  b.x-=9
  Object.assign(p,{x:v.x+1.8,z:v.z})
  w.act('p', 'enter')
  settleDoor(w,w.players.get('p'))
  assert.equal(v.seats[0], p.id)
})
