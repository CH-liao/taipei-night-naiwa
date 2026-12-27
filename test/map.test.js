import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Raycaster, Vector3 } from 'three'
import { makeCar } from '../public/cars.js'
import { makeFrog } from '../public/frog.js'
import { person } from '../public/people.js'
import { shops, spawns, parked, routes, walks, ground, flyoverX, bridgeHeight, roads, warehouse, benches } from '../public/map.js'
import { moveBody, traceWall, vehicleStats } from '../public/rules.js'
import { World } from '../sim.js'

test('spawn points, traffic, parking and sidewalk loops stay clear of walls', () => {
  const free = (p, r) => assert.ok(moveBody({...p}, 0, 0, r), JSON.stringify(p))
  for (const p of spawns) free(p, .34)
  for (const p of parked) free(p, vehicleStats[p.kind].w / 2)
  for (const path of [...routes, ...walks]) {
    path.forEach((p, i) => {
      const n = path[(i+1) % path.length]
      for (let t = 0; t < 1; t += .01) {
        free({ x: p.x + t*(n.x-p.x), z: p.z + t*(n.z-p.z) }, routes.includes(path) ? 1.09 : .47)
      }
    })
  }
})

test('all shops can be entered and the counter protects only the lower body', () => {
  for (const {x,z} of shops) {
    const p = { x, z:z+5 }
    for (let i=0; i<34; i++) assert.ok(moveBody(p, 0, -.1, .34))
    assert.equal(moveBody(p, 0, -.2, .34), false)
    const dir = { x:0, y:0, z:-1 }
    assert.ok(traceWall({ x, y:1.27, z:z+5 }, dir) > 5)
    assert.ok(traceWall({ x, y:.5, z:z+5 }, dir) < 5)
  }
})

test('main streets connect all districts, the warehouse has a through lane and benches block only their footprint', () => {
  for (const street of roads) {
    const east = {x:-96,z:street}, south = {x:street,z:-96}
    for (let i=0;i<384;i++) {
      assert.ok(moveBody(east,.5,0,1.09))
      assert.ok(moveBody(south,0,.5,1.09))
    }
  }
  const lane = {x:-48,z:warehouse.z}
  while (lane.x < -24) assert.ok(moveBody(lane,.25,0,.46))
  for (const {x,z} of benches) {
    const front = {x,z:z+1}
    assert.ok(moveBody(front,0,0,.46))
    assert.equal(moveBody(front,0,-.3,.46),false)
    assert.ok(traceWall({...front,y:.35},{x:0,y:0,z:-1})<1)
    assert.ok(traceWall({...front,y:1.2},{x:0,y:0,z:-1})>1)
  }
})

test('flyover joins both ramps and leaves transverse roads accessible below', () => {
  const p = {x:flyoverX+3,z:-90,y:0}
  for (let i=0; i<360; i++) {
    assert.ok(moveBody(p, 0, .5, 1.1))
    p.y = ground(p.x,p.z,p.y)
    assert.equal(p.y,bridgeHeight(p.z))
  }
  for (const z of [-48,0,48]) {
    assert.equal(ground(flyoverX,z,0),0)
    for (let x=flyoverX-6; x<=flyoverX+6; x++) assert.ok(moveBody({x,z},0,0,1.1))
  }
})

test('a simulated scooter follows the river, takes the ramp and rejoins ground traffic', () => {
  const world = new World()
  const scooter = world.vehicles.find(v => v.kind==='bike' && v._.path?.some(p => Math.abs(p.x-flyoverX)<5))
  const rider = scooter.seats[0]
  let seenDeck = false
  let moving = 0
  for (let i=0; i<30*145 && moving<30*70; i++) {
    world.step(1/30)
    if (scooter._.reason !== 'signal' || Math.abs(scooter.speed) >= .2) moving++
    if (scooter.y === 5.6) seenDeck = true
    if (seenDeck && !scooter.y) break
  }
  assert.equal(scooter.kind,'bike')
  assert.ok(seenDeck && scooter.z >= 89 && scooter.y === 0)
  assert.equal(scooter.hp,vehicleStats.bike.hp)
  assert.equal(scooter.seats[0],rider)
})

test('tyres rest on the street and every vehicle body fits its simulation footprint', () => {
  for (const [kind, stats] of Object.entries(vehicleStats)) {
    const car = makeCar(kind)
    const b = new Box3()
    for (const m of car.children) if (m.visible) b.expandByObject(m)
    assert.ok(Math.abs(b.min.y) < .001)
    for (const [axis, diameter] of [['x',stats.w], ['z',stats.d]]) {
      assert.ok(Math.abs(b.min[axis] + diameter/2) < .03, kind)
      assert.ok(Math.abs(b.max[axis] - diameter/2) < .03, kind)
    }
    const wheels = car.children.find(m => m.isInstancedMesh)
    const atRest = wheels.instanceMatrix.array.slice()
    car.userData.update({yaw:0,speed:9,hp:stats.hp},1,.016,10)
    assert.notDeepEqual(wheels.instanceMatrix.array, atRest)
    car.userData.dispose()
  }
})

test('each car door and its glass clear the correct seat on entry, exit and driver replacement', () => {
  for (const kind of Object.keys(vehicleStats).filter(k => k !== 'bike')) {
    const { seatY, seatZ } = vehicleStats[kind]
    const car = makeCar(kind)
    const state = { seats:['n7','p1'], hp:vehicleStats[kind].hp }
    function check(time, openSeat=-1, entering=-1) {
      car.userData.update(state,time,.016,4,entering)
      car.updateMatrixWorld()
      for (const seat of [0,1]) for (const height of [seatY+.22,seatY+.89]) {
        const side = seat ? -1 : 1
        const ray = new Raycaster(new Vector3(3*side,height,seatZ), new Vector3(-side,0,0), 0, 2.26)
        const hits = ray.intersectObjects(car.children.filter(m=>m.visible))
        assert.equal(hits.length === 0, openSeat === seat, kind+' seat '+seat+' at '+time)
      }
    }
    check(1)
    check(2,0,0)
    check(2.2)
    state.seats[1] = null
    check(2.25)
    assert.ok(car.getObjectByName('door0').rotation.y > 0)
    check(2.35,1)
    check(2.5,1)
    check(2.8)
    state.seats[0] = 'p2'
    check(3)
    assert.ok(car.getObjectByName('door1').rotation.y < 0)
    check(3.2,0)
    check(3.53)
    car.userData.dispose()
  }
})

test('seated players and skinned frogs clear the street and cabin ceiling of each model', () => {
  const people = [person({ id: 'p1' }), makeFrog('driver'), makeFrog('passenger'), makeFrog('cop'), makeFrog('swat')]
  const bounds = new Box3()
  for (const [kind, s] of Object.entries(vehicleStats)) {
    if (kind === 'bike') continue
    for (const seat of [0, 1]) for (const root of people) {
      const pose = { id: 'p1', hp: 100, speed: 10, weapon: 0, pitch: 0, yaw: 0, action: 'drive',
        vehicle: 'v1', kind, seat, age: 1, variant: 0 }
      root.userData.update(pose, 1, 1 / 30)
      root.updateMatrixWorld(true)
      bounds.setFromObject(root, true)
      assert.ok(s.seatY + bounds.max.y <= s.roof - .07, kind + ' roof')
      assert.ok(s.seatY + bounds.min.y > 0, kind + ' street')
    }
  }
  for (const root of people) root.userData.dispose?.()
})
