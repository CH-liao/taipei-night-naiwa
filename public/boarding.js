import {roadSpecs,craftSpecs,carShell,seatPose,seatSide,riding,marine} from './rules.js'

const duration={door:3,bike:2.7,climb:3.2,craft:3.2,boat:3.1,pack:2.6,ramp:3.3}
function approach(v,seat){
  const k=v.kind
  if(k==='jetpack')return 'pack'
  if(riding(k))return 'bike'
  if(marine(k))return 'boat'
  if(craftSpecs[k])return 'craft'
  if(k==='apc'&&seat>=2&&v.mode&&v.deploy>.7)return 'ramp'
  const spec=roadSpecs[k]
  return spec.seatY>.72||spec.price&&!spec.cab?'climb':'door'
}

export function transferPlan(v,seat,spot,out,start){
  const {x,y,z}=spot,style=approach(v,seat)
  const offset=(x-v.x)*Math.cos(v.yaw)-(z-v.z)*Math.sin(v.yaw)
  const side=Math.abs(offset)>.12?Math.sign(offset):seatSide(v.kind,seat)
  const spec=roadSpecs[v.kind]
  const shell=spec?.cab??(style==='door'?carShell(v.kind):null)
  const rear=seat>=2
  const aft=rear?shell?.quarter:shell?.doorStart
  const swing=Number.isFinite(aft)&&(!spec?.cab||seat<spec.cab.count)?aft:null
  const yaw=out?Math.atan2(x-v.x,z-v.z):spot.yaw
  return {id:v.id,kind:v.kind,seat,out,start,duration:duration[style],style,foot:{x,y,z,yaw},side,swing}
}

const mix=(a,b,t)=>a+(b-a)*t
function ease(t,start,end){
  const u=Math.min(1,Math.max(0,(t-start)/(end-start)))
  return u*u*(3-2*u)
}
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t

// Move the driver along the same local axes as the approaching player.
// The door remains open until both characters are clear of its sweep.
const pullTime=(t,time)=>Math.max(0,Math.min(1,(time-t.start-.95)/1.8))
export function driverPose(t,v,time){
  const pull=pullTime(t,time),side=t.side
  const end=seatPose(v,0),s=Math.sin(v.yaw),c=Math.cos(v.yaw)
  const along=(end.x-v.x)*s+(end.z-v.z)*c
  const across=(end.x-v.x)*c-(end.z-v.z)*s
  const over=ease(pull,.22,.745),away=ease(pull,.49,1)
  const sill=roadSpecs[v.kind].w/2
  const lateral=mix(across,side*(sill+.54),over)+side*.34*away
  const row=along-t.retreat*away
  const yaw=v.yaw+side*(1.42*ease(pull,.13,.63)+1.1*away)
  const seatMix=1-ease(pull,.25,.705)
  const hop=.075*ease(pull,.29,.46)*(1-ease(pull,.51,.74))
  return {x:v.x+c*lateral+s*row,z:v.z-s*lateral+c*row,y:mix(v.y,end.y,seatMix)+hop,
    pull,seatMix,yaw,kind:v.kind,side,seat:0}
}

// Server and renderer sample the same clock. Reverse the path on exit.
// First walk to the sill, then step up, pivot into the seat and settle.
export function transferPose(plan,v,time){
  const {foot,seat,style,side}=plan
  const progress=Math.min(1,Math.max(0,(time-plan.start)/plan.duration))
  const elapsed=time-plan.start
  const phase=plan.victim?Math.min(1,Math.max(0,Math.min(elapsed/.95,1)*.36)+Math.max(0,(elapsed-2.75)/1.95)*.64):plan.out?1-progress:progress
  const end=seatPose(v,seat),spec=roadSpecs[v.kind]??craftSpecs[v.kind]
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  const along=(end.x-v.x)*s+(end.z-v.z)*c
  const bike=style==='bike',ramp=style==='ramp',pack=style==='pack',craft=style==='craft'
  const climb=style==='climb',boat=style==='boat'
  // Aircraft wings do not define cabin width. Enter an APC at its lowered ramp.
  const hinged=plan.swing!=null
  const edge=ramp?side*.46:side*(pack?.42:bike?.67:craft?Math.min(1.58,spec.w/2+.26):spec.w/2+(hinged?.54:.28))
  const row=ramp?-spec.d/2-1.32:along+(bike?-.14:0)
  const approach=ease(phase,0,.36),cross=ease(phase,ramp?.27:hinged?.39:.36,hinged?.84:.89)
  const seatMix=ease(phase,bike?.51:.55,.9)
  // An approach from the bonnet or boot goes around the nearest corner
  // before following the side of the vehicle to the opening.
  const dx=foot.x-v.x,dz=foot.z-v.z
  const forward=dx*s+dz*c
  const around=!ramp&&!pack&&!craft&&!boat&&Math.abs(forward)>spec.d/2&&Math.abs(dx*c-dz*s)<Math.abs(edge)
  let lateral=mix(dx*c-dz*s,edge,around?ease(phase,0,.17):approach)
  let longitudinal=mix(forward,row,around?ease(phase,.17,.38):approach)
  if(hinged){
    // Stay aft of the sweeping panel, then step forwards through the open
    // sill. Reverse the same arc to clear the closing door on the way out.
    const reach=ease(phase,0,.21),through=ease(phase,.31,.51)
    const outside=side*(spec.w/2+.75)
    lateral=mix(mix(dx*c-dz*s,outside,around?ease(phase,0,.11):reach),edge,through)
    longitudinal=mix(mix(forward,plan.swing-.29,around?ease(phase,.085,.24):reach),row,through)
  }
  // When the driver is on the far side, take the short route around a
  // bumper instead of cutting diagonally across the occupied cabin.
  if(plan.victim&&phase<.235&&side*(dx*c-dz*s)<-.1){
    const bumper=(forward>0?1:-1)*(spec.d/2+.43)
    const corner=side*(spec.w/2+.56)
    lateral=mix(mix(dx*c-dz*s,-corner,ease(phase,0,.062)),corner,ease(phase,.055,.143))
    lateral=mix(lateral,hinged?side*(spec.w/2+.75):edge,ease(phase,.145,.235))
    longitudinal=mix(mix(forward,bumper,ease(phase,0,.064)),longitudinal,ease(phase,.139,.235))
  }
  const pull=plan.victim&&elapsed>=.95&&elapsed<=2.75?pullTime(plan,time):undefined
  let pullTarget
  if(pull!=null){
    const grab=ease(pull,0,.22),release=ease(pull,.70,1)
    const tug=ease(pull,.235,.72)
    const into=grab*(1-release)
    lateral=mix(lateral,side*(spec.w/2+(bike?.45:.26)+(bike?1:1.19)*tug),into)
    longitudinal=mix(longitudinal,along-.08-.24*tug,into)
    const driver=driverPose(plan,v,time)
    pullTarget={x:driver.x+c*side*.11,y:driver.y+.89,z:driver.z-s*side*.11}
  }
  const x=mix(v.x+c*lateral+s*longitudinal,end.x,cross)
  const z=mix(v.z-s*lateral+c*longitudinal,end.z,cross)
  const lift=bike?.17:pack?.035:climb||craft?.28:boat?.22:.075
  const step=ease(phase,climb||boat?.26:.36,ramp?.83:.69)
  let y=mix(foot.y,end.y,step)+lift*ease(phase,.31,.58)*(1-ease(phase,.6,.89))
  if(pullTarget&&climb)y+=Math.max(0,pullTarget.y-y-1.46)*ease(pull,0,.2)*(1-ease(pull,.72,1))
  const facing=v.yaw-(ramp||pack?0:side*(bike?.57:Math.PI/2))
  const yaw=turn(turn(foot.yaw,facing,ease(phase,0,.32)),end.yaw,ease(phase,.39,.86))
  return {x,y,z,yaw,progress,phase,seatMix,style,side,pull,pullTarget}
}
