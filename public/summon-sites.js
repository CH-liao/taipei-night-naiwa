import {siteAt,tunnel} from './exploration.js'
import {west,limit,wetAt,channelBounds} from './world-coast.js'
import { bounds, district, docks, ground, marinas, nearbyWalls, water, airport, flyoverX } from './map.js'
import { marine, fleetSpecs, craftSpecs as craftStats, roadSpecs as vehicleStats, mobileBodies, traceWall, moveBody, vehicleContact, nearestCar } from './rules.js'
import {navigate,parkedCraft,wingClear} from './flight.js'
import {postImpact} from './road-step.js'
import {fighter} from './gunnery.js'
import { gap, streets, project } from './contracts.js'
import { postContact } from './obstacles.js'
import { visitPoints } from './supply-points.js'
import { decor,terrain,onBridge,submerged,parking } from './world-regions.js'
import { streetProps } from './roadside.js'
import {trailerPose} from './utility-kinematics.js'
import { velocity, blockedByWall, carsTouch } from './driving.js'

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
export const trainingStrip={x:316,z:-1360,yaw:PI/2,name:'空軍基地西端',from:288,to:1440}
const runways = [...jetStarts,trainingStrip, {
  ...docks.find(s => s.kind === 'jet'), name: '夜線機場跑道',
  from: runway.x - runway.w/2, to: runway.x + runway.w/2
}]
const apron = [-62,-39,-28,-17,9,27,38,49].map((x,i)=>({
  x, z:126, yaw:0, name:'夜線機場 '+(i+1)+' 號停機區'
}))
const pads = [...heliPads,...apron]
const carrierPads = [...pads,...Array.from({length:22},(_,i)=>({
  x:330+i*49,z:-1398,yaw:0,name:'空軍基地 M'+(i+1)+' 母艦停機坪'
}))]
const scenery = decor.filter(a=>['tree','sign','crane','taxi','bus','stand','carpark'].includes(a.kind))
const piers = marinas.map(m => ({
  x: m.coast?west-2.25:river.x + (m.west?-1:1)*(river.w/2 - 2.25), y: river.y, z:m.z, yaw:0, name:m.name, pier:m
}))

// A rotor blade reaches 3.38 m from the mast. Include the full swept disk,
// the tail rotor, and clearance for an immediate vertical departure.
const size = { heli:3.95, jet:5.55, boat:3.60, hoverbike:1.76 }
for(const [kind,s] of Object.entries(craftStats))size[kind]??=s.radius+.35
const inside = (q,r) => q.x-r > bounds.minX && q.x+r < bounds.maxX &&
  q.z-r > bounds.minZ && q.z+r < bounds.maxZ
const nearWater = (q,r) => water.some(w => abs(q.x-w.x) < w.w/2+r && abs(q.z-w.z) < w.d/2+r)
const above = (q,r) => abs(q.x-flyoverX) <= 5.7+r && abs(q.z) <= 89+r

function runwayZone(q,r) {
  return runways.some(s => q.x >= s.from-r && q.x <= s.to+r && abs(q.z-s.z)<10+r)
}

function clearSurface(q,r,state) {
  if (!inside(q,r)) return false
  const boat = marine(q.kind)
  if (boat) {
    const spec = craftStats[q.kind]
    const rx=spec.w/2+.35,rz=spec.d/2+.35,b=channelBounds(q.x,q.z,rx,rz)
    if(!wetAt(q.x,q.z)||q.x-rx<b.minX||q.x+rx>b.maxX||q.z-rz<b.minZ||q.z+rz>b.maxZ)return false
  } else {
    const bridge=onBridge(q.x,q.z)&&q.y>=5
    if (nearWater(q,r)&&!bridge || above(q,r)&&q.y<5) return false
    const hillside=q.local&&q.y>0&&abs(terrain(q.x,q.z)-q.y)<.01
    // Allow the actual hillside grade, never a ledge, tunnel ceiling or deck edge.
    for (const dx of [-r,0,r]) for (const dz of [-r,0,r]) {
      const x=q.x+dx,z=q.z+dz,y=ground(x,z,q.y)
      if (abs(y-q.y)>.08&&(!hillside||abs(terrain(x,z)-y)>.01||abs(y-q.y)>.24*hypot(dx,dz))) return false
    }
  }
  if(boat){
    // Test the actual hull and headroom. A yacht's bounding circle reaches
    // 6 metres inland and used to reject empty quays with a tree ashore.
    const s=craftStats[q.kind]
    if(blockedByWall(q,s))return false
    for(let dz=-s.d/2;dz<s.d/2;dz++)if(postContact(q.x,q.z+dz,q.y,s.height,s.w/2+.12,state.poles))return false
  }
  if(q.kind==='tandem'&&blockedByWall(q,craftStats.tandem))return false
  if(!boat)for (const b of nearbyWalls(q.x,q.z,q.kind==='tandem'?8.3:r)) {
    if (b.base+b.h <= q.y+.001) continue
    if(q.kind==='tandem'){
      // All heights swept by the front and rear rotors on vertical takeoff.
      for(const [offset,base] of [[3.053,3.545],[-4.398,4.201]]){
        if(b.base+b.h<q.y+base-.1)continue
        const dx=max(0,abs(q.x+sin(q.yaw)*offset-b.x)-b.w/2)
        const dz=max(0,abs(q.z+cos(q.yaw)*offset-b.z)-b.d/2)
        if(dx*dx+dz*dz<3.8**2)return false
      }
      continue
    }
    // A corner of the enclosing square is outside the rotor disc.
    const dx=max(0,abs(q.x-b.x)-b.w/2),dz=max(0,abs(q.z-b.z)-b.d/2)
    if (dx*dx+dz*dz<r*r) return false
  }
  if (!boat && postContact(q.x,q.z,q.y,24,r,state.poles)) return false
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
    if (abs(q.y-at.y)<1.5 && gap(q,at) < r+prop.radius && (!boat||vehicleContact(q,at,prop.radius))) return false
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
  const top = q.y + (marine(q.kind) ? max(4,craftStats[q.kind].height) : vehicleStats[q.kind]?.height??20)
  for (const a of ctx.walkers) {
    if (a.y+2.2>q.y && a.y<top && gap(a,q)<r+(vehicleStats[q.kind] ? .62 : 1) && (!marine(q.kind)||vehicleContact(q,a,.65))) return false
  }
  for (const v of ctx.bodies) {
    const s = craftStats[v.kind] ?? vehicleStats[v.kind]
    if (v.y+s.height+max(0,v.vy||0) < q.y-.1 || v.y+min(0,v.vy||0) > top) continue
    if (incoming(q,v,r+(size[v.kind] ?? hypot(s.w,s.d)/2)+.35)) return false
  }
  return true
}

// Marked airfields have a dedicated departure corridor.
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

// The free patch of pavement at a door must be reachable from this side.
// A clear marker behind a parked bus is not a valid short walk. Also check
// the ramp approach to rotors arriving by a basement exit.
function walkIn(p,q,at,ctx){
  const source=q.rampExit?{x:q.exitX,y:0,z:q.exitZ}:p
  const distance=gap(source,at)
  if(distance>20)return true
  const obstacles=ctx.bodies.filter(v=>abs(at.x-v.x)<distance+12&&abs(at.z-v.z)<distance+12)
  const steps=Math.ceil(distance/.33)||1
  let y=source.y
  for(let i=0;i<=steps;i++){
    const x=source.x+(at.x-source.x)*i/steps,z=source.z+(at.z-source.z)*i/steps
    const probe={x,y:ground(x,z,y),z}
    if(abs(probe.y-y)>.5||vehicleContact(q,probe,.42)||
        !moveBody(probe,0,0,.35,1.85,ctx.state.poles)||
        obstacles.some(v=>abs(v.y-probe.y)<1.8&&vehicleContact(v,probe,.38)))return false
    y=probe.y
  }
  return abs(at.y-y)<.5
}
function boardingPoint(p,q,ctx) {
  const spec = fleetSpecs[q.kind], offset = spec.w/2 + .95
  const approaches = q.pier ? [q.pier] : [-offset,offset].map(d => ({
    x:q.x+cos(q.yaw)*d, z:q.z-sin(q.yaw)*d
  })).sort((a,b)=>gap(p,a)-gap(p,b))
  if(q.kind==='skyfort'){
    // A street route may run along the centre line of a parked flight deck.
    // Offer a near-end boarding ramp as well as the port/starboard doors.
    for(const d of [-spec.d/2-.8,spec.d/2+.8])
      approaches.push({x:q.x+sin(q.yaw)*d,z:q.z+cos(q.yaw)*d})
    approaches.sort((a,b)=>gap(p,a)-gap(p,b))
  }
  for (const a of approaches) {
    const at = {x:a.x,y:ground(a.x,a.z,q.y),z:a.z}
    if (abs(q.y-at.y)>.9 || submerged(at.x,at.z,at.y) || at.y<1&&nearWater(at,.42) || !moveBody(at,0,0,.4,1.85,ctx.state.poles)) continue
    if (ctx.bodies.some(v=>abs(v.y-at.y)<1.8 && vehicleContact(v,at,.42))) continue
    if (ctx.walkers.some(b=>b.id!==p.id && abs(b.y-at.y)<1.8 && gap(b,at)<1)) continue
    if(q.kind==='voidwalker'){
      // Side marker to forward hatch must stay walkable throughout the transfer.
      const side=Math.sign((a.x-q.x)*cos(q.yaw)-(a.z-q.z)*sin(q.yaw))
      let clear=true
      for(let i=0;i<=14;i++){
        const d=side*6.9,z=5.42*i/14
        const foot={x:q.x+d*cos(q.yaw)+z*sin(q.yaw),y:q.y,z:q.z-d*sin(q.yaw)+z*cos(q.yaw)}
        if(!moveBody(foot,0,0,.52,1.85,ctx.state.poles)||ctx.bodies.some(v=>vehicleContact(v,foot,.52))){clear=false;break}
      }
      if(!clear)return null
    }
    if(!walkIn(p,q,at,ctx))continue
    const probe = {...at,id:p.id,yaw:Math.atan2(q.x-at.x,q.z-at.z)}
    const candidate = {...q,hp:spec.hp,speed:0,grounded:true,owner:p.id,seats:Array(spec.seats).fill(null)}
    if (nearestCar(probe,ctx.bodies,[candidate],ctx.state.players)!==candidate) continue
    const distance=gap(p,at)
    const reason=distance<=18?'':q.street?'附近直線道路':marine(q.kind)?'就近可航岸線':fixedWing(q.kind)?'需跑道起飛':'近處空間不足'
    return {...at,name:q.name,distance,...(reason?{reason}:{})}
  }
}

const fixedWing=k=>k==='jet'||craftStats[k]?.runway
// Several overlapping discs cover the length of a road body, including a
// coupled trailer. A single enclosing disc would reject even a wide street
// for a bus. Narrow-phase body checks use the same shapes as actual driving.
function roadClear(q,s,ctx) {
  if(blockedByWall(q,s)||ctx.bodies.some(v=>carsTouch(q,v)))return false
  const n=Math.max(1,Math.ceil(s.d/1.8)),r=hypot(s.w/2,s.d/(2*n))+.13
  for(let i=0;i<n;i++){
    const d=((i+.5)/n-.5)*s.d,x=q.x+sin(q.yaw)*d,z=q.z+cos(q.yaw)*d
    const a={x,y:q.y,z,kind:q.kind}
    if(!inside(a,r)||nearWater(a,r)&&q.y<1||abs(ground(x,z,q.y)-q.y)>.3||
       postContact(x,z,q.y,s.height||4,r,ctx.state.poles)||!clearTraffic(a,r,ctx))return false
    if(runways.some(l=>x>l.from-r&&x<l.to+r&&abs(z-l.z)<r+7))return false
    let supply=false
    visitPoints(x,z,r+1,t=>{if(abs(q.y-t.y)<2&&gap(a,t)<r+.48)supply=true})
    if(supply)return false
  }
  return true
}
// A clear ground lane can pass beneath a signal mast yet hit its
// overhanging sign during simultaneous climb and throttle. Replay a short
// powered takeoff only for finalists that cleared the inexpensive tests.
const climb={z:1,jump:true,brake:true,sprint:true}
function poweredClear(q,ctx){
  const v=parkedCraft(q,'-probe')
  const nearby=ctx.bodies.filter(b=>abs(b.x-q.x)<48&&abs(b.z-q.z)<48)
  let clear=true
  const impact=()=>{clear=false}
  const step=()=>{
    if(v.y<7&&postImpact(v,ctx.state.poles))clear=false
    return clear
  }
  for(let i=0;i<36&&clear;i++)navigate(v,climb,1/30,nearby,impact,step)
  return clear
}
function launchClear(q,s,ctx){
  // Reserve at least the first second of boosted launch, including a
  // fast GT departing a bay immediately beside a junction signal.
  const length=q.kind==='skycar'?16:marine(q.kind)?14:q.kind==='jetpack'?6:vehicleStats[q.kind]?max(9,Math.ceil(s.accel*.65)):9
  const beam=s.w/2+.24
  for(let d=1;d<=length;d++){
    const x=q.x+sin(q.yaw)*d,z=q.z+cos(q.yaw)*d
    const a={...q,x,z}
    if(!inside(a,beam)||blockedByWall(a,s)||ctx.bodies.some(v=>carsTouch(a,v)))return false
    if(postContact(x,z,q.y,s.height,beam,ctx.state.poles))return false
    if(!marine(q.kind)&&nearWater(a,beam)&&q.y<1)return false
    const nose={x:x+sin(q.yaw)*s.d/2,z:z+cos(q.yaw)*s.d/2}
    if(postContact(nose.x,nose.z,q.y,s.height,beam,ctx.state.poles))return false
    if(ctx.walkers.some(b=>b.hp&&abs(b.y-q.y)<s.height&&gap(b,nose)<beam+.55))return false
  }
  return !['gunship','hoverbike','hovercar','vtol'].includes(q.kind)||poweredClear(q,ctx)
}
function roadSite(p,kind,ctx,roads){
  const spec=vehicleStats[kind],base=spec.w/2+1.32
  for(const radius of [base,base+.9,base+2,base+3.5,7,9,12,16,20,24,31,40,52,65]){
    for(let i=0;i<20;i++){
      const a=(p.yaw||0)+PI/10*(i%2?(i+1)/2:-i/2)
      const x=p.x+sin(a)*radius,z=p.z+cos(a)*radius,y=ground(x,z,p.y)
      if(abs(y-p.y)>.9||y<-.1&&p.y>=0)continue
      if(radius<14&&traceWall({x:p.x,y:p.y+1.1,z:p.z},{x:x-p.x,y:y-p.y,z:z-p.z},.35)<1)continue
      const street=roads.find(s=>x>=s.x1-s.w/2&&x<=s.x2+s.w/2&&z>=s.z1-s.w/2&&z<=s.z2+s.w/2)
      const yaw0=street?(street.x1===street.x2?0:PI/2):Math.round((p.yaw||0)*2/PI)*PI/2
      const heading=yaw0+(cos((p.yaw||0)-yaw0)<0?PI:0)
      for(const yaw of [heading,heading+PI,heading+PI/2,heading-PI/2]){
        const q={x,y,z,yaw,kind}
        if(!roadClear(q,spec,ctx))continue
        if(kind==='semi'&&!roadClear({...trailerPose(q),kind,trailer:true},{...spec,...spec.trailer},ctx))continue
        // Reserve the first second of travel, including narrow shafts
        // that may fit between the current and final vehicle footprints.
        if(!launchClear(q,spec,ctx))continue
        const point=boardingPoint(p,{...q,name:district(x,z)+'取車點'},ctx)
        if(point)return {place:q,point}
      }
    }
  }
  return null
}
// Allow for the slowest ground roll and clearance over the first buildings.
// Keep the airfield fallback when no straight, level street has a clear lane.
function streetRunway(p,kind,roads,ctx){
  const spec=craftStats[kind],radius=spec.w/2+.6
  if(runwayZone(p,20))return
  const lanes=[]
  for(const road of roads){
    if(road.w<13||road.w<spec.w+3||road.x1!==road.x2&&road.z1!==road.z2)continue
    const base=project(p,road)
    if(gap(p,base)>42)continue
    const horizontal=road.z1===road.z2
    for(const sign of [1,-1]){
      const dx=horizontal?sign:0,dz=horizontal?0:sign
      const yaw=Math.atan2(dx,dz)
      for(const d of [0,9,18,32]){
        const x=base.x+dx*d,z=base.z+dz*d
        if(min(x-6*dx,x+252*dx)<road.x1||max(x-6*dx,x+252*dx)>road.x2||
           min(z-6*dz,z+252*dz)<road.z1||max(z-6*dz,z+252*dz)>road.z2)continue
        const q={kind,x,z,y:ground(x,z,p.y),yaw}
        if(abs(p.y-q.y)>.8||gap(p,q)>45||gap(p,q)<size[kind]+1)continue
        lanes.push({q,dx,dz,score:gap(p,q)-4*cos(yaw-(p.yaw||0))})
      }
    }
  }
  for(const {q,dx,dz} of lanes.sort((a,b)=>a.score-b.score).slice(0,12)){
    if(!clearTraffic(q,size[kind],ctx)||!clearSurface({...q,local:true},size[kind],ctx.state))continue
    let clear=true
    for(let d=4;d<=252;d+=4){
      const at={...q,x:q.x+dx*d,z:q.z+dz*d}
      if(!clearTraffic(at,radius,ctx)||!clearSurface(at,radius,ctx.state)){clear=false;break}
    }
    if(!clear)continue
    const point=boardingPoint(p,{...q,street:true,name:district(q.x,q.z)+'大馬路起飛點'},ctx)
    if(point)return {place:q,point}
  }
}

function* candidates(p,kind) {
  if (!fixedWing(kind)&&!marine(kind)) {
    const start=max(2.6,size[kind]+1.14)
    // A basement has a solid roof. Place rotorcraft beyond the top of the
    // closest exit ramp rather than falling back to the distant airport.
    if(p.y<-.85)for(const lot of parking)if(abs(p.x-lot.x)<25&&abs(p.z-lot.z)<36){
      for(const setback of [3,10,18,26])for(const dx of [0,8,-8,16,-16]){
        const x=lot.x+dx,z=lot.z+36+start+setback
        yield {x,z,yaw:0,y:ground(x,z,0),kind,local:true,rampExit:true,exitX:lot.x,exitZ:lot.z+36,aroundCorner:true,name:'停車場坡道出口'}
      }
    }
    for(const radius of [start,start+1.4,start+3.2,10,13,17,22,27,34,42,52,64])for(let i=0;i<((kind==='tandem'||kind==='voidwalker'||kind==='skyfort')&&radius<20?72:24);i++){
      const angle=(p.yaw||0)+PI/((kind==='tandem'||kind==='voidwalker'||kind==='skyfort')&&radius<20?36:12)*(i%2?(i+1)/2:-i/2)
      const x=p.x+sin(angle)*radius,z=p.z+cos(angle)*radius
      yield {x,z,yaw:angle,y:ground(x,z,p.y),kind,local:true,aroundCorner:radius>13,name:district(x,z)+'空地'}
    }
  }
  // Along the river prefer a safe landing by the player's bank over a
  // marked pier further downstream. Test both banks and avoid bridge piers.
  if(marine(kind)){
    const coast=p.x< -630,right=p.x>=river.x
    const offsets=kind==='frigate'?[0,48,-48,96,-96,144,-144,192,-192,240,-240,288,-288,336,-336,384,-384]:
      [0,5,-5,11,-11,17,-17,24,-24,32,-32,42,-42,58,-58]
    for(const d of offsets){
      const z=p.z+d,sign=right?1:-1
      const x=coast?west-max(2.25,craftStats[kind].w/2+.65):river.x+sign*(river.w/2-max(2.25,craftStats[kind].w/2+.65))
      const pier=coast?{x:west+1.04,z,coast}:{x:river.x+sign*(river.w/2+1.04),z}
      if(abs(z)>limit-12||wetAt(pier.x,z)||ground(pier.x,z,0)>.3||onBridge(pier.x,z)&&p.y>=5)continue
      for(const yaw of (z>0?[PI,0]:[0,PI]))yield {kind,x,y:river.y,z,yaw,name:coast?'西岸泊位':'淡水河 · '+(right?'東':'西')+'岸',pier}
    }
  }
  const stands = kind==='jet'||craftStats[kind].runway ? runways : marine(kind) ? piers : kind==='hive' ? carrierPads : pads
  for (const s of [...stands].sort((a,b)=>gap(a,p)-gap(b,p))) {
    const x=s.pier?.coast?west-max(2.25,craftStats[kind].w/2+.55):s.pier?river.x+Math.sign(s.x-river.x)*(river.w/2-max(2.25,craftStats[kind].w/2+.55)):s.x
    yield {...s,kind,x,y:s.y ?? ground(s.x,s.z,0)}
  }
}

// Both the menu and the room use this search. The wire carries only a
// craft kind. On each accepted command the server recomputes the search
// synchronously, including all deliveries already made on this tick.
// Match the two M menu branches, independent of a vehicle's physics type.
export const boatModels='boat jetski catamaran yacht sub frigate seawolf storm kraken'.split(' ')
const airSea=new Set(['heli','tandem','gunship','jet','stealth','vtol','b2','mirage','bizjet',...boatModels])
export const airSeaSlot=kind=>airSea.has(kind)
export const sameSlot=(v,id,kind,order)=>v.summoned&&v.owner===id&&!!v.loan!==order&&
  (order||airSeaSlot(v.kind)===airSeaSlot(kind))

export function findCraftSite(p,kind,state,order=false) {
  const site=siteAt(p.x,p.z)
  if(site&&(!site.roof||p.y<Math.max(...site.floors.map(f=>f.y)))||p.y< -9&&tunnel(p.x,p.z))return null
  if (!p || !state || typeof kind!=='string' || !Object.hasOwn(fleetSpecs,kind)) return null
  const r = size[kind], ctx = {
    state,
    bodies:mobileBodies(state.vehicles,state.craft).filter(v=>!sameSlot(v,p.id,kind,order)),
    walkers:[...state.players.values(), ...state.npcs.values()].filter(a=>!a.vehicle)
  }
  const roads = streets.filter(s => p.x>s.x1-50 && p.x<s.x2+50 && p.z>s.z1-50 && p.z<s.z2+50)
  if(vehicleStats[kind]){
    // Restrict the many local footprint probes, keeping a one-second
    // approach horizon for crossing traffic even at top speed.
    ctx.bodies=ctx.bodies.filter(v=>abs(v.x-p.x)<195&&abs(v.z-p.z)<195)
    ctx.walkers=ctx.walkers.filter(v=>abs(v.x-p.x)<100&&abs(v.z-p.z)<100)
    return roadSite(p,kind,ctx,roads)
  }
  if(fighter(kind)){
    const street=streetRunway(p,kind,roads,ctx)
    if(street)return street
  }
  for (const q of candidates(p,kind)) {
    if(q.local){
      const slope=p.y>=0&&abs(terrain(q.x,q.z)-q.y)<.01&&abs(terrain(p.x,p.z)-p.y)<.1
      if((!q.rampExit&&abs(p.y-q.y)>(slope ? .9+gap(p,q)*.24 : .9))||runwayZone(q,r))continue
    }
    if(q.local&&kind==='voidwalker'){
      const s=craftStats[kind]
      for(const yaw of [0,PI/2,PI,-PI/2,q.yaw]){
        const site={...q,yaw}
        if(!roadClear(site,s,ctx)||!launchClear(site,s,ctx))continue
        const point=boardingPoint(p,site,ctx)
        if(point)return {place:site,point}
      }
      continue
    }
    if(q.local&&kind==='skyfort'){
      // Unlike a rotor the oblong flight deck never sweeps its bounding
      // circle on lift-off. Check its complete column in overlapping slices.
      const s=craftStats[kind]
      const headings=[0,PI/2,PI,-PI/2,q.yaw,q.yaw+PI/2]
      for(const yaw of headings){
        const site={...q,yaw}
        if(!roadClear(site,s,ctx)||!launchClear(site,s,ctx))continue
        if(!Array.from({length:9},(_,i)=>i*2-8).every(d=>clearSurface(
          {...site,x:site.x+sin(yaw)*d,z:site.z+cos(yaw)*d},5.17,state)))continue
        const point=boardingPoint(p,site,ctx)
        if(point)return {place:site,point}
      }
      continue
    }
    if(kind==='skycar'&&!q.local&&!wingClear(q,ctx.bodies))continue
    const twin=q.local&&kind==='tandem'
    if ((!twin&&!clearSurface(q,r,state)) || !clearTraffic(q,r,ctx)) continue
    if (q.local && !q.aroundCorner && traceWall({x:p.x,y:p.y+1.1,z:p.z},{x:q.x-p.x,y:q.y-p.y,z:q.z-p.z},.35)<1) continue
    if ((kind==='jet'||craftStats[kind].runway) && !launchLane(q,ctx)) continue
    if(marine(kind)&&!launchClear(q,craftStats[kind],ctx))continue
    if(q.local){
      const headings=[0,PI/2,-PI/2,PI].map(h=>h+q.yaw)
      if(twin)headings.push(0,PI/2,-PI/2,PI)
      const direction=headings.find(yaw=>
        (kind!=='skycar'||wingClear({...q,yaw},ctx.bodies))&&
        (!twin||clearSurface({...q,yaw},r,state))&&launchClear({...q,yaw},craftStats[kind],ctx))
      if(direction==null)continue
      q.yaw=direction
    }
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
