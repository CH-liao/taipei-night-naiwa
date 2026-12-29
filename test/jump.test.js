import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { prediction } from '../public/motion.js'
import { supportHeight } from '../public/locomotion.js'
import { playerHeight } from '../public/rules.js'
import { ground } from '../public/map.js'
import { stepSeconds as dt, delta, unpack } from '../public/sync.js'

function stage(x = 0, z = 0) {
  const w = new World(), p = w.add('p', '甲')
  // Use the real level without moving traffic crossing the course.
  w.npcs = []
  w.vehicles = []
  w.shops = []
  Object.assign(p, { x, z })
  const step = (input = {}) => {
    w.input(p.id, input)
    w.step(dt)
  }
  return { w, p, step }
}
const close = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' != ' + expected)

test('W+D at yaw π/8 preserves direction and speed in prediction and the simulation', () => {
  const { w, p, step } = stage()
  const yaw = Math.PI / 8, x = Math.sin(yaw) - Math.cos(yaw), z = Math.cos(yaw) + Math.sin(yaw)
  for (const [c, speed] of [[{}, 4.5], [{ sprint: true }, 9], [{ crouch: true }, 2.2]]) {
    const pos = {}, motion = prediction(pos), frame = w.snapshot()
    const input = { yaw, x, z, ...c }
    motion.receive(p, frame, 0, true)
    for(let i=1;i<=4;i++){
      const {x:ox,z:oz}=p
      motion.frame(dt,input,p,frame,1000*dt*i)
      step(input)
      close(pos.x,p.x)
      close(pos.z,p.z)
      if(i===4){
        close(p.x-ox,x*speed*dt/Math.SQRT2)
        close(p.z-oz,z*speed*dt/Math.SQRT2)
      }
    }
  }
})

test('running against a counter does not animate steps or require stamina', () => {
  const { p, step } = stage(16, -13.034)
  for (let i = 0; i < 60; i++) step({ z: -1, sprint: true })
  assert.deepEqual([p.z, p.speed, p.action], [-13.034, 0, 'idle'])
  step({ x: 1, z: -1, sprint: true })
  assert.ok(p.speed && !('stamina' in p))
})

test('a held or re-pressed jump, crouch and dodge cannot restart flight or change the pose midair', () => {
  for (const crouch of [true, false]) {
    const { w, p, step } = stage()
    step({ jump: true, crouch })
    let previous = p.vy
    for (let i = 0; i < 10; i++) {
      w.act(p.id, 'dodge')
      step({ jump: i !== 3, crouch: !crouch })
      assert.ok(p.airborne && p.vy < previous)
      assert.equal(p.crouch, crouch)
      assert.equal(p._.dodge, 0)
      previous = p.vy
    }
    for (let i = 0; i < 30; i++) step({ jump: true })
    assert.deepEqual([p.y, p.vy, p.airborne], [0, 0, false])
    step()
    step({ jump: true })
    assert.ok(p.airborne && p.vy > 0)
  }
})

test('one dodge cannot be stacked or converted into a buffered jump', () => {
  const { w, p, step } = stage()
  for (let i = 0; i < 9; i++) {
    w.act(p.id, 'dodge')
    step({ jump: true })
    assert.ok(p._.dodge>0 && !('stamina' in p))
  }
  for (let i = 0; i < 25; i++) step({ jump: true })
  assert.equal(p.airborne, false)
  assert.equal(p.y, 0)
})

test('two observers see the same flight through gunfire, hit, death and respawn', () => {
  const { w, p, step } = stage()
  const peers = [{}, {}]
  let prior
  function check() {
    const frame = structuredClone(w.snapshot())
    const packet = JSON.stringify({ full: !prior, ...delta(frame, prior) })
    prior = unpack({ full: true, ...frame }, {})
    for (const peer of peers) {
      const a = unpack(JSON.parse(packet), peer).players.get(p.id)
      for (const key of ['hp', 'airborne', 'y', 'vy', 'crouch', 'action']) assert.equal(a[key], p[key])
    }
  }
  check()
  w.give(p, 2)
  step({ jump: true, fire: true })
  assert.ok(p.airborne && p.vy > 0 && p.action === 'shoot')
  check()
  w.hurt(p, 10, null, 0)
  assert.ok(p.airborne && p.vy > 0 && p.action === 'hurt')
  check()
  for (let i = 0; i < 12; i++) step({jump:true})
  assert.ok(p.airborne && p.vy < 0)
  check()
  w.hurt(p, 100, null, 0)
  assert.deepEqual([p.hp, p.y, p.airborne, p.vy], [0, 0, false, 0])
  check()
  for (let i = 0; i < 121; i++) step()
  assert.deepEqual([p.hp, p.y, p.airborne, p.vy], [100, 0, false, 0])
  check()
})

test('landing on the shop counter, crossing its rounded edge, falling and traversing a ramp', () => {
  const { p, step } = stage(16, -12.85)
  for (let i = 0; i < 25; i++) step({ jump: true, z: i < 7 ? -1 : 0, sprint: true })
  assert.deepEqual([p.y, p.airborne, p.vy, supportHeight(p)], [.8, false, 0, .8])
  assert.equal(supportHeight({ x: 18.05, z: -13.075, y: .8 }), 0)
  assert.equal(supportHeight({ x: 17.85, z: -13.275, y: .8 }), .8)
  for (let i = 0; i < 6; i++) step({ z: 1 })
  assert.ok(p.airborne && p.vy < 0)
  for (let i = 0; i < 12; i++) step()
  assert.deepEqual([p.y, p.airborne, p.vy], [0, false, 0])
  Object.assign(p, { x: -77.5, z: -90 })
  for (const z of [1, -1]) for (let i = 0; i < 200; i++) {
    step({ z })
    assert.equal(p.y, ground(p.x, p.z, p.y))
    assert.ok(!p.airborne && !p.vy)
    if (z === 1 && i === 199) assert.equal(p.y, 5.6)
  }
  assert.equal(p.y, 0)
})

test('jumping under and toward a 2.89 m arcade respects headroom, including crouch', () => {
  for (const crouch of [true, false]) {
    const { p, step } = stage(24, 9)
    let high = 0
    for (let i = 0; i < 30; i++) {
      step({ jump: true, crouch })
      assert.ok(p.y + playerHeight(p) <= 2.89 + 1e-8)
      high = Math.max(high, p.y)
    }
    close(high, crouch ? 1.22205643 : 2.89 - 1.83)
    assert.equal(p.y, 0)
  }
  const { p, step } = stage(24, 5.1)
  for (let i = 0; i < 30; i++) {
    step({ jump: true, z: 1, sprint: true })
    assert.ok(p.z <= 9.06 - 3.91 / 2 - .34 || p.y + playerHeight(p) <= 2.89 + 1e-8)
  }
  assert.ok(p.z > 9)
})

test('15 Hz snapshots drive a continuous 30 Hz jump without damping, overshoot or a second bounce', () => {
  const { w, p, step } = stage()
  const pos = {}, motion = prediction(pos)
  motion.receive(p, w, 0, true)
  let me
  for (let n = 1; n <= 30; n++) {
    const now = 1000 * n * dt
    step({ jump: n <= 15 })
    if (n % 2) {
      me = w.snapshot().players[0]
      me.y = Number(me.y.toFixed(3))
      me.vy = Number(me.vy.toFixed(3))
      motion.receive(me, w, now)
    }
    motion.frame(dt, {}, me, w, now)
    close(pos.y, p.y, .001)
    close(pos.vy, p.vy, .001)
    assert.equal(pos.airborne, p.airborne)
    assert.ok(pos.y >= 0)
  }
})

test('local takeoff is immediate, rejects invalid states and obeys server rejection', () => {
  const { w, p } = stage()
  for (const overrides of [{ action: 'dodge' }, { action: 'hurt' }, { hp: 0 }, { vehicle: 'v' }, {stamina:0}, {stamina:11}, {}]) {
    const pos = {}, motion = prediction(pos), me = { ...p, ...overrides }
    motion.receive(me, w, 0, true)
    const c = motion.send({ jump: true }, 5)
    motion.frame(dt / 2, c, me, w, 17)
    if (Object.keys(overrides).length && overrides.stamina == null) {
      assert.equal(pos.y, 0)
      continue
    }
    assert.ok(pos.airborne && pos.y > 0 && pos.vy > 0)
    motion.receive(me, w, 34)
    motion.frame(dt / 2, c, me, w, 34)
    assert.ok(pos.y > .2)
    motion.receive({ ...me, ack: c.seq }, w, 50)
    motion.frame(dt / 2, c, me, w, 50)
    assert.deepEqual([pos.airborne, pos.y, pos.vy], [false, 0, 0])
  }
})

test('no stamina gate, cost or grounded cooldown, including an early tap before contact', () => {
  for(const stamina of [0,11,100]){
    const {p,w,step}=stage(192,-220)
    p.stamina=stamina
    const c={aim:true}
    step({...c,jump:true})
    for(let n=0;n<6;n++){
      assert.ok(p.airborne&&p.vy>0)
      assert.equal(p.stamina,stamina)
      let taps=0
      for(let i=0;i<32&&p.airborne;i++){
        const jump=n%2===0&&p.vy<0&&p.y<.34&&!taps
        step({...c,jump})
        if(jump)taps++
      }
      assert.equal(p.airborne,false)
      assert.equal(w.snapshot().players[0].jumpQueued,n%2===0)
      step({...c,jump:n%2===1})
    }
    assert.ok(p.airborne&&p.vy>0)
  }
})

test('ten rapid taps at 700 ms intervals queue at most one launch per landing', () => {
  const {p,step}=stage(192,-220)
  p.stamina=0
  const takeoffs=[]
  for(let n=0;n<245;n++){
    const wasAir=p.airborne
    step({aim:true,jump:n<210&&n%21===0})
    if(p.airborne&&!wasAir)takeoffs.push(n)
    assert.equal(p.stamina,0)
  }
  assert.deepEqual(takeoffs,Array.from({length:10},(_,i)=>21*i))
})

test('100 ms RTT, 60 Hz rendering and quantized 15 Hz packets produce one uninterrupted jump', () => {
  const { w, p } = stage(), pos = {}, motion = prediction(pos)
  const inputs = [], packets = [], transitions = []
  let me = w.snapshot().players[0], peak = 0, peakError = 0
  const compact = (_, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v
  motion.receive(me, w, 0, true)
  for (let f = 0; f < 110; f++) {
    const now = f * 1000 / 60
    const c = { x: 0, z: 0, jump: f >= 10 && f < 34 }
    // Three rendered frames of delay in each direction.
    if (f % 2 === 0) inputs.push({ at: f + 3, input: motion.send({ ...c }, now) })
    if (inputs[0]?.at === f) {
      const { input } = inputs.shift()
      w.input(p.id, input)
      p.ack = input.seq
    }
    if (f % 2 === 1) w.step(dt)
    if (f % 4 === 3) packets.push({ at: f + 3, data: JSON.stringify(w.snapshot().players[0], compact) })
    if (packets[0]?.at === f) {
      me = JSON.parse(packets.shift().data)
      motion.receive(me, w, now)
    }
    const was = pos.airborne
    motion.frame(dt / 2, c, me, w, now)
    if (was !== pos.airborne) transitions.push(f)
    const t = Math.max(0, f - 9) / 60
    const v=6.5+19/60,a=v/19
    const expected=Math.max(0,t<=a?t*(v-9.5*t):v*v/38-12.16*(t-a)**2)
    peak = Math.max(peak, pos.y)
    peakError = Math.max(peakError, Math.abs(pos.y - expected))
    assert.ok(pos.y >= 0)
  }
  assert.deepEqual(transitions, [10, 50])
  close(peak, 1.222, .001)
  assert.ok(peakError < .001)
})

test('boarding, leaving and reconnecting never transfer a jump to the next vehicle or spawn', () => {
  const w = new World(), p = w.add('p', '甲'), car = w.vehicles[0]
  Object.assign(p, { x: car.x, z: car.z - 2 })
  w.input(p.id, { jump: true })
  w.step(dt)
  assert.ok(p.airborne)
  w.act(p.id, 'enter')
  assert.ok(p.transfer && !p.transfer.out)
  for (let frame = 0; p.transfer && frame < 104; frame++) w.step(dt)
  assert.ok(!p.transfer)
  assert.equal(p.vehicle, car.id)
  assert.deepEqual([p.airborne, p.vy], [false, 0])
  for (let i = 0; i < 15; i++) w.step(dt)
  w.act(p.id, 'enter')
  assert.ok(p.transfer?.out)
  for (let frame = 0; p.transfer && frame < 104; frame++) w.step(dt)
  assert.ok(!p.transfer)
  assert.equal(p.vehicle, null)
  w.input(p.id, { jump: true })
  w.step(dt)
  assert.deepEqual([p.y, p.airborne, p.vy], [0, false, 0])
  w.input(p.id, {})
  w.input(p.id, { jump: true })
  w.step(dt)
  w.disconnect(p.id)
  assert.equal(w.restore(p), p)
  for (let i = 0; i < 30; i++) w.step(dt)
  assert.deepEqual([p.y, p.airborne, p.vy], [0, false, 0])
})
