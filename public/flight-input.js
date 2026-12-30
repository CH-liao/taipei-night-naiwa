export const flies=kind=>['hive','mirage','hovercar','ufo','ufo2','skyfort','heli','jet','hoverbike','stealth','b2','gunship','bizjet','tandem','vtol','skycar','jetpack'].includes(kind)
export const hasVerticalControl=(kind,air=flies(kind))=>air||kind==='sub'
export const helicopter=k=>k==='heli'||k==='gunship'||k==='tandem'
export const nitrous=flies
export function flightKeys(kind,held){
  const air=flies(kind),back=air&&held('KeyS'),forward=air&&held('KeyW')
  const vertical=hasVerticalControl(kind,air)
  const sprint=!vertical&&held('ShiftLeft')
  return {
    fire:held('fire'),
    crouch:held(vertical?'ShiftLeft':'KeyC'),jump:vertical?held('ControlLeft')||held('ControlRight'):held('Space'),
    sprint,brake:air?back&&forward:held('Space'),
    ...(helicopter(kind)&&{rotorStart:forward}),
    ...(air&&{flight:true,z:Number(forward)-Number(back),nitro:!back&&nitrous(kind)&&held('KeyX')})
  }
}
export function boostStep(v,input,dt){
  if(!nitrous(v.kind))return
  v.charge??=1
  const press=input?.nitro&&!v.boostHeld
  v.boostHeld=!!input?.nitro
  // A boost must not leapfrog the takeoff roll from rest.
  if(press&&!(v.grounded&&['mirage','jet','stealth','vtol','b2','bizjet'].includes(v.kind))&&!(input.z<0)&&v.charge>=1&&!v.returning&&!v.expired&&!v.destroyed&&v.hp&&
      !input.brake&&(v.kind!=='skycar'||v.deploy>=.99)){
    v.boost=1.45
    v.charge=0
  }
  const active=v.boost>0
  if(active){
    v.boost=input?.brake||input?.z<0?0:Math.max(0,v.boost-dt)
  }else v.charge=Math.min(1,v.charge+1.35*dt/8)
  if(active&&!v.boost)v.boostFade=.38
  else if(v.boostFade)v.boostFade=Math.max(0,v.boostFade-dt)
}
