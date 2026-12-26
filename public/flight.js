import { craftStats, lockPoint, traceCar, traceWall } from './rules.js'
import { blockedByWall, carsTouch, velocity } from './driving.js'
import { airBounds, bounds, ground, water } from './map.js'

const { abs, sin, cos, min, max, hypot, atan2 } = Math
const clamp = (x, lo, hi) => max(lo, min(hi, x))
const approach = (x, target, delta) => x + clamp(target - x, -delta, delta)
const wrap = a => atan2(sin(a), cos(a))
const wet = (x, z) => water.find(r => abs(x - r.x) <= r.w / 2 && abs(z - r.z) <= r.d / 2)
const channel=water[0]
const banks={
  minX:channel.x-channel.w/2,maxX:channel.x+channel.w/2,
  minZ:channel.z-channel.d/2,maxZ:channel.z+channel.d/2
}

// Measure the distance on the flight path, rather than to the nearest edge.
// This keeps the guide quiet when cruising parallel to a quay.
export function boundaryGuide(v){
  const kind=v?.kind,stat=craftStats[kind]
  if(!stat)return null
  const boat=kind==='boat',b=boat?banks:airBounds
  const dx=sin(v.yaw),dz=cos(v.yaw)
  const dist=(p,d,lo,hi)=>abs(d)<1e-6?Infinity:((d<0?lo:hi)-p)/d
  const x=dist(v.x,dx,b.minX,b.maxX),z=dist(v.z,dz,b.minZ,b.maxZ)
  const distance=max(0,min(x,z)-stat.d*.5)
  const turning=Number.isFinite(v.assist)
  if(!turning&&(v.speed<3&&distance>4||distance>max(boat?26:38,v.speed*(boat?3:4))))return null
  const heading=turning?v.assist:boat?
    (z<x?(dz>0?Math.PI:0):atan2(channel.x-v.x,dz>=0?104:-104)):
    atan2(airportAim.x-v.x,airportAim.z-v.z)
  return {distance,turning,heading,bank:boat&&x<z}
}
const airportAim={x:0,z:144}

function guideInput(v,input){
  const i=input??{},boat=v.kind==='boat'
  if(!input||i.z<0||(!i.z&&v.speed<3)||(boat&&i.brake)){
    v.assist=null
    return input
  }
  const guide=boundaryGuide(v)
  // Preserve precise low-speed approaches to the quay. Coasting or
  // braking lets the skipper dock even if a return manoeuvre had begun.
  if(guide?.bank&&v.speed<8&&!guide.turning)return input
  if(boat&&!i.z&&v.speed<8){
    v.assist=null
    return input
  }
  if(!guide||!guide.turning&&guide.distance>v.speed*(v.kind==='jet'?1.72:boat?1.46:1.28)+4)return input
  let error=wrap(guide.heading-v.yaw)
  if(abs(error)<(boat?.028:.12)){
    v.assist=null
    return input
  }
  // At a bend, commit to the side with room for a full turning circle,
  // even when going the other way would be a few degrees shorter.
  if(boat&&abs(error)>1.57){
    if(!guide.turning)v._.turnSide=Math.sign((channel.x-v.x)*cos(v.yaw))||1
    error=abs(error)*(v._.turnSide||1)
  }
  v.assist=guide.heading
  return {...input,sprint:false,x:-clamp(error*1.8,-1,1),z:Math.min(i.z||0,.78)}
}

export function parkedCraft(pos, i) {
  const { kind, x, z, yaw } = pos, stat = craftStats[kind]
  return {
    id: 'c' + i, kind, x, y: pos.y ?? ground(x, z), z, yaw,
    seats: Array(stat.seats).fill(null), hp: stat.hp, respawn: 0, broken: 0, grounded: true,
    speed: 0, spin: 0, lateral: 0, vy: 0, steer: 0, pitch: 0, bank: 0, roll: 0, rpm: 0,
    target: null, lock: 0, cooldown: 0, assist:null,
    _: { home: pos, index: i, abandoned: 0, crash: 0 }
  }
}

// Game controls are speed and climb requests. Momentum, yaw rate and the
// approach to level flight use the server's clock, never client positions.
function controls(v, input, dt) {
  const boat = v.kind === 'boat', jet = v.kind === 'jet', light = v.kind === 'hoverbike'
  const i = input ?? {}, throttle = i.z || 0, turn = -(i.x || 0)
  const top = craftStats[v.kind].speed * (i.sprint ? 1 : .8)
  const target = throttle > 0 ? throttle * top : jet && !v.grounded ? 0 : throttle * (boat ? 7 : jet ? 5 : 12)
  const brake = boat && i.brake
  const coasting = !throttle && !brake
  const drive = boat ? 10 : light ? 24 : jet ? 18 : 13
  const resistance = jet && !v.grounded ? 1.6 : boat ? 5 : light ? 14 : 9
  v.speed = approach(v.speed, brake ? 0 : target, dt * (brake ? 23 : coasting ? resistance : drive))
  const steering = boat ? 1.3 : light ? 2.25 : jet ? 1.27 : 1.6
  const rudder = boat ? clamp(abs(v.speed) / 4, .28, 1) * (v.speed < 0 ? -1 : 1) : 1
  v.steer = approach(v.steer, turn, dt * (light ? 8 : 5))
  v.spin = approach(v.spin, steering * v.steer * rudder, dt * (jet || boat ? 4 : 7))
  v.yaw = wrap(v.yaw + v.spin * dt)
  v.lateral = approach(v.lateral, -v.spin * v.speed * (boat ? .18 : jet ? .035 : .08), dt * 16)
  v.rpm = approach(v.rpm, input ? .45 + .55 * abs(v.speed) / craftStats[v.kind].speed : 0, dt * 1.5)
  const vertical = (i.jump ? 1 : 0) - (i.crouch ? 1 : 0)
  let climb = vertical * (jet ? 17 : light ? 13 : 10)
  // A jet must have runway speed. Releasing the climb key levels the nose,
  // while slowing below lift speed or losing the pilot makes it descend.
  if (!input || (jet && v.speed < (v.grounded ? 14 : 10))) climb = -6
  if (boat) climb = 0
  v.vy = approach(v.vy, climb, dt * (light ? 32 : 21))
  const speed = v.speed / top
  const pitch = boat ? speed * .07 : jet ? atan2(v.vy, max(20, v.speed)) : -.14 * speed + .006 * v.vy
  const bank = -v.spin * (boat ? .09 : light ? .22 : jet ? .52 : .17)
  const tilt = boat ? 1 : clamp(v.y / 2, 0, 1)
  v.pitch = approach(v.pitch, pitch * tilt, dt * 1.1)
  v.bank = approach(v.bank, bank * tilt, dt * 1.8)
}

// Low-speed docking, reversing and last-second steering can still reach a
// map edge. Keep the hull inside without dispatching a collision event.
function contain(v,stat,limits){
  const s=abs(sin(v.yaw)),c=abs(cos(v.yaw))
  const rx=(stat.w*c+stat.d*s)/2+.001,rz=(stat.w*s+stat.d*c)/2+.001
  const x=clamp(v.x,limits.minX+rx,limits.maxX-rx),z=clamp(v.z,limits.minZ+rz,limits.maxZ-rz)
  if (x !== v.x || z !== v.z) {
    v.speed *= .78
    v.lateral *= .55
  }
  v.x = x
  v.z = z
}

export function validLanding(v) {
  return v.x >= bounds.minX && v.x <= bounds.maxX && v.z >= bounds.minZ && v.z <= bounds.maxZ && !wet(v.x, v.z)
}

// Sweep in increments below half a metre. A blocked horizontal step can
// still climb free, and a blocked climb can fly back out under a bridge.
export function navigate(v, input, dt, bodies, onImpact, onMove) {
  const stat = craftStats[v.kind], boat = v.kind === 'boat'
  const count = Math.ceil(dt * 120), h = dt / count
  const guided=guideInput(v,input)
  for (let step = 0; step < count && v.hp; step++) {
    const prev = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }
    controls(v, guided, h)
    const vel = velocity(v)
    v.x += vel.x * h
    v.z += vel.z * h
    contain(v,stat,boat?banks:airBounds)
    if(boat)v.y=channel.y
    else {
      const floor = validLanding(v) ? ground(v.x, v.z, prev.y) : 1
      v.y = clamp(v.y + v.vy * h, floor, airBounds.maxY - stat.height)
      if (v.y <= floor || v.y + stat.height >= airBounds.maxY) v.vy = 0
    }
    let other
    const blocked = () => blockedByWall(v, stat, prev, airBounds) ||
      (other = bodies.find(u => u !== v && carsTouch(v, u, prev)))
    if (blocked()) {
      const speed = hypot(v.speed, v.lateral), climb = v.vy
      const obstacle = other
      const horizontal = { x: v.x, z: v.z, yaw: v.yaw }, y = v.y
      Object.assign(v, prev, { y })
      if (!boat && blocked()) {
        Object.assign(v, horizontal, { y: prev.y })
        v.vy = 0
        if (blocked()) Object.assign(v, prev)
        onImpact(abs(climb), obstacle)
      } else {
        v.speed = speed > 4 ? -.1 * v.speed : 0
        v.spin = v.lateral = 0
        onImpact(speed, obstacle)
      }
    }
    v.grounded = boat || validLanding(v) && v.y <= ground(v.x, v.z, v.y) + .005 && abs(v.vy) < .1
    if (v.hp && !onMove(prev)) break
  }
}

export function bearing(a, b) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z
  const dist = hypot(x, y, z) || .0001
  return { x: x/dist, y: y/dist, z: z/dist, dist }
}

// Select the visible object under the view direction. A slightly wider
// retention cone avoids losing a moving target on a single input packet.
export function acquire(v, origin, aim, actors, bodies, eligible) {
  if (!aim?.aim) return
  const yaw = aim.yaw ?? v.yaw, pitch = aim.pitch || 0
  if (abs(wrap(yaw - v.yaw)) > 1.45) return
  const dx = sin(yaw)*cos(pitch), dy = sin(pitch), dz = cos(yaw)*cos(pitch)
  let best, score = Infinity
  function consider(a) {
    if (eligible && !eligible(a)) return
    if (a === v || !a.hp || a.vehicle || a.protect) return
    const d = bearing(origin, lockPoint(a))
    if (d.dist < 2 || d.dist > 90) return
    const current = v.target === a.id
    const error = 1 - (dx*d.x + dy*d.y + dz*d.z)
    if (error > (current ? .035 : .014)) return
    const cost = error + d.dist * .00004 - (current ? .012 : 0)
    if (cost >= score || traceWall(origin, d) < d.dist) return
    for (const u of bodies) if (u !== v && u !== a && traceCar(origin, d, u) < d.dist) return
    best = a
    score = cost
  }
  for (const a of actors) consider(a)
  for (const body of bodies) consider(body)
  return best
}
