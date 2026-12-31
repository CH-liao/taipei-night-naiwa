import {waters} from './world-coast.js'

export const sailings=[]
for(const [i,w] of waters.entries()){
  const across=w.w>w.d,count=Math.ceil(Math.max(w.w,w.d)/240)
  for(let j=0;j<count;j++){
    const side=(j+.5)/count-.5
    sailings.push({x:w.x+(across?w.w*side:0),z:w.z+(across?0:w.d*side),
      rx:Math.min(88,across?w.w/count*.38:w.w*.22),rz:Math.min(88,across?w.d*.22:w.d/count*.38),
      sail:i===0&&j%2===0,water:w,phase:i*7+j*2.4,liner:(i+j)%3===1&&i!==0&&w.w>100})
  }
}
export function passage(lane,time){
  const t=lane.phase+time*(lane.liner?.064:.091)
  return {x:lane.x+lane.rx*Math.cos(t),z:lane.z+lane.rz*Math.sin(t),
    yaw:Math.atan2(-lane.rx*Math.sin(t),lane.rz*Math.cos(t))}
}
// Server hitboxes and the visible deck use the same course and clearance.
export function boatPose(lane,time,craft){
  let {x,z,yaw}=passage(lane,time)
  const size=lane.liner?1.65:1
  // Give moving craft a berth without scaling the hull or crossing a quay.
  const w=lane.water,margin=6*size
  // Always bend towards the inside of the sailing loop. Radial repulsion
  // reverses direction at zero distance and throws everyone across the river.
  const nx=Math.cos(yaw),nz=-Math.sin(yaw)
  for(const v of craft){
    if(!v.hp||Math.abs(v.x-x)>52||Math.abs(v.z-z)>52)continue
    const h=v.kind==='kraken'?7.5:v.kind==='sub'?4.8:5
    const depth=v.y-w.y
    const overlap=Math.min(1,(depth+h+1.5)/2,(8-depth)/2)
    if(overlap<=0)continue
    const radius=(v.kind==='frigate'?23:11)+margin
    const u=Math.hypot(x-v.x,z-v.z)/(radius*1.55)
    if(u>=1)continue
    const offset=radius*overlap*(1-u*u*(3-2*u))
    x=Math.max(w.x-w.w/2+margin,Math.min(w.x+w.w/2-margin,x+nx*offset))
    z=Math.max(w.z-w.d/2+margin,Math.min(w.z+w.d/2-margin,z+nz*offset))
  }
  const y=waters[0].y+.052*Math.sin(time*1.7+lane.phase)
  return {x,y,z,yaw,size}
}
export function deckHand(boat,i){
  const {x,y,z,yaw,size}=boat,s=Math.sin(yaw),c=Math.cos(yaw)
  const u=i?.68:-.62,v=i?-2.23:1.46
  return {x:x+size*(c*u+s*v),y:y+.75*size,z:z+size*(c*v-s*u),yaw:yaw+(i?-.4:.38)}
}
