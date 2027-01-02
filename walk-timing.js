// The input clock labels durations only. It never grants simulation time:
// horizontal movement is capped at one normal step, even for forged stamps.
// Vertical motion and posture still use the server tick.
export function markStride(p,i,stamp){
  const m=p._
  if(p.vehicle||p.bail||p.swimming||p.parachute||!Number.isFinite(stamp)||stamp<0||stamp>1e12){
    m.walkPhase=null
    return
  }
  const a=m.walkPhase
  if(i.x||i.z){
    if(!a||a.stop!=null||stamp<a.latest||stamp-a.latest>550){
      m.walkPhase={start:stamp,at:stamp,latest:stamp,parts:[{at:stamp,i}]}
    }else{
      a.latest=stamp
      const last=a.parts.at(-1).i
      if(last.x!==i.x||last.z!==i.z||last.sprint!==i.sprint||last.aim!==i.aim||last.crouch!==i.crouch||last.fire!==i.fire){
        if(a.parts.length>=12)a.parts.shift()
        a.parts.push({at:stamp,i})
      }
    }
  }else if(a&&a.stop==null)a.stop=Math.max(a.at,Math.min(stamp,a.latest+67))
}

export function strideSlice(p,dt){
  const m=p._,a=m.walkPhase
  p.walkTime=null
  if(!a){
    if(m.brakeAt!=null&&(p.walkX||p.walkZ)&&!m.dodge&&!m.stun&&!p.vehicle){
      m.brakeAt+=dt*1000
      p.walkTime=m.brakeAt
    }else m.brakeAt=null
    return
  }
  if(m.stun||m.dodge||p.vehicle||p.bail||p.swimming||p.parachute){
    m.walkPhase=null
    return
  }
  // Do not predict an entire *future* step on the server. A single small
  // lead lets the first press affect this tick. The next packet closes
  // the interval. Bound both backlog and the number of direction changes.
  const limit=a.stop??Math.max(a.start+5,a.latest)
  // A short uplink stall can deliver several valid strides in one read.
  // Only extend the queue for time actually spent waiting on the server.
  // A burst of fabricated timestamps cannot manufacture that allowance.
  a.at=Math.max(a.at,limit-100-(a.waited??0))
  const end=Math.min(a.at+1000*dt,limit)
  a.waited=Math.min(250,(a.waited??0)+Math.max(0,1000*dt-(end-a.at)))
  const parts=a.parts,segments=[]
  while(a.at<end){
    while(parts.length>1&&parts[1].at<=a.at)parts.shift()
    const until=Math.min(end,parts[1]?.at??end)
    segments.push({input:parts[0].i,seconds:(until-a.at)/1000})
    a.at=until
  }
  const stopped=a.stop!=null&&end>=a.stop-1e-6
  if(stopped){
    m.walkPhase=null
    m.brakeAt=p.walkTime=end
  }
  else p.walkTime=a.at
  return {segments,stopped}
}
