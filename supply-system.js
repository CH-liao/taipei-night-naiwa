import { reserveLimit, isThrowable, isGun, weapons } from './public/arsenal.js'
import { closePoints, pickupRadius, supplyById } from './public/supply-points.js'
import { canReachSupply, onFoot, blockedByVehicle } from './public/supply-access.js'

const armory={targets:weapons.map((_,k)=>k).filter(k=>isGun(k)||isThrowable(k))}
export function refillArmory(p,world){
  return refill(p,armory,world)
}

// Return the actual differences in wheel order. No inventory scan on an
// ordinary movement tick and no new slot for a gun the player has dropped.
function refill(p,q,world){
  let gains,partial,owned,restricted
  for(const k of q.targets){
    const slot=p.inventory[k]
    if(!slot)continue
    if(world.recovery&&k>=9){restricted=true;continue}
    owned=true
    const stack=isThrowable(k)
    const cap=reserveLimit(k)
    const count=cap-slot.reserve-(stack?slot.ammo:0)
    if(!(count>0)){
      if(!stack&&slot.ammo<weapons[k].clip&&(!partial||p.weapon===k))partial=k
      continue
    }
    // A grenade in flight is re-gripped by playerStep after the animation.
    // Do not put a second projectile into the hand during that animation.
    const ammo=stack&&!(p.weapon===k&&p.action==='throw')?1:slot.ammo
    p.inventory[k]={ammo,reserve:cap-(stack?ammo:0)}
    const issued=p._.issued
    if(issued)issued[k]=stack?(issued[k]??0)+count:1
    gains??=[]
    gains.push([k,count])
  }
  // A partly spent magazine with a full reserve has no room for more.
  // Only the normal reload action can transfer those rounds into the gun.
  return gains??partial??(owned?'full':restricted?'recovery':'missing')
}

// Do not top off saved ammunition simply because a login, room change or
// respawn happens to place the player inside an automatic pickup volume.
export function markSpawnSupply(p) {
  const m=p._
  for(const q of closePoints(p.x,p.z)){
    const distance=(p.x-q.x)**2+(p.z-q.z)**2
    if(Math.abs(q.y-p.y)<=.48&&distance<=pickupRadius**2){
      // A previously consumed site must stay latched across reconnect.
      if(m.lastSupply===q&&!m.supplySpawn)return
      m.lastSupply=q
      m.supplySpawn={x:p.x,z:p.z,distance}
      return
    }
  }
  m.lastSupply=m.supplySpawn=null
}

// A refusal only affects the local presentation. It never sets a shared
// cooldown. Retain the same immutable object for unchanged delta snapshots.
function hold(p,q,reason){
  const old=p.supplyHold
  return old?.point===q.id&&old.reason===reason?old:{point:q.id,reason}
}

// A consumed point stays disarmed for this actor until they walk back out.
// Keep the latch private on the actor so reconnecting in place cannot clear it.
function collect(world,p) {
  const m=p._,latch=m.lastSupply
  if(latch){
    const distance=(p.x-latch.x)**2+(p.z-latch.z)**2,spawn=m.supplySpawn
    // The first spawn in Ximen is already inside a first-aid pickup. Walking
    // toward it counts as entry, but idle login and moving away do not.
    const approach=spawn&&onFoot(p)&&p.speed>0&&(m.input?.x||m.input?.z)&&
      (distance<spawn.distance-1e-6||spawn.distance<.09&&(p.x-spawn.x)**2+(p.z-spawn.z)**2>.0001)
    if(approach||distance>(spawn?pickupRadius:2.1)**2||Math.abs(p.y-latch.y)>1.32)m.lastSupply=m.supplySpawn=null
  }
  if(!onFoot(p))return
  for(const q of closePoints(p.x,p.z)){
    if(q===m.lastSupply||world.supplyTimers.has(q.id)||
      (p.x-q.x)**2+(p.z-q.z)**2>pickupRadius**2||!canReachSupply(p,q,world))continue
    let amount,gains
    if(q.field==='ammo'){
      gains=refill(p,q,world)
      if(!Array.isArray(gains))return hold(p,q,gains)
      amount=gains.reduce((n,entry)=>n+entry[1],0)
    }else{
      amount=Math.min(q.amount,(q.field==='helmet'?50:100)-(p[q.field]??0))
      if(!(amount>0))return hold(p,q,'full')
      p[q.field]=(p[q.field]??0)+amount
    }
    // Commit the entire award before the next player can try this site.
    p._.lastSupply=q
    world.supplyTimers.set(q.id,{id:q.id,nextAt:world.time+q.seconds})
    world.events.push({type:'supply',seq:++world.eventSeq,id:p.id,point:q.id,amount,
      ...(gains?{weapon:gains[0][0],gains}:{})})
    return
  }
}

export function stepSupplies(world) {
  for(const [id,timer] of world.supplyTimers){
    if(timer.nextAt>world.time+1e-8)continue
    if(blockedByVehicle(supplyById.get(id),world)){
      // A parked car may now occupy the site. Wait rather than put the
      // respawn inside the chassis. Never mutate a sent snapshot in place.
      world.supplyTimers.set(id,{id,nextAt:world.time+1})
    }else world.supplyTimers.delete(id)
  }
  for(const p of world.players.values()){
    const held=!p.transfer?collect(world,p):null
    if(held||p.supplyHold)p.supplyHold=held??null
  }
}
