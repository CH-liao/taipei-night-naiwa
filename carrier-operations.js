import {dropSurface,moveBody,traceWall,fleetSpecs} from './public/rules.js'
import {ground} from './public/map.js'
import {wetAt} from './public/world-coast.js'

const {sin,cos,min,max,hypot,abs}=Math
function clear(w,v,q,bodies){
  if(!moveBody({...q},0,0,1.15,1.6,w.poles))return false
  for(const a of bodies){
    if(a===v||!a.hp||abs(q.x-a.x)>28||abs(q.z-a.z)>28)continue
    const spec=fleetSpecs[a.kind]
    if(!spec||a.y+spec.height<q.y||a.y>q.y+1.62)continue
    if(hypot(q.x-a.x,q.z-a.z)<1.15+hypot(spec.w,spec.d)/2)return false
  }
  return !w.actors.some(a=>a.hp&&!a.vehicle&&abs(q.y-a.y)<1.8&&hypot(q.x-a.x,q.z-a.z)<1.5)
}

export function releaseCargo(w,v,tell){
  if(!v.load||!v.sling||v.drop)return tell('地面停穩裝貨 · 起飛後等待吊索放下')
  const {x,y,z}=v.sling,base=dropSurface(x,z,y)
  if(!base||y-base.y<5||!clear(w,v,base,[...w.craft,...w.vehicles])||
    traceWall({x,y,z},{x:0,y:base.y+.25-y,z:0},.13)<1)return tell('下方被佔用或高度不足 · 移到空曠處')
  v.drop={x,y,z,base:base.y,start:w.time}
  v.load=0;v.sling=null;v.mode=0
  tell('醫療箱已空投 · 落地後靠近可急救')
}
// One crate per aircraft. Retract the winch at low altitude or near obstacles.
// A late obstruction leaves the parachute descending in place until clear.
export function cargoStep(w,v,bodies,dt){
  if(!v.hp){v.sling=v.drop=null;return}
  if(v.load&&!v.grounded){
    const s=sin(v.yaw),c=cos(v.yaw),d=3.62+min(1.25,abs(v.speed)*.038)
    const side=.36*sin(2.5*w.time)+min(.52,max(-.52,v.spin))
    const x=v.x-d*s+side*c,z=v.z-d*c-side*s
    const available=v.y-ground(x,z,v.y)-.45
    const len=min(available,6.45,(v.sling?v.y-v.sling.y:2)+dt*4)
    const q={x,z,y:v.y-len}
    v.sling=len>=2&&clear(w,v,q,bodies)&&traceWall(q,{x:v.x-x,y:len,z:v.z-z},.13)>=1?q:null
  }else if(v.sling)v.sling=null
  const pod=v.drop
  if(!pod)return
  if(pod.end){
    if(w.time>pod.end){v.drop=null;return}
    for(const p of w.players.values()){
      if(!p.hp||p.hp>=100||p.vehicle||abs(p.y-pod.y)>.8||hypot(p.x-pod.x,p.z-pod.z)>2.75)continue
      if(traceWall({...p,y:p.y+.85},{x:pod.x-p.x,y:0,z:pod.z-p.z},.07)<1)continue
      p.hp=100;v.drop=null
      w.notice(p.id,'空投急救包 · 生命已補滿')
      break
    }
    return
  }
  if(w.time>pod.start+65){v.drop=null;return}
  const q={...pod,y:max(pod.base,pod.y-dt*6)}
  if(!clear(w,v,q,bodies))return
  if(q.y===q.base)q.end=w.time+40
  v.drop=q
}

// Sample a short-lived wake along the actual path. The largest passing
// crest wins, so multiple ships cannot stack impulses on a single dinghy.
export function wakeStep(w){
  const list=w.wakes??=[]
  for(const v of w.craft){
    if(!v.hp||(v.kind!=='frigate'&&v.kind!=='yacht')||abs(v.speed)<4||v._.wakeAt>w.time)continue
    const dx=sin(v.yaw)*Math.sign(v.speed),dz=cos(v.yaw)*Math.sign(v.speed)
    const stern=fleetSpecs[v.kind].d*.45
    list.push({x:v.x-dx*stern,z:v.z-dz*stern,dx,dz,t:w.time,power:min(1,abs(v.speed)/17)})
    v._.wakeAt=w.time+.21
  }
  while(list.length&&(list.length>128||w.time-list[0].t>3.6))list.shift()
  if(!list.length)return
  for(const a of w.craft){
    if(!a.hp||!['boat','catamaran','jetski','seawolf'].includes(a.kind)||a._.crest>w.time)continue
    let best=0,side=0
    for(const q of list){
      const x=a.x-q.x,z=a.z-q.z,age=w.time-q.t
      if(abs(x)>29||abs(z)>29||abs(q.dx*x+q.dz*z)>3.3)continue
      const lateral=x*q.dz-z*q.dx
      const force=q.power*(1-age/3.6)*(1-abs(abs(lateral)-5-5.6*age)/2.2)
      if(force<=best||!wetAt(q.x,q.z)||!wetAt(q.x+x*.5,q.z+z*.5))continue
      best=force;side=Math.sign(lateral)*(q.dz*cos(a.yaw)+q.dx*sin(a.yaw))
    }
    if(best<.09)continue
    const push=best*(a.kind==='jetski'?1:.62)
    a._.crest=w.time+.83
    a.lateral+=side*1.6*push
    a.bank+=side*.135*push
    if(a.kind!=='boat')a.vy+=2.4*push
  }
}
