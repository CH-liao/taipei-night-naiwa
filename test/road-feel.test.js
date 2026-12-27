import test from 'node:test'
import assert from 'node:assert/strict'
import { drive, resetDrive, steeringAngle } from '../public/driving.js'
import { vehicleStats } from '../public/rules.js'
import { delta, indexFrame, unpack, wireNumber } from '../public/sync.js'

function car(kind, speed = 0) {
  const v = { id: 'v8', kind, yaw: 0 }
  resetDrive(v)
  v.speed = speed
  return v
}

test('road feel · braking crosses a complete stop before reverse at different frame rates', () => {
  for (const kind in vehicleStats) {
    const run = hz => {
      const v = car(kind, 12)
      let stopped = 0
      for (let i = 0; i < 3*hz; i++) {
        drive(v, { z: -1 }, 1 / hz)
        if (v.speed === 0) {
          stopped++
          assert.equal(v.power, 0)
          assert.equal(v.braking, 1)
        }
        assert.ok(v.speed>=0,kind)
      }
      assert.ok(stopped / hz >= .06, kind)
      assert.equal(v.speed,0)
      drive(v,{},1/hz)
      for(let i=0;i<hz;i++)drive(v,{z:-1},1/hz)
      assert.ok(v.speed < 0 && v.shiftDelay === 0, kind)
      return v.speed
    }
    const reference = run(30)
    for (const hz of [60, 120]) assert.ok(Math.abs(run(hz) - reference) < 1e-9, kind)
    for (const hz of [144, 165]) assert.ok(Math.abs(run(hz) - reference) < .002, kind)
  }
})

test('road feel · a short steering tap is gentler at speed and settles when released', () => {
  for (const [kind, s] of Object.entries(vehicleStats)) {
    const slow = car(kind, 9), fast = car(kind, s.speed)
    for (const v of [slow, fast]) drive(v, { x: -1, z: 1 }, .1)
    assert.ok(fast.spin > 0 && fast.spin < slow.spin, kind)
    assert.ok(fast.steer > 0 && fast.steer < slow.steer, kind)
    const angle = x => steeringAngle(kind, x, fast.speed, s.turn)
    assert.equal(angle(-1), -angle(1))
    assert.ok(angle(.5) < .5 * angle(1))
    for (let i = 0; i < 30; i++) drive(fast, { z: 1 }, 1 / 30)
    assert.equal(fast.steer, 0)
    assert.ok(Math.abs(fast.spin) < .001 && Math.abs(fast.lateral) < .01, kind)
  }
})

test('road feel · throttle builds by model and lift-off removes thrust before full engine drag', () => {
  const response = {}
  for (const [kind, s] of Object.entries(vehicleStats)) {
    const v = car(kind)
    drive(v, { z: 1 }, 1 / 30)
    response[kind] = v.power / s.accel
    assert.ok(v.speed > 0 && v.accel < v.power && v.power < s.accel, kind)
    for (let i = 0; i < 9; i++) drive(v, { z: 1 }, 1 / 30)
    const { speed, power } = v
    drive(v, {}, 1 / 30)
    assert.ok(v.speed < speed && v.power > 0 && v.power < power, kind)
    const first = v.accel
    for (let i = 0; i < 5; i++) drive(v, {}, 1 / 30)
    assert.equal(v.power, 0)
    assert.ok(v.accel < first && first < 0, kind)
  }
  const { nova, apex, bike, sedan, suv } = response
  assert.ok(nova > apex && apex > sedan && bike > sedan && sedan > suv)
})

test('road feel · torque and shift state round-trip through full and packed snapshots', () => {
  const v = car('sedan'), state = {}
  const wire = data => JSON.parse(JSON.stringify(data, wireNumber))
  const full = { full: true, vehicles: [{ ...v }] }
  unpack(wire(full), state)
  let prior = indexFrame(full)
  for (const z of [1, 1, -1, -1, -1, -1, -1, -1, 0, -1, -1]) {
    drive(v, { z }, 1 / 30)
    const frame = { vehicles: [{ ...v }] }
    unpack(wire({ ...delta(frame, prior, 1, true), steps: 1 }), state)
    const replica = state.vehicles.get(v.id)
    const expected=wire(v) // JSON serializes a rounded -0 as 0.
    for (const key of ['power', 'shiftDelay','dive','sway','diveRate','swayRate','stopHold']) assert.equal(replica[key],expected[key])
    prior = indexFrame(frame)
  }
  assert.ok(v.power < 0)
  resetDrive(v)
  assert.equal(v.power, 0)
  assert.equal(v.shiftDelay, 0)
})

test('road feel · resting contact round-off cannot cause an extra gear change', () => {
  for (const direction of [1, -1]) {
    const contact = car('apex', -direction * Number.EPSILON), rest = car('apex')
    for (const v of [contact, rest]) drive(v, { z: direction }, 1 / 30)
    assert.equal(contact.speed, rest.speed)
    assert.equal(contact.shiftDelay, 0)
  }
})

test('road feel · braking with the wheel held stops once without spinning out', () => {
  for (const kind in vehicleStats) {
    const v = car(kind, 18)
    let shifts = 0
    for (let i = 0; i < 40; i++) drive(v, { x: -1, z: 1 }, 1 / 120)
    for (let i = 0; i < 480; i++) {
      const delay = v.shiftDelay
      drive(v, { x: -1, z: -1 }, 1 / 120)
      if (v.shiftDelay > delay) {
        shifts++
        assert.equal(v.speed, 0)
      }
      if (!shifts) assert.ok(Math.abs(v.spin) < 1.8 && Math.abs(v.lateral) < 4.5, kind)
    }
    assert.equal(shifts, 1, kind)
    assert.equal(v.speed,0,kind)
    drive(v,{},1/120)
    for(let i=0;i<40;i++)drive(v,{x:-1,z:-1},1/120)
    assert.ok(v.speed < 0, kind)
  }
})
