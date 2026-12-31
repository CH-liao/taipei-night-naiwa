import {ground} from './map.js'
import {traceScene} from './rules.js'
import {direction} from './gunnery.js'

export const fieldRadius=17.5
export const fieldRange=180
export const fieldCooldown=2.25,fieldSpeed=46,fieldHeight=110

// Trace from the emitter, not the chase camera. A wall hit must never
// turn into a valid target on the ground behind it.
export function fieldAim(v,yaw,pitch,poles){
  const from={x:v.x,y:v.y+1,z:v.z}
  const dir=direction(yaw,Math.max(-1.45,Math.min(1.45,pitch)))
  const {end}=traceScene(null,from,dir,fieldRange,[],[],null,poles)
  const distance=Math.hypot(end.x-from.x,end.y-from.y,end.z-from.z)
  const valid=dir.y<0&&distance<fieldRange&&Math.abs(ground(end.x,end.z,end.y)-end.y)<=.36
  return {end,distance,valid}
}
