import {onBridge} from './public/world-regions.js'
import {bounds,water,marinas,ground,nearbyWalls,walls} from './public/map.js'
import {marine,craftSpecs as craftStats,roadSpecs as vehicleStats,seatPose,vehicleContact,bodyRadius,traceWall} from './public/rules.js'
import {land,supportHeight} from './public/locomotion.js'
import {blockedByWall,carsTouch} from './public/driving.js'

const {abs,min,max,sin,cos,atan2,hypot,sqrt,PI}=Math
const clamp=(n,a,b)=>max(a,min(n,b))
const wrap=a=>atan2(sin(a),cos(a))
const channel=water[0],left=channel.x-channel.w/2,right=channel.x+channel.w/2
const top=channel.z-channel.d/2,bottom=channel.z+channel.d/2
const waterline=channel.y-1.18
// The eastern river bridge pier is the only submerged wall on this bank.
const pier=walls.find(b=>b.base<channel.y&&b.x>channel.x)
const nearPier=v=>pier&&hypot(max(0,abs(v.x-pier.x)-pier.w/2),max(0,abs(v.z-pier.z)-pier.d/2))<
  hypot(craftStats.boat.w,craftStats.boat.d)/2+.35
const river=(x,z)=>x>=left&&x<=right&&z>=top&&z<=bottom
const inland=(x,z)=>x>=bounds.minX+.4&&x<=bounds.maxX-.4&&z>=bounds.minZ+.4&&z<=bounds.maxZ-.4
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const seat=(world,p)=>world.craft.find(v=>v.id===p.vehicle&&v.seats[p.seat]===p.id)
function closestPier(v){
  return marinas.reduce((best,m)=>distance(v,m)<distance(v,best)?m:best)
}

// The vacated seat never passes through a second board/exit interaction.
// Only the room can transfer ownership and clear the old pilot's inputs.
export function switchSeat(world,p){
  const v=seat(world,p)
  if(!v?.hp||p._.lock>0)return
  const next=p.seat?0:1
  if(next>=v.seats.length||v.seats[next]!=null)return world.notice(p.id,'沒有空座位')
  if(next&&(!v.grounded||abs(v.speed)>3))return world.notice(p.id,'請先停穩再換位')
  v.seats[p.seat]=null
  v.seats[next]=p.id
  if(!next)v._.owner=p.id
  v.returning=false
  v._.plan=null
  Object.assign(p,seatPose(v,next),{seat:next,exitConfirm:0})
  Object.assign(p._,{lock:.4,input:{},jump:false,press:null,launch:false})
  world.notice(p.id,next?'已切換至乘客座':'已接管駕駛座')
}

function steer(v,x,z,limit){
  const boat=marine(v.kind),d=hypot(x-v.x,z-v.z)
  const err=wrap(atan2(x-v.x,z-v.z)-v.yaw)
  const speed=abs(err)>.43||d<.48?0:min(limit,d*1.36,sqrt(d*12))
  return {x:d<.48?0:-clamp(err*2.7,-1,1),z:speed/(craftStats[v.kind].speed*.8),brake:boat&&!speed}
}

function clearDescent(world,v,pad,top){
  // Test the entire approach, not only the last 2.7 metres of headroom.
  // A craft already under a bridge can descend there; one over a roof or
  // standing light needs to clear the obstacle before beginning its flare.
  const stat=craftStats[v.kind]
  if(!inland(pad.x,pad.z)||river(pad.x,pad.z)||blockedByWall(pad,{...stat,height:stat.height+max(0,top-pad.y)},null,bounds)||
     world.poleContact(pad,true))return false
  for(const group of [world.vehicles,world.craft])for(const body of group){
    if(body!==v&&carsTouch(pad,body))return false
  }
  return !world.actors.some(a=>a.hp&&!a.vehicle&&abs(a.y-pad.y)<1.85&&vehicleContact(pad,a,bodyRadius(a)+.45))
}

function recoveryRoute(world,v){
  if(marine(v.kind)){
    // Approach parallel to the bank. A boat heading straight into a quay
    // cannot bring its centre close enough to the boarding strip.
    const end=closestPier(v)
    const ahead=v.z<end.z?1:-1
    // On the upstream leg pass the eastern bridge pier out in the river.
    // Leave room beyond its southern face to straighten before docking.
    const bridge=end.z===-7&&v.z< -15
    return {x:end.west?left+2.12:right-2.12,gateX:end.west?left+3.96:right-3.96,z:end.z,gate:end.z-ahead*(bridge?6:8),bridge,clearPier:nearPier(v),
      phase:bridge?'bridge':'approach'}
  }
  const pad={...v,y:ground(v.x,v.z,v.y)}
  if(abs(v.speed)<2&&clearDescent(world,v,pad,v.y))
    return {x:v.x,y:pad.y,z:v.z,phase:'descend'}
  return {...v._.home,phase:'climb'}
}

// With nobody at the controls a passenger may take over at any time.
// Return commands use the ordinary rudder, brakes, lift and collision sweep.
export function recoveryInput(world,v,driver){
  const m=v._
  const passenger=world.find(v.seats.find((id,i)=>i>0&&id))
  if(driver||!passenger||v.grounded&&abs(v.speed)<.12&&world.exitSpot(passenger,v)){
    v.returning=false
    m.plan=null
    return driver?._.input
  }
  if(!v.returning)world.notice(passenger.id,'自動返航中 · K 接管 · U 緊急離座')
  v.returning=true
  const plan=m.plan??=recoveryRoute(world,v)
  if(marine(v.kind)){
    if(v.kind==='sub'&&!v.grounded)return {jump:true,z:0,x:0}
    // If the boat can slide past the pier but doesn't have space to yaw,
    // pull or back out along the keel before requesting a turn.
    if(plan.clearPier&&nearPier(v)){
      const nx=v.x-pier.x,nz=v.z-pier.z
      const along=nx*sin(v.yaw)+nz*cos(v.yaw)
      return {x:0,z:along>=0?.13:-.36}
    }
    plan.clearPier=false
    if(plan.phase==='bridge'){
      if(hypot(v.x+118,v.z+15)>.97)return steer(v,-118,-15,6.8)
      plan.phase='approach'
    }
    if(plan.phase==='approach'&&hypot(v.x-plan.gateX,v.z-plan.gate)<.91)plan.phase='dock'
    if(plan.phase==='approach')return steer(v,plan.gateX,plan.gate,plan.bridge?3.2:6.8)
    return steer(v,plan.x,plan.z,2.35)
  }
  if(plan.phase==='climb'){
    // Choose a safe transit height for the swept rotor corridor.
    if(plan.cruiseY==null){
      plan.cruiseY=76
      for(const b of walls){
        if(b.x+b.w/2<min(v.x,plan.x)-5||b.x-b.w/2>max(v.x,plan.x)+5||
           b.z+b.d/2<min(v.z,plan.z)-5||b.z-b.d/2>max(v.z,plan.z)+5)continue
        plan.cruiseY=max(plan.cruiseY,b.base+b.h+6)
      }
    }
    if(v.y>plan.cruiseY)plan.phase='cruise'
  }
  if(plan.phase==='cruise'&&distance(v,plan)<1.3&&abs(v.speed)<1){
    const pad={...v,y:plan.y}
    if(clearDescent(world,v,pad,v.y))plan.phase='descend'
    else{
      // A different player may be standing on the helipad. Try the clear
      // apron to either side, without teleporting or pushing anyone aside.
      const home=m.home
      for(const [dx,dz] of [[-10,0],[0,10],[10,10],[-10,10],[0,0]]){
        const dest={...pad,x:home.x+dx,z:home.z+dz}
        if(clearDescent(world,v,dest,v.y)){plan.x=dest.x;plan.z=dest.z;break}
      }
    }
  }
  if(plan.phase==='climb')return {jump:true}
  if(plan.phase==='cruise')return steer(v,plan.x,plan.z,18)
  // Flare before touching down. Pulse lift once above the last metre to
  // arrest a fast descent instead of holding the descend key into the pad.
  const high=v.y-plan.y>5
  return {crouch:high||v.vy> -2.2,jump:!high&&v.vy< -3}
}

// moveBody intentionally rejects coordinates outside the pedestrian area.
// The river and open air instead share this three-dimensional clearance test.
function open(world,p,q){
  const r=bodyRadius(p)
  for(const b of nearbyWalls(q.x,q.z)){
    if(q.y>=b.base+b.h-.01||q.y+1.8<=b.base)continue
    if(abs(q.x-b.x)<r+b.w/2&&abs(q.z-b.z)<r+b.d/2)return false
  }
  for(const v of [world.vehicles,world.craft])for(const body of v){
    if(abs(q.y-body.y)<1.8&&vehicleContact(body,q,r))return false
  }
  for(const group of [world.players.values(),world.npcs])for(const a of group){
    if(a!==p&&a.hp&&!a.vehicle&&abs(q.y-a.y)<1.45&&distance(q,a)<r+bodyRadius(a))return false
  }
  return true
}

export function emergencyExit(world,p,v){
  const stat=craftStats[v.kind]??vehicleStats[v.kind],boat=marine(v.kind)||!!vehicleStats[v.kind]
  const side=p.seat?1:-1
  for(const sign of [side,-side]){
    for(const back of [0,-1,1,-2,2]){
      const off=sign*(stat.w/2+1.22)
      const x=v.x+cos(v.yaw)*off+sin(v.yaw)*back,z=v.z-sin(v.yaw)*off+cos(v.yaw)*back
      const wet=river(x,z)&&!(onBridge(x,z)&&v.y>=5.8),height=wet?channel.y:supportHeight({x,z,y:v.y},v.y)
      if(boat&&!wet)continue
      const swimming=wet&&v.y-height<2.4
      const parachute=!swimming&&v.y-height>1.1
      const y=swimming?waterline:parachute?v.y+.08:height
      const spot={x,y,z}
      if(!swimming&&!parachute&&!inland(x,z))continue
      if(!open(world,p,spot))continue
      if(traceWall({x:v.x,y:v.y+.86,z:v.z},{x:x-v.x,y:0,z:z-v.z})<1)continue
      world.leave(p,spot)
      if(p.vehicle)return false
      Object.assign(p,{x,y,z,swimming,parachute,airborne:parachute,vy:parachute?-1.4:0,
        action:swimming?'swim':parachute?'parachute':'exit',age:0,aim:false,crouch:false,rescue:0})
      p._.press=null
      return true
    }
  }
  return false
}

// A mounted magnetic bike stops 25 cm above the roadway. Keep the usual
// speed and clearance checks, but do not treat that cushion as high flight.
export function atRestHeight(v){
  if(v?.grounded)return true
  if(v?.kind!=='maglev'||abs(v.vy)>.1)return false
  const gap=v.y-ground(v.x,v.z,v.y)
  return gap>=0&&gap<.43
}

export function craftExit(world,p,urgent=false){
  const v=seat(world,p)
  if(!v)return
  const spot=atRestHeight(v)&&abs(v.speed)<=3&&world.exitSpot(p,v)
  if(spot&&v.kind==='maglev'){
    spot.y=ground(spot.x,spot.z,v.y)
    if(abs(spot.y-v.y)<.55&&world.free(p,spot))return world.leave(p,spot)
  }else if(spot)return world.leave(p,spot)
  if(!urgent&&p.seat&&!v.seats[0])return switchSeat(world,p)
  if(!urgent){
    if(!p.exitConfirm){
      p.exitConfirm=1.8
      return world.notice(p.id,marine(v.kind)?'再按 F 離船游泳':'再按 F 緊急離座 · 高空自動開傘')
    }
    if(p.exitConfirm>1.67)return
  }
  if(!emergencyExit(world,p,v))world.notice(p.id,'出口受阻，請移動載具再試')
}

function safeQuay(world,p,all){
  const sorted=[...marinas].sort((a,b)=>distance(a,p)-distance(b,p))
  for(const pier of sorted){
    if(!all&&(abs(p.z-pier.z)>3.6||abs(p.x-pier.x)>5))continue
    for(const dz of [0,-1,1,-2,2,-3,3]){
      const s={x:pier.x,z:pier.z+dz,y:0}
      if(world.safeAt(p,s))return s
    }
  }
}

function arrive(p,s){
  land(p,s.y)
  Object.assign(p,{x:s.x,z:s.z,swimming:false,parachute:false,rescue:0,action:'idle',speed:0,age:0})
  Object.assign(p._,{jump:false,press:null,lock:.3})
}

export function requestRescue(world,p){
  if(p.vehicle){
    if(craftStats[p.kind])return craftExit(world,p,true)
    const sinking=world.vehicles.find(v=>v.id===p.vehicle&&v.sinking>0)
    if(sinking&&emergencyExit(world,p,sinking))return
    return world.notice(p.id,'請先下車')
  }
  if(p.rescue)return
  const m=p._
  if(p.hit||m.recent||m.swing||p.primed||m.rescueDelay>world.time)
    return world.notice(p.id,'請脫離戰鬥，稍候再試')
  if(!p.swimming&&!p.parachute&&(p.airborne||p.speed))return world.notice(p.id,'請先停下再脫困')
  p.rescue=3
  world.notice(p.id,p.swimming?'即將接駁至碼頭':'等待脫困 · 受傷或移動會取消')
}

function rescueStep(world,p,dt){
  const m=p._,i=m.input
  if(p.hit||m.swing||i.fire||i.heavy||i.jump||p.primed||i.x||i.z){
    p.rescue=0
    world.notice(p.id,'已取消脫困')
    return
  }
  p.rescue=max(0,p.rescue-dt)
  if(p.rescue>1e-8)return
  const spot=p.swimming?safeQuay(world,p,true):!p.parachute&&world.nearSpawn(p,p,8)
  const dest=spot||world.safeSpawn(p)
  if(!dest){p.rescue=.5;return}
  arrive(p,dest)
  m.rescueDelay=world.time+12
  world.notice(p.id,'已抵達安全點')
}

export function specialMovement(world,p,dt){
  if(p.rescue)rescueStep(world,p,dt)
  if(!p.swimming&&!p.parachute)return false
  const m=p._,i=m.input,swim=p.swimming
  m.press=null
  m.jump=false
  const speed=swim?i.sprint?3.8:2.6:6.9
  let dx=(i.x||0)*speed*dt,dz=(i.z||0)*speed*dt
  if(!swim&&!river(p.x,p.z)&&!inland(p.x,p.z)){
    // Aircraft can range beyond the city. Glide towards the nearest safe
    // surface before descending below the last few metres.
    const sx=clamp(p.x,bounds.minX+4,bounds.maxX-4)-p.x
    const sz=clamp(p.z,bounds.minZ+4,bounds.maxZ-4)-p.z
    const k=min(1,dt*24/(hypot(sx,sz)||1))
    dx=sx*k;dz=sz*k
  }
  const before={x:p.x,y:p.y,z:p.z}
  if(swim){
    if(i.x>0&&p.x>right-1.7||i.x<0&&p.x<left+1.7){
      const pier=safeQuay(world,p,false)
      if(pier){arrive(p,pier);return true}
    }
    dx=clamp(p.x+dx,left+.45,right-.12)-p.x
    dz=clamp(p.z+dz,top+.45,bottom-.45)-p.z
  }
  for(const [axis,offset] of [['x',dx],['z',dz]]){
    if(!offset)continue
    p[axis]+=offset
    if(!open(world,p,p))p[axis]-=offset
  }
  p.speed=distance(before,p)/dt
  if(!swim){
    const wet=river(p.x,p.z)&&!(onBridge(p.x,p.z)&&before.y>=5.8)
    const floor=wet?channel.y:inland(p.x,p.z)?supportHeight(p,before.y):0
    p.vy=max(-4.3,p.vy-dt*7)
    p.y+=p.vy*dt
    if(p.y<=floor){
      if(wet){
        Object.assign(p,{swimming:true,parachute:false,airborne:false,vy:0,y:waterline})
      }else if(inland(p.x,p.z)){
        arrive(p,{x:p.x,y:floor,z:p.z})
        return true
      }else p.y=1
    }
  }
  const action=p.swimming?'swim':'parachute'
  if(p.action!==action){p.age=0;p.action=action}
  return true
}
