import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../sim.js'
import {makeFrog} from '../public/frog.js'
import {frogParts,frogBuild} from '../public/shape.js'
import {arcades,busStops,marketRows} from '../public/map.js'
import {delta,unpack,groups,stepSeconds as dt} from '../public/sync.js'

const pose=(m,s,d=1,t=1)=>{
  m.userData.update(s,t,0,d)
  m.updateMatrixWorld(true)
}
const bone=(m,key)=>m.children[0].skeleton.getBoneByName(key)
const world=(m,key)=>bone(m,key).getWorldPosition(new Vector3())
function targets(model,s) {
  const parts=frogParts(s)
  for (const [name,part,x,y,z] of [
    ['head','head',0,1.531,.05],['pupil1','head',0,0,.011],['belly','body',0,.69,.422],
    ['hand1','arm',0,0,.045],['hand-1','arm',0,0,.046],['elbow1','arm',0,0,0],
    ['knee-1','leg',0,0,0],['foot1','leg',0,0,.149]
  ]) {
    const p=bone(model,name).localToWorld(new Vector3(x,y,z))
    assert.ok(parts.some(b=>b.part===part&&Math.hypot((p.x-b.x)/b.rx,(p.y-b.y)/b.ry,(p.z-b.z)/b.rz)<=1),
      [s.variant,s.action,s.age,name].join(' '))
  }
}

test('builds, custom grips and gestures use one skinned mesh and matching physical targets at both distances',()=>{
  const actions=['yawn','stock','chat','check','stumble','brake','recover','flee','walk','jog']
  const builds=new Set()
  for(const variant of [0,1,2,3,4,5,12,28,39,49]) {
    const m=makeFrog('ped',variant)
    assert.ok(m.children.length===1&&m.children[0].isSkinnedMesh)
    builds.add(String(frogBuild({role:'ped',variant})))
    for(const d of [1,102])for(const action of actions)for(const age of [.07,.24,.69,.99,1.54]) {
      const s={role:'ped',variant,age,action,hp:100}
      if(action==='walk'||action==='jog'){
        s.carry=variant%2?'drink':'bag'
        s.umbrella=true
      }
      pose(m,s,d,age)
      targets(m,s)
      if(s.carry){
        for(const [key,digit] of [[s.carry,'hand1'],['umbrella','hand-1']]){
          assert.ok(bone(m,key).scale.x>.99)
          assert.ok(world(m,key).distanceTo(world(m,digit))<1e-5)
        }
      }
    }
    pose(m,{role:'ped',variant,action:'yawn',age:.9})
    assert.ok(bone(m,'eye1').scale.y<.08)
    assert.ok(bone(m,'lip').position.y-bone(m,'jaw').position.y>.12)
    pose(m,{role:'ped',variant,action:'dead',hp:0,carry:'drink',umbrella:true,age:.7})
    for(const k of ['bag','umbrella','drink'])assert.ok(bone(m,k).scale.x<.002)
    m.userData.dispose()
  }
  assert.equal(builds.size,6)
  const worker=makeFrog('clerk')
  pose(worker,{action:'stock',age:1})
  assert.ok(bone(worker,'parcel').scale.x>.99)
  assert.ok(world(worker,'hand1').distanceTo(world(worker,'parcel'))<1e-6)
})

test('steering follows the slanted steering rim, passengers look out, adjust headphones and brace',()=>{
  const m=makeFrog('driver'),rider=makeFrog('passenger')
  const base={kind:'taxi',vehicle:'v1',speed:7,age:.9,action:'drive'}
  for(const steer of [-1,-.33,0,.33,1])for(const braking of [0,1]){
    const s={...base,seat:0,role:'driver',steer,braking}
    pose(m,s)
    targets(m,s)
    for(const d of [-1,1]){
      const {x,y,z}=world(m,'hand'+d)
      assert.ok(Math.abs(Math.hypot(x,y-.71,z-.45)-.18)<.001)
      assert.ok(Math.abs((z-.45)-(y-.71)*Math.tan(.361))<.001)
      if(steer)assert.equal(Math.sign(y-.71),-Math.sign(steer*d))
    }
  }
  const q={...base,role:'passenger',seat:1,look:.56}
  pose(rider,q)
  const low=world(rider,'hand1')
  assert.ok(bone(rider,'head').rotation.y>.41)
  pose(rider,{...q,age:2.7})
  assert.ok(world(rider,'hand1').y>low.y+.4)
  const tilt=bone(rider,'torso').rotation.x
  pose(rider,{...q,braking:1,steer:-1})
  assert.ok(bone(rider,'torso').rotation.x>tilt+.08&&bone(rider,'torso').rotation.z<-.08)
  pose(rider,{...q,action:'scared'})
  assert.ok(world(rider,'hand1').y>low.y+.33)
  assert.ok(bone(rider,'lip').position.y-bone(rider,'jaw').position.y>.09)
})

test('a sustained stare moves the pupils before turning the head, bump recovers and alarm settles',()=>{
  const w=new World(),n=w.npcs.find(a=>a.role==='ped'),p=w.add('p','A')
  w.npcs=[n];w.shops=[];w.vehicles=[]
  Object.assign(n,{x:15,y:0,z:-8.5,yaw:0})
  Object.assign(p,{x:17,y:0,z:-8.5,yaw:-Math.PI/2})
  w.step(dt)
  assert.ok(n.gaze>.4&&n.look===0&&n.yaw===0)
  w.step(dt)
  assert.ok(n.look>0&&n.look<n.gaze)
  for(let i=0;i<24;i++)w.step(dt)
  assert.equal(n.intent,'noticed')
  Object.assign(p,{x:15.82,speed:4})
  w.npcStep(n,dt)
  assert.equal(n.action,'stumble')
  p.x=30
  for(let i=0;i<21;i++)w.step(dt)
  assert.notEqual(n.action,'stumble')
  const seen=new Set()
  w.alarm(n,{x:n.x+.4,y:n.y,z:n.z})
  for(let i=0;i<240;i++){
    w.step(dt)
    seen.add(n.action)
  }
  assert.ok(seen.has('flee')&&seen.has('brake')&&seen.has('recover'))
  assert.equal(n._.fear,0)
})

test('friends check the injured, other witnesses pause off-road then move on',()=>{
  const w=new World(),a=w.npcs.find(n=>n._.partner),b=w.find(a._.partner)
  w.npcs=[a,b];w.vehicles=[];w.shops=[]
  w.hurt(b,150,null,0)
  for(let i=0;i<17;i++)w.step(dt)
  assert.ok(a.intent==='care'&&a.action==='check')
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1)
  const r=new World(),car=r.vehicles[0]
  const viewers=r.npcs.filter(o=>o.role==='ped').slice(0,3)
  r.npcs=viewers;r.shops=[];r.vehicles=[car]
  viewers.forEach((n,i)=>Object.assign(n,{x:15+i*1.3,y:0,z:-8.5,yaw:0}))
  Object.assign(car,{x:16,y:0,z:-4,speed:0,hp:0,respawn:16})
  for(let i=0;i<5;i++)r.step(dt)
  const watchers=()=>viewers.filter(n=>n.intent==='watch')
  assert.equal(watchers().length,1)
  assert.ok(watchers()[0].z<-7)
  for(let i=0;i<10;i++)r.step(dt)
  car.hp=200
  for(let i=0;i<70;i++)r.step(dt)
  assert.equal(watchers().length,0)
})

test('one continuous city run synchronizes delivery, shopping, cab stop, shelter and street gestures to two peers',()=>{
  const w=new World(),peers=[{},{}],seen=new Set(),idleCab=w.vehicles.find(v=>v.kind==='taxi'&&v._.path&&!v.seats[1])
  const roofs=[...arcades.map(a=>a.canopy),...busStops.map(b=>b.roof),...marketRows.map(m=>m.roof)]
  let prior,seconds=0,resumed=false,under=false
  for(let frame=0;frame<1240;frame++){
    w.step(dt)
    if(idleCab._.reason==='hail'&&Math.abs(idleCab.speed)<.2)seconds+=dt
    if(seconds>2&&idleCab.speed>3)resumed=true
    for(const n of w.npcs){
      seen.add(n.action);seen.add(n.intent)
      if(n.carry)seen.add(n.carry)
      if(n.umbrella)seen.add('umbrella')
      if(n.job==='courier'&&n.carry==='bag')seen.add('delivery')
      if(n.intent==='rain' && !n.speed && !n.umbrella && roofs.some(q=>Math.abs(n.x-q.x)<q.w/2&&Math.abs(n.z-q.z)<q.d/2))under=true
    }
    if(frame%2)continue
    const packet=w.snapshot(),data=JSON.stringify({...delta(packet,prior),full:!prior})
    prior=Object.fromEntries(groups.map(g=>[g,new Map(packet[g].map(a=>[a.id,a]))]))
    for(const peer of peers){
      unpack(JSON.parse(data),peer)
      for(const n of w.npcs)for(const key of ['hp','action','gaze','look','carry','umbrella','job','brace','intent'])
        assert.equal(peer.npcs.get(n.id)[key],n[key])
    }
  }
  assert.ok(under&&seconds>2.6&&resumed)
  for(const key of ['collect','delivery','drink','stock','chat','rain','umbrella','yawn','hail','queue','trade'])
    assert.ok(seen.has(key),key)
})
