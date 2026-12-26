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
  return [action,hit.absorbed?'護甲 −'+hit.absorbed:'',hit.damage?'−'+hit.damage:''].filter(Boolean).join('  ')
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
export function surface(e,vehicles,range,craft){
  if(e.type!=='shot'||e.weapon<2||e.weapon>=7)return
  if(e.targetId)return vehicles.has(e.targetId)||craft?.has(e.targetId)?'metal':undefined
  if(Math.hypot(e.tx-e.x,e.ty-e.y,e.tz-e.z)<range-.002)return e.ty<.04?'road':'stone'
}
