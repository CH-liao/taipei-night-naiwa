import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { accounts } from '../profiles.js'
import { stepSupplies } from '../supply-system.js'
import { supplyById, supplyPoints, supplyTypes, validSupplySite, closePoints } from '../public/supply-points.js'
import { canReachSupply } from '../public/supply-access.js'
import { stepSeconds as dt, delta, unpack, indexFrame } from '../public/sync.js'
import { ammoCapacity, moveBody, useTarget, weapons } from '../public/rules.js'
import { supportHeight } from '../public/locomotion.js'
import { districts } from '../public/world-regions.js'
import { supplyView } from '../public/supply-view.js'
import * as T from 'three'

function fixture(type) {
  const w=new World(),p=w.add('one','甲')
  const q=supplyPoints.find(q=>q.type===type&&q.y===0&&q!==p._.lastSupply)
  Object.assign(p,{x:q.x,y:q.y,z:q.z})
  return {w,p,q}
}
const claims=w=>w.events.filter(e=>e.type==='supply')

test('All supply sites have unique ids, a walkable floor, vehicle clearance and a spatial index entry',()=>{
  assert.ok(supplyPoints.length>=1000)
  assert.equal(supplyById.size,supplyPoints.length)
  const w=new World()
  for(const p of supplyPoints){
    assert.ok(validSupplySite(p),p.id)
    assert.ok(moveBody({...p},0,0,.34,1.83),p.id)
    assert.ok(Math.abs(supportHeight(p)-p.y)<.01,p.id)
    assert.ok(canReachSupply({...p,hp:100},p,w),p.id)
    assert.ok(!w.items.some(i=>i.weapon&&Math.hypot(p.x-i.x,p.z-i.z)<1),p.id)
    for(const s of [-1,1])assert.ok(closePoints(p.x+s*1.5,p.z).includes(p),p.id)
  }
  for(const {name} of districts)for(const field of ['hp','armor'])
    assert.ok(supplyPoints.some(p=>p.region===name&&p.field===field),name+' '+field)
  for(const tag of ['shop','lobby','hospital','roof','parking','park','bridge','industry','airport','port','mountain'])
    assert.ok(supplyPoints.some(q=>q.tag===tag),tag)
  assert.ok(!validSupplySite({x:-145,z:230,y:0}))
  assert.ok(!validSupplySite({x:16,z:-13.65,y:0}))
  assert.ok(!validSupplySite({x:20,z:-5.28,y:0}))
  assert.ok(!validSupplySite({x:0,z:0,y:13}))
})

for(const [type,amount,seconds] of [
  ['patch',25,8],['case',50,15],['aid',100,30],['plate',25,10],['vest',50,15],['suit',100,30],['helmet',50,20]
])test(type+' · capped restoration, no consumption at full, exact respawn, no repeat while standing',()=>{
  const {w,p,q}=fixture(type)
  const key=q.field,cap=key==='helmet'?50:100
  p[key]=cap
  stepSupplies(w)
  assert.equal(w.supplyTimers.size,0)
  p[key]=key==='hp'?1:0
  const initial=p[key]
  stepSupplies(w)
  assert.equal(p[key],Math.min(cap,initial+amount))
  assert.equal(claims(w)[0].amount,p[key]-initial)
  assert.equal(w.supplyTimers.get(q.id).nextAt,seconds)
  p[key]=cap-10
  w.time=seconds-dt
  stepSupplies(w)
  assert.ok(w.supplyTimers.has(q.id))
  w.time+=dt
  stepSupplies(w)
  assert.ok(!w.supplyTimers.has(q.id))
  assert.equal(p[key],cap-10)
  p.x+=2.2
  stepSupplies(w)
  p.x-=2.2
  stepSupplies(w)
  assert.equal(p[key],cap)
  assert.deepEqual(claims(w).map(e=>e.amount),[Math.min(cap-initial,amount),10])
})

test('No award through shop glass, a counter, a different floor, a vehicle, or invalid state',()=>{
  const {w,p,q}=fixture('patch')
  for(const [from,to] of [
    [[16,0,-14.35],[16,0,-12.97]],
    [[19.98,0,-15.2],[21.4,0,-15.2]],
    [[-75,0,20],[-75,5.6,20]],
    [[-448,8,0],[-448,0,0]]
  ]){
    const [x,y,z]=from
    assert.equal(canReachSupply({hp:80,x,y,z},{x:to[0],y:to[1],z:to[2]},w),false)
  }
  p.hp=80
  for(const change of [{vehicle:'x'},{swimming:true},{parachute:true},{waitingSpawn:true},
    {respawn:1},{hp:0},{bail:1},{x:q.x+1.51},{y:q.y+.6},{airborne:true,y:q.y+1.4}]){
    assert.equal(canReachSupply({...p,...change},q,w),false)
  }
  const car={x:q.x,y:q.y,z:q.z,kind:'sedan',yaw:0}
  w.vehicles.push(car)
  stepSupplies(w)
  assert.equal(w.supplyTimers.size,0)
  w.vehicles.pop()
  stepSupplies(w)
  assert.equal(p.hp,100)
  assert.equal(claims(w)[0].amount,20)
  w.vehicles.push(car)
  w.time=q.seconds
  stepSupplies(w)
  assert.equal(w.supplyTimers.get(q.id).nextAt,q.seconds+1)
  w.vehicles.pop()
  w.time++
  stepSupplies(w)
  assert.equal(w.supplyTimers.size,0)
})

for(const [name,input] of Object.entries({walk:{x:1},sprint:{x:1,sprint:true},
  crouch:{x:1,crouch:true},jump:{x:1,jump:true},strafe:{x:1,yaw:0},
  reverse:{x:1,yaw:-Math.PI/2},aim:{x:1,aim:true},fire:{x:1,fire:true},reload:{x:1}})){
  test('Walk over a medkit during '+name+' without cancelling the action',()=>{
    const {w,p,q}=fixture('patch')
    w.npcs=[];w.shops=[];w.vehicles=[]
    Object.assign(p,{x:q.x-2,hp:80,weapon:2})
    if(name==='reload'){p.inventory[2].ammo=2;w.act(p.id,'reload')}
    w.input(p.id,input)
    for(let i=0;i<15&&p.hp<100;i++)w.step(dt)
    assert.equal(p.hp,100)
    assert.equal(claims(w).length,1)
    assert.equal(p.weapon,2)
    assert.ok(p.speed>0)
    if(name==='reload')assert.ok(p.reload>0)
    if(name==='fire')assert.ok(p.inventory[2].ammo<12)
    if(name==='jump')assert.ok(p.airborne)
    if(name==='crouch')assert.ok(p.crouch)
    if(name==='aim')assert.ok(p.aim)
  })
}

test('Claims are authoritative and single-use across simultaneous entry, resume, death and repacking',()=>{
  const {w,p,q}=fixture('case'),b=w.add('two','乙')
  p.hp=80
  Object.assign(b,{hp:80,x:q.x+.78,y:q.y,z:q.z})
  w.act(p.id,'supply',{point:q.id,amount:300})
  assert.equal(p.hp,80)
  const state={},before=w.snapshot()
  unpack({...before,full:true},state)
  stepSupplies(w)
  const first=w.snapshot()
  const patch=delta(first,indexFrame(before),1,true)
  unpack({...patch,steps:1},state)
  assert.equal(p.hp+b.hp,180)
  assert.equal(first.events.filter(e=>e.type==='supply').length,1)
  assert.equal(state.players.get(p.id).hp,100)
  assert.equal(state.players.get(b.id).hp,80)
  assert.deepEqual([...state.supplyTimers.values()],first.supplyTimers)
  assert.deepEqual(Object.keys(first.supplyTimers[0]),['id','nextAt'])
  const saved=w.disconnect(p.id)
  saved.hp=80
  stepSupplies(w)
  assert.ok(w.restore(saved))
  w.disconnect(b.id)
  w.time=q.seconds
  stepSupplies(w)
  assert.equal(saved.hp,80)
  const after=w.snapshot()
  const reset=delta(after,indexFrame(first),2,true)
  unpack({...reset,steps:2},state)
  assert.equal(state.supplyTimers.size,0)
  assert.equal(claims(w).length,0)
  assert.ok(!('lastSupply' in after.players[0]))
  const other=fixture('case')
  assert.equal(other.w.supplyTimers.size,0)
})

for(const weapon of weapons.keys()){
  if(!weapons[weapon].clip)continue
  test(weapons[weapon].name+' · walk over the matching box unarmed, spare capacity only, no E seed',()=>{
    const types=Object.keys(supplyTypes).filter(t=>t!=='military'&&supplyTypes[t].targets?.includes(weapon))
    assert.equal(types.length,1)
    const {w,p,q}=fixture(types[0])
    Object.assign(p,{hp:100,armor:100,helmet:50,weapon:0})
    const slot=p.inventory[weapon],cap=ammoCapacity(weapons[weapon])-(weapons[weapon].throwable?1:0)
    assert.equal(slot.reserve,cap)
    if(!weapons[weapon].throwable)slot.ammo=0
    stepSupplies(w)
    assert.equal(w.supplyTimers.size,0)
    assert.ok(!w.items.some(i=>i.supply==='ammo'))
    slot.reserve=cap-1
    const state=unpack({...w.snapshot(),full:true},{})
    assert.notEqual(useTarget(state.players.get(p.id),state).item?.id,q.id)
    for(let i=0;i<3;i++)w.act(p.id,'use')
    assert.equal(p.inventory[weapon].reserve,cap-1)
    stepSupplies(w)
    assert.deepEqual(p.inventory[weapon],{ammo:slot.ammo,reserve:cap})
    assert.equal(claims(w).length,1)
    assert.deepEqual(claims(w)[0].gains,[[weapon,1]])
    assert.equal(claims(w)[0].amount,1)
    assert.equal(p.weapon,0)
    assert.equal(w.supplyTimers.get(q.id).nextAt,q.seconds)
    assert.equal(p.money,1_000_000)
  })
}

test('Memory profile persists only actual armour/helmet and clears them on death, including a room change',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const {w,p,q}=fixture('vest')
  const load=async()=>{
    const profile=await db.open('supplies-local')
    profile.restore(p)
    return profile
  }
  const owner=await load()
  // A fresh profile starts fully equipped. Give both pickups room to apply.
  p.armor=p.helmet=0
  stepSupplies(w)
  const h=supplyPoints.find(q=>q.type==='helmet')
  Object.assign(p,{x:h.x,y:h.y,z:h.z})
  stepSupplies(w)
  await owner.save(p,true)
  p.armor=p.helmet=0
  const saved=await load()
  assert.deepEqual([p.armor,p.helmet],[q.amount,50])
  p.protect=0
  w.hurt(p,999,null,0)
  assert.equal(p.hp,0)
  await saved.save(p,true)
  const dead=await load()
  assert.deepEqual([p.armor,p.helmet,p.money],[0,0,1_000_000])
  await dead.release()
})

test('A queued melee strike still resolves when a supply is collected mid-swing',()=>{
  const {w,p,q}=fixture('patch')
  Object.assign(p,{x:q.x-1.51,hp:50,weapon:0})
  w.input(p.id,{x:1,fire:true,yaw:Math.PI/2})
  w.step(dt)
  assert.equal(p.hp,75)
  assert.ok(p._.swing)
  const {strike}=p._.swing
  w.input(p.id,{x:1,yaw:Math.PI/2})
  for(let i=0;i<15;i++)w.step(dt)
  assert.equal(w.events.filter(e=>e.type==='shot'&&e.strike===strike).length,1)
  assert.equal(claims(w).length,1)
})

test('Pickup confirmation shows actual units once, plays a short effect and honours mute',async t=>{
  const {supplyFeedback}=await import('../public/supply-feedback.js')
  const {startAudio}=await import('../public/sfx.js')
  const sounds=[],labels=[],p={id:'p'},meter=[]
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}})
  const node=()=>({gain:param(),frequency:param(),connect(dst){return dst},start(){},stop(sec){sounds.push(sec)}})
  startAudio({volume:70},{
    currentTime:1,sampleRate:8000,destination:{},createBuffer:()=>({getChannelData:()=>new Float32Array(8000)}),
    createGain:node,createBufferSource:node,createOscillator:node,createBiquadFilter:node
  })
  const prev=globalThis.document
  t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document})
  t.mock.method(globalThis,'setTimeout',()=>{})
  globalThis.document={
    createElement:()=>({style:{},append(entry){this.textContent=(this.textContent??'')+entry.textContent}}),
    getElementById:key=>key==='messages'?{prepend:line=>labels.push(line.textContent)}:{animate:()=>meter.push(key)}
  }
  function feedback(type,seq,amount,mute=false,id=p.id){
    const q=supplyPoints.find(q=>q.type===type)
    supplyFeedback({point:q.id,id,seq,amount,weapon:2},p,{mute})
  }
  feedback('case',1,20)
  assert.ok(sounds.length===2&&sounds.every(t=>t>1&&t<1.25))
  feedback('case',1,20)
  feedback('plate',2,10,false,'other')
  feedback('vest',3,40,true)
  feedback('helmet',4,15,true)
  feedback('ammo',5,3,true)
  assert.equal(sounds.length,2)
  assert.deepEqual(labels,['＋20 HP','＋40 護甲','＋15 頭盔耐久','＋3 手槍備彈'])
  assert.deepEqual(meter,['hp','armor','helmet','kit'])
  const post=(type,seq,gains)=>supplyFeedback({point:supplyPoints.find(q=>q.type===type).id,id:p.id,seq,gains,
    amount:gains.reduce((n,g)=>n+g[1],0)},p,{mute:false})
  post('smg',6,[[3,30]])
  post('military',7,[[2,21],[5,7],[8,4]])
  post('military',7,[[2,21],[5,7],[8,4]])
  assert.deepEqual(labels.slice(4),['衝鋒槍備彈 +30','手槍備彈 +21步槍備彈 +7手榴彈 +4'])
  assert.equal(sounds.length,6)
})

test('Every supply type shares one instanced buffer, with a frustum-culled ring and contact shadow',t=>{
  const printed=[],prev=globalThis.document
  t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(label){printed.push(label)}})})}
  const group=new T.Group(),view=supplyView(group,null),f=new T.Frustum()
  const camera=new T.Vector3(0,0,0)
  // Six inward-facing world planes. Three's default planes clip x < 0.
  f.setFromProjectionMatrix(new T.Matrix4().makeOrthographic(-2000,2000,2000,-2000,-2000,2000))
  view.update(0,camera,2900,f,new Map())
  const n=Object.keys(supplyTypes).length
  assert.equal(group.children.length,n+2)
  const crates=group.children.filter(m=>m.material.map?.isCanvasTexture)
  assert.equal(crates.length,13)
  assert.equal(new Set(printed).size,13)
  assert.ok(printed.includes('全補給')&&printed.includes('衝鋒槍')&&printed.includes('榴彈'))
  assert.equal(new Set(crates.map(m=>m.material.map)).size,1)
  for(const {geometry} of crates){
    geometry.computeBoundingBox()
    assert.ok(geometry.boundingBox.min.y>-.36&&geometry.boundingBox.max.y<.36)
    assert.equal(geometry.attributes.uv.count,geometry.attributes.position.count)
  }
  assert.ok(group.children.every(m=>m.isInstancedMesh&&m.count>0))
  assert.equal(group.children.slice(0,n).reduce((v,b)=>v+b.count,0),supplyPoints.length)
  assert.equal(group.children[n].count,supplyPoints.length)
  assert.equal(group.children[n+1].count,supplyPoints.length)
  const q=supplyPoints[0]
  view.update(1,camera,2900,f,new Map([[q.id,{id:q.id,nextAt:15}]]))
  assert.equal(group.children[n].count,supplyPoints.length-1)
  f.setFromProjectionMatrix(new T.Matrix4().makeOrthographic(-2000,-50,2000,-2000,-2000,2000))
  view.update(2,camera,2900,f,new Map())
  assert.equal(group.children[n].count,supplyPoints.filter(p=>p.x<=-50+.91).length)
  view.update(2,new T.Vector3(1900,450,1900),178,f,new Map())
  assert.ok(group.children.every(m=>!m.visible))
})
