import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { accounts } from '../profiles.js'
import { refillArmory, stepSupplies } from '../supply-system.js'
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
  assert.deepEqual([count('hp'),count('armor'),count('helmet'),count('ammo')],[669,487,161,0])
  for(const q of supplyPoints){
    assert.ok(['hp','armor','helmet'].includes(q.field))
    assert.ok(!q.targets)
    if(q.type==='aid')assert.deepEqual([q.amount,q.seconds,q.icon],[100,30,'+'])
  }
  for(const tag of ['parking','airport','port','industry','street','express','inside','outskirts'])
    assert.ok(supplyPoints.some(q=>q.tag===tag&&q.type==='aid'),tag)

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
    const q=site('aid')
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
    assert.equal(events(w).length,0);assert.equal(p.inventory[2].reserve,200)
  }
})

test('a ground kit never refills any gun, heavy weapon or throwing slot',()=>{
  const {w,p}=fixture('aid')
  put(p,site('aid'),2.5)
  stepSupplies(w)
  put(p,site('aid'))
  for(const slot of p.inventory)if(slot)slot.reserve=0
  p.hp=2
  stepSupplies(w)
  assert.ok(p.inventory.every(slot=>!slot||slot.reserve===0))
  assert.equal(p.hp,100)
  assert.equal(events(w).length,1)
})

test('A guest cannot launder newly filled ammunition or the bound part of a split throwable stack',()=>{
  const {w,p,q}=fixture('aid')
  p.inventory[7]={ammo:1,reserve:2}
  p.inventory[20]=null
  w.markGuestKit(p)
  p.inventory[7].reserve+=4  // four loose transferable units
  p.inventory[20]={ammo:1,reserve:2}
  refillArmory(p,w)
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
  assert.equal(w.supplyTimers.size,0)
})

test('A rocket refill survives resume without re-granting and persists into an independent room',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const profile=await db.open('supply-rocket')
  const {w,p,q}=fixture('aid')
  profile.restore(p)
  p.inventory[20]={ammo:0,reserve:1}
  p.inventory[21]=null
  assert.deepEqual(refillArmory(p,w),[[20,11]])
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
  assert.equal(events(w).length,0);assert.deepEqual(refillArmory(saved,w),[[20,1]])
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
  const {w,p,q}=fixture('aid')
  put(p,q,-1.5)
  p.hp=80;p._.lastSupply=null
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
  assert.equal(events(w)[0].amount,20)
})

test('Physical upper and lower sites at identical x/z have independent visibility and collection',()=>{
  const top=supplyPoints.find(q=>q.tag==='express'&&q.type==='aid'&&q.y===8&&
    closePoints(q.x,q.z).some(a=>a.x===q.x&&a.z===q.z&&a.y===0&&a.field!=='ammo'))
  assert.ok(top)
  const bottom=closePoints(top.x,top.z).find(a=>a.x===top.x&&a.z===top.z&&a.y===0)
  const w=new World(),p=put(w.add('a','甲'),bottom)
  p.hp=1
  p.armor=p.helmet=0
  assert.ok(!canReachSupply(p,top,w))
  stepSupplies(w)
  assert.equal(events(w)[0].point,bottom.id)
  assert.ok(!w.supplyTimers.has(top.id))
  put(p,top);p.hp=50
  assert.ok(!canReachSupply(p,bottom,w))
  stepSupplies(w)
  assert.equal(events(w)[1].point,top.id)
  assert.equal(events(w)[1].amount,50)
})

for(const mode of ['reload','fire','sprint','throw'])test('Cross a matching supply during '+mode,()=>{
  const throwing=mode==='throw',type='aid'
  const q=supplyPoints.find(q=>q.type===type&&q.x===7.9&&q.z===67)
  const w=new World(),p=put(w.add('a','甲'),q,-1.51)
  w.npcs=[];w.shops=[];w.vehicles=[]
  const k=throwing?8:3
  p.hp=70;p.weapon=k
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
    assert.equal(p.inventory[k].reserve,6)
    assert.equal(events(w)[0].amount,30)
    assert.equal(w.projectiles.filter(g=>g.by===p.id).length,1)
  }else{
    assert.equal(p.inventory[k].reserve,1770)
    assert.equal(p.inventory[k].ammo,mode==='fire'?22:23)
    if(mode==='reload')assert.ok(p.reload>0)
    if(mode==='sprint')assert.ok(p.speed>0)
    assert.equal(events(w)[0].amount,30)
  }
})
