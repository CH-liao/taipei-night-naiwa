import {weapons} from './rules.js'
import {ground,nearbyWalls} from './map.js'
const cues=['punch','baton','pistol','smg','shotgun','rifle','scope','throw','throwGrenade']
const recoil=[0,0,.029,.017,.058,.034,.05,0,0]
export function shotCue(e){
  // A melee shot is the contact ray. Its wind-up already played on swing.
  if(e.first===false||e.type==='shot'&&e.weapon<2&&e.strike)return null
  return {sound:e.heavy?'heavy':cues[e.weapon]??'throw',kick:recoil[e.weapon]??0}
}
export function ordnanceCue(e){
  if(e.type==='bounce')return e.weapon===7?'pulseBounce':'grenadeBounce'
  if(e.type==='boom')return e.weapon===7?'pulseBlast':e.weapon===8?'grenadeBlast':'boom'
  return e.type
}
export function contactPoint(hit){
  if(hit.point)return {type:'impact',...hit.point,melee:hit.weapon<2,down:hit.hp===0,
    guarded:hit.guard||!hit.damage,strong:powerHit(hit)}
}
export function strikePeak(weapon,heavy,combo){
  return heavy?.155:weapon===1||combo===2?.13:.105
}
export function powerHit(hit){
  return hit.weapon<2&&(hit.heavy||hit.counter||hit.combo===2)
}
export function impactCue(hit){
  if(hit.guard||!hit.damage)return 'guard'
  if(powerHit(hit))return 'slam'
  return hit.weapon===1?'crack':hit.weapon===0?'thud':'hit'
}
export function damageText(hit){
  const action=hit.guard?'格擋':hit.counter?'反擊':hit.heavy?'重擊':hit.weapon<2&&hit.combo===2?'三連擊':''
  const region=hit.part==='chest'?'上胸':hit.part==='head'?'頭部':''
  return [action,region,hit.absorbed?'護甲 −'+hit.absorbed:'',hit.damage?'−'+hit.damage:''].filter(Boolean).join('  ')
}
// Only pose time pauses. Room time, input, movement and the camera always advance.
export function swingAge(swing,t){
  const age=Math.max(0,t-swing.start)
  const peak=strikePeak(swing.weapon,swing.heavy,swing.combo)
  // The room accepted this strike. Leave time for the next contact packet;
  // a rejected local input still recovers quickly without a server reply.
  const release=swing.strike?.32:.19
  if(swing.contact==null){
    if(swing.weapon>=2||swing.confirmed)return age
    return Math.min(peak,age)+Math.max(0,age-release)
  }
  const past=t-swing.contact
  if(past<0)return Math.min(peak,age)
  // A delayed hit may arrive in recovery. Never play that strike backwards.
  return peak+Math.max(0,swing.contact-swing.start-release)+Math.max(0,past-swing.hold)
}
export const reaction={point:'laugh',laugh:'laugh',cheer:'laugh',tilt:'curious',angry:'angry',warn:'angry',scared:'scared',surprise:'scared',hurt:'hurt'}

// One confirmed impulse per trigger. The reticle stays on the projected bore axis.
export function recoilMotion(weapon,age,aim){
  const tau=[0,0,.051,.028,.075,.045,.087,0][weapon]
  if(!tau||age<0||age>.68)return 0
  const t=age/tau
  return recoil[weapon]*t*Math.exp(1-t)*(aim?(weapon===6?.22:.46):.75)
}
export function deathNote(e,victim,source){
  const reason=({explosion:'載具爆炸',bail:'高速跳車',fall:'高處墜落',crash:'車禍',vehicle:'載具撞擊',bolt:'追蹤飛彈',water:'落水'})[e.cause]??weapons[e.weapon]?.name
  if(!e.by||e.by===e.id)return victim+'　'+(reason||'意外')+'倒地'+(e.by===e.id?'（自傷）':'')
  return (source||e.source||'離線玩家')+' 擊倒了 '+victim+(reason?' · '+reason:'')+(e.part==='head'?' · 頭部':e.part==='chest'?' · 上胸':'')
}
export function surface(e,vehicles,range,craft){
  if(e.type!=='shot'||e.weapon<2||e.weapon>=7)return
  if(e.post)return 'metal'
  if(e.targetId)return vehicles.has(e.targetId)||craft?.has(e.targetId)?'metal':undefined
  if(Math.hypot(e.tx-e.x,e.ty-e.y,e.tz-e.z)<range-.002)return e.ty<.04?'road':'stone'
}

export const ejectsShell=e=>e.type==='shot'&&e.weapon>=2&&e.weapon<=6&&e.first!==false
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
  if(material==='stone'){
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
