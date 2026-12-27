import { reserveLimit, isThrowable } from './public/arsenal.js'
import { closePoints, pickupRadius, supplyById } from './public/supply-points.js'
import { canReachSupply, onFoot, blockedByVehicle } from './public/supply-access.js'

// Return the actual differences in wheel order. No inventory scan on an
// ordinary movement tick and no new slot for a gun the player has dropped.
function refill(p,q,world){
  let gains
  for(const k of q.targets){
    if(world.recovery&&k>=9)continue
    const slot=p.inventory[k]
    if(!slot)continue
    const stack=isThrowable(k)
    const cap=reserveLimit(k)
    const count=cap-slot.reserve-(stack?slot.ammo:0)
    if(!(count>0))continue
    if(!gains&&!canReachSupply(p,q,world))return
    // A grenade in flight is re-gripped by playerStep after the animation.
    // Do not put a second projectile into the hand during that animation.
    const ammo=stack&&!(p.weapon===k&&p.action==='throw')?1:slot.ammo
    p.inventory[k]={ammo,reserve:cap-(stack?ammo:0)}
    const issued=p._.issued
    if(issued)issued[k]=stack?(issued[k]??0)+count:1
    gains??=[]
    gains.push([k,count])
  }
  return gains
}

// Do not top off saved ammunition simply because a login, room change or
// respawn happens to place the player inside an automatic pickup volume.
export function markSpawnSupply(p) {
  for(const q of closePoints(p.x,p.z)){
    if(q.field==='ammo'&&Math.abs(q.y-p.y)<=.48&&(p.x-q.x)**2+(p.z-q.z)**2<=pickupRadius**2){
      p._.lastSupply=q
      return
    }
  }
}

// A consumed point stays disarmed for this actor until they walk back out.
// Keep the latch private on the actor so reconnecting in place cannot clear it.
function collect(world,p) {
  const latch=p._.lastSupply
  if(latch&&(p.x-latch.x)**2+(p.z-latch.z)**2>2.1**2)p._.lastSupply=null
  if(!onFoot(p))return
  for(const q of closePoints(p.x,p.z)){
    if(q===p._.lastSupply||world.supplyTimers.has(q.id)||
      (p.x-q.x)**2+(p.z-q.z)**2>pickupRadius**2)continue
    let amount,gains
    if(q.field==='ammo'){
      gains=refill(p,q,world)
      if(!gains)continue
      amount=gains.reduce((n,entry)=>n+entry[1],0)
    }else{
      amount=Math.min(q.amount,(q.field==='helmet'?50:100)-(p[q.field]??0))
      if(!(amount>0)||!canReachSupply(p,q,world))continue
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
  for(const p of world.players.values())collect(world,p)
}
