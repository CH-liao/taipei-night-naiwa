import {cornerDistance} from './sky-collision.js'
import {categoryOf} from './arsenal.js'
import { crossing } from './obstacles.js'
import { ground, nearbyWalls, water } from './map.js'
import { submerged } from './world-regions.js'
import { westLip } from './water-climb.js'
import { carTop, bodyRadius, needsRest, playerHeight, walkBody } from './rules.js'
import { stepSeconds } from './sync.js'

const { abs, max, min, hypot } = Math
const gravity = 19
// A new press just before contact can launch on the first grounded step.
export const jumpBufferMs = 360

// Rotating a diagonal keyboard vector can put just one axis outside [-1,1].
// Scale both axes together, including for out-of-range network input.
export function walkAxes(input) {
  const x = Number.isFinite(input.x) ? input.x : 0
  const z = Number.isFinite(input.z) ? input.z : 0
  const scale = max(abs(x), abs(z))
  if (!scale) return { x: 0, z: 0 }
  const length = hypot(x / scale, z / scale)
  return { x: x / scale / length, z: z / scale / length }
}

// Use the same rounded corners and top tolerance as moveBody.
function overlaps(a, wall) {
  const x = max(0, abs(wall.x - a.x) - wall.w / 2)
  const z = max(0, abs(wall.z - a.z) - wall.d / 2)
  return x * x + z * z < bodyRadius(a) ** 2 && (!wall.cuts || cornerDistance(wall,a.x,a.z)<bodyRadius(a))
}

export function supportHeight(a, previous = a.y, changes, vehicles) {
  let floor = ground(a.x, a.z, previous)
  const step=crossing(a.x,a.z,bodyRadius(a),changes,previous,playerHeight(a))
  if(step>0&&Number.isFinite(step))floor=max(floor,step)
  if(vehicles&&previous>floor+.2&&!a.role){
    for(const v of vehicles.values()){
      if(abs(v.x-a.x)>9||abs(v.z-a.z)>9||previous-v.y<.25)continue
      const top=carTop(v,a.x,a.z,.18)
      if(top>floor&&(!a.airborne||a.vy<=0)&&top<=previous+(a.airborne?.012:.16))floor=top
    }
  }
  if (previous <= floor) return floor
  for (const wall of nearbyWalls(a.x,a.z)) {
    // The boarding ramp already provides the continuous walking surface.
    if(wall.signal&&changes?.has?.(wall.signal))continue
    if(wall.airliner&&wall.style==='step')continue
    const top = wall.base + wall.h
    if (top > floor && top <= previous + .01 && overlaps(a, wall)) floor = top
  }
  return floor
}

export function land(a, floor = supportHeight(a)) {
  a.y = floor
  a.airborne = false
  a.vy = 0
}

export function limitCeiling(a, from) {
  if (a.y <= from) return
  const height = playerHeight(a)
  for (const wall of nearbyWalls(a.x,a.z)) {
    if (wall.base < from + height || wall.base >= a.y + height || !overlaps(a, wall)) continue
    a.y = wall.base - height
    a.vy = 0
  }
}

function fly(a, dt) {
  const from = a.y
  // Continuous interpolation of y += vy*step, vy -= gravity*step at 30 Hz.
  const rise = dt * (a.vy + gravity * (stepSeconds - dt) / 2)
  a.y += a.vy > 0 ? rise : min(0, rise)
  a.vy -= gravity * dt
  limitCeiling(a, from)
}

// Ground contact and flight are independent of the upper-body action.
export const sprintSpeed=9
export function movePlayer(a, input, dt, actors, vehicles, { jump, dodge, roll, stun } = {}, changes,tail) {
  const from = a.y
  if (!a.airborne) a.crouch = !!input.crouch
  a.aim = !!input.aim && !a.reload && !stun
  a.exhausted = needsRest(a)
  if (jump && !a.webbed && !a.airborne && !dodge && !stun) {
    a.airborne = true
    a.vy = 6.5
  }
  if (a.airborne) fly(a, dt)

  const approaching=a.speed>.01
  a.speed = 0
  let ran=false
  for(let i=0;i<(tail?.segments.length??1);i++){
    const seg=tail?.segments[i],travel=seg?.input??input,seconds=seg?.seconds??dt
    if(stun||a.webbed||(!dodge&&!travel.x&&!travel.z))continue
    const sprint=travel.sprint&&!a.crouch&&!a.aim&&!a.exhausted&&!dodge
    const { x, z } = dodge ? { x: Math.sin(roll), z: Math.cos(roll) } : walkAxes(travel)
    const scale=a.weapon===19?(input.fire?.4:.7):1
    const speed = dodge ? 10 : scale*(a.crouch ? 2.2 : a.aim ? (categoryOf(a.weapon)===2?3.25:2.7) : sprint ? sprintSpeed : 4.5)
    const ox = a.x, oz = a.z
    walkBody(a, x * speed * seconds, z * speed * seconds, actors, vehicles, null, changes, true,approaching,from)
    const moved = hypot(a.x - ox, a.z - oz)
    if(sprint&&moved>seconds*.01){
      ran=true
      if(tail)tail.run+=seconds
    }
    if (!tail?.stopped&&moved>seconds*.01) a.speed = moved >= speed * seconds - 1e-9 ? speed : moved / seconds
  }
  const floor = submerged(a.x,a.z,max(from,a.y))&&a.x>=westLip(a.z) ?
    water[0].y : supportHeight(a, max(from, a.y), changes,vehicles)
  if (!a.airborne && a.y > floor + .2) {
    a.airborne = true
    a.vy = -.1
  }
  if (!a.airborne || a.y <= floor) land(a, floor)
  return ran
}
