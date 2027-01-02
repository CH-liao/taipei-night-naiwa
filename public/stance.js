// Body coordinates are metres in the player's local frame. Both the
// drawable rig and the server use these same attack and impact curves.
import {saddle,riderGrip,standing} from './utility-riders.js'
import {climbPose,climbLimb} from './water-climb.js'
import {busStand,busGrip,busBalance} from './utility-bus.js'
import {lowSeat,seatedGrip,steeringRoll,shiftStyle,driverGrip} from './seat-posture.js'
import {bridgeHeight,flyoverX,ground} from './map.js'
import {WEAPON,weapons,isGun,isMelee,categoryOf,reloadPhase,fireInterval} from './arsenal.js'
const {abs,min,max,sin,cos,atan2,acos,hypot,sqrt,PI}=Math
const clamp=(x,a,b)=>max(a,min(b,x))
const lerp=(a,b,t)=>a+(b-a)*t
function smoothstep(x,a,b){
  const t=clamp((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}
function windowPhase(id=''){
  let n=0
  for(let i=0;i<id.length;i++)n=(31*n+id.charCodeAt(i))%103
  return n*.091
}
// A single recovery envelope for the rendered arms and server volumes.
export function swingDuration(weapon,heavy=false){
  return isMelee(weapon)?min(heavy?.66:.53,fireInterval(weapon,heavy)*.91):.26
}
export function strikePeak(weapon,heavy,combo){
  return (heavy?.155:weapon===WEAPON.BAT?.146:weapon===WEAPON.KNIFE?.092:weapon===WEAPON.BATON||combo===2?.13:.105)
}

export function upperStance(s,gait,throwing,changing=0,id=s.id){
  const vehicle=!!s.vehicle,dead=s.hp===0,age=s.age||0
  // Pull the limbs in while airborne, brace with the forearms, then
  // progressively put weight back on the feet during the recovery.
  const brace=vehicle||dead?0:smoothstep(s.bail||0,0,.2)
  const passenger=vehicle&&s.seat>0
  const alarm=vehicle&&!dead?max(s.action==='scared'?1:0,clamp((s.hit||0)/.36,0,1)):0
  // The pedal can still be down after the body has settled. Use the
  // signed fore/aft load for the rider and retain brake input for feet.
  const decel=vehicle?(s.seatLoad==null?
    clamp(s.braking||0,0,1)*smoothstep(abs(s.speed||0),.35,4):clamp(s.seatLoad,-.48,1))*(1-alarm):0
  const passengerOffset=passenger?windowPhase(id):0
  const lookTime=((age||0)+passengerOffset)%9.3
  const free=passenger&&!saddle(s)?(1-alarm)*(1-abs(decel)):0
  const glance=free*smoothstep(lookTime,.6,1.5)*(1-smoothstep(lookTime,3.08,4.15))
  const gesture=free*smoothstep(lookTime,5.3,6)*(1-smoothstep(lookTime,7.23,7.85))
  const heavy=s.action==='heavy',baton=isMelee(s.weapon)&&s.weapon!==WEAPON.FIST
  // Use the same timeline for both hands, equipped tools and hit volumes.
  const recovery=swingDuration(s.weapon,heavy)
  const attack=!vehicle&&!dead&&isMelee(s.weapon)&&(s.action==='punch'||heavy)&&age<recovery
  const side=baton||s.combo!==1?-1:1,finish=s.combo===2
  const peak=strikePeak(s.weapon,heavy,s.combo)
  const load=(heavy?.08:baton||finish?.052:.032)
  const ready=attack?smoothstep(age,0,load)*(1-smoothstep(age,max(peak,recovery-.08),recovery)):0
  const wind=attack?smoothstep(age,0,load)*(1-smoothstep(age,load,peak)):0
  const strike=attack?smoothstep(age,load,peak)*(1-smoothstep(age,peak+.01,min(.26,recovery))):0
  const followPeak=peak+min(.04,(recovery-peak)*.38)
  const rebound=s.stop==='metal'?.72:s.stop==='stone'?.91:0
  const follow=attack?smoothstep(age,peak,followPeak)*(1-smoothstep(age,followPeak,recovery))*(1-2*rebound):0
  const twist=heavy?.76:finish?.66:s.weapon===WEAPON.BAT?.73:s.weapon===WEAPON.KNIFE?.38:baton?.59:.46
  const turn=-side*(strike*twist-wind*(heavy?.52:baton?.37:.22)+follow*(baton?.32:finish?.24:.095))
  const hit=vehicle||dead?0:(s.hit||0)/.36
  const jolt=hit*Math.sin(hit*2.27),direction=(s.impact||0)-(s.yaw||0)
  const sideways=jolt*Math.sin(direction),forward=jolt*Math.cos(direction)
  const guarded=(s.blockedHit&&hit>0&&!dead)||s.aim&&isMelee(s.weapon)&&!attack&&!vehicle&&!dead
  const released=throwing&&s.action==='throw'&&age<.46
  const cancel=throwing&&s.action==='cancel'&&age<.28
  const cocked=throwing&&!released&&!cancel&&s.primed
  const charge=cocked?smoothstep(max(age,s.charge*.8||0),0,.21):
    cancel?1-smoothstep(age,0,.28):released?1-smoothstep(age,0,.125):0
  const cast=released?smoothstep(age,0,.116)*(1-smoothstep(age,.169,.46)):0
  const through=released?smoothstep(age,.084,.209)*(1-smoothstep(age,.209,.46)):0
  const firearm=isGun(s.weapon)
  const armed=!throwing&&!attack&&!brace&&(firearm||s.aim)
  const recoil=weaponKick(s)
  const heavyRig=firearm&&!vehicle&&!dead&&s.weapon>=WEAPON.GATLING
  const x=.062*sideways,z=follow*(heavy?.065:.039)+strike*(heavy?.169:finish?.148:.104)+.059*forward-.045*wind
  let y=.24-.046*jolt-(heavy?.055:.021)*wind
  let rx=gait.lean*(1-strike*.73)+.27*forward-.17*recoil+
    strike*(heavy?.24:baton?.16:.2)-wind*(heavy?.17:.045)
  const followStep=armed&&firearm?gait.twist*lerp(.58,.14,gait.aimBlend??+!!s.aim)*(1-changing):0
  let ry=turn-.15*sideways+gait.twist*(armed?0:1-ready)+followStep
  let rz=gait.tilt*(1-ready*.68)-.29*sideways-side*(strike*(heavy?.13:.07)-wind*.09)
  let hx=dead?0:-(s.pitch||0)*.58-strike*.09+.065*forward,hy=-turn*.71-followStep,hz=-sideways*.09-gait.tilt*.43
  if(firearm&&!vehicle&&!dead){
    const breath=sin((s.age||0)*2.85+windowPhase(id))*(s.action==='idle'?1:0)
    y+=.004*breath
    rx+=.007*breath+.034*(s.action==='shoot'?1-smoothstep(age,.055,.26):0)
    if(heavyRig){
      rx+=s.weapon===WEAPON.GATLING?.10+.065*(s.spin||0):.038
      ry+=s.weapon===WEAPON.ROCKET?-.077:.067
      hx-=.047
    }
  }
  if(vehicle&&!dead){
    const turn=clamp(s.steer||0,-1,1),bike=saddle(s)
    if(bike){
      rx+=bike.lean+.182*standing(s)
      hx-=(bike.lean+.182*standing(s))*.84
    }
    rz+=turn*(bike?-.17:.096)-alarm*.13*sin(direction)
    rx+=alarm*(passenger?.28:.126)+decel*(passenger?.155:.073)
    y-=alarm*.045+decel*.012
    ry+=glance*.117-gesture*.094
    hy+=turn*.16+glance*.72-gesture*.43
    hx+=alarm*.3+decel*.083+.037*gesture
  }
  if(jolt){
    // Head trails the chest on impact, with a small damped return.
    const lag=sin((1-hit)*PI*2)*hit*(guarded?.042:.113)
    hx-=cos(direction)*lag
    hz+=sin(direction)*lag
    switch(s.hitPart){
      case 'head':hx+=.45*forward;hz-=.46*sideways;hy+=.29*jolt;break
      case 'neck':hx-=.32*jolt;hy+=.39*sideways;ry+=.18*jolt;break
      case 'arm':ry+=.47*jolt*(sin(direction)>0?-1:1);break
      case 'chest':rx+=.16*forward;rz-=.17*sideways;hx-=.14*forward;break
      case 'belly':y-=.078*jolt;rx+=.42*jolt;hx-=.15*jolt;break
      case 'thigh':case 'leg':y-=.115*jolt;rx+=.27*jolt;break
      case 'shin':y-=.094*jolt;rx+=.15*jolt;rz+=.23*sideways;break
      case 'foot':rx+=.13*jolt;ry+=.17*jolt;rz-=.24*jolt;break
    }
  }
  if(changing)ry-=.18*changing
  if(brace){
    rx+=brace*(s.airborne?.32:.61)
    rz-=brace*(s.airborne?.12:.28)
    hx=lerp(hx,.24,brace)
  }
  if(throwing){
    const twist=-.441*charge+.517*cast+.144*through
    ry+=twist
    rx+=-.111*charge+.17*cast+.112*through
    rz+=.074*charge-.112*cast
    hy-=twist*.78
  }
  const ridingLean=vehicle&&saddle(s)?.lean||0
  const fit=vehicle&&lowSeat(s.kind)
  let seatZ=0
  if(gait.balance){
    const {lean,tilt}=gait.balance
    rx=lean;rz=tilt;ry=glance*.057
    y=.24*cos(lean)
    seatZ=.24*sin(lean)
    hx-=lean*.42;hz=-tilt*.45
  }
  if(fit){
    const load=decel*.064+alarm*(passenger?.137:.08)
    rx=fit.lean+load
    ry=glance*.076-gesture*.067
    rz*=.57
    hx=clamp(-(s.pitch||0)*.41,-.21,.28)-rx+load*.48
    // Rotate the pelvis-to-chest segment too, keeping the hip joint
    // planted while the driver's shoulders advance on a tight turn.
    y=.24*cos(rx)-load*.39
    seatZ=.24*sin(rx)+.039*abs(s.steer||0)
  }
  if(s.rideGun&&vehicle&&!dead&&Number.isFinite(s.gunYaw)){
    ry=s.gunYaw-s.yaw
    rx*=.25
    hx=-(s.pitch||0)*.6
  }
  return {x,y,z:z+.21*sin(ridingLean)+.074*standing(s)+seatZ,rx,ry,rz,hx,hy,hz,brace,passenger,alarm,decel,lookTime,glance,gesture,
    heavy,baton,attack,side,finish,ready,wind,strike,follow,twist,jolt,guarded,released,charge,cast,through,armed,recoil}
}

export const thigh=.384,shin=.358,reach=thigh+shin-.001
// Sample both axes under the ankle on the outer districts, parking ramps
// and A8 jetway. The movement plane selects the correct level at overpasses.
// After rotating the shoe about the slope axis, recheck each corner.
function terrainSole(b,pos,angle,flat,c,s,air){
  const x=pos.x+b.x*cos(angle)+b.z*sin(angle)
  const z=pos.z+b.z*cos(angle)-b.x*sin(angle)
  const floor=ground(pos.x,pos.z,pos.y)
  const gap=pos.y-floor
  if(abs(gap)>.19)return flat
  const base=ground(x,z,pos.y)
  if(abs(base-floor)>.38)return flat
  const dx=(ground(x+.12,z,pos.y)-ground(x-.12,z,pos.y))/.24
  const dz=(ground(x,z+.12,pos.y)-ground(x,z-.12,pos.y))/.24
  const grade=hypot(dx,dz)
  if(!grade&&base===floor&&ground(x+.21,z+.21,pos.y)===floor&&ground(x-.21,z-.21,pos.y)===floor&&
     ground(x+.21,z-.21,pos.y)===floor&&ground(x-.21,z+.21,pos.y)===floor)return flat
  const blend=air?1-smoothstep(abs(gap),.04,.19):1
  const gx=grade?dx/grade:0,gz=grade?dz/grade:0
  const a=blend*Math.atan(min(grade,.47)),ca=cos(a),sa=sin(a)
  b.grade=a
  b.axis=atan2(gx,-gz)
  const cy=cos(angle+b.yaw),sy=sin(angle+b.yaw)
  let high=-Infinity
  for(let i=0;i<5;i++){
    const along=i===4?.063:i<2?-.085:.211,lateral=i===4?0:i%2?-.0825:.0825
    const h=-.089*c-along*s,front=along*c-.089*s
    const u=cy*lateral+sy*front,v=cy*front-sy*lateral
    const run=u*gx+v*gz,offset=(ca-1)*run-sa*h
    const y=ground(x+u+gx*offset,z+v+gz*offset,pos.y)
    high=max(high,(abs(y-floor)>.38?base:y)-h*ca-sa*run)
  }
  return high-floor+(1-blend)*(floor-base)
}

const soleZ=new Float64Array(4),soleY=new Float64Array(4)

// Rotate the whole shoe about the world X axis, even when the character
// moves across the viaduct. The contact can be a corner or the ramp crest.
function soleHeight(b,pos,angle,ramp,air){
  const c=cos(b.pitch),s=sin(b.pitch)
  b.grade=b.axis=0
  const flat=.089*c+.063*s+.148*abs(s)
  if(!ramp){
    if(pos.x< -105||pos.x>301||pos.z< -301||pos.z>309)return terrainSole(b,pos,angle,flat,c,s,air)
    return flat
  }
  const z=pos.z+b.z*cos(angle)-b.x*sin(angle)
  const cy=cos(angle+b.yaw),sy=sin(angle+b.yaw)
  const centre=z+cy*(.063*c-.089*s)
  const radius=.148*abs(cy*c)+.0825*abs(sy)
  const pitch=ramp*atan2(bridgeHeight(centre-radius)-bridgeHeight(centre+radius),2*radius)
  b.grade=pitch
  const ct=cos(pitch),st=sin(pitch)
  let height=-Infinity
  for(let i=0;i<4;i++){
    const along=i<2?-.085:.211,lateral=i===0||i===3?-.0825:.0825
    const py=-.089*c-along*s,pz=(along*c-.089*s)*cy-lateral*sy
    soleZ[i]=z+py*st+pz*ct
    soleY[i]=py*ct-pz*st
    height=max(height,bridgeHeight(soleZ[i])-soleY[i])
  }
  // The flat deck ends at ±61 m. A crossing edge can touch before either end.
  const crest=Math.sign(z)*61
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    if((soleZ[i]-crest)*(soleZ[j]-crest)>=0)continue
    const f=(crest-soleZ[i])/(soleZ[j]-soleZ[i])
    height=max(height,bridgeHeight(crest)-lerp(soleY[i],soleY[j],f))
  }
  // Keep the simulated vertical gap during takeoff and final approach.
  return air?lerp(flat,height-bridgeHeight(pos.z),ramp):height-pos.y
}

// Bend each leg in the plane of its toe direction. Counter-rotate the ankle
// so that the lowest corner of the sole, not the ankle pivot, meets the floor.
function plant(b,hip,aligned=false){
  const {d,x,y,z,yaw}=b
  const dx=x-hip.x-d*.117,dz=z-hip.z-(b.hipZ||0),down=hip.y-y
  const lateral=dx*cos(yaw)-dz*sin(yaw),forward=dz*cos(yaw)+dx*sin(yaw)
  const length=hypot(dx,down,dz)
  const bend=acos(clamp((length*length-thigh*thigh-shin*shin)/(2*thigh*shin),-1,1))
  // Reclined race cars carry the pedal box above the hips, on the
  // sagittal plane. Preserve the signed rise without flipping the knee.
  const swing=-atan2(forward,aligned?down:hypot(lateral,down))-atan2(shin*sin(bend),thigh+shin*cos(bend))
  const roll=aligned?0:atan2(lateral,down)
  b.swing=swing
  b.roll=roll
  b.bend=bend
}


const strides=new WeakMap()
function strideLength(side,run,load,pos,vx,vz,pace){
  const base=lerp(lerp(1.747+1.313*run,1.814+1.101*run,abs(side)),1.37,load)
  if(pace<.04||!(pos.x< -105||pos.x>301||pos.z< -301||pos.z>309))return base
  const x=vx*.38/pace,z=vz*.38/pace
  const rise=ground(pos.x+x,pos.z+z,pos.y)-ground(pos.x-x,pos.z-z,pos.y)
  // A shorter, faster step on a steep climb keeps the loaded leg within
  // reach without a deep dip of the pelvis. Ignore discontinuous deck edges.
  return abs(rise)>.42?base:base*(1-.43*smoothstep(abs(rise),.045,.34))
}
// Ease the first swing through the full walking speed after stopping. A
// crouched walk has a shorter stride and reaches full support earlier.
const walkWeight=(pace,crouch)=>smoothstep(pace,0,lerp(3.25,2.13,crouch))
const bodyLoad=(s,off,crouch,dive)=>max(smoothstep(crouch,0,1),dive,s.weapon===WEAPON.GATLING&&!off?.135+.084*(s.spin||0):0)
// Only the gait clock and quantized blend inputs cross the wire. The
// integrator keeps unrounded values in a private per-player state.
// Visual travel heading is independent from the camera and shot bearing.
export function faceTravel(s,dt){
  const yaw=s.yaw||0,dx=s.walkX||0,dz=s.walkZ||0
  const fight=s.aim||s.action==='shoot'||s.action==='punch'||s.action==='heavy'||s.primed||s.rollLeft>0
  s.combatPose=fight?.6:max(0,(s.combatPose||0)-dt)
  if(s.combatPose||s.vehicle||!s.hp||s.swimming||s.bail||s.parachute)return yaw
  const prev=s.bodyYaw??yaw
  if(s.walkX==null&&s.walkZ==null)return yaw
  const goal=hypot(dx,dz)>.1?atan2(dx,dz):prev
  const d=atan2(sin(goal-prev),cos(goal-prev))
  const next=prev+clamp(d,-dt*12,dt*12)
  return atan2(sin(next),cos(next))
}
export function tumble(s){
  if(s.crashRoll&&s.hit>0&&s.hp&&!s.vehicle&&!s.bail&&!s.rollLeft){
    const u=clamp(1-s.hit/.36,0,1),direction=(s.impact||0)-s.yaw
    const k=smoothstep(u,0,.24)*(1-smoothstep(u,.55,1))*s.crashRoll
    return {x:cos(direction),z:-sin(direction),angle:k*1.15,k}
  }
  if(!s.rollLeft||!s.hp||s.vehicle||s.bail)return null
  const u=clamp(1-s.rollLeft/.34,0,1),k=smoothstep(u,0,.23)*(1-smoothstep(u,.75,1))
  const direction=(s.rollYaw??s.yaw)-s.yaw
  return {x:cos(direction),z:-sin(direction),angle:2*PI*smoothstep(u,.05,.95),k}
}
function foldKnees(b,k){
  b.swing=lerp(b.swing,-1.88,k);b.bend=lerp(b.bend,2.36,k)
  b.yaw*=1-k;b.roll*=1-k;b.pitch*=1-k
}
export function advanceStride(s,dt){
  let state=strides.get(s)
  if(!state){state={};strides.set(s,state)}
  s.bodyYaw=faceTravel(s,dt)
  stepStride(state,s,s,s.bodyYaw,dt)
  const g=state
  g.draw=g.weapon!==undefined&&g.weapon!==s.weapon?drawTime[s.weapon]||0:max(0,(g.draw||0)-dt)
  g.weapon=s.weapon
  s.gaitPhase=Math.round(g.phase*10000)/10000
  const sample=[Math.round(g.vx*100),Math.round(g.vz*100),Math.round(g.turn*100),
    Math.round(g.brake*100),Math.round(g.crouch*100),Math.round(g.dodge*100),
    Math.round(g.landTime*1000),Math.round(g.impact*100),g.lead,Math.round(g.draw*1000),Math.round(g.aimBlend*100)]
  // Shooting and jumping can overlap a partial reload and reset action age.
  // Keep its starting clock only during individual loading so the whole
  // skeleton and its contact volumes use the same continuous working pose.
  if(s.reload&&weapons[s.weapon]?.individual){
    if(g.reloading!==s.weapon||s.reload>g.remaining)g.start=s.reload
    g.reloading=s.weapon;g.remaining=s.reload
    sample.push(Math.round(g.start*1000))
  }else g.reloading=0
  if(!s.stride||sample.length!==s.stride.length||sample.some((value,i)=>s.stride[i]!==value))s.stride=sample
}
export function stepStride(g,s,pos,angle,dt,sync=false){
  let {x,z,yaw,vx=0,vz=0,turn=0,phase=s.gaitPhase??.16,crouch=0,dodge=0,brake=0,
    airborne=false,vy=0,landTime=1,impact=0,lead=1}=g
  const dx=pos.x-(x??pos.x),dz=pos.z-(z??pos.z)
  const da=atan2(sin(angle-(yaw??angle)),cos(angle-(yaw??angle)))
  x=pos.x;z=pos.z;yaw=angle
  const off=!!s.vehicle||!s.hp
  const air=!off&&(s.airborne??(s.action==='jump'))
  const land=airborne&&!air&&!off?max(.1,-vy):0
  if(land){landTime=0;impact=clamp(land/6,.35,1)}
  else landTime=min(.26,landTime+dt)
  if(air&&!airborne)lead=sync&&s.stride?s.stride[8]:g.front??1
  airborne=air
  vy=air?s.vy??(6.5-s.age*19):0

  // Use rendered displacement in the character's local frame. A turn in
  // place lifts the trailing foot, while changing aim never drives a run.
  const travel=hypot(dx,dz),valid=dt>0&&travel<max(.55,dt*14)
  const rotation=valid&&abs(da)<.65?da:0
  g.continuous=sync&&valid&&abs(da)<.65&&!off&&!air&&!s.swimming&&!s.parachute&&!s.bail&&landTime>.135
  if(off||!valid){
    vx=vz=turn=brake=0
    if(off)crouch=dodge=impact=0
  }else if(!air){
    const k=1-Math.exp(-22*dt),rate=min(1/dt,10/(travel||1e-8))
    // Bound the rate of weight transfer, not the player's travel. Otherwise
    // a sprint reversal can swap both support legs in a single frame.
    const dvx=dx*rate-vx,dvz=dz*rate-vz
    // When the player cuts across the current line of travel, let the
    // loaded shin turn with the hips instead of crossing the other leg.
    const cross=abs(vx*dvz-vz*dvx)
    // A long first frame can cover more than half the leg reach. Move
    // directly into the corresponding run phase rather than a short walk.
    const launch=hypot(vx,vz)<.04?smoothstep(travel,.29,.55):0
    const transfer=max(launch,min(k,dt*lerp(54,64,smoothstep(cross,4,16))/max(.001,hypot(dvx,dvz))))
    brake=lerp(brake,smoothstep(hypot(vx,vz)-travel*rate,.15,4),k)
    if(brake<.001)brake=0
    vx+=dvx*transfer;vz+=dvz*transfer
    turn=lerp(turn,clamp(rotation/(4*dt),-1,1),k)
  }
  const pace=hypot(vx,vz),run=smoothstep(pace,4.5,7.5)
  const walk=walkWeight(pace,crouch)
  crouch=clamp(crouch+(!off&&s.crouch?1:-1)*dt*7,0,1)
  dodge=clamp(dodge+(!off&&s.action==='dodge'?1:-1)*dt*10,0,1)
  const dive=smoothstep(dodge,0,1)
  const load=bodyLoad(s,off,crouch,dive)
  const lateral=pace>.04?(vx*cos(angle)-vz*sin(angle))/pace:0
  const length=strideLength(lateral,run,load,pos,vx,vz,pace)
  if(!air&&!off&&!travel&&!rotation&&pace<.03&&abs(turn)<.01)phase=phase<.5?.16:.66
  const before=phase
  // Start over the supporting ankle. On a sprint the neutral point moves
  // back slightly to account for the shorter contact interval.
  if(valid&&travel&&!off&&!air&&pace>.04&&hypot(g.vx||0,g.vz||0)<.04&&abs(lateral)<.25){
    const mid=.5*(.36-.108*run+.065*load)
    phase=(phase<.5?0:.5)+mid
  }
  if(!off&&!air&&valid)phase=(phase+(min(travel,dt*9)+abs(rotation)*.46*(1-walk))/lerp(length,3.6,dive))%1
  // Keep local motion responsive between snapshots. Gradually align the
  // phase after corrections, without generating a backward footfall.
  if(sync&&Number.isFinite(s.gaitPhase)&&!air&&!off){
    const diff=(1.5+s.gaitPhase-phase)%1-.5
    if(g.phase===undefined||!walk)phase=s.gaitPhase
    else phase=(phase+clamp(diff*(1-Math.exp(-7.67*dt)),-.4*((1+phase-before)%1),.18*dt))%1
  }
  const step=off||air||land||landTime<.08||!valid||(!travel&&!rotation)?0:phase<before?1:before<.5&&phase>=.5?-1:0
  const initial=g.phase===undefined
  // Keep the stock shouldered across shots; only recoil restarts per round.
  const firing=!off&&s.action==='shoot'&&isGun(s.weapon)&&!s.reload
  const aim=s.rideGun&&s.hp&&!s.reload||!off&&(s.aim||firing)?1:0
  g.aimBlend=initial?aim:clamp(g.aimBlend+(aim?1:-1)*dt/(firing?.106:.145),0,1)
  Object.assign(g,{x,z,yaw,vx,vz,turn,phase,crouch,dodge,brake,airborne,vy,landTime,impact,lead,step,land})
  if(sync&&s.stride&&initial)Object.assign(g,readStride(s))
}
function readStride(s){
  const r=s.stride
  return {aimBlend:r?.[10]!=null?r[10]*.01:+!!s.aim,phase:s.gaitPhase??.16,vx:(r?.[0]||0)*.01,vz:(r?.[1]||0)*.01,
    turn:(r?.[2]||0)*.01,brake:(r?.[3]||0)*.01,crouch:r?r[4]*.01:+!!s.crouch,
    dodge:r?r[5]*.01:s.action==='dodge'?clamp((s.age??.1)*10,0,1):0,
    landTime:r?r[6]*.001:1,impact:(r?.[7]||0)*.01,lead:r?.[8]??1}
}
// Hold the heel-to-toe pivot in world space through small turns and
// packet rounding. Limit the cosmetic residual to stay inside the same
// contact volumes. A cut, a jump or a loss of support clears both locks.
function lockSole(b,pos,angle,contact){
  if(!contact){b.planted=false;return}
  const ca=cos(angle),sa=sin(angle),yaw=angle+b.yaw
  const x=pos.x+ca*b.x+sa*b.z-b.rock*sin(yaw)
  const z=pos.z+ca*b.z-sa*b.x-b.rock*cos(yaw)
  if(b.planted){
    const dx=b.anchorX-x,dz=b.anchorZ-z
    const scale=min(1,.004/max(.00001,hypot(dx,dz)))
    b.x+=(ca*dx-sa*dz)*scale
    b.z+=(ca*dz+sa*dx)*scale
    b.anchorX=x+scale*dx
    b.anchorZ=z+scale*dz
  }else{
    b.anchorX=x;b.anchorZ=z;b.planted=true
  }
}

const saddleHeight={bike:.5,superbike:.738,naked:.764,dirtbike:.927,cruiser:.615,motogp:.792}
export function lowerStance(s,pos,angle,limbs,g=readStride(s),wallGap=s.muzzleGap){
  const balance=busStand(s)?busBalance(s):null
  const {phase,vx,vz,turn,brake,crouch,dodge,landTime,impact,lead,step,land}=g
  const off=!!s.vehicle||!s.hp
  const height=saddleHeight[s.kind]
  const supportFoot=s.vehicle&&height&&!s.seat&&!s.airborne?
    (1-smoothstep(abs(s.speed||0),.25,2.6))*smoothstep(s.transferPose?.phase??1,.78,.98):0
  const air=!off&&(s.airborne??(s.action==='jump'))
  const vy=air?s.vy??(6.5-s.age*19):0
  const pace=hypot(vx,vz),run=smoothstep(pace,4.5,7.5)
  const lateral=pace>.04?(vx*cos(angle)-vz*sin(angle))/pace:0
  const forward=pace>.04?(vz*cos(angle)+vx*sin(angle))/pace:0
  const walk=walkWeight(pace,crouch),pivot=turn*(1-walk)
  const dive=smoothstep(dodge,0,1)
  const load=bodyLoad(s,off,crouch,dive)
  const length=strideLength(lateral,run,load,pos,vx,vz,pace)
  // Shorter contact when shuffling keeps the feet on their own sides.
  // The ankle still travels at the full ground speed throughout contact.
  const support=min(.36-.108*run+.065*load,.495/(length*max(.01,abs(lateral))))
  // The jump is independent of upper-body actions. Freeze the gait clock,
  // push off through the toes, tuck at the apex, then extend before contact.
  const push=air?1-smoothstep(6.5-vy,0,2.6):0
  const tuck=air?smoothstep(6.5-vy,1,6)*(1-smoothstep(-vy,.4,5.7)):0
  const reachDown=air?smoothstep(-vy,1,5.7):impact*(1-smoothstep(landTime,0,.13))
  // Ease knees into compression while crouch and the first post-landing
  // shot can also be moving the wrists downwards.
  const cushion=air?0:impact*smoothstep(landTime,0,.066)*(1-smoothstep(landTime,.066,.14))
  const weight=(air?push:smoothstep(landTime,.025,.17))*(walk+abs(pivot))
  const shift=cos(2*PI*(phase-support*.5))*weight
  const swing=cos(2*PI*phase)*weight
  const strikeDrop=(.021+.008*run)*(1+cos(4*PI*phase))*abs(forward)*weight*(1-load)
  const hip={x:.039*shift+.057*lateral*dive,
    y:.824-.35*load-.065*crouch-(.115-.067*load)*cushion-.042*reachDown-.025*tuck-.017*weight-.031*weight*abs(forward)*(1-load)-strikeDrop-
      .028*brake-.06*push+.037*sin(PI*push),
    z:-.09*load-.037*cushion+.042*forward*brake}
  for(const b of limbs){
    const {d}=b
    // The left and right sockets counter-rotate below the shoulder girdle.
    // Keep the foot target fixed while each thigh moves from its new origin.
    b.hipZ=off?0:d*.117*sin((.087*forward+.035*lateral)*swing+.12*pivot)
    if(off){
      hip.x=hip.z=0
      const rider=s.vehicle&&saddle(s)
      const fit=s.vehicle&&lowSeat(s.kind)
      hip.y=fit?fit.hip:rider?rider.hip+.191*standing(s):s.vehicle?.34:.832
      if(supportFoot)hip.y=lerp(hip.y,min(hip.y,.786-height),supportFoot)
      b.swing=s.vehicle?-1.46:0
      b.bend=s.vehicle?1.37:0
      b.yaw=b.roll=b.pitch=b.grade=b.axis=0
      b.planted=false
      if(balance){
        hip.y=.797-.061*balance.load
        b.x=d*.154
        b.z=-d*.078
        b.y=.089
        b.yaw=d*.124
        plant(b,hip)
        b.pitch=-b.swing-b.bend
      }else if(fit){
        const brake=clamp(s.braking||0,0,1)
        b.x=d*.18
        b.z=.668+(s.seat?d*.021:d*.027*brake)
        b.y=.117+fit.pedal
        b.yaw=atan2(b.x-d*.117,b.z)
        plant(b,hip,true)
        b.pitch=-b.swing-b.bend-.333-(s.seat?0:d*.062*(brake-.5))
      }else if(rider){
        const [x,y,z]=rider.foot
        b.yaw=d*.46
        b.x=d*x
        b.z=z-.05
        b.y=y+.089
        if(supportFoot&&d<0){
          b.x=lerp(b.x,-.358,supportFoot)
          b.z=lerp(b.z,.027,supportFoot)
          b.y=lerp(b.y,.091-height,supportFoot)
          b.planted=supportFoot>.97
        }
        plant(b,hip)
        b.pitch=-b.swing-b.bend+(d>0&&!s.seat&&shiftStyle(s.kind)==='clutch'?.242*(s.gearPull||0):0)
      }
      continue
    }
    const cycle=(phase+(d<0?.5:0))%1
    const flight=max(0,(cycle-support)/(1-support))
    // Match ankle velocity at lift-off and heel strike. Blend into the
    // outward swing only after the toe leaves the ground.
    const edge=min(flight,1-flight)
    // Bound the arc by leg reach. At running speed a linear continuation
    // for the entire transfer would require stretching a leg past the hip.
    const transfer=(.5-support)*.5/(1-support)
    const released=lerp(transfer,.04,run)
    const beyond=length*(support*.5+edge*(1-support))
    // During double support the low shoe is still carrying weight even
    // when the nominal swing has started. Preserve its ground speed up
    // to the transfer, then compress just the unweighted part of the arc.
    const extension=max(0,beyond-(.421-.022*run-.049*abs(lateral)))
    // At a deliberate walk a little extra toe travel limits the shoe's
    // horizontal drift on the ground. Blend it out by the jogging pace.
    const releaseDistance=.022+.035*abs(lateral)+.008*(1-smoothstep(pace,3.25,4.5))*walk*abs(forward)
    const plantEnd=beyond-extension+extension/(1+extension/releaseDistance)
    const arc=lerp(plantEnd,length*support*.5*cos(PI*edge),smoothstep(edge,released,.34))
    // Slow aimed walking uses the full support velocity before the arms
    // reach their full swing amplitude. Blend that correction out on landing.
    const soleWeight=lerp(weight,1,smoothstep(pace,2.1,2.7)*(1-smoothstep(pace,2.7,3.25))*(air?0:smoothstep(landTime,.1,.19)))
    // At launch, a loaded ankle cancels ground velocity immediately.
    // Keep the other leg and the arms on the gradual swing blend.
    const planted=!air&&!dive&&s.speed>4&&pace>.04&&abs(lateral)<.25&&landTime>.17&&cycle>=support*.5&&cycle<.43
    const stride=(flight?(flight<.5?-arc:arc):length*(support*.5-cycle))*(planted?1:soleWeight)
    const lift=sin(PI*flight)**2*weight*(1-.41*load*run)
    const front=d===lead
    // Stagger the trailing shoe and curve the recovery foot inward when
    // the legs pass. Limit the split on the outside of a lateral step.
    const side=abs(lateral)*weight
    const width=.117+.043*load+.071*side
    const travel=stride*lateral
    const allowance=width+(.113+.057*(1-abs(lateral)))*side-.029
    const leadIn=allowance*(.87+.075*side)
    const extra=max(0,abs(travel)-leadIn)
    const sideShift=abs(travel)-extra+extra/(1+extra/(allowance-leadIn))
    b.x=d*width+Math.sign(travel)*sideShift
    b.z=(forward-d*pivot)*stride+d*.058*load+
      (front?.175:-.217)*tuck+d*.062*reachDown+d*.126*side*abs(lateral)
    b.yaw=d*(.066+.105*load)+lateral*.32*weight-.24*pivot
    const roll=flight?cos(PI*flight):smoothstep(cycle/support,.75,1)+smoothstep(cycle/support,0,.2)-1
    b.pitch=.22*forward*roll*weight+.37*push+(front?-.14:.42)*tuck
    // As the heel rises, move the ankle over the toe pivot (and vice versa).
    const toe=b.pitch>0?.211:-.085
    const rock=(toe*(1-cos(b.pitch))+.089*sin(b.pitch))*(1-tuck)
    b.x+=rock*sin(b.yaw);b.z+=rock*cos(b.yaw)
    b.rock=rock
    b.clearance=lift*(.114+.12*run-.041*load)+(front?.392:.27)*tuck*(1-.46*load)
  }
  if(!off){
    // Limit the double-flight interval of a fast stride. Lower the pelvis
    // when a long step would otherwise require stretching a bone.
    // Feet can approach the midline during a fast side step. Let the
    // unloaded shoe clear the planted shoe instead of spreading both legs
    // to their limit and pulling the torso down on each change of support.
    const [left,right]=limbs
    const gap=.16-(right.x-left.x)
    if(gap>0){
      const lift=left.clearance+right.clearance
      const share=lift>1e-7?right.clearance/lift:.5
      left.x-=gap*(1-share)
      right.x+=gap*share
    }
    let ramp=0
    if(abs(pos.x-flyoverX)<5.7&&bridgeHeight(pos.z-.85)!==bridgeHeight(pos.z+.85)){
      const gap=pos.y-bridgeHeight(pos.z)
      if(abs(gap)<.18)ramp=air?1-smoothstep(abs(gap),.06,.18):1
    }
    // On a fast side shuffle the trailing foot pushes off before the
    // leading foot lands. Let both shoes leave level ground briefly
    // instead of dragging the trailing toe across the road. Keep the
    // support foot planted through a grade change or a low stance.
    const shiftSpeed=abs(lateral)*pace
    const interval=(.5-support)*length/max(2,pace)
    const transferHeight=min(.027,19*interval*interval/8)
    const onBridge=abs(pos.x-flyoverX)<5.7&&abs(pos.y-bridgeHeight(pos.z))<.18
    const hop=onBridge?0:transferHeight*smoothstep(shiftSpeed,1.4,3)*(1-load)
    const bounce=max(.032*run,hop)*weight
    const float=air?0:max(0,min(limbs[0].clearance,limbs[1].clearance)-bounce)
    for(const b of limbs){
      const height=b.clearance-float
      if(b.foot)lockSole(b,pos,angle,g.continuous&&height<.0009&&weight>.3)
      b.y=.0001+height+soleHeight(b,pos,angle,ramp,air)
      // Visual sole adjustment only. Never translate the actor, camera or
      // authoritative hit volumes to follow a paving slab or a pier cap.
      if(b.foot&&s.footLift&&!air&&!s.soak){
        const x=pos.x+b.x*cos(angle)+b.z*sin(angle),z=pos.z+b.z*cos(angle)-b.x*sin(angle)
        b.y+=s.footLift(x,pos.y+b.y-.089,z)
      }
      const span=hypot(b.x-hip.x-b.d*.117,b.z-hip.z-b.hipZ)
      hip.y=min(hip.y,b.y+sqrt(max(0,reach*reach-span*span)))
    }
    for(const b of limbs)plant(b,hip)
    const roll=tumble(s)
    if(roll)for(const b of limbs)foldKnees(b,roll.k)
  }
  if(s.soak&&!off&&!air){
    // The water surface is 12 cm above the pool datum. Bend the knees and
    // immerse the hips, sharing the same joints with humanVolumes.
    const k=smoothstep(s.soak,0,1)
    hip.y=lerp(hip.y,-.15,k)
    hip.z=lerp(hip.z,-.065,k)
    for(const b of limbs){
      b.swing=lerp(b.swing,-1.8,k)
      b.bend=lerp(b.bend,1.58,k)
      b.yaw=lerp(b.yaw,b.d*.18,k)
      b.roll*=1-k
      b.pitch*=1-k
    }
  }
  g.front=limbs[0].z>limbs[1].z?-1:1
  // Make room for a folded receiver and the leading knee as the player
  // approaches a wall. Translate the solved stance together so hands stay
  // on the weapon and both the rendered body and hit volumes agree.
  if(!off&&wallGap<.91&&!s.swimming&&!s.parachute&&!s.rollLeft){
    hip.z-=(.135+.235*load)*(1-smoothstep(wallGap,.31,.91))
  }
  return {hip,balance,step,land,duck:load,run,weight,aimBlend:smoothstep(g.aimBlend??+!!s.aim,0,1),
    lean:.26*load+.075*crouch+forward*(weight*(.082+.091*run)-.135*brake)+.16*tuck+.14*cushion,
    tilt:-.049*shift-lateral*(weight*.125+dive*.23-.12*brake)-pivot*.085,
    twist:(.107*forward+.042*lateral)*swing+.19*pivot,
    shoulderBeat:sin(2*PI*phase)*weight,
    arm:forward*swing*(.51+.24*run)+lead*(.39*tuck+.15*push),
    tuck,cushion,spread:.14*abs(lateral)*weight+.25*tuck+.12*reachDown+.15*dive}
}

export const barrelLengths=[0,0,.26,.39,.7,.62,.86,0,0,0,0,.32,.418,.512,.746,.558,.753,.994,.82,.826,.81,.518,0,0]
export const drawTime=[0,.125,.10,.16,.23,.26,.32,.15,.15,.21,.09,.152,.136,.188,.252,.19,.286,.358,.297,.395,.37,.3,.17,.186]
function drawAmount(s,remaining){
  if(s.action==='shoot'&&(s.age||0)<.26)return 0
  return smoothstep(remaining,0,drawTime[s.weapon]||.126)
}
// Resample a quantised network draw clock at the render rate. Repeated
// snapshots never replay the start of the draw or stall its finish.
export function drawClock(){
  let last=-Infinity,index,end=-Infinity
  return (s,t)=>{
    const sample=s.stride?.[9],duration=drawTime[s.weapon]||.126
    if(index!==s.weapon||t<last){
      const start=index!==undefined&&t>last?duration:0
      end=t+(sample==null?start:sample*.001)
      index=s.weapon
    }else if(sample!=null)end=min(end,t+sample*.001)
    if(s.action==='shoot'&&(s.age||0)<.26)end=t
    last=t
    return max(clamp(s.stowing||0,0,1),drawAmount(s,end-t))
  }
}
const kickScale=[0,0,.72,.53,1.32,.86,1.18,0,0,0,0,1.06,.58,.48,1.01,.73,1.05,1.42,.94,.32,1.57,.92]
export function weaponKick(s){
  if(s.action!=='shoot'||!isGun(s.weapon))return 0
  const age=max(0,s.age||0)
  const recovery=[0,25,24,14,18,12,14][categoryOf(s.weapon)]
  // Distribute the impulse over the first two render frames without
  // delaying the muzzle flash or altering the firing interval.
  const rise=.025
  // On very short cycles the weapon is still raised when the next round
  // goes off. Match that residual instead of snapping back to low ready.
  const period=weapons[s.weapon].rate
  const start=period<.08?min(.62,Math.exp(-recovery*(period-rise))):.22
  return kickScale[s.weapon]*(age<rise?lerp(start,1,smoothstep(age,0,rise)):Math.exp(-recovery*(age-rise)))
}
const grips=[0,0,0,.105,.153,.148,.158,0,0,0,0,.017,.008,.128,.146,.126,.144,.158,.133,.162,.105,.139]
// Reload is timed against the server's remaining reload interval. The
// detachable box and support hand move together, even for late joiners.
export function clipPosition(index,remaining,duration=weapons[index]?.reload){
  const time=reloadPhase(index,remaining,duration)
  const pistol=categoryOf(index)===1,rocket=index===20,belt=index===19,drum=index===21,pump=index===4
  const reach=smoothstep(time,0,rocket?.13:.17)*(1-smoothstep(time,belt?.86:.8,1))
  const pull=smoothstep(time,rocket?.07:.18,pistol?.39:.43)*(1-smoothstep(time,belt?.65:.56,belt?.85:.79))
  const grip=grips[index],supportX=belt?.078:rocket?.057:.042
  const supportY=belt?.183:rocket?.021:pistol?-.014:.024
  const x=(belt?.034:0)+pull*(rocket?.139:drum?.163:belt?.103:.088)
  const y=(pistol?-.077:rocket?.096:belt?-.048:drum?-.03:pump?.034:-.016)-pull*(belt?.245:rocket?.27:.279)
  const z=(pistol?-.02:belt?.092:drum?.156:rocket?.18:pump?.14:min(.228,barrelLengths[index]*.31))+pull*(rocket?.08:-.046)
  const tilt=(pistol?.22:rocket||pump||drum||belt?0:-.12)+pull*(rocket?.76:pump?.94:belt?.19:.34)
  return {grip,supportX,supportY,reach,pull,x,y,z,tilt,time}
}

export function armStance(s,gait,stance,d,throwing){
  const vehicle=!!s.vehicle,dead=!s.hp,age=s.age||0
  const {brace,passenger,alarm,decel,lookTime,glance,gesture,heavy,baton,attack,side,
    finish,ready,wind,strike,follow,twist,jolt,guarded,released,charge,cast,through,armed,recoil}=stance
  const fit=vehicle&&lowSeat(s.kind)
  const rollPose=tumble(s)
  if(rollPose?.k){
    const k=rollPose.k
    return {raise:-.39-.7*k,shoulder:-.39-.7*k,flex:-1.9*k,sweep:-d*.55*k,flare:d*.12}
  }
  const selector=vehicle&&!passenger&&!saddle(s)&&shiftStyle(s.kind)
  if(vehicle&&!dead&&(fit||saddle(s)||gait.balance||selector)){
    // Inverse torso transform, then solve the shoulder and elbow in the
    // vertical plane through the grip. This keeps wrists anchored on turns.
    const shield=max(alarm,decel*.56,d<0?0:gesture*.79)
    const [x,y,z]=selector?driverGrip(s.kind,d,steeringRoll(s,false),s.gearPull):
      gait.balance?busGrip(d):!fit?riderGrip(s,d):passenger?
      [d*(.164+.019*shield),.414+.235*shield,.191-.31*shield]:
      seatedGrip(fit,d,steeringRoll(s,false))
    const {rx,ry,rz}=stance
    const a=x-stance.x,b=y-stance.y-gait.hip.y,c=z-stance.z
    const h=b*cos(rx)+c*sin(rx),f=c*cos(rx)-b*sin(rx)
    const v=a*cos(ry)-f*sin(ry),dz=a*sin(ry)+f*cos(ry)
    const dx=v*cos(rz)+h*sin(rz)-d*.26,dy=h*cos(rz)-v*sin(rz)-.221
    const length=clamp(hypot(dx,dy,dz),.022,.58198)
    const bend=acos(clamp((length*length-.294**2-.288**2)/(2*.294*.288),-1,1))
    const shoulder=atan2(.288*sin(bend),.294+.288*cos(bend))-atan2(hypot(dx,dz),-dy)
    let wrist=0
    if(!passenger&&s.gearPull){
      const load=abs(s.gearPull)
      if(selector)wrist=d<0?-.37*load:0
      else if(saddle(s))wrist=d>0?-.35*load:-.21*s.gearPull
    }
    return {raise:shoulder,shoulder,flex:-bend,sweep:atan2(dx,dz),flare:0,wrist}
  }
  const active=d===side
  const shoulder=vehicle?-1.12:armed?-1.25-(baton?max(-.44,s.pitch||0):(s.pitch||0))-recoil*.21:gait.arm*d
  const bend=vehicle?-.32:armed?-.53:-.24-.27*gait.weight-.44*gait.run
  let raise=lerp(shoulder,active?(heavy?.26:baton?-.26:-.47):-.84,ready)
  let flex=lerp(bend,active?-1.9:-2.02,ready)-.42*jolt
  let sweep=0,flare=armed?-.22:.092+gait.spread*(1-ready)
  if(active){
    // A precision strike follows the guarded player's reticle. Free
    // combinations retain their original alternating hooks.
    const pitch=attack&&s.aim?clamp((s.pitch||0)+(baton?.39:.47),baton?-.86+.57*gait.duck:-.88,.82):0
    raise=lerp(raise,-1.535-pitch,strike)
    flex=lerp(flex,-.071,strike)+min(0,follow)*.49
    // Counter-rotate the shoulder to keep the fist on the forward line during torso twist.
    sweep=d*(twist-.315)*strike-d*follow*(baton?.34:finish?.21:.07)
    flare=flare*(1-strike)+wind*(heavy||baton?.38:.17)
  }
  if(throwing){
    const throwingArm=d===-1,pitch=clamp(s.pitch||0,-.91,.98)
    if(throwingArm){
      const low=-.438+gait.arm*d*.45
      raise=lerp(low,-2.48-pitch*.15,charge)
      raise=lerp(raise,-1.57-pitch*.7,cast)+through*.43
      flex=lerp(-.912,-1.347,charge)+cast*.836-.28*jolt
      flare=.179+.456*charge-.312*through
      sweep=-.231*charge-.268*cast+.239*through
    }else{
      raise=lerp(gait.arm*d,-1.266-pitch*.39,charge)+cast*.464
      flex=lerp(flex,-.512,charge)-cast*.61
      flare=.098+.088*charge+.248*cast
    }
  }
  if(brace){
    raise=lerp(raise,s.airborne?-.78:-1.54,brace)
    flex=lerp(flex,s.airborne?-1.06:-.31,brace)
    flare=lerp(flare,s.airborne?.78:.35,brace)
  }
  if(passenger){
    const elbowRest=d>0?glance:gesture
    raise=lerp(-.43-.21*elbowRest-.32*decel,-1.23,alarm)
    flex=lerp(-.94-(d>0?.48:1.1)*elbowRest,-1.98,alarm)
    flare=lerp(.046+(d>0?.177:-.13)*elbowRest,-.215,alarm)
    sweep=d*-.17*alarm+elbowRest*(d>0?.14:-.27+.073*sin(lookTime*15))
  }
  if(guarded){
    raise=-.65-.1*d-.18*jolt
    flex=-2.18+.22*jolt
    flare=-.29
    sweep=-d*.24
  }
  if(dead){
    const fall=smoothstep(age,0,.46)
    raise=lerp(raise,.026,fall)
    flex=lerp(flex,-.052,fall)
    flare=lerp(flare,.42+.13*d,fall)
  }
  return {raise,flex,sweep,flare:d*(flare+.23*jolt),shoulder}
}

export function recoveryStance(s,time=s.age||0){
  if(s.swimming&&s.climb>0)return climbPose(s.climb)
  if((s.parachute||s.canopy==='step'||s.canopy==='roll')&&!s.swimming){
    const landing=!s.parachute
    const t=s.chuteTime??time,steer=s.bankInput||0,trim=s.trimInput||0
    const roll=s.canopy==='roll',u=clamp(t/(roll?.55:.35),0,1)
    const fold=landing?sin(PI*u):0,run=landing?sin(4*PI*u)*(1-u):0
    const load=s.skydive?0:smoothstep(t,.1,.6)
    const dive=landing?0:1-load,glide=clamp((s.speed||0)/8.6,0,1)
    const swing=sin(max(0,t-.23)*10)*Math.exp(-max(0,t-.23)*3.5)*load
    const pull=s.skydive?0:1-smoothstep(t,.12,.34)
    const flare=s.flare||0,brake=max(0,-trim,flare)
    const angle=landing?(roll?2*PI*smoothstep(u,0,1):.32*fold):lerp(
      -.11+.19*trim-.46*swing-.17*flare,1.37+.11*trim,dive)
    return {time:t,air:true,load,glide,swing,dive,steer,trim,pull,brake,flare,landing,fold,rollOver:roll,run,u,
      y:landing?.84-(roll?.39:.17)*fold+.035*abs(run):.88-.073*load+.14*swing,
      angle,roll:landing?-.12*fold:dive*steer*.489+load*(.28*(s.pendulum||0)-.055*steer+.025*sin(t*2.17)),
      neck:landing?(roll?.48*fold:-.14*fold):lerp(.1,-.86,dive)}
  }
  if(s.swimming&&s.ring)return {swim:true,ring:true,stroke:0,beat:time*5.2,time,
    y:1.1+.035*sin(time*5.2),angle:-.23,roll:.04*sin(time*2.6)}
  const swim=s.swimming,stroke=swim?min(1,(s.speed||0)*.42):0,beat=time*5.2
  const plunge=swim&&time<.78?sin(PI*time/.78)*(1-time/.78):0
  return {swim,stroke,beat,time,plunge,y:swim?1.02+.04*sin(beat)-.14*plunge:.84,
    angle:swim?.38+stroke*.61+.6*plunge:-.13,roll:swim?.13*sin(beat):.034*sin(time*3)}
}
export function recoveryLimb({swim,ring,plunge=0,stroke,beat,time,climb,air,load,glide,swing,dive,steer,trim,pull,brake,flare,landing,fold,rollOver,run},d){
  if(air){
    if(landing){
      const tuck=rollOver?fold:0
      return {raise:-.28-.91*tuck+d*run*.65,sweep:.04*d,flare:d*(.15+.17*fold),flex:-.44-1.06*tuck,
        swing:-.1-(rollOver?1.35:.71)*fold-.45*d*run,roll:d*.1,bend:.16+(rollOver?2.02:1.13)*fold+.28*d*run,pitch:0}
    }
    const down=clamp(brake+.87*d*steer,-.24,1)
    const shake=dive*.035*sin(time*39+2*d),reach=d>0?pull:0
    return {
      raise:lerp(-2.57+1.02*down+.07*d*sin(time*2.17),.17+.45*trim+shake,dive)+.34*reach,
      sweep:d*(.06+.41*dive),flare:d*lerp(.54,1.52-.63*trim-1.22*reach+shake,dive),
      flex:lerp(-.88-.34*down+.1*swing,-.54-1.1*reach-shake,dive),
      swing:lerp(-.37-.33*glide+.17*swing+.104*d*sin(time*2.4),.07+shake,dive)-.18*flare,
      roll:d*(.16+.24*dive+.045*sin(time*1.8)),bend:.58+.27*glide-.15*swing-.56*flare+shake,
      pitch:.13+.09*glide-.17*flare
    }
  }
  if(climb)return climbLimb(climb,d)
  const phase=beat+(d<0?PI:0)
  if(ring)return {raise:-.32,sweep:.09*d,flare:d*1.15,flex:-.52,
    swing:-1.06+.09*sin(phase),roll:.12*d,bend:.89+.12*cos(phase),pitch:-.2}
  return {raise:swim?-.65-1.42*plunge+(.43+stroke*1.77)*sin(phase):-2.54,
    sweep:swim?.4*cos(phase):.04*d,flare:d*(swim?.83+.37*cos(phase):.49),
    flex:swim?-.93-.43*sin(phase):-.94,
    swing:swim?.47*cos(phase*1.6):-.35+d*.11*sin(time*3),
    roll:d*(swim?.11:.22),bend:swim?.46+.72*plunge+.36*cos(phase*1.6):.4,
    pitch:swim?-.29:.13}
}

// Same Euler orders and pivots as the drawable bones. Weapons, helmets,
// armour, backpacks and the chute are never added to the ray geometry.
function xyz(rx,ry,rz,base){
  const a=cos(rx),b=sin(rx),c=cos(ry),d=sin(ry),e=cos(rz),f=sin(rz)
  return (x,y,z)=>{
    const u=e*x-f*y,v=f*x+e*y,w=c*z-d*u
    return {x:base.x+c*u+d*z,y:base.y+a*v-b*w,z:base.z+b*v+a*w}
  }
}
function armVector(a,length,flex){
  // YXZ followed by the elbow hinge.
  const k=-length*cos(flex),z=-length*sin(flex)
  const x=-k*sin(a.flare),y=k*cos(a.flare)
  const w=sin(a.raise)*y+cos(a.raise)*z
  return {x:cos(a.sweep)*x+sin(a.sweep)*w,y:cos(a.raise)*y-sin(a.raise)*z,z:cos(a.sweep)*w-sin(a.sweep)*x}
}
function legVector(b,length,angle){
  // YZX followed by the knee hinge.
  const h=-length*cos(angle),z=-length*sin(angle),x=-h*sin(b.roll)
  return {x:cos(b.yaw)*x+sin(b.yaw)*z,y:h*cos(b.roll),z:cos(b.yaw)*z-sin(b.yaw)*x}
}
function plus(p,q){return {x:p.x+q.x,y:p.y+q.y,z:p.z+q.z}}
// The support hand follows a moving pump, the normal grip or the feed itself.
// All distances are local metres. A partial reload may be interrupted at any frame.
export function supportPoint(clip){
  const t=clip.reach
  return {
    x:lerp(clip.supportX,clip.x+.032,t),
    y:lerp(clip.supportY,clip.y-.05*cos(clip.tilt),t),
    z:lerp(clip.grip,clip.z-.05*sin(clip.tilt),t)
  }
}
export function heldClip(s,duration){
  const clip=clipPosition(s.weapon,s.reload||0,duration)
  clip.carry=clip.reach
  if(s.reload&&weapons[s.weapon].individual){
    // The free hand feeds each shell. The stock stays in one working pose
    // until the final insert, including partial magazines.
    const elapsed=s.stride?.[11]!=null?s.stride[11]*.001-s.reload:
      s.action==='reload'?s.age??0:weapons[s.weapon].reload-s.reload
    clip.carry=smoothstep(min(elapsed,s.reload),0,.14)
  }
  if(s.weapon===WEAPON.SHOTGUN&&s.action==='shoot'&&!s.reload){
    const age=s.age||0
    clip.grip-=.048*smoothstep(age,.047,.155)*(1-smoothstep(age,.155,.32))
  }
  return clip
}
function reachArm(x,y,z,d,flare){
  const dx=x-d*.26,dy=y-.221,r=hypot(dx,z)
  const bend=acos(clamp((r*r+dy*dy-.294**2-.288**2)/(2*.294*.288),-1,1))
  const k=.294+.288*cos(bend)
  flare=d*min(flare,Math.asin(min(1,r*.98/k)))
  const lateral=k*sin(flare),front=sqrt(max(0,r*r-lateral*lateral))
  return {raise:atan2(.288*sin(bend),k*cos(flare))-atan2(front,-dy),
    flex:-bend,sweep:atan2(dx,z)-atan2(lateral,front),flare}
}
export function gunStance(s,gait,stance,clip,draw,wall){
  const index=s.weapon,cat=categoryOf(index),sidearm=cat===1,rotary=index===WEAPON.GATLING,rocket=index===WEAPON.ROCKET
  const {recoil,jolt}=stance,age=s.age||0,change=clip.carry??clip.reach
  const lifted=max(gait.aimBlend??+!!s.aim,rotary?s.spin||0:0)
  const loose=1-lifted,travel=gait.run*loose,beat=(gait.shoulderBeat+.8*gait.arm)*(1-.72*lifted)
  const pitch=clamp(s.pitch||0,-1,1.04)
  const shock=gait.tuck*.066+gait.cushion*.085+.112*jolt
  const fold=max(wall,draw,tumble(s)?.k||0)
  const carry=rotary?.08+.017*(s.spin||0)*sin(age*59):.153
  const aim=rotary?.162:rocket?.068:sidearm?.125:.163
  let x=sidearm?-.084:rocket?-.248:rotary?-.115:-.133
  let y=rotary?-.035+.037*lifted:rocket?.249-.026*loose:sidearm?.085+.118*lifted:.16+.067*lifted
  let z=sidearm?.399:rocket?.233:rotary?.345:index===17?.321:.298
  x+=.021*beat-.03*travel-.032*abs(sin(pitch))*(sidearm?0:1)
  y+=sin(pitch)*aim+.016*beat-.055*travel+.017*recoil-.27*shock
  z+=aim*(cos(pitch)-1)-.037*recoil-.064*travel-.042*shock+.017*beat
  let rx=carry*loose+.44*travel-.04*beat-.123*recoil-pitch-stance.rx+shock
  let ry=-stance.ry-.17*travel+.032*beat
  // Rotate the working side out for the off hand. Keep the magazine in
  // front of the chest when the barrel is lowered for a reload.
  rx=lerp(rx,rocket?-.19:.037,change)
  ry=lerp(ry,rocket?.095:.56,change)
  x=lerp(x,rocket?-.198:-.148,change)
  y=lerp(y,rotary?.025:cat===5?.115:.155,change)
  z=lerp(z,sidearm?.377:cat===5?.288:.249,change)
  const long=barrelLengths[index]>.64
  // Cant the sight away from the cheek at steep elevation. Counter-rotate
  // by the torso pitch, preserving the barrel line throughout the move.
  const high=cat===5?smoothstep(-rx,.115,.812):smoothstep(-rx,.28,.97)
  const tail=smoothstep(rx,.27,.88)
  x-=high*(sidearm?.029:rotary?.063:.089)+(rocket?.092:.027)*tail
  y-=high*(sidearm?.023:.089)
  z-=high*(sidearm?.009:.025)
  const rz=lerp(.21*change-.042*beat-.17*travel+.328*high-.19*tail,-.174,fold)
  x=lerp(x,-.247,fold)
  y=lerp(y,-.064,fold)
  z=lerp(z,.181,fold)
  rx=lerp(rx,1.747-stance.rx,fold)
  ry=lerp(ry,(long?.78+.41*gait.duck:.391),fold)
  const orient=xyz(rx,ry,rz,{x:0,y:0,z:0})
  if(long||gait.duck||gait.cushion){
    // At steep depression the long muzzle can reach the ground before
    // the avatar's boots. Raise both grips in world-up without changing
    // the aim vector or the line traced by the server.
    const tip=orient(0,.096,barrelLengths[index])
    const c=cos(stance.rx),a=sin(stance.rx),b=sin(stance.ry),d=sin(stance.rz),e=cos(stance.rz)
    const ux=c*d+a*b*e,uy=c*e-a*b*d,uz=-a*cos(stance.ry)
    const height=gait.hip.y+stance.y+ux*(x+tip.x)+uy*(y+tip.y)+uz*(z+tip.z)
    const lift=max(0,(rotary?.109:rocket?.089:index===21?.075:.049)-height)
    x+=lift*ux;y+=lift*uy;z+=lift*uz
  }
  const palm=supportPoint(clip)
  const v=orient(palm.x,palm.y,palm.z)
  // Fit the rigid pair of grips to *both* arm reaches before solving the
  // elbow hinges. Moving the whole tool preserves both contact points.
  for(let pass=0;pass<4;pass++){
    let changed=false
    for(let d=-1;d<=1;d+=2){
      const dx=x+(d<0?0:v.x)-d*.26,dy=y+(d<0?0:v.y)-.221,dz=z+(d<0?0:v.z)
      const distance=hypot(dx,dy,dz)
      if(distance>.5817){
        const scale=.5816/distance-1
        x+=dx*scale;y+=dy*scale;z+=dz*scale;changed=true
      }
    }
    if(!changed)break
  }
  const flare=.123+.09*travel+.08*change+.07*jolt+.032*beat
  return {x,y,z,rx,ry,rz,left:reachArm(x,y,z,-1,flare),right:reachArm(x+v.x,y+v.y,z+v.z,1,flare)}
}
// Carry the exact held grip and barrel transformations through the spine.
// A close wall is tested against the extended firing pose, before folding.
export function weaponTip(s){
  const k=s.weapon
  if(!barrelLengths[k]||s.vehicle||s.swimming||s.parachute)return
  const gait=lowerStance(s,s,s.yaw||0,[{d:-1},{d:1}],undefined,Infinity)
  const clip=heldClip(s),pose=upperStance(s,gait,null,clip?.carry||0)
  if(pose.brace)return
  const rig=gunStance(s,gait,pose,clip,0,0)
  const tip=xyz(rig.rx,rig.ry,rig.rz,rig)(0,k===WEAPON.GRENADE_LAUNCHER?.091:.096,barrelLengths[k])
  const local=xyz(pose.rx,pose.ry,pose.rz,plus(gait.hip,pose))(tip.x,tip.y,tip.z)
  const c=cos(s.yaw||0),a=sin(s.yaw||0)
  return {x:s.x+c*local.x+a*local.z,y:s.y+local.y,z:s.z+c*local.z-a*local.x}
}

export function humanVolumes(s,throwing,reload=0,muzzleGap=s.muzzleGap??Infinity){
  const limbs=[{d:-1},{d:1}],gait=lowerStance(s,s,s.yaw||0,limbs,undefined,muzzleGap)
  const gun=(!s.vehicle||s.rideGun)&&s.hp!==0&&barrelLengths[s.weapon],clip=gun&&heldClip(s,reload||undefined)
  const changing=clip?.carry||0
  const draw=gun?drawAmount(s,(s.stride?.[9]||0)*.001):0
  const wall=gun?1-smoothstep(muzzleGap,.25,gun+.71):0
  const a=upperStance(s,gait,throwing,changing)
  const rig=gun&&!a.brace?gunStance(s,gait,a,clip,draw,wall):null
  let hip=gait.hip,body=p=>p
  const roll=tumble(s)
  if(roll){
    const {x,z,k,angle}=roll,c=cos(angle),q=sin(angle)
    body=p=>{
      const u=p.x-hip.x,v=p.y-hip.y-.2*k,w=p.z-hip.z,d=(1-c)*(x*u+z*w)
      return {x:hip.x+c*u-q*z*v+x*d,y:lerp(hip.y,.64,k)+c*v+q*(z*u-x*w),z:hip.z+c*w+q*x*v+z*d}
    }
  }
  const recovery=!s.vehicle&&(s.swimming||s.parachute||s.action==='chuteRoll'||s.action==='chuteStep')&&recoveryStance(s)
  if(recovery){
    hip={x:0,y:recovery.y,z:0}
    const rotate=xyz(recovery.angle,0,0,hip)
    body=p=>rotate(p.x,p.y-hip.y,p.z)
    a.rx=a.ry=a.x=a.z=0;a.y=.24;a.rz=recovery.roll
  }
  const spine=xyz(a.rx,a.ry,a.rz,plus(hip,a)),point=(x,y,z)=>body(spine(x,y,z))
  const parts=[]
  function add(part,p,rx,ry=rx,rz=rx){
    parts.push({x:p.x,y:p.y,z:p.z,rx,ry,rz,part})
  }
  // A short chain follows each segment through a bend. The first contact
  // wins even if it is a forearm guarding a far more vulnerable point.
  function link(part,p,q,r,n){
    const x=(q.x-p.x)/n,y=(q.y-p.y)/n,z=(q.z-p.z)/n
    const rx=sqrt(r*r+x*x*.52),ry=sqrt(r*r+y*y*.52),rz=sqrt(r*r+z*z*.52)
    for(let i=.5;i<n;i++)
      parts.push({x:p.x+i*x,y:p.y+i*y,z:p.z+i*z,rx,ry,rz,part})
  }
  const reclined=s.vehicle&&lowSeat(s.kind)
  if(reclined){
    const face=xyz(a.hx,a.hy,a.hz,{x:0,y:.503,z:.018})(0,.015,0)
    add('head',point(face.x,face.y,face.z),.165,.201,.171)
  }else add('head',point(0,.518,.018),.165,.201,.171)
  add('neck',point(0,.31,0),.077,.079,.075)
  add('chest',point(0,.19,0),.262,.09,.181)
  add('chest',point(0,.212,-.112),.227,.079,.144)
  add('chest',point(0,.113,0),.227,.126,.161)
  add('belly',point(0,-.046,0),.235,.132,.165)
  add('belly',point(0,-.152,0),.237,.089,.159)
  for(const b of limbs){
    const {d}=b
    const arm=rig?(d<0?rig.left:rig.right):armStance(s,gait,a,d,throwing)
    if(recovery){
      const pose=recoveryLimb(recovery,d)
      Object.assign(arm,pose)
      b.swing=pose.swing;b.roll=pose.roll;b.bend=pose.bend;b.yaw=b.grade=b.hipZ=0
      b.pitch=pose.pitch+b.swing+b.bend
    }
    const shoulder={x:d*.26,y:.221,z:0},at=p=>point(p.x,p.y,p.z)
    const elbow=plus(shoulder,armVector(arm,.294,0))
    const fist=plus(elbow,armVector(arm,.288,arm.flex))
    add('arm',at(shoulder),.095)
    link('arm',at(shoulder),at(elbow),.088,3)
    add('arm',at(elbow),.085)
    link('arm',at(elbow),at(fist),.073,3)
    add('arm',at(fist),.07+.012*a.ready,.081,.072+.015*a.ready)
    const upper={x:hip.x+d*.117,y:hip.y,z:hip.z+b.hipZ}
    const knee=plus(upper,legVector(b,thigh,b.swing))
    const ankle=plus(knee,legVector(b,shin,b.swing+b.bend))
    link('thigh',body(upper),body(knee),.102,3)
    add('shin',body(knee),.098)
    link('shin',body(knee),body(ankle),.084,4)
    const pitch=b.pitch+(s.vehicle?b.swing+b.bend:0)+b.grade*cos((s.yaw||0)+b.yaw+(b.axis||0))
    for(const z of [-.012,.074,.157])
      add('foot',body(plus(ankle,{x:z*sin(b.yaw),y:-.007-z*sin(pitch),z:z*cos(b.yaw)*cos(pitch)})),.093,.084,.082)
  }
  return parts
}
