import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { makeFrog } from '../public/frog.js'
import { frogParts, frogPose } from '../public/shape.js'

const roles = ['ped','clerk','dealer','driver','rider','passenger','cop','swat','vendor']
const actions = ('idle walk run flee scared hurt dead stand wave tilt chin cheeks belly laugh point stretch cross sit jump ' +
  'trade drive ride exit enter aim shoot reload cover angry surprise back sidestep jog brake punch warn register cheer chair').split(' ')
const seated = action => ['enter','ride','drive'].includes(action) ? 'v1' : null

test('all professions and future quest roles keep the same milk-frog skeleton and physical targets at both detail levels',()=>{
  const jobs = [...roles.map(role=>[role,0]), ['ped',12], ['ped',24], ['ped',36]]
  const standard = makeFrog('ped')
  const reference = standard.children[0].skeleton.bones.map(b=>b.name)
  for (const distance of [2,100]) {
    const costumes = new Set()
    for (const [role,variant] of [...jobs, ['quest',0], ['enemy',0]]) {
      const model=makeFrog(role,variant), [mesh]=model.children
      assert.equal(model.children.length,1)
      assert.deepEqual(mesh.skeleton.bones.map(b=>b.name),reference)
      for (const action of ['idle','walk','enter','drive','ride','exit','hurt','dead','stand']) {
        const state={role,variant,action,vehicle:seated(action),age:.21,seat:role==='passenger'?1:0,
          hit:action==='hurt'?.17:0,brace:action==='drive'?1:0,look:.32}
        model.userData.update(state,1,0,distance)
        model.updateMatrixWorld()
        const targets=frogParts(state)
        for (const [name,type,point] of [
          ['head','head',[0,1.476,.09]],['eye1','head',[0,0,.019]],['belly','body',[0,.69,.421]],
          ['hand1','arm',[0,0,.021]],['hand-1','arm',[0,0,.021]],['foot1','leg',[0,0,.096]]
        ]){
          const p=mesh.skeleton.getBoneByName(name).localToWorld(new Vector3(...point))
          assert.ok(targets.some(b=>b.part===type && Math.hypot((p.x-b.x)/b.rx,(p.y-b.y)/b.ry,(p.z-b.z)/b.rz)<=1),
            [role,variant,distance,action,name].join(' '))
        }
      }
      if (role==='quest'||role==='enemy') assert.ok(costumes.has(mesh.geometry))
      else costumes.add(mesh.geometry)
      model.userData.dispose()
    }
    assert.equal(costumes.size,jobs.length)
  }
  standard.userData.dispose()
})

test('an emergency stop lifts the passenger hands and inclines the driver without losing either steering grip',()=>{
  for(const seat of [0,1]){
    const state={role:seat?'passenger':'driver',action:'drive',age:1,seat,vehicle:'v1'}
    const relaxed=frogPose(state), braced=frogPose({...state,brace:1})
    assert.ok(braced.lean>relaxed.lean+.1)
    assert.equal(braced.surprise,1)
    for(const [i,part] of braced.sides.entries()){
      if(seat)assert.ok(part.palm[1]>relaxed.sides[i].palm[1]+.35)
      else {
        const mesh=makeFrog(state.role)
        mesh.userData.update({...state,brace:1},1,0,2)
        mesh.updateMatrixWorld()
        const hand=mesh.children[0].skeleton.getBoneByName('hand'+part.side).getWorldPosition(new Vector3())
        assert.ok(hand.distanceTo(new Vector3(.18*part.side,.71,.45)) < .03)
        mesh.userData.dispose()
      }
    }
  }
})

test('frog recoils along incoming force from the front, back and side',()=>{
  for(const impact of [0,Math.PI,Math.PI/2,-Math.PI/2]){
    const s={action:'hurt',yaw:.4,impact:.4+impact}
    const a=frogPose(s),b=frogPose({...s,hit:.25})
    assert.ok((b.lean-a.lean)*Math.cos(impact)-(b.tilt-a.tilt)*Math.sin(impact)>.24)
  }
})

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
  for (const action of actions) for (let i = 0; i <= 15; i++) {
    const age = i / 15, seat = seated(action) ? i%2 : -1
    const state = { action, vehicle: seated(action), age, seat, look: .55 * Math.sin(age*5),
      steer: Math.cos(age*4), variant:i, hit: action === 'hurt' ? .36 * (1-age) : 0, impact:Math.PI/2 }
    actor.userData.update(state, age, 0, 1)
    actor.updateMatrixWorld()
    const parts = frogParts(state)
    function inside(name, part, point = new Vector3()) {
      const { x, y, z } = mesh.skeleton.getBoneByName(name).localToWorld(point)
      assert.ok(parts.some(b => b.part === part &&
        Math.hypot((x-b.x)/b.rx, (y-b.y)/b.ry, (z-b.z)/b.rz) <= 1), name + ' ' + action + ' ' + age)
      return point
    }
    inside('head', 'head', new Vector3(0, 1.534, .05))
    inside('belly', 'body', new Vector3(0, .68, .432))
    for (const d of [-1, 1]) {
      inside('pupil' + d, 'head', new Vector3(0,0,.019))
      inside('knee' + d, 'leg')
      inside('foot' + d, 'leg')
      inside('foot' + d, 'leg', new Vector3(0,-.013,.176))
      inside('thumb' + d, 'arm', new Vector3(-d * .059, .024, .067))
      inside('index' + d, 'arm', new Vector3(-d * .038, .002, .106))
      inside('middle' + d, 'arm', new Vector3(0, .002, .106))
      inside('ring' + d, 'arm', new Vector3(d * .038, .002, .106))
      const grip = inside('hand' + d, 'arm')
      if (action === 'drive' && seat === 0) assert.ok(grip.distanceTo(new Vector3(d * .18, .71, .45)) < .03)
      if (action === 'ride' && seat === 0) assert.ok(grip.distanceTo(new Vector3(d * .27, .64, .5)) < .03)
    }
  }
  actor.userData.dispose()
})

test('rest, gaze, cheek rests, laughter, pointing, alarm, anger and hurt drive separate channels', () => {
  const actor = makeFrog('ped')
  const b = name => actor.children[0].skeleton.getBoneByName(name)
  function pose(action, more = {}, t = 1) {
    actor.userData.update({ action, age:.4, ...more }, t, 0, 1)
    actor.updateMatrixWorld()
  }
  pose('idle')
  const eye = b('eye1').scale.y, pupil = b('pupil1').position.x
  assert.ok(eye > .95 && b('lip').scale.y > 0)
  pose('idle', {}, 2 * Math.PI / 1.82)
  assert.ok(b('eye1').scale.y < .01)
  pose('tilt', {look:.5})
  assert.ok(b('head').rotation.z > .2 && b('torso').rotation.z > .1 && b('pupil1').position.x > pupil)
  assert.ok(b('lip').scale.y > 1)
  pose('chin')
  assert.ok(b('hand1').position.y > 1.1 && b('hand-1').position.y < .8)
  pose('cheeks')
  assert.ok(b('hand1').position.y > 1.1 && b('hand-1').position.y > 1.1)
  pose('laugh')
  assert.ok(b('eye1').scale.y < .01 && b('teeth').scale.x > .8 && b('torso').rotation.x < 0)
  assert.ok(b('lip').position.y - b('jaw').position.y > .12)
  pose('point')
  assert.ok(b('torso').rotation.x > 0 && b('index-1').scale.z > 2 && b('middle-1').rotation.x > .5)
  pose('surprise')
  const wide = b('eye1').scale.y
  assert.ok(wide > 1.2 && b('lip').position.y - b('jaw').position.y > .1)
  pose('scared')
  assert.ok(b('eye1').scale.y > eye && b('eye1').scale.y < wide && b('hand1').position.y > 1.2)
  pose('angry')
  assert.ok(b('eye1').scale.y < eye && b('lip').scale.y < 0 && b('torso').rotation.x > 0)
  pose('hurt', {hit:.25, impact:Math.PI/2})
  assert.ok(b('torso').rotation.z < -.2 && b('eye1').scale.y < .1)
  pose('idle')
  assert.ok(b('eye1').scale.y > .95 && b('lip').scale.y > 0 && b('index-1').scale.z === 1)
  actor.userData.dispose()
})

test('grips stay attached while turning, using the till, handing over a parcel or reloading', () => {
  for (const role of ['clerk', 'dealer', 'cop', 'swat']) {
    const m = makeFrog(role)
    const bone = name => m.children[0].skeleton.getBoneByName(name)
    function pose(action, age) {
      m.userData.update({ action, age }, 1, 0, 1)
      m.updateMatrixWorld()
    }
    if (role === 'clerk' || role === 'dealer') {
      pose('register', Math.PI/22)
      const finger = bone('index1').localToWorld(new Vector3(-.038,.002,.106))
      assert.ok(Math.abs(finger.y - .878) < .032 && Math.abs(finger.z-.69) < .11)
      pose('trade', .12)
      assert.ok(bone('parcel').scale.x < .01)
      pose('trade', 1.04)
      assert.ok(bone('parcel').scale.x > .98)
      assert.ok(bone('parcel').position.distanceTo(bone('hand1').position) < .01)
      assert.ok(bone('parcel').getWorldPosition(new Vector3()).z > .8)
    } else {
      for (const action of ['aim','shoot','reload']) {
        pose(action, .15)
        assert.ok(bone('tool').position.distanceTo(bone('hand-1').position) < .04)
        assert.ok(bone('index-1').rotation.x > .8)
      }
    }
    m.userData.dispose()
  }
})

test('bench seat, fall, recovery, jumps and footsteps respect ground height', () => {
  const actor = makeFrog('ped')
  const [mesh] = actor.children
  for (const action of ['chair','dead','stand','jump','walk','jog','flee']) for (let i = 0; i <= 24; i++) {
    actor.userData.update({action, age:i/30}, i/30, 0, 1)
    actor.updateMatrixWorld()
    mesh.computeBoundingBox()
    const floor = mesh.boundingBox.min.y + (action === 'chair' ? .42 : 0)
    assert.ok(floor >= -.005, action + ' frame ' + i + ' at ' + floor)
    if (action === 'chair' || action === 'walk') assert.ok(floor < .01)
    if (action === 'jump' && i === 7) assert.ok(floor > .25)
    if (action === 'jump' && i === 18) assert.ok(floor < .01)
  }
  const office = makeFrog('ped', 12)
  office.userData.update({action:'walk', age:1}, 1, 0, 1)
  assert.notEqual(office.children[0].geometry, mesh.geometry)
  office.userData.dispose()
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
