import {releaseCargo} from './carrier-operations.js'
import {emergencyExit} from './recovery.js'
import {deliveries,busStops,ground} from './public/map.js'
import {roadSpecs,craftSpecs,seatPose,traceWall,setVehicleHealth,vehicleHealth} from './public/rules.js'
import {streetProps} from './public/roadside.js'
import {scoopPoint,trailerPose,coupleAngle} from './public/utility-kinematics.js'
import {blockedByWall,carsTouch} from './public/driving.js'
const {sin,cos,hypot,abs,min,max}=Math
const heavyBays=[-48,0,48,96,192,288].flatMap(x=>[-51,-45].map(z=>({x,z,yaw:Math.PI/2})))
export const handover=kind=>roadSpecs[kind].d>5.95||kind==='semi'?heavyBays:deliveries
const clamp=(value,a,b)=>min(b,max(a,value))
const close=(a,b,r)=>hypot(a.x-b.x,a.z-b.z)<r&&abs(a.y-(b.y||0))<2
const joints={turret:[-3.14,3.14],boom:[-.43,.64],elbow:[-.52,.93],bucket:[-.69,1.05]}
const equipment=new Set(['f1','vtol','skycar','tandem','bizjet','dragster','semi','bus','apc','firetruck','ambulance','taxi','patrol','excavator','armored'])
export function trailerBlocked(world,v,ignore){
  if(v.kind!=='semi'||v.mode)return false
  const q={...trailerPose(v),kind:'semi',trailer:true}
  return !!(blockedByWall(q,{...roadSpecs.semi,...roadSpecs.semi.trailer})||
    world.vehicles.some(u=>u!==v&&u!==ignore&&carsTouch(q,u))||world.craft.some(u=>carsTouch(q,u))||
    [...world.players.values(),...world.npcs].some(a=>!a.vehicle&&a.hp&&close(a,q,2.5)))
}

import {deckCommand} from './deck-link.js'
import {formation} from './public/formation.js'
import {activate} from './experimental-craft.js'
import {sonar} from './field-equipment.js'
import {command} from './wormhole.js'
export function operate(world,p,op){
  const v=(craftSpecs[p.kind]?world.craft:world.vehicles).find(u=>u.id===p.vehicle)
  if(!v?.hp||v.seats[0]!==p.id||v.roll||v.sinking||v._.actionAt>world.time||typeof op!=='string')return
  const k=v.kind,tell=s=>world.notice(p.id,s)
  if(k==='invert'||k==='lumen')return activate(world,p,v,op)
  if(k==='sub'&&op==='mode')return sonar(world,v,p)
  if(k==='voidwalker')return command(world,p,v,op)
  if(k==='frigate')return deckCommand(world,v,p,op)
  if(formation[k]&&op==='mode'){
    if(!p.hp||p.rideGun||v.destroyed||v.expired||v.returning||v.ignition===false||v._.readyWing>world.time)return
    if(v.grounded)return tell('升空後按 E 啟動')
    const {duration,cooldown}=formation[k]
    v._.readyWing=world.time+cooldown
    if(k==='mirage'){
      v._.wingEnd=world.time+duration
      v._.readyWing=v._.wingEnd+cooldown
    }
    v._.wingPilot=p.id
    v._.wingShot=world.time
    v.wingLeft=duration
    v.wingWait=k==='mirage'?0:cooldown
    return
  }
  if(!equipment.has(k))return
  v._.actionAt=world.time+.08
  if(op!=='mode'){
    const name=op.slice(1)
    if(!Object.hasOwn(joints,name)||k!=='excavator')return
    const old=v[name]||0
    v[name]=clamp(old+(op[0]==='+'?.14:-.14),...joints[name])
    if(k==='excavator'){
      const tip=scoopPoint(v)
      if(tip.y<ground(tip.x,tip.z,v.y)-.18||traceWall({...v,y:v.y+1.4},{x:tip.x-v.x,y:tip.y-v.y-1.4,z:tip.z-v.z})<.99)v[name]=old
      else moveProp(world,v,tip)
    }
    return
  }
  v._.actionAt=world.time+.36
  if(k==='tandem'){
    if(v.drop)return tell('上一箱已在投放區')
    if(!v.grounded)return releaseCargo(world,v,tell)
  }
  if(['semi','bus','taxi','apc','ambulance','bizjet','tandem','armored'].includes(k)&&
     (hypot(v.speed,v.lateral)>.55||v.grounded===false))return tell('請先停穩再操作')
  if(k==='skycar'&&!v.grounded)return tell('請先降落再收翼')
  if(k==='f1'&&(abs(v.steer)>.48||v.speed<16))return tell('需在直線上加速')
  const angle=k==='semi'&&v.mode?coupleAngle(v):0
  if(k==='semi'&&v.mode){
    if(angle==null)return tell('請倒車對準原貨櫃的牽引銷再接掛')
    if(trailerBlocked(world,{...v,mode:0,hitch:angle},v))return tell('後方沒有接掛空間')
  }
  v.mode=v.mode?0:1
  if(k==='patrol')v.siren=!!v.mode
  if(k==='semi'){
    v.detached=v.mode?trailerPose(v):null
    v.hitch=angle;v.load=v.mode?0:1
    tell(v.mode?'貨櫃已停放，倒回原位按 E 接掛':'已完成接掛')
  }
  if(k==='tandem'||k==='armored')v.load=v.mode?1-(v.load||0):v.load
  if(k==='taxi'||k==='bus'||k==='ambulance'){
    if(k==='bus'&&!busStops.some(b=>close(v,b,13))){v.mode=0;return tell('請靠近公車站牌再開門')}
    if(v.mode)passengers(world,v,p)
  }
}
function passengers(world,v,p){
  const rescue=v.kind==='ambulance'
  for(let i=1;i<v.seats.length;i++){
    const a=world.find(v.seats[i])
    if(a?.role){
      const dest=world.exitSpot(a,v)
      if(dest){world.leave(a,dest);a._.wait=2}
      return
    }
  }
  const limit=v.kind==='bus'?5:1
  let n=0
  for(const a of world.npcs){
    if(n>=limit)break
    const seat=v.seats.indexOf(null,1)
    if(seat<1)break
    if(a.role!=='ped'||!a.hp||a.vehicle||a._.asleep||!close(v,a,9)||rescue&&a.hp>=100)continue
    if(traceWall({...v,y:v.y+1},{x:a.x-v.x,z:a.z-v.z,y:a.y-v.y})<.99)continue
    world.board(a,v,seat)
    if(a.vehicle===v.id){n++;if(rescue)a.hp=min(100,a.hp+30)}
  }
  world.notice(p.id,n?'上車 '+n+' 位':rescue?'附近沒有可救援傷患':'附近沒有可搭乘的行人')
}
function moveProp(w,v,tip){
  for(const prop of streetProps){
    const obj=w.debris.get(prop.id),q=obj??prop
    if(!close(q,tip,1.1)||abs(q.y-tip.y)>1.15)continue
    const yaw=v.yaw+(v.turret||0)
    w.debris.set(prop.id,{id:prop.id,x:tip.x,y:max(0,tip.y),z:tip.z,yaw,tilt:.4,
      _:{prop,age:0,vx:sin(yaw)*2,vz:cos(yaw)*2,vy:1}})
    w.events.push({type:'prop',id:v.id,kind:prop.kind,x:tip.x,y:tip.y,z:tip.z})
  }
}
export function serviceTick(w,v,dt){
  const k=v.kind
  if(k==='excavator'&&v.mode&&v.seats[0])moveProp(w,v,scoopPoint(v))
  if(k==='patrol'||k==='firetruck'||k==='ambulance')v.siren=!!v.mode&&!!v.seats[0]
  if(k==='firetruck'&&v.mode&&v.seats[0]){
    v.water=max(0,(v.water??1)-dt/45)
    if(!v.water){v.mode=0;return}
    if(w.time>=(v._.streamAt||0)){
      v._.streamAt=w.time+.18
      const tip={x:v.x+sin(v.yaw)*9,z:v.z+cos(v.yaw)*9,y:v.y}
      moveProp(w,v,tip)
      w.events.push({type:'splash',id:v.id,...tip})
      const wet=a=>close(a,tip,3)&&traceWall({...v,y:v.y+1.6},{x:a.x-v.x,y:a.y-v.y-1.4,z:a.z-v.z})>=1
      for(const a of w.projectiles??[])if(a.kind==='flame'&&wet(a)){
        a.fuse=0
        w.events.push({type:'douse',id:a.id,x:a.x,y:a.y,z:a.z})
      }
      for(const u of [...w.vehicles,...w.craft])if(u!==v&&u.hp&&!u.destroyed&&wet(u)){
        const capacity=(roadSpecs[u.kind]??craftSpecs[u.kind]).hp
        u.warningSmoke=false
        if(u.hp<capacity*.6)setVehicleHealth(u,min(capacity*.6,vehicleHealth(u)+capacity*.018))
      }
    }
  }
  if(k==='firetruck'&&!v.mode&&abs(v.speed)<.3)v.water=min(1,(v.water??1)+dt/20)
}
export function endTrials(world){
  for(const list of [world.vehicles,world.craft])for(let i=list.length-1;i>=0;i--){
    const v=list[i]
    if(!((v.trialUntil??v.trialPickup)<=world.time))continue
    if(v.seats.some(Boolean)){
      if(!v.expired)world.notice(v.owner,'試駕結束，請停妥離座')
      v.expired=true
      if(craftSpecs[v.kind]&&!v.grounded)continue
      if(hypot(v.speed,v.lateral)>.55)continue
      for(const id of v.seats)if(id){
        const rider=world.find(id)
        if(!rider)continue
        const spot=world.exitSpot(rider,v)
        if(spot)world.leave(rider,spot)
        else if(!craftSpecs[v.kind]||!emergencyExit(world,rider,v))world.leave(rider,null,true)
      }
    }
    if(!v.seats.some(Boolean))list.splice(i,1)
  }
}
