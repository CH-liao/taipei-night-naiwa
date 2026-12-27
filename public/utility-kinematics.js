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
  return world(v,z*sin(t),0,pin+z*cos(t),t)
}
