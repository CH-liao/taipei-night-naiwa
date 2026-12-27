import { bounds, district, docks, ground, marinas, nearbyWalls, water, airport, flyoverX } from './map.js'
import { marine, craftSpecs as craftStats, roadSpecs as vehicleStats, mobileBodies, traceWall, moveBody, vehicleContact, nearestCar } from './rules.js'
import { gap, streets } from './contracts.js'
import { postContact } from './obstacles.js'
import { visitPoints } from './supply-points.js'
import { decor } from './world-regions.js'
import { streetProps } from './roadside.js'
import { velocity } from './driving.js'

const { abs, cos, sin, min, max, hypot, PI } = Math
const river = water[0]
const { runway } = airport
const line = (i, z) => ({
  x: 300, z, yaw: PI/2, name: '松山機場 ' + (i+1) + ' 號跑道', from: 280, to: 940
})
export const jetStarts = Array.from({length:8}, (_, i) => line(i, -940 + i*22))
export const heliPads = Array.from({length:8}, (_, i) => ({
  x: 340 + i*42, z: -714, yaw: 0, name: '松山機場 H' + (i+1) + ' 停機坪'
}))
const runways = [...jetStarts, {
  ...docks.find(s => s.kind === 'jet'), name: '夜線機場跑道',
  from: runway.x - runway.w/2, to: runway.x + runway.w/2
}]
const apron = [-62,-39,-28,-17,9,27,38,49].map((x,i)=>({
  x, z:126, yaw:0, name:'夜線機場 '+(i+1)+' 號停機區'
}))
const pads = [...heliPads,...apron]
const scenery = decor.filter(a=>['tree','sign','crane','taxi','bus','stand','carpark'].includes(a.kind))
const piers = marinas.map(m => ({
  x: river.x + (m.west?-1:1)*(river.w/2 - 2.25), y: river.y, z:m.z, yaw:0, name:m.name, pier:m
}))

// A rotor blade reaches 3.38 m from the mast. Include the full swept disk,
// the tail rotor, and clearance for an immediate vertical departure.
const size = { heli:3.95, jet:5.55, boat:3.60, hoverbike:1.76 }
for(const [kind,s] of Object.entries(craftStats))size[kind]??=s.radius+.35
const inside = (q,r) => q.x-r > bounds.minX && q.x+r < bounds.maxX &&
  q.z-r > bounds.minZ && q.z+r < bounds.maxZ
const nearWater = (q,r) => water.some(w => abs(q.x-w.x) < w.w/2+r && abs(q.z-w.z) < w.d/2+r)
const above = (q,r) => abs(q.x-flyoverX) <= 5.7+r && abs(q.z) <= 89+r

function onStreet(q,r,roads) {
  for (const s of roads) {
    const keepClear = r + max(2.7, s.w/2-2)
    if (q.x >= s.x1-keepClear && q.x <= s.x2+keepClear &&
        q.z >= s.z1-keepClear && q.z <= s.z2+keepClear) return true
  }
  return runways.some(s => q.x >= s.from-r && q.x <= s.to+r && abs(q.z-s.z)<10+r)
}

function clearSurface(q,r,state) {
  if (!inside(q,r)) return false
  const boat = marine(q.kind)
  if (boat) {
    const spec = craftStats[q.kind]
    if (!(river.depth >= 1) || abs(q.x-river.x) + spec.w/2 + .35 > river.w/2 ||
        abs(q.z-river.z) + spec.d/2 + .35 > river.d/2) return false
  } else {
    if (nearWater(q,r) || above(q,r)) return false
    // Reject steps and grades even when the centre alone is level.
    for (const dx of [-r,0,r]) for (const dz of [-r,0,r]) {
      if (abs(ground(q.x+dx,q.z+dz,0)-q.y) > .08) return false
    }
  }
  for (const b of nearbyWalls(q.x,q.z,r)) {
    if (b.base+b.h <= q.y+.001) continue
    if (abs(q.x-b.x) < r+b.w/2 && abs(q.z-b.z) < r+b.d/2) return false
  }
  if (postContact(q.x,q.z,q.y,24,r,state.poles)) return false
  if (q.local) {
    // Leave public parking stands, supplies, trees and street signs clear.
    if (docks.some(v=>gap(q,v)<r+size[v.kind])) return false
    let overlap=false
    visitPoints(q.x,q.z,r+1,s=>{if (gap(q,s)<r+.65 && abs(q.y-s.y)<2) overlap=true})
    if (overlap || scenery.some(a=>a.kind==='bus'?abs(q.x-a.x)<r+8&&abs(q.z-a.z)<r+2:
      a.kind==='stand'?abs(q.x-a.x)<r+15&&abs(q.z-a.z)<r+3:
      a.kind==='carpark'&&abs(q.x-a.x)<r+5&&abs(q.z-a.z-35)<r+.4) || scenery.some(a=>abs(q.x-a.x)<r+8 && abs(q.z-a.z)<r+8 &&
        gap(q,a)<r+(a.kind==='crane'?8:a.kind==='sign'?4:2.5*(a.scale||1)))) return false
  }
  for (const prop of streetProps) {
    const at = state.debris?.get(prop.id) ?? prop
    if (abs(q.y-at.y)<1.5 && gap(q,at) < r+prop.radius) return false
  }
  return true
}

// Time of closest approach over the next second, in the horizontal plane.
// Reject even a clear spot when another driver is about to reach it.
function incoming(q,v,r) {
  const dx = q.x-v.x, dz = q.z-v.z
  if (abs(dx)>r+90 || abs(dz)>r+90) return false
  const u = velocity(v)
  const t = min(1, max(0, (dx*u.x+dz*u.z)/(u.x*u.x+u.z*u.z || 1)))
  return (dx-t*u.x)**2 + (dz-t*u.z)**2 < r*r
}

function clearTraffic(q,r,ctx) {
  const top = q.y + (marine(q.kind) ? max(4,craftStats[q.kind].height) : 20)
  for (const a of ctx.walkers) {
    if (a.y+2.2>q.y && a.y<top && gap(a,q)<r+1) return false
  }
  for (const v of ctx.bodies) {
    const s = craftStats[v.kind] ?? vehicleStats[v.kind]
    if (v.y+s.height+max(0,v.vy||0) < q.y-.1 || v.y+min(0,v.vy||0) > top) continue
    if (incoming(q,v,r+(size[v.kind] ?? hypot(s.w,s.d)/2)+.35)) return false
  }
  return true
}

// At full throttle lift starts at 5.82 m and 15 m altitude is reached
// after 38.595 m. Require twice that distance and reserve the whole lane.
function launchLane(q,ctx) {
  if (!(q.to-q.x >= 80)) return false
  for (const v of ctx.bodies) {
    if (v.x>q.from-6 && v.x<q.to+6 && abs(v.z-q.z)<10 && v.y<q.y+25) return false
  }
  if (ctx.walkers.some(a=>a.x>q.x-5 && a.x<q.x+85 && abs(a.z-q.z)<5 && a.y<q.y+20)) return false
  for (let x=q.x+5; x<=q.x+80; x+=5) {
    if (!clearSurface({...q,x},5,ctx.state)) return false
  }
  return true
}

function boardingPoint(p,q,ctx) {
  const spec = craftStats[q.kind], offset = spec.w/2 + .95
  const approaches = q.pier ? [q.pier] : [-offset,offset].map(d => ({
    x:q.x+cos(q.yaw)*d, z:q.z-sin(q.yaw)*d
  }))
  for (const a of approaches) {
    const at = {x:a.x,y:ground(a.x,a.z,0),z:a.z}
    if (nearWater(at,.42) || !moveBody(at,0,0,.4,1.85,ctx.state.poles)) continue
    if (ctx.bodies.some(v=>abs(v.y-at.y)<1.8 && vehicleContact(v,at,.42))) continue
    if (ctx.walkers.some(b=>b.id!==p.id && abs(b.y-at.y)<1.8 && gap(b,at)<1)) continue
    const probe = {...at,id:p.id,yaw:Math.atan2(q.x-at.x,q.z-at.z)}
    const candidate = {...q,hp:spec.hp,speed:0,grounded:true,owner:p.id,seats:Array(spec.seats).fill(null)}
    if (nearestCar(probe,ctx.bodies,[candidate],ctx.state.players)!==candidate) continue
    return {...at,name:q.name,distance:gap(p,at)}
  }
}

function* candidates(p,kind) {
  if (kind==='heli'||kind==='hoverbike'||['skycar','jetpack','maglev'].includes(kind)) {
    const rings = kind==='heli' ? [5.4,8,12,17,23] : [2.95,3.35,4.7,6,8,12]
    if (kind==='hoverbike') rings.push(17,23,30,38)
    for (const radius of rings) for (let i=0; i<16; i++) {
      const yaw = (p.yaw||0) + PI/8 * (i%2 ? (i+1)/2 : -i/2)
      const x=p.x+sin(yaw)*radius, z=p.z+cos(yaw)*radius
      yield {x,z,yaw,y:ground(x,z,0),kind,local:true,aroundCorner:radius>12 && kind==='hoverbike',name:district(x,z)+'空地'}
    }
  }
  const stands = kind==='jet'||craftStats[kind].runway ? runways : marine(kind) ? piers : pads
  for (const s of [...stands].sort((a,b)=>gap(a,p)-gap(b,p))) {
    const x=s.pier?river.x+Math.sign(s.x-river.x)*(river.w/2-max(2.25,craftStats[kind].w/2+.55)):s.x
    yield {...s,kind,x,y:s.y ?? ground(s.x,s.z,0)}
  }
}

// Both the menu and the room use this search. The wire carries only a
// craft kind. On each accepted command the server recomputes the search
// synchronously, including all deliveries already made on this tick.
export function findCraftSite(p,kind,state) {
  if (!p || !state || typeof kind!=='string' || !Object.hasOwn(size,kind)) return null
  const r = size[kind], ctx = {
    state,
    bodies:mobileBodies(state.vehicles,state.craft).filter(v=>!(v.summoned && v.owner===p.id)),
    walkers:[...state.players.values(), ...state.npcs.values()].filter(a=>!a.vehicle)
  }
  const roads = streets.filter(s => p.x>s.x1-50 && p.x<s.x2+50 && p.z>s.z1-50 && p.z<s.z2+50)
  for (const q of candidates(p,kind)) {
    if (q.local && (abs(p.y-q.y)>.9 || onStreet(q,r,roads))) continue
    if (!clearSurface(q,r,state) || !clearTraffic(q,r,ctx)) continue
    if (q.local && !q.aroundCorner && traceWall({x:p.x,y:p.y+1.1,z:p.z},{x:q.x-p.x,y:q.y-p.y,z:q.z-p.z},.35)<1) continue
    if ((kind==='jet'||craftStats[kind].runway) && !launchLane(q,ctx)) continue
    const point = boardingPoint(p,q,ctx)
    if (point) {
      const {x,y,z,yaw} = q
      return {place:{x,y,z,yaw,kind},point}
    }
  }
  return null
}

export function previewCraft(p,kind,state) {
  return findCraftSite(p,kind,state)?.point ?? null
}
