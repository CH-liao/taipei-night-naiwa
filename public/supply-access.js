import { closePoints, pickupRadius } from './supply-points.js'
import { canSupply, craftSpecs as craftStats, rayBox, traceDeck, vehicleContact } from './rules.js'
import { nearbyWalls } from './map.js'
import { traceShaft } from './obstacles.js'

export function onFoot(p) {
  return p?.hp>0 && !p.role && !p.vehicle && !p.bail && !p.waitingSpawn &&
    !p.parachute && !p.swimming && !p.respawn && p._?.offlineSince===undefined
}

function obstructed(group,q) {
  if(!group)return false
  for(const v of group.values()){
    if(Math.abs(v.x-q.x)>7||Math.abs(v.z-q.z)>7||v.y>q.y+.78)continue
    if(v.y+(craftStats[v.kind]?.height??2.3)>q.y&&vehicleContact(v,q,.36))return true
  }
  return false
}

export const blockedByVehicle=(q,state)=>obstructed(state.vehicles,q)||obstructed(state.craft,q)

export function canReachSupply(p,q,state) {
  if(!onFoot(p)||!(Math.abs(p.y-q.y)<=(p.airborne?1.32:.48)))return false
  const dx=q.x-p.x,dz=q.z-p.z
  if(!(dx*dx+dz*dz<=pickupRadius**2))return false
  // Low ray, not eye height. A low counter, shop glass, bridge slab or
  // vehicle body between the two sets of feet must block the transaction.
  const o={x:p.x,y:p.y+.25,z:p.z},d={x:dx,y:q.y-p.y,z:dz}
  for(const wall of nearbyWalls(p.x,p.z,pickupRadius)){
    if(rayBox(o,d,wall,.025)<1)return false
  }
  if(traceDeck(o,d,.025)<1||traceShaft(o,d,1,state.poles,.035))return false
  return !blockedByVehicle(q,state)
}

// Ammo is always an explicit E action. Priority remains with ordinary
// droppable weapons, throwables and the original shop interaction.
export function ammoTarget(p,state) {
  if(!state.supplyTimers||!onFoot(p))return
  for(const q of closePoints(p.x,p.z)){
    if(q.field!=='ammo'||state.supplyTimers.has(q.id)||!canSupply(p,'ammo'))continue
    if(canReachSupply(p,q,state))return q
  }
}
