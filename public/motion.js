import {walkBody,mobileBodies} from './rules.js'
import {sprintSpeed,movePlayer,supportHeight,land,jumpBufferMs,limitCeiling} from './locomotion.js'
import {stepSeconds} from './sync.js'
import {driverPrediction} from './driver-prediction.js'
import {sampleTransit} from './abyss.js'

// Inputs live on the local clock. Rebuild the position from the last processed input,
// then distribute only the remaining discrepancy across rendered frames.
export function prediction(pos){
  const sent=[],motor=driverPrediction()
  let sequence=0,dx=0,dz=0,last=0,vertical,blocked,clock,tripTime,tripStart
  let held=false,sentHeld=false,press=0,pending=0,special=false,replayed
  let queued=0,queueUntil=0,rollStart=-Infinity
  function roll(input,p,now){
    if(special||!p.hp||p.vehicle||p.bail||pos.airborne||p.webbed||p.stunned||p.attackWait||pos.rollLeft>0)return
    rollStart=now
    pos.rollLeft=.34
    pos.rollYaw=input.x||input.z?Math.atan2(input.x,input.z):input.yaw+Math.PI/2
    pos.walkX=pos.walkZ=0
    dx=dz=0
  }
  let renderInput,timed=false,riding=false
  const edges=[]
  let contactAt=-Infinity,snapshotTick,rejected=false
  function send(input,now){
    input.seq=++sequence
    if(input.type==='input'&&!special&&!riding){
      input.walkAt=Math.round(now*1000)/1000
      timed=true
      edges.push({input,now})
      if(edges.length>64)edges.shift()
    }
    motor.send(input,now)
    // The render loop may see a key edge before the 30 Hz sender. A
    // render sample must never eat the sequence that acknowledges that edge.
    if(input.jump&&!sentHeld)press=sequence
    sentHeld=!!input.jump
    sent.push({input,now})
    if(sent.length>64)sent.shift()
    return input
  }
  // Share references within a packet only. Every substep still runs full
  // collision checks, including the other players and moving vehicles.
  let actors,bodies,changes
  function advance(at,c,dt,p,jump=false){
    at.lab=p.lab
    at.webbed=p.webbed||0
    at.reload=p.reload;at.weapon=p.weapon
    while(dt>1e-8){
      const step=Math.min(dt,stepSeconds)
      movePlayer(at,c,step,actors,bodies,{jump,dodge:at.rollLeft,roll:at.rollYaw,stun:at.stunned},changes)
      at.rollLeft=Math.max(0,(at.rollLeft||0)-step)
      at.stunned=Math.max(0,(at.stunned||0)-step)
      jump=false
      dt-=step
    }
  }
  function resetTo(target){
    tripTime=tripStart=undefined
    rollStart=-Infinity
    Object.assign(pos,target)
    edges.length=0;renderInput=null;timed=false
    dx=dz=press=pending=queued=0;sent.length=0
    clock=vertical=blocked=replayed=null
    contactAt=-Infinity;rejected=false;held=sentHeld=false
  }
  function acknowledgedAt(p,tick){
    const first=sent[0],c=first.input
    if(Number.isFinite(p.walkTime)&&Number.isFinite(c.walkAt)&&Math.abs(p.walkTime-c.walkAt)<300)
      return p.walkTime
    // An acknowledgement says which input ran, not how many ticks it ran.
    // In uniform motion the displacement itself tells us that tick count.
    // This avoids treating a late or coalesced input as a change of speed.
    let at=first.now+stepSeconds*500
    const len=Math.hypot(c.x,c.z)
    const previous=clock
    clock=null
    if(previous&&tick>previous.tick&&tick-previous.tick<=10){
      // Receipt time moves with network jitter. A server tick always covers
      // the same interval even during a turn, jump or a coalesced packet.
      const expected=previous.at+(tick-previous.tick)*stepSeconds*1000
      const error=at-expected
      // A straight run constrains the interval very well. While turning or
      // changing pace the input timestamp is the better heading sample.
      const turning=Math.abs(c.x-previous.cx)+Math.abs(c.z-previous.cz)>.003||
        !!c.sprint!==previous.sprint||!!c.aim!==previous.aim
      // A 30 Hz stream must not correct the steady clock twice as quickly
      // as a 15 Hz one. Bound the influence of a single late observation.
      const gain=turning?.55:1-Math.pow(.98,Math.min(1,(tick-previous.tick)/2))
      if(Math.abs(error)<160)at=expected+Math.max(-22,Math.min(22,error*gain))
    }else if(previous&&previous.speed===p.speed&&p.speed&&len&&!p.airborne&&!pending){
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
    clock={x:p.x,z:p.z,speed:p.speed,at,tick,cx:c.x,cz:c.z,sprint:!!c.sprint,aim:!!c.aim}
    // Never trim the start of a pending direction, speed or jump change.
    for(let i=1;i<sent.length&&sent[i].now<at;i++){
      const n=sent[i].input
      if(n.x!==c.x||n.z!==c.z||n.aim!==c.aim||n.sprint!==c.sprint||n.crouch!==c.crouch||n.jump)return sent[i].now
    }
    return at
  }
  let warpSeq
  function receive(p,state,now,reset,tick){
    if(!reset&&Number.isFinite(tick)&&tick<snapshotTick)return
    if(p.warpSeq!==warpSeq){reset=true;warpSeq=p.warpSeq}
    snapshotTick=tick
    riding=!!p.vehicle
    last=now
    replayed=null
    changes=Array.isArray(state.poles)?new Map(state.poles.map(a=>[a.id,a])):state.poles
    actors=[...state.players.values(),...state.npcs.values()]
    bodies=mobileBodies(state.vehicles,state.craft)
    // Without a craft collection, mobileBodies may return a single-use iterator.
    if(!Array.isArray(bodies))bodies=[...bodies]
    motor.receive(p,now,tick,reset,bodies,changes,actors,state.debris)
    const target={stopRate:p.stopRate||0,bodyYaw:p.bodyYaw??p.yaw,wasWalking:p.wasWalking,walkX:p.walkX??(p.speed||0)*Math.sin(p.bodyYaw??p.yaw??0),walkZ:p.walkZ??(p.speed||0)*Math.cos(p.bodyYaw??p.yaw??0),rollLeft:p.rollLeft??(p.action==='dodge'?.2:0),rollYaw:p.rollYaw||0,stunned:p.stunned??(p.action==='hurt'?.05:0),grace:p.grace||0,shortJump:p.shortJump,x:p.x,y:p.y,z:p.z,id:p.id,airborne:!!p.airborne,vy:p.vy??0,crouch:!!p.crouch}
    blocked=vertical=null
    const prior=special
    special=!!(p.swimming||p.parachute||p.transit)
    // The lift can travel several floors without any horizontal displacement.
    // Do not replay movement on the last floor after an authoritative arrival.
    if(reset||!p.hp||p.vehicle||p.bail||prior!==special||
      !p.airborne&&!special&&Math.abs(target.y-pos.y)>2.4)return resetTo(target)
    if(special)return
    // A burst may acknowledge the newest input before the simulation has
    // consumed its duration. Retire inputs on the consumed clock in that case.
    const aligned=timed&&Number.isFinite(p.walkTime)&&Math.abs(now-p.walkTime)<1000
    while(sent.length>1&&sent[1].input.seq<=p.ack&&(!aligned||sent[1].now<=p.walkTime))sent.shift()
    // A descending snapshot may still describe the previous arc. An
    // acknowledged but queued press isn't a rejected takeoff.
    rejected=!!pending&&p.ack>=pending&&!p.airborne&&!p.jumpQueued
    if(!p.jumpQueued&&(p.ack>=pending||p.airborne&&p.vy>0))pending=0
    if(sent.length&&(aligned||sent[0].input.seq>=p.ack)){
      const haveAck=aligned||sent[0].input.seq===p.ack
      // Before the first acknowledged press the snapshot can still show a
      // stationary character. Replay from the press, not from the stale stop.
      if(haveAck&&!aligned&&!p.speed&&!p.airborne&&!p.rollLeft)blocked=sent[0].input
      const begin=Math.max(haveAck?acknowledgedAt(p,tick):sent[0].now,now-(aligned?1000:500))
      replayed=sent[0].input
      if(timed&&p.speed&&begin>now){
        // A LAN acknowledgement can be part of a step ahead of this frame.
        const d=Math.hypot(replayed.x,replayed.z)
        const ahead=p.speed*Math.min(stepSeconds,(begin-now)/1000)
        if(d>0)walkBody(target,-ahead*replayed.x/d,-ahead*replayed.z/d,actors,bodies,null,changes)
      }
      for(let i=0;i<sent.length;i++){
        const from=i?Math.max(sent[i].now,begin):begin
        const to=Math.min(now,sent[i+1]?.now??now)
        if(to>from)replayed=sent[i].input
        if(!p.rollLeft&&from<=rollStart&&to>rollStart){
          advance(target,command(sent[i].input),(rollStart-from)/1000,p)
          target.rollLeft=.34;target.rollYaw=pos.rollYaw
          advance(target,command(sent[i].input),(to-rollStart)/1000,p)
          continue
        }
        advance(target,command(sent[i].input),(to-from)/1000,p,sent[i].input.seq===pending)
      }
    }else clock=null
    if(p.rollLeft||now-rollStart>260){
      rollStart=-Infinity
      if(target.rollLeft>0&&pos.rollLeft>0)pos.rollLeft=Math.min(pos.rollLeft,target.rollLeft)
      else pos.rollLeft=target.rollLeft
      pos.rollYaw=target.rollYaw
    }
    pos.stunned=target.stunned
    // The target is at packet arrival. The rendered position is still at
    // the previous frame. Resolve that overlap once in frame(), below.
    // Several old snapshots can arrive before a single render. A hard reset
    // here used to erase the replay queue in the middle of a sprint. Keep
    // ordinary grounded corrections on the swept path. Warps, new lives,
    // seats and support changes already took the explicit reset above.
    const grounded=timed&&!p.airborne&&!pos.airborne&&!p.rollLeft&&!p.stunned
    if(Math.hypot(pos.x-target.x,pos.z-target.z)>(grounded?12:3.6))return resetTo(target)
    if(!pending){
      vertical=target
    }
    dx=target.x-pos.x;dz=target.z-pos.z
  }
  // A blocked 30 Hz step can fit into two shorter render steps. Respect the
  // confirmed stop until the controls, support or authoritative position change.
  function command(c){
    return blocked&&blocked.x===c.x&&blocked.z===c.z&&!!blocked.sprint===!!c.sprint&&
      !!blocked.crouch===!!c.crouch&&!c.jump&&!pos.airborne?{...c,x:0,z:0}:c
  }
  function segments(at,c,p,from,to,jump){
    let prior=renderInput??{},t=from
    for(const edge of edges){
      if(edge.now>to)break
      if(t<edge.now){
        advance(at,command(prior),(edge.now-t)/1000,p,jump)
        jump=false;t=edge.now
      }
      prior=edge.input
    }
    if(t<to)advance(at,command(edges.length?prior:c),(to-t)/1000,p,jump)
  }
  function frame(dt,c,p,state,now){
    if(p.vehicle)return motor.frame(dt,c,p,now)
    if(!p.hp||p.bail||!pos.id)return
    if(special){
      const path=p.transit
      if(path?.from&&path.to&&path.end>path.start&&Number.isFinite(snapshotTick)&&
        (path.type==='lift'||path.type==='top'||path.type==='floor'||path.type==='train')){
        // Render between snapshots. Bleed in clock error without backing up
        // on a delayed packet, and stop extrapolating if the stream stalls.
        const sample=snapshotTick*stepSeconds+Math.min(.12,Math.max(0,(now-last)/1000))
        if(tripStart!==path.start||sample-tripTime>.3)tripTime=sample
        else if(now-last<120){
          const next=tripTime+dt
          tripTime=next+Math.max(-dt*.1,Math.min(dt*.1,(sample-next)*dt*4))
        }
        tripStart=path.start
        sampleTransit(pos,path,tripTime)
        return
      }
      const k=Math.hypot(p.x-pos.x,p.y-pos.y,p.z-pos.z)>4?1:1-Math.exp(-dt*24)
      for(const axis of ['x','y','z'])pos[axis]+=(p[axis]-pos[axis])*k
      pos.airborne=p.airborne
      pos.vy=p.vy
      return
    }
    const active=now-last<(timed&&!pos.airborne&&!p.airborne&&!p.stunned&&!pos.rollLeft?420:300)
    const edge=press||(c.jump&&!held?sequence+1:0)
    if(!active||pos.airborne&&pos.vy>=0||!edge&&now>queueUntil)queued=0
    else if(edge&&pos.airborne){
      queued=edge
      queueUntil=now+jumpBufferMs
    }
    if(edge&&pos.rollLeft>0&&pos.rollLeft<=.145){queued=edge;queueUntil=now+145}
    const jump=active&&!pos.rollLeft&&!pos.stunned&&(!pos.airborne||pos.grace>0)&&(!p.airborne||p.vy<0)&&!!(edge||queued)
    if(jump){
      pending=edge||queued
      contactAt=-Infinity
    }
    if(!pos.airborne&&!pos.rollLeft)queued=0
    held=!!c.jump;press=0
    if(replayed&&active&&(timed||replayed.x||replayed.z)){
      // Packets usually arrive partway through a frame. Do not count the
      // movement up to receipt as a correction and then walk the full dt.
      // Use the packet's last replayed input, so a fresh direction change
      // still takes effect immediately. Never apply this probe to the player.
      const overlap=Math.min(dt+(timed?.025:0),Math.max(0,dt-(now-last)/1000))
      if(overlap>0){
        const probe={...pos}
        if(timed)segments(probe,replayed,p,now-dt*1000,now+(overlap-dt)*1000,false)
        else advance(probe,command(replayed),overlap,p)
        dx-=probe.x-pos.x;dz-=probe.z-pos.z
      }
    }
    replayed=null
    // Ease correction while the controls are changing. An old packet must
    // not cancel or reverse the very first frame of a new direction.
    const error=Math.hypot(dx,dz),moving=active&&(c.x||c.z)
    const rate=(moving?4.4:7.5)+8*Math.min(1,Math.max(0,error-.35))
    let k=1-Math.exp(-rate*dt)
    if(timed&&error>.25&&!pos.airborne&&!p.airborne)k=Math.min(k,3.2*dt/error)
    if(moving&&dx*c.x+dz*c.z<0){
      const speed=c.crouch?2.2:c.aim?2.7:c.sprint?sprintSpeed:4.5
      k=Math.min(k,speed*.58*dt/error)
    }
    if(dx||dz){
      const steps=Math.max(1,Math.ceil(error*k/.14))
      for(let i=0;i<steps;i++)walkBody(pos,dx*k/steps,dz*k/steps,actors,bodies,null,changes)
      dx*=1-k;dz*=1-k
    }
    const flying=pos.airborne
    if(active&&timed&&edges.length)segments(pos,c,p,now-dt*1000,now,jump)
    else advance(pos,active?command(c):{crouch:p.crouch},dt,p,jump)
    if(timed){
      while(edges.length&&edges[0].now<=now)renderInput=edges.shift().input
      if(!edges.length)renderInput=c
    }
    if(flying&&!pos.airborne)contactAt=now
    if(vertical&&!jump){
      const goal=vertical
      if(goal.airborne)advance(goal,{crouch:goal.crouch},Math.max(0,Math.min(.1,(now-last)/1000)),p)
      if(goal.airborne){
        const floor=supportHeight(pos,pos.y,changes,bodies)
        // The final descending sample can arrive one simulation step after
        // local contact. Never lift a grounded avatar for that last fraction.
        const contact=Math.max(.01,-goal.vy*stepSeconds)
        if(pos.airborne||goal.y>floor+contact&&(goal.vy>0||now-contactAt>300)){
          // Arrival jitter perturbs flight phase. Compare the two ballistic
          // arcs at their apex: a small clock difference on the same arc
          // needs no change to vertical velocity or height.
          const apex=a=>a.y+(a.vy+19*stepSeconds/2)**2/(a.vy<-.317?48.64:38)
          const parallel=pos.airborne&&Math.abs(apex(pos)-apex(goal))<.012&&Math.abs(pos.vy-goal.vy)<3.8
          const from=pos.y,blend=!pos.airborne?1:parallel?0:Math.min(.32,dt*8)
          pos.y=Math.max(floor,pos.y+(goal.y-pos.y)*blend)
          pos.vy+=(goal.vy-pos.vy)*blend
          pos.airborne=true;pos.crouch=goal.crouch
          if(!parallel&&(!goal.shortJump||blend===1))pos.shortJump=!!goal.shortJump
          limitCeiling(pos,from)
        }
      }else if(pos.airborne&&!p.airborne&&Math.abs(goal.y-supportHeight(pos,pos.y,changes,bodies))<.02){
        if(rejected||pos.y<=goal.y+.08){
          land(pos,goal.y)
          contactAt=now
        }
      }
    }
    vertical=null
  }
  return {send,receive,frame,roll}
}
