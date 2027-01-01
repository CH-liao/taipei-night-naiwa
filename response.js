import {nearbyWalls} from './public/map.js'
import {cop,distance} from './simulation-common.js'

// Incidents belong to a single offender. Shooting, losing a hull or hitting
// another player never contributes, including at the edge of someone else's pursuit.
export function report(w,p,weight,victim){
  if(!p?.hp||p.bot||p.role||victim&&!victim.role)return
  p.protect=0
  const m=p._
  if(victim?.job==='guard'){
    if(m.trespass){
      if(!(m.retaliateUntil>w.time))m.baseHits=0
      if(!(m.guardStrike>w.time)){m.baseHits++;m.guardStrike=w.time+.42}
      m.retaliateUntil=w.time+12
    }
    return
  }
  const eyewitness=n=>n.role&&!n._.asleep&&n.hp&&n.job!=='guard'&&
    Math.abs(n.y-p.y)<5&&distance(n,p)<(cop(n)?48:24)&&
    (n===victim||cop(n)||Math.cos(Math.atan2(p.x-n.x,p.z-n.z)-n.yaw-(n.look||0))>0)&&
    w.seesDanger(n,p,1)
  if(!(victim&&eyewitness(victim))&&!w.npcs.some(eyewitness))return
  const now=w.time
  const record=m.reports=(m.reports??[]).filter(e=>now-e.time<24)
  // Repeated pellets or burning ticks on a single victim form one report.
  const prev=victim&&record.find(e=>e.id===victim.id&&now-e.time<2)
  if(prev)prev.points=Math.max(prev.points,weight)
  else record.push({id:victim?.id,time:now,points:weight})
  const score=record.reduce((s,e)=>s+e.points,0)
  const level=score<4?0:score<6?1:score<9?2:score<13?3:score<19?4:5
  if(!level)return
  m.zone={x:p.x,y:p.y,z:p.z}
  if(!p.dispatch){
    if(!m.callAt)w.notice(p.id,'目擊者已通報 · 警方前往現場')
    m.callAt??=now+2.5
  }
  p.wanted=Math.max(p.wanted,level)
  m.heat=10+level*4
  if(p.dispatch)p.dispatch=m.heat
}

export function responseStep(w,p,dt){
  const m=p._
  if(!p.hp){
    m.reports=m.callAt=m.zone=undefined
    if(p.airWatch)p.airWatch=null
    p.dispatch=p.wanted=0
    return
  }
  if(m.callAt&&w.time>=m.callAt){
    m.callAt=undefined
    p.dispatch=7+4*p.wanted
  }else if(p.dispatch){
    p.dispatch=Math.max(0,p.dispatch-dt)
    if(!p.dispatch){m.zone=undefined;m.heat=0;m.reports=undefined}
  }
  if(p.wanted>=4&&p.dispatch&&m.zone){
    const q=m.zone
    // An unarmed observer circles the last report, never the hidden actor.
    // A new sighting redirects the patrol, it cannot add stars or reset time.
    const h=p.airWatch??{x:q.x-116,y:Math.max(0,q.y)+88,z:q.z+47}
    const a=w.time*.37,x=q.x+Math.sin(a)*39-h.x,z=q.z+Math.cos(a)*39-h.z
    const f=Math.min(1,dt*24/Math.max(.1,Math.hypot(x,z)))
    let y=Math.max(0,q.y)+62
    const u=h.x+x*f,v=h.z+z*f
    for(const b of nearbyWalls(u,v))if(Math.abs(b.x-u)<b.w/2+9&&Math.abs(b.z-v)<b.d/2+9)y=Math.max(y,b.base+b.h+9)
    p.airWatch={x:u,y:Math.max(y,h.y-5*dt),z:v,yaw:Math.atan2(x,z)}
    if(!(m.scanAt>w.time)){
      m.scanAt=w.time+.36
      if(distance(p.airWatch,p)<69&&Math.abs(p.airWatch.y-p.y)<108&&w.seesDanger(p.airWatch,p,1))
        m.zone={x:p.x,y:p.y,z:p.z}
    }
  }else if(p.airWatch)p.airWatch=null
}
export function patrolTarget(w,n,range,car=false){
  let best,closest=range
  for(const p of w.players.values()){
    if(!p.hp||!p.dispatch||!p._.zone||p.wanted<(n.role==='swat'?4:car?2:1))continue
    const zone=p._.zone,d=distance(n,zone)
    if(d>=closest)continue
    const visible=distance(n,p)<range&&Math.abs(n.y-p.y)<9&&w.seesDanger(n,p,1)
    if(visible){
      p._.zone={x:p.x,y:p.y,z:p.z}
      // A sighting may prolong an active pursuit, never a minor warning.
      if(p.wanted>=2)p.dispatch=Math.max(p.dispatch,4+p.wanted)
    }
    best={p,visible,point:p._.zone}
    closest=d
  }
  return best
}
