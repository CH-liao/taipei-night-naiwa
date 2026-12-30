import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { poles, nearbyPoles } from '../public/map.js'
import { seatPose, vehicleStats as specs } from '../public/rules.js'
import { chassis, drive, resetDrive, impact, blockedByWall, carsTouch } from '../public/driving.js'
import { stepSeconds as dt, delta, unpack } from '../public/sync.js'

function car(kind, speed = 0, lateral = 0) {
  const v = { kind, yaw: 0 }
  resetDrive(v)
  Object.assign(v, { speed, lateral })
  return v
}
function course(kind = 'sedan') {
  const w = new World(), p = w.add('p', '甲')
  const v = w.vehicles.find(u => u.kind === kind)
  w.npcs = []; w.shops = []; w.vehicles = [v]
  Object.assign(v, { x: 0, z: 0, yaw: 0 })
  w.board(p, v, 0)
  return { v, p, w }
}
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b)
}

test('all chassis give identical steering, traction and acceleration at 30, 60 and 120 Hz', () => {
  for (const kind in specs) {
    const run = hz => {
      const v = car(kind)
      for (let i = 0; i < hz; i++) drive(v, { z: 1, x: i < hz / 2 ? -1 : 0 }, 1 / hz)
      assert.ok(v.speed > 6 && v.yaw > 0)
      return v
    }
    const baseline = run(30)
    for (const hz of [60, 120]) {
      const v = run(hz)
      for (const key of ['speed', 'yaw', 'spin', 'lateral', 'slip', 'steer']) close(v[key], baseline[key])
    }
  }
})

test('rear wheel lock increases yaw and slip, releasing steering restores straight travel', () => {
  const normal = car('sport', 20), skid = car('sport', 20), mirror = car('sport', 20)
  for (let i = 0; i < 12; i++) {
    drive(normal, { x: -1, z: 1 }, dt)
    drive(skid, { x: -1, z: 1, brake: i < 10 }, dt)
    drive(mirror, { x: 1, z: 1, brake: i < 10 }, dt)
  }
  close(skid.yaw, -mirror.yaw)
  close(skid.lateral, -mirror.lateral)
  close(skid.speed, mirror.speed)
  assert.ok(skid.yaw > normal.yaw * 2 && skid.spin > normal.spin * 1.5 && skid.speed < normal.speed)
  assert.ok(skid.slip > .35 && normal.slip < .25)
  assert.ok(Math.abs(skid.lateral) > Math.abs(normal.lateral))
  for (let i = 0; i < 30; i++) drive(skid, { z: 1 }, dt)
  assert.equal(skid.steer, 0)
  assert.ok(skid.slip < .01 && Math.abs(skid.lateral) < .05 && Math.abs(skid.spin) < .01)
  assert.ok(skid.yaw > .8 && skid.yaw < 1)
})

test('service brake stops before engaging reverse, handbrake holds against throttle', () => {
  for (const kind in specs) {
    const reverse = car(kind, 12), hand = car(kind, 12)
    let stopped = false
    for (let i = 0; i < 120; i++) {
      drive(reverse, { z: -1 }, dt)
      drive(hand, { z: 1, brake: true }, dt)
      if (reverse.speed === 0) stopped = true
      if (reverse.speed < 0) assert.ok(stopped)
      assert.ok(hand.speed >= 0 && hand.braking === 1)
    }
    assert.ok(stopped && reverse.speed<0)
    for(let i=0;i<120;i++)drive(reverse,{z:-1},dt)
    assert.ok(reverse.speed < -8 && reverse.speed >= -12)
    assert.equal(hand.speed, 0)
    assert.equal(hand.slip, 0)
  }
})

test('vehicle impulses conserve momentum and a heavy SUV deflects a sedan more than a scooter', () => {
  let previous = Infinity
  for (const kind of ['bike', 'sedan', 'suv']) {
    const a = car('sedan', 12), b = car(kind)
    const ma = chassis[a.kind].mass, mb = chassis[b.kind].mass
    const result = impact(a, b, { nx: 0, nz: -1 })
    close(ma * a.speed + mb * b.speed, ma * 12)
    assert.ok(ma * a.speed ** 2 + mb * b.speed ** 2 < ma * 12 ** 2)
    assert.ok(a.speed < previous && b.speed > a.speed)
    assert.equal(result.face, 'front')
    assert.equal(result.first.flip, 0)
    assert.equal(impact(a, b, { nx: 0, nz: -1 }), null)
    previous = a.speed
  }
})

test('wall impulses distinguish scrape, side, nose and rear, including an off-centre deflection', () => {
  const edge = { nx: -1, nz: 0 }, nose = { nx: 0, nz: -1 }
  const scrape = car('sedan', 18, 3), side = car('sedan', 18, 10)
  assert.equal(impact(scrape, null, edge).face, 'scrape')
  assert.equal(impact(side, null, edge).face, 'side')
  assert.ok(scrape.speed > 17 && scrape.lateral < 0 && scrape.lateral > -3)
  assert.ok(side.speed < scrape.speed && side.lateral < 0)
  const rear = car('sedan', -8), front = car('apex', 57), corner = car('apex', 57)
  assert.equal(impact(rear, null, { nx: 0, nz: 1 }).face, 'rear')
  assert.ok(rear.speed > 0)
  assert.equal(impact(front, null, nose).first.flip, 0)
  assert.ok(front.speed < 0 && front.spin === 0)
  impact(corner, null, { ...nose, arm: .9 })
  assert.ok(corner.spin > 0 && corner.speed > front.speed)
  const low = impact(car('apex', 0, 18), null, edge)
  const tall = impact(car('suv', 0, 18), null, edge)
  assert.equal(low.first.flip, 0)
  assert.equal(tall.first.flip, -1)
})

test('full throttle against a thin pillar never penetrates, reversing gets clear', () => {
  const { v, p, w } = course('apex')
  Object.assign(v, { x: 13, z: 4.4, speed: specs.apex.speed })
  let clearance=0
  for (let i = 0; i < 90; i++) {
    w.input(p.id, { z: 1 })
    w.step(dt)
    if(v.speed<0)clearance=Math.max(clearance,7.16-v.z-specs.apex.d/2)
    assert.equal(blockedByWall(v, specs.apex), null)
    assert.ok(v.z + specs.apex.d / 2 <= 7.16 && !v.roll && v.hp > 0)
  }
  // With throttle held, the car rebounds clear once, hits at lower speed,
  // then settles against the post instead of draining HP every tick.
  const crashes = w.events.filter(e => e.type === 'crash')
  assert.equal(crashes.length, 2)
  close(crashes[0].speed, specs.apex.speed)
  assert.ok(clearance>2)
  assert.ok(crashes[1].speed > 5 && crashes[1].speed < 10)
  assert.equal(p.vehicle, v.id)
  // A crushed engine bay still lets the driver reverse out at full power.
  assert.equal(v.damage.front, 1)
  for (let i = 0; i < 30; i++) {
    w.input(p.id, { z: -1 })
    w.step(dt)
  }
  assert.ok(v.z < 1 && v.speed < -8)
})

test('a depleted car ejects its driver, then waits for a clear home', () => {
  const { v, p, w } = course('apex')
  const blocker = new World().vehicles[0]
  Object.assign(blocker, v._.home, { kind: 'sedan' })
  w.vehicles.push(blocker)
  Object.assign(v, { speed: 25, spin: 1, lateral: 3, slip: .5, braking: 1, steer: -.5, accel: -4 })
  w.dent(v, 500, p)
  assert.equal(v.depleted,true)
  assert.deepEqual([p.vehicle,v.speed,v.spin,v.lateral],[null,0,0,0])
  assert.equal(w.events.filter(e=>e.wreck===v.id).length,1)
  for(let i=0;i<1801;i++)w.step(dt)
  assert.equal(v.hp,0)
  assert.ok(!w.vehicles.includes(v))
  for(let i=0;i<365;i++)w.step(dt)
  assert.equal(v.hp,0)
  w.vehicles.splice(w.vehicles.indexOf(blocker),1)
  w.step(dt)
  assert.equal(v.hp, specs.apex.hp)
  assert.equal(v.depleted,false)
  for (const key of ['speed', 'spin', 'lateral', 'slip', 'steer', 'accel', 'braking', 'roll']) assert.equal(v[key], 0)
  for (const key of ['x', 'z', 'yaw']) assert.equal(v[key], v._.home[key])
  assert.equal(blockedByWall(v, specs.apex), null)
})

test('struck seats move with an already-stepped car, stationary wrecks and overturned shells stay put', () => {
  for (const status of ['driving', 'wreck', 'rolled']) {
    const { v, p, w } = course()
    const other = new World().vehicles.find(u => u.kind === 'suv')
    Object.assign(other, { x: .8, z: 4.8, yaw: 0 })
    w.vehicles.unshift(other)
    const b = w.add('b', '乙')
    if (status === 'driving') w.board(b, other, 0)
    else if (status === 'wreck') Object.assign(other,{hp:0,respawn:16})
    else other.roll = Math.PI
    v.speed = 12
    w.input(p.id, { z: 1 })
    w.step(dt)
    assert.ok(w.events.some(e => e.type === 'crash' && e.other === other.id))
    assert.equal(carsTouch(v, other), null)
    if (status === 'driving') {
      assert.ok(other.speed > 0 && other.spin !== 0)
      const pose = seatPose(other, 0)
      for (const k of ['x', 'y', 'z', 'yaw']) close(b[k], pose[k])
      assert.equal(b.speed, other.speed)
    } else assert.deepEqual([other.speed, other.spin, other.lateral], [0, 0, 0])
  }
})

test('all pole bases indexed, initial traffic and parked vehicles clear of standing poles', () => {
  const w = new World()
  assert.equal(poles.filter(p => p.kind === 'lamp').length, 37)
  assert.equal(poles.filter(p => p.kind === 'pole').length, 20)
  assert.equal(new Set(poles.map(p => p.id)).size, poles.length)
  for (const post of poles) for (const x of [-2.8, 2.8]) for (const z of [-2.8, 2.8]) {
    assert.ok(nearbyPoles(post.x + x, post.z + z).includes(post))
  }
  for (const v of w.vehicles) {
    assert.ok(!w.poleContact(v, true))
    assert.ok(!w.vehicles.some(u => u !== v && carsTouch(v, u)))
  }
  assert.deepEqual(w.snapshot().poles, [])
  const legacy = delta({ players: [], events: [] })
  assert.ok(!legacy.poles)
  assert.equal(unpack(legacy, {}).poles.size, 0)
})

for (const kind of ['lamp', 'pole']) test(kind + ' · energy threshold, two replicas, safe cooldown and repeat collision', () => {
  const { v, p, w } = course()
  const post = poles.find(a => a.kind === kind && Math.abs(a.x) < 8 && a.z < -15 && a.z > -40)
  const peers = [{}, {}]
  let prior
  function broadcast() {
    const frame = structuredClone(w.snapshot())
    const wire = JSON.stringify({ ...delta(frame, prior), full: !prior })
    prior = unpack({ ...frame, full: true }, {})
    for (const peer of peers) {
      unpack(JSON.parse(wire), peer)
      assert.deepEqual([...peer.poles.values()], frame.poles)
      assert.equal(peer.vehicles.get(v.id).hp, v.hp)
    }
    return frame.events.filter(e => e.type === 'pole')
  }
  broadcast()
  function strike(speed) {
    resetDrive(v)
    Object.assign(v, { x: post.x, z: post.z - 2.47, speed, yaw: 0 })
    w.input(p.id, { z: 1 })
    w.step(dt)
    w.step(dt)
    return broadcast()
  }
  assert.deepEqual(strike(2), [])
  assert.equal(w.poles.size, 0)
  assert.ok(v.z < post.z - 2.4)
  const event = { type: 'pole', id: v.id, pole: post.id, x: post.x, y: 0, z: post.z }
  assert.deepEqual(strike(18), [event])
  assert.ok(v.speed < 18 && v.speed > 14)
  assert.equal(v.hp, specs.sedan.hp - (kind === 'lamp' ? 7 : 14))
  const state = w.poles.get(post.id)
  assert.ok(state.tilt >= .25 && state.tilt < 1.1 && state.respawn > 29)
  close(state.fallYaw, 0)
  resetDrive(v)
  v.z = post.z
  w.input(p.id, {})
  for (let i = 0; i < 910; i += 2) {
    const tilt = state.tilt
    w.step(dt)
    w.step(dt)
    assert.ok(state.tilt >= tilt && state.tilt <= Math.PI / 2)
    if (i < 60 || i % 30 === 0) assert.deepEqual(broadcast(), [])
  }
  assert.equal(state.tilt, Math.PI / 2)
  assert.equal(state.respawn, 0)
  assert.equal(w.poles.size, 1)
  v.z += 4
  w.step(dt)
  w.step(dt)
  assert.deepEqual(broadcast(), [])
  assert.equal(w.poles.size, 0)
  assert.ok(peers.every(peer => !peer.poles.has(post.id)))
  assert.deepEqual(strike(18), [event])
})
