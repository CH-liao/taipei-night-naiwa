import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'

function fight() {
  const world = new World()
  const p = world.add('p', '甲'), q = world.add('q', '乙')
  q.x = p.x + 1.2
  q.protect = 0
  return { world, p, q }
}

function advance(world, frames = 1) {
  for (let i = 0; i < frames; i++) world.step(1 / 30)
  return world.snapshot()
}

test('protection ends exactly after 90 ticks even when the attacker steps first',()=>{
  const world=new World(),p=world.add('p','甲'),q=world.add('q','乙')
  q.x=p.x+1.15
  advance(world,89)
  assert.ok(q.protect>0)
  advance(world)
  assert.equal(q.protect,0)
  world.input(p.id,{fire:true,yaw:Math.PI/2})
  assert.equal(advance(world).events.find(e=>e.type==='hit').damage,19)
})

function checkContact(hit, events, weapon) {
  const shot = events.find(e => e.type === 'shot' && e.targetId === hit.id && e.id === hit.by)
  assert.equal(hit.weapon, weapon)
  assert.equal(shot.weapon, weapon)
  assert.deepEqual(hit.point, { x: shot.tx, y: shot.ty, z: shot.tz })
  assert.ok(Math.abs(hit.impact - Math.atan2(shot.tx - shot.x, shot.tz - shot.z)) < 1e-8)
}

test('pistol feedback separates absorbed damage and caps HP loss at remaining health', () => {
  const { world, p, q } = fight()
  q.hp = 10
  q.armor = 50
  world.act(p.id, 'use')
  world.input(p.id, { fire: true, aim: true, yaw: Math.PI / 2, pitch: -.3 })
  for (const [ticks, damage, absorbed, hp] of [[1, 0, 35, 10], [8, 10, 15, 0]]) {
    const { events } = advance(world, ticks)
    const hit = events.find(e => e.type === 'hit')
    assert.deepEqual([hit.damage, hit.absorbed, hit.hp], [damage, absorbed, hp])
    assert.equal(hit.impact, q.impact)
    assert.equal(hit.guard, false)
    assert.equal(hit.counter, false)
    assert.ok(!('heavy' in hit))
    checkContact(hit, events, 2)
  }
  assert.equal(q.armor, 0)
  assert.equal(q.hp, 0)
})

test('a blocked off-axis blow and its counter report the actual ray direction', () => {
  const { world, p, q } = fight()
  world.input(q.id, { aim: true, yaw: -Math.PI / 2 })
  advance(world)
  world.input(p.id, { fire: true, yaw: Math.PI / 2 - .45 })
  const first = advance(world).events
  const guard = first.find(e => e.type === 'hit')
  checkContact(guard, first, 0)
  assert.deepEqual([guard.guard, guard.counter, guard.damage], [true, false, 4])
  assert.notEqual(guard.impact, p.yaw)
  world.input(p.id, {})
  world.input(q.id, { fire: true, yaw: -Math.PI / 2 })
  const next = advance(world).events
  const counter = next.find(e => e.type === 'hit')
  checkContact(counter, next, 0)
  assert.deepEqual([counter.guard, counter.counter, counter.damage], [false, true, 38])
})

test('melee contact and public animation combo share the same zero-based index', () => {
  const { world, p } = fight()
  for (const [ticks, combo, damage] of [[1, 0, 19], [11, 1, 19], [11, 2, 29]]) {
    world.input(p.id, { fire: true, yaw: Math.PI / 2 })
    const { events, players } = advance(world, ticks)
    const hit = events.find(e => e.type === 'hit')
    assert.equal(players.find(a => a.id === p.id).combo, combo)
    assert.deepEqual([hit.combo, hit.damage, hit.heavy], [combo, damage, false])
  }
  world.input(p.id, {})
  advance(world, 27)
  assert.equal(p.combo, 0)
  world.give(p, 1)
  world.input(p.id, { heavy: true, yaw: Math.PI / 2 })
  const { events } = advance(world)
  const hit = events.find(e => e.type === 'hit')
  assert.deepEqual([hit.combo, hit.damage, hit.heavy], [0, 33, true])
  checkContact(hit, events, 1)
})

test('a shotgun volley has one hit using the first pellet that reached this actor', () => {
  const { world, p, q } = fight()
  world.give(p, 4)
  world.input(p.id, { fire: true, aim: true, yaw: Math.PI / 2, pitch: -.3 })
  const { events } = advance(world)
  const hits = events.filter(e => e.type === 'hit' && e.id === q.id)
  assert.equal(hits.length, 1)
  assert.equal(hits[0].damage, 98)
  checkContact(hits[0], events, 4)
})

for (const cause of ['blast', 'car']) test(cause + ' damage cannot inherit a held weapon or shot point', () => {
  const world = new World(), p = world.add('p', '甲')
  if (cause === 'blast') {
    world.give(p, 7)
    world.input(p.id, { fire: true, pitch: -1.3 })
  } else {
    const car = world.vehicles[0], ped = world.npcs.find(n => n.role === 'ped')
    Object.assign(car, { x: ped.x + 2.8, z: ped.z, yaw: -Math.PI / 2 })
    Object.assign(p, { x: car.x, z: car.z + 1.7 })
    world.act(p.id, 'enter')
    car.speed = 12
  }
  const { events } = advance(world, cause === 'blast' ? 47 : 1)
  const hit = events.find(e => e.type === 'hit' && e.by === p.id)
  assert.ok(hit.damage > 0 && Number.isFinite(hit.impact))
  for (const key of ['point', 'weapon', 'heavy']) assert.ok(!(key in hit))
})
