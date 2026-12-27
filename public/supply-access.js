import { pickupRadius } from './supply-points.js'
import { craftSpecs as craftStats, rayBox, traceCar, traceDeck, vehicleContact } from './rules.js'
import { nearbyWalls } from './map.js'
import { traceShaft } from './obstacles.js'

export function onFoot(p) {
  return p?.hp>0 && !p.role && !p.vehicle && !p.bail && !p.waitingSpawn &&
    !p.parachute && !p.swimming && !p.respawn && p._?.offlineSince===undefined
}

function obstructed(group,q,o,d) {
  if(!group)return false
  for(const v of group.values()){
    if(Math.abs(v.x-q.x)>7||Math.abs(v.z-q.z)>7||v.y>q.y+.78)continue
    if(v.y+(craftStats[v.kind]?.height??2.3)<=q.y)continue
    if(vehicleContact(v,q,.36))return true
    if(!o)continue
    // A narrow scooter may fit between the collector and a clear box.
    const length=Math.hypot(d.x,d.y,d.z)
    if(length>.01&&traceCar(o,{x:d.x/length,y:d.y/length,z:d.z/length},v)<length)return true
  }
  return false
}

export const blockedByVehicle=(q,state,o,d)=>obstructed(state.vehicles,q,o,d)||obstructed(state.craft,q,o,d)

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
  return !blockedByVehicle(q,state,o,d)
}
