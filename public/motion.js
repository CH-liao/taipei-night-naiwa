import {walkBody,mobileBodies} from './rules.js'
import {movePlayer,supportHeight,land,jumpCost,limitCeiling} from './locomotion.js'
import {stepSeconds} from './sync.js'

// Inputs live on the local clock. Rebuild the position from the last processed input,
// then distribute only the remaining discrepancy across rendered frames.
export function prediction(pos){
  const sent=[]
  let sequence=0,dx=0,dz=0,last=0,vertical,blocked,clock
  let held=false,press=0,pending=0,special=false,replayed
  function send(input,now){
    input.seq=++sequence
    if(input.jump&&!held)press=sequence
    held=!!input.jump
    sent.push({input,now})
    if(sent.length>64)sent.shift()
    return input
  }
  // Share references within a packet only. Every substep still runs full
  // collision checks, including the other players and moving vehicles.
  let actors,bodies,changes
  function advance(at,c,dt,p,jump=false){
    at.stamina=p.stamina;at.exhausted=p.exhausted;at.reload=p.reload;at.weapon=p.weapon
    while(dt>1e-8){
      const step=Math.min(dt,stepSeconds)
      movePlayer(at,c,step,actors,bodies,{jump},changes)
      jump=false
      dt-=step
    }
  }
  function resetTo(target){
    Object.assign(pos,target)
    dx=dz=press=pending=0;sent.length=0
    clock=vertical=blocked=replayed=null
  }
  function acknowledgedAt(p){
    const first=sent[0],c=first.input
    // An acknowledgement says which input ran, not how many ticks it ran.
    // In uniform motion the displacement itself tells us that tick count.
    // This avoids treating a late or coalesced input as a change of speed.
    let at=first.now+stepSeconds*500
    const len=Math.hypot(c.x,c.z)
    const previous=clock
    clock=null
    if(!p.speed||!len||p.airborne||pending)return at
    if(previous&&previous.speed===p.speed){
      const x=p.x-previous.x,z=p.z-previous.z
      const distance=(x*c.x+z*c.z)/len
      const stride=p.speed*stepSeconds,ticks=Math.round(distance/stride)
      // Allow millimetre rounding only. A turn, obstacle, jump or server
      // displacement invalidates the estimate and uses the raw ack again.
      if(ticks>0&&ticks<=6&&Math.abs(distance-ticks*stride)<.004&&Math.abs(x*c.z-z*c.x)/len<.004){
        const expected=previous.at+ticks*stepSeconds*1000
        const error=at-expected
        if(Math.abs(error)<190)at=expected+Math.max(-2,Math.min(2,error*.04))
      }
    }
    clock={x:p.x,z:p.z,speed:p.speed,at}
    // Never trim the start of a pending direction, speed or jump change.
    for(let i=1;i<sent.length&&sent[i].now<at;i++){
      const n=sent[i].input
      if(n.x!==c.x||n.z!==c.z||n.aim!==c.aim||n.sprint!==c.sprint||n.crouch!==c.crouch||n.jump)return sent[i].now
    }
    return at
  }
  function receive(p,state,now,reset){
    last=now
    replayed=null
    changes=Array.isArray(state.poles)?new Map(state.poles.map(a=>[a.id,a])):state.poles
    actors=[...state.players.values(),...state.npcs.values()]
    bodies=mobileBodies(state.vehicles,state.craft)
    // Without a craft collection, mobileBodies may return a single-use iterator.
    if(!Array.isArray(bodies))bodies=[...bodies]
    const target={x:p.x,y:p.y,z:p.z,id:p.id,airborne:!!p.airborne,vy:p.vy??0,crouch:!!p.crouch}
    blocked=vertical=null
    const prior=special
    special=!!(p.swimming||p.parachute)
    if(reset||!p.hp||p.vehicle||p.bail||prior!==special)return resetTo(target)
    if(special)return
    while(sent.length>1&&sent[1].input.seq<=p.ack)sent.shift()
    if(p.ack>=pending||p.airborne)pending=0
    if(sent.length&&sent[0].input.seq===p.ack&&p.action!=='dodge'&&p.action!=='hurt'){
      if(!p.speed&&!p.airborne)blocked=sent[0].input
      // Up to 500 ms of acknowledged history accommodates a 300 ms RTT
      // plus jitter. The separate 300 ms no-packet stop below still applies.
      const begin=Math.max(acknowledgedAt(p),now-500)
      replayed=sent[0].input
      for(let i=0;i<sent.length;i++){
        const from=i?Math.max(sent[i].now,begin):begin
        const to=sent[i+1]?.now??now
        if(to>from)replayed=sent[i].input
        advance(target,command(sent[i].input),(to-from)/1000,p,sent[i].input.seq===pending)
      }
    }else clock=null
    // The target is at packet arrival. The rendered position is still at
    // the previous frame. Resolve that overlap once in frame(), below.
    if(Math.hypot(pos.x-target.x,pos.z-target.z)>3.6)return resetTo(target)
    if(!pending)vertical=target
    dx=target.x-pos.x;dz=target.z-pos.z
  }
  // A blocked 30 Hz step can fit into two shorter render steps. Respect the
  // confirmed stop until the controls, support or authoritative position change.
  function command(c){
    return blocked&&blocked.x===c.x&&blocked.z===c.z&&!!blocked.sprint===!!c.sprint&&
      !!blocked.crouch===!!c.crouch&&!c.jump&&!pos.airborne?{...c,x:0,z:0}:c
  }
  function frame(dt,c,p,state,now){
    if(!p.hp||p.vehicle||p.bail||!pos.id)return
    if(special){
      const k=Math.hypot(p.x-pos.x,p.y-pos.y,p.z-pos.z)>4?1:1-Math.exp(-dt*24)
      for(const axis of ['x','y','z'])pos[axis]+=(p[axis]-pos[axis])*k
      pos.airborne=p.airborne
      pos.vy=p.vy
      return
    }
    const active=now-last<300&&p.action!=='dodge'&&p.action!=='hurt'
    const jump=active&&(press||c.jump&&!held)&&!p.airborne&&!pos.airborne&&p.stamina>=jumpCost
    if(jump)pending=press
    held=!!c.jump;press=0
    if(replayed&&active&&(replayed.x||replayed.z)){
      // Packets usually arrive partway through a frame. Do not count the
      // movement up to receipt as a correction and then walk the full dt.
      // Use the packet's last replayed input, so a fresh direction change
      // still takes effect immediately. Never apply this probe to the player.
      const overlap=Math.min(dt,Math.max(0,dt-(now-last)/1000))
      if(overlap>0){
        const probe={...pos}
        advance(probe,command(replayed),overlap,p)
        dx-=probe.x-pos.x;dz-=probe.z-pos.z
      }
    }
    replayed=null
    // Vary the correction rate continuously, without a sudden 3x change.
    const rate=6+12*Math.min(1,Math.max(0,Math.hypot(dx,dz)-.35))
    const k=1-Math.exp(-rate*dt)
    if(dx||dz){
      walkBody(pos,dx*k,dz*k,actors,bodies,null,changes)
      dx*=1-k;dz*=1-k
    }
    advance(pos,active?command(c):{crouch:p.crouch},dt,p,jump)
    if(vertical&&!jump){
      const goal=vertical
      if(goal.airborne)advance(goal,{crouch:goal.crouch},Math.min(.1,(now-last)/1000),p)
      if(goal.airborne){
        const floor=supportHeight(pos,pos.y,changes)
        if(pos.airborne||goal.y>floor+.01){
          const from=pos.y,blend=pos.airborne?.3:1
          pos.y=Math.max(floor,pos.y+(goal.y-pos.y)*blend)
          pos.vy+=(goal.vy-pos.vy)*blend
          pos.airborne=true;pos.crouch=goal.crouch
          limitCeiling(pos,from)
        }
      }else if(pos.airborne&&Math.abs(goal.y-supportHeight(pos,pos.y,changes))<.02){
        land(pos)
      }
    }
    vertical=null
  }
  return {send,receive,frame}
}
