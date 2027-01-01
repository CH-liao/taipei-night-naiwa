import {swell} from './swell.js'
import {seabed} from './abyss.js'
import {fighter} from './gunnery.js'
import {depthMargin} from './world-coast.js'
// 120 Hz controls used on both sides of the wire. Do not store state in
// closures: every actuator must be recoverable from an acknowledged snapshot.
import { ground, water } from './map.js'
import { newCraft } from './fleet-craft-data.js'
import { craftSpecs } from './rules.js'

const {sin,cos,atan2,hypot,abs,min,max,exp,PI}=Math
const clamp=(v,a=0,b=1)=>min(b,max(a,v))
const slew=(v,target,step)=>v+clamp(target-v,-step,step)
function damp(v,target,rate,h){
  const next=target+(v-target)*exp(-rate*h)
  return abs(next-target)<1e-4?target:next
}
const river=water[0]
const idle={}
// Boost changes forward thrust on the first substep, even below cruising
// speed. Do not accelerate the return to cruise, reverse or docking brakes.
export function forwardThrust(i,speed,target,drive){
  return (i.sprint||i.flight)&&i.z>0&&speed>=0&&speed<target?drive*(1+(i.flight&&i.sprint?.72:.32)*min(1,i.z)):drive
}
// Local launch, zero-power drag, reverse/brake deceleration, yaw rate,
// altitude rate, vertical response, roll gain and lateral compliance.
export const initialTrim={
  hovercar:[19,12,28,1.84,9],skyfort:[14,10,20,1.42,10],ufo2:[24.3,18.9,29.7,2.05,32.4],ufo:[22.95,20.25,27,2.02,29.7],heli:[16,10,18,1.6,10],jet:[18,1.6,18,1.27,30],boat:[16,5,28,1.9,0],hoverbike:[27,14,28,2.52,13]
}
const trim={
  lumen:[25,4.9,21,2.83,0,28,.31,.17],
  invert:[27,15,31,2.72,21,41,.17,.055],
  kraken:[18.51852,12,31.25,2.373648,32,27,.14,.12],
  voidwalker:[30.8642,24,50,2.8,32,90,.17,.035],
  seawolf:[16.4,4.8,21,1.67,0,0,.148,.154],
  frigate:[6.8,1.12,7.7,.74,0,0,.049,.21],
  hive:[11,8,16,1.55,22,38,.09,.36],
  mirage:[15.8,1.93,19,1.96,42,63,.71,.097],
  b2:[12.5,1.8,14,1.34,15,19,.53,.036],
  stealth:[15.6,2.15,15,1.08,32,44,.66,.045],
  bizjet:[8.7,1.55,8.8,.74,10,9,.51,.034],
  gunship:[11.1,6,14,1.86,8.5,15,.157,.078],
  tandem:[7.3,3.9,9,.83,6.5,11,.17,.132],
  vtol:[19,2.6,17,1.78,24,46,.33,.078],
  skycar:[26,4.7,29,2.35,13,24,.28,.063],
  jetpack:[16.5,10,14,2.67,12,28,.30,.125],
  maglev:[23.5,4.5,15,2.56,0,27,.29,.19],
  jetski:[27,7,26,3.25,0,0,.21,.165],
  yacht:[4.1,.85,4.8,.83,0,0,.071,.235],
  catamaran:[23.4,5.8,24,1.95,0,0,.105,.182],
  sub:[7.6,3.4,9,1.38,3.8,5.1,.084,.091]
}
// The workshop's three levels and two independent performance options
// produce only twelve sets per model. Reuse those immutable values during
// substeps and reconciliation. Hover height, landing limits and stall
// thresholds stay tied to geometry and wing loading.
const tunes=new Map()
export function craftTune(v){
  const {kind,mod,kit}=v
  if(!Object.hasOwn(craftSpecs,kind))return null
  let options=tunes.get(kind)
  if(!options)tunes.set(kind,options=[])
  const level=mod===1||mod===2?mod:0,engine=kit&2048,retarder=kit&8192
  const slot=level+(engine?3:0)+(retarder?6:0)
  if(!options[slot]){
    const [drive,coast,brake,yawRate,climb,thrust,roll,slip]=trim[kind]??initialTrim[kind]
    const brakes=(1+.06*level)*(retarder?1.067:1)
    const engineTune=base=>base*(1+.07*level)*(engine?1.055:1)
    options[slot]=Object.freeze({
      speed:craftSpecs[kind].speed*(1+.04*level)*(engine?1.025:1),
      drive:engineTune(drive),
      ...(runwayDrive[kind]&&{runway:engineTune(runwayDrive[kind])}),
      ...(kind==='skycar'&&{roadDrive:engineTune(18.8),roadYaw:1.85*(1+.03*level)}),
      coast:coast*brakes,brake:brake*brakes,yawRate:yawRate*(1+.03*level),
      climb,thrust,roll,slip
    })
  }
  return options[slot]
}
// The skycar's road gearing is measured with its wings stowed. Use the
// tuned sustained speed, excluding temporary sprint and nitro multipliers.
const foldedRatio=.54
// km/h. A partial nacelle transition or firing limit changes the cruise speed,
// but the pilot still gets the full boost increment in that configuration.
const nitroTop={voidwalker:442,heli:260,jet:510,mirage:607,stealth:614,gunship:313.5,jetpack:200,hive:230}
const minimumBoost=80/3.6
export function boostedLimit(v,active=v.boost>0){
  const cruise=specialAirLimit(v),k=v.kind
  if(cruise===Infinity)return cruise
  const peak=k==='vtol'||k==='hoverbike'?cruise+minimumBoost:nitroTop[k]?nitroTop[k]/3.6:2*cruise
  return cruise+(peak-cruise)*(active?1:clamp((v.boostFade||0)/.38))
}

export function discLimit(v,active=v.boost>0){
  const t=v.discLoad||0,load=t*t*(3-2*t)
  const boost=active?1:clamp((v.boostFade||0)/.38)
  return (255-55*load)/3.6+boost*((1-load)*255/3.6+load*minimumBoost)
}

// Deploy wheel brakes progressively above taxi speed. Never affect a flare,
// a takeoff roll or the airborne speed brake.
export function wheelBrake(v,brake){
  if(!v.grounded||v.kind!=='jet'&&v.kind!=='stealth')return brake
  const t=clamp((v.speed-10)/22)
  const gain=v.kind==='jet'?1.55:6.6
  return brake*(1+(gain-1)*t*t*(3-2*t))
}
export function specialAirLimit(v){
  const k=v.kind
  if(fighter(k))return craftSpecs[k].speed*(k==='vtol'?.82+.18*(v.deploy||0):1)
  if(k==='voidwalker')return craftTune(v).speed
  if(k==='hive'||k==='gunship'||k==='heli'||k==='jetpack')return craftSpecs[k].speed
  if(k==='hoverbike')return v.bikeFiring?150/3.6:craftSpecs[k].speed
  if(k!=='hovercar'&&k!=='skycar')return Infinity
  return k==='skycar'?craftTune(v).speed:craftTune(v).speed*.6
}

// Neutral elevator loses level-flight lift gradually. Keep rotation,
// pilot climb, deliberate descent and deep-stall sink independent.
export function flightSink(v){
  const deficit=clamp(1-max(0,v.speed)*3.6/150)
  return 6*deficit*(.55+.45*deficit)*(v.kind==='vtol'?v.deploy||0:1)
}
// Published mass includes the driver. Only occupied passenger slots and
// cargo are additional payload, including a passenger walking on the deck.
export function craftLoadRatio(v,s){
  let extra=v.kind==='tandem'?3600*(v.load||0):0
  if(v.seats)for(let j=1;j<v.seats.length;j++)if(v.seats[j])extra+=75
  return extra?s.mass/(s.mass+extra):1
}
// Rotation needs a sustained roll. Separate this from low-speed lift in flight.
const wingLoad={mirage:17,stealth:20,bizjet:25,vtol:18,b2:23}
const rotate={mirage:57,jet:59,stealth:61,bizjet:27,vtol:56,b2:42}
// Ground roll in m/s², blended into normal thrust above 200 km/h.
// Airborne throttle, braking and reverse do not share the launch curve.
const runwayDrive={jet:13.875,stealth:12.75,mirage:13,vtol:14.5}
export function takeoffThrust(v,thrust){
  if(!v.grounded||!runwayDrive[v.kind]||v.speed<0)return thrust
  // A 15% shorter ground roll needs 1/0.85 times the original acceleration.
  const base=craftTune(v).runway/.85
  return min(thrust,base+(thrust-base)*clamp((v.speed-55.56)/6))
}
export const rotationSpeed=v=>rotate[v.kind]/Math.sqrt(craftLoadRatio(v,craftSpecs[v.kind]))
const control=(key)=>key?1:0
export const seaFloor=v=>{
  // Shelving river banks leave less dive room close to the quay.
  return seabed(v.x,v.z)
}

function sail(v,s,h,vertical,power,pace,load,ascent,thrust){
  if(v.kind==='sub'||v.kind==='kraken'){
    // Zero command holds depth and vents on pilot loss.
    const desired=power?vertical*ascent:ascent*.58
    v.vy=slew(v.vy,desired,thrust*h)
    v.pitch=damp(v.pitch,.23*v.vy/ascent,4,h)
    return
  }
  const light=v.kind==='jetski',yacht=v.kind==='yacht'||v.kind==='frigate'
  // Carry the local swell phase over the wire so an anchored hull can
  // continue to heave, even with no change in its horizontal coordinates.
  if(yacht)v.swell=((v.swell||0)+h*1.248)%(2*PI)
  const wave=swell(v,s,yacht?.021:light?.119:.081)
  const planing=pace*pace*(light?.15:yacht?.012:.092)
  const heave=planing+wave.support
  // The hull follows a damped water spring. When a fast hull leaves the
  // crest, the spring no longer pulls it down and gravity takes over.
  const y=v.y-river.y
  const lift=(heave-y)*(yacht?13:83)-v.vy*(yacht?5:7)
  v.vy+=clamp(lift,-9.81,22)*h
  v.pitch=damp(v.pitch,(yacht?.018:.086)*pace+.039*load+.024*v.vy+wave.pitch*.68+wave.trim*.18,yacht?1.7:6,h)
  return wave.bank*.74+wave.roll*.16
}

export function marineHeight(v,h,onImpact){
  const submerged=v.kind==='sub'||v.kind==='kraken',floor=submerged?seaFloor(v):river.y-.28
  const next=v.y+v.vy*h
  if(next<floor&&v.vy<0&&submerged)onImpact(-v.vy*1.7,null)
  v.y=clamp(next,floor,river.y+(submerged?0:1.7))
  if(next!==v.y)v.vy=0
}

export function fleetControls(v,input,h,ceiling=Infinity,surface){
  const kind=v.kind,s=newCraft[kind],i=input??idle
  const {speed:limit,drive,roadDrive,roadYaw,coast,brake,yawRate,climb,thrust,roll,slip}=craftTune(v)
  const jet=s.runway,grounded=v.grounded,car=kind==='skycar',pack=kind==='jetpack'
  const hover=kind==='maglev'||kind==='lumen',rotor=kind==='tandem'||kind==='gunship'
  const warp=kind==='voidwalker',plane=kind==='vtol',sub=kind==='sub'||kind==='kraken',yacht=kind==='yacht'||kind==='frigate'
  const agile=warp||kind==='invert'
  const mode=v.mode?1:0,prior=v.speed
  const vertical=control(i.jump)-control(i.crouch)
  const throttle=clamp(i.z||0,-1,1),turn=clamp(-(i.x||0),-1,1)
  const mass=craftLoadRatio(v,s)
  if(plane||car||kind==='bizjet'||kind==='tandem'){
    // Passenger doors and the tail ramp interlock above walking speed.
    const target=car?(!grounded?1:mode):plane?mode:grounded&&abs(v.speed)<.6?mode:0
    v.deploy=slew(v.deploy||0,target,h*(plane?.53:car?.68:.81))
  }
  const transition=plane?v.deploy:0,wing=car?v.deploy:0
  if(pack){
    const use=.023+.018*abs(throttle)+.025*max(vertical,0)+(i.sprint?.014:0)
    v.energy=clamp((v.energy??1)+h*(grounded&&!i.jump?.21:-use/5))
  }
  const empty=pack&&v.energy<=0
  const cap=min(ceiling,limit*(plane?.82+.18*transition:car?foldedRatio+(1-foldedRatio)*wing:1))
  const forwardOnly=!grounded&&(jet||plane&&transition>.8)
  const target=empty?0:throttle>0?warp?Math.min(ceiling,v.boost>0?nitroTop.voidwalker/3.6:limit)*throttle:min(ceiling,cap*throttle*(i.flight&&i.sprint?1.18:sub||i.sprint||i.flight?1:.8)):
    throttle*(forwardOnly?0:jet?4:sub?5:s.marine?4:car?9:10)
  // Flight separates the service brake from the accelerator.
  const stop=forwardOnly&&throttle<0||i.flight&&i.brake||i.brake&&(hover||s.marine&&!sub||car&&!mode&&grounded||!i.jump&&!rotor&&!pack)||prior*throttle<0
  const resistance=jet&&grounded?coast*2:coast
  const torque=car&&grounded?roadDrive:drive
  const power=warp?(v.boost>0?62:i.sprint?forwardThrust(i,prior,target,drive):drive):throttle>0?takeoffThrust(v,forwardThrust(i,prior,target,torque)):torque
  const acceleration=(stop?wheelBrake(v,brake):throttle?power:resistance)*mass
  // At the dock, slow before making contact. Reverse remains available.
  let thrustLimit=1
  if(s.marine&&prior>0&&throttle>0){
    const edge=depthMargin(v.x,v.z)-s.w*.5
    if(depthMargin(v.x+sin(v.yaw),v.z+cos(v.yaw))<edge+s.w*.5)thrustLimit=clamp((edge-.2)/6,.12,1)
  }
  const diving=fighter(kind)&&!grounded&&throttle<0&&(i.crouch||v.vy< -2)
  const airBrake=kind==='stealth'&&!grounded&&throttle<0
  v.speed=slew(prior,airBrake?38:stop?0:target*thrustLimit,(diving?46:acceleration)*h)
  const pace=clamp(abs(v.speed)/min(limit,ceiling))
  const load=clamp((v.speed-prior)/(drive*h),-1,1)
  const rate=rotor?1.12:jet?.91:2.35
  const demand=kind==='catamaran'?abs(throttle):max(pace,abs(throttle)*.78)
  if(!rotor)v.rpm=slew(v.rpm,input&&!empty?.44+.56*demand:0,h*rate)
  const strafe=(rotor||pack||warp)&&i.jump&&i.crouch
  const road=car&&wing<.96&&grounded
  const wheelSteer=(jet&&grounded||road)
  let authority=warp?1-.32*pace:1-(v.assist!=null?0:jet?.51:kind==='catamaran'?.65:.31)*pace*pace
  // Taxi steering already carries the speed sign. Apply it exactly
  // once to free-turning craft as well, without reversing strafing.
  if(wheelSteer)authority*=clamp(v.speed/8,-1,1)
  else if(v.speed<0)authority=-authority
  if(s.marine&&!sub){
    const wash=kind==='jetski'?.17+.83*abs(throttle):1
    authority*=wash*clamp(abs(v.speed)/(yacht?6:4),.17,1)
  }
  if(plane)authority*=1-.41*transition
  if(!grounded&&!v.returning&&v.assist==null&&['mirage','stealth','vtol'].includes(kind))authority*=1.15
  const armedRotor=kind==='gunship'
  v.steer=damp(v.steer,turn,agile?(turn?16:25):armedRotor?(turn?11:19):yacht?2.7:rotor?5:10,h)
  v.spin=damp(v.spin,strafe?0:v.steer*authority*(road?roadYaw:yawRate),(agile?(turn?15:23):armedRotor?(turn?15:22):yacht?2.3:kind==='mirage'?7.2:jet?4:8)*mass,h)
  v.yaw=atan2(sin(v.yaw+v.spin*h),cos(v.yaw+v.spin*h))
  const drift=hover&&i.brake
  const slide=strafe?turn*(warp?22:pack?12:6):-v.spin*v.speed*(road?.037:drift?.37:slip)
  v.lateral=damp(v.lateral,slide,agile?14:strafe&&pack?9:drift?1.75:wheelSteer?15:armedRotor?8:yacht?2.3:5.2,h)
  let listing=0
  if(s.marine){
    listing=sail(v,s,h,vertical,input&&!v.returning&&!v.expired,pace,load,climb,thrust)||0
  }else{
    const floor=surface??ground(v.x,v.z,v.y)
    const height=max(0,v.y-floor)
    let lift=warp?(vertical<0?-38:vertical*climb)*mass:vertical*climb
    // Start flaring early enough to brake from full vertical travel.
    if(kind==='hive'&&vertical<0)lift=-min(climb,Math.sqrt(2*thrust*max(0,height-.18)+9))
    if(jet){
      // At the same speed a heavier plane has less lift per unit mass.
      const airflow=v.speed*Math.sqrt(mass)/wingLoad[kind]
      const angle=atan2(max(0,v.vy),max(.1,v.speed))
      v.stall=!grounded&&!(kind==='stealth'&&v.speed>=36)&&(airflow<.66||(angle>.64&&airflow<.94))
      // Use lift and angle of attack instead of a single climb threshold.
      const flying=clamp((airflow*airflow-.51)/.49)
      if(grounded&&v.speed<rotationSpeed(v))lift=0
      else lift=(lift*mass+8)*flying-8-(v.stall?4:0)
    }else if(rotor){
      lift*=clamp(v.rpm*1.76)*mass*(1+.15*clamp(1-height/2.8))
    }else if(car)lift=grounded&&wing<.99?0:lift*mass
    if(!grounded&&input&&!vertical&&fighter(kind))lift=min(lift,-flightSink(v))
    if(!input)lift=-4.5
    if(hover){
      const gap=input&&(!i.crouch||abs(v.speed)>1)?.25+.14*pace:0
      lift=clamp((gap-height)*12,-9,7)
    }
    if(empty)lift=-2.35
    v.vy=slew(v.vy,lift,h*thrust*mass)
    const tilt=jet?atan2(v.vy,max(18,v.speed)):road?-.03*load:
      hover?-.026*load:rotor||kind==='hive'?0:i.flight&&vertical?.28*vertical-.028*pace:-.12*pace+.008*v.vy-.045*load
    v.pitch=damp(v.pitch,grounded&&!road?0:tilt,jet?4.1:7,h)
  }
  const tilt=strafe?-.22*v.steer:-v.spin*roll*(.26+.74*pace)
  v.bank=damp(v.bank,wheelSteer?0:hover?clamp(tilt*1.37,-.81,.81):tilt+listing,yacht?2.6:hover?9:7,h)
}

const thrustTypes={
  lumen:'光軌雙環',invert:'反重力碟',kraken:'八足水噴射',
  hovercar:'磁浮推進器',skyfort:'四聯升力艙',ufo2:'重力稜鏡',ufo:'環形升力器',heli:'單主旋翼',jet:'雙渦輪',boat:'船外機',hoverbike:'單渦輪',
  b2:'飛翼雙流道',stealth:'埋入式噴射',gunship:'重型主旋翼',bizjet:'尾置雙發',tandem:'串列雙旋翼',
  vtol:'傾轉雙風扇',skycar:'輪驅／四點升力',jetpack:'背負雙噴筒',maglev:'雙磁環',
  seawolf:'水翼雙噴流',voidwalker:'雙反重力環',frigate:'雙軸推進',hive:'環形反重力',mirage:'雙渦輪',jetski:'水噴射',yacht:'雙軸螺槳',catamaran:'雙體噴流',sub:'雙側推進器'
}
// Unloaded command limits. At speed the effective turn rate is reduced,
// and additional passengers, payload and contact friction affect acceleration.
export function craftInfo(k,v){
  const p=craftTune({kind:k,mod:v?.mod,kit:v?.kit})
  if(!p)return ''
  const {yawRate:rate,climb}=p
  const [drive,coast,brake]=[p.drive,p.coast,p.brake].map(n=>Math.round(n*100)/100)
  const sea=k==='boat'||newCraft[k]?.marine
  const turn=sea?'舵轉':k==='maglev'?'轉向':'偏航'
  const lift=climb?' · '+(k==='sub'?'潛升':'升降')+climb+' m/s':''
  return thrustTypes[k]+' · 加速／滑行減速／制動 '+drive+'／'+coast+'／'+brake+' m/s² · '+turn+roundRate(rate)+'°/s'+lift
}
const roundRate=v=>Math.round(v*180/PI)
