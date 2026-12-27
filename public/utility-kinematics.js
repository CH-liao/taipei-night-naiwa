import {ground} from './map.js'
import {newRoad} from './utility-data.js'

// Angles are deltas from the parked pose. Positive boom raises the shoulder,
// positive elbow reaches out and positive bucket curls the cutting edge in.
export const linkage={
  x:-.303,y:1.45,z:.526,upper:2.85,lower:2.59,lift:.78,fold:-2.145,
  tipY:-.824,tipZ:.337
}
const {sin,cos}=Math
function world(v,x,y,z,yaw){
  const h=v.yaw||0,c=cos(h),s=sin(h)
  return {x:v.x+c*x+s*z,y:(v.y||0)+y,z:v.z+c*z-s*x,yaw:h+yaw}
}
export function scoopPoint(v){
  const {x,y,z,upper,lower,lift,fold,tipY,tipZ}=linkage
  const a=lift+(v.boom||0),b=a+fold+(v.elbow||0)
  const curl=(v.bucket||0)-(v.boom||0)-(v.elbow||0),t=v.turret||0
  const up=y+upper*sin(a)+lower*sin(b)+tipY*cos(curl)-tipZ*sin(curl)
  const out=z+upper*cos(a)+lower*cos(b)+tipY*sin(curl)+tipZ*cos(curl)
  return world(v,x*cos(t)+out*sin(t),up,out*cos(t)-x*sin(t),t)
}
export function trailerPose(v){
  const {pin,z}=newRoad.semi.trailer
  const t=v.hitch||0
  const box=world(v,z*sin(t),0,pin+z*cos(t),t)
  if(v.y!=null&&Math.abs(v.y-ground(v.x,v.z,v.y))<.25){
    // A trailer can still be on the upper slab after its tractor has
    // started down the ramp. Follow the connected floor in short samples.
    let floor=v.y
    for(let i=1;i<=3;i++)floor=ground(v.x+(box.x-v.x)*i/3,v.z+(box.z-v.z)*i/3,floor)
    if(Math.abs(floor-v.y)<1.2)box.y=floor
  }
  return box
}

// Stored in world space. The hitch lives at local -trailer.z, not the
// geometric centre of the box. Detached trailers do not follow the cab.
export function trailerBody(v){
  if(v.kind!=='semi'||v.trailer)return
  const pose=v.mode?v.detached:trailerPose(v)
  if(pose)return {...pose,kind:'semi',trailer:true}
}
export function coupleAngle(v){
  const q=v.detached
  if(!q)return null
  const {pin,z}=newRoad.semi.trailer
  const x=v.x+pin*sin(v.yaw)-q.x+z*sin(q.yaw)
  const d=v.z+pin*cos(v.yaw)-q.z+z*cos(q.yaw)
  const a=Math.atan2(sin(q.yaw-v.yaw),cos(q.yaw-v.yaw))
  return Math.hypot(x,d)<.82&&Math.abs(q.y-v.y)<.65&&Math.abs(a)<.48?a:null
}
