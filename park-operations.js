import {attractionAt,parkBeat} from './public/leisure.js'
import {rides,boardSeat,ridePose,waitSeconds} from './public/rides.js'

function settle(p){
  Object.assign(p,{speed:0,vy:0,airborne:false,crouch:false,aim:false,walkX:0,walkZ:0})
  Object.assign(p._,{input:{},jump:false,press:null,buffer:null,swing:null,walkPhase:null})
}
export function exitAttraction(w,p,disconnect=false){
  const ride=rides.find(r=>r.id===p.attraction)
  if(ride){
    let spot
    for(const dz of [0,1.5,3,4.5])for(const dx of [0,-1.3,1.3,-2.6,2.6]){
      if(spot)break
      const here={x:ride.x+dx,z:ride.z+dz,y:0}
      if(w.free(p,here,null,.55))spot=here
    }
    if(!spot&&!disconnect)return w.notice(p.id,'月台暫時被擋住，請稍後按 F 離座')
    Object.assign(p,spot??{x:ride.x,z:ride.z,y:0},{yaw:0,bodyYaw:0,pitch:0,protect:1})
  }
  p.attraction=null;p.cabin=null;p.arcade=null
  p._.queueRide=null;p._.cabinet=null
  p.action='idle';p.age=0
  settle(p)
}
function board(w,p,r,seat){
  const occupied=new Set([...w.players.values()].filter(a=>a.attraction===r.id).map(a=>a.cabin))
  const capacity=r.id==='orbit'?8:r.id==='coaster'?4:1
  while(occupied.has(seat)&&seat<capacity-1)seat++
  if(occupied.has(seat)){
    p._.queueRide=null
    return w.notice(p.id,'座位使用中，請等候下一班')
  }
  p._.lastBeat=-1;p._.stars=0
  // Suppress the outgoing guest in this same snapshot, including when
  // a queued player boards after the scenery tick.
  const guest=w.npcs?.find(n=>n.rideId===r.id&&n.cabin===seat)
  if(guest)guest._.asleep=true
  p.attraction=r.id;p.cabin=seat;p._.queueRide=null
  p.action='chair';p.age=0
  settle(p)
  parkStep(w,p)
}
// Never accept coordinates, score, elapsed time, seat number or currency
// from an input packet. A queued player remains on foot and can walk away.
export function parkAction(w,p,op){
  if(p.arcade||p.attraction){
    if(p.attraction&&op==='parkBeat'){
      const {beat,open}=parkBeat(w.time)
      if(p._.lastBeat===beat)return true
      p._.lastBeat=beat
      if(open)p._.stars++
      w.notice(p.id,(open?'★ 命中！':'錯過了！')+'　本趟集星 '+p._.stars)
    }
    if(op==='enter'||op==='leaveArcade')exitAttraction(w,p)
    return true
  }
  if(op==='leaveArcade'){p._.queueRide=null;return true}
  if(op!=='use'&&op!=='enter')return false
  const a=attractionAt(p)
  if(!a||a.game!=null&&op!=='use')return false
  if(p.primed||p._.dodge||p._.stun||p.webbed||p.climb||p.reload||p._.swing)return true
  if(a.game!=null){
    p.arcade=a.game+1
    p._.cabinet={x:p.x,y:p.y,z:p.z,until:w.time+180}
    p._.queueRide=null
    settle(p)
    p.action='idle'
    return true
  }
  const seat=boardSeat(a.id,w.time)
  if(seat!=null)board(w,p,a,seat)
  else{
    p._.queueRide=a
    w.notice(p.id,'已排隊 · '+Math.ceil(waitSeconds(a.id,w.time))+' 秒後自動登乘，離開月台取消')
  }
  return true
}
export function parkStep(w,p){
  const r=p._.queueRide
  if(r){
    if(attractionAt(p)!==r||p.primed||p.reload||p._.swing||p._.dodge||p._.stun||p.webbed)p._.queueRide=null
    else{
      const seat=boardSeat(r.id,w.time)
      if(seat!=null)board(w,p,r,seat)
    }
  }
  if(p.attraction){
    const {x,y,z,yaw}=ridePose(p.attraction,w.time,p.cabin)
    Object.assign(p,{x,y,z,yaw,bodyYaw:yaw,action:'chair'})
    return true
  }
  if(p.arcade){
    const {x,y,z,until}=p._.cabinet
    if(w.time>=until)exitAttraction(w,p)
    else Object.assign(p,{x,y,z,yaw:Math.PI,bodyYaw:Math.PI})
    return true
  }
  return false
}
