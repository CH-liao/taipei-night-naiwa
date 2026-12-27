import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../sim.js'
import {busStop,crewTitles,crewTask} from '../public/fleet-crew.js'
import {makeFrog} from '../public/frog.js'
import {frogParts} from '../public/shape.js'
import {delta,indexFrame,unpack,wireNumber} from '../public/sync.js'

const step=1/30
const station=[43,-498]
function visit(w,p,[x,z]){
  Object.assign(p,{x,y:0,z})
  for(let i=0;i<16;i++)w.step(step)
}

test('the eight uniformed professions remain physical, vulnerable and revivable at their jobs',()=>{
  const w=new World(),p=w.add('p1','甲'),seen=new Set()
  for(const location of [[743,326],[463,-737],[-277,692],station]){
    visit(w,p,location)
    const snapshot=w.snapshot()
    for(const actor of snapshot.npcs){
      const {job,id,vehicle,seat,hp}=actor
      if(!Object.hasOwn(crewTitles,job)||seen.has(job))continue
      seen.add(job)
      const n=w.find(id)
      assert.ok(n.role&&hp>0)
      assert.ok(frogParts(n).some(part=>part.part==='head'))
      assert.ok(w.directDamage(n,'head',2,3)>=hp)
      assert.ok(w.directDamage(n,'chest',2,3)>=hp)
      w.hurt(n,1,null,0)
      assert.equal(n.hp,hp-1)
      assert.equal(n.action,'hurt')
      w.hurt(n,hp,null,0)
      assert.equal(n.action,'dead')
      assert.equal(n.vehicle,null)
      assert.ok(!w.vehicles.some(v=>v.seats.includes(id)))
      w.revive(n)
      assert.equal(n.hp,hp)
      assert.equal(n.job,job)
      if(vehicle)assert.equal(w.vehicles.find(v=>v.id===vehicle).seats[seat],id)
    }
  }
  assert.deepEqual([...seen].sort(),Object.keys(crewTitles).sort())
})

test('each uniform shares two detail levels and animated eyes and hands stay in the hit volumes',()=>{
  const uniforms=new Set()
  for(const job of Object.keys(crewTitles)){
    const role=job.endsWith('Driver')?'driver':job==='garageClerk'?'dealer':'ped'
    const a=makeFrog(role,0,job),b=makeFrog(role,0,job)
    const [mesh]=a.children
    assert.equal(a.children.length,1)
    assert.notEqual(mesh.skeleton,b.children[0].skeleton)
    for(const distance of [100,1]){
      for(const action of ['idle','drive','enter','hurt','wave','dead']){
        const s={role,job,action,age:.18,seat:0,vehicle:['drive','enter'].includes(action)?'v1':null,
          speed:6,steer:.38,look:.29,brace:action==='drive'?1:0,hit:action==='hurt'?.24:0}
        for(const m of [a,b])m.userData.update(s,1,0,distance)
        a.updateMatrixWorld(true)
        assert.equal(mesh.geometry,b.children[0].geometry)
        uniforms.add(mesh.geometry)
        const parts=frogParts(s)
        for(const [bone,part] of [['eye1','head'],['hand1','arm'],['hand-1','arm']]){
          const pt=mesh.skeleton.getBoneByName(bone).localToWorld(new Vector3(0,0,.02))
          assert.ok(parts.some(t=>t.part===part&&
            Math.hypot((pt.x-t.x)/t.rx,(pt.y-t.y)/t.ry,(pt.z-t.z)/t.rz)<=1),[job,action,bone].join(' '))
        }
      }
    }
    a.userData.dispose()
    b.userData.dispose()
  }
  assert.equal(uniforms.size,16)
})

test('station bus brakes, opens, boards two real passengers, shuts and exchanges them on its return',()=>{
  const w=new World(),p=w.add('p1','甲')
  assert.ok(!w.vehicles.some(v=>v.id==='vStation'))
  visit(w,p,station)
  const v=w.vehicles.find(v=>v.id==='vStation'),driver=w.find(v.seats[0]),riders=['nShuttle','nShuttle2']
  const client={},copy=x=>JSON.parse(JSON.stringify(x,wireNumber))
  let opening=false,closing=false,boarded=false,prior
  for(let i=0;i<390;i++){
    w.step(step)
    if(v.deploy>0){
      assert.equal(v.speed,0)
      if(v.deploy<1){
        if(v.mode)opening=true
        else closing=true
      }
    }
    if(!boarded&&v.seats[1]){
      assert.equal(v.deploy,1)
      assert.ok(Math.abs(v.x-80)<.35)
      for(const id of riders){
        const n=w.find(id)
        assert.equal(n.action,'enter')
        assert.equal(v.seats[n.seat],id)
      }
      const state=structuredClone(w.snapshot())
      unpack(copy({...state,full:true}),client)
      prior=indexFrame(state)
      boarded=true
    }
  }
  assert.ok(opening&&boarded&&closing)
  assert.ok(v.speed>0)
  assert.equal(v.deploy,0)
  const state=structuredClone(w.snapshot())
  unpack(copy(delta(state,prior,2,true)),client)
  assert.deepEqual(client.vehicles.get(v.id).seats,v.seats)
  for(const id of riders)assert.equal(client.npcs.get(id).vehicle,v.id)
  assert.equal(driver.job,'busDriver')
  assert.equal(w.vehicles.filter(v=>v.id==='vStation').length,1)
  // Resume at the next approach without depending on traffic-light cycles.
  w.time+=25
  Object.assign(v,{x:80,z:-483,yaw:-Math.PI/2,speed:0})
  for(let i=0;i<38;i++){w.time+=step;busStop(v,driver,w.time,step,w)}
  unpack(copy(delta(w.snapshot(),indexFrame(state),38,true)),client)
  assert.deepEqual(client.vehicles.get(v.id).seats,v.seats)
  for(const id of riders){
    assert.equal(client.npcs.get(id).vehicle,null)
    const n=w.find(id)
    assert.equal(n.vehicle,null)
    assert.equal(n.action,'exit')
    assert.equal(n._.path,n._.homePath)
    assert.ok(n.z<v.z)
    assert.ok(!v.seats.includes(id))
  }
})

test('airport, port, industrial and medical work respects line of sight, danger and breaks',()=>{
  for(const [job,kind,intent] of [['pilot','heli','preflight'],['sailor','boat','dock'],
    ['engineer','excavator','inspect'],['medic','ambulance','triage'],['firefighter','firetruck','signal']]){
    const n={job,x:75,y:0,z:-487,hp:100,_:{}}
    const v={kind,x:75,y:0,z:-483,hp:100,speed:0,_:{}}
    const w={time:0,craft:[v],vehicles:[v],alarm:a=>a._.fear=1}
    const action=(a,pose)=>a.action=pose
    v._.asleep=true
    assert.equal(crewTask(w,n,action),false)
    v._.asleep=false
    assert.ok(crewTask(w,n,action))
    assert.equal(n.intent,intent)
    w.time=4
    assert.equal(crewTask(w,n,action),false)
    w.time=6
    assert.equal(crewTask(w,n,action),false)
    w.time=11
    v.speed=7
    assert.ok(crewTask(w,n,action))
    assert.equal(n._.fear,1)
    assert.equal(crewTask(w,n,action),false)
  }
})
