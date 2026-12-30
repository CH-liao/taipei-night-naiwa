import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { makeCar } from '../public/cars.js'
import { World } from '../sim.js'
import { district, parked, spawn, spawns, walls, nearbyWalls } from '../public/map.js'
import { carShell, frontHeight, seatSide, seatPose, traceActor, traceCar, vehicleStats } from '../public/rules.js'
import { humanVolumes } from '../public/stance.js'
import { lowSeat } from '../public/seat-posture.js'
import { frogParts } from '../public/shape.js'
import { delta, unpack, stepSeconds as dt } from '../public/sync.js'

const specs = Object.entries(vehicleStats)
const performanceCars = specs.filter(([, s]) => s.performance)
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' != ' + expected)

test('all eleven models are parked, both doors are accessible and every district has performance cars', () => {
  const w = new World()
  assert.equal(specs.length, 11)
  assert.deepEqual(new Set(parked.map(v => v.kind)), new Set(Object.keys(vehicleStats)))
  assert.deepEqual(new Set(performanceCars.map(([k]) => k)), new Set(['sport', 'apex', 'gt', 'rally', 'nova', 'viper']))
  assert.equal(new Set(specs.map(([, s]) => s.name)).size, 11)
  const sports = parked.filter(v => vehicleStats[v.kind].performance)
  assert.equal(new Set(sports.map(v => district(v.x, v.z))).size, 4)
  for (const p of spawns) assert.equal(sports.filter(v => Math.hypot(v.x - p.x, v.z - p.z) < 30).length, 0)
  assert.ok(parked.filter(v => !vehicleStats[v.kind].performance && Math.hypot(v.x - spawn.x, v.z - spawn.z) < 10).length >= 2)
  for (const v of w.vehicles.filter(v => !v._.path)) {
    const p = w.add('p', '甲')
    for (const side of [-1, 1]) {
      const offset = side * (vehicleStats[v.kind].w / 2 + .69)
      Object.assign(p, { x: v.x + offset * Math.cos(v.yaw), z: v.z - offset * Math.sin(v.yaw) })
      assert.ok(w.free(p, { ...p }), v.id)
    }
    w.act(p.id, 'enter')
    settleDoor(w,p)
    assert.equal(p.vehicle, v.id)
    w.remove(p.id)
  }
})

test('all civilian models cover 300m in 75 seconds of driving, excluding stopped red light time', () => {
  const w = new World()
  const moving = w.vehicles.filter(v => v._.path && v.kind !== 'patrol')
  const drivers = moving.map(v => v.seats[0])
  const travel = moving.map(() => 0)
  const driving = moving.map(() => 0)
  const waits = moving.map(() => 0)
  assert.deepEqual(new Set(moving.map(v => v.kind)), new Set(Object.keys(vehicleStats).filter(k => k !== 'patrol')))
  for (let i = 0; i < 165 / dt && driving.some(t => t < 75); i++) {
    w.step(dt)
    moving.forEach((v, j) => {
      if (driving[j] >= 75) return
      if (v._.reason === 'signal' && Math.abs(v.speed) < .2) waits[j] += dt
      else driving[j] += dt
      travel[j] += Math.abs(v.speed) * dt
    })
  }
  moving.forEach((v, j) => {
    assert.ok(driving[j] >= 75 && waits[j] > 1, v.id)
    assert.ok(travel[j] > 300, v.id)
    assert.equal(v.seats[0], drivers[j])
    assert.equal(v.hp, vehicleStats[v.kind].hp)
  })
  assert.ok(!w.vehicles.some(v => v.siren))
})

function course(kind) {
  const w = new World(), v = w.vehicles.find(v => v.kind === kind)
  const p = w.add('p', '甲'), b = w.add('b', '乙')
  w.npcs = []; w.shops = []; w.vehicles = [v]
  Object.assign(v, { x: -88, z: 0, yaw: Math.PI / 2 })
  for (const a of [p, b]) {
    Object.assign(a, { x: v.x, z: a === p ? -2 : 2 })
    w.act(a.id, 'enter')
    settleDoor(w,a)
  }
  assert.deepEqual(v.seats, [p.id, b.id])
  return { w, v, p, b }
}

for (const [kind, s] of specs) test(kind + ' · acceleration, terminal speed, service brake, turn and two replicas', () => {
  const { w, v, p, b } = course(kind)
  const clients = [{}, {}]
  let before, tick = 0
  function drive(input) {
    w.input(p.id, input)
    w.input(b.id, { x: -1, z: -1, brake: true })
    w.step(dt)
    if (++tick % 2) return
    const frame = structuredClone(w.snapshot())
    const wire = JSON.stringify({ ...delta(frame, before), full: !before })
    before = unpack({ full: true, ...frame }, {})
    for (const client of clients) {
      unpack(JSON.parse(wire), client)
      const car = client.vehicles.get(v.id)
      assert.deepEqual(car.seats, [p.id, b.id])
      for (const key of ['speed', 'spin', 'steer', 'accel', 'braking', 'slip', 'lateral']) assert.equal(car[key], v[key])
      for (let i = 0; i < 2; i++) {
        const a = client.players.get(car.seats[i])
        const pose = seatPose(car, i)
        assert.deepEqual([a.vehicle, a.kind, a.seat, a.speed], [v.id, kind, i, v.speed])
        for (const k of ['x', 'y', 'z', 'yaw']) near(a[k], pose[k])
      }
    }
  }
  let peak = 0
  for (let i = 1; i <= 160 && v.speed < s.speed; i++) {
    const old = v.speed
    drive({ z: 1 })
    near(v.accel, (v.speed - old) / dt)
    assert.ok(v.accel > 0 && v.accel <= (kind==='bike'?10.82:s.accel) + 1e-6)
    if (i === 1) assert.ok(v.accel < .5 * s.accel)
    peak = Math.max(peak, v.accel)
  }
  // Integrating the power curve and traction limit reduces peak wheel thrust.
  const measured={bike:10.82,sedan:8.42,patrol:10.86,taxi:8.28,suv:9.22,
    sport:14.47,apex:20.55,gt:15.39,rally:18.53,nova:22.795,viper:19.61}
  assert.ok(Math.abs(peak-measured[kind])<.02,kind+' peak '+peak)
  assert.equal(v.speed, s.speed)
  drive({ z: 1 })
  assert.equal(v.speed, s.speed)
  const initial = v.x
  for (let i = 1; i <= 190 && v.speed; i++) {
    const speed=v.speed
    drive({ footBrake:true })
    assert.ok(v.speed>=0&&v.speed<speed)
    assert.ok(v.speed<=Math.max(0,speed-s.brake*dt)+1e-6)
    assert.equal(v.braking, 1)
  }
  assert.equal(v.speed, 0)
  // Dry service braking includes speed-dependent ABS and aero load.
  const stops={bike:22.00,sedan:24.85,patrol:33.91,taxi:29.31,suv:35.38,
    sport:67.60,apex:87.36,gt:79.97,rally:66.03,nova:84.93,viper:71.20}
  assert.ok(Math.abs(v.x-initial-stops[kind])<.02,kind+' stop '+(v.x-initial))
  v.speed = 8
  const yaw = v.yaw
  drive({ x: 1, z: 1 })
  assert.ok(yaw > v.yaw && v.steer > -1 && v.steer < 0)
  const first = v.spin
  for (let i = 0; i < 8; i++) drive({ x: 1, z: 1 })
  assert.ok(v.spin < first && v.lateral !== 0)
  assert.equal(v.steer, -1)
  for (let i = 0; i < 6; i++) drive({})
  assert.equal(v.steer, 0)
  assert.equal(v.hp, s.hp)
})

test('the six performance models have distinct acceleration, braking, steering and maximum speed', () => {
  for (const key of ['accel', 'speed', 'brake', 'turn']) {
    assert.equal(new Set(performanceCars.map(([, s]) => s[key])).size, 6)
    for (const [, s] of performanceCars) assert.ok(s[key] > vehicleStats.sedan[key])
  }
})

test('shots skim the front lip and intersect the sloping hood within 3 cm of the mesh centreline', () => {
  for (const [kind, s] of specs) {
    if (kind === 'bike') continue
    const v = { kind, x: 0, y: 0, z: 0, yaw: 0 }, car = makeCar(kind)
    const tip = frontHeight[kind], start = s.seatZ + s.pillars[1], nose = s.d / 2 - .17
    const across = { x: 1, y: 0, z: 0 }, z = nose - .01
    assert.equal(traceCar({ x: -3, y: tip + .09, z }, across, v), Infinity, kind)
    assert.ok(traceCar({ x: -3, y: tip - .03, z }, across, v) < 2.3, kind)
    const front = traceCar({ x: 0, y: tip + .12, z: 4 }, { x: 0, y: 0, z: -1 }, v)
    assert.ok(front > 4 - nose && front < 4 - start, kind)
    car.updateMatrixWorld()
    for (const f of [.05, .25, .5, .75, .99]) {
      const o = new Vector3(0, 3, start + (nose - start) * f), d = new Vector3(0, -1, 0)
      const [surface] = new Raycaster(o, d).intersectObjects(car.children.filter(m => m.visible))
      assert.ok(Math.abs(surface.distance - traceCar(o, d, v)) < .03, kind + ' at ' + f)
    }
    car.userData.dispose()
  }
})

test('side shots reach both occupants through glass while doors, roof and sloping posts stop them', () => {
  for (const [kind, s] of specs) {
    if (kind === 'bike') continue
    const { v, p, b } = course(kind)
    Object.assign(v, { x: 0, z: 0, yaw: 0 })
    for (const a of [p, b]) {
      Object.assign(a, seatPose(v, a.seat))
      const side = a.seat ? 1 : -1, dir = { x: -side, y: 0, z: 0 }
      const fit = lowSeat(kind), head = fit ? humanVolumes(a)[0] : { y:1.11, z:0 }
      const o = { x: side * 3, y: a.y + head.y, z: a.z + head.z }
      assert.equal(traceActor(o, dir, a).part, 'head')
      assert.equal(traceCar(o, dir, v), Infinity, kind)
      const edge = fit ? carShell(kind).eave(o.z,side)[1] : s.roof
      for (const y of [s.belt - .05, edge - (fit ? .024 : .05)]) assert.ok(traceCar({ ...o, y }, dir, v) < 2.3, kind)
      if(fit){
        assert.ok(traceCar({...o,y:s.roof-.05},dir,v) < 3,kind)
        assert.deepEqual(traceActor({...o,y:a.y+1.11,z:a.z},dir,a),{dist:Infinity,part:null},kind)
      }
      // Probe the actual inclined pillars below the eaves on the near side.
      for (const i of [0, 2, 4, 5]) for (const t of [.12, .5, .85]) {
        const post = carShell(kind).posts[a.seat * 6 + i]
        const y = post.a[1] * t + post.b[1] * (1 - t)
        const z = post.a[2] * t + post.b[2] * (1 - t)
        assert.ok(traceCar({ ...o, y, z }, dir, v) < 2.3, kind)
      }
    }
  }
})

test('live rifle shots reach a seated frog in either seat of every vehicle', () => {
  for (const [kind] of specs) for (const seat of [0, 1]) {
    const w = new World(), p = w.add('p', '甲')
    const v = w.vehicles.find(v => v.kind === kind && v._.path)
    const n = w.npcs.find(n => n.role === (seat ? 'passenger' : kind === 'bike' ? 'rider' : 'driver'))
    for (const id of v.seats) if (id) w.leave(w.find(id))
    if (n.vehicle) w.leave(n)
    w.npcs = [n]; w.shops = []; w.vehicles = [v]
    Object.assign(v, { x: 0, y: 0, z: 0, yaw: 0 })
    w.board(n, v, seat, true)
    const side = seatSide(v.kind, seat), head = frogParts(n).find(b => b.part === 'head')
    Object.assign(p, { x: n.x + 3 * side, z: n.z + head.z })
    w.give(p, 6)
    w.input(p.id, { yaw: -side * Math.PI / 2, pitch: Math.atan2(n.y + head.y - 1.48, 3), aim: true, fire: true })
    w.step(dt)
    // Intact side glass stops 48% of this headshot. The pilot can
    // drive away before the rifle cycles, so inspect that contact here.
    const shot=w.events.filter(e=>e.id===n.id&&e.type==='hit')
    assert.equal(shot.length,1)
    assert.equal(shot[0].part,'head')
    if(kind!=='bike'){
      assert.ok(v.broken)
      assert.deepEqual([n.hp,shot[0].damage,n.vehicle,v.seats[seat]],[48,52,v.id,n.id])
      assert.ok(p.wanted>0)
      continue
    }
    assert.equal(shot[0].damage,100)
    assert.deepEqual([n.hp, n.action, n.vehicle, v.seats[seat]], [0, 'dead', null, null])
    assert.ok(p.wanted > 0)
  }
})

test('an apex at full speed still hits a pedestrian only once across the substeps', () => {
  const { w, v, p, b } = course('apex')
  const n = new World().npcs.find(n => n.role === 'ped')
  Object.assign(v, { x: 0, z: 0, yaw: 0, speed: vehicleStats.apex.speed })
  Object.assign(n, { x: 0, z: 3.35 })
  w.npcs.push(n)
  w.input(p.id, { z: 1 })
  w.step(dt)
  assert.equal(w.events.filter(e => e.type === 'hit' && e.id === n.id && e.by === p.id).length, 1)
  assert.equal(n.hp, 0)
  assert.ok(p.wanted && !b.wanted)
  assert.deepEqual(v.seats, [p.id, b.id])
})

test('high speed corner contact with a thin pillar or a crosswise scooter cannot pass through', () => {
  for (const scooter of [true, false]) {
    const { w, v, p, b } = course('apex')
    const other = new World().vehicles.find(u => u.kind === 'bike')
    const edge = scooter ? 4.1 - vehicleStats.bike.w / 2 : 7.32 - .16
    if (scooter) {
      Object.assign(other, { x: 0, z: 4.1, yaw: Math.PI / 2 })
      w.vehicles.push(other)
    }
    // Only the car's outer corner overlaps the 32 cm arcade post.
    Object.assign(v, { x: scooter ? 0 : 13 - 1.08, z: scooter ? 0 : 4.4, yaw: 0, speed: vehicleStats.apex.speed })
    w.input(p.id, { z: 1 })
    w.step(dt)
    assert.ok(v.z + vehicleStats.apex.d / 2 <= edge)
    assert.ok(v.hp < vehicleStats.apex.hp && v.speed < vehicleStats.apex.speed)
    assert.equal(v.roll, 0)
    assert.deepEqual(v.seats, [p.id, b.id])
    assert.ok(w.events.some(e => e.type === 'crash' && e.face === 'front'))
    if (scooter) assert.ok(other.hp < vehicleStats.bike.hp)
  }
})

test('realigning a stopped car cannot rotate its nose into the arcade pillar', () => {
  const { w, v, p } = course('apex')
  Object.assign(v, { x: 13, z: 4.9, yaw: .72 })
  w.act(p.id, 'reset')
  assert.equal(v.yaw, .72)
  v.z -= 1
  w.act(p.id, 'reset')
  assert.equal(v.yaw, 0)
})

test('static collision cells cover every nearby wall, including corners and elevated geometry', () => {
  const r = Math.max(...specs.map(([, s]) => Math.hypot(s.w, s.d) / 2))
  for (let x = -106; x <= 106; x += 2) for (let z = -106; z <= 106; z += 2) {
    const nearby = nearbyWalls(x, z, r)
    for (const wall of walls) {
      if (Math.abs(x - wall.x) <= wall.w / 2 + r && Math.abs(z - wall.z) <= wall.d / 2 + r) {
        assert.ok(nearby.includes(wall))
      }
    }
  }
})
