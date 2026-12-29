import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import { multiplayer } from '../network.js'
import { World } from '../sim.js'
import { unpack, stepSeconds } from '../public/sync.js'

test('disconnect immediately removes collision, targeting and pending inputs, even before the next step', () => {
  const w = new World(), p = w.add('p', '甲'), b = w.add('b', '乙')
  const officer = w.npcs.find(n => n.role === 'cop')
  w.step(stepSeconds)
  const target = () => w.trace(b, { x: b.x, y: 1, z: b.z }, { x: -1, y: 0, z: 0 }, 3).target
  assert.equal(target(), p)
  p.protect = 0
  w.hurt(p, 10, b, 0)
  w.input(p.id, { fire: true, jump: true, x: 1 })
  Object.assign(officer._, { suspect: p.id, lastSeen: { x: p.x, z: p.z } })
  assert.equal(w.disconnect(p.id), p)
  assert.equal(w.find(p.id), undefined)
  assert.equal(officer._.suspect, null)
  assert.equal(officer._.lastSeen, null)
  assert.equal(target(), undefined)
  assert.ok(!w.actors.includes(p))
  const frame = w.snapshot()
  assert.deepEqual(frame.players.map(a => a.id), [b.id])
  assert.ok(!frame.events.some(e => e.type === 'hit' && e.id === p.id))

  w.hurt(p, 100, b, 0)
  w.give(b, 2)
  w.input(b.id, { yaw: -Math.PI / 2, pitch: -.22, aim: true, fire: true })
  w.step(stepSeconds)
  assert.ok(w.events.some(e => e.type === 'shot' && e.id === b.id && e.targetId !== p.id))
  assert.equal(p.hp, 90)
  assert.ok(w.walk(b, p.x - b.x, p.z - b.z))
  assert.equal(b.x, p.x)
  assert.equal(b.z, p.z)
  assert.equal(w.restore(p), p)
  assert.ok(w.free(p, p))
  assert.ok(Math.hypot(p.x - b.x, p.z - b.z) <= 1)
  assert.equal(w.restore(p), undefined)
  assert.equal(w.actors.filter(a => a === p).length, 1)
  w.input(b.id, {})
  w.step(stepSeconds)
  assert.ok(!w.events.some(e => e.type === 'shot' && e.id === p.id))
  assert.equal(p.speed, 0)
  assert.equal(p.y, 0)
  w.hurt(p, 10, b, 0)
  assert.equal(p.hp, 80)
})

test('combat and respawn clocks only run while connected, without replenishing health, ammo or protection', () => {
  const w = new World(), p = w.add('p', '甲')
  w.act(p.id, 'equip',2)
  w.input(p.id, { yaw: Math.PI, pitch: -.09, fire: true, aim: true })
  w.step(stepSeconds)
  w.act(p.id, 'reload')
  assert.ok(p.reload > 0 && p._.rounds[0].hit)
  Object.assign(p, { hp: 31, armor: 5, money: 740, stamina: 27, wanted: 4, dispatch: 8 })
  p._.zone = { x: p.x, z: p.z }
  const resources = () => [p.hp, p.armor, p.money, p.stamina, p.wanted, p.dispatch, p.reload, p._.heat,
    p._.cooldown, p.inventory[2].ammo, p.inventory[2].reserve]
  const saved = resources()
  w.disconnect(p.id)
  for (let i = 0; i < 300; i++) w.step(stepSeconds)
  w.restore(p)
  assert.deepEqual(resources(), saved)
  assert.equal(p.protect, 0)
  w.step(stepSeconds)
  assert.ok(p.dispatch > 7.9)
  assert.equal(p._.rounds.length, 1)
  w.hurt(p, 100, null, 0)
  assert.equal(p.hp, 0)
  const remaining = p.respawn, rounds = {...p.inventory[2]}
  w.disconnect(p.id)
  for (let i = 0; i < 150; i++) w.step(stepSeconds)
  w.restore(p)
  assert.equal(p.hp, 0)
  assert.equal(p.action, 'dead')
  assert.equal(p.respawn, remaining)
  assert.deepEqual(p.inventory[2], rounds)
})

async function until(label, predicate) {
  const deadline = performance.now() + 5000
  while (!predicate()) {
    if (performance.now() > deadline) assert.fail('Timed out waiting for ' + label)
    await delay(10)
  }
}

test('WS · a second player can take the disconnected driver’s seat before the original player resumes', async t => {
  const server = createServer(), sockets = []
  multiplayer(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    for (const ws of sockets) ws.terminate()
    server.close()
  })
  async function connect(name, code, resume) {
    const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/play')
    sockets.push(ws)
    const c = { ws, state: {}, send: data => ws.send(JSON.stringify(data)) }
    ws.on('message', raw => {
      const m = JSON.parse(raw)
      if (m.type === 'welcome') Object.assign(c, m)
      if (m.type === 'error') c.error = m.message
      if (m.type !== 'frame') return
      unpack(m, c.state)
      c.online = m.online
      c.host = m.host
    })
    await once(ws, 'open')
    c.send({ type: 'join', mode: code ? 'join' : 'create', name, code, resume })
    await until('frame or rejection', () => c.online || c.error)
    return c
  }
  const a = await connect('甲'), b = await connect('乙', a.code)
  const player = c => c.state.players.get(a.id)
  const seats = c => c.state.vehicles.get('v0').seats
  a.send({ type: 'act', action: 'equip', value: 2 })
  a.send({ type: 'input', yaw: Math.PI, pitch: -.09, aim: true, fire: true })
  await until('pistol shot', () => player(b)?.wanted > 0)
  a.send({ type: 'input', x: 1, z: .5 })
  b.send({ type: 'input', x: 1, z: 1 })
  await until('both near the sedan', () => [a, b].every((c, i) => {
    const p = c.state.players.get(c.id)
    return p.x > 17 + i * 2 && !p.speed
  }))
  a.send({ type: 'act', action: 'enter' })
  await until('driver', () => seats(b)[0] === a.id)
  const saved = structuredClone(player(b))
  a.ws.terminate()
  await until('host transfer and removal', () => b.host === b.id && !player(b) && !seats(b)[0])
  assert.deepEqual(b.online, [b.id])
  b.send({ type: 'act', action: 'enter' })
  await until('new driver', () => seats(b)[0] === b.id)
  const restored = await connect('改名', a.code, a.resume)
  assert.equal(restored.id, a.id)
  await until('peer sees reconnect', () => player(b))
  for (const c of [b, restored]) {
    const p = player(c)
    assert.deepEqual(seats(c), [b.id, null])
    assert.equal(p.vehicle, null)
    assert.equal(p.seat, -1)
    assert.equal(p.protect, 0)
    for (const key of ['name', 'hp', 'armor', 'money', 'weapon', 'inventory', 'wanted']) {
      assert.deepEqual(p[key], saved[key])
    }
  }
  assert.match((await connect('丙', a.code, a.resume)).error, /使用中/)
  restored.send({ type: 'quit' })
  await until('quit', () => !player(b))
  assert.match((await connect('丙', a.code, a.resume)).error, /失效/)
  assert.deepEqual(b.online, [b.id])
})
