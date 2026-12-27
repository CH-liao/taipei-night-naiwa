import {stepSeconds,ticksPerPacket} from './sync.js'
import {Vector3} from 'three'
import {cameraCar,contactRange,eyeHeight,rayBox,seatPose,traceScene,vehicleStats} from './rules.js'
import {blockedByWall} from './driving.js'
import {motorBounds} from './roadside.js'
import {nearbyWalls,ground} from './map.js'

const dynamics=['pitch','bank','rpm','steer','spin','slip','braking','accel','lateral','speed','spring','pitchRoad','bankRoad']
const interval=stepSeconds*ticksPerPacket
const {sin,cos,atan2,min,max,hypot}=Math

export function cameraAnchor(cars,me,view,craft){
  const ride=cars.get(me.vehicle)??craft?.get(me.vehicle)
  view.rideYaw=ride?.yaw
  return ride?seatPose(ride,me.seat):view.pos
}

// A point ray jumps from full extension to the near face as a pillar
// crosses it. Also test a widening envelope around the path: a camera arm
// of length L needs (L-t)/slope clear space at distance t from the player.
// The tightest point anticipates occlusion before the centre line hits.
function wallRange(o,d,length){
  const slope=1.42,margin=.145,near=.079
  let hard=length,soft=length
  for(const b of nearbyWalls(o.x,o.z,length+.3)){
    const x=o.x-b.x,z=o.z-b.z,w=b.w/2,l=b.d/2
    if(Math.abs(x)>w+length+.3||Math.abs(z)>l+length+.3)continue
    const y=o.y-b.base-b.h/2,h=b.h/2
    if(Math.abs(y)>h+length+.3)continue
    hard=min(hard,rayBox(o,d,b,near)-.052)
    const radius=soft/slope+margin
    if(rayBox(o,d,b,radius)>soft)continue
    for(let t=0;t<soft;t+=.082){
      const gap=max(0,Math.abs(x+d.x*t)-w-margin,Math.abs(z+d.z*t)-l-margin,
        3.8*(Math.abs(y+d.y*t)-h-margin))
      soft=min(soft,t+slope*gap)
    }
  }
  return {hard:max(0,hard),soft:max(0,min(soft,hard))}
}

// Back, shoulder, lift and vertical lens angle. Offsets change the composition
// by parallax alone. The viewing direction and the shot always share yaw/pitch.
const driving=[6.7,0,1.3,70],fighting=[2.68,1.02,.16,60],scoped=[.42,0,0,23]
const aiming=[1.55,.43,.115,44],standing=[3.45,1.02,.16,60]
const largeRide=[10.6,0,1.85,72],runway=[13.8,0,2.15,72],bikeAim=[4.85,.4,.58,58]
const setting=(value,defaultValue,lo,hi)=>Number.isFinite(value)?max(lo,min(hi,value)):defaultValue

export function followCamera(camera){
  const pivot=new Vector3(),origin=new Vector3(),arm=new Vector3(),dir=new Vector3(),look=new Vector3()
  const foreground=new Set()
  const boarding=new Vector3()
  let mode,from,to,elapsed,range,ride,seat,wasAlive,wasRear,hidden
  return (pos,me,view,cars,dt,craft)=>{
    if(!me){mode=null;return}
    const {pitch,aim,settings}=view
    const seated=!!me.vehicle,rear=seated&&!!view.rear
    const yaw=view.yaw+(rear?Math.PI:0)
    // Reverse from the external chase mount so that seat backs, rear
    // pillars and the passenger cannot block the driver's quick check.
    const firstPerson=!!settings?.firstPerson&&!rear
    const shoulder=settings?.shoulder===-1?-1:1
    const zoom=setting(settings?.distance,1,.65,1.4)
    const lens=setting(settings?.fov,60,50,85)
    const melee=!seated&&me.weapon<2,scope=!seated&&aim&&me.weapon===6
    const mount=craft?.get(me.vehicle),kind=mount?.kind
    const wide=mount&&kind!=='hoverbike'&&!firstPerson
    const chase=kind==='jet'?runway:wide?largeRide:kind==='hoverbike'&&aim?bikeAim:driving
    const goal=seated?chase:melee?fighting:scope?scoped:aim?aiming:standing
    const aspect=min(1,camera.aspect/1.2)
    const offset=firstPerson?0:zoom
    const fov=scope?23:firstPerson&&seated?lens:
      goal===aiming||goal===bikeAim?goal[3]*lens/60:min(85,goal[3]+lens-60)
    const next=[goal[0]*offset,goal[1]*offset*shoulder*aspect,goal[2]*offset,fov]
    origin.copy(wide?mount:pos)
    origin.y+=wide?1.18:seated?firstPerson?1.06:1.5:eyeHeight(pos.crouch==null?me:pos)
    const alive=me.hp!==0
    const reset=!mode||pivot.distanceToSquared(origin)>25||alive&&!wasAlive||seated&&ride===me.vehicle&&wasRear!==rear
    wasAlive=alive
    wasRear=rear
    if(reset){
      mode=next.slice();to=next;elapsed=1
      pivot.copy(origin)
      boarding.set(0,0,0)
    }else{
      if(next.some((v,i)=>v!==to[i])){from=mode.slice();to=next;elapsed=0}
      if(elapsed<1){
        elapsed=min(1,elapsed+dt/(goal===aiming?.155:.22))
        const mix=elapsed*elapsed*(3-2*elapsed)
        for(let i=0;i<mode.length;i++)mode[i]=from[i]+(to[i]-from[i])*mix
      }
      if(seated){
        if(ride!==me.vehicle)boarding.copy(pivot).sub(origin)
        else if(seat!==me.seat){
          // The near-wall arm scales all offsets. Preserve the old seat's
          // apparent position before the blend, with a bounded correction.
          boarding.copy(pivot).sub(origin).multiplyScalar(1/max(.4,range))
        }
        pivot.copy(origin).add(boarding.multiplyScalar(Math.exp(-dt*18)))
      }else{
        const y=pivot.y
        pivot.lerp(origin,1-Math.exp(-dt*31))
        pivot.y=y+(origin.y-y)*(1-Math.exp(-dt*15))
      }
    }
    ride=me.vehicle
    seat=me.seat
    const [back,side,lift]=mode
    dir.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
    arm.set(-cos(yaw)*side,lift,sin(yaw)*side).addScaledVector(dir,-back)
    arm.add(pivot).sub(origin)
    if(firstPerson&&!seated){
      // Preserve the vertical landing and crouch damper. Eliminate lateral
      // following error at eye level, even on a fast direction change.
      arm.x-=(pivot.x-origin.x)*elapsed
      arm.z-=(pivot.z-origin.z)*elapsed
    }
    // Lift the requested camera point first so that the hard and soft
    // checks both use the final ray, including at steep upward pitches.
    arm.y=max(arm.y,(me.swimming?-.52:ground(origin.x+arm.x,origin.z+arm.z,pos.y))+.12-origin.y)
    const length=arm.length()
    arm.normalize()
    if(length<1e-6)range=1
    else{
      const {hard,soft}=wallRange(origin,arm,length)
      const desired=soft/length
      const response=desired<range?35:6.8
      range=reset?desired:min(hard/length,range+(desired-range)*(1-Math.exp(-dt*response)))
    }
    camera.position.copy(origin).addScaledVector(arm,range*length)
    const p=camera.position
    camera.lookAt(look.copy(dir).add(p))
    // Hysteresis prevents the local body from blinking in and out while
    // skimming a column, a door frame or the edge of a market stall.
    hidden=firstPerson||!seated&&(scope||range*length<(hidden&&!reset?1.38:1.15))
    // Foreground traffic fades locally instead of pushing the camera through the player.
    foreground.clear()
    function occludes(v){
      const radius=range*length+4
      if(v.id===me.vehicle||Math.abs(v.x-origin.x)>radius||Math.abs(v.z-origin.z)>radius)return
      if(cameraCar(origin,arm,v)<range*length)foreground.add(v.id)
    }
    for(const v of cars.values())occludes(v)
    if(craft)for(const v of craft.values())occludes(v)
    return {fov:mode[3],range:range*length,origin,dir,foreground,firstPerson,hideSelf:hidden,aim,
      side:side*range,lift:lift*range,back:back*range,yaw,pitch}
  }
}

export function sight(camera,rig,me,state){
  const {origin,dir}=rig
  const direct=me.weapon<7&&(me.weapon>=2||rig.aim)
  const {target,end,part}=direct?traceScene(me,origin,dir,contactRange(me.weapon),state.vehicles.values(),
    [...state.players.values(),...state.npcs.values()],state.craft,state.poles):{end:origin.clone().addScaledVector(dir,me.weapon<2?1.7:12)}
  const point=new Vector3().copy(end).project(camera)
  return {target:target?.seats?undefined:target,point,part,end}
}

// The sight line belongs to the lens. Calibrate the optical axis at 6 m,
// without consulting traffic, other actors or the last impact depth.
// A second trace from the actual firing origin catches near-side cover.
export function aimSight(camera,rig,me,state){
  const {origin,dir,yaw,pitch,back,side,lift}=rig
  const firearm=me.weapon>=2&&me.weapon<=6
  const zero=firearm?6:me.weapon<2?1.7:12
  const optical=new Vector3(cos(yaw)*side,-lift,-sin(yaw)*side).addScaledVector(dir,back+zero)
  const cross=optical.clone().add(camera.position).project(camera)
  let bore=dir,blocked=false
  if(firearm){
    optical.normalize()
    const cosine=optical.dot(dir)
    const travel=origin.clone().sub(camera.position).dot(dir)/cosine
    // Start the optical test at shoulder depth. A car between the chase
    // camera and the player must never turn a bullet backwards.
    const eye=camera.position.clone().addScaledVector(optical,travel)
    if(eye.distanceToSquared(origin)>1e-8||cosine<.99999999){
      const hits=traceScene(me,eye,optical,contactRange(me.weapon),state.vehicles.values(),
        [...state.players.values(),...state.npcs.values()],state.craft,state.poles)
      const candidate=new Vector3().copy(hits.end).sub(origin).normalize()
      if(candidate.dot(dir)>.83)bore=candidate
    }
  }
  const hit=sight(camera,{origin,dir:bore,aim:rig.aim},me,state)
  if(firearm)blocked=Math.hypot((cross.x-hit.point.x)*camera.aspect,cross.y-hit.point.y)>.014
  const dyaw=atan2(bore.x,bore.z)-yaw
  return {...hit,cross,bore,blocked,dx:atan2(sin(dyaw),cos(dyaw)),dy:Math.asin(bore.y)-pitch}
}

// The car, its occupants and the chase camera must all see the same transform.
// Play one negotiated interval behind the server clock. Never use a
// packet's arrival time as the duration of the movement it contains.
const movementFields=['speed','pitch','steer','braking','look']
export function poseTrack(){
  const history=[],displayed=new Map()
  let offset=0,playhead,prior
  return (objects,t,{received,tick,syncHz}={})=>{
    if(!Number.isFinite(received)){
      history.length=0
      displayed.clear()
      return objects // local replay already supplies a new pose each frame
    }
    const delay=syncHz===20||syncHz===30?1/syncHz:interval
    const last=history.at(-1)
    const arrival=received/1000
    if(!last||received!==last.received||tick!==last.tick){
      const time=Number.isFinite(tick)?tick*stepSeconds:(last?.time??-delay)+delay
      const error=arrival-time-offset
      if(!last||time<=last.time||time-last.time>.5||Math.abs(error)>.5){
        history.length=0
        offset=arrival-time
        playhead=undefined
        // Seed the first few frames when joining traffic already in motion.
        const start=new Map()
        for(const [id,v] of objects){
          const travel=last||v.action?0:(v.speed||0)*delay
          const yaw=v.yaw??0
          start.set(id,{...v,yaw,x:v.x-sin(yaw)*travel,z:v.z-cos(yaw)*travel})
        }
        history.push({time:time-delay,poses:start})
      }else offset+=max(-.002,min(.002,error*.06))
      // unpack() mutates existing objects in place.
      const poses=new Map()
      for(const id of displayed.keys())if(!objects.has(id))displayed.delete(id)
      for(const [id,v] of objects){
        const {x,y,z,yaw=0,kind,vehicle,roll,speed,airborne,vy,pitch}=v
        const pose={x,y,z,yaw,kind,vehicle,roll,speed,airborne,vy,pitch}
        if(v.seats)for(const field of dynamics)pose[field]=v[field]??0
        else if(v.action){
          pose.action=v.action;pose.age=v.age;pose.gaitPhase=v.gaitPhase
          pose.steer=v.steer;pose.braking=v.braking;pose.look=v.look
        }
        poses.set(id,pose)
        displayed.set(id,{...v})
      }
      history.push({time,poses,received,tick})
      if(history.length>10)history.shift()
    }
    const dt=max(0,t-(prior??t))
    prior=t
    // Slow the playback clock during a late packet, then recover gradually.
    // A fixed cap on extrapolation still freezes traffic on a lost link.
    const newest=history.at(-1).time
    const target=min(t-offset-delay,newest+stepSeconds)
    if(playhead===undefined||t<arrival-.3)playhead=target
    else playhead+=max(0,min(target-playhead,dt*1.4))
    const sample=max(playhead,history[0].time)
    let i=history.length-2
    while(i>0&&sample<history[i].time)i--
    const from=history[i],to=history[i+1],span=to.time-from.time
    const phase=max(0,min(sample-from.time,span+stepSeconds))/span
    for(const [id,v] of objects){
      const a=from.poses.get(id),b=to.poses.get(id)
      if(!a||!b||a.kind!==v.kind||b.kind!==v.kind||a.vehicle!==v.vehicle||b.vehicle!==v.vehicle||
        !v.hp&&v.action||a.roll||b.roll||v.roll||hypot(a.x-b.x,a.y-b.y,a.z-b.z)>1+(v.seats?60:45)*span){
        continue
      }
      const k=b.speed?phase:min(1,phase)
      const turn=b.yaw-a.yaw
      const p=displayed.get(id)
      p.x=a.x+(b.x-a.x)*k
      p.y=a.y+(b.y-a.y)*k
      p.z=a.z+(b.z-a.z)*k
      p.yaw=a.yaw+atan2(sin(turn),cos(turn))*k
      // A short extrapolation can still take the nose through a wall
      // just before the server reports the stop. Hold the last clear pose.
      if(k>1&&v.seats&&vehicleStats[v.kind]&&blockedByWall(p,vehicleStats[v.kind],null,motorBounds)){
        p.x=b.x;p.y=b.y;p.z=b.z;p.yaw=b.yaw
      }
      if(v.kind==='bolt')p.pitch=a.pitch+(b.pitch-a.pitch)*k
      if(v.seats)for(const field of dynamics){
        const start=a[field]??0
        p[field]=start+(b[field]-start)*min(k,1)
      }
      if(v.action&&a.action===v.action&&b.action===v.action){
        const u=min(k,1)
        for(const key of movementFields)if(Number.isFinite(a[key])&&Number.isFinite(b[key]))
          p[key]=a[key]+(b[key]-a[key])*u
        if(Number.isFinite(a.gaitPhase)&&Number.isFinite(b.gaitPhase)){
          const d=b.gaitPhase-a.gaitPhase
          p.gaitPhase=(1+a.gaitPhase+(d-Math.round(d))*k)%1
        }
        if(a.age<=b.age)p.sampleAge=a.age+(b.age-a.age)*k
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
