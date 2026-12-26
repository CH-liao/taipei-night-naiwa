import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { makeFrog } from '../public/frog.js'
import { frogParts } from '../public/shape.js'

const roles = ['ped','clerk','dealer','driver','rider','passenger','cop','swat']
const actions = 'idle walk run flee scared hurt dead stand wave tilt chin cheeks belly laugh point stretch cross sit jump trade drive ride exit enter aim shoot reload cover angry'.split(' ')
const seated = action => ['enter','ride','drive'].includes(action) ? 'v1' : null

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
    inside('head', 'head', new Vector3(0, 1.313, .05))
    for (const d of [-1, 1]) {
      inside('foot' + d, 'leg')
      const grip = inside('hand' + d, 'arm')
      if (action === 'drive') assert.ok(grip.distanceTo(new Vector3(d * .18, .71, .45)) < .03)
      if (action === 'ride') assert.ok(grip.distanceTo(new Vector3(d * .27, .64, .5)) < .03)
    }
    if (action === 'point') inside('index-1', 'arm', new Vector3(.038, 0, .091))
  }
  actor.userData.dispose()
})
