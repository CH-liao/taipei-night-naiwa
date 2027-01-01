import {barrierTrace,barrelBlock} from './shot-path.js'
import {channelBounds,wetAt} from './world-coast.js'
import {isGunner,gunPose,sightPivot,bombImpact} from './gunnery.js'
import {hardpoints,hingeReach} from './mount-data.js'
import {cornerDistance} from './sky-collision.js'
import {isMelee,isGun,isSniper,scopePower,weapons} from './arsenal.js'
import {stepSeconds,ticksPerPacket} from './sync.js'
import {Vector3,Euler,Quaternion} from 'three'
import {lowSeat} from './seat-posture.js'
import {busStand} from './utility-bus.js'
import {vehiclePose} from './rules.js'
import {cameraCar,contactRange,eyeHeight,rayBox,seatPose,traceDeck,traceScene,craftSpecs,roadSpecs as vehicleStats} from './rules.js'
import {craftBlocked} from './flight.js'
import {blockedByWall} from './driving.js'
import {motorBounds} from './roadside.js'
import {nearbyWalls,ground,water} from './map.js'
import {seaFloor} from './fleet-craft-physics.js'
import {deckPose,smoothDeck} from './fleet-craft-deck.js'
import {transferPose} from './boarding.js'
import {boardingBend,easePhase,roofTuck} from './boarding-motion.js'
import {ridingPitch} from './look.js'

const dynamics=['pitch','bank','rpm','steer','spin','slip','braking','accel','lateral','speed','spring','pitchRoad','bankRoad','deploy','gear','turret','elevation','recoil','boom','elbow','bucket','hitch','flightPitch','lift','dive','sway']
const gliding=[7.3,0,1.68,65],diving=[7.6,0,1.45,78]
const interval=stepSeconds*ticksPerPacket
// Side clearance, start of the lift and handover to the roof sight.
const periscopes={
  military:[1.57,.46,.685],tank:[2.66,.373,.686],apc:[1.98,.45,.69],
  mech:[2.63,.43,.69],railtank:[2.39,.48,.69],ufo2:[3.83,.43,.69],spider:[3.34,.46,.68],skyfort:[5.52,.43,.68]
}
const fighterEye={eyeY:1.06,eyeZ:0}
// The solo rider lens sits over the saddle and travels with its bank. A
// tucked sport rider sees over a much lower screen than a cruiser rider.
const riderEye={
  bike:{eyeY:1.06,eyeZ:-.064},superbike:{eyeY:.855,eyeZ:-.064},naked:{eyeY:.912,eyeZ:-.064},
  dirtbike:{eyeY:.919,eyeZ:-.064},cruiser:{eyeY:.978,eyeZ:-.064},motogp:{eyeY:.811,eyeZ:-.064}
}
const {sin,cos,atan2,min,max,hypot,abs}=Math

export function cameraAnchor(cars,me,view,craft,time){
  const id=me.transfer?.id??me.vehicle
  const ride=cars.get(id)??craft?.get(id)
  view.rideYaw=ride?.yaw
  if(ride&&me.transfer&&Number.isFinite(time))return transferPose(me.transfer,ride,time)
  return ride?seatPose(ride,me.seat):view.pos
}

// Keep interpolation history and unpacked packets immutable. Names, culling
// bounds and the rendered joints use the same fractional route sample.
export function boardingPlayers(players,cars,craft,time,me,pos){
  let result=players
  for(const a of players.values()){
    const plan=a.transfer
    if(!plan)continue
    const ride=cars.get(plan.id)??craft?.get(plan.id)
    if(!ride)continue
    const frame=a.id===me.id&&pos?.phase!=null?pos:transferPose(plan,ride,time)
    if(result===players)result=new Map(players)
    result.set(a.id,{...a,x:frame.x,y:frame.y,z:frame.z,yaw:frame.yaw,transferPose:frame})
  }
  return result
}

// A point ray jumps from full extension to the near face as a pillar
// crosses it. Also test a widening envelope around the path: a camera arm
// of length L needs (L-t)/slope clear space at distance t from the player.
// The tightest point anticipates occlusion before the centre line hits.
function wallRange(o,d,length,poles,exterior=false,saddle=0,walk=false,walker=false){
  const slope=1.42,margin=.145,near=.079
  let hard=min(length,traceDeck(o,d,near)-.052),soft=length
  for(const b of nearbyWalls(o.x,o.z,length+.3)){
    if(b.signal&&poles?.has(b.signal))continue
    const x=o.x-b.x,z=o.z-b.z,w=b.w/2,l=b.d/2
    if(Math.abs(x)>w+length+.3||Math.abs(z)>l+length+.3)continue
    const y=o.y-b.base-b.h/2,h=b.h/2
    if(Math.abs(y)>h+length+.3)continue
    hard=min(hard,rayBox(o,d,b,near)-.052)
    // Start retracting before the lens sweeps across a polished display roof.
    // The physical wall and firing rays retain the actual exhibit height.
    // Shop signs and balconies project beyond the collision slab. Allow
    // space on approaches without pulling a passing car into the wall.
    // A rising chase arm clears a roof as the spider crests. Keep the
    // real lens sweep, but do not mistake that roof for a shop front.
    if(walker&&d.y>=0&&y>h+.15)continue
    const facade=exterior&&b.h>4&&b.w>=4&&b.d>=4&&o.y-b.base<10
    // A low, level walking lens fits below the awning. Ease in extra
    // clearance as a rising boarding camera nears its lower edge.
    const sign=b.shopSign?easePhase(o.y+max(0,d.y)*length,b.base-.67,b.base-.18):0
    const shoulder=sign?margin+.42*sign:facade?margin+exterior*(min(1.92,max(margin,.82*max(abs(x)-w,abs(z)-l)))-margin):b.exhibit?.445:b.signal&&exterior?margin+.78*exterior:margin
    if(facade)hard=min(hard,rayBox(o,d,b,shoulder)-.052)
    // A wall in front of the player must not collapse a chase arm
    // extending away from it. Fade only the anticipatory margin, keeping
    // the hard clip above for any ray that actually enters the geometry.
    let away=0
    // Crossing the end of a wall changes which axes separate the camera
    // pivot from the box. Blend that axis out over the approach instead
    // of switching the entire soft clearance cone in a single frame.
    if(abs(x)>w)away=max(away,min(Math.sign(x)*d.x,walk?.08+.34*(abs(x)-w):1))
    if(abs(z)>l)away=max(away,min(Math.sign(z)*d.z,walk?.08+.34*(abs(z)-l):1))
    if(b.cuts)for(const p of b.cuts){
      if(p.nx*o.x+p.nz*o.z>p.k)away=max(away,p.nx*d.x+p.nz*d.z)
    }
    const release=length*easePhase(away,.08,.78)
    if(release>=soft)continue
    const radius=soft/slope+shoulder
    if(rayBox(o,d,b,radius)>soft)continue
    // A rider can be right under a shop sign while the arm extends
    // clear of it. Limit the predictive contraction only when the whole
    // inner span is separated from this wall along a common axis.
    let floor=0
    if(saddle){
      const span=min(3.45,length)
      const gap=max(abs(x)-w+min(0,Math.sign(x)*d.x*span),
        abs(z)-l+min(0,Math.sign(z)*d.z*span),abs(y)-h+min(0,Math.sign(y)*d.y*span))
      floor=span*saddle*easePhase(gap,.12,.55)
    }
    for(let t=0;t<soft&&floor<soft;t+=.082){
      const gap=max(0,Math.abs(x+d.x*t)-w-shoulder,Math.abs(z+d.z*t)-l-shoulder,
        (sign?3.8-2.8*sign:b.signal&&exterior?1.38:3.8)*(Math.abs(y+d.y*t)-h-shoulder),
        b.cuts?cornerDistance(b,o.x+d.x*t,o.z+d.z*t)-shoulder:0)
      soft=min(soft,max(floor,t+slope*gap+release))
    }
  }
  return {hard:max(0,hard),soft:max(0,min(soft,hard))}
}

// Back, shoulder, lift and vertical lens angle. Offsets change the composition
// by parallax alone. The viewing direction and the shot always share yaw/pitch.
const driving=[6.7,0,1.3,70],scoped=[.42,0,0]
const aiming=[1.55,.43,.115,44],standing=[3.92,0,.64,60]
const largeRide=[10.6,0,1.85,72],runway=[13.8,0,2.15,72],bikeAim=[4.85,.4,.58,58]
const setting=(value,defaultValue,lo,hi)=>Number.isFinite(value)?max(lo,min(hi,value)):defaultValue

const mounts={
  frigate:[49,0,7,74],mirage:[16,0,2.2,72],hive:[48,0,8.1,72],salvo:[17,0,3.3,72],mammoth:[21,0,5.25,70],fang:[10,0,1.9,71],
  yacht:[24,0,3.6,72],semi:[22,0,3.1,72],bus:[19,0,2.9,72],tandem:[19,0,3.4,72],
  b2:[25,0,3.6,72],bizjet:[19,0,3.3,72],gunship:[14,0,2.4,72],stealth:[14,0,2.2,72],
  military:[9.5,0,1.62,72],excavator:[12.3,0,2.02,72],tank:[12,0,1.72,72],
  apc:[13,0,2.1,72],firetruck:[14,0,2.2,72],ambulance:[10.7,0,1.65,72],
  armored:[11,0,1.83,72],jetpack:driving,maglev:driving,jetski:driving
}
// Minimum chase length, silhouette height and half-length in metres.
// Frame from the chassis centre, independent of the gun's traverse and target depth.
const gunViews={
  lumen:driving,invert:[12,4.6,4],kraken:[24.9,7.3,8],voidwalker:[20.7,7.3025,6.9],seawolf:[14,3.6,4.1],sub:[17,4.8,4.8],
  falcon:[12,3.8,3],tractor:[12,3.8,3],storm:[13,4.1,3.5],
  frigate:[57,11,19],mirage:[19,2.7,5],hive:[52.5,12,16.5],salvo:[17,4.8,4.8],mammoth:[21,6.75,5.25],fang:[10.6,2.3,2.52],
  hovercar:[10.2,2.2,2.48],mech:[20,7.6,2.3],spider:[16.5,4.15,3.3],railtank:[15,3.9,3.7],skyfort:[38,7,10.4],b2:[26,3.1,8.9],ufo2:[12,3.8,3],ufo:[9.2,2.15,2.36],heli:[11.2,2.85,3.1],tandem:[21,4.7,6.1],bizjet:[22,4.7,7],
  skycar:[11.9,1.7,2.55],jetpack:[5.4,2.2,.7],
  tank:[14.6,3.56,3.6],apc:[14.5,4,4],military:[12,3.8,3],
  gunship:[19,3.7,5.3],jet:[17,2.6,4.2],stealth:[19,2.7,5],
  vtol:[15,2.5,3.5],hoverbike:[7,2.18,1.6]
}
// Fit the oriented hull in the lower part of the lens. At depth D+z,
// projected height is (y-rise)/(tan(fov/2)*(D+z)). Bound the top and
// bottom separately so that both near corners and steep dives are safe.
function chaseEnvelope(){
  const centre=new Vector3(),right=new Vector3(),vertical=new Vector3(),delta=new Vector3()
  const ideal=new Vector3(),point=new Vector3(),pose=new Euler(0,0,0,'YXZ')
  return (v,spec,origin,dir,arm,yaw,pitch,fov,aspect)=>{
    const h=gunViews[v.kind]?.[1]??(spec.bike?2:spec.height)
    const half=Math.max(spec.d*.5,gunViews[v.kind]?.[2]??0)
    // Leave room for the control strip and for the tail in narrow windows.
    const t=Math.tan(fov*Math.PI/360),top=.155,bottom=.84+min(.145,max(0,aspect-.96)*.36)
    vertical.set(-sin(pitch)*sin(yaw),cos(pitch),-sin(pitch)*cos(yaw))
    right.set(-cos(yaw),0,sin(yaw))
    centre.copy(v);centre.y+=h*.5
    const {pitch:tilt,lean}=vehiclePose(v)
    pose.set(tilt,v.yaw||0,lean)
    let high=-Infinity,low=Infinity,wide=0,front=0
    for(let i=0;i<8;i++){
      const x=i&1?spec.w*.5:-spec.w*.5,y=i&2?h:0,z=i&4?half:-half
      point.set(x,y,z).applyEuler(pose);point.y-=h*.5
      const up=point.dot(vertical),depth=point.dot(dir)
      high=max(high,up+top*t*depth)
      low=min(low,up+bottom*t*depth)
      wide=max(wide,abs(point.dot(right))/(.86*t*aspect)-depth)
      front=max(front,-depth)
    }
    delta.copy(origin).add(arm).sub(centre)
    const back=max(-delta.dot(dir),wide,front+.65,(high-low)/((bottom-top)*t))
    const rise=max(high+top*t*back,min(low+bottom*t*back,
      max(.43*t*back,min(.65*t*back,delta.dot(vertical)))))
    const side=Math.sign(delta.dot(right))*min(abs(delta.dot(right)),.1*t*aspect*back,max(0,back-wide)*t*aspect)
    return ideal.copy(centre).addScaledVector(dir,-back).addScaledVector(vertical,rise).addScaledVector(right,side)
  }
}


// Follow the open exit before the hatch closes behind the pilot.
const outwardExit=new Set(['hive','frigate','mirage','mech','skyfort','skycar','bizjet','tandem','heli','vtol','railtank','hovercar'])

// A person steps backwards off the lift facing the vehicle. Look over
// the departing shoulder instead of tracking the chest into the wall.
// In the Skycar first clear the dash through the forward quarter pane,
// then follow the rising head out over the open side.
function exitLook(frame,v,plan){
  const t=frame.phase,car=plan.kind==='skycar'
  const outward=car?1.16+.37*(1-easePhase(t,.54,.862)):1.51
  let heading=v.yaw+plan.side*outward
  if(frame.approaching)heading=frame.routeYaw
  else if(!plan.lead&&t<.257&&frame.access){
    const dx=plan.foot.x-v.x,dz=plan.foot.z-v.z
    const across=plan.side*(dx*cos(v.yaw)-dz*sin(v.yaw))-frame.access.station
    const along=dx*sin(v.yaw)+dz*cos(v.yaw)-frame.access.landing
    heading+=plan.side*(atan2(max(.47,across),along)-outward)*(1-easePhase(t,0,.257))
  }
  const tilt=car?-.1+.175*easePhase(t,.475,.761)-.292*easePhase(t,.021,.26)*(1-easePhase(t,.41,.56)):
    -.09+.09*easePhase(t,.64,.95)-.371*easePhase(t,.02,.26)*(1-easePhase(t,.465,.682))
  return {heading,tilt,speed:car?7.99:6.36,ramp:easePhase(1-t,0,.043)}
}

// Keep a walk around the far bumper on the outside of the car. A helmet
// view follows the walk, while an exterior view orbits the chassis. Work
// on the same heading that look.board will inherit; manual input takes
// over the corresponding axis for the rest of this transfer.
function pullLook(){
  let source,start,lastYaw,lastPitch,manualYaw,manualPitch
  const arc=x=>atan2(sin(x),cos(x))
  return (view,frame,v,plan,first,dt)=>{
    if(!plan||!frame||!v||view.rear||view.settings?.steady||view.settings?.follow==='off'){
      source=null
      return false
    }
    if(source!==plan.id||start!==plan.start){
      source=plan.id
      start=plan.start
      manualYaw=manualPitch=false
    }else{
      if(abs(arc(view.yaw-lastYaw))>1e-6)manualYaw=true
      if(abs(view.pitch-lastPitch)>1e-6)manualPitch=true
    }
    const t=frame.phase,grab=frame.pullTarget
    const radial=atan2(v.x-frame.x,v.z-frame.z)
    const seat=plan.victim?easePhase(t,.398,.881):easePhase(t,.465,.934)
    const opening=v.yaw-plan.side*(Math.PI/2)
    let heading=radial+arc(opening-radial)*easePhase(t,plan.victim?.193:.06,plan.victim?.344:.24)
    if(first){
      heading=frame.yaw
      if(grab){
        const target=atan2(grab.x-frame.x,grab.z-frame.z)
        heading+=arc(target-heading)*easePhase(frame.pull,0,.177)*(1-easePhase(frame.pull,.566,.85))
      }
    }else if(plan.kind==='vtol'&&plan.out){
      // A pilot walking out below the inlet must remain in front of
      // the duct. Hand this bearing back to walking at the last step.
      heading=v.yaw-plan.side*2.58
    }else if(t>=.344)heading=opening
    if(plan.victim&&!first){
      // A straight side view puts both helmets on the same screen ray.
      // Look over the rear shoulder until the released driver steps away.
      const orbit=plan.style==='bike'?1.14:v.kind==='sport'?1.01:-.65
      heading+=plan.side*orbit*easePhase(t,.219,.353)*(1-easePhase(t,.4,.68))
    }
    heading+=arc(v.yaw-heading)*seat
    const reach=easePhase(t,.184,.363)*(1-easePhase(t,.404,.724))
    const endPitch=first?ridingPitch(v.kind)??-.055:-.14
    const pitch=first?-.091-.192*reach:plan.victim?-.259-.208*reach:frame.access?-.095:-.22
    const leaving=first&&plan.out&&outwardExit.has(plan.kind)
    const exit=leaving?exitLook(frame,v,plan):null
    if(exit)heading=exit.heading
    let tilt=exit?exit.tilt:pitch+(endPitch-pitch)*seat
    if(first&&!plan.out&&plan.seat===0&&frame.access?.low){
      // Look ahead to the steering rim as the hips drop past the side bolster.
      if(plan.kind==='f1'||plan.kind==='gt1'){
        heading+=plan.side*.56*easePhase(t,.326,.432)*(1-easePhase(t,.522,.684))
        tilt+=.202*easePhase(t,.395,.531)*(1-easePhase(t,.56,.65))
      }else if(plan.kind==='hovercar'){
        if(frame.access.x*plan.side>0)heading+=plan.side*.368*easePhase(t,.29,.388)*(1-easePhase(t,.418,.559))
        tilt+=.27*easePhase(t,.305,.461)*(1-easePhase(t,.59,.735))
      }else if(plan.kind==='skycar'){
        // Glance over the raised instrument binnacle before settling.
        tilt+=.466*easePhase(t,.387,.569)*(1-easePhase(t,.695,.827))
      }
    }
    const speed=exit?exit.speed:first?6.36:plan.victim?4.39:3.83
    const step=min(.048,dt)*(exit?exit.ramp:1)
    if(!manualYaw){
      const move=arc(heading-view.yaw)*(1-Math.exp(-step*18.94))
      view.yaw+=min(speed*step,max(-speed*step,move))
    }
    if(!manualPitch){
      const move=(tilt-view.pitch)*(1-Math.exp(-step*12.94))
      view.pitch+=min(1.933*step,max(-1.933*step,move))
    }
    lastYaw=view.yaw
    lastPitch=view.pitch
    return true
  }
}

// Frame the moving doorway in vehicle coordinates until both boots have
// left the steps. Offsets from the actor are across, up and forward.
// The flying wing needs a higher approach, the helicopter stays below
// its blades, and the disc has a narrow gap between the two nacelles.
const accessShots={
  frigate:[5.1,3.01,-1.75,.685],hive:[7.2,4.5,-2.4,.71],mirage:[4.2,2.79,.38,.681],
  b2:[4.6,2.95,.43,.653],stealth:[4.2,2.79,.38,.681],
  gunship:[5.64,1.34,.81,.797],buggy:[3.4,2.85,-1.11,.726],
  skyfort:[4.29,2.85,-2.48,.739],ufo2:[4.1,2.25,0,.785],
  mech:[4.05,2.13,-1.76,.745],skycar:[3.25,3.69,-1.39,.75],
  spider:[3.88,3.24,0,.758],ufo:[3.92,2.55,-.48,.725]
}

// The carrier's depressed sight can project several metres along the
// gun. Retract along the original bore, independent of the pilot's head
// turn. Take up slack before the side traverse, slow while it crosses
// the deck, then finish the stroke before the lift passes the roof.
function carrierSight(){
  let source,start,x,z
  return (arm,plan,t,yaw,pitch)=>{
    if(source!==plan.id||start!==plan.start){
      source=plan.id
      start=plan.start
      const reach=pitch<0?hardpoints.skyfort[3]*min(1,sin(pitch)**2*1.45):0
      x=sin(yaw)*reach
      z=cos(yaw)*reach
    }
    // Budget almost uniform travel across the combined return and roof
    // traverse. The ends ramp over 0.15 s. Compensate for the faster
    // middle of the traverse without reversing a short sight stroke.
    const phase=max(0,t-.55),span=.45,ramp=.048
    const distance=phase<ramp?.5*phase**2/ramp:
      phase>span-ramp?span-ramp-.5*(span-phase)**2/ramp:phase-.5*ramp
    const travel=distance/(span-ramp),roof=easePhase(t,periscopes.skyfort[2]-.048,.982)
    const stroke=max(0,min(1,travel+(travel-roof)*7.4/max(5.5,hypot(x,z))))
    arm.x+=stroke*x
    arm.z+=stroke*z
  }
}

export function followCamera(camera){
  const retractSight=carrierSight()
  const driverLook=pullLook()
  const cabinFrame=new Quaternion(),cabinAngles=new Euler()
  const envelope=chaseEnvelope(),boom=new Vector3()
  let stableBack=0,stableLift=0,rideStart,rideSide,rideId
  const pivot=new Vector3(),origin=new Vector3(),arm=new Vector3(),dir=new Vector3(),look=new Vector3()
  const foreground=new Set()
  const boarding=new Vector3(),up=new Vector3(0,1,0)
  const walkArm=new Vector3(),walkOrigin=new Vector3(),lastLens=new Vector3()
  const chaseOrigin=new Vector3(),chaseEnd=new Vector3()
  let settling,exitHeading
  let mode,from,to,elapsed,range,ride,seat,wasAlive,wasRear,wasScoped,hidden,previousFootY
  return (pos,me,view,cars,dt,craft,poles)=>{
    if(!me){mode=null;return}
    const {settings}=view
    const frame=me.transfer&&pos.phase!=null?pos:null
    const stealthTransfer=frame&&me.transfer.kind==='stealth'
    // Hold a clear side view below the rotor disc while the passenger
    // steps through the opening. A flight deck needs the full travel time.
    const sideHold=frame&&!settings?.firstPerson&&['heli','vtol','gunship'].includes(me.transfer.kind)
    const longCab=frame&&['tandem','gunship','heli','excavator','bus','b2'].includes(me.transfer.kind)
    const flightDeck=frame&&me.transfer.kind==='skyfort'&&!settings?.firstPerson
    const transit=frame?easePhase(frame.phase,flightDeck?.151:sideHold?.39:.225,flightDeck||sideHold?.989:.958):1
    if(frame){
      const {id,kind,seat}=me.transfer
      me={...me,vehicle:id,kind,seat,rideGun:false}
    }
    const fanExit=frame&&me.transfer.kind==='vtol'&&me.transfer.out
    const pulling=driverLook(view,frame,frame&&(cars.get(me.vehicle)??craft?.get(me.vehicle)),
      me.transfer?.victim||settings?.firstPerson||fanExit||me.transfer?.route?me.transfer:null,!!settings?.firstPerson,dt)
    const sideView=frame&&(!pulling||fanExit||me.transfer.route&&!me.transfer.victim)&&!settings?.firstPerson&&!settings?.steady&&settings?.follow!=='off'&&!view.rear
    const shot=sideView&&(cars.has(me.vehicle)||craft?.has(me.vehicle))&&accessShots[me.kind]
    const walkTime=shot?(me.transfer.out?1-frame.progress:frame.progress)*me.transfer.duration:0
    const arrival=shot?easePhase(walkTime,0,stealthTransfer?.203:.2898):0
    const handoff=shot?easePhase(frame.phase,shot[3],.986):0
    const crouched=sideView&&riderEye[me.kind]?easePhase(frame.phase,.09,.33)*(1-easePhase(frame.phase,.74,.95)):0
    const aim=!frame&&view.aim
    let pitch=view.pitch
    if(me.parachute&&!settings?.steady){
      const t=me.chuteTime||0
      pitch+=me.skydive?.0045*Math.sin(43*t)*min(1,Math.abs(me.vy)/30):
        .112*Math.sin(10*max(0,t-.21))*Math.exp(-4*max(0,t-.21))
    }
    const seated=!!me.vehicle,rear=seated&&!!view.rear
    let yaw=view.yaw+(rear?Math.PI:0)
    if(me.attraction){
      // A car's frame turns and banks around the track tangent. Compose
      // head motion in that local frame, including its moving eye point.
      // The normal on-foot vertical spring can lag an accelerating tower.
      mode=null
      foreground.clear()
      cabinFrame.setFromEuler(cabinAngles.set(-pos.pitch,pos.yaw,pos.roll,'YXZ'))
      const firstPerson=!!settings?.firstPerson,train=me.attraction==='coaster'
      origin.set(0,1.32,.14).applyQuaternion(cabinFrame).add(pos)
      const tilt=firstPerson?pitch:train?pitch-.23:pitch-.27
      camera.quaternion.setFromEuler(cabinAngles.set(tilt,yaw+Math.PI,0,'YXZ')).premultiply(cabinFrame)
      camera.getWorldDirection(dir)
      let distance=0
      camera.position.copy(origin)
      if(!firstPerson){
        // The closed gondola and drop car keep the lens inside the rear
        // window. The open train has room for a raised chase camera.
        const depth=train?4.65:.78,side=train?.57:.49
        arm.set(-sin(yaw)*depth-cos(yaw)*side,train?1.95:.46,-cos(yaw)*depth+sin(yaw)*side)
        if(!train)arm.z=max(-.79,min(.84,arm.z))
        arm.applyQuaternion(cabinFrame)
        const length=arm.length()
        arm.normalize()
        distance=wallRange(origin,arm,length,poles).hard
        camera.position.addScaledVector(arm,distance)
      }
      return {impact:null,concealed:null,exterior:null,range:distance,origin,dir,foreground,
        firstPerson,hideSelf:firstPerson||distance<.43,aim:false,fov:setting(settings?.fov,60,50,85)}
    }
    // Reverse from the external chase mount so that seat backs, rear
    // pillars and the passenger cannot block the driver's quick check.
    const firstPerson=!!settings?.firstPerson&&!rear
    const shoulder=settings?.shoulder===-1?-1:1
    const zoom=setting(settings?.distance,1,.65,1.4)
    const lens=setting(settings?.fov,60,50,85)
    const scope=!seated&&aim&&isSniper(me.weapon)
    const mount=craft?.get(me.vehicle),kind=mount?.kind
    const wide=mount&&kind!=='hoverbike'&&!firstPerson
    const chase=mounts[me.kind]??(kind==='jet'?runway:wide?largeRide:kind==='hoverbike'&&aim?bikeAim:driving)
    const chassis=seated&&!firstPerson&&!mount&&mounts[me.kind]&&cars.get(me.vehicle)
    const goal=me.rideGun&&aim?bikeAim:seated?chase:me.skydive?diving:me.parachute?gliding:scope?scoped:aim?aiming:standing
    const aspect=min(1,camera.aspect/1.2)
    const offset=firstPerson?0:zoom
    const armed=seated&&(mount||cars.get(me.vehicle))
    const operate=isGunner(armed,me)
    if(shot&&me.transfer.out){
      // Inherit the side view when stepping away. Turn while the
      // character is still visible in profile, never through the hull.
      if(!exitHeading||exitHeading.start!==me.transfer.start||exitHeading.id!==me.transfer.id){
        exitHeading={start:me.transfer.start,id:me.transfer.id,yaw,last:yaw}
      }
      const h=exitHeading
      if(abs(h.last-yaw)>1e-5)h.manual=true
      if(!h.manual){
        const angle=armed.yaw-frame.side*Math.PI/2-h.yaw
        yaw=view.yaw=h.last=h.yaw+atan2(sin(angle),cos(angle))*(1-easePhase(frame.phase,.03,.48))
      }
    }else exitHeading=null
    if(frame&&!rear){
      // Match look.board's turret axis before it takes control. Keep the
      // ordinary look input live through the climb and reverse dismount.
      if(!me.transfer.out&&operate&&!(firstPerson&&ridingPitch(me.kind)!=null)){
        const target=gunPose(armed).dir,k=easePhase(frame.phase,.35,.967)
        const turn=atan2(target.x,target.z)-yaw
        yaw+=atan2(sin(turn),cos(turn))*k
        pitch+=(Math.asin(max(-1,min(1,target.y)))-pitch)*k
      }
      if(!settings?.steady&&!pulling){
        const step=easePhase(frame.phase,.077,.377)*(1-easePhase(frame.phase,.49,.878))
        pitch-=step*(firstPerson?.148:.04)
      }
    }
    const giant=operate&&['skyfort','mech','spider'].includes(armed.kind)
    const framing=operate&&!rear&&gunViews[armed.kind]
    const fov=scope?Math.atan(Math.tan(lens*Math.PI/360)/scopePower(view))*360/Math.PI:operate&&aim?lens*.58:firstPerson&&seated?lens:
      goal===aiming||goal===bikeAim?goal[3]*lens/60:min(85,goal[3]+lens-60)
    // Compose the shoulder in viewport units. Unaimed mode never uses it.
    const shift=goal===aiming?min(.5,.265*goal[0]*camera.aspect*Math.tan(fov*Math.PI/360)):goal[1]*aspect
    // Short zoom cannot shrink the clearance above the player's head.
    // Keep the shoulder's horizontal ratio independent of zoom.
    const lateral=framing?0:shift*offset
    let elevation=goal[2]*offset
    if(!firstPerson&&goal===standing)elevation=max(.64,elevation)
    if(!firstPerson&&goal===aiming)elevation=max(.115+.33*max(0,1-offset),elevation)
    const next=[goal[0]*offset,lateral*shoulder,elevation,fov,+(!seated&&!firstPerson&&!scope)]
    if(framing&&!firstPerson){
      const [length,height]=framing
      next[0]=length*max(.92,zoom)*(aim?1.18:1)*(giant?max(1,1.05/camera.aspect):1)
      // Keep the walkers' ground contact in frame during normal travel.
      // Aim and deck views keep more clearance for the gun and its target.
      const walker=armed.kind==='mech'||armed.kind==='spider'
      const clearance=giant&&(!walker||aim)?.49:.34
      if(walker&&!aim)next[0]=max(next[0],(height+.5)/(.61*Math.tan(fov*Math.PI/360)))
      next[2]=height*.5+next[0]*Math.tan(fov*Math.PI/360)*clearance
    }
    origin.copy(chassis||(wide?mount:pos))
    const upright=kind==='jetpack'||busStand(me)||mount&&deckPose(mount,me.seat)
    // The 9 m lock has a 4 m lintel behind the berth. Keep the chase
    // camera high inside the lock until there is room to extend at sea.
    const lock=kind==='kraken'&&!firstPerson&&mount.y< -22&&mount.z>113&&mount.z<175&&abs(mount.x+1450)<31
      ?easePhase(mount.z,113,120)*(1-easePhase(mount.z,160,175))*
        (1-easePhase(abs(mount.x+1450),13,31))*(1-easePhase(mount.y,-35,-22)):0
    const seatedEye=seated&&firstPerson&&(kind==='jet'?fighterEye:lowSeat(me.kind||kind)||!me.seat&&riderEye[me.kind])
    if(operate&&firstPerson&&(kind==='sub'||kind==='seawolf')){
      origin.copy(armed)
      origin.y+=kind==='sub'?2.84:3.05
      if(kind==='seawolf'){
        origin.x+=Math.sin(armed.yaw)*2.19
        origin.z+=Math.cos(armed.yaw)*2.19
      }
    }else if(operate&&firstPerson&&(giant||armed.kind==='ufo2')){
      // Roof-mounted sight clears the head, deck and the rotating ring.
      origin.copy(armed)
      origin.y+=armed.kind==='mech'?7.5:armed.kind==='spider'?4.1:armed.kind==='ufo2'?3.97:6.72
    }else if(framing&&!firstPerson){
      origin.copy(armed);origin.y+=framing[1]*.5
    }else if(operate&&firstPerson&&!mount){
      origin.copy(sightPivot(armed))
      origin.y+=armed.kind==='tank'?1.12:.68
    }else if(seatedEye){
      const vehicle=mount||cars.get(me.vehicle)
      const {pitch,lean}=vehicle?vehiclePose(vehicle):{pitch:0,lean:0}
      const {eyeY,eyeZ}=seatedEye
      const x=-eyeY*sin(lean),z=eyeZ*cos(pitch)+eyeY*cos(lean)*sin(pitch)
      const heading=vehicle?.yaw??pos.yaw??0
      origin.x+=x*cos(heading)+z*sin(heading)
      origin.z+=z*cos(heading)-x*sin(heading)
      origin.y+=eyeY*cos(lean)*cos(pitch)-eyeZ*sin(pitch)
    }else origin.y+=chassis?vehicleStats[me.kind].height*.51:wide?1.18:seated?firstPerson?upright?1.426:1.06:1.5:eyeHeight(pos.crouch==null?me:pos)
    if(lock)origin.y+=(mount.y+5.25-origin.y)*lock
    const alive=me.hp!==0
    const reset=!mode||!frame&&(!!mount&&ride!==me.vehicle||pivot.distanceToSquared(origin)>25)||alive&&!wasAlive||seated&&ride===me.vehicle&&wasRear!==rear
    wasAlive=alive
    wasRear=rear
    if(reset||frame){
      mode=next.slice();to=next;elapsed=1
      pivot.copy(origin)
      boarding.set(0,0,0)
    }else{
      // The wheel already eases the focal length. Updating the lens must
      // not restart the shoulder-to-scope transition on every frame.
      if(scope&&wasScoped){
        to[3]=fov
        if(elapsed===1)mode[3]=fov
      }
      if(next.some((v,i)=>v!==to[i])){from=mode.slice();to=next;elapsed=0}
      if(elapsed<1){
        elapsed=min(1,elapsed+dt/(goal===aiming?.155:.22))
        const mix=elapsed*elapsed*(3-2*elapsed)
        for(let i=0;i<mode.length;i++)mode[i]=from[i]+(to[i]-from[i])*mix
      }
      if(seated){
        if(ride!==me.vehicle)boarding.copy(pivot).sub(origin)
        else if(seat!==me.seat){
          // The near-wall arm scales all offsets. Preserve the old seat's
          // apparent position before the blend, with a bounded correction.
          boarding.copy(pivot).sub(origin).multiplyScalar(1/max(.4,range))
        }
        pivot.copy(origin).add(boarding.multiplyScalar(Math.exp(-dt*18)))
      }else{
        const y=pivot.y
        // Horizontal prediction already contains the position correction. A
        // second spring here would displace the root on every strafe.
        if(ride)boarding.copy(pivot).sub(origin)
        boarding.multiplyScalar(Math.exp(-dt*31))
        if(boarding.lengthSq()<1e-12)boarding.set(0,0,0)
        pivot.copy(origin).add(boarding)
        const jumped=pos.airborne??me.airborne
        const footRise=jumped?max(-8*dt,min(7*dt,pos.y-previousFootY)):0
        const lifted=y+footRise*.81
        pivot.y=lifted+(origin.y-lifted)*(1-Math.exp(-dt*15))
      }
    }
    wasScoped=scope
    previousFootY=pos.y
    ride=me.vehicle
    seat=me.seat
    let [back,side,lift,,onFoot]=mode
    dir.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
    // Rise over the crown during the shoulder change. This depends on
    // the camera mount only and never on a character or the hit distance.
    const u=min(1,abs(side)/.476)
    const crown=.64*(1-u*u*(3-2*u))+.115*Math.sin(Math.PI*u)
    let crest=max(lift,crown*onFoot)
    arm.set(-cos(yaw)*side,crest,sin(yaw)*side).addScaledVector(dir,-back)
    if(firstPerson&&operate&&armed.kind==='skyfort'&&frame&&me.transfer.out){
      retractSight(arm,me.transfer,frame.phase,yaw,pitch)
    }else if(firstPerson&&operate&&!rear&&pitch<0&&hardpoints[armed.kind]?.[3]){
      // Ease the downward sight toward the outboard emitter. The normal wall
      // sweep below still limits the camera when the arm faces cover.
      const reach=hingeReach(armed.kind,pitch)*min(1,sin(pitch)**2*1.45)*(frame?easePhase(frame.phase,.72,.971):1)
      arm.x+=sin(yaw)*reach
      arm.z+=cos(yaw)*reach
    }
    if(framing&&!firstPerson){
      // Offset in screen-up space so steep views still clear the aft deck.
      // This is independent of target depth, occupants and nearby traffic.
      const rise=crest+(giant?.91:mount&&!aim?.46:.76)*framing[2]*abs(sin(pitch))
      arm.x-=rise*sin(yaw)*sin(pitch)
      arm.z-=rise*cos(yaw)*sin(pitch)
      arm.y+=rise*cos(pitch)-crest
    }
    arm.add(pivot).sub(origin)
    const spec=armed&&!firstPerson&&(craftSpecs[armed.kind]??vehicleStats[armed.kind])
    const eye=spec&&envelope(armed,spec,origin,dir,arm,yaw,pitch,mode[3],camera.aspect)
    // Keep boarding and leaving the cockpit continuous. At full extension
    // the physical camera and the exterior projection coincide.
    if(eye&&back>0){
      boom.copy(eye).sub(origin)
      // Filter only the changing envelope dimensions. Do not lag the
      // vehicle, the sight axis or the hard collision limit.
      if(mount&&!firstPerson){
        const extent=-boom.dot(dir),lift=boom.y+extent*dir.y
        const mix=reset||!stableBack?1:1-Math.exp(-dt*12)
        stableBack+=(extent-stableBack)*mix
        stableLift+=(lift-stableLift)*mix
        boom.addScaledVector(dir,extent-stableBack)
        boom.y+=stableLift-lift
      }else stableBack=0
      arm.lerp(boom,mount?1:min(1-onFoot,back/(goal[0]*.62)))
    }else stableBack=0
    if(frame){
      if(shot){
        chaseOrigin.copy(origin)
        chaseEnd.copy(origin).add(arm)
      }
      // Resolve the *full* hull envelope first. Easing just the nominal
      // boom still jumps to the long-aircraft framing on the first frame.
      const outside=1-transit,walkBack=standing[0]*offset,walkLift=firstPerson?0:max(.64,standing[2]*offset)
      walkOrigin.copy(pos)
      walkOrigin.y+=eyeHeight(me.transfer.foot)
      if(firstPerson)walkOrigin.y-=.113*easePhase(frame.phase,.24,.395)*(1-easePhase(frame.phase,.46,.64))
      const doorway=longCab&&sideView&&me.kind!=='b2'?1-easePhase(frame.phase,.603,.938):0
      const scopeRail=firstPerson&&operate&&periscopes[me.kind]
      if(scopeRail&&frame.access){
        // The weapon optic is above the turret. Travel up the open side
        // before easing across, instead of cutting through its roof.
        const [outer,start,across]=scopeRail
        const t=frame.phase,rise=easePhase(t,start,across+.04)
        const travel=easePhase(t,across-.048,.982)
        const balance=easePhase(t,start-.05,me.kind==='tank'?.49:across-.06)
        const x=frame.side*outer
        let z=frame.access.landing
        // If the gun is parked across this opening, pass the nearest
        // edge of the tube before reaching the trunnion height.
        const turn=armed.turret||0,cross=sin(turn)*frame.side
        if(abs(cross)>.5){
          const dz=z-hardpoints[me.kind][2]-cos(turn)*outer/cross
          const margin=(me.kind==='military'?.63:.53)/abs(cross)
          z+=(dz<0?-1:1)*max(0,margin-abs(dz))*easePhase(abs(cross),.5,.73)
        }
        const sideX=armed.x+x*cos(armed.yaw)+z*sin(armed.yaw)
        const sideZ=armed.z-x*sin(armed.yaw)+z*cos(armed.yaw)
        walkOrigin.x+=(sideX-walkOrigin.x)*balance
        walkOrigin.z+=(sideZ-walkOrigin.z)*balance
        origin.x=walkOrigin.x+(origin.x-walkOrigin.x)*travel
        origin.z=walkOrigin.z+(origin.z-walkOrigin.z)*travel
        origin.y=walkOrigin.y+(origin.y-walkOrigin.y)*rise
      }else origin.lerp(walkOrigin,firstPerson?1-boardingBend(frame,me.kind):max(outside,doorway))
      if(firstPerson){
        origin.y-=roofTuck(frame,me.kind)
        // Lean back from the windshield frame before looking through the side door.
        if(me.kind==='heli'&&me.transfer.out){
          const lean=.19*easePhase(frame.phase,.82,.93)*(1-easePhase(frame.phase,.95,1))
          origin.x-=sin(armed.yaw)*lean
          origin.z-=cos(armed.yaw)*lean
        }
        if(frame.pullTarget){
          // Lean back from the jacket while pulling. Collision limits
          // still apply to this short shoulder movement near a wall.
          const brace=easePhase(frame.pull,0,.18)*(1-easePhase(frame.pull,.68,.91))
          walkArm.set(-sin(yaw)*.2,.046,-cos(yaw)*.2).multiplyScalar(brace)
          const gap=walkArm.length()
          if(gap>0)origin.addScaledVector(walkArm.normalize(),wallRange(origin,walkArm,gap,poles).hard)
          mode[3]+=6*brace
        }
      }
      origin.y-=.55*crouched
      pivot.copy(origin)
      walkArm.set(0,walkLift,0).addScaledVector(dir,-walkBack)
      if(sideView&&armed&&!shot){
        // Blend the two physical camera positions, so the entire aircraft
        // boom does not orbit at walking speed when the pilot turns.
        // A saddle can be dismounted on either side. Lerp across
        // opposite arms would pass directly over the rider's head.
        // Choose the nearer profile once, even if the player looks around.
        let side=frame.side
        if(riderEye[me.kind]){
          if(rideStart!==me.transfer.start||rideId!==me.vehicle||reset){
            rideId=me.vehicle
            rideStart=me.transfer.start
            const facing=sin(armed.yaw-yaw)
            rideSide=abs(facing)>.24?Math.sign(facing):frame.side
          }
          side=rideSide
        }
        const heading=armed.yaw-side*(frame.style==='ramp'?0:armed.kind==='vtol'?2.58:Math.PI/2)
        const weight=easePhase(frame.phase,me.transfer.route?.09:0,.243)
        const lift=frame.access?.84:1.49
        const sideDistance=walkBack+.31
        const turn=atan2(sin(heading-yaw),cos(heading-yaw))*weight
        const reach=walkBack*cos(pitch)*(1-weight)+sideDistance*weight
        walkArm.set(-sin(yaw+turn)*reach,walkArm.y+(lift-walkArm.y)*weight,-cos(yaw+turn)*reach)
      }
      arm.lerp(walkArm,outside)
      if(crouched)arm.y-=crouched*max(0,arm.y-.96)
      if(sideView&&frame.access&&!flightDeck&&!shot){
        // Keep the shoulder lens below gantries and signal arms at the
        // door, then rise to the chase view when the rider has sat down.
        // A long nose-to-tail boom can pass behind the whole fuselage
        // while the pilot is still outside. Keep its lateral component
        // on the doorway side, then let the normal chase arm take over.
        if(longCab){
          const t=frame.phase
          const carry=easePhase(t,.123,.382)*(1-easePhase(t,.654,.958))
          const c=cos(armed.yaw),s=sin(armed.yaw)
          const dx=origin.x+arm.x-pos.x,dz=origin.z+arm.z-pos.z
          const across=frame.side*(c*dx-s*dz)
          const along=s*dx+c*dz
          const target=min(10.5,max(4.1,abs(along)*.72))
          const correction=frame.side*max(0,target-across)*carry
          // Start the turn after the second foot clears the jamb.
          const trim=carry*(min(1.1,max(-1.28,along))-along)
          arm.x+=c*correction+s*trim
          arm.z+=c*trim-s*correction
        }
        const near=easePhase(frame.phase,.19,.43)*(1-easePhase(frame.phase,longCab?.661:.592,.834))
        arm.y-=max(0,arm.y-.82)*near
      }
      if(shot){
        // Interpolate in polar coordinates around the pilot. Linear
        // interpolation can put the lens inside the opposite door.
        const [across,height,along]=shot
        const s=sin(armed.yaw),c=cos(armed.yaw)
        const a=frame.side*across
        let to=atan2(s*along+c*a,c*along-s*a)
        if(frame.approaching){
          // Follow the outside of the airframe along the walk from
          // the delivery marker. A diagonal cuts behind the tail.
          const radial=atan2(pos.x-armed.x,pos.z-armed.z)
          const near=1-easePhase(hypot(pos.x-armed.x,pos.z-armed.z),across+2,across+5)
          to=radial+atan2(sin(to-radial),cos(to-radial))*near
        }
        const from=atan2(-sin(yaw),-cos(yaw))
        const arc=atan2(sin(to-from),cos(to-from))
        const az=from+arc*arrival
        const reach=walkBack*cos(pitch)*(1-arrival)+hypot(across,along)*arrival
        const y=walkOrigin.y-pos.y+walkLift-walkBack*sin(pitch)
        const eyeY=y+(height-y)*arrival
        walkArm.set(reach*sin(az),eyeY-(walkOrigin.y-pos.y),reach*cos(az))
        walkArm.add(walkOrigin)
        // Carry the pivot with the doorway. This also keeps the wall
        // sweep outside the fuselage while the camera passes the hatch.
        origin.copy(walkOrigin).lerp(chaseOrigin,handoff)
        pivot.copy(origin)
        arm.copy(walkArm).lerp(chaseEnd,handoff).sub(origin)
      }
      if(!firstPerson)onFoot=outside
      back+=(walkBack-back)*outside
      crest+=(walkLift-crest)*outside
      mode[3]+=(lens-mode[3])*outside
      if(!transit){
        // The first ordinary walking frame must continue at the released
        // arm length, without replaying the legacy seat-change spring.
        ride=null
        mode=[walkBack,0,walkLift,lens,+!firstPerson]
        to=mode.slice()
      }
    }
    if(kind==='voidwalker'&&!firstPerson&&mount.y<12&&abs(mount.x-1628)<12&&abs(mount.z+1444)<12){
      // Ease inside the shaft before the chase arm reaches its lintel.
      const u=easePhase(mount.y,-60,-47)*(1-easePhase(mount.y,1,12))*transit
      const span=max(abs(arm.x),abs(arm.z),.01)
      const k=min(1,10.9/span)
      walkArm.set(arm.x*k,min(8,max(3,arm.y*k)),arm.z*k)
      arm.lerp(walkArm,u)
    }
    if(lock){
      const blend=lock*transit,reach=min(23,max(6,mount.z-116))*cos(pitch)
      walkArm.set(-sin(yaw)*reach,min(-34.55-origin.y,4.6-7*sin(pitch)),-cos(yaw)*reach)
      arm.lerp(walkArm,blend)
    }
    // Lift the requested camera point first so that the hard and soft
    // checks both use the final ray, including at steep upward pitches.
    if((kind==='sub'||kind==='kraken'||me.transit)&&origin.y<0&&(!frame||transit>.24)){
      walkArm.copy(arm)
      const channel=water[0],margin=.18
      const reach=(pos,extent,d)=>abs(d)<1e-6?1:(Math.sign(d)*(extent-margin)-pos)/d
      const b=channelBounds(origin.x,origin.z,margin,margin)
      arm.multiplyScalar(max(0,min(1,reach(origin.x-(b.minX+b.maxX)/2,(b.maxX-b.minX)/2,arm.x),reach(origin.z-(b.minZ+b.maxZ)/2,(b.maxZ-b.minZ)/2,arm.z))))
      // The panoramic lift crosses the surface in a shaft. Let the lens
      // cross with the cabin instead of snapping it down at eye depth.
      const liftTrip=me.transit?.type==='lift'||me.transit?.type==='top'
      if(kind==='kraken'&&!firstPerson&&!lock){
        // Let the boom emerge over shoals instead of trapping the lens
        // between the waterline and the sloping bed behind the hull.
        const submerge=easePhase(channel.y-origin.y,0,3.6)
        arm.lerp(walkArm,1-submerge)
        arm.y+=submerge*(min(arm.y,channel.y-.48-origin.y)-arm.y)
        for(let j=1;j<=6;j++){
          const u=j/6,x=origin.x+arm.x*u,z=origin.z+arm.z*u
          const bottom=wetAt(x,z)?seaFloor({x,z})+1.45:ground(x,z,0)+.5
          arm.y=max(arm.y,(bottom-origin.y)/u)
        }
      }else{
        if(!liftTrip&&!mount?.departure&&origin.y<channel.y-.05)arm.y=min(arm.y,channel.y-.049-origin.y)
        arm.y=max(arm.y,seaFloor({x:origin.x+arm.x,z:origin.z+arm.z})+.16-origin.y)
      }
      if(frame)arm.lerp(walkArm,1-easePhase(transit,.24,.965))
    }else{
      // Projecting the chase arm outside an underground room samples the
      // street above. Clip the arm to the walls before following the grade.
      const floor=me.swimming?-.52:ground(origin.x+arm.x,origin.z+arm.z,pos.y)
      if(pos.y>=0||floor<=pos.y+1.8)arm.y=max(arm.y,floor+.12-origin.y)
    }
    const length=arm.length()
    arm.normalize()
    if(length<1e-6)range=1
    else{
      const walking=!seated&&!firstPerson&&!frame&&!me.vehicle&&!me.aim&&!view.aim&&!me.transit&&!me.parachute
      const crawler=armed?.kind==='spider'&&!firstPerson&&!frame
      const {hard,soft}=wallRange(origin,arm,length,poles,eye?easePhase(transit,.18,.9):0,
        riderEye[me.kind]&&seated&&!firstPerson?(frame?easePhase(frame.phase,0,.245):1):0,walking,crawler)
      // The standard wide street clearance cone sees both walls here.
      // Blend to the real swept limit, retaining the lens safety margin.
      const desired=(soft+(hard-soft)*lock*transit)/length
      const response=stealthTransfer?(desired<range?37.14:7.43):(desired<range?26:5.2)
      const change=(desired-range)*(1-Math.exp(-dt*response))
      // Limit only the soft dolly. The physical ray always wins.
      range=reset?desired:min(hard/length,range+(walking||crawler?max(-dt*(crawler?21:6)/length,change):change))
    }
    let distance=range*length
    lastLens.copy(camera.position)
    const p=camera.position.copy(origin).addScaledVector(arm,distance)
    // Compress the boom, not the headroom. A door frame behind the
    // avatar can halve the horizontal arm even in a spacious interior.
    // Check both the lift itself and the diagonal back to the player.
    const closeSide=min(1,abs(side*range)/.476)
    const compressed=.64*(1-closeSide*closeSide*(3-2*closeSide))+.115*Math.sin(Math.PI*closeSide)
    const missing=(crest+pivot.y-origin.y)*(1-range)+max(0,compressed-crest)
    // A compressed boom still needs to look over the roof. Preserve
    // vertical headroom without scaling or displacing the vehicle.
    const roof=eye&&framing?transit*(1-range)*(framing[1]*.52+.17)*max(0,cos(pitch)):0
    const clearance=max(roof,max(0,missing)*onFoot*min(1,distance/.48))
    let raised=0,scale=range
    if(clearance>.00001){
      raised=wallRange(p,up,clearance,poles).hard
      p.y+=raised
      arm.copy(p).sub(origin)
      distance=arm.length()
      arm.normalize()
      const clipped=wallRange(origin,arm,distance,poles).hard
      scale*=clipped/distance
      distance=clipped
      p.copy(origin).addScaledVector(arm,distance)
    }
    // The longest runway chase arms can take a few more frames to
    // reach full extension. Continue the same speed limit over the seam.
    const boardingJet=sideView&&me.kind==='bizjet'&&!me.transfer.out
    if(reset||firstPerson||!seated||rear||frame&&!shot&&!boardingJet||me.vehicle!==settling)settling=null
    if((sideView||settling)&&!reset){
      // A large roof or a column just outside the centre ray can shorten
      // a long chase arm by metres. Limit the dolly and recheck the new
      // segment so smoothing can never move the lens through a wall.
      const move=p.distanceTo(lastLens),limit=dt*(stealthTransfer?42.85:shot&&me.kind==='gunship'?38.57:32.86)
      if(move>limit&&(move<9||shot||settling)){
        if((shot||boardingJet)&&!me.transfer.out)settling=me.vehicle
        p.lerp(lastLens,1-limit/move)
        arm.copy(p).sub(origin)
        distance=arm.length()
        arm.normalize()
        distance=wallRange(origin,arm,distance,poles).hard
        p.copy(origin).addScaledVector(arm,distance)
      }else settling=null
    }
    if(shot){
      look.copy(walkOrigin)
      look.y-=.55
      const track=easePhase(walkTime,0,stealthTransfer?.0686:.098)*(1-handoff)
      dir.lerp(look.sub(p).normalize(),track).normalize()
    }else if(sideView){
      const k=easePhase(frame.phase,me.transfer.route?.09:0,.214)*(1-easePhase(frame.phase,longCab?.695:.635,.991))
      look.copy(origin)
      look.y+=.55*crouched-.41*(1-transit)
      if(riderEye[me.kind]){
        const settle=easePhase(frame.phase,.27,.55)*(1-easePhase(frame.phase,.78,.975))
        look.y-=.49*settle
        look.x+=.21*sin(armed.yaw)*settle
        look.z+=.21*cos(armed.yaw)*settle
      }
      if(frame.access){
        const centre=easePhase(frame.phase,.16,.36)*(1-easePhase(frame.phase,longCab?.657:.59,.808))
        look.lerp(walkOrigin,centre)
        look.y-=.42*centre
      }
      dir.lerp(look.sub(p).normalize(),k).normalize()
    }
    camera.lookAt(look.copy(dir).add(p))
    if(firstPerson&&armed&&(armed.kind==='bike'||vehicleStats[armed.kind]?.bike||armed.kind==='maglev'))
      camera.rotateZ(-vehiclePose(armed).lean*.42*transit)
    if(firstPerson&&kind==='jet'&&mount.bank)camera.rotateZ(-mount.bank*transit)
    // Hysteresis prevents the local body from blinking in and out while
    // skimming a column, a door frame or the edge of a market stall.
    hidden=firstPerson||(!seated||transit<.87)&&(scope||distance<(hidden&&!reset?.41:.29))
    // Foreground traffic clears only the sight aperture instead of pushing the camera through the player.
    foreground.clear()
    // When a wall/ceiling collapses the arm, only the local mount and its
    // crew may fade. Keep physical obstructions and other vehicles intact.
    if(framing&&!frame){
      const across=abs(atan2(sin(yaw-armed.yaw),cos(yaw-armed.yaw)))
      if(firstPerson?(mount?(aim||kind==='voidwalker'&&across>.88&&pitch<-.08||across>1.02||pitch<(kind==='gunship'||kind==='tandem'?-.08:-.28)||pitch>.41):pitch<-.12||pitch>.1):
        range<(giant?.88:.72)||abs(pitch)>.78||abs(armed.bank||0)>.53)
        foreground.add(me.vehicle)
    }
    if(firstPerson&&!frame&&(armed?.kind==='hive'&&pitch<-.08||armed?.kind==='fang'&&cos(yaw-armed.yaw)<.56||armed?.kind==='frigate'&&pitch>.14))foreground.add(me.vehicle)
    // The high dome sits just under the lintel. Reveal the lane through the
    // local hull until there is enough distance for a normal chase view.
    const dockReveal=lock&&!frame?lock*(1-easePhase(distance,10,19)):0
    if(dockReveal)foreground.add(me.vehicle)
    const concealed=firstPerson&&!frame&&['mech','skyfort','spider','railtank','ufo2','b2','hive','frigate','seawolf','sub','voidwalker'].includes(armed?.kind)?me.vehicle:null
    // Keep the hull and occupants on their real world transforms.
    // A trapped camera clears its sight by fading only the local assembly.
    const exterior=eye&&!frame&&range<.995?{ratio:range}:null
    if(exterior)foreground.add(me.vehicle)
    function occludes(v){
      const radius=distance+4
      if(v.id===me.vehicle||Math.abs(v.x-origin.x)>radius||Math.abs(v.z-origin.z)>radius)return
      if(cameraCar(origin,arm,v)<distance)foreground.add(v.id)
    }
    for(const v of cars.values())occludes(v)
    if(craft)for(const v of craft.values())occludes(v)
    const bombing=!!(!frame&&view.bombSight&&operate&&kind==='b2'&&!rear&&!view.photo)
    const lastImpact=bombing?bombImpact(armed,poles,true):null
    if(bombing){
      camera.position.set(armed.x,armed.y-.18,armed.z)
      camera.up.set(sin(armed.yaw),0,cos(armed.yaw))
      camera.lookAt(lastImpact.x,lastImpact.y,lastImpact.z)
      camera.up.set(0,1,0)
      camera.getWorldDirection(dir)
    }
    // Change only the lens, after framing and collision checks. Keep the sight ray and muzzle solution fixed.
    const baseFov=bombing?25:mode[3]
    const opticalFov=view.magnification>1?Math.atan(Math.tan(baseFov*Math.PI/360)/view.magnification)*360/Math.PI:baseFov
    return {impact:lastImpact,concealed:bombing?me.vehicle:concealed,exterior,dockReveal,fov:opticalFov,range:distance,origin,dir,foreground,firstPerson,hideSelf:hidden,aim,
      side:side*scale,lift:(crest*range+raised)*(range?scale/range:1),back:back*scale,yaw,pitch}
  }
}

// Internal buffers are reused for the two rays of a single sight calculation.
const opticalRay=new Vector3(),eyePlane=new Vector3(),candidateRay=new Vector3()
const aimActors=[]
function collectActors(state){
  aimActors.length=0
  for(const p of state.players.values())aimActors.push(p)
  for(const a of state.npcs.values())aimActors.push(a)
  return aimActors
}
export function sight(camera,rig,me,state,actors,point=new Vector3()){
  const {origin,dir}=rig
  const direct=isGun(me.weapon)||isMelee(me.weapon)&&rig.aim
  if(direct)actors??=collectActors(state)
  const obstruction=direct&&isGun(me.weapon)&&barrelBlock(me,origin,state.poles)
  let {target,end,part}=direct?obstruction||barrierTrace(me.weapon,origin,dir,contactRange(me.weapon),
    (o,d,l)=>traceScene(me,o,d,l,state.vehicles.values(),actors,state.craft,state.poles),isGun(me.weapon)?state.debris:null,isGun(me.weapon)?weapons[me.weapon].damage:Infinity):
    {end:origin.clone().addScaledVector(dir,isMelee(me.weapon)?1.7:12)}
  point.copy(end).project(camera)
  return {target:target?.seats?undefined:target,point,part,end}
}

// Cast along the rendered centre, including visible recoil. Begin at the
// actor plane so a car passing behind the shooter cannot steer the shot.
// The second ray starts at the authoritative eye height and can hit cover.
export function aimSight(camera,rig,me,state,scratch){
  const {origin,dir,yaw,pitch}=rig
  const direct=isGun(me.weapon)||isMelee(me.weapon)&&rig.aim
  const cross=scratch?.cross??new Vector3()
  const actors=direct?collectActors(state):null
  let bore=dir,blocked=false
  if(direct){
    const optical=camera.getWorldDirection(opticalRay)
    const travel=Math.max(0,eyePlane.subVectors(origin,camera.position).dot(optical))
    const eye=eyePlane.copy(camera.position).addScaledVector(optical,travel)
    if(eye.distanceToSquared(origin)<1e-10)bore=optical
    else{
      const hits=traceScene(me,eye,optical,contactRange(me.weapon),state.vehicles.values(),
        actors,state.craft,state.poles)
      const candidate=candidateRay.subVectors(hits.end,origin).normalize()
      if(candidate.dot(dir)>.83)bore=candidate
      else blocked=true
    }
  }
  if(bore!==dir)bore=(scratch?.bore??new Vector3()).copy(bore)
  const hit=sight(camera,{origin,dir:bore,aim:rig.aim},me,state,actors,scratch?.point)
  if(direct)blocked||=Math.hypot(hit.point.x*camera.aspect,hit.point.y)>.014
  const dyaw=atan2(bore.x,bore.z)-yaw
  return {...hit,cross,bore,blocked,dx:atan2(sin(dyaw),cos(dyaw)),dy:Math.asin(max(-1,min(1,bore.y)))-pitch}
}

// The car, its occupants and the chase camera must all see the same transform.
// Play one negotiated interval behind the server clock. Never use a
// packet's arrival time as the duration of the movement it contains.
const movementFields=['speed','steer','braking','look']
export function poseTrack(){
  const history=[],displayed=new Map()
  let offset=0,playhead,prior,noise=0
  return (objects,t,{received,tick,syncHz,ping}={})=>{
    if(!Number.isFinite(received)){
      history.length=0
      displayed.clear()
      return objects // local replay already supplies a new pose each frame
    }
    const delay=syncHz===20||syncHz===30?1/syncHz:interval
    const last=history.at(-1)
    const arrival=received/1000
    if(!last||received!==last.received||tick!==last.tick){
      const time=Number.isFinite(tick)?tick*stepSeconds:(last?.time??-delay)+delay
      const error=arrival-time-offset
      if(!last||time<=last.time||time-last.time>.5||Math.abs(error)>.5){
        history.length=0
        noise=0
        offset=arrival-time
        playhead=undefined
        // Seed the first few frames when joining traffic already in motion.
        const start=new Map()
        for(const [id,v] of objects){
          const travel=last||v.action?0:(v.speed||0)*delay
          const yaw=v.yaw??0
          start.set(id,{...v,yaw,x:v.x-sin(yaw)*travel,z:v.z-cos(yaw)*travel})
        }
        history.push({time:time-delay,poses:start})
      }else{
        noise+=(abs(error)-noise)*.25
        offset+=max(-.002,min(.002,error*.06))
      }
      // unpack() mutates existing objects in place.
      // Reuse the tenth (oldest) buffer only once it has left the
      // interpolation window. No packet or live actor is mutated here.
      const poses=history.length===10?history.shift().poses:new Map()
      for(const id of poses.keys())if(!objects.has(id))poses.delete(id)
      for(const id of displayed.keys())if(!objects.has(id))displayed.delete(id)
      for(const [id,v] of objects){
        let pose=poses.get(id)
        if(!pose||pose.kind!==v.kind){pose={};poses.set(id,pose)}
        pose.x=v.x;pose.y=v.y;pose.z=v.z;pose.yaw=v.yaw??0
        pose.kind=v.kind;pose.vehicle=v.vehicle;pose.roll=v.roll;pose.speed=v.speed
        if(v.remote){pose.vx=v.vx;pose.vz=v.vz}
        pose.bodyYaw=v.bodyYaw;pose.airborne=v.airborne;pose.vy=v.vy;pose.pitch=v.pitch
        if(v.kind==='yacht')pose.deck=v.deck
        if(v.seats)for(const field of dynamics)pose[field]=v[field]??0
        else if(v.action){
          pose.action=v.action;pose.age=v.age;pose.gaitPhase=v.gaitPhase
          pose.steer=v.steer;pose.braking=v.braking;pose.look=v.look
        }
        displayed.set(id,{...v})
      }
      history.push({time,poses,received,tick})
    }
    const dt=max(0,t-(prior??t))
    prior=t
    // Slow the playback clock during a late packet, then recover gradually.
    // A fixed cap on extrapolation still freezes traffic on a lost link.
    const newest=history.at(-1).time
    // Match the server's 250 ms history cap on high-RTT links. Leave
    // up to one tick for delivery variation, tapering that allowance on
    // short links. Never extrapolate past the original one-tick limit.
    const rtt=ping>0?ping*.001:0
    const margin=rtt?min(stepSeconds,noise*4*min(1,rtt/(3*stepSeconds))):0
    const lag=max(0,min(delay,.25-rtt-stepSeconds/2)-margin)
    const target=min(t-offset-lag,newest+stepSeconds)
    if(playhead===undefined||t<arrival-.3)playhead=target
    else playhead+=max(0,min(target-playhead,dt*1.4))
    const sample=max(playhead,history[0].time)
    let i=history.length-2
    while(i>0&&sample<history[i].time)i--
    const from=history[i],to=history[i+1],span=to.time-from.time
    const phase=max(0,min(sample-from.time,span+stepSeconds))/span
    for(const [id,v] of objects){
      const a=from.poses.get(id),b=to.poses.get(id)
      if(!a||!b||a.kind!==v.kind||b.kind!==v.kind||a.vehicle!==v.vehicle||b.vehicle!==v.vehicle||
        !v.hp&&v.action||a.roll||b.roll||v.roll||hypot(a.x-b.x,a.y-b.y,a.z-b.z)>1+(v.remote?hypot(v.vx,v.vy,v.vz):v.seats?max(60,craftSpecs[v.kind]?.speed||0):45)*span){
        continue
      }
      // A stationary parked body needs no angular extrapolation or
      // per-axle interpolation while its network pose is unchanged.
      if(v.seats&&!v.speed&&!a.speed&&!b.speed&&!v.seats.some(Boolean)&&
          a.x===b.x&&a.y===b.y&&a.z===b.z&&a.yaw===b.yaw&&
          b.x===v.x&&b.y===v.y&&b.z===v.z&&b.yaw===v.yaw&&
          !a.steer&&!b.steer&&!a.rpm&&!b.rpm&&!v.mode&&!v.deploy&&!v.lift&&!v.spring)continue
      const k=b.speed?phase:min(1,phase)
      const turn=b.yaw-a.yaw
      const p=displayed.get(id)
      p.x=a.x+(b.x-a.x)*k
      p.y=a.y+(b.y-a.y)*k
      p.z=a.z+(b.z-a.z)*k
      p.yaw=a.yaw+atan2(sin(turn),cos(turn))*k
      if(Number.isFinite(a.bodyYaw)&&Number.isFinite(b.bodyYaw)){
        const delta=b.bodyYaw-a.bodyYaw
        p.bodyYaw=a.bodyYaw+atan2(sin(delta),cos(delta))*min(k,1)
      }
      // A short extrapolation can still take the nose through a wall
      // just before the server reports the stop. Hold the last clear pose.
      if(v.seats&&k!==1&&(k>1||turn!==0)&&(craftSpecs[v.kind]?craftBlocked(p,[]):
         vehicleStats[v.kind]&&blockedByWall(p,vehicleStats[v.kind],null,motorBounds))){
        p.x=b.x;p.y=b.y;p.z=b.z;p.yaw=b.yaw
      }
      if(v.kind==='yacht')p.deck=smoothDeck(a.deck,b.deck,k)
      if(v.remote){
        // Sample the optical axis and position at the same presentation time.
        // At 15/20 Hz a 68 m/s missile also exceeds the generic teleport gate.
        p.pitch=a.pitch+(b.pitch-a.pitch)*k
        p.vx=a.vx+(b.vx-a.vx)*k
        p.vy=a.vy+(b.vy-a.vy)*k
        p.vz=a.vz+(b.vz-a.vz)*k
        p.speed=hypot(p.vx,p.vz)
      }else if(v.kind==='bolt')p.pitch=a.pitch+(b.pitch-a.pitch)*k
      else if(!v.seats&&v.hp&&Number.isFinite(a.pitch)&&Number.isFinite(b.pitch))
        p.pitch=a.pitch+(b.pitch-a.pitch)*min(k,1)
      if(v.seats)for(const field of dynamics){
        if((field==='dive'||field==='sway')&&v[field]==null)continue
        const start=a[field]??0
        const delta=b[field]-start
        // The fighter crosses +π to −π inverted. Take the short arc so
        // remote pilots see a continuous turn instead of a reversed roll.
        const step=(field==='turret'||field==='bank'&&v.kind==='jet')&&abs(delta)>Math.PI?
          atan2(sin(delta),cos(delta)):delta
        p[field]=start+step*min(k,1)
      }
      if(v.action&&a.action===v.action&&b.action===v.action){
        const u=min(k,1)
        for(const key of movementFields)if(Number.isFinite(a[key])&&Number.isFinite(b[key]))
          p[key]=a[key]+(b[key]-a[key])*u
        if(Number.isFinite(a.gaitPhase)&&Number.isFinite(b.gaitPhase)){
          const d=b.gaitPhase-a.gaitPhase
          p.gaitPhase=(1+a.gaitPhase+(d-Math.round(d))*k)%1
        }
        if(a.age<=b.age)p.sampleAge=a.age+(b.age-a.age)*k
      }
      // Keep the jump pose until the displayed feet reach the landing, even during a shot.
      if(a.airborne||b.airborne){
        const u=min(1,k)
        p.y=a.y+(b.y-a.y)*u
        p.airborne=u<1?a.airborne||u>0:b.airborne
        p.vy=b.airborne?(a.airborne?a.vy+(b.vy-a.vy)*u:b.vy):u<1?a.vy:0
      }
    }
    return displayed
  }
}
