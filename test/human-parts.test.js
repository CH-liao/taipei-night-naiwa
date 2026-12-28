import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster} from 'three'
import {visibleContact} from '../public/impact-surface.js'
import {person} from '../public/people.js'
import {traceActor,weapons} from '../public/rules.js'
import {advanceStride,humanVolumes} from '../public/stance.js'

const dt=1/30,front=new Vector3(0,0,-1)
const actor=()=>({id:'p1',hp:100,x:0,y:0,z:0,yaw:0,pitch:0,action:'idle',age:0,weapon:0})
function pose(m,s,t=0){
  m.position.copy(s)
  m.rotation.y=s.yaw
  m.userData.update(s,t,dt)
  m.updateMatrixWorld(true)
}

test('standing hit zones retain ballistic depths and put effects on the visible ox after yaw',()=>{
  const ballistic={head:1.811305,neck:1.925096,chest:1.832413,belly:1.849074,
    arm:1.919750,thigh:1.871858,shin:1.887233,foot:1.762217}
  for(const yaw of [0,1.7,-2.85]){
    const s={...actor(),yaw},m=person(s)
    pose(m,s)
    for(const [part,x,y] of [['head',0,1.57],['neck',0,1.37],['chest',0,1.22],['belly',0,.94],
      ['arm',.302,1.08],['thigh',.117,.64],['shin',.117,.28],['foot',.117,.09]]){
      const origin=m.localToWorld(new Vector3(x,y,2)),dir=front.clone().applyQuaternion(m.quaternion)
      const first=new Raycaster(origin,dir).intersectObject(m,true)[0]
      const hit=traceActor(origin,dir,s)
      assert.equal(hit.part,part)
      assert.ok(Math.abs(hit.dist-ballistic[part])<.00001,part)
      const p=origin.clone().addScaledVector(dir,hit.dist)
      const surface=visibleContact(m,p,dir)
      assert.ok(surface.distanceTo(first.point)<.001,part)
    }
  }
})

test('exposed barrel is not a target, but an intervening arm stops the ray',()=>{
  const s={...actor(),weapon:6,aim:true},m=person(s)
  pose(m,s)
  const tip=m.userData.barrel(new Vector3()),dir=new Vector3(1,0,0)
  const origin=new Vector3(-2,tip.y,tip.z-.16)
  assert.equal(new Raycaster(origin,dir).intersectObject(m,true)[0].object.parent.name,'held')
  assert.equal(traceActor(origin,dir,s).part,null)
  origin.set(-2,1.24,0)
  assert.equal(traceActor(origin,dir,s).part,'arm')
})

test('snapshot stride follows both fists, knees and shoes while turning, running, crouching, jumping, punching, aiming, reloading and seated',()=>{
  const s=actor(),m=person(s)
  let worst=0
  for(let i=0;i<112;i++){
    const seat=i>=95
    s.yaw+=.053
    s.x+=i<45?.097:0
    s.z+=i<24?.139:0
    s.crouch=i>=28&&i<44
    s.airborne=i>=46&&i<65
    s.vy=s.airborne?6.25-(i-46)*.66:0
    s.weapon=i>=76?5:0
    s.aim=i>=76
    s.pitch=.23*Math.sin(i*.33)
    s.action=seat?'drive':i>=76?'aim':i>=65?'punch':s.airborne?'jump':'walk'
    s.age=i>=65?(i-65)*dt:i*dt
    s.reload=i>=83&&!seat?weapons[5].reload*(95-i)/25:0
    if(seat)Object.assign(s,{seat:i<102?0:1,vehicle:'v3',kind:'sedan',speed:8,steer:.72,braking:.7})
    advanceStride(s,dt)
    const peer=JSON.parse(JSON.stringify(s))
    pose(m,peer,i*dt)
    const parts=humanVolumes(s,false,weapons[s.weapon].reload)
    for(const side of ['left','right'])for(const [joint,region] of [['Fist','arm'],['Knee','shin'],['Foot','foot']]){
      const p=m.worldToLocal(m.getObjectByName(side+joint).getWorldPosition(new Vector3()))
      const error=Math.min(...parts.filter(v=>v.part===region).map(v=>p.distanceTo(v)))
      worst=Math.max(worst,error)
      assert.ok(error<.027,i+' '+side+joint+' '+error)
    }
  }
  assert.ok(worst>0)
})

test('all outfits restore cosmetics when gear breaks, without enlarging the ray volumes',()=>{
  const shared=new Map()
  for(let look=0;look<24;look++){
    const s={...actor(),look},m=person(s),base=humanVolumes(s)
    const head=m.getObjectByName('head'),face=head.children[0].geometry
    for(const band of [4,3,2,1,0]){
      s.helmet=Math.floor(12.5*band)
      s.armor=25*band
      pose(m,s)
      for(const name of ['armor','helmet']){
        const part=m.getObjectByName(name)
        if(!band){assert.equal(part,undefined);continue}
        assert.ok(part.visible&&part.isMesh)
        assert.equal(part.userData.band,band)
        const key=name+band
        if(shared.has(key))assert.equal(part.geometry,shared.get(key))
        else shared.set(key,part.geometry)
      }
      assert.deepEqual(humanVolumes(s),base)
    }
    assert.equal(head.children[0].geometry,face)
  }
  assert.equal(new Set(shared.values()).size,8)
})

test('reactions differ by impact zone and a fallen head follows the incoming world direction',()=>{
  const centres=new Set()
  const s={...actor(),action:'hurt',hit:.27,impact:.93},m=person(s),head=m.getObjectByName('head')
  for(const hitPart of ['head','neck','chest','belly','arm','thigh','shin','foot']){
    s.hitPart=hitPart
    pose(m,s)
    centres.add(head.matrixWorld.elements.map(n=>n.toFixed(3)).join(','))
  }
  assert.equal(centres.size,8)
  Object.assign(s,{hp:0,age:.62,hit:0,action:'dead'})
  for(const yaw of [0,1.2,-2.5])for(const impact of [0,1.57,-1.57,3.14]){
    Object.assign(s,{yaw,impact})
    pose(m,s)
    const p=head.getWorldPosition(new Vector3())
    assert.ok(p.x*Math.sin(impact)+p.z*Math.cos(impact)>.65)
  }
})
