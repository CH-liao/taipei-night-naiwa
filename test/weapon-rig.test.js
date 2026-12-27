import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector2,Vector3,Raycaster,Triangle,PerspectiveCamera} from 'three'
import {weapons,isGun,isThrowable,categoryOf} from '../public/arsenal.js'
import {advanceStride,heldClip,humanVolumes,supportPoint,drawTime,drawClock,barrelLengths} from '../public/stance.js'
import {objectModel,person} from '../public/people.js'
import {firstPersonKit} from '../public/first-person.js'
import {followCamera} from '../public/camera.js'
import {projectileModel} from '../public/weapon-model.js'

const gunIds=[...weapons.keys()].filter(isGun),dt=1/60
const at=(m,key)=>m.getObjectByName(key).getWorldPosition(new Vector3())
const state=weapon=>({weapon,id:'p1',x:0,y:0,z:127,yaw:0,pitch:0,hp:100,speed:0,action:'idle',age:1,loaded:true})
function frame(m,s,i){
  m.position.copy(s);m.rotation.y=s.yaw
  m.userData.update({...s},i*dt,dt)
  m.updateMatrixWorld(true)
  return m.getObjectByName('held')
}

// Use actual indexed triangles instead of an enclosing box which may contain
// substantial air between a trigger guard, fore-end and stock.
function surfaceDistance(tool,point){
  const triangle=new Triangle(),closest=new Vector3(),local=new Vector3()
  let d=Infinity
  tool.traverseVisible(child=>{
    if(!child.isMesh)return
    const {index,attributes:{position}}=child.geometry
    child.worldToLocal(local.copy(point))
    for(let i=0;i<index.count;i+=3){
      triangle.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2))
      d=Math.min(d,triangle.closestPointToPoint(local,closest).distanceTo(local))
    }
  })
  return d
}

test('all 24 armament states are distinct and reuse the same original rigid buffers',t=>{
  const buffers=new Set(),signatures=new Set()
  let triangles=0
  for(const k of weapons.keys()){
    const model=objectModel(k)
    if(!k){assert.equal(model.children.length,0);continue} // bare hands
    assert.equal(model.children.length,1)
    const g=model.children[0].geometry
    assert.equal(g,objectModel(k).children[0].geometry)
    assert.ok(g.index.count>0&&g.attributes.position.array.every(Number.isFinite))
    g.computeBoundingBox()
    buffers.add(g)
    signatures.add(g.index.count+':'+g.boundingBox.getSize(new Vector3()).toArray().join(','))
    triangles+=g.index.count/3
  }
  assert.equal(buffers.size,23)
  assert.equal(signatures.size,23)
  t.diagnostic(JSON.stringify({weapons:weapons.length,rigidBuffers:buffers.size,triangles}))
})

test('shared two-arm IK, feed contact, barrel, draw and centre ray across all firearms',t=>{
  const ray=new Raycaster(),axis=new Vector2()
  let grip=0,clipGap=0,nearest=0,bones=0,wall=0,frames=0,centreHits=0
  for(const weapon of gunIds){
    const s=state(weapon),m=person(s),kit=firstPersonKit()
    for(let i=0;i<260;i++){
      const moving=i>0&&i<62
      s.speed=moving?i<27?7.5:4.5:0
      s.x+=dt*s.speed*(i>=27?.707:0);s.z+=dt*s.speed*(i>=27?.707:1)
      s.aim=i>25&&i<96
      s.pitch=Math.sin(i*.05)
      s.age=i>=170?(i%17)/60:1
      s.reload=i>=104&&i<165?(165-i)/61*weapons[weapon].reload:0
      s.action=s.reload?'reload':i>=170&&i<232?'shoot':moving?'walk':'idle'
      s.crouch=i>112&&i<181
      s.airborne=i>=52&&i<92
      s.vy=s.airborne?6.5-(i-52)*19*dt:0
      s.muzzleGap=i>=232?.3:Infinity
      s.spin=weapon===19?Math.min(1,i/27):0
      if(i===259)s.pitch=0
      advanceStride(s,dt)
      const tool=frame(m,s,i),clip=heldClip(s),contact=supportPoint(clip)
      const a=at(m,'leftFist'),b=at(m,'rightFist')
      const target=new Vector3(contact.x,contact.y,contact.z)
      grip=Math.max(grip,tool.worldToLocal(a.clone()).length(),tool.worldToLocal(b.clone()).distanceTo(target))
      if(clip.reach>.999)clipGap=Math.max(clipGap,b.distanceTo(at(m,'magazine')))
      if(!i||i===134){
        nearest=Math.max(nearest,surfaceDistance(tool,a),surfaceDistance(tool,b))
      }
      const regions=humanVolumes(s,false).filter(v=>v.part==='arm')
      for(const fist of [a,b]){
        const local=m.worldToLocal(fist)
        bones=Math.max(bones,Math.min(...regions.map(v=>local.distanceTo(v))))
      }
      if(i===259)wall=Math.max(wall,m.userData.barrel(new Vector3()).z-m.position.z)
      const fp=kit.update(s,i*dt,dt,i%2?.58:1280/720)
      kit.scene.updateMatrixWorld()
      assert.ok(fp.tool.worldToLocal(fp.left.hand.position.clone()).distanceTo(target)<1e-6)
      assert.deepEqual(fp.clip.position,tool.getObjectByName('magazine').position)
      ray.setFromCamera(axis,kit.camera)
      if(ray.intersectObjects(kit.scene.children,true).some(h=>h.object.visible))centreHits++
      frames++
    }
  }
  t.diagnostic(JSON.stringify({guns:gunIds.length,frames,centreHits,grip,clipGap,nearest,bones,wall}))
  assert.equal(centreHits,0)
  assert.ok(grip<.0001&&clipGap<.065)
  assert.ok(nearest<.055&&bones<.028)
  assert.ok(wall<.3)
})

test('near lens keeps the centre ray open at peak aimed recoil, flash, reload, strikes and throws',t=>{
  const ray=new Raycaster(),centre=new Vector2()
  let count=0,hits=0
  for(const k of weapons.keys()){
    const kit=firstPersonKit(),s=state(k)
    s.aim=true
    for(let i=0;i<360;i++){
      const aspect=[.58,1,1280/720][Math.floor(i/120)],phase=i%120
      s.age=(phase%20)*dt
      s.speed=phase>85?7.5:0
      s.action=isGun(k)?phase<40?'shoot':phase<80?'reload':'idle':
        isThrowable(k)?phase<60?'prime':'throw':phase<60?'punch':'heavy'
      s.primed=s.action==='prime'
      s.reload=s.action==='reload'?weapons[k].reload*(80-phase)/40:0
      const flash=s.action==='shoot'&&!s.age?{weapon:k}:null
      kit.update(s,i*dt,dt,aspect,flash)
      kit.scene.updateMatrixWorld()
      ray.setFromCamera(centre,kit.camera)
      if(ray.intersectObjects(kit.scene.children,true).some(h=>h.object.visible&&h.object.parent.visible))hits++
      count++
    }
  }
  t.diagnostic(JSON.stringify({count,hits}))
  assert.equal(hits,0)
})

test('both shoulders clear the visible helmet, sling, holster and held meshes at minimum distance',t=>{
  const ray=new Raycaster(),axis=new Vector2(),cars=new Map()
  let frames=0,hidden=0
  for(const weapon of weapons.keys())for(const shoulder of [-1,1])
  for(const action of ['jump','crouch','aim','reload','stand']){
    const s={...state(weapon),helmet:50,armor:100,yaw:Math.PI,pitch:-.09,spin:weapon===19?1:0,
      sling:weapon===17?19:17,holster:12}
    const m=person(s),camera=new PerspectiveCamera(60,1825/1066,.035,330),follow=followCamera(camera)
    const v={settings:{distance:.65,shoulder},yaw:s.yaw,pitch:s.pitch}
    for(let i=-12;i<34;i++){
      const time=Math.max(0,i*dt)
      s.aim=v.aim=i>=0&&action==='aim'
      s.crouch=action==='crouch'&&i>=0
      s.airborne=action==='jump'&&i>=0
      s.y=s.airborne?6.5*time-9.5*time*time:0
      s.vy=s.airborne?6.5-19*time:0
      s.reload=action==='reload'&&i>=0?(34-i)/34*weapons[weapon].reload:0
      s.action=i>=0&&i<7&&isGun(weapon)&&!s.reload?'shoot':'idle'
      s.age=time
      frame(m,s,i+12)
      const rig=follow(s,s,v,cars,dt)
      camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      if(i<0)continue
      frames++
      // The camera deliberately suppresses the avatar when it reaches
      // the near plane. Report those frames separately from raw ray tests.
      if(rig.hideSelf){hidden++;continue}
      ray.setFromCamera(axis,camera)
      const hit=ray.intersectObject(m,true).find(h=>{
        for(let o=h.object;o;o=o.parent)if(!o.visible)return false
        return true
      })
      assert.ok(!hit,[weapon,action,shoulder,i,hit?.object.name].join(' '))
    }
  }
  assert.equal(frames,8160)
  assert.ok(frames-hidden>6700)
  t.diagnostic(JSON.stringify({frames,hidden,visibleRays:frames-hidden,shoulders:2,distance:.65}))
})

test('rotating barrels accelerate, keep phase through reduced spin and glow only on the hot instance',()=>{
  const a=objectModel(19,true),b=objectModel(19,true)
  const barrels=a.getObjectByName('barrelCluster'),cold=b.getObjectByName('barrelCluster')
  assert.equal(barrels.geometry,cold.geometry)
  const step=(spin,heat)=>{
    const s={...state(19),spin,heat}
    a.userData.animate(s,heldClip(s),dt)
    return barrels.rotation.z
  }
  const first=step(.25,0),second=step(.5,.12),full=step(1,.45),slow=step(.25,1)
  const tip=a.userData.tip(new Vector3())
  assert.ok(Math.abs(Math.hypot(tip.x,tip.y-.104)-.071)<1e-6&&tip.y>.16)
  assert.ok(first>0&&Math.abs(second-3*first)<1e-6&&Math.abs(full-7*first)<1e-6)
  assert.ok(Math.abs(slow-8*first)<1e-6)
  assert.notEqual(barrels.material,cold.material)
  assert.equal(step(0,0),slow)
  assert.equal(barrels.material,cold.material)
})

test('long muzzle stays above the floor when crouching and below a front wall during continuous approach',t=>{
  let floor=Infinity,wall=Infinity,frames=0
  for(const weapon of gunIds)for(const pitch of [0,-1.14]){
    const s={...state(weapon),pitch,aim:true,crouch:true},m=person(s)
    for(let i=0;i<64;i++){
      s.muzzleGap=.32+(63-i)*.024
      frame(m,s,i)
      const tip=m.worldToLocal(m.userData.barrel(new Vector3()))
      floor=Math.min(floor,tip.y)
      wall=Math.min(wall,s.muzzleGap-tip.z)
      frames++
    }
  }
  t.diagnostic(JSON.stringify({frames,floor,wall}))
  assert.ok(floor>.04&&wall>0)
})

test('delayed draw snapshots continue at render frequency without rewinds and a live round takes precedence',()=>{
  const s={...state(0),aim:true},sample=drawClock()
  assert.equal(sample(s,0),0)
  s.weapon=17
  s.stride=Array(11).fill(0)
  s.stride[9]=drawTime[17]*1000
  assert.equal(sample(s,1),1)
  let previous=1
  for(let i=1;i<43;i++){
    const value=sample(s,1+i/120)
    assert.ok(value<previous)
    previous=value
  }
  assert.equal(sample(s,1.4),0)
  s.weapon=6
  s.stride[9]=drawTime[6]*1000
  assert.equal(sample(s,1.41),1)
  s.action='shoot';s.age=0
  assert.equal(sample(s,1.42),0)
  s.action='idle'
  assert.equal(sample(s,1.51),0)
})

test('launcher round appears on loading, leaves on firing and follows replicated empty state',()=>{
  const held=objectModel(20,true),rocket=held.getObjectByName('magazine')
  const step=(data)=>{
    const s={weapon:20,...data}
    held.userData.animate(s,heldClip(s),dt)
    return rocket.visible
  }
  assert.ok(step({loaded:true}))
  assert.ok(!step({loaded:false,inventory:{20:{ammo:1}}}))
  assert.ok(!step({inventory:{20:{ammo:0}}}))
  assert.ok(!step({loaded:false,reload:weapons[20].reload*.965}))
  assert.ok(step({loaded:false,reload:weapons[20].reload*.5}))
  assert.ok(rocket.rotation.x>.7&&rocket.position.y<-.16)
  assert.ok(step({loaded:true}))
  assert.equal(rocket.rotation.x,0)
  for(const k of [20,21,22,23]){
    const model=projectileModel(k)
    const a=model.children[0]
    if(isThrowable(k))assert.equal(a.geometry,objectModel(k).children[0].geometry)
    model.userData.update({fuse:weapons[k].fuse-.3,vx:4,vy:3,vz:1})
    assert.ok(a.rotation.toArray().slice(0,3).every(Number.isFinite))
    assert.ok(a.quaternion.angleTo(model.quaternion)>.05)
  }
})

test('120 fast weapon swaps reuse the articulated instances, clear interrupted reloads and hide stored weapons in seats',()=>{
  const s=state(2),m=person(s),kit=firstPersonKit(),models=new Map(),fps=new Map()
  for(let i=0;i<120;i++){
    s.weapon=i%24
    s.reload=i%2&&isGun(s.weapon)?weapons[s.weapon].reload*.54:0
    s.sling=i%2?19:5;s.holster=11
    const held=frame(m,s,i),view=kit.update(s,i*dt,dt,1.6)
    if(models.has(s.weapon)){
      assert.equal(models.get(s.weapon),held)
      assert.equal(fps.get(s.weapon),view.tool)
    }
    models.set(s.weapon,held);fps.set(s.weapon,view.tool)
    assert.equal(m.getObjectByName('sling').visible,s.sling!==s.weapon)
    assert.equal(m.getObjectByName('holster').visible,s.holster!==s.weapon)
    assert.ok(held.matrixWorld.elements.every(Number.isFinite))
  }
  for(const off of [{vehicle:'v1',seat:0},{swimming:true},{parachute:true},{hp:0}]){
    assert.ok(!frame(m,{...s,...off},125).visible)
    assert.ok(!m.getObjectByName('holster').visible&&!m.getObjectByName('sling').visible)
  }
  for(const weapon of gunIds){
    const pose={...state(weapon),action:'idle'},lens=firstPersonKit()
    const rig=person(pose)
    frame(rig,pose,0)
    const tip=rig.userData.barrel(new Vector3()),y=lens.update(pose,0,dt,1.5).tool.position.y
    pose.stowing=.87
    frame(rig,pose,8)
    assert.ok(rig.userData.barrel(new Vector3()).y<tip.y-.18)
    assert.ok(lens.update(pose,8*dt,dt,1.5).tool.position.y<y-.1)
    pose.stowing=0
    frame(rig,pose,30)
    assert.ok(tip.distanceTo(rig.userData.barrel(new Vector3()))<.001)
    assert.ok(drawTime[weapon]>0&&barrelLengths[weapon]>0&&categoryOf(weapon)>0)
  }
})
