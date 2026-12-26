import {walkBody,needsRest} from './rules.js'

// Inputs live on the local clock. Rebuild the position from the last processed input,
// then distribute only the remaining discrepancy across rendered frames.
export function prediction(pos){
  const sent=[]
  let sequence=0,dx=0,dz=0,last=0
  function send(input,now){
    input.seq=++sequence
    sent.push({input,now})
    if(sent.length>64)sent.shift()
    return input
  }
  function advance(at,c,dt,p,state){
    if((!c.x&&!c.z)||dt<=0)return
    const speed=c.crouch?2.2:c.aim&&!p.reload?2.7:c.sprint&&!needsRest(p)?7.5:4.5
    const factor=dt*speed/Math.max(1,Math.hypot(c.x,c.z))
    at.crouch=c.crouch
    walkBody(at,c.x*factor,c.z*factor,[...state.players.values(),...state.npcs.values()],state.vehicles.values())
  }
  function receive(p,state,now,reset){
    last=now
    if(reset||!p.hp||p.vehicle||Math.hypot(pos.x-p.x,pos.z-p.z)>3.6){
      Object.assign(pos,{x:p.x,y:p.y,z:p.z,id:p.id})
      dx=dz=0;sent.length=0
      return
    }
    while(sent.length>1&&sent[1].input.seq<=p.ack)sent.shift()
    const target={x:p.x,y:p.y,z:p.z,id:p.id}
    if(sent[0]?.input.seq===p.ack&&p.action!=='dodge'&&p.action!=='hurt'){
      for(let i=0;i<sent.length;i++){
        // Bound speculation during a stalled connection. One half-tick has elapsed on average.
        const from=Math.max(sent[i].now+(i?0:1000/60),now-300)
        const to=sent[i+1]?.now??now
        advance(target,sent[i].input,(to-from)/1000,p,state)
      }
    }
    dx=target.x-pos.x;dz=target.z-pos.z
  }
  function frame(dt,c,p,state,now){
    if(!p.hp||p.vehicle||!pos.id)return
    if(now-last<300&&p.action!=='dodge'&&!(p.action==='hurt'&&p.hit>.24)){
      advance(pos,c,dt,p,state)
    }
    const k=1-Math.exp(-(Math.hypot(dx,dz)>.65?18:6)*dt)
    if(dx||dz){
      walkBody(pos,dx*k,dz*k,[...state.players.values(),...state.npcs.values()],state.vehicles.values())
      dx*=1-k;dz*=1-k
    }
    pos.y+=(p.y-pos.y)*(1-Math.exp(-25*dt))
  }
  return {send,receive,frame}
}

export function stride(){
  let x,z,phase=0,weight=0
  return function step(pos,dt,active){
    const distance=x==null?0:Math.hypot(pos.x-x,pos.z-z)
    x=pos.x;z=pos.z
    const speed=active&&dt&&distance<1?Math.min(8,distance/dt):0
    phase+=Math.min(15,speed*2.2)*dt
    weight+=(Math.min(1,speed/2.5)-weight)*(1-Math.exp(-19*dt))
    return Math.sin(phase)*weight
  }
}
