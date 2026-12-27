import {hardpoints,boreLength,auxiliary} from './mount-data.js'
import {cooldownScale} from './arsenal.js'
import {vehiclePose,traceScene,traceWall} from './rules.js'

const {PI,cos,sin,atan2,hypot,abs,min,max,sqrt}=Math
const clamp=(x,l,h)=>max(l,min(h,x))
const wrap=x=>atan2(sin(x),cos(x))
const offset=(p,d,s)=>({x:p.x+d.x*s,y:p.y+d.y*s,z:p.z+d.z*s})
const distance=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const cannon={name:'主砲',voice:'cannon',interval:1.85,clip:6,reload:4.8,speed:94,damage:580,blast:230,radius:8.6}
const autocannon={name:'機砲',voice:'autocannon',interval:.23,clip:18,reload:2.8,speed:124,damage:98,blast:34,radius:2.1}
const chain={name:'旋轉機砲',voice:'chain',interval:.1,clip:42,reload:2.5,speed:173,damage:53,blast:16,radius:1.25}
const mg={name:'車載機槍',voice:'mountedMG',interval:.104,clip:60,reload:2.6,speed:190,damage:32,blast:0,radius:0}
const rocket={name:'火箭',voice:'rocket',interval:.78,clip:8,reload:3.25,speed:59,damage:274,blast:142,radius:5.6}
// The co-axial gun is shared by multiple stations. Scale each unique
// definition once, not once per station or on each change of seat.
for(const gun of [cannon,autocannon,chain,mg,rocket])gun.interval*=cooldownScale
const station=(gun,rate,arc,low,high)=>({gun,rate,arc,low,high})
export const stations={
  tank:station(cannon,1.35,PI,-.145,.55),apc:station(autocannon,2.1,PI,-.156,.82),
  military:station(mg,2.85,PI,-.21,.96),gunship:station(chain,2.36,1.17,-1.09,.094),
  jet:station(autocannon,1.55,.14,-.14,.14),stealth:station(rocket,1.3,.14,-.14,.14),
  vtol:station(chain,1.8,.14,-.14,.14),hoverbike:station(rocket,1.6,.14,-.14,.14)
}
export const guided=k=>k==='hoverbike'||k==='gunship'
export const gunSeat=v=>v?.kind==='gunship'&&v.seats?.[1]?1:0
export const isGunner=(v,p)=>!!(v&&stations[v.kind]&&p.hp&&v.id===p.vehicle&&p.seat===gunSeat(v)&&!v.roll&&!v.returning&&!v.sinking)
export const gunOf=v=>v.kind==='tank'&&v.coax?mg:stations[v.kind]?.gun
// Rotation columns of the rendered chassis (Y X Z). Transposition converts
// the centred world ray to a local gun solution even while banked.
function basis(v){
  const {pitch,lean}=vehiclePose(v)
  const a=sin(v.yaw),b=cos(v.yaw),s=sin(pitch),c=cos(pitch),u=sin(lean),w=cos(lean)
  return [b*w+a*s*u,c*u,b*s*u-a*w, a*s*w-b*u,c*w,b*s*w+a*u, a*c,-s,b*c]
}
function transform(m,x,y,z){
  return {x:m[0]*x+m[3]*y+m[6]*z,y:m[1]*x+m[4]*y+m[7]*z,z:m[2]*x+m[5]*y+m[8]*z}
}
function angles(m,d){
  const x=m[0]*d.x+m[1]*d.y+m[2]*d.z,y=m[3]*d.x+m[4]*d.y+m[5]*d.z,z=m[6]*d.x+m[7]*d.y+m[8]*d.z
  return {yaw:atan2(x,z),pitch:atan2(y,hypot(x,z))}
}
function stationPose(v,m,coax=v.kind==='tank'&&v.coax){
  const [x,y,z,pin]=coax?auxiliary:hardpoints[v.kind]
  const yaw=v.turret||0,el=v.elevation||0
  const pivot=offset(v,coax?transform(m,x*cos(yaw),y,-x*sin(yaw)):transform(m,x,y,z),1)
  const joint=offset(pivot,transform(m,sin(yaw),0,cos(yaw)),pin)
  const dir=transform(m,sin(yaw)*cos(el),sin(el),cos(yaw)*cos(el))
  return {pivot,joint,dir,coax,muzzle:offset(joint,dir,boreLength(v,coax))}
}
export const gunPose=v=>stationPose(v,basis(v))
export const direction=(yaw,pitch)=>({x:sin(yaw)*cos(pitch),y:sin(pitch),z:cos(yaw)*cos(pitch)})
// Near cover is checked twice. A sight line can clear a parapet while the
// physical tube is still behind it. Never accept a muzzle sent over the wire.
export function barrelClearance(v,pose,bodies,poles){
  const {pivot,joint,dir}=pose
  const [, , ,pin,length]=pose.coax?auxiliary:hardpoints[v.kind]
  const radius=v.kind==='tank'&&!pose.coax?.115:.05
  const reach=(o,d,r)=>{
    const hit=traceScene(null,o,d,r+radius,bodies,[],null,poles)
    return min(traceWall(o,d,radius),distance(o,hit.end)-radius)
  }
  if(pin&&reach(pivot,{x:(joint.x-pivot.x)/pin,y:(joint.y-pivot.y)/pin,z:(joint.z-pivot.z)/pin},pin)<pin-1e-6)return 0
  const space=reach(joint,dir,length)
  return space>=length-1e-6?1:clamp(space/length,0,1)
}
function servo(delta,rate,cap,dt){
  const accel=cap*4.2
  const desired=Math.sign(delta)*min(cap,sqrt(2*accel*abs(delta)),abs(delta)*12)
  const next=clamp(desired,rate-accel*dt,rate+accel*dt)
  return abs(next*dt)>=abs(delta)&&delta*next>0?delta/dt:next
}
export function traverse(v,control,motor,dt,bodies,poles){
  const {rate,arc,low,high}=stations[v.kind],m=basis(v)
  const target=direction(control.yaw,control.pitch)
  const goal=angles(m,target)
  // Compensate hull yaw and suspension before applying servo limits.
  const prior=arc===PI&&motor.axis?angles(m,motor.axis):{yaw:v.turret||0,pitch:v.elevation||0}
  const yaw=clamp(goal.yaw,-arc,arc)
  const dy=arc===PI?wrap(yaw-prior.yaw):yaw-prior.yaw
  motor.pan=servo(dy,motor.pan||0,rate,dt)
  const next=prior.yaw+motor.pan*dt
  v.turret=arc===PI?wrap(next):clamp(next,-arc,arc)
  const bottom=v.kind==='tank'&&abs(v.turret)<.69?-.08:low
  const pitch=clamp(goal.pitch,bottom,high)
  motor.tilt=servo(pitch-prior.pitch,motor.tilt||0,rate*.66,dt)
  v.elevation=clamp(prior.pitch+motor.tilt*dt,bottom,high)
  v.limited=abs(yaw-goal.yaw)>.001||abs(pitch-goal.pitch)>.001
  const pose=stationPose(v,m)
  motor.axis=pose.dir
  v.extension=barrelClearance(v,pose,bodies,poles)
  if(v.kind==='tank'){
    // Check both tubes even when the player is aiming the other one.
    v.extension=min(v.extension,barrelClearance(v,stationPose(v,m,!v.coax),bodies,poles))
  }
  pose.muzzle=offset(pose.joint,pose.dir,boreLength(v))
  const d=pose.dir
  v.trackError=Math.acos(clamp(target.x*d.x+target.y*d.y+target.z*d.z,-1,1))
  return pose
}

export function aimFromSight(v,camera,optical,bodies,actors,poles){
  const pose=gunPose(v),o=pose.pivot
  const start=offset(camera,optical,max(0,(o.x-camera.x)*optical.x+(o.y-camera.y)*optical.y+(o.z-camera.z)*optical.z))
  const {end}=traceScene(null,start,optical,245,bodies,actors,null,poles)
  const x=end.x-o.x,z=end.z-o.z
  const pitch=atan2(end.y-o.y,hypot(x,z)-(pose.coax?0:hardpoints[v.kind][3]))
  const hit=traceScene(null,pose.muzzle,pose.dir,245,bodies,actors,null,poles)
  return {yaw:atan2(x,z),pitch,end,impact:hit.end,pose}
}
