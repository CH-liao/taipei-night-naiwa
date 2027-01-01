// The bootstrap owns the device-only tn-quality preference. Keep both
// quality and live performance statistics out of the player profile.
export function freshOptions(stored){
  const options={...stored}
  delete options.quality
  delete options.stats
  return options
}
// At altitude, reserve depth precision for thin road paint and roof trim.
// Short camera arms near cover must still be able to see the player.
export function glideNear(height,range){
  return Math.max(.035,Math.min(1.5,(height-5)*.024,(range-1.5)*.15))
}

export function qualityName(value){
  return ['ultraLow','low','mid','high'].includes(value)?value:'mid'
}

// Only cosmetic passes use this scale. Cover, fog, aim and actors do not.
export function effectLevel(value){
  return value==='high'?0:value==='low'?2:value==='ultraLow'?3:1
}

// Wall-clock windows measure actual presentation gaps. Do not feed the
// simulation's capped dt here. First shed detail, then try one smaller buffer.
export function loadControl(){
  let level=0,start,frames=0,slow=0,fast=0,cool=0,trial=0,blocked=false,prior
  function reset(now){
    start=now
    frames=slow=fast=0
  }
  function sample(now,quality,aim,active,canShrink){
    if(quality!=='ultraLow'||!active){
      if(quality!=='ultraLow'||active===false){level=0;cool=trial=0;blocked=false}
      reset(now);prior=now
      return level
    }
    if(prior==null||now<=prior||now-prior>1500){prior=now;reset(now);return level}
    prior=now
    frames++
    if(now-start<1000)return level
    const mean=(now-start)/frames
    frames=0;start=now
    slow=mean>34?slow+1:0
    fast=mean<26?fast+1:0
    if(aim||now<cool)return level
    if(level===2&&trial&&slow>=3&&mean>trial*.96){
      // Pixel cost was not the bottleneck. Restore the sharper buffer and
      // retain the CPU savings instead of oscillating on a CPU-bound device.
      blocked=true;level=1;trial=0
    }else if(slow>=3&&level<2){
      if(level===1&&(!canShrink||blocked))return level
      if(level===1)trial=mean
      level++
    }else if(fast>=8&&level){
      level--;trial=0
      if(!level)blocked=false
    }else return level
    reset(now);cool=now+6000
    return level
  }
  return {sample,get level(){return level}}
}

export function ultraRatio(w,h,pressure){
  // Preserve a usable silhouette and trail at small window sizes.
  return Math.min(.69,Math.max(pressure===2?.50:.55,384/h,672/w))
}

// Received threats are bounded by the lens, not by the observer's weapon.
// No new network data, labels or through-wall markers are requested.
export function actorRange(group,actor,occupied,combatLimit,far){
  if(group==='projectiles')return far
  if(group==='players'||occupied)return Math.max(270,combatLimit)
  if(group==='craft'||actor.kind==='bolt')return Math.max(178,combatLimit)
  if(group==='npcs'&&(actor.aim||actor.action==='shoot'||actor.action==='attack'))
    return Math.max(270,combatLimit)
  return combatLimit
}
