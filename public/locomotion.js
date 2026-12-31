import {onSurfaceDeck} from './abyss.js'
import {gravityRoom} from './eclipse.js'
import {passageStop} from './lab-passages.js'
import {poolAt,inShaft} from './exploration.js'
import {isRiver} from './world-coast.js'
import {cornerDistance} from './sky-collision.js'
import {trackTop} from './rides.js'
import {WEAPON,categoryOf} from './arsenal.js'
import { crossing } from './obstacles.js'
import { ground, nearbyWalls, water } from './map.js'
import { submerged,rampCeiling } from './world-regions.js'
import { westLip } from './water-climb.js'
import { carTop, bodyRadius, playerHeight, walkBody } from './rules.js'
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
  // The lift moves riders before walking. Preserve its sampled height during
  // local prediction instead of snapping grounded feet to the pit bottom.
  if(inShaft(a.x,a.z)&&!a.airborne&&a.y>=-16&&a.y<=0)return a.y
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
    if(wall.campusSlope||wall.rampPlane||wall.track||wall.airliner&&wall.style==='step')continue
    const top = wall.base + wall.h
    if (top > floor && top <= previous + .01 && overlaps(a, wall)) floor = top
  }
  return floor
}

// Sample at the feet, including over-water flight decks. Use the same
// surface for an exit decision and every subsequent falling step.
export function landingHeight(a,previous,changes,vehicles){
  if(a.x< -1500&&previous>=.39&&onSurfaceDeck(a.x,a.z,bodyRadius(a)))return supportHeight(a,previous,changes,vehicles)
  if(!poolAt(a.x,a.z)&&submerged(a.x,a.z,previous)&&(!isRiver(a.x,a.z)||a.x>=westLip(a.z))){
    let floor=water[0].y
    if(vehicles&&previous>3)for(const v of vehicles.values()){
      if(v.kind!=='skyfort'||v.y>previous)continue
      const top=carTop(v,a.x,a.z)
      if(top>floor&&top<=previous+.012)floor=top
    }
    return floor
  }
  return supportHeight(a,previous,changes,vehicles)
}

export function land(a, floor = supportHeight(a)) {
  a.y = floor
  a.airborne = false
  a.vy = 0
}

// A low opening must not trap a player who releases crouch inside it.
function needsCrouch(a){
  if(!a.crouch&&!a.rollLeft)return false
  if(a.y+1.83>rampCeiling(a.x,a.z,a.y,bodyRadius(a)))return true
  for(const b of nearbyWalls(a.x,a.z)){
    if(b.base>=a.y+1.39&&b.base<a.y+1.83&&overlaps(a,b))return true
  }
  return false
}

export function limitCeiling(a, from) {
  if (a.y <= from) return
  const height = playerHeight(a)
  const ceiling=rampCeiling(a.x,a.z,from,bodyRadius(a))
  if(from+height<=ceiling+1e-8&&a.y+height>ceiling){
    a.y=ceiling-height
    a.vy=0
  }
  for (const wall of nearbyWalls(a.x,a.z)) {
    const base=wall.track?trackTop(wall,a.x,a.z)-wall.track.h:wall.base
    if (base < from + height || base >= a.y + height || !overlaps(a, wall)) continue
    a.y = base - height
    a.vy = 0
  }
}

// Recover contact velocity at the crossed support plane, before land()
// clears vy. The integrator stores vertical speed half a tick behind.
export const descentGravity=gravity*1.28
export function touchdownSpeed(a,floor){
  const velocity=Math.min(0,a.vy+gravity*stepSeconds/2)
  return Math.sqrt(Math.max(0,velocity*velocity-2*descentGravity*Math.max(0,floor-a.y)))
}
export function fly(a, dt) {
  const from = a.y
  // Split at the apex so a 120 Hz renderer and a 30 Hz server
  // integrate the same arc even across the change of gravity.
  const v=a.vy+gravity*stepSeconds/2
  const up=min(dt,max(0,v/gravity)),fall=dt-up
  a.y+=up*(v-gravity*up/2)+fall*(min(v,0)-gravity*.64*fall)
  a.vy-=gravity*(up+1.28*fall)
  limitCeiling(a, from)
}

// Ground contact and flight are independent of the upper-body action.
export const sprintSpeed=9
export function movePlayer(a, input, dt, actors, vehicles, state = {}, changes,tail) {
  const {jump,dodge,roll,stun}=state
  const from = a.y
  if(!a.airborne){
    a.crouch=!!input.crouch||needsCrouch(a)
    a.grace=0
  }
  if(a.airborne&&a.shortJump&&input.jump===false&&a.vy>0){
    a.vy*=.55
    a.shortJump=false
  }
  a.aim = !!input.aim && !a.reload && !stun
  if (jump && !a.webbed && (!a.airborne||a.grace>0) && !dodge && !stun) {
    a.airborne = true
    a.vy = 6.5
    a.grace=0
    a.shortJump=true
  }
  if(a.grace)a.grace=max(0,a.grace-dt)
  const mode=a.lab?.gravity&&gravityRoom(a)?a.lab.pulseMode??a.lab.gravity:0
  // During the downward pulse cap descent before the lab floor. Holding
  // crouch also lets an inverted player reach the low doorway unaided.
  const settling=mode===0&&a.lab?.gravity===4&&a.airborne&&gravityRoom(a)
  if(mode===2||mode===3||mode===1&&a.airborne||settling){
    a.airborne=true
    const v=a.vy||0
    if(mode===3||mode===2&&input.crouch){
      const target=input.crouch?-3:input.jump?3:0
      a.vy=target+(v-target)*Math.exp(-7*dt)
    }else if(settling)a.vy=max(-7,v-19*dt)
    else a.vy=min(4,v+dt*(mode===2?10:-4))
    a.y+=(v+a.vy)*dt/2
    // Reserve a camera boom above the standing rig under the B2 slab.
    // Do not snap a descending player already above the operating range.
    if(a.y> -11.4&&a.y>from){a.y=max(-11.4,from);a.vy=0}
    limitCeiling(a,from)
  }else if (a.airborne) fly(a, dt)

  const approaching=a.speed>.01
  a.speed = 0
  let ran=false
  for(let i=0;i<(tail?.segments.length??1);i++){
    const seg=tail?.segments[i],travel=seg?.input??input,seconds=seg?.seconds??dt
    if(stun||a.webbed){a.walkX=a.walkZ=0;continue}
    const sprint=travel.sprint&&!a.crouch&&!a.aim&&!dodge
    const { x, z } = dodge ? { x: Math.sin(roll), z: Math.cos(roll) } : walkAxes(travel)
    const scale=a.weapon===WEAPON.GATLING?(input.fire?.4:.7):1
    const speed = poolAt(a.x,a.z)?1.86:dodge ? 10 : scale*(a.crouch ? 2.2 : a.aim ? (categoryOf(a.weapon)===2?3.25:2.7) : sprint ? sprintSpeed : 4.5)
    const ox=a.x,oz=a.z
    // Integrate the ramp, including the constant-velocity remainder. A
    // render substep and a full server step cover the same distance.
    let oldX=a.walkX||0,oldZ=a.walkZ||0
    if(!a.airborne&&oldX*x+oldZ*z<0)oldX=oldZ=0
    const tx=x*speed,tz=z*speed,dx=tx-oldX,dz=tz-oldZ
    const delta=hypot(dx,dz),previous=hypot(oldX,oldZ)
    if(tx||tz||!previous)a.stopRate=0
    else a.stopRate||=max(4.5,previous)/.068
    const ramp=a.airborne?max(4.5,speed)*.4/.08:
      !tx&&!tz?a.stopRate:(previous>speed?sprintSpeed:speed)/.078
    const duration=dodge||!delta||!a.airborne&&previous>0&&sprint&&previous<=4.5&&a.wasWalking?0:delta/ramp
    a.wasWalking=!sprint&&(x!==0||z!==0)
    const u=duration?min(1,seconds/duration):1
    const blend=1-(1-u*.5)*min(duration,seconds)/seconds
    a.walkX=oldX+dx*u;a.walkZ=oldZ+dz*u
    const mx=(oldX+dx*blend)*seconds,mz=(oldZ+dz*blend)*seconds
    if(!mx&&!mz)continue
    walkBody(a,mx,mz,actors,vehicles,null,changes,true,approaching,from)
    if(a.y< -2)passageStop(a,ox,oz)
    if(abs(a.x-ox-mx)>.0001)a.walkX=0
    if(abs(a.z-oz-mz)>.0001)a.walkZ=0
    if(dodge)a.walkX=a.walkZ=0
    const moved = hypot(a.x - ox, a.z - oz)
    if(sprint&&(x||z)&&moved>seconds*.01)ran=true
    if(moved>seconds*.01)a.speed=dodge?10:hypot(a.walkX,a.walkZ)
  }
  const floor = landingHeight(a,max(from,a.y),changes,vehicles)
  if (!a.airborne && a.y > floor + .2) {
    a.airborne = true
    a.vy = -.1
    a.grace=.11
  }
  if (!a.airborne || a.y <= floor){
    if(a.airborne){
      if(a._===state)state.touchdown=touchdownSpeed(a,floor)
      a.crouch=!!input.crouch||needsCrouch(a)
    }
    land(a, floor)
    a.shortJump=false
    a.grace=0
  }
  return ran
}
