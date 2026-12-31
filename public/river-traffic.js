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
export function boatPose(lane,time,craft,previous){
  let {x,z,yaw}=passage(lane,time)
  const size=lane.liner?1.65:1
  // Give moving craft a berth without scaling the hull or crossing a quay.
  const w=lane.water,margin=6*size
  // Always bend towards the inside of the sailing loop. Radial repulsion
  // reverses direction at zero distance and throws everyone across the river.
  const nx=Math.cos(yaw),nz=-Math.sin(yaw)
  let kraken
  for(const v of craft){
    if(!v.hp||Math.abs(v.x-x)>52||Math.abs(v.z-z)>52)continue
    const h=v.kind==='kraken'?7.5:v.kind==='sub'?4.8:5
    const depth=v.y-w.y
    const overlap=Math.min(1,(depth+h+1.5)/2,(8-depth)/2)
    if(overlap<=0)continue
    if(v.kind==='kraken'){kraken=v;continue}
    const radius=(v.kind==='frigate'?23:11)+margin
    const u=Math.hypot(x-v.x,z-v.z)/(radius*1.55)
    if(u>=1)continue
    const offset=radius*overlap*(1-u*u*(3-2*u))
    x=Math.max(w.x-w.w/2+margin,Math.min(w.x+w.w/2-margin,x+nx*offset))
    z=Math.max(w.z-w.d/2+margin,Math.min(w.z+w.d/2-margin,z+nz*offset))
  }
  // A smooth lane offset alone can move a ship *onto* a crossing hull.
  // Slide along the exclusion circle, then ease back to the original lane.
  const dt=time-previous?.time
  if(dt>0&&dt<.3){
    const dx=x-previous.x,dz=z-previous.z,k=Math.min(1,dt*14/(Math.hypot(dx,dz)||1))
    x=previous.x+dx*k;z=previous.z+dz*k
  }
  if(kraken){
    const clearance=16.5+4.75*size
    const dx=x-kraken.x,dz=z-kraken.z,d=Math.hypot(dx,dz)
    if(d<clearance){
      const initial=d<clearance*.45&&!(dt>0&&dt<.3)
      const angle=initial?yaw+Math.PI/2:Math.atan2(dx,dz)
      // A quay or the research platform can pin the nearest side.
      for(let j=0;j<=64;j++){
        const a=angle+(j%2?1:-1)*Math.ceil(j/2)*Math.PI/32
        const u=kraken.x+clearance*Math.sin(a),b=kraken.z+clearance*Math.cos(a)
        if(Math.abs(u-w.x)>w.w/2-margin||Math.abs(b-w.z)>w.d/2-margin||
          Math.abs(u+1530)<19+margin&&Math.abs(b-35)<19+margin)continue
        x=u;z=b;break
      }
    }
  }
  const y=waters[0].y+.052*Math.sin(time*1.7+lane.phase)
  return {x,y,z,yaw,size}
}
// Recover the exact server deck from the sailor's existing position sample.
export function crewDeck(p){
  const yaw=p.bodyYaw-.38,s=Math.sin(yaw),c=Math.cos(yaw)
  return {x:p.x+.62*c-1.46*s,y:p.y-.75,z:p.z-.62*s-1.46*c,yaw,size:1}
}
export function deckHand(boat,i){
  const {x,y,z,yaw,size}=boat,s=Math.sin(yaw),c=Math.cos(yaw)
  const u=i?.68:-.62,v=i?-2.23:1.46
  return {x:x+size*(c*u+s*v),y:y+.75*size,z:z+size*(c*v-s*u),yaw:yaw+(i?-.4:.38)}
}
