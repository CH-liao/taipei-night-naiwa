import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Frustum, PerspectiveCamera, Raycaster, Vector3, Matrix4, ShaderLib } from 'three'
import { buildCity } from '../public/city.js'
import {effectLevel} from '../public/quality.js'
import { roads, shops, ground, flyoverX, poles, garage, marinas, quaySignX } from '../public/map.js'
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
  assert.ok(crossings.count>roads.length ** 2)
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
  // Validate every buffer, including hidden LODs. Count draw calls only
  // when the renderer can actually submit them for this camera.
  const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  let triangles = 0, batches = 0
  for (const m of scene.children.filter(o => o.isMesh)) {
    const { index, attributes } = m.geometry
    for (const a of Object.values(attributes)) assert.ok(a.array.every(Number.isFinite))
    if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, transform)
      assert.ok(transform.determinant() > 0, 'invalid instance in ' + m.name)
    }
    triangles += (index?.count ?? attributes.position.count) / 3 * (m.count ?? 1)
    if(m.visible&&m.count!==0&&(!m.frustumCulled||frustum.intersectsObject(m)))batches++
  }
  assert.ok(batches>0)
  assert.ok(batches <= 31 && triangles < 150000, batches + ' batches, ' + triangles + ' triangles')
})

test('camera anchors the sky, water runs continuously and traffic follows room time independent of render time', () => {
  const lights = scene.getObjectByName('crossing-lights')
  const clock = scene.getObjectByName('riverside-water').material.uniforms.clock
  const original = lights.instanceMatrix.array.slice()
  camera.position.set(-105, 2.1, 3)
  animate(7.99, camera,undefined,1)
  assert.deepEqual(scene.getObjectByName('night-sky').position, camera.position)
  assert.equal(clock.value, 7.99)
  assert.deepEqual(lights.instanceMatrix.array, original)
  animate(8, camera)
  assert.notDeepEqual(lights.instanceMatrix.array, original)
  animate(16, camera,undefined,25.8)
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
  assert.equal(all.length,6)
  assert.ok(all.includes(scene.getObjectByName('airfield-apron')))
  const fields=new Set()
  for(const m of all){
    const source=m===surfaces?ShaderLib.basic:ShaderLib.phong
    const shader={...source,uniforms:{}}
    m.material.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('vCityPoint=(modelMatrix*cityVertex).xyz'))
    assert.equal(shader.fragmentShader.split('texture2D(cityField,groundUV)').length-1,1)
    assert.ok(shader.fragmentShader.includes('vec3 shopLight=fieldSample.rgb'))
    if(shader.fragmentShader.includes('float damp=')){
      assert.equal(shader.fragmentShader.split('distance(cameraPosition,p)').length-1,1)
      assert.ok(shader.fragmentShader.includes('stain.b+.27*grit.b+.23*rainfall'))
      assert.ok(shader.fragmentShader.includes('max(step(5.,p.y),fieldSample.a)'))
    }
    assert.equal(shader.uniforms.cityGrain.value.isDataTexture,true)
    fields.add(shader.uniforms.cityField.value)
  }
  assert.equal(fields.size,1)
  assert.equal([...fields][0].name,'fixed-window-light')
  const lights=scene.children.filter(o=>o.isPointLight)
  assert.equal(lights.length,2)
  for(const {x,z,type} of shops){
    camera.position.set(x,1.65,z+3.8)
    animate(51,camera)
    if(type==='garage'){
      assert.deepEqual(lights.map(l=>l.position.x),[16,32])
      assert.ok(lights.every(l=>l.position.z===camera.position.z&&l.intensity>0))
    }else assert.ok(lights.every(l=>l.position.x===x&&l.intensity>0))
  }
  camera.position.set(-100,1.65,-50)
  animate(52,camera)
  assert.ok(lights.every(l=>l.intensity===0))
})

test('showroom exhibits use six distinct parked vehicle models and stay behind the reception wall',()=>{
  camera.position.set(24,2,-64)
  animate(53,camera)
  scene.updateMatrixWorld()
  const gallery=scene.getObjectByName('showroom-cars')
  assert.ok(gallery.visible)
  assert.equal(gallery.children.length,6)
  const bodies=new Set()
  let draws=0,triangles=0
  for(const slot of garage.displays){
    const car=gallery.getObjectByName('display-'+slot.kind)
    assert.ok(car.position.distanceTo(slot)<.01)
    assert.equal(car.rotation.y,slot.yaw)
    bodies.add(car.getObjectByName('coachwork').geometry)
    assert.equal(car.getObjectByName('wheels').count,4)
    assert.ok(car.getObjectByName('glass').visible)
    car.traverseVisible(m=>{
      if(!m.isMesh)return
      const g=m.geometry
      draws++
      triangles+=(g.index?.count??g.attributes.position.count)/3*(m.count??1)
    })
  }
  assert.equal(bodies.size,6)
  assert.equal(draws,18)
  assert.ok(triangles>40000&&triangles<108000,'showroom geometry: '+triangles)
  camera.position.set(24,2,-90)
  animate(54,camera)
  assert.equal(gallery.visible,false)
  camera.position.set(16,1.72,-8.1)
  animate(55,camera,{})
  assert.equal(gallery.visible,false,'apartments should occlude the showroom at spawn')
  camera.position.set(24,2,-50.8)
  animate(56,camera,{})
  assert.ok(gallery.visible&&gallery.children.every(o=>o.visible))
})

test('showroom names and the boarding sign face the visitor without pillars or framing crossing the letters',()=>{
  const structure=scene.children.filter(g=>g.isInstancedMesh&&g.geometry.type==='BoxGeometry'&&!g.material.transparent)
  function check(name,x,y,z,dir){
    const sign=scene.getObjectByName(name)
    const ray=new Raycaster(new Vector3(x,y,z),new Vector3(dir,0,0))
    const hit=ray.intersectObjects([sign,...structure],false)[0]
    assert.equal(hit?.object.name,name)
  }
  for(const slot of garage.displays)check('city-labels',24,2.55,slot.z,Math.sign(slot.x-24))
  for(const {z} of marinas.slice(0,4))for(const side of [-1,1]){
    check('airfield-signs',quaySignX+side*3,3.36,z,-side)
  }
})

test('pedestrian clocks change both crossing faces together, on server time and without rebuilding geometry',()=>{
  const labels=scene.getObjectByName('city-labels')
  const uv=labels.geometry.attributes.uv
  const displays=labels.userData.displays
  assert.equal(displays.length,roads.length**2*2)
  const crossing=displays.filter(d=>d.x===0&&d.z===0)
  assert.equal(crossing.length,2)
  for(const [t,slot] of [[0,19],[.201,18],[9.1,10],[18.17,1],[18.2,28],[24.9,21],[25.8,19],[19.2,27]]){
    animate(92,camera,undefined,t)
    for(const {start} of crossing){
      for(const offset of [start,start+12]){
        assert.equal(uv.array[offset],(1794+slot%4*64)/2048)
        assert.equal(uv.array[offset+1],1-(574+Math.floor(slot/4)*64)/2048)
      }
    }
  }
  const version=uv.version
  animate(121,camera,undefined,19.201)
  assert.equal(uv.version,version)
})

test('weather presets switch in place without changing range or fog and restore full lighting',()=>{
  camera.position.set(16,1.7,-8)
  const rain=scene.getObjectByName('rain-streaks')
  const reflection=scene.getObjectByName('wet-sign-reflections')
  const shade=scene.getObjectByName('street-shadows')
  const far=camera.far
  animate(2,camera,undefined,54)
  const fog=scene.fog.density
  for(const [mode,count,signs,shadows] of [
    ['ultraLow',360,false,false],['low',600,false,true],
    ['mid',1200,true,true],['high',1980,true,true]]){
    animate(2,camera,undefined,54,null,null,effectLevel(mode))
    assert.equal(rain.geometry.drawRange.count,count)
    assert.equal(reflection.visible,signs)
    assert.equal(shade.visible,shadows)
    assert.equal(scene.fog.density,fog)
    assert.equal(camera.far,far)
  }
})

test('rain changes reflected light, moving feet and tyres spray, and overhead cover prevents splashes',()=>{
  const spray=scene.getObjectByName('road-spray')
  const reflection=scene.getObjectByName('wet-sign-reflections').material.uniforms
  const paint=scene.getObjectByName('city-labels').material.color
  const v={x:16,y:0,z:-3,yaw:Math.PI/2,kind:'sedan',hp:180,speed:8}
  const a={x:17,y:0,z:-8.3,yaw:0,hp:70,speed:2}
  const state={vehicles:new Map([['v',v]]),npcs:new Map([['a',a]])}
  camera.position.set(16,1.7,-8)
  animate(0,camera,state,0)
  assert.equal(spray.visible,false)
  const night=paint.r
  animate(2,camera,state,54)
  assert.equal(reflection.clock.value,2)
  assert.equal(reflection.rainfall.value,1)
  assert.ok(spray.visible&&spray.geometry.drawRange.count>32)
  assert.ok(spray.geometry.attributes.position.array.every(Number.isFinite))
  v.speed=0
  animate(2,camera,state,54)
  assert.ok(spray.visible&&spray.geometry.drawRange.count<32)
  a.z=8.35
  animate(2,camera,state,54)
  assert.equal(spray.visible,false)
  animate(2,camera,state,480)
  assert.equal(reflection.skyLight.value,1)
  assert.ok(paint.r<night)
})
