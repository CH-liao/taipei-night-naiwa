const cues=['punch','baton','pistol','smg','shotgun','rifle','scope','throw']
const recoil=[0,0,.029,.017,.058,.034,.05,0]
export function shotCue(e){
  if(e.first===false)return null
  return {sound:e.heavy?'heavy':cues[e.weapon],kick:recoil[e.weapon]}
}
export function contactPoint(hit,events){
  const shot=events.find(e=>e.type==='shot'&&e.id===hit.by&&e.targetId===hit.id)
  if(shot)return {type:'impact',x:shot.tx,y:shot.ty,z:shot.tz,melee:shot.weapon<2,down:hit.hp===0}
}
export const reaction={point:'laugh',laugh:'laugh',cheer:'laugh',tilt:'curious',angry:'angry',warn:'angry',scared:'scared',surprise:'scared',hurt:'hurt'}
