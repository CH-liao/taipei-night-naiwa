import { randomBytes } from 'node:crypto'
import {driverPose} from './public/boarding.js'
import { traceScene, traceGlass } from './public/rules.js'
import { stepSeconds, ticksPerPacket } from './public/sync.js'

const packet = stepSeconds * ticksPerPacket
export const maxRewind = .25

// A browser automatically echoes a WS control ping. Never use timestamps or
// target IDs from gameplay messages. A reply can satisfy one challenge only.
export class LatencyProbe {
  samples = []
  lastReply = performance.now()
  ping(now = performance.now()) {
    this.sent = now
    return this.challenge = randomBytes(12)
  }
  pong(data, now = performance.now()) {
    if (!this.challenge?.equals(data) || now < this.sent) return false
    this.challenge = null
    this.lastReply = now
    this.samples.push((now - this.sent) / 1000)
    if (this.samples.length > 5) this.samples.shift()
    // A single delayed reply must not buy a larger rewind window.
    const sorted = this.samples.slice().sort((a,b) => a-b)
    this.rtt = sorted[(sorted.length-1) >> 1]
    return true
  }
}

// The client renders other bodies one packet behind delivery. A shot takes
// another trip to the server and on average half a step to be processed.
export function rewindSeconds(rtt, interval=packet) {
  if (!Number.isFinite(rtt) || rtt < 0) return 0
  return Math.min(maxRewind, rtt + interval + stepSeconds/2)
}

const wrap = x => Math.atan2(Math.sin(x), Math.cos(x))
const bodyFields = ['rollLeft','pitch','vy','speed','steer','braking','age','hit','look','tumble','tumblePhase']
const carFields = ['pitch','bank','speed','accel','spin','pitchRoad','bankRoad','door0','door1','door2','door3']
function between(a, b, k, span) {
  const near = k < .5 ? a : b
  // Never invent a body crossing a teleport, a seat change, or a new life.
  if (!a || !b || !a.hp || !b.hp || a.vehicle !== b.vehicle || a.kind !== b.kind ||
      a.seat !== b.seat || a.roll || b.roll ||
      Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z) > 1+(a.seats||a.vehicle?80:30)*span) return near
  const pose = { ...near, x:a.x+(b.x-a.x)*k, y:a.y+(b.y-a.y)*k, z:a.z+(b.z-a.z)*k,
    yaw:a.yaw+wrap(b.yaw-a.yaw)*k }
  if(Number.isFinite(a.bodyYaw)&&Number.isFinite(b.bodyYaw))pose.bodyYaw=a.bodyYaw+wrap(b.bodyYaw-a.bodyYaw)*k
  for (const name of a.seats ? carFields : bodyFields) {
    if (name==='age' && (a.action !== b.action || a.age>b.age)) continue
    if (Number.isFinite(a[name]) && Number.isFinite(b[name])) pose[name]=a[name]+(b[name]-a[name])*k
  }
  if (Number.isFinite(a.gaitPhase) && Number.isFinite(b.gaitPhase)) {
    const phase = b.gaitPhase-a.gaitPhase
    pose.gaitPhase = (1+a.gaitPhase+(phase-Math.round(phase))*k)%1
  }
  // Packed stance channels are continuous except the leading foot. Leave
  // the original packets frozen and pick the nearest discrete foot.
  if (a.stride && b.stride) pose.stride=near.stride.map((v,i)=>
    i!==8 && Number.isFinite(a.stride[i]) && Number.isFinite(b.stride[i])
      ? a.stride[i]+(b.stride[i]-a.stride[i])*k : v)
  return pose
}

// Snapshots contain detached poses. Keep only the last few broadcast scenes,
// never mutate live actors during a trace, and share one scene across pellets.
export class ShotHistory {
  frames = []
  connections = new WeakMap()
  join(p, probe, time, hz=15) {
    this.connections.set(p,{probe,time,interval:1/hz})
  }
  setRate(p,hz) {
    const connection=this.connections.get(p)
    if(connection)connection.interval=1/hz
  }
  record(time, {players,npcs,vehicles,craft,poles,debris=[]}) {
    const bodies = new Map()
    for (const group of [players,npcs,vehicles,craft]) for (const a of group) bodies.set(a.id,a)
    for(const n of npcs){
      const car=n.dragged&&bodies.get(n.dragged.id)
      if(car)bodies.set(n.id,{...n,dragPose:driverPose(n.dragged,car,time)})
    }
    this.frames.push({time,bodies,debris:new Set(debris.map(p=>p.id)),poles:new Map(poles.map(p=>[p.id,p]))})
    // Mixed clients can produce either one- or two-tick gaps. Bound history
    // by elapsed simulation time, with one earlier pose for interpolation.
    while (this.frames.length>2 && this.frames[1].time<time-maxRewind) this.frames.shift()
  }
  prepare(world, shooter, {ignoreVehicle}={}) {
    const connection = this.connections.get(shooter)
    const delay = rewindSeconds(connection?.probe.rtt,connection?.interval)
    if (!delay || !shooter.hp || shooter.vehicle&&!ignoreVehicle) return
    const own=ignoreVehicle?.id
    const peers=rows=>own?rows.filter(a=>a.id!==own):rows
    const time = world.time-delay
    if (time<connection.time) return
    const i = this.frames.findIndex(frame=>frame.time+1e-8>=time)
    if (i<=0) return
    const a=this.frames[i-1], b=this.frames[i]
    if (b.time-a.time>packet*1.5) return
    const k=Math.min(1,(time-a.time)/(b.time-a.time))
    const near=k<.5?a:b
    const actors=[],vehicles=[],craft=[],live=new Map()
    for (const group of [world.actors,world.vehicles,world.craft]) {
      const rows = group===world.actors ? actors : group===world.vehicles ? vehicles : craft
      for (const current of group) {
        if (current===shooter || own&&(current.id===own||current.vehicle===own) || this.connections.get(current)?.time>time) continue
        const pose=between(a.bodies.get(current.id),b.bodies.get(current.id),k,b.time-a.time)
        if (!pose || own&&pose.vehicle===own) continue
        rows.push(pose)
        live.set(current.id,current)
      }
    }
    return {
      time,debris:near.debris,
      panes(start,end,salvo) {
        return traceGlass(start,end,vehicles,craft,live,salvo)
      },
      trace(source,origin,dir,range) {
        // The local shooter uses predicted movement. Start only at the
        // server's actual muzzle, then test historical poses AND occlusion.
        const hit=traceScene(source,origin,dir,range,vehicles,actors,craft,near.poles)
        const target=live.get(hit.target?.id)
        if(!own&&!hit.target)return hit
        // A car or falling post that now covers the muzzle must still block
        // the round. A victim moving into cover cannot erase a prior exposure.
        const distance=Math.hypot(hit.end.x-origin.x,hit.end.y-origin.y,hit.end.z-origin.z)
        const cover=traceScene(source,origin,dir,distance,peers(world.vehicles),[],peers(world.craft),world.poles)
        if (cover.post || cover.target && cover.target!==target) return cover
        // Do not transfer a historical occupant hit into another seat or
        // a new vehicle. A present-day hull above still intercepts the shot.
        if(!target?.hp||!target.seats&&(hit.target.vehicle!==target.vehicle||
            target.vehicle&&hit.target.seat!==target.seat))return {...hit,target:undefined,part:undefined}
        return {...hit,target}
      }
    }
  }
}
