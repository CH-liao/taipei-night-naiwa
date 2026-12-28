import {traceScene,traceGlass,vehicleHealth} from './public/rules.js'
import {direction,gunOf,gunSeat,guided,hasSecondary,stations,traverse} from './public/gunnery.js'

// Multipliers are per source. Impact impulse and cosmetic condition never
// modify the torque, brake, grip or steering maps.
const layer=(bullet,blast,heavy,collision,impulse,crew)=>({bullet,blast,heavy,collision,impulse,crew})
export const armor={
  tank:layer(.025,.20,.51,.14,.075,.12),apc:layer(.105,.41,.69,.34,.23,.28),
  armored:layer(.19,.58,.81,.53,.51,.46),military:layer(.38,.72,.87,.69,.73,.69),
  gunship:layer(.32,.63,.86,.81,.8,.56),stealth:layer(.55,.76,.95,.9,.85,.73),
  jet:layer(.48,.74,.9,.87,.87,.7),vtol:layer(.51,.73,.92,.86,.87,.68),
  hoverbike:layer(.87,.95,1,.99,1,1),tandem:layer(.55,.76,.94,.8,.74,.71),
  sub:layer(.3,.55,.76,.6,.65,.48),yacht:layer(.81,.8,.94,.73,.58,.83),
  boat:layer(.95,.94,.99,.89,.93,1),catamaran:layer(.91,.9,.99,.95,.91,1)
}
export const absorption=(v,channel)=>armor[v?.kind]?.[channel]??1

export function mountedInput(p,i,raw){
  const m=p._
  if(!p.vehicle||!stations[p.kind])return
  if(raw.wheel===true||raw.safe===true){
    i.fire=i.aim=false
    m.launch=false
    m.mountPress=null
    return
  }
  i.yaw=Number.isFinite(raw.yaw)?Math.atan2(Math.sin(raw.yaw),Math.cos(raw.yaw)):p.yaw
  i.pitch=p.pitch||0
  i.optical=direction(i.yaw,i.pitch)
  i.coax=hasSecondary(p.kind)&&raw.coax===true
  if(Array.isArray(raw.aimOffset)&&raw.aimOffset.length===2){
    const [a,b]=raw.aimOffset
    if(guided(p.kind)&&i.aim)i.lockRay={yaw:i.yaw,pitch:i.pitch,aim:true}
    if(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<.65&&Math.abs(b)<.7){
      i.yaw+=a
      i.pitch=Math.min(1.5,Math.max(-1.5,i.pitch+b))
    }
  }
  if(i.fire&&!m.input.fire){
    if(guided(p.kind)&&i.aim)m.launch=true
    else m.mountPress=i
  }
}
export function paneHits(world,start,end,bodies){
  for(const {car,pane,angle,x,y,z,dx,dy,dz} of traceGlass(start,end,bodies)){
    car.broken|=1<<pane
    world.events.push({type:'glass',id:car.id,pane,angle:angle||undefined,x,y,z,dx,dy,dz})
  }
}
export function confirmArmor(world,v,owner,before){
  if(!owner)return
  const loss=v._.lastStructuralLoss||before-vehicleHealth(v)
  if(loss>0)world.events.push({type:'plate',id:owner.id,target:v.id,damage:loss,broken:!!v.destroyed})
}
export function stationStep(world,v,bodies,dt){
  if(!stations[v.kind])return
  v.recoil=Math.max(0,(v.recoil||0)-dt*(v.kind==='tank'?4.6:12))
  const previousWait=v.gunWait||0
  v.gunWait=previousWait>dt+1e-9?previousWait-dt:0
  const p=world.players.get(v.seats[gunSeat(v)])
  if(!p||!p.hp||p.vehicle!==v.id||!v.hp||v.expired||v.returning||v.sinking||v.roll){
    v._.servo=null
    return
  }
  const m=p._,i=m.input,press=m.mountPress
  m.mountPress=null
  if(!Number.isFinite(i.yaw)||world.time-m.last>.6||m.offlineSince!==undefined)return
  v.coax=i.coax
  if(v.gunWait&&v.reloadSlot&&v[v.reloadSlot]!==0)v.reloadSlot=null
  const gun=gunOf(v),slot=v.coax?'belt':'rounds'
  // Swapping weapons, leaving the seat or reconnecting cannot reset a belt.
  if(v[slot]==null||v[slot]===0&&!v.gunWait)v[slot]=gun.clip
  const near=bodies.filter(b=>b!==v&&Math.abs(b.x-v.x)<22&&Math.abs(b.z-v.z)<22)
  const pose=traverse(v,i,v._.servo??={},dt,near,world.poles)
  const fire=press||i.fire&&!(guided(v.kind)&&i.aim)
  if(!fire||v.gunWait||v.extension<1||v.ignition===false||!v[slot])return
  const {dir,muzzle}=pose
  v[slot]--
  v.reloadSlot=v[slot]?null:slot
  v.gunSpan=v[slot]?gun.interval:gun.reload
  // Preserve fractional cadence through 30 Hz steps only during a
  // continuous burst. Reload, a fresh press and a blocked muzzle never
  // accumulate extra fire time. The fastest station cycles in 50 ms.
  const over=previousWait>0&&previousWait<=dt&&!press&&v[slot]?dt-previousWait:0
  v.gunWait=v.gunSpan-over
  v.recoil=v.coax?.12:1
  p.protect=0
  const e={type:'mounted',id:p.id,source:v.id,seq:++world.eventSeq,trigger:press?.trigger??i.trigger,
    voice:gun.voice,...muzzle,tx:muzzle.x+dir.x,ty:muzzle.y+dir.y,tz:muzzle.z+dir.z}
  world.events.push(e)
  if(gun.radius){
    const g={vx:dir.x*gun.speed,vy:dir.y*gun.speed,vz:dir.z*gun.speed,id:'g'+world.nextId++,kind:'rocket',weapon:20,by:p.id,source:v.id,...muzzle,
      yaw:Math.atan2(dir.x,dir.z),pitch:Math.asin(Math.min(1,Math.max(-1,dir.y))),
      fuse:245/gun.speed,_:{owner:p,dir,gun}}
    world.projectiles.push(g)
    e.projectile=g.id
  }else{
    const peers=bodies.filter(a=>a!==v)
    const {target,end,part,post}=traceScene(p,muzzle,dir,245,peers,world.actors.filter(a=>a.vehicle!==v.id),null,world.poles)
    Object.assign(e,{tx:end.x,ty:end.y,tz:end.z,post,targetId:target?.id})
    paneHits(world,muzzle,end,peers)
    if(target?.seats){
      const before=vehicleHealth(target)
      world.dent(target,gun.damage,p,end,'bullet',gun.structure)
      confirmArmor(world,target,p,before)
    }else if(target)world.hurt(target,gun.damage,p,Math.atan2(dir.x,dir.z),{part,cause:'mounted',point:end})
  }
}
