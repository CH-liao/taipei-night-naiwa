import { ammoOffer, weapons } from './public/rules.js'
import { closePoints, pickupRadius, supplyById } from './public/supply-points.js'
import { canReachSupply, onFoot, ammoTarget, blockedByVehicle } from './public/supply-access.js'

// The only mutable state shared by players is this room's active timers.
// A client never supplies coordinates, a quantity, an item id or a time.
function grant(world,p,q,amount) {
  world.supplyTimers.set(q.id,{id:q.id,nextAt:world.time+q.seconds})
  world.events.push({type:'supply',seq:++world.eventSeq,id:p.id,point:q.id,amount,
    ...(q.field==='ammo'?{weapon:p.weapon}:{})})
}

// A consumed point stays disarmed for this actor until they walk back out.
// Keep the latch private on the actor so reconnecting in place cannot clear it.
function collect(world,p) {
  const latch=p._.lastSupply
  if(latch&&(p.x-latch.x)**2+(p.z-latch.z)**2>2.1**2)p._.lastSupply=null
  if(!onFoot(p)||(p.hp>=100&&p.armor>=100&&p.helmet>=50))return
  for(const q of closePoints(p.x,p.z)){
    if(q.field==='ammo'||q===p._.lastSupply||world.supplyTimers.has(q.id))continue
    const gain=Math.min(q.amount,(q.field==='helmet'?50:100)-(p[q.field]??0))
    if(!(gain>0)||(p.x-q.x)**2+(p.z-q.z)**2>pickupRadius**2||!canReachSupply(p,q,world))continue
    p[q.field]=(p[q.field]??0)+gain
    p._.lastSupply=q
    grant(world,p,q,gain)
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

// Shared ammoOffer and World.supply preserve the current magazine, guest
// ownership and throwable stack rules. Fire and reload state are untouched.
export function takeAmmo(world,p) {
  if(!onFoot(p)||world.players.get(p.id)!==p||!weapons[p.weapon])return
  const q=ammoTarget(p,world)
  if(!q)return
  const item=world.items.find(i=>i.site===q.id)
  const {count}=ammoOffer(p)
  if(!(count>0)||!world.supply(p,'ammo'))return
  if(item){
    world.items.splice(world.items.indexOf(item),1)
    item._.seed.ready=world.time+q.seconds
  }
  grant(world,p,q,count)
}
