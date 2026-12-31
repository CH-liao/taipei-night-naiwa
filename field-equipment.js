import {bounds,ground} from './public/map.js'
import {traceScene,traceWall,fleetSpecs,roadSpecs,vehicleContact} from './public/rules.js'
import {blockedByWall,carsTouch} from './public/driving.js'
import {along,minus,length} from './public/wormhole.js'

const movable=a=>a&&roadSpecs[a.kind]&&!a.seats.some(Boolean)&&!a.sinking&&!a._.stored&&
  !a.returning&&!a._.reserved&&(fleetSpecs[a.kind].mass??1500)<=4000
export function tractorStep(w,v,p,pose,press,bodies,dt){
  const {muzzle,dir}=pose
  const click=press&&!(v._.toolReady>w.time)&&v.extension===1
  const held=v._.tow
  v._.tow=null;v.towing=null
  if(!click&&!held)return
  let a=held,shot
  if(click){
    v._.toolReady=w.time+.35
    const hit=traceScene(p,muzzle,dir,34,bodies.filter(b=>b!==v),w.actors.filter(b=>b.vehicle!==v.id),null,w.poles)
    shot={type:'mounted',source:v.id,id:p.id,seq:++w.eventSeq,trigger:press.trigger,voice:'tractor',...muzzle,tx:hit.end.x,ty:hit.end.y,tz:hit.end.z}
    w.events.push(shot)
    a??=hit.target
  }
  if(!movable(a)||!bodies.includes(a)||bodies.some(b=>b!==v&&b._.tow===a))return
  const s=fleetSpecs[a.kind]
  const delta=minus({...a,y:a.y+s.height*.5},muzzle),range=length(delta)
  if(range>36||traceWall(muzzle,delta,.12,null,w.poles)<1)return
  if(held&&click){
    // The impulse starts on the load, even if the sight moved past it.
    Object.assign(shot,{push:true,tx:a.x,ty:a.y+s.height*.5,tz:a.z})
    const angle=Math.atan2(dir.x,dir.z)-a.yaw
    a.speed=22*Math.cos(angle);a.lateral=22*Math.sin(angle)
    a.vy=Math.max(0,dir.y*8)
    return
  }
  const dest=along(muzzle,dir,7)
  dest.y=Math.min(v.y+2.2,Math.max(ground(dest.x,dest.z,a.y)+.42,dest.y-s.height/2))
  const move=minus(dest,a),distance=length(move)
  const step=Math.min(distance,dt*15),count=Math.max(1,Math.ceil(step/.19))
  for(let j=0;j<count;j++){
    const q={...a,...along(a,move,step/(count*Math.max(.001,distance)))}
    if(q.y<ground(q.x,q.z,q.y)||blockedByWall(q,s,null,bounds,w.poles)||
       bodies.some(b=>b!==a&&Math.abs(q.x-b.x)<25&&Math.abs(q.z-b.z)<25&&carsTouch(q,b))||
       w.actors.some(c=>c.hp&&!c.vehicle&&Math.abs(q.y-c.y)<2&&vehicleContact(q,c,.62)))break
    Object.assign(a,{x:q.x,y:q.y,z:q.z,speed:0,vy:0,lateral:0,spin:0})
  }
  v._.tow=a;v.towing=a.id
  a._.asleep=false
}

export function sonar(w,v,p){
  if(w.time<v._.pingReady)return
  v._.pingReady=w.time+6
  const contacts=[]
  for(const b of w.craft){
    if(!b.hp||b===v||!fleetSpecs[b.kind].marine&&b.kind!=='boat')continue
    const d=Math.hypot(v.x-b.x,v.y-b.y,v.z-b.z)
    if(d<360)contacts.push({x:Math.round(b.x/12)*12,z:Math.round(b.z/12)*12,d:Math.round(d)})
  }
  contacts.sort((a,b)=>a.d-b.d)
  v.ping={until:w.time+4,contacts:contacts.slice(0,8)}
  w.notice(p.id,contacts.length?'聲納 · 最近船舶 '+contacts[0].d+' m':'聲納 · 360 m 內無船舶訊號')
}
