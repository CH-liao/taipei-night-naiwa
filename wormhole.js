import {trainingCrossing} from './public/eclipse.js'
import {gateSpec as G,jumpSpec as Q,basis,previewGate,rotate,portalHit,along,minus,dot,length,separation} from './public/wormhole.js'
import {ground,bounds,airBounds,nearbyWalls} from './public/map.js'
import {fleetSpecs,craftSpecs,moveBody,seatPose,traceScene,traceWall} from './public/rules.js'
import {blockedByWall,velocity} from './public/driving.js'
import {craftBlocked,rotors} from './public/flight.js'

const banned=new Set(['hive','skyfort','frigate'])
const walker={height:1.75,w:.96,d:.96}
const hulls=new Map()
function spec(a){
  if(!a.seats)return walker
  const s=fleetSpecs[a.kind]
  if(!rotors[a.kind]&&!s.span)return s
  if(!hulls.has(a.kind)){
    const envelope={...s,w:Math.max(s.w,s.span||0)}
    for(const [z,y,r] of rotors[a.kind]??[]){
      envelope.w=Math.max(envelope.w,2*r)
      envelope.d=Math.max(envelope.d,2*(r+Math.abs(z)))
      envelope.height=Math.max(envelope.height,y+.16)
    }
    hulls.set(a.kind,envelope)
  }
  return hulls.get(a.kind)
}
const size=a=>{
  const s=spec(a)
  return Math.hypot(Math.max(s.span||0,s.w),s.d,s.height)/2
}
const center=a=>({x:a.x,y:a.y+spec(a).height/2,z:a.z})
const remaining=(a,b,time)=>Math.ceil(Math.max(0,(a||0)-time,(b||0)-time)*10-1e-8)/10
const live=(g,t)=>g.b&&t>=g.open&&t<g.end&&g.hp>0
function clear(w,a,q,bodies){
  const s=spec(a),radius=size(a),air=a.seats&&craftSpecs[a.kind]
  if(!Number.isFinite(q.x+q.y+q.z)||q.x<bounds.minX+radius||q.x>bounds.maxX-radius||
    q.z<bounds.minZ+radius||q.z>bounds.maxZ-radius||q.y+s.height>=airBounds.maxY||q.y<ground(q.x,q.z,q.y)-.025)return false
  if(a.seats){
    if(blockedByWall(q,s,null,bounds,w.poles)||air&&craftBlocked(q,[],w.poles))return false
    for(const side of [-1,1])for(const end of [-1,1]){
      const x=q.x+(side*s.w*Math.cos(q.yaw)+end*s.d*Math.sin(q.yaw))/2
      const z=q.z+(end*s.d*Math.cos(q.yaw)-side*s.w*Math.sin(q.yaw))/2
      if(ground(x,z,q.y)>q.y+.21)return false
    }
  }else if(!moveBody({...q},0,0,.48,1.75,w.poles))return false
  for(const list of [bodies,w.actors])for(const b of list){
    if(a===b||b.vehicle||b._?.stored||!b.seats&&!b.hp||Math.abs(q.x-b.x)>radius+32||Math.abs(q.z-b.z)>radius+32)continue
    if(b.y<q.y+s.height&&b.y+spec(b).height>q.y&&Math.hypot(q.x-b.x,q.z-b.z)<radius+size(b)+.12)return false
  }
  return true
}
function commit(w,a,q){
  Object.assign(a,{x:q.x,y:q.y,z:q.z,yaw:q.yaw,warpSeq:(a.warpSeq||0)+1})
  a._.gateWait=w.time+G.reentry
  if(a.seats)for(const [i,id] of a.seats.entries()){
    if(!id)continue
    const p=w.players.get(id)??w.npcs.find(n=>n.id===id)
    if(p)Object.assign(p,seatPose(a,i),{warpSeq:(p.warpSeq||0)+1})
  }
  w.events.push({type:'warp',id:a.id,x:q.x,y:q.y,z:q.z})
}
function close(w,v){
  const pair=v.portals
  if(!pair)return
  const until=w.time+G.reload
  const owner=w.players.get(pair.pilot)
  if(owner)owner._.portalReady=until
  v._.portalReady=until
  v.portals=null
  v.gateActive=false
  w.events.push({type:'gateClose',a:pair.a,b:pair.b})
}
export function command(w,p,v,op){
  if(op==='cancel'){
    if(v.portals&&!v.portals.b)close(w,v)
    return
  }
  if(op!=='mode'||v._.jumpAt||Math.max(v._.jumpReady||0,p._.jumpReady||0)>w.time)return
  const i=p._.input,{n,r}=basis(v.yaw,0)
  v._.jumpDir=i.jump||i.crouch?{x:0,y:i.jump?1:-1,z:0}:Math.abs(i.x)>.2?{x:-Math.sign(i.x)*r.x,y:0,z:-Math.sign(i.x)*r.z}:i.z<0?{x:-n.x,y:0,z:-n.z}:n
  v._.jumpAt=w.time+Q.charge
  v._.jumpPilot=p.id
  v.jumpCharge=true
}
export function place(w,v,p,dir,bodies){
  const replace=!!v.portals?.b
  if(v.portals&&v.portals.pilot!==p.id||
     !v.portals&&Math.max(v._.portalReady||0,p._.portalReady||0)>w.time)return
  const {gate,error}=previewGate(v,dir,w.poles,replace?null:v.portals?.a)
  if(error)return w.notice(p.id,error)
  // Check the complete aperture, including its rim. Reserve the near side
  // while placing so a player cannot cast a gate around an occupied seat.
  for(const b of nearbyWalls(gate.x,gate.z,G.radius+1)){
    const offset={x:b.x-gate.x,y:b.base+b.h/2-gate.y,z:b.z-gate.z}
    const gap=d=>Math.max(0,Math.abs(dot(offset,d))-
      (b.w*Math.abs(d.x)+b.h*Math.abs(d.y)+b.d*Math.abs(d.z))/2)
    if(gap(gate.n)<.55&&Math.hypot(gap(gate.r),gap(gate.up))<G.radius+.55)
      return w.notice(p.id,'門框與建築重疊')
  }
  for(const list of [bodies,w.actors])for(const a of list){
    if(a.vehicle||!a.hp&&!a.seats)continue
    if(separation(center(a),gate)<size(a)+G.radius+.7)return w.notice(p.id,'門口有人或載具')
    if(a.portals&&!(a===v&&replace)&&[a.portals.a,a.portals.b].some(g=>g&&separation(g,gate)<2*G.radius+2))return w.notice(p.id,'距離其他門太近')
  }
  for(let j=0;j<96;j++){
    const angle=j*Math.PI/48
    const q=along(along(gate,gate.r,G.radius*Math.sin(angle)),gate.up,G.radius*Math.cos(angle))
    if(ground(q.x,q.z,q.y)>q.y+.01)return w.notice(p.id,'地形擋住門框')
  }
  // Commit replacement only once the new aperture passes every safety check.
  if(replace)close(w,v)
  if(!v.portals)v.portals={a:gate,b:null,hp:G.hp,pilot:p.id,end:w.time+G.wait}
  else{
    const open=w.time+G.link
    v.portals={...v.portals,b:gate,open,end:open+G.duration}
  }
  // Persist the lock on the pilot even when a recall removes the hull.
  p._.portalReady=v.portals.end+G.reload
  v.gateActive=true
  p.protect=0
}
export function beginGates(w){
  let active=false
  for(const v of w.craft){
    if(v.kind!=='voidwalker')continue
    if(v.portals&&(!v.hp&&!v.portals.b||w.time>=v.portals.end||v.portals.hp<=0))close(w,v)
    if(v.portals)active=true
    const pilot=w.players.get(v.seats[0])
    v.jumpWait=remaining(v._.jumpReady,pilot?._.jumpReady,w.time)
    v.portalWait=v.portals?0:remaining(v._.portalReady,pilot?._.portalReady,w.time)
  }
  w.activeGates=active
  if(!active)return
  for(const list of [w.players.values(),w.craft,w.vehicles])for(const a of list){
    if(!a.hp||a.vehicle||a.transfer||a._.asleep||banned.has(a.kind))continue
    a._.gateFrom=center(a)
  }
}
function blink(w,v,bodies){
  const m=v._
  if(!(w.time>=m.jumpAt))return
  const p=w.players.get(m.jumpPilot)
  m.jumpAt=null
  v.jumpCharge=false
  if(!v.hp||!p?.hp||v.seats[0]!==p.id)return
  let last
  for(let d=.5;d<=Q.range;d+=.5){
    const q={...v,...along(v,m.jumpDir,d)}
    if(!clear(w,v,q,bodies))break
    if(d>=2)last=q
  }
  if(!last)return w.notice(p.id,'躍遷路徑受阻')
  commit(w,v,last)
  m.jumpReady=p._.jumpReady=w.time+Q.cooldown
  m.safeUntil=w.time+Q.recovery
}
function crossBody(w,a,start,entry,exit,bodies){
  const delta=minus(center(a),start),hit=portalHit(entry,start,delta)
  if(!hit)return false
  const radius=size(a),s=spec(a),heading=basis(a.yaw,0).n
  const yawDir=rotate(entry,exit,heading)
  const yaw=Math.hypot(yawDir.x,yawDir.z)<.001?a.yaw:Math.atan2(yawDir.x,yawDir.z)
  const out=along(exit,rotate(entry,exit,hit.at),1)
  const motion=rotate(entry,exit,delta)
  const q={...a,yaw}
  let valid=true
  // Test corners rather than relying on the centre of a long fuselage.
  for(const u of [-1,1])for(const v of [-1,1])for(const h of [-1,1]){
    const axes=basis(a.yaw,0)
    const p=along(along(hit.at,axes.r,u*Math.max(s.span||0,s.w)/2),axes.n,v*s.d/2)
    p.y+=h*s.height/2
    // A vertical ground gate has a flat sill across the tyre contact patch.
    const atSill=!entry.n.y&&h<0&&Math.abs(entry.y-G.radius-ground(entry.x,entry.z,entry.y))<.05
    const vAxis=dot(p,entry.up)
    if(Math.hypot(dot(p,entry.r),atSill?Math.max(.6-G.radius,vAxis):vAxis)>G.radius-.02)valid=false
  }
  // Sweep only as far as the hull projects along the exit normal.
  const facing=basis(yaw,0)
  const extension=(Math.abs(dot(exit.n,facing.n))*s.d+Math.abs(dot(exit.n,facing.r))*Math.max(s.w,s.span||0)+Math.abs(exit.n.y)*s.height)/2
  const extra=(a.kind==='voidwalker'?extension:radius)+.2,steps=Math.ceil((extra+length(motion))/.4)
  for(let j=0;valid&&j<=steps;j++){
    const t=j/steps
    Object.assign(q,along(along(out,exit.n,hit.side*extra*t),motion,(1-hit.u)*t))
    q.y-=s.height/2
    const floor=ground(q.x,q.z,q.y)
    if(!craftSpecs[a.kind]&&Math.abs(q.y-floor)<.34)q.y=floor
    if(!clear(w,a,q,bodies))valid=false
  }
  if(!valid){
    const back={...a,...start,y:start.y-s.height/2}
    if(a.kind==='voidwalker'&&a.seats[0]&&!(a._.blockedGate>w.time)){
      w.notice(a.seats[0],'門緣或出口受阻 · 對準中央或重新放門')
      a._.blockedGate=w.time+1
    }
    if(clear(w,a,back,bodies))Object.assign(a,{x:back.x,y:back.y,z:back.z,speed:0,vy:0,lateral:0})
    return true
  }
  const vel=a.seats?velocity(a):{x:a.walkX||0,z:a.walkZ||0}
  const speed=rotate(entry,exit,{...vel,y:a.vy||0})
  if(a.seats){
    const axes=basis(yaw,0)
    Object.assign(a,{speed:dot(speed,axes.n),lateral:dot(speed,axes.r),vy:speed.y,grounded:q.y<=ground(q.x,q.z,q.y)+.01})
  }else Object.assign(a,{walkX:speed.x,walkZ:speed.z,vy:speed.y,airborne:q.y>ground(q.x,q.z,q.y)+.1})
  commit(w,a,q)
  return true
}
export function finishGates(w,bodies){
  for(const v of w.craft)if(v.kind==='voidwalker'&&v._.jumpAt)blink(w,v,bodies)
  if(!w.activeGates)return
  for(const list of [w.players.values(),bodies])for(const a of list){
    const start=a._.gateFrom
    if(!start)continue
    a._.gateFrom=null
    if(a.vehicle||!a.hp||a.transfer||a._.gateWait>w.time||separation(center(a),start)>26)continue
    for(const v of w.craft){
      const g=v.portals
      if(!g||!live(g,w.time))continue
      if(crossBody(w,a,start,g.a,g.b,bodies)||crossBody(w,a,start,g.b,g.a,bodies))break
    }
  }
}

export function rayThrough(w,origin,dir,hit,range,damage,projectile){
  if(origin.y< -22&&(!projectile||projectile.kind!=='throwable')){
    const gate=trainingCrossing(origin,dir,Math.min(range,length(minus(hit.end,origin))))
    if(gate){
      const {exit,dir:direction,dist}=gate
      const remaining=Math.max(0,range-dist)
      const next=traceScene(null,exit,direction,remaining,w.vehicles,w.actors??[...w.players.values(),...w.npcs],w.craft,w.poles)
      if(projectile){
        const g=projectile
        Object.assign(g,exit,{yaw:Math.atan2(direction.x,direction.z),warpSeq:(g.warpSeq||0)+1})
        if(g.vx!=null){g.vx=-g.vx;g.vz=-g.vz}
        if(g._?.dir)Object.assign(g._.dir,direction)
      }
      return {...next,through:true,remaining,origin:exit,direction}
    }
  }
  if(!w.activeGates||projectile?._?.gateWait>w.time)return hit
  let best
  const delta=minus(hit.end,origin)
  for(const v of w.craft){
    const g=v.portals
    if(!g||g.hp<=0)continue
    for(const side of [0,1]){
      const a=side?g.b:g.a,b=side?g.a:g.b
      if(!a)continue
      const h=portalHit(a,origin,delta)
      if(h&&(!best||h.u<best.h.u)&&(h.r>=G.radius-.35||live(g,w.time)))best={a,b,h,v}
    }
  }
  if(!best)return hit
  const {a,b,h,v}=best
  if(h.r>=G.radius-.35){
    if(!v.portals.b)v.portals={...v.portals,hp:Math.max(0,v.portals.hp-damage)}
    return {end:along(origin,delta,h.u),post:undefined,ring:true}
  }
  const distance=length(delta)*h.u
  const exit=along(along(b,rotate(a,b,h.at),1),b.n,.025*h.side)
  const direction=rotate(a,b,dir)
  const next=traceScene(null,exit,direction,Math.max(0,range-distance),w.vehicles,w.actors,w.craft,w.poles)
  w.events.push({type:'warp',id:projectile?.id,...exit})
  if(projectile){
    const g=projectile
    g._??={}
    g._.gateWait=w.time+G.reentry
    const speed=Math.hypot(g.vx||0,g.vy||0,g.vz||0)
    Object.assign(g,exit,{yaw:Math.atan2(direction.x,direction.z),pitch:Math.asin(Math.min(1,Math.max(-1,direction.y))),warpSeq:(g.warpSeq||0)+1})
    if(speed)Object.assign(g,{vx:speed*direction.x,vy:speed*direction.y,vz:speed*direction.z})
    if(g._.dir)Object.assign(g._.dir,direction)
    if(g.kind==='bolt')g.target=null
  }
  return {...next,through:true,remaining:Math.max(0,range-distance),origin:exit,direction}
}
