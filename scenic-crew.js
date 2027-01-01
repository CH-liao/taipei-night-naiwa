import {decor} from './public/world-regions.js'
import {ridePose} from './public/rides.js'
import {boatPose,deckHand,sailings,armClearance,diveLimit} from './public/river-traffic.js'
import {action} from './simulation-common.js'

const stalls=decor.filter(a=>a.kind==='parkIndustry'&&['ticket','stall'].includes(a.part))
const routes=sailings.filter(a=>a.sail)
const seats=[['wheel',[0,2,4,6,8,10,12,14,16,18,20,22]],['coaster',[1,2,3]],['orbit',[1,3,4,5,7]],['drop',[-1,1]]]
const nearby=(p,q,r)=>Math.abs(p.z-q.z)<r&&Math.abs(p.x-q.x)<r
// Fixed jobs share the normal damage, alert, death and respawn machinery.
// Only their work position is constrained to a counter, cabin or boat.
export function scenicCrew(w,npc){
  const staff=[],market=[],riders=[],crews=new Map(),courses=new Map()
  let next=0,active=[]
  function post(role,spot,fields){
    const n=npc(role,spot)
    n._.stationary=true
    Object.assign(n,fields)
    return n
  }
  function wake(){
    const visitors=[...w.players.values()]
    const close=(q,r)=>visitors.some(p=>nearby(p,q,r))
    if(!staff.length&&close({x:50,z:-843},320)){
      for(const a of stalls){
        const spot={x:a.x,y:.78,z:a.z+.06,yaw:0}
        staff.push(post('vendor',spot,{job:'vendor'}))
      }
      for(const [rideId,list] of seats)for(const cabin of list)
        riders.push(post('ped',ridePose(rideId,w.time,cabin),{rideId,cabin,job:'visitor'}))
    }
    if(!market.length&&close({x:1750,z:241},120)){
      for(const x of [1742,1758])market.push(post('vendor',{x,y:.62,z:237.85,yaw:0},{job:'vendor',form:'mouse'}))
    }
    for(const n of market)n._.asleep=!close(n._.home,100)
    for(const n of staff)n._.asleep=!close(n._.home,100)
    for(const n of riders)n._.outside=!close(ridePose(n.rideId,w.time,n.cabin),158)
    active=[]
    for(const lane of routes){
      const near=close(lane,235)&&close(boatPose(lane,w.time,w.craft,courses.get(lane)),crews.get(lane)?.[0]._.asleep===false?139:117)
      if(near&&!crews.has(lane)){
        const boat=boatPose(lane,w.time,w.craft)
        crews.set(lane,[0,1].map(i=>post('ped',deckHand(boat,i),{sailing:true,crewLane:i===0?sailings.indexOf(lane):undefined,job:'sailor',form:i?'pink':'mouse'})))
      }
      const pair=crews.get(lane)
      if(!pair)continue
      for(const n of pair)n._.asleep=!near
      if(near)active.push([lane,pair])
    }
  }
  function anchor(n,q){
    Object.assign(n,q)
    n._.home=q
    n.speed=0
    n.bodyYaw=q.yaw
  }
  w.surfaceTraffic=[]
  function course(lane){
    const prev=courses.get(lane)
    if(prev?.time===w.time)return prev
    const boat=boatPose(lane,w.time,w.craft,prev)
    boat.time=w.time
    boat.limit=lane.water.y-diveLimit
    courses.set(lane,boat)
    return boat
  }
  return ()=>{
    if(w.time>=next){next=w.time+.45;wake()}
    for(const n of market)if(!n._.asleep)anchor(n,n._.home)
    for(const n of staff)if(!n._.asleep)anchor(n,n._.home)
    for(const n of riders){
      let taken=n._.outside
      if(!taken)for(const p of w.players.values()){
        if(p.attraction===n.rideId&&p.cabin===n.cabin){taken=true;break}
      }
      n._.asleep=taken
      if(!taken)anchor(n,ridePose(n.rideId,w.time,n.cabin))
    }
    w.surfaceTraffic.length=0
    const rising=w.craft.find(v=>v.kind==='kraken'&&v.hp&&v.y< -8&&v.y> -15)
    if(rising)for(const lane of sailings){
      if(nearby(rising,lane,132))w.surfaceTraffic.push(course(lane))
    }
    for(const [lane,pair] of active){
      const boat=course(lane)
      for(let i=0;i<2;i++)anchor(pair[i],deckHand(boat,i))
    }
  }
}
export function onPost(w,n,dt){
  const m=n._
  if(m.alert?.at<=w.time)w.alarm(n,m.alert)
  m.fear=Math.max(0,m.fear-dt)
  const scared=m.fear>0||n.hit>0
  n.brace=scared?1:0
  n.crouch=scared&&!n.rideId
  if(m.handoff>w.time)return action(n,'stock')
  if(n.rideId)return action(n,'chair')
  if(scared)return action(n,'surprise')
  if(n.sailing)return action(n,(w.time+n.variant)%14<2?'wave':'survey')
  for(const p of w.players.values()){
    if(p.hp&&p.z>n.z&&nearby(p,n,4)&&Math.abs(p.y-n.y)<2){
      n.look=Math.atan2(p.x-n.x,p.z-n.z)*.6
      return action(n,w.time%4<2?'wave':'chat')
    }
  }
  n.look=0
  action(n,['stock','idle','check','chat'][Math.floor(w.time/3+n.variant)%4])
}

export function clearAscent(traffic,v,prev){
  for(const boat of traffic){
    if(prev.y>boat.limit||v.y<=boat.limit||Math.hypot(boat.x-v.x,boat.z-v.z)>=armClearance(boat.size)-.001)continue
    v.y=boat.limit-.01
    v.vy=0
    break
  }
}
