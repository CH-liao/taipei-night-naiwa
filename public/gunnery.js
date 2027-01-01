import {airBounds,rayFloor,worldDiagonal} from './map.js'
import {flies} from './flight-input.js'
import {hingeReach,pedestalLift,ringHeight,hardpoints,boreLength,auxiliary,fangPort,chainSide,carrierReach,sternPivot} from './mount-data.js'
import {vehiclePose,spiderOrigin,traceScene,traceWall,terrainHit} from './rules.js'

const {PI,cos,sin,atan2,hypot,abs,min,max,sqrt}=Math
const clamp=(x,l,h)=>max(l,min(h,x))
const wrap=x=>atan2(sin(x),cos(x))
const offset=(p,d,s)=>({x:p.x+d.x*s,y:p.y+d.y*s,z:p.z+d.z*s})
const distance=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
// The heavy rack keeps its own clock while the continuous gun is selected.
export const magazine={interval:1,reload:2,clip:8}
export const defaultGunRange=490
const continuous={interval:0,reload:0,clip:1}
const cannon={...magazine,interval:2.2,name:'主砲',voice:'cannon',speed:94,damage:300,blast:150,radius:8.6,impulse:.7}
const autocannon={...continuous,spread:.017,name:'機砲',voice:'autocannon',speed:175,damage:16,blast:8,radius:2.1,structure:2.4,impulse:.226}
const chain={...continuous,spread:.026,name:'旋轉機砲',voice:'chain',speed:259.5,roundsPerSecond:77.76,damage:30.8,blast:8.8,radius:2.125,structure:7.48,impulse:.523}
const mg={...continuous,spread:.024,name:'爆裂機槍',burstRadius:1.35,splash:4,voice:'mountedMG',speed:190,damage:11,blast:0,radius:0,structure:3.1}
const cannonBase={...continuous,interval:1/15,unlimited:true,name:'空用高爆機砲',voice:'autocannon',speed:220,damage:22,spread:.014,burstRadius:3.4,splash:22,structure:5.5,radius:0,blast:0}
// Fighter rounds travel through the world. Naval flak retains its instant trace.
const jetCannon={...cannonBase,airCannon:true,speed:396,interval:1/27,roundsPerSecond:27,burstRadius:5.1,
  damage:30.6,splash:28.6,hullSplash:33,spread:.0005,structure:8.25,airStructure:28.5}
const rocket={...magazine,clip:4,name:'火箭',voice:'rocket',speed:59,damage:274,blast:120,radius:5.6,impulse:.8}
const pulse={...mg,spread:0,burstRadius:0,splash:0,name:'脈衝機槍',damage:13,structure:2.25,range:1240,heatTime:15/13,melt:21}
const fighterArc=55*PI/180
const station=(gun,rate,arc,low,high)=>({gun,rate,arc,low,high})
// Capacitor weapons have no shared magazine or automatic fallback.
const capacitor=(name,interval,voice,speed,range,damage,blast,radius,structure,extra)=>({
  name,interval,reload:interval,clip:1,capacitor:true,voice,speed,range,damage,blast,radius,structure,impulse:.48,...extra
})
export const auxiliaryGuns={
  voidwalker:{...rocket,name:'空間撕裂彈',clip:3,interval:1.2,reload:2,speed:145,damage:125,blast:108,radius:18,structure:350,range:420,rift:true},
  seawolf:{...rocket,name:'雙聯輕火箭',clip:2,interval:.38,reload:3.8,range:340,speed:137,damage:88,blast:57,radius:4.8},
  storm:{...rocket,name:'榴彈發射器',clip:6,interval:.52,reload:4,speed:84,damage:66,blast:44,radius:4.5,range:210},
  sub:{...rocket,name:'水面發射導彈',clip:2,interval:1.1,reload:5,speed:163,damage:136,blast:80,radius:5.8,range:480}
}
export const stations={
  falcon:station({...jetCannon,name:'雙管防空砲',airStructure:31,structure:2.4,interval:.05,roundsPerSecond:20,range:520,damage:16,burstRadius:2.4,splash:13},5.4,PI,-.19,85*PI/180),
  tractor:station({...continuous,voice:'tractor',name:'重力牽引器',range:34,spread:0,damage:0,speed:0},5,PI,-.94,.94),
  storm:station({...mg,name:'重機槍',damage:16,structure:4.5,roundsPerSecond:15},5,PI,-.6,1.19),
  seawolf:station({...jetCannon,name:'30 mm 機砲',interval:.1,roundsPerSecond:10,damage:23,structure:8,burstRadius:2.9},4.8,PI,-.155,1.12),
  sub:station({...rocket,name:'重魚雷',clip:4,reload:5,interval:1.6,damage:185,blast:95,speed:59,radius:6.5,range:400,torpedo:true},2.5,.68,-.32,.38),
  voidwalker:station({...rocket,name:'虛空脈衝機砲',voice:'autocannon',speed:280,range:450,damage:22,structure:36,radius:7.2,blast:16.8,collapse:9.6,linger:.45,impulse:.22,clip:60,interval:1/21,reload:2.5,voidPulse:true},6,100*PI/180,-85*PI/180,65*PI/180),
  frigate:station({...cannon,damage:244,blast:106,radius:6.8,interval:.6125,reload:1.25,clip:5},2.1,PI,-.4,1.15),
  salvo:station({...rocket,speed:296,damage:101,blast:51,radius:8.4,clip:12,interval:.2,reload:3,range:768,salvoRocket:true},1.58,PI,-.09,80*PI/180),
  fang:station({...mg,roundsPerSecond:33,damage:9,splash:2,structure:2.86,range:260},5.4,PI,-.32,55*PI/180),
  mammoth:station({...mg,damage:10,splash:2,range:310,spread:.032},4.1,PI,-.69,1.03),
  hive:station(capacitor('電漿砲',.5,'autocannon',180,310,74.4,38.4,4.2,62.4,{plasma:true}),5,PI,-PI/2,PI/2),
  mirage:station({...jetCannon,spread:.0004,airStructure:30,damage:24.1,splash:18.2,hullSplash:21,structure:6.45,interval:1/23.4,roundsPerSecond:23.4},12,fighterArc,-PI/2,.84),
  mech:station(capacitor('電漿短砲',.4,'autocannon',155,290,49,34,3.2,42),5.6,PI,-1.46,1.14),
  railtank:station(capacitor('電磁軌道砲',2.6,'cannon',202,480,380,28,2,380,{piercing:true}),3.32,PI,-1.46,.94),
  spider:station(capacitor('束縛蛛網',2.4,'webShot',76,224,0,0,8.4,0,{web:true,stun:3.2,engineLock:1.65}),6.4,PI,-1.46,1.13),
  skyfort:station(capacitor('定時轟炸',.625,'rocket',89,540,0,112.2,15.3,1.45,{delay:.5,skyStrike:true}),5.1,PI,-PI/2,0.64),
  ufo2:station(capacitor('重力黑洞彈',4.5,'rocket',225,330,0,106,18,1,{delay:2,gravity:true,pullRadius:9}),5.2,PI,-PI/2,PI/2),
  hovercar:station(mg,5,1.75,-PI/2,.32),
  ufo:station(pulse,4.5,PI,-PI/2,PI/2),
  heli:station(mg,6,2,-PI/2,.22),tandem:station(mg,6,2,-PI/2,.21),
  bizjet:station(mg,6,.74,-PI/2,.22),skycar:station(mg,6,1.75,-PI/2,.32),
  jetpack:station(mg,6,2,-PI/2,0.54),
  tank:station({...cannon,radius:6.5,speed:188,tankShell:true},4.2,PI,-1.46,1.18),apc:station(autocannon,4.9,PI,-1.46,1.18),
  military:station(mg,6,PI,-1.46,1.18),gunship:station(chain,5.6,PI,-PI/2,.28),
  b2:station(mg,5,.74,-PI/2,0.48),
  jet:station(jetCannon,6,fighterArc,-PI/2,.84),stealth:station({...jetCannon,spread:.00045,airStructure:27},6,fighterArc,-PI/2,.84),
  vtol:station({...jetCannon,spread:.0006,airStructure:25.5},6,fighterArc,-PI/2,.84),hoverbike:station(mg,6,1.75,-PI/2,.32)
}
export const fighter=k=>k==='mirage'||k==='jet'||k==='stealth'||k==='vtol'
export const twinPods=kind=>kind==='gunship'||kind==='jetpack'||fighter(kind)
export const seeker={interval:1,clip:8,reload:3,name:'熱追蹤導彈',voice:'rocket',range:360}
export const guided=k=>k==='falcon'||fighter(k)||k==='skycar'||k==='hovercar'||k==='hoverbike'
function guidedRound(speed,travel,details){
  return {...seeker,speed,life:travel/speed,...details}
}
export const fighterMissile=guidedRound(197.064,1104,{radius:5.88,hull:286,crew:49.4,damage:143})
export const lightMissile=guidedRound(97.222,246,{name:'輕型導彈',radius:2,hull:124,crew:28,damage:78})
const coupeMissile=guidedRound(52.778,252)
const bikeMissile=guidedRound(104.4448,312)
const airDefence=guidedRound(159,340,{name:'短程防空導彈',radius:3.2,hull:155,crew:26,damage:92})
export const missileFor=kind=>kind==='falcon'?airDefence:fighter(kind)?fighterMissile:kind==='skycar'?lightMissile:kind==='hovercar'?coupeMissile:bikeMissile
export const saucer=k=>k==='hive'||k==='ufo'||k==='ufo2'
export const gunSeat=v=>['skyfort','gunship','falcon','seawolf','storm'].includes(v?.kind)&&v.seats?.[1]?1:0
export const seekerPrompt='搜尋玩家的載具 左鍵直射'
export const isGunner=(v,p)=>!!(v&&!v.destroyed&&stations[v.kind]&&p.hp&&!p.rideGun&&v.id===p.vehicle&&p.seat===gunSeat(v)&&!v.roll&&!v.returning&&!v.sinking)
export const canMagnify=(v,p)=>!!(v&&p.hp&&v.id===p.vehicle&&!v.destroyed&&!v.sinking&&!p.rideGun&&(v.kind==='kraken'||flies(v.kind)||isGunner(v,p)))
export const missileMode=(kind,coax)=>guided(kind)&&!!coax
export const equipmentKey=kind=>kind==='invert'?null:kind==='kraken'||flies(kind)||stations[kind]?'KeyQ':'KeyE'
export const reloadable=gun=>gun?.clip>1&&gun.reload>0&&!gun.unlimited
export const hasSecondary=kind=>!!auxiliaryGuns[kind]||guided(kind)||['hive','fang','frigate','b2','tank','railtank','spider'].includes(kind)
const lightMG={...mg,name:'同軸輕機槍'}
const venom={name:'腐蝕毒液',clip:3,interval:.6,reload:4,voice:'webShot',speed:83,range:224,damage:11,radius:.15,splashRadius:8.5,venom:true,hullDamage:65,hullTick:32,ticks:5,tickDamage:5}
export const bomb={...magazine,clip:16,interval:.35,name:'機腹航彈',voice:'bombDrop',bomb:true,damage:276,blast:232.5,radius:17.6,impulse:.78}
export const fangRack={...rocket,clip:2,interval:1.3,reload:6,damage:128,blast:62,radius:3.9,range:264}
const flak={...cannonBase,name:'防空機砲',interval:.115,damage:14,splash:6,structure:4,burstRadius:2.2,range:392}
// Clip camera and muzzle rays to the actual airspace. The bottom guard
// lies below every basement, river and underpass in the map.
const {minX,maxX,minZ,maxZ,maxY}=airBounds
export function beamReach(o,d){
  let r=worldDiagonal
  if(d.x)r=min(r,((d.x>0?maxX:minX)-o.x)/d.x)
  if(d.z)r=min(r,((d.z>0?maxZ:minZ)-o.z)/d.z)
  if(d.y)r=min(r,((d.y>0?maxY:rayFloor)-o.y)/d.y)
  return max(0,r)
}
export function forceRange(o,d){
  const limit=beamReach(o,d)
  return Math.min(limit,terrainHit(o,d,limit))
}
const forceCannon=capacitor('原力炮',10,'cannon',0,worldDiagonal,1000,0,0,1000,{forceBeam:true,beamWidth:8.5})
export const gunOf=v=>v.coax&&auxiliaryGuns[v.kind]?auxiliaryGuns[v.kind]:v.coax&&v.kind==='hive'?forceCannon:v.coax&&v.kind==='fang'?fangRack:v.coax&&v.kind==='frigate'?flak:v.coax&&v.kind==='spider'?venom:v.coax&&v.kind==='railtank'?lightMG:v.coax&&v.kind==='b2'?bomb:missileMode(v.kind,v.coax)?missileFor(v.kind):v.coax&&hasSecondary(v.kind)?mg:stations[v.kind]?.gun
export const bombGravity=88.29
export function bombRelease(v,vertical=false){
  if(vertical)return {x:v.x,z:v.z,y:v.y-.18,vx:0,vz:0,vy:-6}
  const s=sin(v.yaw),c=cos(v.yaw),speed=v.speed||0,side=v.lateral||0
  return {x:v.x,z:v.z,y:v.y-.18,vx:s*speed+c*side,vz:c*speed-s*side,vy:-6}
}
// Follow the same ballistic arc as the server, stopping at the first roof or terrain hit.
export function bombImpact(v,poles,vertical=false){
  const b=bombRelease(v,vertical),dt=1/12
  for(let i=0;i<168;i++){
    const vy=b.vy-bombGravity*dt/2,speed=hypot(b.vx,vy,b.vz)
    const d={x:b.vx/speed,y:vy/speed,z:b.vz/speed}
    const {end}=traceScene(null,b,d,speed*dt,[],[],null,poles)
    if(distance(b,end)<speed*dt-1e-6)return end
    Object.assign(b,end)
    b.vy-=bombGravity*dt
  }
  return {x:b.x,y:b.y,z:b.z}
}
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
// Pick the pod from the optical bearing, before correcting for parallax.
// Keep the last feed in the overlap instead of chasing the converged bore.
function chainFeed(v,m,gaze){
  const side=m[0]*gaze.x+m[1]*gaze.y+m[2]*gaze.z
  return abs(side)>.08?(side>0?1:0):v.port||0
}
const mountZ=v=>v.kind==='frigate'&&(v.aftBattery??(cos(v.turret||0)<0))?-9:hardpoints[v.kind][2]
export function sightPivot(v){
  if(v.kind!=='salvo'&&v.kind!=='fang'&&!twinPods(v.kind))return stationPose(v,basis(v),false).pivot
  const [x,y,z]=hardpoints[v.kind]
  return offset(v,transform(basis(v),twinPods(v.kind)?0:x,y,z),1)
}
function stationPose(v,m,coax=v.kind==='tank'&&v.coax){
  const [x,base]=coax?auxiliary:hardpoints[v.kind]
  const pin=hingeReach(v.kind,v.elevation)
  const y=v.kind==='frigate'&&mountZ(v)<0?sternPivot:base+(v.kind==='tank'?ringHeight:pedestalLift(v))
  const yaw=v.turret||0,el=v.elevation||0
  const z=mountZ(v),port=v.port||0
  let mount
  if(v.kind==='salvo'){
    // Match the four columns and three rows of the rotating launcher.
    const u=(port%4-1.5)*.49,h=(Math.floor(port/4)-1)*.526
    mount=transform(m,u*cos(yaw)-h*sin(el)*sin(yaw),y+h*cos(el),z-u*sin(yaw)-h*sin(el)*cos(yaw))
  }else if(twinPods(v.kind)){
    mount=transform(m,x*chainSide(v),y,z)
  }else if(v.kind==='fang'||v.kind==='falcon'||v.kind==='voidwalker'){
    const gap=v.kind==='falcon'?.19:v.kind==='voidwalker'?.4485:fangPort
    const side=port?gap:-gap
    mount=transform(m,side*cos(yaw),y,z-side*sin(yaw))
  }
  else mount=coax?transform(m,x*cos(yaw),y,-x*sin(yaw)):transform(m,x,y,z)
  const pivot=offset(spiderOrigin(v),mount,1)

  const joint=offset(pivot,transform(m,sin(yaw),0,cos(yaw)),pin)
  const dir=transform(m,sin(yaw)*cos(el),sin(el),cos(yaw)*cos(el))
  return {pivot,joint,dir,coax,muzzle:offset(joint,dir,boreLength(v,coax))}
}
export const gunPose=v=>stationPose(v,basis(v))

// Rebase the visual origin onto the rendered chassis. Never mutate a network
// event or move its authoritative impact. An old shot after a teleport or a
// reversal must not draw a line back through the current vehicle.
export function displayedBore(body,event){
  if(!body?.hp||!stations[body.kind]||event.escort||event.voice==='bombDrop'||event.forceBeam)return
  const v=event.port!=null&&event.port!==body.port?{...body,port:event.port}:body
  const pose=gunPose(v),m=pose.muzzle,d=pose.dir
  if((event.x-m.x)**2+(event.y-m.y)**2+(event.z-m.z)**2>225)return
  if(event.tx!=null){
    const x=event.tx-event.x,y=event.ty-event.y,z=event.tz-event.z
    if(d.x*x+d.y*y+d.z*z<.86*hypot(x,y,z))return
    if(!event.projectile&&d.x*(event.tx-m.x)+d.y*(event.ty-m.y)+d.z*(event.tz-m.z)<=0)return
  }
  return pose
}

// A steep downward shot on a banked jet needs more local yaw to
// stay under the nose. Keep its level forward firing cone unchanged.
function traverseArc(kind,pitch){
  const {arc}=stations[kind]
  return fighter(kind)?min(PI/2,arc+.55*clamp((-pitch-.78)/.35,0,1)):arc
}

// The local vehicle is predicted ahead of the interpolated traffic. Re-express
// the latest confirmed bore in that attitude instead of turning it twice.
export function stabilizeSight(body,source){
  if(!source||body===source||body.id!==source.id||body.kind!==source.kind||
    source.destroyed||source.roll||gunSeat(body)!==gunSeat(source)||body.seats?.[gunSeat(body)]!==source.seats?.[gunSeat(source)]||
    !!body.coax!==!!source.coax||!stations[body.kind]||!Number.isFinite(source.turret)||!Number.isFinite(source.elevation))return
  // poseTrack reuses its display object until the next packet.
  body.limited=source.limited
  body.trackError=source.trackError
  body.extension=source.extension
  body.port=source.port
  body.aftBattery=source.aftBattery
  const {low,high}=stations[body.kind]
  const local=angles(basis(body),gunPose(source).dir)
  const arc=traverseArc(body.kind,local.pitch)
  body.turret=clamp(local.yaw,-arc,arc)
  body.elevation=clamp(local.pitch,low,high)
  return true
}
export const direction=(yaw,pitch)=>({x:sin(yaw)*cos(pitch),y:sin(pitch),z:cos(yaw)*cos(pitch)})
// Near cover is checked twice. A sight line can clear a parapet while the
// physical tube is still behind it. Never accept a muzzle sent over the wire.
export function barrelClearance(v,pose,bodies,poles){
  const {pivot,joint,dir}=pose
  const pin=hingeReach(v.kind,v.elevation)
  const tube=(pose.coax?auxiliary:hardpoints[v.kind])[4]
  const length=v.kind==='hive'?carrierReach(v.elevation||0):tube
  const radius=v.kind==='tank'&&!pose.coax?.115:.05
  const reach=(o,d,r)=>{
    const hit=traceScene(null,o,d,r+radius,bodies,[],null,poles)
    return min(traceWall(o,d,radius),distance(o,hit.end)-radius)
  }
  if(twinPods(v.kind)){
    const span=hardpoints[v.kind][0],axis=transform(basis(v),chainSide(v),0,0)
    if(reach(offset(pivot,axis,-span),axis,span)<span-1e-6)return 0
  }
  if(!pose.coax&&hardpoints[v.kind][2]){
    const z=mountZ(v),span=abs(z)
    const axis=transform(basis(v),0,0,Math.sign(z))
    // A protruding mount cannot reach past a wall or a moving obstruction.
    if(reach(offset(pivot,axis,-span),axis,span)<span-1e-6)return 0
  }
  if(pin&&reach(pivot,{x:(joint.x-pivot.x)/pin,y:(joint.y-pivot.y)/pin,z:(joint.z-pivot.z)/pin},pin)<pin-1e-6)return 0
  const space=reach(joint,dir,length)
  return space>=length-1e-6?1:clamp(space/length,0,1)
}
function servo(delta,rate,cap,dt,response){
  const accel=cap*20*(1+response)
  const desired=Math.sign(delta)*min(cap,sqrt(2*accel*abs(delta)),abs(delta)*(25+2.5*response))
  const next=clamp(desired,rate-accel*dt,rate+accel*dt)
  return abs(next*dt)>=abs(delta)&&delta*next>0?delta/dt:next
}
// Direct mounts slew to the requested bearing within their mechanical stops.
const directMount=v=>v.kind==='salvo'||fighter(v.kind)&&!v.coax
function servoStep(v,control,motor,dt,prior,arc,yaw,pitch,goal,airborne,rate,low,high){
  const boom=airborne&&hardpoints[v.kind][3]?clamp((-goal.pitch-.65)/.55,0,1):0
  const dy=arc===PI?wrap(yaw-prior.yaw):yaw-prior.yaw
  // At 30 Hz halve the previous residual (1/6 to 1/12 for level shots).
  // Straight strafing retains the extra lag for downward shots.
  const motion=clamp(hypot(v.speed||0,v.lateral||0,v.vy||0)/22,0,1)
  const tracking=1-motion*clamp(-control.pitch/.28,0,1)
  // On long rotating arms a small yaw error also moves the muzzle sideways.
  // Tighten fine tracking for downward shots.
  const turn=airborne&&v.grounded?0:motion*clamp(abs(v.spin||0),0,1)
  // Road mounts also swing the muzzle around a long trunnion. Keep
  // extra depression compensation local to fine corrections in a bend.
  // At steering reversal yaw speed crosses zero before suspension settles.
  const bend=airborne?turn*.5:clamp(max(turn*3,motion*abs(v.steer||0)*1.7),0,1)*(.65+.24*clamp(-goal.pitch,0,1))
  const fastJet=fighter(v.kind)&&!v.grounded?clamp(((v.speed||0)-40)/55,0,1):0
  const response=tracking+(2-tracking)*max(boom*.85,bend,fastJet*.89)
  // Near vertical, the same world correction requires faster local pan.
  const panRate=rate*(1+boom*clamp((-goal.pitch-1.2)/.25,0,1)*clamp((.8-abs(dy))/.4,0,1))
  motor.pan=servo(dy,motor.pan||0,panRate,dt,response)
  const next=prior.yaw+motor.pan*dt
  v.turret=arc===PI?wrap(next):clamp(next,-arc,arc)
  motor.tilt=servo(pitch-prior.pitch,motor.tilt||0,rate*.66,dt,response)
  v.elevation=clamp(prior.pitch+motor.tilt*dt,low,high)
}
export function traverse(v,control,motor,dt,bodies,poles){
  const {rate,low,high}=stations[v.kind],m=basis(v)
  const target=direction(control.yaw,control.pitch)
  const goal=angles(m,target)
  // The saucers steer the emitter electrically, without servo lag. For a
  // near vertical shot the rotating arm can aim back beneath its own hinge.
  if(saucer(v.kind)){
    const inward=control.inward
    v.turret=inward?wrap(goal.yaw+PI):goal.yaw
    v.elevation=inward?(goal.pitch<0?-PI:PI)-goal.pitch:goal.pitch
    v.trackError=0;v.limited=false
    const pose=stationPose(v,m)
    motor.axis=pose.dir
    v.extension=gunOf(v).forceBeam?1:barrelClearance(v,pose,bodies,poles)
    pose.muzzle=offset(pose.joint,pose.dir,boreLength(v))
    return pose
  }
  // Compensate hull yaw and suspension before applying servo limits.
  const prior=motor.axis?angles(m,motor.axis):{yaw:v.turret||0,pitch:v.elevation||0}
  if(twinPods(v.kind)){
    const feed=chainFeed(v,m,control.optical||target)
    // The pods have separate bores. Transfer fine aim within one frame's
    // slew budget without carrying over the old pod's parallax error.
    if(feed!==(v.port||0)&&motor.axis&&
      motor.axis.x*target.x+motor.axis.y*target.y+motor.axis.z*target.z>cos(rate*dt)){
      prior.yaw=goal.yaw
      prior.pitch=goal.pitch
      motor.pan=motor.tilt=0
    }
    v.port=feed
  }
  const arc=traverseArc(v.kind,goal.pitch)
  const yaw=clamp(goal.yaw,-arc,arc)
  const airborne=flies(v.kind)
  const pitch=clamp(goal.pitch,low,high)
  if(directMount(v)){
    motor.pan=motor.tilt=0
    v.turret=yaw
    v.elevation=pitch
  }else{
    servoStep(v,control,motor,dt,prior,arc,yaw,pitch,goal,airborne,rate,low,high)
  }
  // Hand over on the actual bearing, not the mouse bearing. Otherwise
  // a fast pan can fire the stern gun forward through the superstructure.
  if(v.kind==='frigate'){
    const facing=cos(v.turret)
    const gaze=control.optical
    const bearing=cos((gaze?atan2(gaze.x,gaze.z):control.yaw)-v.yaw)
    if(abs(facing)<.42)v.aftBattery=bearing<(v.aftBattery?.08:-.08)
    else v.aftBattery=facing<0
  }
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

// Keep client prediction within the server's camera correction limits.
// A steep chase view may need a large correction toward the horizon.
export function validSightOffset(pitch,a,b){
  const shallow=pitch<-.7&&b>0&&b<=-pitch
  return Number.isFinite(a)&&Number.isFinite(b)&&abs(a)<.65&&(abs(b)<.7||shallow)
}

export function aimFromSight(v,camera,optical,bodies,actors,poles,elapsed=0){
  let pose=gunPose(v)
  const wing=twinPods(v.kind)?basis(v):null
  const side=wing?(chainFeed(v,wing,optical)?1:-1):0
  // Solve for the next pod, but leave the real muzzle in charge of cover.
  const o=wing?offset(pose.pivot,transform(wing,1,0,0),hardpoints[v.kind][0]*(side-chainSide(v))):pose.pivot
  const start=offset(camera,optical,max(0,(o.x-camera.x)*optical.x+(o.y-camera.y)*optical.y+(o.z-camera.z)*optical.z))
  const gun=gunOf(v),range=gun.range??defaultGunRange
  // Even against empty sky the dot represents the projectile at its maximum
  // range from the muzzle. Keep the near portion of the sight ray for cover.
  const dx=pose.muzzle.x-start.x,dy=pose.muzzle.y-start.y,dz=pose.muzzle.z-start.z
  const travel=dx*optical.x+dy*optical.y+dz*optical.z
  const reach=gun.forceBeam?beamReach(start,optical):travel+sqrt(max(0,range*range-(dx*dx+dy*dy+dz*dz-travel*travel)))
  const centre=gun.forceBeam?{end:offset(start,optical,forceRange(start,optical))}:traceScene(null,start,optical,reach,bodies,actors,null,poles)
  const {end}=centre
  const x=end.x-o.x,z=end.z-o.z
  const pin=(pose.coax?auxiliary:hardpoints[v.kind])[3]
  let yaw=atan2(x,z),pitch=atan2(end.y-o.y,hypot(x,z)-pin),inward=false
  if(wing){
    // At very short range the convergence angle could demand the opposite
    // pod on every frame. Stay inside the shared sector and show the real hit.
    const m=wing
    const dx=end.x-o.x,dy=end.y-o.y,dz=end.z-o.z
    const transverse=m[0]*dx+m[1]*dy+m[2]*dz
    const along=hypot(m[3]*dx+m[4]*dy+m[5]*dz,m[6]*dx+m[7]*dy+m[8]*dz)
    if(transverse*side<-.16*along&&transverse*side>=-hardpoints[v.kind][0]){
      const shift=-side*.16*along-transverse
      yaw=atan2(dx+m[0]*shift,dz+m[2]*shift)
      pitch=atan2(dy+m[1]*shift,hypot(dx+m[0]*shift,dz+m[2]*shift))
    }
  }
  if(pin){
    // The offset of the rotating arm is horizontal in hull space, even in a bank.
    const m=basis(v),side=pose.coax?auxiliary[0]:0
    // The coax pivot rotates with the tank turret. Solve the lateral
    // offset at the requested yaw instead of using last frame's pivot.
    const centre=side?offset(o,transform(m,cos(v.turret||0),0,-sin(v.turret||0)),-side):o
    const local=angles(m,{x:end.x-centre.x,y:end.y-centre.y,z:end.z-centre.z})
    const reach=distance(centre,end),horizontal=cos(local.pitch)*reach
    const forward=side?sqrt(max(0,horizontal*horizontal-side*side)):horizontal
    inward=saucer(v.kind)&&forward<pin
    const rise=sin(local.pitch)*reach
    let tilt=atan2(rise,inward?forward-pin:max(0,forward-pin))
    const folded=hingeReach(v.kind)
    if(folded!==pin){
      // The hinge slides as the tube lowers. Solve for a consistent
      // hinge/angle pair rather than inheriting the previous frame's aim.
      const shallow=atan2(rise,max(0,forward-folded))
      if(shallow>=-.19)tilt=shallow
      else if(tilt>-.53){
        let lo=tilt,hi=shallow
        for(let i=0;i<13;i++){
          const mid=(lo+hi)/2
          if(rise<Math.tan(mid)*(forward-hingeReach(v.kind,mid)))hi=mid
          else lo=mid
        }
        tilt=(lo+hi)/2
      }
    }
    const d=direction(local.yaw-atan2(side,forward),tilt),world=transform(m,d.x,d.y,d.z)
    yaw=atan2(world.x,world.z)
    pitch=atan2(world.y,hypot(world.x,world.z))
  }
  // Bridge at most one simulation tick between snapshots on the local
  // display copy. Keep large slews, blocked guns and limits authoritative.
  const direct=directMount(v)
  if(direct||saucer(v.kind)){
    // Each tube rotates around the rack centre. Converge the active tube
    // on the camera ray, including after a fast pan or a change of port.
    if(v.kind==='salvo'){
      const m=basis(v)
      for(let pass=0;pass<3;pass++){
        const a=angles(m,direction(yaw,pitch))
        const q=stationPose({...v,turret:a.yaw,elevation:a.pitch},m).pivot
        yaw=atan2(end.x-q.x,end.z-q.z)
        pitch=atan2(end.y-q.y,hypot(end.x-q.x,end.z-q.z))
      }
    }
    const near=bodies.filter(b=>abs(b.x-v.x)<22&&abs(b.z-v.z)<22)
    pose=traverse(v,{yaw,pitch,inward,optical},{},1/30,near,poles)
  }else if(elapsed>0&&elapsed<.12&&(!flies(v.kind)||!v.grounded)&&!v.limited&&v.extension===1){
    const d=direction(yaw,pitch),a=pose.dir
    const cameraPitch=Math.asin(clamp(optical.y,-1,1))
    if(a.x*d.x+a.y*d.y+a.z*d.z>.995&&abs(pitch)<=1.5&&
      validSightOffset(cameraPitch,wrap(yaw-atan2(optical.x,optical.z)),pitch-cameraPitch)){
      const near=bodies.filter(b=>abs(b.x-v.x)<22&&abs(b.z-v.z)<22)
      pose=traverse(v,{yaw,pitch,optical},{axis:a},min(1/30,elapsed),near,poles)
    }
  }
  const shotRange=gun.forceBeam?beamReach(pose.muzzle,pose.dir):range
  const hit=gun.forceBeam?{end:offset(pose.muzzle,pose.dir,forceRange(pose.muzzle,pose.dir))}:traceScene(null,pose.muzzle,pose.dir,shotRange,bodies,actors,null,poles)
  // The same hull can intercept the converging ray on an adjacent armour
  // plate. Keep the designation on the acquired target, but expose the real
  // first contact separately and never conceal intervening cover.
  const acquired=(direct||saucer(v.kind))&&centre.target&&centre.target===hit.target
  const empty=(direct||saucer(v.kind))&&!hit.target&&!centre.target&&distance(start,end)>=reach-1e-5&&distance(pose.muzzle,hit.end)>=shotRange-1e-5
  const obstructed=(direct||flies(v.kind))&&(!hit.target||direct&&hit.target!==centre.target)&&distance(pose.muzzle,hit.end)+1<distance(pose.muzzle,end)
  const centred=!v.limited&&(direct&&!obstructed||acquired||empty)
  return {yaw,pitch,inward,end,obstructed,impact:hit.end,designation:centred?end:hit.end,pose}
}
