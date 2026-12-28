import test from 'node:test'
import assert from 'node:assert/strict'
import { navigate, parkedCraft } from '../public/flight.js'
import { craftStats } from '../public/rules.js'
import { water } from '../public/map.js'
import { stepSeconds, wireNumber } from '../public/sync.js'

function craft(kind) {
  const pos = kind === 'boat' ? { x:water[0].x, y:water[0].y, z:100 } : { x:320, y:200, z:-700 }
  const v = parkedCraft({ kind, ...pos, yaw:0 }, 1)
  v.grounded = kind === 'boat'
  return v
}

function run(v, command, ticks = 1, bodies = [], dt = stepSeconds) {
  const impact = () => assert.fail('unexpected impact in clear space')
  for (let i = 0; i < ticks; i++) navigate(v, command, dt, bodies, impact, () => true)
}

const boost = { z:1, sprint:true }
const turning = { ...boost, x:-1 }
const pose = ['x','y','z','yaw','speed','spin','steer','lateral','pitch','bank','vy','rpm','gear']

for (const kind of ['boat','jet','heli','hoverbike']) {
  const top=craftStats[kind].speed*(kind==='hoverbike'?.5:1)
  test(kind + ' retains top speed, eases out of turns and returns to trim', () => {
    const v = craft(kind)
    run(v, boost, 120)
    assert.equal(v.speed,top)
    run(v, turning, 14)
    assert.ok(v.spin > .8 && v.lateral < 0 && v.bank < 0)
    const oldSteer = v.steer, oldSpin = v.spin
    run(v, boost)
    assert.ok(v.steer > 0 && v.steer < oldSteer && v.spin > .7*oldSpin)
    run(v, boost, 52)
    for (const key of ['spin','steer','lateral','bank']) assert.equal(v[key], 0, key)
    assert.equal(v.speed,top)
  })

  test(kind + ' limits high-speed yaw while retaining low-speed manoeuvrability', () => {
    const fast = craft(kind), slow = craft(kind)
    fast.speed = top
    slow.speed = fast.speed*.5
    run(fast, turning, 17)
    run(slow, { ...turning, z:.5 }, 17)
    assert.ok(fast.spin > 0 && slow.spin > fast.spin)
    assert.ok(Math.abs(slow.bank) < Math.abs(fast.bank))
  })

  test(kind + ' prediction from an acknowledged pose retains substep response', () => {
    const v = craft(kind)
    v.speed = craftStats[kind].speed*.7
    const cmd = { ...turning, jump:kind !== 'boat' }
    run(v, cmd, 5)
    const split = structuredClone(v)
    const visible = { ...v }
    delete visible._
    const snapshot = JSON.parse(JSON.stringify(visible,wireNumber))
    const replay = { ...snapshot }
    run(v, cmd)
    run(split, cmd, 4, [], stepSeconds/4)
    run(replay, cmd, 1, [snapshot])
    for (const key of pose) {
      assert.ok(Math.abs(split[key]-v[key]) < 1e-8, 'substeps ' + key)
      assert.ok(Math.abs(replay[key]-v[key]) < .003, 'wire replay ' + key)
    }
  })
}

test('jet needs rolling wheels to taxi and reverses steering in reverse gear', () => {
  const v = parkedCraft({ kind:'jet', x:300, z:-940, yaw:Math.PI/2 }, 1)
  run(v, { x:1 }, 16)
  assert.equal(v.yaw, Math.PI/2)
  run(v, { x:1, z:-1 }, 15)
  assert.ok(v.grounded && v.speed < 0 && v.yaw > Math.PI/2)
  assert.equal(v.bank, 0)
  assert.equal(v.pitch, 0)
})
