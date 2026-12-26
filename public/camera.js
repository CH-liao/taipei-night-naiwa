import {stepSeconds,ticksPerPacket} from './sync.js'
import {seatPose} from './rules.js'

const interval=stepSeconds*ticksPerPacket
const {sin,cos,atan2,min,max,hypot}=Math

export function cameraAnchor(cars,me,view){
  const ride=cars.get(me.vehicle)
  view.rideYaw=ride?.yaw
  return ride?seatPose(ride,me.seat):view.pos
}

// Frame both fighters before the swing starts. Keep the fallen target in view
// briefly so a knockout doesn't whip the camera back toward the horizon.
export function closeRange(pos,yaw,me,state){
  if(me.vehicle||!me.hp||me.weapon>=2)return 0
  let weight=0
  const sx=sin(yaw),sz=cos(yaw)
  for(const group of [state.players,state.npcs])for(const a of group.values()){
    if(a.id===me.id||a.vehicle||(!a.hp&&a.age>.9)||Math.abs(a.y-pos.y)>1.4)continue
    const x=a.x-pos.x,z=a.z-pos.z,r=hypot(x,z)
    if(r<.01||r>=3.2)continue
    const facing=(x*sx+z*sz)/r
    weight=max(weight,min(1,(3.2-r)/1.45,(facing-.3)*2.4))
  }
  return weight
}

// The car, its occupants and the chase camera must all see the same transform.
// Play one packet behind the simulation, not behind the irregular arrival times.
export function vehicleTrack(){
  const history=[]
  let offset=0
  return (vehicles,t,{received,tick}={})=>{
    if(!Number.isFinite(received)){
      history.length=0
      return vehicles // local replay already supplies a new pose each frame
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
        for(const [id,v] of vehicles){
          const travel=last?0:(v.speed||0)*interval
          start.set(id,{...v,x:v.x-sin(v.yaw)*travel,z:v.z-cos(v.yaw)*travel})
        }
        history.push({time:time-interval,cars:start})
      }else offset+=max(-.002,min(.002,error*.06))
      // unpack() mutates existing objects in place.
      const cars=new Map()
      for(const [id,v] of vehicles)cars.set(id,{...v})
      history.push({time,cars,received,tick})
      if(history.length>3)history.shift()
    }
    const sample=t-offset-interval
    const i=history.length===3&&sample<history[1].time?0:history.length-2
    const from=history[i],to=history[i+1],span=to.time-from.time
    // Bridge up to half a packet of jitter. Do not keep driving on a lost link.
    const phase=max(0,min(sample-from.time,span+interval/2))/span
    const displayed=new Map()
    for(const [id,v] of vehicles){
      const a=from.cars.get(id),b=to.cars.get(id)
      if(!a||!b||a.kind!==v.kind||a.roll||v.roll||hypot(a.x-b.x,a.y-b.y,a.z-b.z)>1+45*span){
        displayed.set(id,v)
        continue
      }
      const k=b.speed?phase:min(1,phase)
      const turn=b.yaw-a.yaw
      displayed.set(id,{...v,x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k,
        yaw:a.yaw+atan2(sin(turn),cos(turn))*k})
    }
    return displayed
  }
}
