import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, PerspectiveCamera, Raycaster, Vector3, Matrix4 } from 'three'
import { buildCity } from '../public/city.js'
import { roads, shops, ground, flyoverX } from '../public/map.js'

// Exercise the real scene builder and Three.js geometry in Node. Canvas
// rasterization and the two shaders are checked separately in the browser.
function build() {
  const scene = new Scene()
  const previous = globalThis.document
  const noop = () => {}
  const gradient = () => ({ addColorStop: noop })
  globalThis.document = {
    createElement(type) {
      assert.equal(type, 'canvas')
      const canvas = {}
      canvas.getContext = () => ({
        canvas, createLinearGradient: gradient, createRadialGradient: gradient,
        beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
        fillRect: noop, strokeRect: noop, rect: noop, arc: noop, ellipse: noop,
        fill: noop, stroke: noop, fillText: noop, clip: noop, drawImage: noop,
        scale: noop, translate: noop, rotate: noop, save: noop, restore: noop
      })
      return canvas
    }
  }
  try {
    const animate = buildCity(scene, { capabilities: { getMaxAnisotropy: () => 8 } })
    const camera = new PerspectiveCamera(65, 16 / 9, .035, 330)
    camera.position.set(16, 1.59, -8)
    animate(0, camera)
    scene.updateMatrixWorld()
    return { scene, animate, camera }
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
}

const { scene, animate, camera } = build()

test('all intersections, cross streets and flyover ramps have continuous textured pavement', () => {
  const layer = name => scene.children.find(m => m.material?.map?.name === name)
  const crossings = layer('intersections'), streets = layer('streets'), bridge = layer('flyover')
  for (const mesh of [crossings, streets, bridge]) {
    assert.ok(mesh.isInstancedMesh && mesh.material.map.isCanvasTexture)
    assert.ok(mesh.material.bumpMap.isDataTexture)
  }
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  function pavement(x, z, surface) {
    ray.ray.origin.set(x, 12, z)
    const hit = ray.intersectObjects(surface)[0]
    const level = surface.includes(bridge) ? 6 : 0
    assert.ok(hit && Math.abs(hit.point.y - ground(x, z, level)) < .02, 'road surface at ' + x + ', ' + z)
  }
  assert.equal(crossings.count, roads.length ** 2)
  for (const x of roads) for (const z of roads) {
    pavement(x, z, [crossings])
    for (const d of [6.49, 6.51, 24]) {
      if (z < 96) pavement(x, z + d, [crossings, streets])
      if (x < 96) pavement(x + d, z, [crossings, streets])
    }
  }
  for (let z = -88.9; z < 89; z += .5) pavement(flyoverX + 2.4, z, [bridge])
})

test('batched neon, store interiors and windows have finite vertices and leave the clerk sightlines clear', () => {
  const surfaces = scene.getObjectByName('street-frontages')
  const reflections = scene.getObjectByName('wet-sign-reflections')
  for (const { x, z } of shops) {
    const ray = new Raycaster(new Vector3(x, 1.34, z + 6), new Vector3(0, 0, -1), 0, 6)
    assert.equal(ray.intersectObject(surfaces).length, 0)
  }
  assert.equal(reflections.geometry.attributes.corner.count, reflections.geometry.attributes.position.count)
  assert.equal(reflections.material.depthWrite, false)
  const transform = new Matrix4()
  let triangles = 0, batches = 0
  for (const m of scene.children.filter(o => o.isMesh)) {
    const { index, attributes } = m.geometry
    for (const a of Object.values(attributes)) assert.ok(a.array.every(Number.isFinite))
    if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, transform)
      assert.ok(transform.determinant() > 0, 'invalid instance in ' + m.name)
    }
    triangles += (index?.count ?? attributes.position.count) / 3 * (m.count ?? 1)
    batches++
  }
  assert.ok(batches <= 30 && triangles < 150000, batches + ' batches, ' + triangles + ' triangles')
})

test('camera motion anchors the sky, water runs continuously and signals only change phase every eight seconds', () => {
  const lights = scene.getObjectByName('crossing-lights')
  const clock = scene.getObjectByName('riverside-water').material.uniforms.clock
  const original = lights.instanceMatrix.array.slice()
  camera.position.set(-105, 2.1, 3)
  animate(7.99, camera)
  assert.deepEqual(scene.getObjectByName('night-sky').position, camera.position)
  assert.equal(clock.value, 7.99)
  assert.deepEqual(lights.instanceMatrix.array, original)
  animate(8, camera)
  assert.notDeepEqual(lights.instanceMatrix.array, original)
  animate(16, camera)
  assert.deepEqual(lights.instanceMatrix.array, original)
})
