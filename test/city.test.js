import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, PerspectiveCamera, Raycaster, Vector3, Matrix4, ShaderLib } from 'three'
import { buildCity } from '../public/city.js'
import { roads, shops, ground, flyoverX, poles } from '../public/map.js'
import { unpack } from '../public/sync.js'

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

test('synced impacts darken only the struck lamps, disconnect utility lines, settle on pavement and reset', () => {
  const lamps=scene.getObjectByName('lamp-posts')
  const lights=scene.getObjectByName('lamp-lights')
  const power=scene.getObjectByName('utility-poles')
  const wires=scene.getObjectByName('utility-lines')
  const shade=scene.getObjectByName('pole-shadows')
  const posts=poles.filter(p=>p.kind==='lamp'),utility=poles.filter(p=>p.kind==='pole')
  const matrix=new Matrix4(),point=new Vector3()
  const original=[lamps,lights,power,shade].map(m=>m.instanceMatrix.array.slice())
  const allWires=wires.geometry.drawRange.count
  assert.equal(lamps.count,posts.length)
  assert.equal(power.count,utility.length)
  assert.equal(shade.count,poles.length)
  for(const [group,list] of [[lamps,posts],[power,utility]])for(const [i,p] of list.entries()){
    group.getMatrixAt(i,matrix)
    point.setFromMatrixPosition(matrix)
    assert.ok(point.distanceTo(p)<1e-5)
  }
  const lamp=posts.find(p=>p.x===6.86&&p.z===-24)
  const pole=utility.find(p=>p.z===-34)
  const packet=[
    {id:lamp.id,tilt:.3,fallYaw:Math.PI/2,respawn:29.85},
    {id:pole.id,tilt:.4,fallYaw:-1.159,respawn:29.85}
  ]
  const state=unpack({full:true,poles:packet},{})
  animate(18,camera,state)
  const lampIndex=posts.indexOf(lamp)
  lamps.getMatrixAt(lampIndex,matrix)
  point.set(0,1,0).transformDirection(matrix)
  assert.ok(Math.abs(point.x-Math.sin(.3))<1e-5)
  assert.equal(lights.count,posts.length-1)
  assert.ok(wires.geometry.drawRange.count>0&&wires.geometry.drawRange.count<allWires)
  for(let i=0;i<lights.count;i++){
    lights.getMatrixAt(i,matrix)
    assert.ok(point.setFromMatrixPosition(matrix).distanceTo(lamp)>1)
  }
  unpack({poles:packet.map(({id})=>({id,tilt:Math.PI/2,respawn:29}))},state)
  animate(19,camera,state)
  for(const [mesh,list,poleInfo,height] of [[lamps,posts,lamp,5.6],[power,utility,pole,7]]){
    const {x,z,id}=poleInfo
    const {fallYaw}=state.poles.get(id)
    mesh.getMatrixAt(list.indexOf(poleInfo),matrix)
    point.set(0,height,0).applyMatrix4(matrix)
    assert.ok(Math.abs(point.x-(x+height*Math.sin(fallYaw)))<1e-5)
    assert.ok(Math.abs(point.z-(z+height*Math.cos(fallYaw)))<1e-5)
    assert.ok(point.y>=.15&&point.y<.21)
    const attr=mesh.geometry.attributes.position
    let lo=Infinity,hi=-Infinity
    for(let i=0;i<attr.count;i++){
      const y=point.fromBufferAttribute(attr,i).applyMatrix4(matrix).y
      lo=Math.min(lo,y);hi=Math.max(hi,y)
    }
    assert.ok(lo>-.006&&lo<.02&&hi<.42,'fallen pole failed to lie flat')
  }
  const unchanged=lamps.instanceMatrix.version
  animate(20,camera,state)
  assert.equal(lamps.instanceMatrix.version,unchanged)
  unpack({poles:packet.map(({id})=>({id,removed:true}))},state)
  animate(49,camera,state)
  assert.equal(lights.count,posts.length)
  assert.equal(wires.geometry.drawRange.count,allWires)
  for(const [i,m] of [lamps,lights,power,shade].entries())assert.deepEqual(m.instanceMatrix.array,original[i])
})

test('fixed shop lighting and surface grain bind to every road and frontage, independent of pole state', () => {
  const surfaces=scene.getObjectByName('street-frontages')
  const all=[surfaces,...scene.children.filter(m=>m.material?.bumpMap?.isDataTexture)]
  assert.equal(all.length,5)
  const fields=new Set()
  for(const m of all){
    const source=m===surfaces?ShaderLib.basic:ShaderLib.phong
    const shader={...source,uniforms:{}}
    m.material.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('vCityPoint=(modelMatrix*cityVertex).xyz'))
    assert.ok(shader.fragmentShader.includes('vec3 shopLight=texture2D(cityField,groundUV).rgb'))
    assert.equal(shader.uniforms.cityGrain.value.isDataTexture,true)
    fields.add(shader.uniforms.cityField.value)
  }
  assert.equal(fields.size,1)
  assert.equal([...fields][0].name,'fixed-window-light')
  const lights=scene.children.filter(o=>o.isPointLight)
  assert.equal(lights.length,2)
  for(const {x,z} of shops){
    camera.position.set(x,1.65,z+3.8)
    animate(51,camera)
    assert.ok(lights.every(l=>l.position.x===x&&l.intensity>0))
  }
  camera.position.set(-100,1.65,-50)
  animate(52,camera)
  assert.ok(lights.every(l=>l.intensity===0))
})
