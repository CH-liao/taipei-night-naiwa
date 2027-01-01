import {tractorStep} from './field-equipment.js'
import {ground} from './public/map.js'
import {traceWall,traceCar,lockPoint,traceScene,traceGlass,vehicleHealth} from './public/rules.js'
import {limitTravel} from './public/flight.js'
import {boostedLimit} from './public/fleet-craft-physics.js'
import {flies} from './public/flight-input.js'
import {forceShot,sortie} from './mother-ship.js'
import {endDecoys,interceptDecoy} from './mirage.js'
import {formation} from './public/formation.js'
import {place,rayThrough} from './wormhole.js'
import {auxiliaryGuns,defaultGunRange,fangRack,magazine,seeker,fighter,bomb,bombRelease,direction,gunOf,gunSeat,guided,missileMode,reloadable,isGunner,hasSecondary,stations,traverse,validSightOffset,saucer} from './public/gunnery.js'

export {vehicleArmor as armor,absorption} from './vehicle-armor.js'


export function mountedInput(p,i,raw){
  const m=p._
  if(p.kind==='kraken'&&p.vehicle){
    if(raw.wheel||raw.safe)i.fire=false
    else if((p.krakenGun??0)<=1&&Array.isArray(raw.aimOffset)){
      const [a,b]=raw.aimOffset
      if(validSightOffset(p.pitch,a,b)){
        i.yaw+=a
        i.krakenPitch=p.pitch+b
      }
    }
    return
  }
  if(p.rideGun||!p.vehicle||!stations[p.kind])return
  if(p.kind==='frigate'&&typeof raw.deckId==='string'&&raw.deckId.length<=32&&
    Number.isFinite(raw.deckYaw)&&Number.isFinite(raw.deckPitch)){
    i.deckId=raw.deckId
    i.deckYaw=Math.atan2(Math.sin(raw.deckYaw),Math.cos(raw.deckYaw))
    i.deckPitch=Math.max(-1.48,Math.min(1.28,raw.deckPitch))
  }
  if(raw.wheel===true||raw.safe===true){
    i.fire=i.aim=false
    m.launch=false
    m.mountPress=null
    return
  }
  i.yaw=Number.isFinite(raw.yaw)?Math.atan2(Math.sin(raw.yaw),Math.cos(raw.yaw)):p.yaw
  i.pitch=p.pitch||0
  i.optical=direction(i.yaw,i.pitch)
  if(p.kind==='voidwalker')i.gateMode=raw.gateMode===true
  if(p.kind==='b2')i.bombSight=raw.bombSight===true
  i.coax=hasSecondary(p.kind)&&raw.coax===true
  const missile=missileMode(p.kind,i.coax)
  i.lockRay=missile&&!raw.wheel&&!raw.safe?{yaw:i.yaw,pitch:i.pitch,aim:true}:null
  if(saucer(p.kind)&&Array.isArray(raw.aimOffset)){
    const [a,b,inward]=raw.aimOffset
    // Accept only a bearing. Position, cover, reach and hits stay authoritative.
    if(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=Math.PI&&Math.abs(i.pitch+b)<=Math.PI/2+1e-6){
      i.yaw+=a
      i.pitch+=b
      i.inward=inward===true
    }
  }else if(Array.isArray(raw.aimOffset)&&raw.aimOffset.length===2){
    const [a,b]=raw.aimOffset
    if(validSightOffset(i.pitch,a,b)){
      i.yaw+=a
      i.pitch=Math.min(1.5,Math.max(-1.5,i.pitch+b))
    }
  }
  // A weapon-mode edge must not replay a queued trigger on the other gun.
  if(!missile)m.launch=false
  else m.mountPress=null
  if(i.fire&&!m.input.fire){
    if(missile)m.launch=true
    else m.mountPress=i
  }
}
const krakenShieldShots=20
// Apply the glass modifier once to a direct hit on this shell's occupant.
// Pellets in one shell see the same intact panes and emit a single break.
export function paneHits(world,start,end,bodies,{craft,target,salvo,rewind}={}){
  const hits=rewind?.panes?.(start,end,salvo)??traceGlass(start,end,bodies,craft,null,salvo)
  let factor=1
  for(const {car,pane,angle,x,y,z,dx,dy,dz} of hits){
    const crew=target?.vehicle!=null&&target.vehicle===car.id
    const bit=1<<pane
    if(car.kind==='kraken'&&pane===0){
      // Its pressure canopy is a single pane covering both seats. Count a
      // shotgun salvo once and stop every pellet, including on the break.
      if(crew)factor=0
      if(car.broken&bit||salvo?.get(car)&bit)continue
      if(salvo)salvo.set(car,(salvo.get(car)||0)|bit)
      car.canopyHits=(car.canopyHits||0)+1
      if(car.canopyHits<=krakenShieldShots)continue
    }else if(crew)factor=.5
    if(car.broken&bit)continue
    car.broken|=bit
    if(salvo)salvo.set(car,(salvo.get(car)||0)|bit)
    world.events.push({type:'glass',id:car.id,pane,angle:angle||undefined,x,y,z,dx,dy,dz})
  }
  return factor
}
// Heat belongs to a single confirmed beam and target. A new hull or
// pilot starts cold. Missed ticks do not contribute any heating time.
function pulseHeat(world,v,p,target,gun,dt){
  // Accumulate only actual hit ticks, independently per target. Do not
  // retain the target or allow a replacement pilot to inherit the lock.
  if(v._.focusPilot!==p.id){
    v._.focusPilot=p.id
    v._.focusByHull=new WeakMap()
  }
  const cache=v._.focusByHull??=new WeakMap()
  const prior=cache.get(target)
  const gap=prior?world.time-prior.time:Infinity
  const duration=prior&&gap>=0&&gap<=3&&target.hp<=prior.hp
    ? Math.min(gun.heatTime,prior.duration+Math.min(gap,dt)) : 0
  cache.set(target,{time:world.time,duration,hp:target.hp})
  return duration/gun.heatTime
}
export function confirmArmor(world,v,owner,before,heat){
  if(!owner)return
  const loss=v._.lastStructuralLoss||before-vehicleHealth(v)
  if(loss>0)world.events.push({type:'plate',id:owner.id,target:v.id,damage:loss,broken:!!v.destroyed,...(heat!=null&&{heat})})
}
// Use one absolute deadline even if flightLock and stationStep run in the same tick.
// Keep the heavy slot ticking while the player fires an unlimited sidearm.
function heavyWeapon(v){
  if(auxiliaryGuns[v.kind])return gunOf(v)
  if(v.kind==='fang')return fangRack
  if(v.kind==='b2')return bomb
  if(guided(v.kind))return seeker
  return stations[v.kind]?.gun
}
function refreshMagazine(world,v){
  const weapon=gunOf(v)
  if(auxiliaryGuns[v.kind]){
    const key=v.coax?'alternate':'primary'
    const mag=v._[key]??={rounds:weapon.clip,ready:0}
    v.gunWait=Math.max(0,mag.ready-world.time)
    if(v.gunWait<1e-7){
      v.gunWait=0
      if(!mag.rounds)mag.rounds=weapon.clip
    }
    v.rounds=mag.rounds
    v.gunSpan=mag.rounds?weapon.interval:weapon.reload
    v.reloadSlot=mag.rounds?null:'rounds'
    return
  }
  if(weapon?.venom){
    const mag=v._.venom??={rounds:weapon.clip,ready:0}
    v.gunWait=Math.max(0,mag.ready-world.time)
    if(v.gunWait<1e-7){
      v.gunWait=0
      if(!mag.rounds)mag.rounds=weapon.clip
    }
    v.rounds=mag.rounds
    v.gunSpan=mag.rounds?weapon.interval:weapon.reload
    v.reloadSlot=mag.rounds?null:'rounds'
    return
  }
  if(v.kind==='railtank'&&v.coax){
    v.gunWait=v.gunSpan=0
    v.reloadSlot=null
    return
  }
  if(weapon?.capacitor){
    const ready=weapon.forceBeam?v._.forceReady:v._.heavyReady
    v.gunWait=Math.min(weapon.interval,Math.max(0,(ready??0)-world.time))
    if(v.gunWait<1e-7)v.gunWait=0
    v.rounds=v.gunWait?0:1
    v.gunSpan=v.gunWait?weapon.interval:0
    v.reloadSlot=null
    return
  }
  const rack=heavyWeapon(v),clip=rack?.clip??magazine.clip
  v.rounds??=clip
  v._.heavyReady??=world.time+(v.gunWait||0)
  v.gunWait=Math.max(0,v._.heavyReady-world.time)
  if(v.gunWait<1e-7){
    v.gunWait=v.gunSpan=0
    v.reloadSlot=null
    if(!v.rounds)v.rounds=clip
  }
}
export function reloadMounted(world,p,v){
  if(!isGunner(v,p)||v.linkPilot||v.expired||v.seats[gunSeat(v)]!==p.id)return
  const gun=gunOf(v)
  if(!reloadable(gun))return
  refreshMagazine(world,v)
  if(!v.rounds||v.rounds>=gun.clip)return
  const ready=world.time+gun.reload
  if(auxiliaryGuns[v.kind])Object.assign(v._[v.coax?'alternate':'primary'],{rounds:0,ready})
  else if(gun.venom)Object.assign(v._.venom,{rounds:0,ready})
  else{
    v.rounds=0
    v._.heavyReady=ready
    v.gunSpan=gun.reload
    v.reloadSlot='rounds'
  }
  refreshMagazine(world,v)
}
export function spendHeavy(world,v,weapon=heavyWeapon(v)){
  refreshMagazine(world,v)
  if(v.gunWait)return false
  v.rounds--
  if(v.kind==='hoverbike'){
    v.bikeFiring=true
    limitTravel(v,boostedLimit(v))
  }
  v.gunWait=v.gunSpan=v.rounds?(weapon?.interval??magazine.interval):(weapon?.reload??magazine.reload)
  v.reloadSlot=v.rounds?null:'rounds'
  // 350 ms spans 10.5 simulation steps. Carry the sub-step remainder
  // only while chaining live bombs, never through a pause or reload.
  const late=world.time-v._.heavyReady
  if(weapon.bomb&&v.rounds&&v.rounds<weapon.clip-1&&late>0&&late<1/30)v.gunWait-=late
  if(auxiliaryGuns[v.kind]){
    const mag=v._[v.coax?'alternate':'primary']
    const late=world.time-mag.ready
    mag.rounds=v.rounds
    mag.ready=world.time+v.gunWait-(weapon.voidPulse&&v.rounds&&late>=0&&late<1/30?late:0)
  }else v._.heavyReady=world.time+v.gunWait
  return true
}
// The centre hit already includes the burst. Only nearby, exposed bystanders
// can receive additional damage. No second impact or fire event per shot.
export function burstImpact(world,gun,p,v,target,point,dir,bodies){
  const r=gun.burstRadius
  const origin={x:point.x-dir.x*.024,y:point.y-dir.y*.024,z:point.z-dir.z*.024}
  for(const a of [...world.actors,...bodies]){
    if(!a.hp||a===target||a.vehicle||a===v||a.protect||a.destroyed||
       Math.abs(origin.x-a.x)>r||Math.abs(origin.z-a.z)>r)continue
    const b=lockPoint(a),x=b.x-origin.x,y=b.y-origin.y,z=b.z-origin.z
    const dist=Math.hypot(x,y,z)
    if(dist>=r)continue
    const d=dist?{x:x/dist,y:y/dist,z:z/dist}:dir
    if(traceWall(origin,d)<dist||bodies.some(q=>q!==a&&q!==v&&Math.abs(q.x-point.x)<14&&Math.abs(q.z-point.z)<14&&traceCar(origin,d,q)<dist))continue
    const damage=Math.round((a.seats&&gun.hullSplash||gun.splash)*(1-dist/r))
    if(!damage)continue
    if(a.seats)world.dent(a,damage,p,origin,'blast',undefined,false,{mount:v.kind,armament:gun.name})
    else world.hurt(a,damage,p,Math.atan2(x,z),{cause:'mounted',point:origin,mount:v.kind,armament:gun.name})
  }
}

export function escortStep(world,v,bodies,dt=1/30){
  const {cooldown,duration}=formation[v.kind],p=world.players.get(v.seats[0])
  v.wingWait=Math.max(0,v._.readyWing-world.time)
  if(!v.wingWait)delete v._.readyWing
  if(!v.wingLeft)return
  if(v.kind==='mirage'){
    v.wingLeft=Math.max(0,v._.wingEnd-world.time)
    if(!v.wingLeft){delete v._.wingEnd;return}
    if(!p?.hp||v._.wingPilot!==p.id||p.vehicle!==v.id||v.grounded||!v.hp||v.returning||v.expired||v.ignition===false)endDecoys(world,v)
    else v.wingWait=0
    return
  }
  v.wingLeft=Math.max(0,v.wingWait-cooldown+duration)
  if(!p?.hp||v._.wingPilot!==p.id||p.vehicle!==v.id||p.rideGun||v.grounded||!v.hp||v.returning||v.expired||v.ignition===false||p._.offlineSince!=null)v.wingLeft=0
  if(v.kind!=='hive')return
  if(!v.wingLeft){
    v.escorts=null
    v._.wingTarget=null
    return
  }
  sortie(world,v,p,bodies,dt)
}

export function stationStep(world,v,bodies,dt){
  if(!stations[v.kind])return
  if(v.linkPilot){const pilot=world.players.get(v.linkPilot);if(pilot)pilot._.mountPress=null;return}
  v.recoil=Math.max(0,(v.recoil||0)-dt*(v.kind==='tank'?4.6:12))
  if(v.kind==='fang'||v.kind==='b2'||guided(v.kind)||stations[v.kind].gun.interval)refreshMagazine(world,v)
  else{
    v.rounds=stations[v.kind].gun.clip
    v.gunWait=v.gunSpan=0
    v.reloadSlot=null
  }
  const p=world.players.get(v.seats[gunSeat(v)])
  if(!p||p.rideGun||!p.hp||p.vehicle!==v.id||!v.hp||v.expired||v.returning||v.sinking||v.roll){
    if(v.kind==='tractor'){v._.tow=null;v.towing=null}
    v._.servo=null
    return
  }
  const m=p._,i=m.input,press=m.mountPress
  m.mountPress=null
  if(!Number.isFinite(i.yaw)||world.time-m.last>.6||m.offlineSince!==undefined)return
  v.coax=!!i.coax&&hasSecondary(v.kind)
  const gun=gunOf(v)
  if(auxiliaryGuns[v.kind]||v.kind==='hive'||v.kind==='spider'||v.kind==='railtank'||v.kind==='hoverbike')refreshMagazine(world,v)
  if(v.coax)v.belt=gun.clip
  const near=bodies.filter(b=>b!==v&&Math.abs(b.x-v.x)<22&&Math.abs(b.z-v.z)<22)
  // Switch feeds between bursts, never mid-burst: at short range the
  // two guns need different parallax corrections for the same target.
  if(v.kind==='gunship'&&v._.nextPort!=null){
    if(!press&&!i.fire){
      v.port=v._.nextPort
      v._.nextPort=null
    }
  }else if(v._.nextPort!=null)v.port=v._.nextPort
  const pose=traverse(v,(saucer(v.kind)||v.kind==='salvo'||fighter(v.kind)&&!i.coax)&&press?press:i,v._.servo??={},dt,near,world.poles)
  if(v.kind==='tractor')return tractorStep(world,v,p,pose,press,bodies,dt)
  if(v.kind==='voidwalker'){
    v.gateMode=i.gateMode
    if(v._.jumpAt||v._.safeUntil>world.time)return
    if(i.gateMode){
      if(press?.gateMode)place(world,v,p,press.optical,bodies)
      return
    }
  }
  if(v.kind==='sub'&&v.coax&&!v.grounded)return
  if(missileMode(v.kind,v.coax))return
  const fire=press||i.fire
  if(!fire||v.ignition===false)return
  if(gun.bomb){
    // Pin the drop to the belly's world coordinates on release.
    if(v.grounded||v.y-ground(v.x,v.z,v.y)<3||!spendHeavy(world,v))return
    const g={id:'g'+world.nextId++,kind:'rocket',weapon:20,bomb:true,by:p.id,source:v.id,
      ...bombRelease(v,(press||i).bombSight),
      yaw:v.yaw,pitch:-Math.PI/2,fuse:14,_:{owner:p,mount:v.kind,dir:{},gun}}
    p.protect=0
    world.projectiles.push(g)
    world.events.push({type:'mounted',id:p.id,source:v.id,seq:++world.eventSeq,
      trigger:press?.trigger??i.trigger,voice:gun.voice,projectile:g.id,x:g.x,y:g.y,z:g.z,tx:g.x,ty:g.y-1,tz:g.z})
    return
  }
  if(v.extension<1)return
  if(gun.venom){
    if(v.gunWait)return
    const mag=v._.venom
    mag.ready=world.time+(--mag.rounds?gun.interval:gun.reload)
    refreshMagazine(world,v)
  }else if(gun.capacitor){
    if(v.gunWait)return
    if(gun.forceBeam){
      v._.forceReady=world.time+gun.interval
      refreshMagazine(world,v)
      return forceShot(world,v,p,bodies,pose,gun)
    }
    v._.heavyReady=world.time+gun.interval
    refreshMagazine(world,v)
  }else if(gun.unlimited&&!gun.roundsPerSecond){
    if(world.time+1e-7<(v._.cannonReady??0))return
    v._.cannonReady=world.time+gun.interval
  }else if(!gun.unlimited&&gun.interval&&!spendHeavy(world,v,gun))return
  let count=1
  if(gun.roundsPerSecond){
    // Fractional cadence at 30 Hz. No stored burst on release,
    // handover, a blocked barrel or a stale input.
    const prev=v._.rotary
    const carry=prev?.pilot===p.id&&world.time-prev.at<=dt+1e-6?prev.fraction:0
    // A single click must always discharge even at a sub-tick fire rate.
    const fresh=!prev||prev.pilot!==p.id||world.time-prev.at>dt+1e-6
    const credit=gun.roundsPerSecond<30&&fresh?1:carry+dt*gun.roundsPerSecond
    count=Math.floor(credit+1e-8)
    v._.rotary={pilot:p.id,at:world.time,fraction:credit-count}
  }
  for(let n=0;n<count;n++)fireRound(world,v,bodies,dt,p,i,press,gun,pose)
}

function fireRound(world,v,bodies,dt,p,i,press,gun,pose){
  if(v.kind==='falcon'||v.kind==='voidwalker'||v.kind==='salvo'||v.kind==='fang'||v.kind==='gunship')v._.nextPort=((v.port||0)+1)%(v.kind==='salvo'?12:2)
  if(v.kind==='ufo'||v.kind==='ufo2')v.firingDisc=true
  if(v.kind==='hoverbike'&&!v.bikeFiring){v.bikeFiring=true;limitTravel(v,boostedLimit(v))}
  const {muzzle}=pose
  let {dir}=pose
  if(gun.spread){
    const random=world.gunRandom??Math.random
    const focus=fighter(v.kind)&&!v.grounded?1-.25*Math.min(1,Math.max(0,((v.speed||0)-40)/55)):1
    const angle=random()*2*Math.PI,r=Math.sqrt(random())*gun.spread*focus
    const yaw=Math.atan2(dir.x,dir.z),pitch=Math.asin(Math.max(-1,Math.min(1,dir.y)))
    dir=direction(yaw+r*Math.cos(angle),pitch+r*Math.sin(angle))
  }
  if(v.kind==='jetpack'&&!v.grounded){
    const s=Math.sin(v.yaw),c=Math.cos(v.yaw)
    v.speed-=1.8*dt*(s*dir.x+c*dir.z)
    v.lateral-=1.8*dt*(c*dir.x-s*dir.z)
    v.vy-=1.8*dt*dir.y
  }
  const rewind=(!gun.radius||gun.speed>=94)&&world.lag?.prepare(world,p,{ignoreVehicle:v})
  v.recoil=v.coax?.12:1
  if(v.kind==='tank'&&!v.coax&&!v.lift){
    const s=Math.sin(v.yaw),c=Math.cos(v.yaw)
    v.speed-=.24*(dir.x*s+dir.z*c)
    v.lateral-=.11*(dir.x*c-dir.z*s)
    v._.kick=Math.max(v._.kick||0,.052)
  }
  p.protect=0
  const e={type:'mounted',id:p.id,source:v.id,seq:++world.eventSeq,trigger:press?.trigger??i.trigger,
    ...(v.port!=null&&{port:v.port}),voice:gun.voice,...(gun.airCannon&&{airCannon:true}),...(v.kind==='ufo'&&{pulse:true}),...muzzle,tx:muzzle.x+dir.x,ty:muzzle.y+dir.y,tz:muzzle.z+dir.z}
  world.events.push(e)
  if(gun.radius||gun.airCannon){
    const g={vx:dir.x*gun.speed,vy:dir.y*gun.speed,vz:dir.z*gun.speed,id:'g'+world.nextId++,kind:'rocket',weapon:20,by:p.id,source:v.id,...muzzle,
      ...(gun.web&&{web:true}),...(gun.venom&&{venom:true}),yaw:Math.atan2(dir.x,dir.z),pitch:Math.asin(Math.min(1,Math.max(-1,dir.y))),
      fuse:(gun.range??defaultGunRange)/gun.speed,_:{owner:p,mount:v.kind,dir,gun}}
    if(gun.voice==='chain')g.chain=true
    if(gun.airCannon){g.airCannon=true;g._.platform=v}
    if(gun.skyStrike)e.skyStrike=g.skyStrike=true
    if(gun.salvoRocket)e.salvoRocket=g.salvoRocket=true
    if(gun.tankShell)e.tankShell=g.tankShell=true
    if(gun.voidPulse||gun.rift)e.voidShot=g.voidShot=gun.rift?2:1
    if(v.kind==='sub'){
      g.torpedo=!!gun.torpedo
      v.echo={x:Math.round(v.x/60)*60,z:Math.round(v.z/60)*60,until:world.time+5}
    }
    if(gun.plasma)e.plasma=g.plasma=true
    if(gun.gravity)e.gravityOrb=g.gravityOrb=true
    if(gun.name==='火箭')e.vehicleRocket=g.vehicleRocket=true
    e.projectile=g.id
    // Sweep the initial segment exactly once. Subsequent ticks use live poses.
    if(!rewind||world.projectileStep(g,Math.min(.14,world.time-rewind.time),rewind))world.projectiles.push(g)
  }else{
    const peers=bodies.filter(a=>a!==v)
    const initial=rewind?rewind.trace(p,muzzle,dir,gun.range??defaultGunRange):traceScene(p,muzzle,dir,gun.range??defaultGunRange,peers,world.actors.filter(a=>a.vehicle!==v.id),null,world.poles)
    const hit=rayThrough(world,muzzle,dir,initial,gun.range??defaultGunRange,gun.damage)
    const {target,end,part,post}=interceptDecoy(world,v.id,hit.origin??muzzle,hit.direction??dir,hit)
    Object.assign(e,{tx:end.x,ty:end.y,tz:end.z,post,targetId:target?.id})
    const glass=paneHits(world,muzzle,end,peers,{target,rewind})
    if(gun.burstRadius&&(target||post||Math.hypot(end.x-muzzle.x,end.y-muzzle.y,end.z-muzzle.z)<(gun.range??defaultGunRange)-1e-5)){
      e.burst=gun.burstRadius
      burstImpact(world,gun,p,v,target,end,dir,bodies)
    }
    applyGunHit(world,gun,p,v,target,end,dir,part,glass,dt,e)
  }
}

export function applyGunHit(world,gun,p,v,target,end,dir,part,glass,dt,e){
  if(target?.seats){
    const before=vehicleHealth(target)
    let structural=gun.airStructure&&!target.grounded&&flies(target.kind)?gun.airStructure:gun.structure
    if(gun.melt&&!target.destroyed){
      const heat=pulseHeat(world,v,p,target,gun,dt)
      e.heat=Math.round(heat*100)
      structural+=gun.melt*heat*heat
    }
    world.dent(target,gun.damage,p,end,'bullet',structural,false,{mount:v.kind,armament:gun.name})
    confirmArmor(world,target,p,before,e?.heat)
  }else if(target&&glass)world.hurt(target,gun.damage*glass,p,Math.atan2(dir.x,dir.z),{part,cause:'mounted',point:end,mount:v.kind,armament:gun.name})
}
