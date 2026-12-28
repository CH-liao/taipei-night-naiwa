export const flies=kind=>['hovercar','ufo','heli','jet','hoverbike','stealth','gunship','bizjet','tandem','vtol','skycar','jetpack'].includes(kind)
export const nitrous=flies
export function flightKeys(kind,held){
  const air=flies(kind)
  return {
    fire:held('fire'),
    crouch:held(air?'ShiftLeft':'KeyC'),jump:air?held('KeyC')||held('ControlLeft')||held('ControlRight'):held('Space'),
    sprint:held(air?'Space':'ShiftLeft'),brake:air?held('KeyS'):held('Space'),
    ...(air&&{flight:true,nitro:nitrous(kind)&&held('KeyX')})
  }
}
export function boostStep(v,input,dt){
  if(!nitrous(v.kind))return
  v.charge??=1
  const press=input?.nitro&&!v.boostHeld
  v.boostHeld=!!input?.nitro
  if(press&&v.charge>=1&&!v.returning&&!v.expired&&!v.destroyed&&v.hp&&
      !input.brake&&(v.kind!=='skycar'||v.deploy>=.99)){
    v.boost=1.45
    v.charge=0
  }
  if(v.boost>0){
    v.boost=input?.brake?0:Math.max(0,v.boost-dt)
  }else v.charge=Math.min(1,v.charge+dt/8)
}
