// The route clock runs towards the seat in either direction. Resolve the
// normal gait and cushion endpoints with the existing skeleton, then rotate
// the joints between them. No bone is stretched and neither endpoint needs
// a second rig, an animation timer or a stored previous frame.
import {armStance,lowerStance,upperStance,thigh,shin} from './stance.js'
import {lowSeat} from './seat-posture.js'
import {rampMotion} from './boarding-ramp.js'
import {boardingGrips} from './boarding-grips.js'
import {cockpitMotion} from './boarding-cockpit.js'
import {liftMotion} from './boarding-lift.js'

const {atan2,cos,sin,min,max,hypot,PI}=Math
const mix=(a,b,k)=>a+(b-a)*k
export function easePhase(t,a,b){
  const u=min(1,max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const pulse=(t,a,b,c,d)=>easePhase(t,a,b)*(1-easePhase(t,c,d))
const angle=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k

// A low roof needs the knees and horns tucked before the near cheek
// crosses the door post. The camera shares this curve with the spine.
export function boardingBend(frame,kind){
  const {phase:t,style,seatMix}=frame
  if(lowSeat(kind)&&(style==='climb'||style==='craft'))return easePhase(t,.305,.605)
  if(lowSeat(kind))return easePhase(t,.345,.665)
  if(style==='door')return easePhase(t,.385,.703)
  if(style==='bike')return easePhase(t,.39,.764)
  return seatMix
}

// Pull the legs up under a shallow canopy instead of lifting the whole
// head by the height of the step. Leave open cockpits and tall cabs free.
export function roofTuck(frame,kind){
  if(frame.style==='door')return (lowSeat(kind)?.051:.119)*pulse(frame.phase,.32,.505,.762,.902)
  if(frame.style!=='craft'&&frame.style!=='climb')return 0
  const depth=kind==='skycar'?.251:kind==='jet'?.174:lowSeat(kind)?.153:0
  return depth*pulse(frame.phase,.32,.539,.61,.885)
}

function approach(s,pos,yaw,legs){
  const {foot,route}=s.transfer,{phase:t,style,routeTravel,routeSpeed,routeYaw}=s.transferPose
  const dx=pos.x-foot.x,dz=pos.z-foot.z,travel=hypot(dx,dz)
  const ramp=style==='ramp'
  const u=pulse(t,0,.128,ramp?.61:.245,ramp?.812:.37)
  let distance=travel,speed=min(3.7,travel/max(.04,t)*2.1)*u
  let heading=travel>.01?atan2(dx,dz):yaw
  if(s.transferPose.approaching){
    distance=routeTravel
    speed=routeSpeed
    heading=routeYaw
  }else if(route){
    // The chord shortens behind a bumper even as the walker is advancing.
    // Drive the feet by distance along the path instead, then stop over
    // the planted ankle before the short step towards the door handle.
    const arrival=s.transfer.victim?.205:.09
    if(routeTravel!=null){
      distance=routeTravel
      speed=min(5,routeSpeed)*pulse(t,0,.011,arrival-.016,arrival)
      heading=routeYaw
    }else{
      distance=max(0,t-arrival)*4.53
      speed=2.43*pulse(t,arrival,arrival+.039,.302,.361)
      heading=yaw
    }
  }
  const stride={phase:(.16+distance/1.78)%1,vx:speed*sin(heading),vz:speed*cos(heading),
    turn:0,brake:0,crouch:0,dodge:0,landTime:1,impact:0,lead:1,step:0,land:0}
  const gait=lowerStance(s,pos,yaw,legs,stride)
  return {gait,body:upperStance(s,gait,false)}
}

// Counter-rotate the shoe while stepping, then allow the seat-specific
// pedal or footpeg pitch to take over. Keep the heel above the approach
// surface when the hips drop before both feet are inside.
function stepLeg(b,seated,k,lift,across,back){
  const shoe=b.pitch-b.swing-b.bend
  b.swing=mix(b.swing,seated.swing,k)-lift*(back?.47:1.12)
  b.bend=mix(b.bend,seated.bend,k)+lift*(back?1.54:1.31)
  b.roll=mix(b.roll,seated.roll,k)+across
  b.yaw=mix(b.yaw,seated.yaw,k)+across*.51
  b.pitch=mix(shoe,seated.pitch,k)-lift*(back?.28:.052)
  b.grade*=1-k
  b.hipZ*=1-k
  return legDrop(b)
}

function legDrop(b){
  const pitch=b.swing+b.bend+b.pitch
  const bottom=.089*cos(pitch)+.063*sin(pitch)+.148*Math.abs(sin(pitch))
  return (thigh*cos(b.swing)+shin*cos(b.swing+b.bend))*cos(b.roll)+bottom
}

export function boardingMotion(s,pos,yaw,limbs){
  const {style,side,phase:t}=s.transferPose
  const door=style==='door',bike=style==='bike',boat=style==='boat'
  const climb=style==='climb',craft=style==='craft',pack=style==='pack',ramp=style==='ramp'
  const low=lowSeat(s.kind),sit=boardingBend(s.transferPose,s.kind)
  const standing={...s,vehicle:null,action:'idle',speed:0,weapon:0}
  const {gait,body}=approach(standing,pos,yaw,limbs)
  const seated=[{d:-1},{d:1}]
  const ride=lowerStance(s,pos,yaw,seated)
  const seatBody=upperStance(s,ride,false)
  const lean=pulse(t,.245,.46,.52,.79)
  const load=pulse(t,.235,.395,.428,.61)
  const support=pulse(t,.175,.351,.49,.727)
  const strap=pulse(t,.295,.454,.53,.78)
  const duck=door?pulse(t,.305,.506,.765,.905):0
  const tilt=side*(bike?.179:boat?.145:pack?.039:.092)*lean
  let clearance=0
  for(const [i,b] of limbs.entries()){
    const {d}=b,outer=d===side
    const reach=armStance(standing,gait,body,d,false)
    const grip=armStance(s,ride,seatBody,d,false)
    // Climb a high step hand over hand. A rider reaches the bars first,
    // swings the far leg over the pillion and then gathers the near foot.
    const beat=sin((t-.347)*PI*8)*d*side
    let lift=outer?pulse(t,.48,.626,.66,.814):pulse(t,.282,.426,.48,.641)
    let open=d*lift*.156,back=false
    let hand=support*(outer?.58:1),raise=-.81,flex=-.69,sweep=d*.28
    if(bike){
      back=!outer
      lift=back?pulse(t,.31,.532,.6,.82):pulse(t,.51,.649,.68,.85)*.435
      open=d*lift*(back?1.18:.26)
      hand=support;raise=-.94;flex=-.43;sweep=d*.124
    }else if(pack){
      lift*=.279;open*=.38
      hand=strap;raise=-.13;flex=-2.38;sweep=-d*.36
    }else if(climb||craft){
      lift=max(lift*.82,(.47+.39*beat)*lean)
      open=d*.19*lift
      hand=support;raise=-(craft?1.41:1.88)-beat*.297;flex=-.63+beat*.18
    }else if(boat){
      open=d*lift*.381
      hand=support;raise=outer?-.239:-1.04;flex=outer?-.48:-.749;sweep=d*(outer?1.13:.21)
    }else if(ramp){
      lift*=.16;open*=.26
      hand*=.48;raise=-.37;flex=-.98
    }else if(door){
      // Keep the inside elbow bent while clearing the post. Pull the
      // outer hand back towards the lap as the door comes in.
      const close=outer?pulse(t,.569,.693,.747,.873):0
      hand=max(hand,close,duck*(outer?.91:.725))
      raise=mix(-.48,-.25,duck)-.162*close
      flex=-.746-.774*duck
      sweep=mix(d*(.147-.392*duck),side*.679,close)
      open*=.58
    }
    const handMix=easePhase(t,bike?.402:.482,bike?.759:.844)
    const arm={}
    for(const key of ['raise','flex','flare','sweep','wrist']){
      const base=reach[key]||0,goal=grip[key]||0
      arm[key]=key==='sweep'?angle(base,goal,handMix):mix(base,goal,handMix)
    }
    arm.raise=mix(arm.raise,raise,hand)
    arm.flex=mix(arm.flex,flex,hand)
    arm.sweep=angle(arm.sweep,sweep,hand)
    arm.flare=mix(arm.flare,d*(boat?.58:pack?.324:door?.051:.135),hand)
    b.transferArm=arm
    const folded=low||door?1-.73*sit:.89
    // The second heel must rise before its toe sweeps across the sill,
    // particularly where the race pedals sit level with the hips.
    const heel=door&&outer?(low?.491:.241)*pulse(t,.391,.495,.54,.63):0
    const tuck=(low?.066:.229)*duck
    clearance=max(clearance,stepLeg(b,seated[i],sit,lift*folded+tuck+heel,open,back))
  }
  gait.hip.x=gait.hip.x*(1-sit)+side*lean*(bike?.112:.052)
  gait.hip.y=mix(gait.hip.y,ride.hip.y,sit)-(pack?.055:bike?.082:.123)*load-roofTuck(s.transferPose,s.kind)
  const excess=clearance+min(0,s.transfer.foot.y-pos.y)-gait.hip.y
  gait.hip.y+=max(0,excess)*pulse(t,0,.142,.548,.777)
  gait.hip.z=gait.hip.z*(1-sit)-.062*load
  for(const key of ['x','y','z','rx','ry','rz','hx','hy','hz'])body[key]=mix(body[key],seatBody[key],sit)
  body.rx+=lean*(bike?.35:pack?.08:ramp?.16:.303)*(low?1-sit:1)
  body.rz+=tilt
  body.ry-=side*support*(door?.25:.113)
  body.hx+=lean*(climb?-.19:door?.185:.095)
  body.hy+=side*(.29*lean-.23*support)
  body.hz-=tilt*.57
  if(door){
    // Guide the horns below the rolled edge of the roof while keeping
    // the knees up. The bucket-seat rig is already reclined.
    body.x-=side*.052*duck
    body.y-=(low?.021:.064)*duck
    body.rx+=(low?-.035:.233)*duck
    body.hx+=(low?.89:.479)*duck
  }
  const pull=s.transferPose.pull
  if(pull>0&&pull<1)pullDriver(s.transferPose,body,gait.hip,limbs,low)
  if(ramp)rampMotion(s.transferPose,gait,limbs,body,seated,ride)
  if(s.transferPose.access?.low){
    cockpitMotion(s.transferPose,gait.hip,body,limbs,seated)
    // During the change from walking to the first plant the two poses
    // blend in joint space. Compensate the resulting arc of the boot.
    const floor=s.transfer.foot.y-pos.y
    const drop=Math.max(...limbs.map(legDrop))
    gait.hip.y+=max(0,floor+drop+.006-gait.hip.y)*pulse(t,0,.083,s.kind==='dragster'?.862:.218,s.kind==='dragster'?.937:.265)
  }else if(s.transferPose.access)liftMotion(s,gait,limbs,body,seated,ride)
  else boardingGrips(s,gait,body,limbs,ride)
  gait.transferBody=body
  return gait
}

// The extra beat happens outside the vehicle. Both ends blend back to
// exactly the same pose at the door, even if a snapshot skips a beat.
function pullDriver(frame,body,hip,limbs,low){
  const {side,pull:u,pullTarget:target,yaw}=frame
  const weight=pulse(u,0,low?.131:.169,.783,1)
  const tuck=low?pulse(u,.009,.089,.127,.208):0
  const grip=pulse(u,.017,.21,.705,.858)
  const pull=easePhase(u,.268,.691),release=easePhase(u,.724,.94)
  const strain=pulse(u,.196,.391,.555,.731)
  const feet=2*PI*(1.5*easePhase(u,.216,.738)-.87*easePhase(u,.738,.961))
  const dx=target?target.x-frame.x:0,dz=target?target.z-frame.z:0
  const x=dx*cos(yaw)-dz*sin(yaw),z=target?dx*sin(yaw)+dz*cos(yaw):.723-.28*pull
  const y=target?target.y-frame.y:1.09
  const high=easePhase(y,1.21,1.58)
  const bike=frame.style==='bike'
  const aside=bike?0:low?-1.138*pulse(u,.116,.33,.464,.625):
    pulse(u,.066,.219,.59,.757)*(1-.615*easePhase(y,1.132,1.385))
  const stoop=low?.957:.593-.119*high
  const focus=atan2(x,max(.16,z))
  const brace=bike?easePhase(hypot(x,z),.42,.82)*pulse(u,0,.21,.49,.732):0
  // Reach from the hip with a braced front foot when the driver sits
  // high above the step. Let go of that load before rocking backwards.
  const stretch=pulse(u,.053,.209,.446,.603)*easePhase(hypot(x,z),.774,.873)*
    (low?.41:easePhase(y,1.167,1.454))
  const highBar=bike?stretch*easePhase(y,1.397,1.805):0
  const tug=easePhase(u,.68,.803)
  const bow=mix(stoop,.561,pull)-.862*tug+.26*release
  // The trailing foot takes the load first. The hips then lead the
  // shoulders backwards and rotate aside as the passenger clears the sill.
  hip.x=mix(hip.x,side*(.038*cos(feet)-.063*pull-.038*aside)+(.064+.041*brace)*sin(focus),weight)
  hip.y=mix(hip.y,min(.781,(low?.549:.625)+.04*pull-.037*strain+(.112+.051*brace)*high+.026*stretch),weight)
  hip.z=mix(hip.z,.042+.055*strain-.119*tug-(low?.159:0)*(1-pull)+.028*brace*cos(focus)+.036*stretch,weight)
  body.rx=mix(body.rx,bow,weight)
  body.ry=mix(body.ry,(bike?.946:.48)*focus+side*(.105*strain-.195*pull),weight)
  body.rz=mix(body.rz,side*(.051*strain-.115*pull+.365*aside)-.07*brace*sin(focus),weight)
  hip.x+=.103*highBar*sin(body.ry)*weight
  body.x=mix(body.x,(.133+.063*brace+.04*highBar)*sin(body.ry)-side*.024*aside,weight)
  body.y=mix(body.y,.24*cos(bow)-.079*tuck+.061*highBar+(low?.036*strain:0),weight)
  body.z=mix(body.z,.24*sin(bow)+.043*strain+.061*high+.012*stretch,weight)
  body.hx=mix(body.hx,(low?.671:.116)-.054*bow+.152*pull+.185*tuck,weight)
  body.hy=mix(body.hy,.34*focus-body.ry*.47,weight)
  body.hz=mix(body.hz,-body.rz*.43,weight)
  let clearance=0
  for(const b of limbs){
    const d=b.d
    const beat=d*side
    const lift=max(0,beat*sin(feet)*(u<.738?1:-1))**2
    const reach=.212-.104*(1-pull)
    const down=hip.y-.089-lift*.118,across=d*.099-hip.x
    const forward=beat*reach*cos(feet)-hip.z
    const bend=Math.acos(min(1,max(-1,(down*down+across*across+forward*forward-thigh**2-shin**2)/(2*thigh*shin))))
    const swing=-atan2(forward,hypot(down,across))-atan2(shin*sin(bend),thigh+shin*cos(bend))
    b.swing=mix(b.swing,swing,weight)
    b.bend=mix(b.bend,bend,weight)
    b.roll=mix(b.roll,atan2(across,down),weight)
    b.yaw=mix(b.yaw,0,weight)
    b.pitch=mix(b.pitch,-swing-bend+.145*lift,weight)
    clearance=max(clearance,legDrop(b))
  }
  hip.y+=max(0,clearance-hip.y)*pulse(u,0,.03,.98,1)
  for(const b of limbs){
    const {d}=b,beat=d*side
    // The rider sits on the centre line, nearly crosswise to the player.
    // Grasp the near side of the jacket instead of reaching through it.
    const spread=bike?.172:.162,near=bike?.071:-beat*.105*aside
    const drop=low&&beat<0?.025*pulse(u,.226,.317,.414,.517):0
    const held=pullGrip(body,hip,d,x+d*spread*cos(focus)-near*sin(focus),y+beat*.041-drop,
      z-d*spread*sin(focus)-near*cos(focus))
    const arm=b.transferArm
    for(const key of ['raise','flex','sweep','flare','wrist'])arm[key]=mix(arm[key],held[key],grip)
    arm.grasp=pulse(u,.178,.24,.694,.782)
  }
}

// Inverse chest rotation followed by the same two-link reach as the
// handlebar rig. Clamp the angle when a tall cab is beyond arm's reach.
function pullGrip(body,hip,d,x,y,z){
  const {rx,ry,rz}=body
  x-=hip.x+body.x;y-=hip.y+body.y;z-=hip.z+body.z
  const up=y*cos(rx)+z*sin(rx),front=z*cos(rx)-y*sin(rx)
  const lateral=x*cos(ry)-front*sin(ry)
  const dx=lateral*cos(rz)+up*sin(rz)-d*.26
  const dy=up*cos(rz)-lateral*sin(rz)-.221
  const dz=max(.057,x*sin(ry)+front*cos(ry))
  const length=min(.581,max(.15,hypot(dx,dy,dz)))
  const bend=Math.acos((length**2-.294**2-.288**2)/(2*.294*.288))
  const raise=atan2(.288*sin(bend),.294+.288*cos(bend))-atan2(hypot(dx,dz),-dy)
  return {raise,flex:-bend,sweep:atan2(dx,dz),flare:0,wrist:min(.487,max(-.487,bend-raise-rx-1.5))}
}
