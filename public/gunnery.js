import {tailZ,podZ,ringHeight,hardpoints,boreLength,auxiliary} from './mount-data.js'
import {vehiclePose,traceScene,traceWall} from './rules.js'

const {PI,cos,sin,atan2,hypot,abs,min,max,sqrt}=Math
const clamp=(x,l,h)=>max(l,min(h,x))
const wrap=x=>atan2(sin(x),cos(x))
const offset=(p,d,s)=>({x:p.x+d.x*s,y:p.y+d.y*s,z:p.z+d.z*s})
const distance=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
// Automatic guns fire every simulation tick. Each vehicle shares one
// heavy magazine between its unguided and guided launch modes.
export const magazine={interval:1,reload:2,clip:8}
const continuous={interval:0,reload:0,clip:1}
const cannon={...magazine,name:'主砲',voice:'cannon',speed:94,damage:360,blast:150,radius:8.6,impulse:.7}
const autocannon={...continuous,name:'機砲',voice:'autocannon',speed:124,damage:22,blast:8,radius:2.1,structure:3.16,impulse:.226}
const chain={...continuous,name:'旋轉機砲',voice:'chain',speed:173,damage:28,blast:8,radius:1.25,structure:3.4,impulse:.523}
const mg={...continuous,name:'爆裂機槍',burstRadius:1.35,splash:4,voice:'mountedMG',speed:190,damage:17,blast:0,radius:0,structure:3.1}
const rocket={...magazine,name:'火箭',voice:'rocket',speed:59,damage:274,blast:120,radius:5.6,impulse:.8}
const pulse={...mg,burstRadius:0,splash:0,name:'脈衝機槍',damage:13,structure:2.25,range:155,heatTime:1.5,melt:21}
const station=(gun,rate,arc,low,high)=>({gun,rate,arc,low,high})
// Capacitor weapons have no shared magazine or automatic fallback.
const capacitor=(name,interval,voice,speed,range,damage,blast,radius,structure,extra)=>({
  name,interval,reload:interval,clip:1,capacitor:true,voice,speed,range,damage,blast,radius,structure,impulse:.48,...extra
})
export const stations={
  mech:station(capacitor('電漿短砲',.4,'autocannon',94,145,49,31,3,2.5),5.6,PI,-1.12,1.14),
  railtank:station(capacitor('電磁軌道砲',3,'cannon',202,240,136,28,1.8,3.7),3.32,PI,-.24,.94),
  spider:station(capacitor('束縛蛛網',2.4,'webShot',76,112,0,0,2.8,0,{web:true,stun:1.6}),6.4,PI,-.32,1.13),
  skyfort:station(capacitor('定時轟炸',2.5,'rocket',89,270,0,132,8.5,1.45,{delay:1.2}),5.1,PI,-1.55,.64),
  ufo2:station(capacitor('重力黑洞彈',5,'rocket',75,165,0,106,15,1,{delay:2,gravity:true,pullRadius:7.5}),5.2,PI,-1.55,1.18),
  hovercar:station(mg,5,PI,-1.35,1.18),
  ufo:station(pulse,4.5,PI,-1.32,1.1),
  heli:station(mg,6,PI,-1.42,1.25),tandem:station(mg,6,PI,-1.42,1.25),
  bizjet:station(mg,6,PI,-1.42,1.25),skycar:station(mg,6,PI,-1.42,1.25),
  jetpack:station(mg,6,PI,-1.42,1.25),
  tank:station(cannon,4.2,PI,-.24,1.18),apc:station(autocannon,4.9,PI,-.33,1.18),
  military:station(mg,6,PI,-.46,1.18),gunship:station(chain,5.6,PI,-1.38,1.25),
  b2:station(mg,5,PI,-1.36,1.25),
  jet:station(mg,6,PI,-1.38,1.25),stealth:station(mg,6,PI,-1.38,1.25),
  vtol:station(mg,6,PI,-1.38,1.25),hoverbike:station(rocket,6,PI,-1.38,1.25)
}
export const fighter=k=>k==='jet'||k==='stealth'||k==='vtol'
const seeker={...magazine,name:'熱追蹤導彈',voice:'rocket',range:180}
export const guided=k=>fighter(k)||k==='hovercar'||k==='hoverbike'||k==='gunship'
export const gunSeat=v=>v?.kind==='gunship'&&v.seats?.[1]?1:0
export const isGunner=(v,p)=>!!(v&&!v.destroyed&&stations[v.kind]&&p.hp&&!p.rideGun&&v.id===p.vehicle&&p.seat===gunSeat(v)&&!v.roll&&!v.returning&&!v.sinking)
export const missileMode=(kind,coax,aim)=>fighter(kind)?!!coax:guided(kind)&&!!aim
export const hasSecondary=kind=>kind==='b2'||fighter(kind)||kind==='tank'||!!tailZ[kind]&&!stations[kind]?.gun.capacitor&&stations[kind]?.gun.voice!=='mountedMG'
const bomb={...magazine,name:'機腹航彈',voice:'bombDrop',bomb:true,damage:184,blast:119,radius:8,impulse:.78}
export const gunOf=v=>v.coax&&v.kind==='b2'?bomb:v.coax&&fighter(v.kind)?seeker:v.coax&&hasSecondary(v.kind)?mg:stations[v.kind]?.gun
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
  const [x,base,,pin]=coax?auxiliary:hardpoints[v.kind]
  const y=base+(v.kind==='tank'?ringHeight:0)
  const yaw=v.turret||0,el=v.elevation||0
  const z=podZ(v.kind,yaw,v.aft)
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
  if(tailZ[v.kind]){
    const z=podZ(v.kind,v.turret||0,v.aft),span=abs(z)
    const axis=transform(basis(v),0,0,Math.sign(z))
    // A protruding mount cannot reach past a wall or a moving obstruction.
    if(reach(offset(pivot,axis,-span),axis,span)<span-1e-6)return 0
  }
  if(pin&&reach(pivot,{x:(joint.x-pivot.x)/pin,y:(joint.y-pivot.y)/pin,z:(joint.z-pivot.z)/pin},pin)<pin-1e-6)return 0
  const space=reach(joint,dir,length)
  return space>=length-1e-6?1:clamp(space/length,0,1)
}
function servo(delta,rate,cap,dt){
  const accel=cap*10
  const desired=Math.sign(delta)*min(cap,sqrt(2*accel*abs(delta)),abs(delta)*20)
  const next=clamp(desired,rate-accel*dt,rate+accel*dt)
  return abs(next*dt)>=abs(delta)&&delta*next>0?delta/dt:next
}
export function traverse(v,control,motor,dt,bodies,poles){
  const {rate,arc,low,high}=stations[v.kind],m=basis(v)
  const target=direction(control.yaw,control.pitch)
  const goal=angles(m,target)
  // Compensate hull yaw and suspension before applying servo limits.
  const prior=motor.axis?angles(m,motor.axis):{yaw:v.turret||0,pitch:v.elevation||0}
  let yaw=clamp(goal.yaw,-arc,arc)
  const dual=!!tailZ[v.kind]
  const aft=dual&&cos(control.optical?angles(m,control.optical).yaw:yaw)<-1e-8
  // At very short range the crosshair can sit between the two hardpoints.
  // Stop at the safe inward angle and show the bore marker instead of
  // chasing the opposite mount's moving sight solution each packet.
  if(dual&&(aft?-1:1)*cos(yaw)<-.1)
    yaw=(yaw<0?-1:1)*Math.acos(aft?.1:-.1)
  const dy=arc===PI?wrap(yaw-prior.yaw):yaw-prior.yaw
  motor.pan=servo(dy,motor.pan||0,rate,dt)
  const next=prior.yaw+motor.pan*dt
  v.turret=arc===PI?wrap(next):clamp(next,-arc,arc)
  // A side-on optical ray needs a small inward correction from either end.
  // Select by the uncorrected lens, not the last muzzle's parallax. Only
  // switch within the mechanical overlap, never through the fuselage.
  if(tailZ[v.kind]){
    const z=cos(v.turret)
    v.aft=abs(z)<.11?aft:z<0
  }

  const pitch=clamp(goal.pitch,low,high)
  motor.tilt=servo(pitch-prior.pitch,motor.tilt||0,rate*.66,dt)
  v.elevation=clamp(prior.pitch+motor.tilt*dt,low,high)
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
  const range=gunOf(v).range??245
  const {end}=traceScene(null,start,optical,range,bodies,actors,null,poles)
  const x=end.x-o.x,z=end.z-o.z
  const pitch=atan2(end.y-o.y,hypot(x,z)-(pose.coax?0:hardpoints[v.kind][3]))
  const hit=traceScene(null,pose.muzzle,pose.dir,range,bodies,actors,null,poles)
  return {yaw:atan2(x,z),pitch,end,impact:hit.end,pose}
}
