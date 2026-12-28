import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { heavyInput, useTarget, weapons } from '../public/rules.js'
import { prediction } from '../public/motion.js'
import { stepSeconds as dt, unpack } from '../public/sync.js'

test('held Shift+W waits for stamina to recover and prediction matches every transition', () => {
  const w = new World(), p = w.add('p', '甲')
  // Leave the street unobstructed for a continuous 15-second run.
  w.shops = []
  w.npcs = []
  w.vehicles = []
  Object.assign(p, { x: 0, z: -60 })
  const input = { x: 0, z: 1, sprint: true }
  const pos = {}, motion = prediction(pos), changes = []
  for (let tick = 0; tick < 450; tick++) {
    const frame = w.snapshot(), before = frame.players[0], now = tick * dt * 1000
    before.stamina = Math.round(before.stamina * 1000) / 1000
    motion.receive(before, frame, now, tick === 0)
    motion.frame(dt, input, before, frame, now + dt * 1000)
    w.input(p.id, input)
    w.step(dt)
    assert.ok(Math.abs(pos.z - p.z) < 1e-6, 'prediction drift at tick ' + tick)
    if (!tick || before.exhausted !== p.exhausted) {
      changes.push([tick, p.exhausted ? 4.5 : 9])
      if (!p.exhausted) assert.ok(before.stamina >= 25)
      else assert.ok(before.stamina <= 1)
    }
  }
  assert.deepEqual(changes.map(c => c[1]), [9, 4.5, 9, 4.5, 9, 4.5])
  for (let i = 1; i < changes.length; i++) assert.ok(changes[i][0] - changes[i - 1][0] >= 48)
})

test('Q charges all four melee weapons, all guns and thrown weapons require left click', () => {
  for (let k = 0; k < weapons.length; k++) {
    const w = new World(), p = w.add('p', '甲')
    w.give(p, k)
    assert.equal(heavyInput(p, true), [0,1,9,10].includes(k))
    w.input(p.id, { heavy: true }) // Bypass client filtering.
    w.step(dt)
    if ([0,1,9,10].includes(k)) {
      assert.equal(p.action, 'heavy')
      assert.equal(p.stamina, 78)
      assert.equal(w.events.find(e => e.type === 'swing').heavy, true)
      assert.ok(!w.events.some(e => e.type === 'shot'))
      for (let i=0;i<5;i++) w.step(dt)
      assert.equal(w.events.find(e => e.type === 'shot').heavy, true)
      continue
    }
    assert.equal(p.inventory[k].ammo, weapons[k].clip)
    assert.ok(p.protect > 0)
    assert.equal(w.projectiles.length, 0)
    assert.ok(!w.events.some(e => e.type === 'shot'))
    w.input(p.id, { heavy: true, fire: true })
    w.input(p.id, { heavy: true }) // A quick click between simulation ticks.
    w.step(dt)
    if(k===19){
      assert.equal(p.inventory[k].ammo,300)
      w.input(p.id,{fire:true})
      for(let t=0;t<14;t++)w.step(dt)
    }
    assert.equal(p.inventory[k].ammo, weapons[k].clip - 1)
    assert.equal(w.events.filter(e => e.type === 'shot' && e.first).length, 1)
    assert.equal(w.projectiles.length, weapons[k].throwable || weapons[k].launcher ? 1 : 0)
  }
})

test('a queued Q cannot fire or suppress the normal empty magazine reload', () => {
  for (const ammo of [0, 1]) {
    const w = new World(), p = w.add('p', '甲')
    w.give(p, 2, { ammo, reserve: 12 })
    w.act(p.id, 'equip', 0)
    w.input(p.id, { heavy: true })
    w.act(p.id, 'equip', 2)
    w.step(dt)
    assert.equal(p.inventory[2].ammo, ammo)
    assert.equal(p.reload, ammo?0:1.3/1.5)
    assert.ok(!w.events.some(e => e.type === 'shot'))
  }
})

test('switching from fists to a gun while holding Q preserves a real click in the same tick', () => {
  const w = new World(), p = w.add('p', '甲')
  w.give(p, 2)
  w.act(p.id, 'equip', 0)
  w.input(p.id, { heavy: true })
  w.act(p.id, 'equip', 2)
  w.input(p.id, { heavy: true, fire: true })
  w.input(p.id, { heavy: true })
  w.step(dt)
  assert.equal(p.inventory[2].ammo, 11)
})

function counter() {
  const w = new World(), p = w.add('p', '甲'), s = w.shops[0]
  Object.assign(p, { x: s.x, z: s.z + 1.7, armor: 100 })
  p.inventory.fill(null,1)
  w.give(p, 2, { ammo: 12, reserve: 720 })
  w.items = []
  const drop = (id, dx, dz, fields) => w.items.push({ id, x: p.x + dx, z: p.z + dz, y: 0, _: {}, ...fields })
  drop('owned', .1, 0, { weapon: 2 })
  for (const supply of ['food', 'drink', 'med', 'armor', 'ammo']) drop(supply, .2, 0, { supply })
  drop('behind counter', 0, -1.6, { weapon: 3 })
  drop('above', 0, 0, { weapon: 4, y: 2 })
  function target() {
    const state = unpack({ ...w.snapshot(), full: true }, {})
    return useTarget(state.players.get(p.id), state)
  }
  return { w, p, s, target, drop }
}

test('duplicates, full supplies, counter and height do not block E at a shop', () => {
  const { w, p, s, target } = counter()
  const count = w.items.length
  for (const slot of [2, 0]) {
    w.act(p.id, 'equip', slot)
    const { item, shop, open } = target()
    assert.equal(item, undefined)
    assert.equal(shop.id, s.id)
    assert.ok(open)
    w.act(p.id, 'use')
    assert.equal(w.items.length, count)
  }
  p.hp = 80
  w.act(p.id, 'buy', 'food')
  assert.equal(p.hp, 100)
  assert.equal(p.money, 999_965)
})

test('prompt and server choose the same nearest usable item, then return to the shop', () => {
  const { w, p, target, drop } = counter()
  drop('baton', 1.9, 0, { weapon: 1 })
  drop('rifle', 1.8, 0, { weapon: 5 })
  p.inventory[2].reserve--
  for (const id of ['ammo', 'rifle', 'baton']) {
    assert.equal(target().item.id, id)
    w.act(p.id, 'use')
    assert.ok(!w.items.some(i => i.id === id))
  }
  assert.equal(p.inventory[2].reserve, 720)
  assert.equal(p.weapon, 1)
  assert.equal(target().item, undefined)
  assert.ok(target().open)
})

test('shop service pauses for a frightened clerk, death or an active robbery', () => {
  const { w, s, target } = counter(), clerk = w.find(s.clerk)
  clerk._.fear = 2
  w.step(dt)
  assert.equal(target().open, false)
  clerk._.fear = 0
  w.step(dt)
  assert.equal(target().open, true)
  s.robber = 'other'
  assert.equal(target().open, false)
  s.robber = null
  clerk.hp = 0
  assert.equal(target().open, false)
})
