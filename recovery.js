import {onSurfaceDeck} from './public/abyss.js'
import {waveHeight} from './public/splash-park.js'
import {poolAt,deepPool} from './public/exploration.js'
import {wetAt,channelBounds,west} from './public/world-coast.js'
import {submerged} from './public/world-regions.js'
import {bounds,water,marinas,ground,nearbyWalls,walls} from './public/map.js'
import {marine,craftSpecs as craftStats,roadSpecs as vehicleStats,seatPose,vehicleContact,bodyRadius,traceWall} from './public/rules.js'
import {land,supportHeight,landingHeight} from './public/locomotion.js'
import {blockedByWall,carsTouch} from './public/driving.js'
import {climbSeconds,climbPoint,quayPost,westLip} from './public/water-climb.js'
import {postContact} from './public/obstacles.js'

const {abs,min,max,sin,cos,atan2,hypot,sqrt,PI}=Math
const clamp=(n,a,b)=>max(a,min(n,b))
const wrap=a=>atan2(sin(a),cos(a))
const channel=water[0],left=channel.x-channel.w/2,right=channel.x+channel.w/2
const waterline=channel.y-1.18
// The eastern river bridge pier is the only submerged wall on this bank.
const pier=walls.find(b=>b.base<channel.y&&b.x>channel.x)
const nearPier=v=>pier&&hypot(max(0,abs(v.x-pier.x)-pier.w/2),max(0,abs(v.z-pier.z)-pier.d/2))<
  hypot(craftStats.boat.w,craftStats.boat.d)/2+.35
const river=wetAt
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
  Object.assign(p._,{lock:.4,input:{},jump:false,press:null,launch:false,mountPress:null})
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
    if(end.coast)return {x:west-2.12,gateX:west-3.96,z:end.z,gate:end.z-ahead*8,phase:'approach'}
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
  if(q.y<.39&&q.y> -3&&onSurfaceDeck(q.x,q.z,r))return false
  if(quayPost(q.x,q.y,q.z,r,1.83)||postContact(q.x,q.z,q.y,1.83,r,world.poles))return false
  for(const b of nearbyWalls(q.x,q.z)){
    if(q.y>=b.base+b.h-.01||q.y+1.83<=b.base)continue
    if(abs(q.x-b.x)<r+b.w/2&&abs(q.z-b.z)<r+b.d/2)return false
  }
  for(const v of [world.vehicles,world.craft])for(const body of v){
    if(abs(q.x-body.x)>13||abs(q.z-body.z)>13)continue
    if(q.y+1.83>body.y&&q.y<body.y+(craftStats[body.kind]?.height??2.1)&&vehicleContact(body,q,r))return false
  }
  for(const group of [world.players.values(),world.npcs])for(const a of group){
    if(a!==p&&a.hp&&!a.vehicle&&abs(q.y-a.y)<1.45&&distance(q,a)<r+bodyRadius(a))return false
  }
  return true
}

export function enterWater(world,p,force=1){
  p._.entryImpulse=clamp(force,.55,2.5)
  p._.grip=false
  const basin=deepPool(p.x,p.z)
  const line=basin?-1.06:waterline
  p._.entryDepth=clamp(p.y-line,0,1.14)
  land(p,line+p._.entryDepth)
  Object.assign(p,{swimming:true,skydive:false,canopy:null,chuteTime:null,parachute:false,rescue:0,climb:0,action:'swim',age:0,
    aim:false,crouch:false,reload:0,primed:false,charge:0})
  Object.assign(p._,{descent:null,deploy:false,jump:false,press:null,swing:null,dodge:0,ascent:null})
  world.events.push({type:'splash',id:p.id,x:p.x,y:basin?0:channel.y,z:p.z,force:clamp(force,.55,2.5)})
}

// A low bank is reachable with either hand. Never use the nearest marina
// as the exit: the player must pull over the particular lip they touched.
function bankPlan(world,p){
  const pool=poolAt(p.x,p.z)
  if(pool){
    const r=Math.hypot(p.x-pool[0],p.z-pool[1])
    if(r<9.7)return
    const dir=(p.x-pool[0])/r,dz=(p.z-pool[1])/r
    const end={x:pool[0]+dir*13.4,z:pool[1]+dz*13.4,y:0}
    if(open(world,p,end)&&world.free(p,end))return {x:p.x,y:p.y,z:p.z,dir,dz,end}
    return
  }
  const b=channelBounds(p.x,p.z),westRiver=b.minX===left
  const lo=westRiver?westLip(p.z):b.minX
  const edges=[[lo-p.x,0,-1],[b.maxX-p.x,0,1],[b.minZ-p.z,-1,0],[b.maxZ-p.z,1,0]]
  const edge=edges.find(([d])=>abs(d)<=.58)
  if(!edge)return
  const [,dz,dir]=edge
  if((p._.input.x||0)*dir+(p._.input.z||0)*dz<-.1)return
  const x=dir<0?b.minX-.46:dir>0?b.maxX+.46:p.x,z=dz<0?b.minZ-.46:dz>0?b.maxZ+.46:p.z
  const y=ground(x,z,0)
  if(!inland(x,z)||y-channel.y>1.08||y-channel.y<-.05)return
  const plan={x:p.x,y:p.y,z:p.z,dir,dz,end:{x,y,z}}
  // Sweep both the head room during the pull and the landing footprint.
  for(let j=0;j<=16;j++)if(!open(world,p,climbPoint(plan,j/16)))return
  if(!world.free(p,{x,y,z}))return
  return plan
}
function pullUp(world,p,dt){
  const m=p._,i=m.input
  const requested=m.grip||i.jump
  m.grip=false
  if(!m.ascent&&requested&&!p.hit&&!p.rescue)m.ascent=bankPlan(world,p)
  const plan=m.ascent
  if(!plan)return false
  const progress=min(1,(p.climb||0)+dt/climbSeconds)
  const at=climbPoint(plan,progress)
  if(p.hit||!open(world,p,at)||!open(world,p,plan.end)){
    // If a vehicle moves over the exit while the swimmer is rising, stay
    // on the water side instead of slipping through or landing inside it.
    if(open(world,p,plan))Object.assign(p,{x:plan.x,y:plan.y,z:plan.z})
    m.ascent=null
    p.climb=0
    return false
  }
  p.yaw=Math.atan2(plan.dir,plan.dz)
  if(progress>=1-1e-8){
    arrive(p,plan.end)
    m.jumpHeld=!!i.jump
  }else{
    if(!p.climb){
      p.age=0
      world.events.push({type:'splash',id:p.id,x:p.x,y:channel.y,z:p.z,force:.56})
    }
    Object.assign(p,at,{climb:progress,speed:0,action:'climb'})
  }
  return true
}

const chuteClearance=5
function level(world,p,previous=p.y){
  return landingHeight(p,previous,world.poles,world.mobile??world.vehicles.concat(world.craft))
}
function waterLanding(x,z,y,floor){
  return deepPool(x,z)||floor===channel.y&&submerged(x,z,y)
}

function exitCandidate(world,p,v){
  const stat=craftStats[v.kind]??vehicleStats[v.kind],boat=marine(v.kind)||!!vehicleStats[v.kind]
  const side=p.seat?1:-1
  let high
  for(const sign of [side,-side]){
    for(const back of [0,-1,1,-2,2]){
      const off=sign*(stat.w/2+(v.kind==='b2'?1.08:1.22))
      const x=v.x+cos(v.yaw)*off+sin(v.yaw)*back,z=v.z-sin(v.yaw)*off+cos(v.yaw)*back
      const height=level(world,{x,z,y:v.y,airborne:true,vy:0})
      const wet=waterLanding(x,z,v.y,height),drop=v.y-height
      if(boat&&v.kind!=='kraken'?!wet:!wet&&drop<-.16)continue
      const swimming=wet&&(boat?drop<2.4:drop<=.15)
      const parachute=!swimming&&drop>chuteClearance
      const falling=!swimming&&!parachute&&(wet||drop>1.1)
      const y=swimming?(deepPool(x,z)?-1.06:waterline):parachute?v.y+.08:falling?v.y:height
      const spot={x,y,z}
      if(!wet&&!parachute&&!inland(x,z))continue
      if(!open(world,p,spot))continue
      if(traceWall({x:v.x,y:v.y+.86,z:v.z},{x:x-v.x,y:0,z:z-v.z})<1)continue
      const candidate={spot,drop,swimming,parachute,falling}
      // When straddling a roof edge, try the supported side before jumping off.
      if(!parachute)return candidate
      high??=candidate
    }
  }
  return high
}
export function emergencyExit(world,p,v){
  const exit=exitCandidate(world,p,v)
  if(!exit)return false
  const {spot,drop,swimming,parachute,falling}=exit
  world.leave(p,spot)
  if(p.vehicle)return false
  Object.assign(p,spot,{swimming,parachute,airborne:parachute||falling,vy:parachute?-1.4:falling?-.1:0,
    skydive:false,canopy:null,chuteTime:null,walkX:0,walkZ:0,shortJump:false,grace:0,
    action:swimming?'swim':parachute?'parachute':'exit',age:0,aim:false,crouch:false,rescue:0})
  Object.assign(p._,{press:null,descent:null,deploy:false})
  if(v.flightDeadline)p.flightDeadline=v.flightDeadline
  if(parachute)beginDescent(world,p,v,drop)
  if(swimming)enterWater(world,p,.74)
  return true
}

// A mounted magnetic bike stops 25 cm above the roadway. Keep the usual
// speed and clearance checks, but do not treat that cushion as high flight.
export function atRestHeight(v){
  if(v?.grounded)return true
  if(v&&abs(v.vy)<.1&&v.y>=.39&&v.y<=1.1&&onSurfaceDeck(v.x,v.z))return true
  if(v?.kind!=='maglev'&&v?.kind!=='lumen'||abs(v.vy)>.1)return false
  const gap=v.y-ground(v.x,v.z,v.y)
  return gap>=0&&gap<.43
}

export function craftExit(world,p,urgent=false,animate=false){
  const v=seat(world,p)
  if(!v)return
  const leave=spot=>animate?world.beginTransfer(p,v,p.seat,spot):world.leave(p,spot)
  const spot=atRestHeight(v)&&abs(v.speed)<=3&&world.exitSpot(p,v)
  if(spot&&(v.kind==='maglev'||v.kind==='lumen')){
    spot.y=ground(spot.x,spot.z,v.y)
    if(abs(spot.y-v.y)<.55&&world.free(p,spot))return leave(spot)
  }else if(spot)return leave(spot)
  if(!urgent&&p.seat&&!v.seats[0])return switchSeat(world,p)
  if(!urgent){
    if(!p.exitConfirm){
      p.exitConfirm=1.8
      return world.notice(p.id,v.kind==='kraken'&&v.medium==='陸行'?'再按 F 離開機體':marine(v.kind)?'再按 F 離船游泳':'再按 F 緊急離座 · 高空自動開傘')
    }
    if(p.exitConfirm>1.67)return
  }
  // A deliberate second F on a stationary hydrofoil can use the ladder
  // even offshore. Emergency exits and moving vessels retain the fast bail.
  if(animate&&!urgent&&v.kind==='seawolf'&&abs(v.speed)<=1){
    const exit=exitCandidate(world,p,v)
    if(exit?.swimming)return leave(exit.spot)
  }
  if(!emergencyExit(world,p,v))world.notice(p.id,'出口受阻，請移動載具再試')
}

// Search outward from the nearest bank, keeping swimmers at the same resort.
// The northern baths sit on a plateau. Never assume a sea-level landing.
function poolBank(world,p,[cx,cz]){
  const angle=atan2(p.z-cz,p.x-cx),level=ground(cx,cz)
  for(const radius of [13.4,14.6])for(let i=0;i<32;i++){
    const a=angle+(i%2?1:-1)*Math.ceil(i/2)*PI/16
    const x=cx+radius*cos(a),z=cz+radius*sin(a)
    if(cx===150&&z<cz&&abs(x-cx)<4.6)continue // chute, high board and stairs
    const q={x,z,y:ground(x,z,level)}
    if(abs(q.y-level)>.35||poolAt(x,z)||submerged(x,z,q.y))continue
    if(open(world,p,q)&&world.safeAt(p,q))return q
  }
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
  Object.assign(p,{x:s.x,z:s.z,swimming:false,skydive:false,canopy:null,chuteTime:null,parachute:false,rescue:0,climb:0,action:'idle',speed:0,age:0})
  Object.assign(p._,{descent:null,deploy:false,jump:false,press:null,lock:.3,ascent:null})
}

export function requestRescue(world,p){
  if(p.vehicle){
    if(craftStats[p.kind])return craftExit(world,p,true)
    const road=world.vehicles.find(v=>v.id===p.vehicle)
    if(road?.sinking&&emergencyExit(world,p,road))return
    if(road&&(road.roll||road.stuck||road.destroyed||road.expired)){
      const spot=world.exitSpot(p,road)??world.nearSpawn(p,road,6)
      if(spot)return world.leave(p,spot,true)
      return world.notice(p.id,'車門受阻，附近沒有安全位置')
    }
    return world.notice(p.id,'請先下車')
  }
  if(p.rescue)return
  const m=p._
  if(p.hit||m.recent||m.swing||p.primed||m.rescueDelay>world.time)
    return world.notice(p.id,'請脫離戰鬥，稍候再試')
  if(!p.swimming&&!p.parachute&&(p.airborne||p.speed))return world.notice(p.id,'請先停下再脫困')
  p.rescue=3
  world.notice(p.id,poolAt(p.x,p.z)?'即將回到池畔 · 受傷或移動會取消':p.swimming?'即將接駁至碼頭':'等待脫困 · 受傷或移動會取消')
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
  const pool=poolAt(p.x,p.z)
  if(pool){
    const bank=poolBank(world,p,pool)
    if(!bank){
      p.rescue=0
      world.notice(p.id,'池畔暫時受阻 · 請稍後再試')
      return
    }
    arrive(p,bank)
    p.bathing=m.bathing=m.wade=p.ring=p.crouch=false
    p.soak=0
    p.walkX=p.walkZ=0
    m.rescueDelay=world.time+12
    world.notice(p.id,'已回到池畔')
    return
  }
  const spot=p.swimming?safeQuay(world,p,true):!p.parachute&&world.nearSpawn(p,p,8)
  const dest=spot||world.safeSpawn(p)
  if(!dest){p.rescue=.5;return}
  arrive(p,dest)
  m.rescueDelay=world.time+12
  world.notice(p.id,'已抵達安全點')
}

// Positions and velocities remain authoritative. Only small pose channels
// travel in the ordinary player delta, never the local velocity integrator.
function beginDescent(world,p,v,height){
  const yaw=v?.yaw??p.yaw,speed=v?.speed||0,side=v?.lateral||0
  const dive=height>(v?28:24)
  p._.descent={yaw,x:v?sin(yaw)*speed+cos(yaw)*side:p.walkX||0,
    z:v?cos(yaw)*speed-sin(yaw)*side:p.walkZ||0,turn:0}
  // Carry a bounded part of the airframe momentum, preserving direction.
  // Retire its steering packet before accepting the first canopy controls.
  const rig=p._.descent,ratio=min(1,(dive?26:18)/(hypot(rig.x,rig.z)||1))
  rig.x*=ratio;rig.z*=ratio
  if(v){p._.input={};p._.controlYaw=yaw;p._.jump=false}
  Object.assign(p,{airborne:true,parachute:true,skydive:dive,canopy:dive?'dive':'open',chuteTime:0,
    bankInput:0,pendulum:0,trimInput:0,flare:0,yaw,bodyYaw:yaw,
    action:dive?'skydive':'parachute',age:0,aim:false,crouch:false,
    vy:dive?clamp(v?.vy??p.vy??0,-32,5):-1.4})
  p._.deploy=false
  if(!dive)chuteSound(world,p,'canopyOpen')
}
function chuteSound(world,p,type){
  world.events.push({type,id:p.id,x:p.x,y:p.y,z:p.z})
}
const approachAir=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt))
function canopyStep(world,p,dt){
  const m=p._,i=m.input,rig=m.descent
  const height=p.y-level(world,p)
  p.chuteTime+=dt
  if(p.skydive&&(m.deploy||height<=20+max(0,-p.vy*dt))){
    Object.assign(p,{skydive:false,canopy:'open',chuteTime:0,action:'parachute',age:0})
    chuteSound(world,p,'canopyOpen')
  }
  m.deploy=false
  if(p.canopy==='open'&&p.chuteTime>=.75)p.canopy='glide'
  const bearing=m.controlYaw??(rig.bearing??=rig.yaw)
  const side=i.glideX==null?(i.x||0)*cos(bearing)-(i.z||0)*sin(bearing):-i.glideX
  const forward=i.glideZ??((i.z||0)*cos(bearing)+(i.x||0)*sin(bearing))
  const dive=p.skydive,open=dive?0:clamp((p.chuteTime-.11)/.44,0,1)
  const flare=dive?0:clamp(1-height/3.5,0,1)
  p.flare=flare
  p.bankInput=approachAir(p.bankInput,side,6.8,dt)
  p.trimInput=approachAir(p.trimInput,forward,7,dt)
  rig.turn+=dt*(25*(p.bankInput-p.pendulum)-6*rig.turn)
  p.pendulum=clamp(p.pendulum+dt*rig.turn,-1.15,1.15)
  // Resolve thrust in camera space, like walking. Never feed the body's
  // bank back into the camera or use a previous heading as idle thrust.
  const trim=p.trimInput,brake=max(0,-trim),push=max(0,trim)
  const along=max(0,forward),across=side*(forward<0?.10:1)
  const norm=max(1,hypot(along,across)),scale=(1-.54*flare)/norm
  const f=along*(dive?18:13.6)*scale,r=across*(dive?8:7.6)*scale
  const vx=sin(bearing)*f+cos(bearing)*r,vz=cos(bearing)*f-sin(bearing)*r
  const heading=wrap(bearing+Math.atan2(across,along))
  rig.yaw=wrap(rig.yaw+wrap(heading-rig.yaw)*(1-Math.exp(-5*dt)))
  p.yaw=p.bodyYaw=rig.yaw
  const drag=(dive?2.8:2.8+open*2.3)+(forward<0?6:0)
  const prevX=rig.x,prevZ=rig.z
  rig.x=approachAir(rig.x,vx,drag,dt)
  rig.z=approachAir(rig.z,vz,drag,dt)
  // Keep the tangent and damp only motion toward the boundary. An
  // aircraft may have exited beyond the playable surface. In that case,
  // steer the integrator itself back in, without a position override.
  function contain(pos,velocity,lo,hi,previous){
    const margin=min(pos-lo,hi-pos),sign=pos-lo<hi-pos?1:-1
    if(margin>=22)return velocity
    const inward=velocity*sign
    if(margin<0){
      const returnSpeed=min(10,1-margin*.6)
      // Use last tick's actual velocity. Outward input cannot reset the
      // correction every frame, even during the last metre of descent.
      return sign*approachAir(previous*sign,max(returnSpeed,inward),3.6,dt)
    }
    return sign*max(inward,-min(margin/dt,margin*1.44))
  }
  rig.x=contain(p.x,rig.x,bounds.minX+.5,bounds.maxX-.5,prevX)
  rig.z=contain(p.z,rig.z,bounds.minZ+.5,bounds.maxZ-.5,prevZ)
  const sink=(4.1+1.9*push-2.25*brake)*(1-.65*flare)
  if(dive)p.vy=approachAir(p.vy,-29-5*trim,1.13,dt)
  else p.vy=approachAir(p.vy,-sink,1+open*11,dt)
  return [rig.x*dt,rig.z*dt]
}
function touchDown(world,p,floor,rate){
  const run=p.speed>6.5&&p.trimInput>.18
  const speed=min(p.speed,run?6:3)
  const landingYaw=p.yaw
  arrive(p,{...p,y:floor})
  Object.assign(p,{canopy:run?'roll':'step',chuteTime:0,action:run?'chuteRoll':'chuteStep',flare:1,skydive:false})
  p._.landingSpeed=speed
  p._.landingYaw=landingYaw
  chuteSound(world,p,'canopyLand')
  world.fallImpact(p,rate)
  if(p.bail)p.canopy=null
}
function finishLanding(world,p,dt){
  p.chuteTime+=dt
  const duration=p.canopy==='step'?.35:.55
  if(p.vehicle||p.swimming||p.chuteTime>=.8){p.canopy=null;p.chuteTime=0;return false}
  if(p.chuteTime>=duration||p.airborne||!p.hp){
    if(p.action==='chuteStep'||p.action==='chuteRoll'){p.action='idle';p.speed=0;p.age=0}
    return false
  }
  const distance=p._.landingSpeed*dt*(1-p.chuteTime/duration)
  const yaw=p._.landingYaw??p.yaw
  const x=p.x+sin(yaw)*distance,z=p.z+cos(yaw)*distance
  const y=supportHeight({...p,x,z})
  if(abs(y-p.y)<.22&&open(world,p,{x,y,z}))Object.assign(p,{x,y,z})
  p.speed=distance/dt
  p._.jump=false;p._.press=null
  return true
}

export const swimSpeeds={normal:2.6*1.3,sprint:3.8*1.3,rope:9.6*1.3}

export function specialMovement(world,p,dt){
  if(!p.parachute&&!p.swimming&&p.airborne&&p.vy<0&&!p.climb&&p.y-level(world,p)>24)
    beginDescent(world,p,null,p.y-level(world,p))
  if(p.rescue)rescueStep(world,p,dt)
  if(!p.parachute&&(p.canopy==='step'||p.canopy==='roll')&&finishLanding(world,p,dt))return true
  if(!p.swimming&&!p.parachute)return false
  const m=p._,i=m.input,swim=p.swimming
  m.press=null
  m.jump=false
  const speed=i.sprint?swimSpeeds.sprint:swimSpeeds.normal
  if(!swim&&!m.descent)beginDescent(world,p,null,p.y-level(world,p))
  const initialVy=p.vy
  let [dx,dz]=swim?[(i.x||0)*speed*dt,(i.z||0)*speed*dt]:canopyStep(world,p,dt)
  const before={x:p.x,y:p.y,z:p.z}
  if(swim){
    if(pullUp(world,p,dt))return true
    const pool=poolAt(p.x,p.z)
    if(pool){
      const flow=pool[0]===234&&pool[1]===1704?(p.ring?.45:.17)*dt:0
      const u=p.x+dx-pool[0]+(p.z-pool[1])*flow,v=p.z+dz-pool[1]-(p.x-pool[0])*flow
      const k=Math.min(1,11.7/Math.max(.01,Math.hypot(u,v)))
      dx=pool[0]+u*k-p.x;dz=pool[1]+v*k-p.z
      p.y=-1.06+.11*sin(p.age*3.6+p.x*.29)+(m.entryDepth||0)*Math.exp(-p.age*7)
      if(p.ring){
        const d=Math.hypot(u,v)
        const push=(8-d)*dt*1.35
        dx+=d>.1?push*u/d:push;dz+=d>.1?push*v/d:0
        p.y+=.46
      }
      if(pool[0]===234&&pool[1]===1770){
        p.y+=waveHeight(world.time,p.z)
        dz+=Math.cos(world.time*2.8+p.z*.68)*dt*1.3
      }
      if(p.age<.78)p.y-=(m.entryImpulse||0)*.2*sin(p.age*8)
    }else{
    const b=channelBounds(p.x,p.z,.36,.45)
    const lo=b.minX===left?westLip(p.z):b.minX
    dx=clamp(p.x+dx,lo+.36,b.maxX-.36)-p.x
    dz=clamp(p.z+dz,b.minZ+.45,b.maxZ-.45)-p.z
    if(b.minX===left&&p.x+dx<westLip(p.z+dz)+.36)dz=0
    p.y=waterline+.033*sin(p.age*4.7)+(m.entryDepth||0)*Math.exp(-p.age*7)*cos(9*p.age)
    if(p.age<.78){
      const t=p.age/.78
      p.y-=(m.entryImpulse||0)*.22*sin(t*2*PI)*(1-t)**2
    }else m.entryDepth=0
    }
  }
  for(const [axis,offset] of [['x',dx],['z',dz]]){
    if(!offset)continue
    const steps=Math.ceil(abs(offset)/.2),step=offset/steps
    for(let n=0;n<steps;n++){
      p[axis]+=step
      if(!open(world,p,p)){p[axis]-=step;if(!swim)m.descent[axis]=0;break}
    }
  }
  p.speed=distance(before,p)/dt
  if(!swim){
    const floor=level(world,p,before.y)
    const wet=waterLanding(p.x,p.z,before.y,floor)
    if(p.vy>0&&!open(world,p,{...p,y:p.y+p.vy*dt}))p.vy=0
    p.y+=p.vy*dt
    if(p.y<=floor){
      if(wet){
        enterWater(world,p,1.22)
      }else if(inland(p.x,p.z)){
        const fraction=clamp((before.y-floor)/max(.0001,before.y-p.y),0,1)
        touchDown(world,p,floor,max(0,-initialVy-(p.vy-initialVy)*fraction))
        return true
      }else {p.y=0;p.vy=0}
    }
  }
  const action=p.swimming?'swim':p.skydive?'skydive':'parachute'
  if(p.action!==action){p.age=0;p.action=action}
  return true
}
