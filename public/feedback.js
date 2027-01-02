import {WEAPON,baseOf,isSniper,isGun,isMelee,isLauncher} from './arsenal.js'
import {fleetSpecs,weapons} from './rules.js'
import {strikePeak} from './stance.js'
import {ground,nearbyWalls,water,benches} from './map.js'
const cues=['punch','baton','pistol','smg','shotgun','rifle','scope','throw','throwGrenade',
  'bat','knife','magnum','suppressed','tac','autoShell','carbine','heavyRifle','rail','semiScope','rotary','rocket','launcher','throw','throwGrenade']
const recoil=[0,0,.029,.017,.058,.034,.05,0,0,0,0,.052,.019,.022,.048,.026,.046,.074,.043,.014,.062,.042,0,0]
export function shotCue(e){
  // A melee shot is the contact ray. Its wind-up already played on swing.
  if(e.first===false||e.type==='shot'&&isMelee(e.weapon)&&e.strike)return null
  return {sound:e.heavy?'heavy':cues[e.weapon]??'throw',kick:recoil[e.weapon]??0}
}
export function ordnanceCue(e){
  if(e.type==='bounce')return e.weapon===WEAPON.STUN?'pulseBounce':'grenadeBounce'
  if(e.type==='boom')return e.weapon===WEAPON.STUN?'pulseBlast':e.weapon===WEAPON.GRENADE?'grenadeBlast':'boom'
  return e.type
}
export function contactPoint(hit){
  if(hit.point)return {type:'impact',...hit.point,melee:isMelee(hit.weapon),down:hit.hp===0,
    guarded:hit.guard||!hit.damage,strong:powerHit(hit)}
}
export {strikePeak}
export function powerHit(hit){
  return isMelee(hit.weapon)&&(hit.heavy||hit.counter||hit.combo===2)
}
export function impactCue(hit){
  if(hit.guard||!hit.damage)return 'guard'
  if(powerHit(hit))return 'slam'
  return baseOf(hit.weapon)===1?'crack':hit.weapon===WEAPON.FIST?'thud':'hit'
}
const parts={head:'頭部',neck:'頸部',chest:'上胸',belly:'腹部',body:'軀幹',arm:'手臂',thigh:'大腿',shin:'小腿',foot:'腳部',leg:'腿部',eye:'眼部'}
export const bodyPart=k=>parts[k]||''
// Incoming direction is the projectile's travel direction, not the bearing
// to its source. Keep it relative to the actual view while the arc fades.
export const hitBearing=(yaw,impact,rear=false)=>yaw-impact+(rear?0:Math.PI)
// The server sends hit and kill separately. Sound and reticle come from the
// former only. A death record may also be present on a resumed full snapshot.
export function combatHistory(){
  const recent=new Set()
  let nextBeat=0
  return {
    accept(e){
      if(e.seq==null||e.type!=='hit'&&e.type!=='kill')return true
      const key=e.type+':'+e.seq
      if(recent.has(key))return false
      recent.add(key)
      if(recent.size>512)recent.delete(recent.values().next().value)
      return true
    },
    heartbeat(hp,now){
      if(!hp||hp>25){nextBeat=0;return false}
      if(now<nextBeat)return false
      nextBeat=now+515+hp*13
      return true
    },
    clear(){recent.clear();nextBeat=0}
  }
}
export function confirmation(e){
  const head=e.part==='head',broken=e.helmetBroken?(e.vestBroken?'頭盔與背心破裂':'頭盔破裂'):e.vestBroken?'背心破裂':''
  const shield=!!(e.guard||e.absorbed||e.vestLoss||e.helmetLoss)
  const fatal=e.hp===0
  const mark=fatal?'fatal':shield?'shield':head?'head':'normal'
  let sound
  if(fatal)sound=broken?(head?'shatterHead':'shatterDown'):head?'headDown':'down'
  else if(broken)sound=head?'helmetBreak':'shatter'
  else if(e.guard)sound='guard'
  else if(shield)sound=head?'helmetHit':'plate'
  else sound=head?'headHit':impactCue(e)
  return {mark,sound,broken,head,fatal}
}
export function damageText(hit){
  const action=hit.guard?'格擋':hit.counter?'反擊':hit.heavy?'重擊':isMelee(hit.weapon)&&hit.combo===2?'三連擊':''
  const region=bodyPart(hit.part)
  const loss=[hit.helmetLoss?'頭盔 −'+hit.helmetLoss:'',hit.vestLoss?'背心 −'+hit.vestLoss:''].filter(Boolean).join('  ')||
    (hit.absorbed?'護甲 −'+hit.absorbed:'')
  return [action,region,loss,hit.damage?'−'+hit.damage:''].filter(Boolean).join('  ')
}
// Only pose time pauses. Room time, input, movement and the camera always advance.
export function swingAge(swing,t){
  const age=Math.max(0,t-swing.start)
  const peak=strikePeak(swing.weapon,swing.heavy,swing.combo)
  // The room accepted this strike. Leave time for the next contact packet;
  // a rejected local input still recovers quickly without a server reply.
  const release=swing.strike?.32:.19
  if(swing.contact==null){
    if(!isMelee(swing.weapon)||swing.confirmed)return age
    return Math.min(peak,age)+Math.max(0,age-release)
  }
  const past=t-swing.contact
  if(past<0)return Math.min(peak,age)
  // A delayed hit may arrive in recovery. Never play that strike backwards.
  return peak+Math.max(0,swing.contact-swing.start-release)+Math.max(0,past-swing.hold)
}
export const reaction={point:'laugh',laugh:'laugh',cheer:'laugh',tilt:'curious',angry:'angry',warn:'angry',scared:'scared',surprise:'scared',hurt:'hurt'}

// Accumulate only a short burst. Keep the first shot and deliberate
// single shots neutral. Each weapon has the same repeatable travel.
export function recoilBurst(previous,age,same,rounds=1){
  return Math.min(6,(same&&age<.24?previous*Math.exp(-age*3.4)+1:0)+rounds-1)
}
// Independent fractions of the original camera impulse. The gun rig keeps
// its full animation. Both burst terms below receive the scaled first kick.
const lift=.25,drift=.10,climb=.15
export function recoilSide(weapon,burst){
  const side=Math.sin(burst*1.72+weapon*.63)*Math.min(.29,burst*.083)
  return isLauncher(weapon)?side:side*(drift/lift)
}
export function recoilRise(weapon,burst){
  return burst*.094*(isLauncher(weapon)?1:climb/lift)
}
export function blastPunch(distance,me){
  const armed=(!me.vehicle||me.rideGun)&&isGun(me.weapon)&&!isLauncher(me.weapon)
  return (1-distance/8)*1.04*(armed?.40:1)
}
// One confirmed impulse per trigger. The reticle stays on the projected bore axis.
export function recoilMotion(weapon,age,aim){
  const tau=[0,0,.051,.028,.075,.045,.087,0][baseOf(weapon)]
  if(!tau||age<0||age>.68)return 0
  const t=age/tau
  return recoil[weapon]*t*Math.exp(1-t)*(aim?(isSniper(weapon)?.22:.46):.75)*(isLauncher(weapon)?1:lift)
}
export function killDetails(e){
  const self=e.by!=null&&e.by===e.id,opponent=!!e.by&&!self
  const reason=e.armament?[fleetSpecs[e.mount]?.name,e.armament].filter(Boolean).join(' · '):({venom:'腐蝕毒液',mounted:'載具武器',wreck:'殘骸爆炸',boundary:'飛行越界爆炸',buildingImpact:'撞樓爆炸',explosion:'載具爆炸',bail:'高速跳車',fall:'高處墜落',crash:'車禍',vehicle:'載具撞擊',bolt:'追蹤飛彈',water:'落水'})[e.cause]??weapons[e.weapon]?.name
  const head=e.part==='head',streak=e.streak>=4?e.streak+' 連殺':e.streak===3?'三殺':e.streak===2?'雙殺':''
  return {reason:reason||'意外',attacker:self?'自傷':opponent?e.attacker||e.source||'離線玩家':'環境',
    victim:e.victim||'離線玩家',head,streak,region:bodyPart(e.part)||'未分區',opponent}
}
export function deathNote(e,victim,source){
  const {reason}=killDetails(e)
  if(!e.by||e.by===e.id)return victim+'　'+(reason||'意外')+'倒地'+(e.by===e.id?'（自傷）':'')
  return (source||e.source||'離線玩家')+' 擊倒了 '+victim+(reason?' · '+reason:'')+(e.part==='head'?' · 頭部':e.part==='chest'?' · 上胸':'')
}
export function surface(e,vehicles,range,craft){
  if(e.type!=='shot'||!isGun(e.weapon)||isLauncher(e.weapon))return
  if(e.post)return 'metal'
  if(e.targetId)return vehicles.has(e.targetId)||craft?.has(e.targetId)?'metal':undefined
  if(Math.hypot(e.tx-e.x,e.ty-e.y,e.tz-e.z)<range-.002){
    if(water.some(r=>Math.abs(e.ty-r.y)<.03&&Math.abs(e.tx-r.x)<r.w/2&&Math.abs(e.tz-r.z)<r.d/2))return 'water'
    if(benches.some(b=>Math.abs(e.tx-b.x)<1.01&&Math.abs(e.tz-b.z)<.34&&e.ty<=.86)||
      nearbyWalls(e.tx,e.tz,.1).some(b=>b.style==='bench'&&Math.abs(e.tx-b.x)<=b.w/2+.01&&Math.abs(e.tz-b.z)<=b.d/2+.01&&Math.abs(e.ty-b.base)<=b.h+.01))return 'wood'
    return e.ty<.04?'road':'stone'
  }
}

export const ejectsShell=e=>e.type==='shot'&&isGun(e.weapon)&&!isLauncher(e.weapon)&&e.first!==false
export function nearMiss(e,listener){
  if(!ejectsShell(e)||e.id===listener.id||e.targetId===listener.id)return
  const x=e.tx-e.x,y=e.ty-e.y,z=e.tz-e.z,length=x*x+y*y+z*z
  if(length<4)return
  const h=listener.y+(listener.crouch?1.19:listener.vehicle?.98:1.48)
  const t=((listener.x-e.x)*x+(h-e.y)*y+(listener.z-e.z)*z)/length
  // Only a round passing the listener qualifies. A wall hit in front of
  // the player is a surface sound, not a shot extending through the wall.
  if(t<=0||t>=1)return
  const p={x:e.x+x*t,y:e.y+y*t,z:e.z+z*t}
  const d=Math.hypot(listener.x-p.x,h-p.y,listener.z-p.z)
  if(d<1.65)return {...p,level:.78*(1-d/1.65)}
}

export function scarNormal(e,material){
  if(material==='road')return [0,1,0]
  const back=[e.x-e.tx,e.y-e.ty,e.z-e.tz]
  if(material==='stone'||material==='wood'){
    let gap=.05,face
    for(const b of nearbyWalls(e.tx,e.tz,.1)){
      const q=[e.tx-b.x,e.ty-(b.base+b.h/2),e.tz-b.z]
      const outside=[Math.abs(q[0])-b.w/2,Math.abs(q[1])-b.h/2,Math.abs(q[2])-b.d/2]
      if(Math.max(...outside)>.02)continue
      for(let i=0;i<3;i++)if(Math.abs(outside[i])<gap&&q[i]*back[i]>0){
        face=[0,0,0]
        face[i]=Math.sign(q[i])
        gap=Math.abs(outside[i])
      }
    }
    if(face)return face
  }
  const length=Math.hypot(...back)||1
  return back.map(v=>v/length)
}

export function shellStep(shell,dt){
  shell.life-=dt
  if(shell.rest||shell.life<=0)return false
  const p=shell.position,v=shell.velocity,previous=p.y
  p.x+=v.x*dt
  p.z+=v.z*dt
  p.y+=v.y*dt-4.905*dt*dt
  v.y-=9.81*dt
  let floor=ground(p.x,p.z,previous)
  for(const b of nearbyWalls(p.x,p.z)){
    const top=b.base+b.h
    if(Math.abs(p.x-b.x)>b.w/2||Math.abs(p.z-b.z)>b.d/2)continue
    if(top>floor&&top<=previous+.012)floor=top
    else if(b.base<=p.y&&top>previous+.012){
      p.x-=v.x*dt;p.z-=v.z*dt
      v.x*=-.31;v.z*=-.31
    }
  }
  if(p.y>floor+.012||v.y>=0)return false
  p.y=floor+.012
  v.y*=-.29
  v.x*=.52;v.z*=.52
  shell.rest=v.y<.48
  return ++shell.bounces===1
}
