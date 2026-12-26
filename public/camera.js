import {stepSeconds,ticksPerPacket} from './sync.js'
import {Vector3} from 'three'
import {cameraCar,eyeHeight,rayBox,seatPose,traceScene,weapons} from './rules.js'
import {walls,ground} from './map.js'

const dynamics=['steer','spin','slip','braking','accel','lateral','speed']
const interval=stepSeconds*ticksPerPacket
const {sin,cos,atan2,min,max,hypot}=Math

export function cameraAnchor(cars,me,view){
  const ride=cars.get(me.vehicle)
  view.rideYaw=ride?.yaw
  return ride?seatPose(ride,me.seat):view.pos
}

// Anticipate a corner before the centre ray reaches it. Always respect the hard
// stop, even during a fast mouse turn, and ease back out after the obstruction.
function wallRange(o,d,length){
  let hard=length,soft=length
  for(const b of walls){
    const x=o.x-b.x,z=o.z-b.z,y=o.y-b.base-b.h/2
    if(Math.abs(x)>b.w/2+length+1||Math.abs(z)>b.d/2+length+1)continue
    if(Math.abs(x)>b.w/2+.08&&x*d.x>0||Math.abs(z)>b.d/2+.08&&z*d.z>0||
       Math.abs(y)>b.h/2+.08&&y*d.y>0)continue
    hard=min(hard,rayBox(o,d,b,.07)-.07)
    if(rayBox(o,d,b,.76)>soft)continue
    for(let t=0;t<soft;t+=.15){
      const gap=max(0,Math.abs(x+d.x*t)-b.w/2,Math.abs(z+d.z*t)-b.d/2,Math.abs(y+d.y*t)-b.h/2)
      soft=min(soft,t+max(0,gap-.07)*7)
    }
  }
  return {hard:max(.045,hard),soft:max(.045,min(soft,hard))}
}

// Back, shoulder, lift, vertical field of view and melee framing.
const driving=[6.7,0,1.3,70,0],fighting=[2.6,1.8,.69,65,1],scoped=[.42,0,0,23,0]
const aiming=[1.72,.34,.16,47,0],standing=[3.55,.61,.24,65,0]
export function followCamera(camera){
  const pivot=new Vector3(),origin=new Vector3(),arm=new Vector3(),dir=new Vector3(),look=new Vector3()
  const foreground=new Set()
  const boarding=new Vector3()
  let mode,from,to,elapsed,range,ride
  return (pos,me,view,cars,dt)=>{
    if(!me){mode=null;return}
    const {yaw,pitch,aim}=view
    const seated=!!me.vehicle,melee=!seated&&me.weapon<2,scope=!seated&&aim&&me.weapon===6
    const goal=seated?driving:melee?fighting:scope?scoped:aim?aiming:standing
    origin.copy(pos)
    origin.y+=seated?1.5:eyeHeight(pos.crouch==null?me:pos)
    const reset=!mode||pivot.distanceToSquared(origin)>25
    if(reset){
      mode=[...goal];to=goal;elapsed=1
      pivot.copy(origin)
      boarding.set(0,0,0)
    }else{
      if(goal!==to){from=mode.slice();to=goal;elapsed=0}
      if(elapsed<1){
        elapsed=min(1,elapsed+dt/.22)
        const mix=elapsed*elapsed*(3-2*elapsed)
        for(let i=0;i<mode.length;i++)mode[i]=from[i]+(to[i]-from[i])*mix
      }
      if(seated){
        if(ride!==me.vehicle)boarding.copy(pivot).sub(origin)
        pivot.copy(origin).add(boarding.multiplyScalar(Math.exp(-dt*18)))
      }else{
        const y=pivot.y
        pivot.lerp(origin,1-Math.exp(-dt*31))
        pivot.y=y+(origin.y-y)*(1-Math.exp(-dt*15))
      }
    }
    ride=me.vehicle
    const [back,side,lift,fov,shoulder]=mode
    dir.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
    arm.set(-cos(yaw)*side,lift,sin(yaw)*side).addScaledVector(dir,-back)
    // Framing follows input only. Neither a nearer target nor a clipped arm turns the lens.
    look.copy(dir).addScaledVector(arm,-shoulder/3.1)
    arm.add(pivot).sub(origin)
    const length=max(.045,arm.length())
    arm.normalize()
    const {hard,soft}=wallRange(origin,arm,length)
    const desired=soft/length
    range=reset?desired:min(hard/length,range+(desired-range)*(1-Math.exp(-dt*(desired<range?26:9))))
    camera.position.copy(origin).addScaledVector(arm,range*length)
    const p=camera.position
    p.y=max(p.y,ground(p.x,p.z,pos.y)+.12)
    camera.lookAt(look.add(p))
    // Foreground traffic fades locally instead of pushing the camera through the player.
    foreground.clear()
    for(const v of cars.values()){
      const radius=range*length+4
      if(v.id===me.vehicle||Math.abs(v.x-origin.x)>radius||Math.abs(v.z-origin.z)>radius)continue
      if(cameraCar(origin,arm,v)<range*length)foreground.add(v.id)
    }
    return {fov,range:range*length,origin,dir,foreground}
  }
}

export function sight(camera,rig,me,state){
  const {origin,dir}=rig
  const gun=me.weapon>=2&&me.weapon<7
  const {target,end}=gun?traceScene(me,origin,dir,weapons[me.weapon].range,state.vehicles.values(),
    [...state.players.values(),...state.npcs.values()]):{end:origin.clone().addScaledVector(dir,me.weapon<2?1.7:12)}
  const point=new Vector3().copy(end).project(camera)
  return {target:target?.seats?undefined:target,point}
}

// The car, its occupants and the chase camera must all see the same transform.
// Play one packet behind the simulation, not behind the irregular arrival times.
export function poseTrack(){
  const history=[],displayed=new Map()
  let offset=0
  return (objects,t,{received,tick}={})=>{
    if(!Number.isFinite(received)){
      history.length=0
      displayed.clear()
      return objects // local replay already supplies a new pose each frame
    }
    const last=history.at(-1)
    const arrival=received/1000
    if(!last||received!==last.received||tick!==last.tick){
      const time=Number.isFinite(tick)?tick*stepSeconds:(last?.time??-interval)+interval
      const error=arrival-time-offset
      if(!last||time<=last.time||time-last.time>.25||Math.abs(error)>.25){
        history.length=0
        offset=arrival-time
        // Seed the first few frames when joining traffic already in motion.
        const start=new Map()
        for(const [id,v] of objects){
          const travel=last||v.action?0:(v.speed||0)*interval
          start.set(id,{...v,x:v.x-sin(v.yaw)*travel,z:v.z-cos(v.yaw)*travel})
        }
        history.push({time:time-interval,poses:start})
      }else offset+=max(-.002,min(.002,error*.06))
      // unpack() mutates existing objects in place.
      const poses=new Map()
      for(const id of displayed.keys())if(!objects.has(id))displayed.delete(id)
      for(const [id,v] of objects){
        const {x,y,z,yaw,kind,vehicle,roll,speed,airborne,vy}=v
        const pose={x,y,z,yaw,kind,vehicle,roll,speed,airborne,vy}
        if(v.seats)for(const field of dynamics)pose[field]=v[field]??0
        poses.set(id,pose)
        displayed.set(id,{...v})
      }
      history.push({time,poses,received,tick})
      if(history.length>3)history.shift()
    }
    const sample=t-offset-interval
    const i=history.length===3&&sample<history[1].time?0:history.length-2
    const from=history[i],to=history[i+1],span=to.time-from.time
    // Bridge up to half a packet of jitter. Do not keep driving on a lost link.
    const phase=max(0,min(sample-from.time,span+interval/2))/span
    for(const [id,v] of objects){
      const a=from.poses.get(id),b=to.poses.get(id)
      if(!a||!b||a.kind!==v.kind||a.vehicle!==v.vehicle||!v.hp&&v.action||a.roll||v.roll||hypot(a.x-b.x,a.y-b.y,a.z-b.z)>1+(v.seats?60:45)*span){
        continue
      }
      const k=b.speed?phase:min(1,phase)
      const turn=b.yaw-a.yaw
      const p=displayed.get(id)
      p.x=a.x+(b.x-a.x)*k
      p.y=a.y+(b.y-a.y)*k
      p.z=a.z+(b.z-a.z)*k
      p.yaw=a.yaw+atan2(sin(turn),cos(turn))*k
      if(v.seats)for(const field of dynamics){
        const start=a[field]??0
        p[field]=start+(b[field]-start)*min(k,1)
      }
      // Keep the jump pose until the displayed feet reach the landing, even during a shot.
      if(a.airborne||b.airborne){
        const u=min(1,k)
        p.y=a.y+(b.y-a.y)*u
        p.airborne=u<1?a.airborne||u>0:b.airborne
        p.vy=b.airborne?(a.airborne?a.vy+(b.vy-a.vy)*u:b.vy):u<1?a.vy:0
      }
    }
    return displayed
  }
}
