import {cop,distance} from './simulation-common.js'

// Incidents belong to a single offender. Shooting, losing a hull or hitting
// another player never contributes, including at the edge of someone else's pursuit.
export function report(w,p,weight,victim){
  if(!p?.hp||p.bot||p.role||victim&&!victim.role)return
  p.protect=0
  const m=p._
  if(victim?.job==='guard'){
    if(m.trespass)m.retaliateUntil=w.time+12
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
