export const flies=kind=>['invert','voidwalker','hive','mirage','hovercar','ufo','ufo2','skyfort','heli','jet','hoverbike','stealth','b2','gunship','bizjet','tandem','vtol','skycar','jetpack'].includes(kind)
export const hasVerticalControl=(kind,air=flies(kind))=>air||kind==='sub'||kind==='kraken'
export const helicopter=k=>k==='heli'||k==='gunship'||k==='tandem'
export const nitrous=k=>k==='kraken'||flies(k)
export function flightKeys(kind,held){
  const air=flies(kind),back=air&&held('KeyS'),forward=air&&held('KeyW')
  const vertical=hasVerticalControl(kind,air)
  const sprint=!vertical&&held('ShiftLeft')
  return {
    fire:held('fire'),
    crouch:held(vertical?'ShiftLeft':'KeyC'),jump:vertical?held('ControlLeft')||held('ControlRight'):held('Space'),
    sprint,brake:air?back&&forward||kind==='voidwalker'&&held('Space'):held('Space'),
    ...(kind==='kraken'&&{nitro:held('KeyX')}),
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
    v.boost=v.kind==='kraken'?3.5:v.kind==='voidwalker'?3:1.45
    v.charge=0
  }
  const active=v.boost>0
  if(active){
    v.boost=input?.brake||input?.z<0?0:Math.max(0,v.boost-dt)
  }else if(v.kind!=='kraken')v.charge=Math.min(1,v.charge+dt*(v.kind==='voidwalker'?1/12:.16875))
  // Kraken's eight seconds include the burst itself, even if cancelled early.
  if(v.kind==='kraken'){
    v.charge=Math.min(1,v.charge+dt/8)
    if(v.charge>1-1e-9)v.charge=1
  }
  if(active&&!v.boost)v.boostFade=.38
  else if(v.boostFade)v.boostFade=Math.max(0,v.boostFade-dt)
}
