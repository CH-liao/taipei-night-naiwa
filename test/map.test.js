import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3 } from 'three'
import { makeCar } from '../public/cars.js'
import { shops, spawns, parked, routes, walks, ground, flyoverX, bridgeHeight } from '../public/map.js'
import { moveBody, traceWall, vehicleStats } from '../public/rules.js'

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

test('tyres rest on the street and the four vehicle bodies fit their simulation footprints', () => {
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
