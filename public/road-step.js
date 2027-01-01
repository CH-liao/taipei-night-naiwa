import {finishes} from './contact-material.js'
import {walkerImpulse,walkerReach} from './walker-contact.js'
import {nearbyPoles,ground,breakawayPost} from './map.js'
import {roadSpecs,craftSpecs,vehicleContact,bodyRadius,carTop,moveBody} from './rules.js'
import {nearbyProps,streetProps,propResponse,wheelHeight} from './roadside.js'
import {chassis,velocity,blockedByWall,carsTouch} from './driving.js'
import {trailerBody} from './utility-kinematics.js'
import {roadSurface,roadHeight,traction} from './powertrain.js'
import {inStuntPark,jumpGravity} from './stunts.js'

const {abs,atan2,cos,sin,hypot,max,min,ceil,sqrt}=Math
const wrap=a=>atan2(sin(a),cos(a))
const trailer={...roadSpecs.semi,...roadSpecs.semi.trailer}

// Run on the position being integrated, including unacknowledged commands.
// Forward grade follows the road even on east-west ramps and below grade.
export function roadConditions(v,rain){
  v.surface=roadSurface(v,rain)
  const c=chassis[v.kind],spec=roadSpecs[v.kind]
  // Transient contacts live in the prediction branch, never the save or wire.
  if(v._&&c&&spec?.axles&&!spec.noTyres&&!v.lift&&v.surface!=='water'){
    const a=sin(v.yaw),b=cos(v.yaw)
    let sum=0,side=0,front=0,count=0,loadSum=0,weighted=0,resistance=0
    const patches=v._.patches??=[]
    const transfer=(v.accel||0)*c.height/(9.81*c.base)
    const frontLoad=max(.18,min(.82,c.front-transfer))
    const turn=(v.spin||0)*(v.speed||0)*c.height/9.81
    for(let i=0;i<spec.axles.length;i++){
      const [x,,z]=spec.axles[i]
      const X=v.x+b*x+a*z,Z=v.z-a*x+b*z
      const surface=roadSurface(v,rain,X,Z)
      const travel=(v._.links?.[i]?.offset||0)-wheelHeight(X,Z,v.y)
      const droop=spec.axles[i][1]*.33
      const contact=max(0,min(1,1-travel/max(.07,droop)))
      const f=finishes[surface],patch=patches[i]??={}
      const lateral=(v.lateral||0)+(v.spin||0)*z-(z>0?(v.steer||0)*(v.speed||0)*.21:0)
      const load=contact*(v.struts&(1<<i)?.79:1)*(z>0?frontLoad:1-frontLoad)*max(.31,min(1.69,1-(x?turn/(2*x):0)))
      const slip=min(1,abs(lateral)/max(3,abs(v.speed||0)))
      const pressure=v.pressure?.[i]??1
      const mu=traction(v,c,surface)*(.61+.39*pressure)*(1-slip*(1-f.slide/f.staticGrip))
      patch.contact=contact
      patch.load=load
      patch.speed=(v.speed||0)-(v.spin||0)*x
      patch.pressure=pressure
      patch.surface=surface
      patch.slip=slip
      patch.grip=mu
      patch.brake=load*mu
      loadSum+=load
      weighted+=patch.brake
      resistance+=load*(f.drag+.38*(1-pressure))
      if(z>0){front+=mu;count++}
      if(x)side+=Math.sign(x)*mu*contact
      sum+=mu
    }
    const n=spec.axles.length
    v._.grip=loadSum?weighted/loadSum:0
    v._.resistance=loadSum?resistance/loadSum:0
    v._.frontBias=count&&count<n?front/count-(sum-front)/(n-count):0
    v._.split=n?side/n:0
  }else if(v._){v._.resistance=v._.grip=0;v._.patches=undefined}
  const old=v.y-(v.lift||0)-(v.spring||0)
  const base=ground(v.x,v.z,old)
  if(v._&&(v.kind==='mech'||v.kind==='spider')){
    const spider=v.kind==='spider',reach=spider?2.58:.98
    const a=sin(v.yaw),b=cos(v.yaw),count=spider?4:1
    let total=0,roll=0
    if(!v.cling)for(let j=0;j<count*2;j++){
      const side=j%2?1:-1,x=side*reach,z=spider?(Math.floor(j/2)-1.5)*1.6:0
      const y=ground(v.x+x*b+z*a,v.z-x*a+z*b,base)-base
      if(abs(y)>.67)continue
      total++
      roll+=side*y
    }
    v._.support=v.cling?1:total/(2*count)
    v._.bank=roll/(2*reach*count)
  }
  const rise=ground(v.x+sin(v.yaw),v.z+cos(v.yaw),base)-base
  v.grade=abs(rise)>(v.kind==='mammoth'?.62:.34)||v.surface==='water'?0:rise
}

// Sweep the corners as well as the centre. In a zero-speed differential
// turn the distance moved by the outside corner is the only motion.
export function roadSweep(v,old,dt,integrate=true){
  const arc=wrap(v.yaw-old.yaw)
  const coupled=v.kind==='semi'&&!v.mode
  const link=coupled?(v.hitch||0)-(old.hitch||0):0
  // Integrate the mean longitudinal velocity exactly once, including
  // throttle release. AI traffic and abandoned cars have their own drag.
  const roll=integrate?-(v.accel||0)*dt*.5:0
  const travel=hypot(v.speed+roll,v.lateral)*dt
  const radial=abs(arc)*roadSpecs[v.kind].radius+(coupled?abs(link+arc)*7.6:0)
  const steps=ceil((travel+radial)/.32)
  return {steps,arc,link,roll,speed:v.speed}
}

export function roadSample(v,old,sweep,index,dt,vel){
  const safe=index?{x:v.x,y:v.y,z:v.z,yaw:v.yaw}:old
  if(v.kind==='semi'&&index)safe.hitch=v.hitch
  const f=(index+1)/sweep.steps
  v.yaw=wrap(old.yaw+sweep.arc*f)
  if(sweep.link)v.hitch=(old.hitch||0)+sweep.link*f
  const roll=sweep.speed===v.speed?sweep.roll:0
  v.x+=(roll?vel.x+sin(v.yaw)*roll:vel.x)*dt/sweep.steps
  v.z+=(roll?vel.z+cos(v.yaw)*roll:vel.z)*dt/sweep.steps
  v.y=roadHeight(v,safe.y)
  // Test the flying chassis at its swept height. The final suspension
  // and roadJump pass still use the contact surface for touchdown.
  if(v.lift>0&&inStuntPark(old.x,old.z)){
    const time=f*dt
    v.y=max(v.y,old.y+time*(v.liftSpeed-jumpGravity*time*.5))
  }
  return safe
}

export function trailerObstruction(v,bodies){
  if(v.kind!=='semi'||v.mode)return false
  const box=trailerBody(v)
  return !!(blockedByWall(box,trailer)||bodies.some(o=>o.id!==v.id&&carsTouch(box,o)))
}

// No world writes here. A probe cannot break a post. Live simulation and
// prediction issue the same impulse but register the fall independently.
// Start moving on the impact frame, including the part of the step
// between first contact and detection. This is shared with local prediction.
export function postFall(vel,speed){
  const spin=min(16,2.9+speed*.43)
  return {fallYaw:atan2(vel.x,vel.z),tilt:min(.48,spin/40),spin}
}
export function postImpact(v,changes,onFall,hit){
  const aircraft=craftSpecs[v.kind],body=aircraft??roadSpecs[v.kind]
  const r=body.radius+.2
  for(const pole of hit?[breakawayPost(hit.signal)]:nearbyPoles(v.x,v.z,r>7?r:0)){
    if(changes?.has(pole.id)||v._?.fallen?.has(pole.id))continue
    const lamp=pole.kind==='lamp',signal=pole.kind==='signal'
    if(v.y>=pole.y+(signal?5.04:lamp?5.6:7)||v.y+body.height<=pole.y)continue
    if(!hit){
      const push=vehicleContact(v,pole,lamp?.16:.2)
      if(!push)continue
      const depth=hypot(push.x,push.z)
      hit={nx:-push.x/depth,nz:-push.z/depth,depth}
    }
    const {nx,nz,depth}=hit
    if(!onFall)return {nx,nz,depth}
    const vel=velocity(v)
    vel.x+=(v.spin||0)*(pole.z-v.z)
    vel.z-=(v.spin||0)*(pole.x-v.x)
    const speed=-(vel.x*nx+vel.z*nz)
    const mass=(aircraft??chassis[v.kind]).mass
    const energy=.5*mass*max(0,speed)**2
    const resistance=signal?12000:lamp?16000:42000
    // A tracked chassis can push through a thin post from a standstill.
    // Resting contact or parallel travel alone cannot knock it down.
    const tracked=v.kind==='tank'||v.kind==='railtank'||v.kind==='mech'
    const disc=v.kind==='ufo'||v.kind==='ufo2'||v.kind==='hive'
    const pushSpeed=tracked&&(lamp||signal)?.04:
      (lamp||signal?1:1.85)*sqrt(1500/mass)*(disc?.95:mass>=5000?1.25:3.2)
    const crush=mass>=750&&speed>pushSpeed&&energy<resistance
    if(!crush&&energy<resistance)return {nx,nz,depth}
    const retained=crush?.97:sqrt(max(.25,1-resistance/energy))
    v.speed*=retained
    v.lateral*=retained
    onFall(v,pole,vel,speed)
    hit=null
    if(!v.hp)return
  }
}

// Prediction samples the latest actors and debris but only modifies the
// private chassis. The room owns every fall, movement, hit and respawn.
// Build this shortlist once per received packet, not per swept corner.
const propsById=new Map(streetProps.map(p=>[p.id,p]))
export function streetSample(v,actors,debris,now){
  const reach=15+max(12,hypot(v.speed,v.lateral||0))*.9
  const nearby=o=>abs(o.x-v.x)<reach&&abs(o.z-v.z)<reach
  const walkers=actors?.filter(a=>!a.vehicle&&a.hp&&nearby(a))
  const displaced=Array.isArray(debris)?new Map(debris.map(o=>[o.id,o])):debris
  let fallen
  if(displaced?.size)for(const o of displaced.values()){
    if(!o.crushed&&o.tilt>=1.5&&o.y<=.42&&nearby(o)){
      fallen??=[]
      fallen.push(o)
    }
  }
  return {walkers,displaced,fallen,now}
}

function remember(m,id){
  m.contacts??=new Map()
  m.contacts.set(id,m.scene.now+500)
}

export function updateStreet(v,scene){
  const m=v._
  m.scene=scene
  if(!m.contacts)return
  for(const [id,expires] of m.contacts)if(scene.now>expires)m.contacts.delete(id)
}

// Tune each object's retained speed against a 1.5 t saloon. Scale the
// effective mass for a grazing hit and share the response with prediction.
export function propImpact(v,prop,vel,speed){
  const response=propResponse[prop.kind]
  const mass=chassis[v.kind]?.mass??1500
  const x=prop.x-v.x,z=prop.z-v.z
  const offset=(x*vel.z-z*vel.x)/speed
  const side=max(-1,min(1,offset/(roadSpecs[v.kind].w*.5+prop.radius)))
  const resistance=1500*(1/response.retained-1)*(1-.41*side*side)
  const retained=max(.79,mass/(mass+resistance))
  const impulse=min(response.max,speed*response.gain*retained/response.retained)
  v.speed*=retained
  v.lateral*=retained
  v._.kick=response.kick*min(1,speed/4)*min(1.3,sqrt(1500/mass))
  return {impulse,yaw:atan2(vel.x,vel.z)+side*.36}
}
function propStep(v,vel){
  const m=v._,{fallen,displaced}=m.scene
  if(abs(v.y)>.45)return
  const props=nearbyProps(v)
  if(!props&&!fallen)return
  const speed=hypot(vel.x,vel.z)
  if(speed<.55)return
  if(fallen&&speed>1.5)for(const o of fallen){
    const prop=propsById.get(o.id)
    if(!prop||abs(o.x-v.x)>4||abs(o.z-v.z)>4||m.contacts?.has(prop))continue
    const r=prop.radius
    const dx=o.x-v.x+sin(o.yaw)*r,dz=o.z-v.z+cos(o.yaw)*r
    const x=dx*cos(v.yaw)-dz*sin(v.yaw),z=dx*sin(v.yaw)+dz*cos(v.yaw)
    if(!roadSpecs[v.kind].axles.some(([u,,w,t])=>abs(x-u)<r+t/2&&abs(z-w)<r+.21))continue
    m.kick=(r+.04)*min(1,speed/6)
    v.speed*=.985
    remember(m,prop)
  }
  if(!props)return
  for(const prop of props){
    if(displaced?.has(prop.id)||m.contacts?.has(prop.id)||!vehicleContact(v,prop,prop.radius))continue
    propImpact(v,prop,vel,speed)
    remember(m,prop.id)
  }
}

export function streetResponse(v,vel,poles){
  const m=v._
  if(!m.scene)return true
  propStep(v,vel)
  const actors=m.scene.walkers
  if(!actors?.length)return true
  for(const a of actors){
    if(a.transfer?.id===v.id||a.dragged?.id===v.id||a.waitingSpawn||
      abs(a.x-v.x)>walkerReach(v)||abs(a.z-v.z)>walkerReach(v))continue
    if(a.role?a.y>=v.y+roadSpecs[v.kind].height||a.y+1.7<=v.y:abs(a.y-v.y)>1.65)continue
    const r=bodyRadius(a),push=vehicleContact(v,a,r)
    if(!push)continue
    if(!a.role&&a.y>v.y+.25){
      const top=carTop(v,a.x,a.z,r)
      if(Number.isFinite(top)&&a.y>=top-.02)continue
    }
    if(a.role){
      const depth=hypot(push.x,push.z),nx=push.x/depth,nz=push.z/depth
      if(!a.hit&&!m.contacts?.has(a.id)){
        walkerImpulse(v,a,nx,nz)
        remember(m,a.id)
      }
      const probe={x:a.x,y:a.y,z:a.z,swimming:a.swimming,parachute:a.parachute}
      if(!moveBody(probe,nx*(depth+.003),nz*(depth+.003),r,1.7,poles)||vehicleContact(v,probe,r))return false
      continue
    }
    if(!a.hit&&!m.contacts?.has(a.id)&&hypot(v.speed,v.lateral)>3){
      v.speed*=.8
      v.lateral*=.8
      remember(m,a.id)
    }
    // Match the jam test without moving a person in the received snapshot.
    const probe={x:a.x,y:a.y,z:a.z,swimming:a.swimming,parachute:a.parachute}
    if(!moveBody(probe,push.x,push.z,r,1.75,poles))return false
  }
  return true
}
