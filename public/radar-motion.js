import {nearbyWalls} from './map.js'
import {rayBox} from './rules.js'

// Presentation only. Use the two most recent server positions, with no
// interpolation buffer. Never continue extrapolating through a lost packet.
export function radarMotion(){
  let room,tick,now,stamp,period
  const history=new Map()
  function frame(next,ms){
    if(room!==next||next.tick<tick||ms-now>220)history.clear()
    if(next.tick!==tick){
      for(const [id,p] of history)if(p.tick!==tick)history.delete(id)
    }
    room=next;now=ms;tick=room.tick
    stamp=room.radarAt??ms
    period=1/([15,20,30].includes(room.syncHz)?room.syncHz:30)
  }
  function at(v){
    if(!v?.hp||v.destroyed||v.transfer){history.delete(v?.id);return v}
    const old=history.get(v.id)
    let p=old
    if(!old||old.tick!==tick){
      const dt=(tick-old?.tick)/30
      const dx=v.x-old?.x,dz=v.z-old?.z
      const cap=v.seats?160:14
      p={x:v.x,z:v.z,tick,vehicle:v.vehicle,driver:v.seats?.[0],vx:0,vz:0}
      if(dt>0&&dt<=Math.ceil(period*30)/30+.001&&old.vehicle===p.vehicle&&old.driver===p.driver&&
         dx*dx+dz*dz<=(cap*dt)**2&&!(v.seats&&Math.abs(v.speed)<.05)){
        const dir={x:dx/dt,y:0,z:dz/dt}
        const start={x:v.x,y:(v.y??0)+.55,z:v.z}
        let horizon=period
        if(dx||dz)for(const wall of nearbyWalls(v.x,v.z,period*cap)){
          horizon=Math.min(horizon,rayBox(start,dir,wall,.09))
        }
        p.vx=dir.x;p.vz=dir.z;p.horizon=Math.max(0,horizon)
        // Absorb sub-marker jitter along the new path. Brake, reverse or
        // corrections larger than a few pixels must take effect immediately.
        const speed2=dir.x**2+dir.z**2
        if(speed2&&old.last&&old.vx*dir.x+old.vz*dir.z>.94*Math.sqrt(speed2*(old.vx**2+old.vz**2))){
          const along=((old.last.x-v.x)*dir.x+(old.last.z-v.z)*dir.z)/speed2
          if(along>0&&along*Math.sqrt(speed2)<.4)p.correction=Math.min(along,period*.4)
        }
      }
      history.set(v.id,p)
    }
    const age=Math.max(0,(now-stamp)*.001)
    const t=Math.min(p.horizon||0,age+(p.correction||0)*Math.max(0,1-age/period))
    if(!t)return v
    const last=p.last??={}
    last.x=p.x+p.vx*t;last.z=p.z+p.vz*t
    return last
  }
  return {frame,at}
}
