import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { makeFrog } from '../public/frog.js'
import { frogParts, frogPose } from '../public/shape.js'

const roles = ['ped','clerk','dealer','driver','rider','passenger','cop','swat']
const actions = 'idle walk run flee scared hurt dead stand wave tilt chin cheeks belly laugh point stretch cross sit jump trade drive ride exit enter aim shoot reload cover angry'.split(' ')
const seated = action => ['enter','ride','drive'].includes(action) ? 'v1' : null

test('pain closes the eyes and pulls down mouth corners, then releases',()=>{
  const m=makeFrog('clerk')
  const bone=name=>m.children[0].skeleton.getBoneByName(name)
  m.userData.update({action:'hurt',hit:.25},1,0,1)
  assert.ok(bone('lip').scale.y<0&&bone('eye1').scale.y<.05)
  m.userData.update({action:'idle',hit:0},1.5,0,1)
  assert.ok(bone('lip').scale.y>0&&bone('eye1').scale.y>.9)
  m.userData.dispose()
})

test('each costume shares a single skinned mesh across actions and switches detail at distance', () => {
  for (const role of roles) {
    const actor = makeFrog(role)
    const [mesh] = actor.children
    assert.ok(mesh.isSkinnedMesh)
    const far = mesh.geometry
    const close = makeFrog(role)
    for (const action of actions) {
      const state = { action, vehicle: seated(action), age: .92, hit: action === 'hurt' ? .27 : 0 }
      actor.userData.update(state, 1, 0, 2)
      actor.updateMatrixWorld()
      assert.ok(mesh.skeleton.bones.every(b => b.matrixWorld.elements.every(Number.isFinite)), role + ' ' + action)
      if (['idle','dead','drive','ride'].includes(action)) {
        mesh.computeBoundingBox()
        const { min, max } = mesh.boundingBox
        if (action === 'idle') {
          assert.ok(Math.abs(min.y) < .01)
          assert.ok(max.y > 1.53 && max.y < 1.66)
        } else if (action === 'dead') assert.ok(max.y < .85 && min.y > -.03)
        else assert.ok(max.y < 1.36 && min.y > -.26)
      }
    }
    close.userData.update({ action: 'idle' }, 1, 0, 1)
    assert.equal(mesh.geometry, close.children[0].geometry)
    assert.ok(far.index.count < mesh.geometry.index.count / 2)
    actor.userData.dispose()
    close.userData.dispose()
  }
})

test('server volumes track the deformed head, hands and feet, including steering and pointing', () => {
  const actor = makeFrog('ped')
  const [mesh] = actor.children
  for (const action of actions) {
    const state = { action, vehicle: seated(action), age: .32, look: .27, hit: action === 'hurt' ? .25 : 0 }
    actor.userData.update(state, 1, 0, 1)
    actor.updateMatrixWorld()
    const parts = frogParts(state)
    function inside(name, part, point = new Vector3()) {
      const { x, y, z } = mesh.skeleton.getBoneByName(name).localToWorld(point)
      assert.ok(parts.some(b => b.part === part &&
        Math.hypot((x-b.x)/b.rx, (y-b.y)/b.ry, (z-b.z)/b.rz) <= 1), name + ' ' + action)
      return point
    }
    inside('head', 'head', new Vector3(0, 1.534, .05))
    for (const d of [-1, 1]) {
      inside('pupil' + d, 'head', new Vector3(0,0,.019))
      inside('foot' + d, 'leg')
      inside('foot' + d, 'leg', new Vector3(0,-.013,.176))
      inside('index' + d, 'arm', new Vector3(-d * .038, .002, .106))
      const grip = inside('hand' + d, 'arm')
      if (action === 'drive') assert.ok(grip.distanceTo(new Vector3(d * .18, .71, .45)) < .03)
      if (action === 'ride') assert.ok(grip.distanceTo(new Vector3(d * .27, .64, .5)) < .03)
    }
  }
  actor.userData.dispose()
})

test('seated riders and passengers have distinct grips and transition through the door', () => {
  for (const kind of ['bike', 'sedan']) {
    const seated = { kind, vehicle: 'v', action: kind === 'bike' ? 'ride' : 'drive', age: .4 }
    const driver = frogPose({ ...seated, seat: 0 })
    const passenger = frogPose({ ...seated, seat: 1 })
    assert.notDeepEqual(driver.sides[0].palm, passenger.sides[0].palm)
    assert.notDeepEqual(driver.sides[1].foot, passenger.sides[1].foot)
    for (const seat of [0,1]) {
      const enter = age => frogPose({ ...seated, action:'enter', seat, age })
      assert.ok(Math.abs(enter(0).x) > Math.abs(enter(.19).x))
      assert.equal(enter(.38).x, 0)
      assert.ok(frogPose({ action:'exit', age:0, seat }).y < -.14)
      assert.ok(frogPose({ action:'exit', age:.32, seat }).y > -.01)
    }
  }
})
