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

// Only the local start and the chosen bumper travel over the wire. Both
// peers reconstruct the same rounded path and index it by metres walked.
const paths=new WeakMap(),pace=3.55,rampTime=.28
const handleTime=.41,pullSeconds=1.8,sitSeconds=1.95
export const pullAt=(plan,fraction)=>(plan.approachTime??.95)+pullSeconds*fraction
function pathFor(plan){
  const {route,side,swing,kind}=plan
  if(paths.has(route))return paths.get(route)
  const spec=roadSpecs[kind],edge=side*(spec.w/2+.77)
  const z=route.bumper*(spec.d/2+.78)
  const end=[swing==null?side*(spec.w/2+.28):edge,swing==null?route.row:swing-.29]
  const nodes=[[route.x,route.z]]
  const runway=Math.abs(z-route.z)
  if(route.corner){
    const clearance=Math.min(.77,.47+.17*runway)
    nodes.push([-side*(spec.w/2+clearance),z])
  }
  nodes.push([edge,z],end)
  const points=[]
  let length=0
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
  const lerp=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)]
  function add(q){
    if(points.length)length+=dist(q,points.at(-1))
    points.push([...q,length])
  }
  add(nodes[0])
  for(let i=1;i<nodes.length-1;i++){
    const a=nodes[i-1],b=nodes[i],c=nodes[i+1]
    const ab=dist(a,b),bc=dist(b,c),radius=Math.min(.92,ab*.46,bc*.46)
    if(radius<.001)continue
    const from=lerp(b,a,radius/ab),to=lerp(b,c,radius/bc)
    for(let j=0;j<=10;j++){
      const t=j/10
      add(lerp(lerp(from,b,t),lerp(b,to,t),t))
    }
  }
  add(end)
  function at(d){
    if(d<=0)return points[0]
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      if(b[2]>=d)return lerp(a,b,(d-a[2])/(b[2]-a[2]))
    }
    return end
  }
  const path={at,length}
  paths.set(route,path)
  return path
}

export function planDriverPull(plan,v,victim,bumper=0){
  plan.victim=victim
  plan.approachTime=.95
  if(!riding(v.kind)){
    plan.side=seatSide(v.kind,0)
    const {foot}=plan,s=Math.sin(v.yaw),c=Math.cos(v.yaw)
    const x=(foot.x-v.x)*c-(foot.z-v.z)*s
    if(x*plan.side<-.1){
      const z=(foot.x-v.x)*s+(foot.z-v.z)*c
      const seat=seatPose(v,0),row=(seat.x-v.x)*s+(seat.z-v.z)*c
      // Decide the topology before the wire format rounds metres to mm.
      const end=bumper||Math.sign(z)||-1
      const corner=z*end<roadSpecs[v.kind].d/2+.4
      plan.route={x,z,row,bumper:end,corner}
      plan.route.seconds=pathFor(plan).length/pace+rampTime
      plan.approachTime=plan.route.seconds+handleTime
    }
  }
  plan.duration=pullAt(plan,1)+sitSeconds
  return plan
}

function walkRoute(plan,v,time){
  const {at,length}=pathFor(plan),t=Math.max(0,time),left=plan.route.seconds-t
  const ramp=t=>pace*t*t/(2*rampTime)
  const d=t<rampTime?ramp(t):left<rampTime?length-ramp(left):pace*(t-.5*rampTime)
  // Fix the initial look-ahead until the feet have turned. Otherwise a
  // moving tangent can cross the ±π seam midway through the first pivot.
  const look=Math.max(d,pace*(.42-.5*rampTime))
  const a=at(look-.62),b=at(look+.62)
  const routeYaw=v.yaw+Math.atan2(b[0]-a[0],b[1]-a[1])
  return {point:at(d),fraction:d/length,routeTravel:d,routeYaw,routeSpeed:pace*Math.min(1,t/rampTime,left/rampTime)}
}

// Move the driver along the same local axes as the approaching player.
// The door remains open until both characters are clear of its sweep.
const pullTime=(t,time)=>Math.max(0,Math.min(1,(time-t.start-pullAt(t,0))/pullSeconds))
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
  const {route}=plan
  const walk=route&&elapsed<=route.seconds?walkRoute(plan,v,elapsed):null
  let phase=plan.out?1-progress:progress,pull
  if(plan.victim){
    // Hold the door open at phase .36 until the driver is clear.
    if(walk)phase=.205*walk.fraction
    else if(elapsed<pullAt(plan,0)){
      phase=route ? .205+.155*(elapsed-route.seconds)/handleTime : .36*Math.max(0,elapsed)/pullAt(plan,0)
    }else if(elapsed<=pullAt(plan,1)){
      phase=.36
      pull=pullTime(plan,time)
    }else phase=Math.min(1,.36+.64*(elapsed-pullAt(plan,1))/sitSeconds)
  }
  const end=seatPose(v,seat),spec=roadSpecs[v.kind]??craftSpecs[v.kind]
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  const along=(end.x-v.x)*s+(end.z-v.z)*c
  const bike=style==='bike',ramp=style==='ramp',pack=style==='pack',craft=style==='craft'
  const climb=style==='climb',boat=style==='boat'
  // Aircraft wings do not define cabin width. Enter an APC at its lowered ramp.
  const hinged=plan.swing!=null
  const edge=ramp?side*.46:side*(pack?.42:bike?(plan.victim?.94:.67):craft?Math.min(1.58,spec.w/2+.26):spec.w/2+(hinged?.54:.28))
  const row=ramp?-spec.d/2-1.32:along+(bike?-.14:0)
  const approach=ease(phase,0,.36),cross=ease(phase,ramp?.27:hinged?.39:.36,hinged?.84:.89)
  const seatMix=ease(phase,bike?.51:.55,.9)
  // An approach from the bonnet or boot goes around the nearest corner
  // before following the side of the vehicle to the opening.
  const dx=foot.x-v.x,dz=foot.z-v.z
  const forward=dx*s+dz*c
  const around=!route&&!ramp&&!pack&&!craft&&!boat&&Math.abs(forward)>spec.d/2&&Math.abs(dx*c-dz*s)<Math.abs(edge)
  let lateral=mix(dx*c-dz*s,edge,around?ease(phase,0,.17):approach)
  let longitudinal=mix(forward,row,around?ease(phase,.17,.38):approach)
  if(route){lateral=edge;longitudinal=row}
  if(hinged){
    // Stay aft of the sweeping panel, then step forwards through the open
    // sill. Reverse the same arc to clear the closing door on the way out.
    const reach=route?1:ease(phase,0,.21),through=ease(phase,.31,.51)
    const outside=side*(spec.w/2+(route ? .77 : .75))
    lateral=mix(mix(dx*c-dz*s,outside,around?ease(phase,0,.11):reach),edge,through)
    longitudinal=mix(mix(forward,plan.swing-.29,around?ease(phase,.085,.24):reach),row,through)
  }
  if(walk){
    const drift=1-ease(walk.fraction,0,.29)
    lateral=walk.point[0]+(dx*c-dz*s-route.x)*drift
    longitudinal=walk.point[1]+(forward-route.z)*drift
  }
  let pullTarget
  if(pull!=null){
    const grab=ease(pull,0,.22),release=ease(pull,.70,1)
    const tug=ease(pull,.235,.72)
    const into=grab*(1-release)
    lateral=mix(lateral,side*(spec.w/2+(bike?.55:.26)+(bike?1.03:1.19)*tug),into)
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
  const startYaw=route?facing:turn(foot.yaw,facing,ease(phase,0,.32))
  const yaw=turn(startYaw,end.yaw,ease(phase,.39,.86))
  if(walk){
    const {routeTravel,routeYaw,routeSpeed}=walk
    const heading=turn(foot.yaw,routeYaw,ease(elapsed,0,.42))
    return {x,y,z,yaw:turn(heading,facing,ease(elapsed,route.seconds-.48,route.seconds)),
      progress,phase,seatMix,style,side,routeTravel,routeYaw,routeSpeed}
  }
  return {x,y,z,yaw,progress,phase,seatMix,style,side,pull,pullTarget}
}
