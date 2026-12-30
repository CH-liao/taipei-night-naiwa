import {fighter} from './gunnery.js'
import {roadCeiling} from './driving.js'
import {roadSpecs} from './rules.js'
import {boostedLimit,specialAirLimit,craftTune} from './fleet-craft-physics.js'

export function dashLimit(v,sprint){
  const k=v.kind
  if(roadSpecs[k])return roadCeiling(v,sprint)
  if(fighter(k)||k==='hoverbike'||k==='hive'||k==='gunship'||k==='heli'||k==='jetpack')return boostedLimit(v)
  const factor=v.boost>0?2:1+(v.boostFade||0)/.38
  if(k==='ufo'||k==='ufo2'){
    const t=v.discLoad||0,normal=255*factor
    return (normal-(normal-200)*t*t*(3-2*t))/3.6
  }
  const ratio=k==='skycar'?.78+.22*(v.deploy||0):k==='vtol'?.82+.18*(v.deploy||0):1
  const top=craftTune(v).speed*ratio
  return factor*Math.min(v.grounded?Infinity:specialAirLimit(v),top)
}

// Sample a continuous needle movement on the HUD clock. No noise is sent
// to the server, the camera, the engine sound or the collision solver.
export function dashSpeed(v,forward,sprint,time){
  const actual=Math.hypot(v.speed,v.lateral||0)*3.6
  if(forward&&v.speed>0&&v.hp!==0&&v.ignition!==false&&Number.isFinite(time)){
    const cap=3.6*dashLimit(v,sprint)
    if(Math.abs(cap-actual)<.4){
      return Math.round(cap)+Math.round(1.55*Math.sin(6.1*time)+.44*Math.sin(3.7*time))
    }
  }
  return Math.round(actual)
}
