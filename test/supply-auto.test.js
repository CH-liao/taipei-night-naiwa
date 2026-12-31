import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { accounts } from '../profiles.js'
import { stepSupplies } from '../supply-system.js'
import { closePoints, supplyPoints, supplyTypes, validSupplySite } from '../public/supply-points.js'
import { canReachSupply } from '../public/supply-access.js'
import { stepSeconds as dt } from '../public/sync.js'
import { isGun, isThrowable, reserveLimit, weapons } from '../public/arsenal.js'
import { nearestPickup } from '../public/rules.js'

const site=type=>supplyPoints.find(q=>q.type===type&&q.y===0)
const put=(p,q,x=0)=>Object.assign(p,{x:q.x+x,z:q.z,y:q.y})
const events=w=>w.events.filter(e=>e.type==='supply')
function fixture(type){
  const w=new World(),q=site(type),p=w.add('p','甲')
  put(p,q)
  return {w,p,q}
}

test('Existing supply coverage plus separately labelled depots, intervals and ordinary street supplies',()=>{
  const classic=supplyPoints.slice(0,1317)
  assert.equal(classic.length,1317)
  const count=field=>classic.filter(q=>q.field===field).length
  assert.deepEqual([count('hp'),count('armor'),count('helmet'),count('ammo')],[584,487,161,85])
  const delays={ammo:10,smg:15,rifle:15,shells:15,sniper:25,belt:45,rocket:60,launcher:45,
    flash:25,grenade:30,smoke:20,fire:35,military:90}
  const kinds=Object.entries(supplyTypes).filter(([,s])=>s.field==='ammo')
  assert.equal(new Set(kinds.map(([,s])=>s.icon)).size,kinds.length)
  assert.deepEqual(Object.fromEntries(kinds.map(([k,s])=>[k,s.seconds])),delays)
  assert.deepEqual([...supplyTypes.military.targets].sort((a,b)=>a-b),
    [...weapons.keys()].filter(k=>isGun(k)||isThrowable(k)))
  for(const type of ['belt','rocket','launcher','military']){
    const tags=supplyPoints.filter(q=>q.type===type).map(q=>q.tag)
    assert.deepEqual([...new Set(tags)].sort(),['airport','industry','parking','port'])
  }
  for(const type of ['ammo','smg','rifle','shells','sniper','flash','grenade','smoke','fire'])
    assert.ok(supplyPoints.some(q=>q.type===type&&Math.abs(q.x)<100&&Math.abs(q.z)<100),type)
})

test('Aircraft entrances stay clear without renumbering the original airport and river caches',()=>{
  for(const x of [727,771]){
    assert.equal(validSupplySite({x,y:0,z:-737,tag:'airport',access:{x,y:0,z:-748}}),false)
  }
  const location=i=>{
    const {id,x,y,z,type}=supplyPoints[i]
    return [id,x,y,z,type]
  }
  assert.deepEqual(location(183),['s183',859,0,-737,'case'])
  assert.deepEqual(location(1316),['s1316',-149,13.2,846.5,'patch'])
})

test('Standing on a box at login, respawn, reconnect or room switch never refills a saved weapon',()=>{
  for(const w of [new World(),new World()]){
    const q=site('ammo')
    const p=w.add('visitor','甲')
    p.inventory[2]={ammo:6,reserve:200}
    const noGrant=()=>{
      assert.ok(canReachSupply(p,q,w))
      stepSupplies(w)
      assert.equal(p.inventory[2].reserve,200)
      assert.equal(events(w).length,0)
      assert.equal(w.supplyTimers.size,0)
    }
    noGrant()
    assert.ok(w.restore(w.disconnect(p.id)))
    noGrant()
    put(p,q,2.3)
    stepSupplies(w)
    assert.ok(!p._.lastSupply)
    w.respawnNear=()=>q
    w.revive(p)
    noGrant()
    put(p,q,2.3)
    stepSupplies(w)
    put(p,q)
    stepSupplies(w)
    assert.deepEqual(events(w)[0].gains,[[2,520]])
  }
})

test('A holstered SMG goes from 23/1770 to 23/1800 without changing 6/200 pistol or 12/350 rifle',()=>{
  const {w,p,q}=fixture('smg')
  Object.assign(p,{weapon:2,hp:100,armor:100,helmet:50})
  p.inventory[2]={ammo:6,reserve:200}
  p.inventory[3]={ammo:23,reserve:1770}
  p.inventory[5]={ammo:12,reserve:350}
  p.inventory[13]=null
  const expected=structuredClone(p.inventory)
  expected[3].reserve=1800
  w.act(p.id,'supply',{amount:50,point:q.id})
  assert.equal(p.inventory[3].reserve,1770)
  stepSupplies(w)
  assert.deepEqual(p.inventory,expected)
  assert.deepEqual(events(w).map(e=>[e.id,e.point,e.weapon,e.gains]),[[p.id,q.id,3,[[3,30]]]])
  assert.equal(p.weapon,2)
  assert.equal(w.supplyTimers.get(q.id).nextAt,15)
})

test('All owned variants of one family fill together, no other slots change, then the next box works',()=>{
  const {w,p,q}=fixture('rifle')
  p.inventory[5]={ammo:3,reserve:15}
  p.inventory[15]=null
  p.inventory[16]={ammo:0,reserve:0}
  p.inventory[19]={ammo:5,reserve:4}
  p.inventory[8]=null
  p.inventory[7]={ammo:0,reserve:0}
  stepSupplies(w)
  assert.deepEqual(events(w)[0].gains,[[5,1485],[16,1200]])
  assert.equal(p.inventory[15],null)
  assert.equal(p.inventory[19].reserve,4)
  put(p,site('flash'))
  stepSupplies(w)
  assert.deepEqual(events(w)[1].gains,[[7,30]])
  put(p,site('grenade'))
  stepSupplies(w)
  assert.equal(events(w).length,2)
  assert.equal(p.inventory[8],null)
  assert.equal(w.supplyTimers.size,2)
  assert.ok(w.supplyTimers.has(q.id))
})

test('No ownership or full reserves do not consume, extend the timer or block another collector',()=>{
  const {w,p:first,q}=fixture('military'),second=put(w.add('b','乙'),q,.6)
  first.inventory[3].ammo=0
  first.inventory[19]=null
  first.inventory[22]=null
  stepSupplies(w)
  assert.equal(w.supplyTimers.size,0)
  assert.equal(events(w).length,0)
  second.inventory[19].reserve=5900
  second.inventory[22]={ammo:1,reserve:0}
  stepSupplies(w)
  assert.deepEqual(events(w)[0].gains,[[19,100],[22,29]])
  assert.equal(events(w)[0].id,second.id)
  assert.equal(first.inventory[19],null)
  first.inventory[3].reserve=1771
  second.inventory[19].reserve=5000
  w.time=90-dt
  stepSupplies(w)
  assert.equal(w.supplyTimers.get(q.id).nextAt,90)
  w.time=90
  stepSupplies(w)
  assert.equal(events(w).length,2)
  assert.deepEqual(events(w)[1].gains,[[3,29]])
  assert.equal(events(w)[1].id,first.id)
  assert.equal(second.inventory[19].reserve,5000)
  assert.equal(first.inventory[3].ammo,0)
  assert.equal(w.supplyTimers.get(q.id).nextAt,180)
})

test('A guest cannot launder newly filled ammunition or the bound part of a split throwable stack',()=>{
  const {w,p,q}=fixture('military')
  p.inventory[7]={ammo:1,reserve:2}
  p.inventory[20]=null
  w.markGuestKit(p)
  p.inventory[7].reserve+=4  // four loose transferable units
  p.inventory[20]={ammo:1,reserve:2}
  stepSupplies(w)
  assert.equal(p._.issued[7],26)
  assert.equal(p._.issued[20],1)
  const found=put(w.add('b','乙'),q,.79)
  found.inventory[7]=found.inventory[20]=null
  p.weapon=20
  w.drop(p)
  const dropped=w.items.find(i=>i.weapon===20)
  assert.equal(dropped.bound,p.id)
  put(found,dropped)
  assert.ok(!nearestPickup(found,w.items))
  p.weapon=7
  w.drop(p)
  const split=w.items.filter(i=>i.weapon===7&&!i._.seed)
  assert.equal(split.find(i=>i.bound===p.id).count,26)
  const loose=split.find(i=>!i.bound)
  assert.equal(loose.count,4)
  put(found,loose)
  w.act(found.id,'use')
  assert.deepEqual(found.inventory[7],{ammo:1,reserve:3})
  assert.equal(p._.issued[7],0)
  assert.equal(w.supplyTimers.size,1)
})

test('A rocket refill survives resume without re-granting and persists into an independent room',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const profile=await db.open('supply-rocket')
  const {w,p,q}=fixture('rocket')
  profile.restore(p)
  p.inventory[20]={ammo:0,reserve:1}
  p.inventory[21]=null
  stepSupplies(w)
  const saved=w.disconnect(p.id)
  w.time=q.seconds
  stepSupplies(w)
  assert.ok(w.restore(saved))
  saved.inventory[20].reserve--
  stepSupplies(w)
  assert.equal(saved.inventory[20].reserve,11)
  assert.equal(w.supplyTimers.size,0)
  put(saved,q,2.2)
  stepSupplies(w)
  put(saved,q)
  stepSupplies(w)
  assert.deepEqual(events(w).map(e=>e.gains),[[[20,11]],[[20,1]]])
  await profile.save(saved,true)
  const next=await db.open('supply-rocket')
  const other=new World(),b=other.add('b','乙')
  next.restore(b)
  assert.deepEqual(b.inventory[20],{ammo:0,reserve:12})
  assert.equal(b.inventory[21],null)
  assert.equal(other.supplyTimers.size,0)
  await next.release()
})

test('A narrow scooter between player and box obstructs a claim even outside the box footprint',()=>{
  const {w,p,q}=fixture('rocket')
  put(p,q,-1.5)
  p.inventory[20].reserve--
  assert.ok(canReachSupply(p,q,w))
  const bike={x:q.x-.76,z:q.z,y:q.y,yaw:0,kind:'bike'}
  w.vehicles.push(bike)
  assert.ok(canReachSupply({...p,x:q.x},q,w))
  assert.ok(!canReachSupply(p,q,w))
  stepSupplies(w)
  assert.equal(w.supplyTimers.size,0)
  w.vehicles.pop()
  stepSupplies(w)
  assert.equal(events(w).length,1)
  assert.deepEqual(events(w)[0].gains,[[20,1]])
})

test('Physical upper and lower sites at identical x/z have independent visibility and collection',()=>{
  const top=supplyPoints.find(q=>q.tag==='express'&&q.field==='ammo'&&q.y===8&&
    closePoints(q.x,q.z).some(a=>a.x===q.x&&a.z===q.z&&a.y===0&&a.field!=='ammo'))
  assert.ok(top)
  const bottom=closePoints(top.x,top.z).find(a=>a.x===top.x&&a.z===top.z&&a.y===0)
  const w=new World(),p=put(w.add('a','甲'),bottom),k=top.targets[0]
  p.inventory[k].reserve--
  p.hp=1
  p.armor=p.helmet=0
  assert.ok(!canReachSupply(p,top,w))
  stepSupplies(w)
  assert.equal(events(w)[0].point,bottom.id)
  assert.ok(!w.supplyTimers.has(top.id))
  put(p,top)
  assert.ok(!canReachSupply(p,bottom,w))
  stepSupplies(w)
  assert.equal(events(w)[1].point,top.id)
  assert.deepEqual(events(w)[1].gains,[[k,1]])
})

for(const mode of ['reload','fire','sprint','throw'])test('Cross a matching supply during '+mode,()=>{
  const throwing=mode==='throw',type=throwing?'grenade':'smg'
  const q=supplyPoints.find(q=>q.type===type&&q.tag==='street'&&q.y===0)
  const w=new World(),p=put(w.add('a','甲'),q,-1.51)
  w.npcs=[];w.shops=[];w.vehicles=[]
  const k=throwing?8:3
  p.weapon=k
  p.inventory[k]={ammo:throwing?1:23,reserve:throwing?6:1770}
  if(mode==='reload')w.act(p.id,'reload')
  w.input(p.id,{x:1,yaw:Math.PI/2,sprint:mode==='sprint',fire:mode==='fire'||throwing})
  for(let i=0;i<4&&!events(w).length;i++)w.step(dt)
  assert.equal(events(w).length,1)
  assert.equal(events(w)[0].point,q.id)
  assert.equal(p.weapon,k)
  if(throwing){
    assert.equal(p.action,'throw')
    assert.equal(p.inventory[k].ammo,0)
    assert.equal(p.inventory[k].reserve,reserveLimit(k))
    assert.equal(events(w)[0].amount,24)
    assert.equal(w.projectiles.filter(g=>g.by===p.id).length,1)
  }else{
    assert.equal(p.inventory[k].reserve,1800)
    assert.equal(p.inventory[k].ammo,mode==='fire'?22:23)
    if(mode==='reload')assert.ok(p.reload>0)
    if(mode==='sprint')assert.ok(p.speed>0)
    assert.equal(events(w)[0].amount,30)
  }
})
