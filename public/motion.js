import {walkBody,mobileBodies} from './rules.js'
import {movePlayer,supportHeight,land,jumpCost,limitCeiling} from './locomotion.js'
import {stepSeconds} from './sync.js'

// Inputs live on the local clock. Rebuild the position from the last processed input,
// then distribute only the remaining discrepancy across rendered frames.
export function prediction(pos){
  const sent=[]
  let sequence=0,dx=0,dz=0,last=0,vertical,blocked
  let held=false,press=0,pending=0
  function send(input,now){
    input.seq=++sequence
    if(input.jump&&!held)press=sequence
    held=!!input.jump
    sent.push({input,now})
    if(sent.length>64)sent.shift()
    return input
  }
  function advance(at,c,dt,p,state,jump=false){
    const actors=[...state.players.values(),...state.npcs.values()]
    at.stamina=p.stamina;at.exhausted=p.exhausted;at.reload=p.reload
    while(dt>1e-8){
      const step=Math.min(dt,stepSeconds)
      movePlayer(at,c,step,actors,mobileBodies(state.vehicles,state.craft),{jump})
      jump=false
      dt-=step
    }
  }
  function receive(p,state,now,reset){
    last=now
    const target={x:p.x,y:p.y,z:p.z,id:p.id,airborne:!!p.airborne,vy:p.vy??0,crouch:!!p.crouch}
    blocked=vertical=null
    if(reset||!p.hp||p.vehicle||p.bail||Math.hypot(pos.x-p.x,pos.z-p.z)>3.6){
      Object.assign(pos,target)
      dx=dz=press=pending=0;sent.length=0
      return
    }
    while(sent.length>1&&sent[1].input.seq<=p.ack)sent.shift()
    if(p.ack>=pending||p.airborne)pending=0
    if(sent.length&&sent[0].input.seq===p.ack&&p.action!=='dodge'&&p.action!=='hurt'){
      if(!p.speed&&!p.airborne)blocked=sent[0].input
      for(let i=0;i<sent.length;i++){
        // Bound speculation during a stalled connection. One half-tick has elapsed on average.
        const from=Math.max(sent[i].now+(i?0:1000/60),now-300)
        const to=sent[i+1]?.now??now
        advance(target,command(sent[i].input),(to-from)/1000,p,state,sent[i].input.seq===pending)
      }
    }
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
    const active=now-last<300&&p.action!=='dodge'&&p.action!=='hurt'
    const jump=active&&(press||c.jump&&!held)&&!p.airborne&&!pos.airborne&&p.stamina>=jumpCost
    if(jump)pending=press
    held=!!c.jump;press=0
    // Vary the correction rate continuously, without a sudden 3x change.
    const rate=6+12*Math.min(1,Math.max(0,Math.hypot(dx,dz)-.35))
    const k=1-Math.exp(-rate*dt)
    if(dx||dz){
      walkBody(pos,dx*k,dz*k,[...state.players.values(),...state.npcs.values()],state.vehicles,state.craft)
      dx*=1-k;dz*=1-k
    }
    advance(pos,active?command(c):{crouch:p.crouch},dt,p,state,jump)
    if(vertical&&!jump){
      const goal=vertical
      if(goal.airborne)advance(goal,{crouch:goal.crouch},Math.min(.1,(now-last)/1000),p,state)
      if(goal.airborne){
        const floor=supportHeight(pos)
        if(pos.airborne||goal.y>floor+.01){
          const from=pos.y,blend=pos.airborne?.3:1
          pos.y=Math.max(floor,pos.y+(goal.y-pos.y)*blend)
          pos.vy+=(goal.vy-pos.vy)*blend
          pos.airborne=true;pos.crouch=goal.crouch
          limitCeiling(pos,from)
        }
      }else if(pos.airborne&&Math.abs(goal.y-supportHeight(pos))<.02){
        land(pos)
      }
    }
    vertical=null
  }
  return {send,receive,frame}
}
