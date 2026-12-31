import {fighter} from './gunnery.js'
import {hasAccess,accessPose,accessAt} from './boarding-access.js'
import {doorStep} from './boarding-grips.js'
import {rampPose} from './boarding-ramp.js'
import {doorAngle,roadSpecs,craftSpecs,carShell,seatPose,seatSide,riding,marine} from './rules.js'

// The shared timeline is in wall seconds, including entry walks, detours and pulls.
const duration={door:1.55218,bike:1.39699,climb:1.65564,craft:1.65564,boat:1.60391,pack:1.34519,ramp:1.70737}
const releaseTime={mirage:.24836,hive:.68299,b2:.66227,stealth:.17381,gunship:.31563,skyfort:.68299,ufo2:.22246,mech:.26901}
const stairs={apc:.43463,tank:.43463,salvo:.28973,mammoth:.28973,frigate:1.39699,yacht:1.27281}
const climbTime=(kind,out)=>stairs[kind]??(out?releaseTime[kind]??0:0)
function seatTime(kind,out,style){
  if(kind==='stealth')return 1.15899
  if(kind==='hive'&&!out)return 1.27358
  if(kind==='jetski')return 1.61427
  return duration[style]
}
function climbingPhase(plan,time){
  const base=seatTime(plan.kind,plan.out,plan.style),extra=climbTime(plan.kind,plan.out)
  if(plan.out&&releaseTime[plan.kind]){
    const hinge=base*.675
    const travel=Math.max(0,Math.min(1,(time-hinge)/(base-hinge+extra)))
    return Math.max(0,Math.min(1,(time-extra*travel)/base))
  }
  const u=Math.max(0,Math.min(1,(time-base*.215)/(base*.295+extra)))
  return Math.max(0,Math.min(1,(time-extra*u)/base))
}
export function doorRemaining(phase,kind){
  // Work cabs swing out before either boot is loaded on the ladder.
  // Keep the unoccupied staircase clear on the way down as well.
  if(roadSpecs[kind]?.cab)return .17*Math.max(0,Math.min(1,(phase-.089)/.102,(.964-phase)/.114))
  return .17*Math.max(0,Math.min(1,(phase-.225)/.13,(.97-phase)/.13))
}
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
  const {x,y,z}=spot
  let style=approach(v,seat)
  if(style==='ramp'&&(x-v.x)*Math.sin(v.yaw)+(z-v.z)*Math.cos(v.yaw)>-roadSpecs.apc.d/2+.72)style='climb'
  const offset=(x-v.x)*Math.cos(v.yaw)-(z-v.z)*Math.sin(v.yaw)
  const side=Math.abs(offset)>.12?Math.sign(offset):seatSide(v.kind,seat)
  const spec=roadSpecs[v.kind]
  const shell=spec?.cab??(style==='door'?carShell(v.kind):null)
  const rear=seat>=2
  const aft=rear?shell?.quarter:shell?.doorStart
  const swing=Number.isFinite(aft)&&(!spec?.cab||seat<spec.cab.count)?aft:null
  const yaw=out?Math.atan2(x-v.x,z-v.z):spot.yaw
  const plan={id:v.id,kind:v.kind,seat,out,start,duration:seatTime(v.kind,out,style)+(style==='ramp'?0:climbTime(v.kind,out)),style,foot:{x,y,z,yaw},side,swing}
  if(swing!=null&&side!==seatSide(v.kind,seat))planDetour(plan,v)
  if(style==='door'&&spec.performance&&swing!=null){
    plan.handle=.15001
    plan.duration+=plan.handle
  }
  if(!plan.route&&style!=='ramp'&&hasAccess(v.kind)){
    // A rental marker can be out at a wingtip or at the aft flight deck.
    // Walk to the entrance first instead of covering the entire span in a step.
    const {outer,landing}=accessAt(v.kind,seat,side,0)
    const forward=(x-v.x)*Math.sin(v.yaw)+(z-v.z)*Math.cos(v.yaw)
    if(v.kind==='b2'&&Math.hypot(offset-side*outer,forward-landing)>.6){
      // Clear the sawtooth tail and round the actual 8.8 m half-span.
      // Forward approaches stay outside the swept leading edge.
      const points=[[offset,forward]],u=Math.abs(offset)
      if(forward<4.55-.94*u){
        const aft=Math.min(forward,-5.52)
        if(u<9.4)points.push([offset,aft],[side*9.65,aft])
        points.push([side*9.65,-3.18])
      }else if(u<outer)points.push([offset,Math.max(5.38,forward)])
      if(u>4||points.length>=3)points.push([side*3.7,2.2])
      points.push([side*outer,landing])
      plan.lead={points}
      plan.lead.seconds=walkDuration(plan)
      plan.duration+=plan.lead.seconds
    }else if(fighter(v.kind)&&Math.hypot(offset-side*outer,forward-landing)>.6){
      const {w,d}=craftSpecs[v.kind],u=Math.abs(offset),edge=w/2+.78
      const front=v.kind==='vtol'?1.67:v.kind==='jet'?1.43:2.84
      const points=[[offset,forward]]
      if(forward<front-.3){
        // Turn outside the tail and then outside the swept wing or duct.
        // At a wingtip exit radially, never double back across the wing.
        if(u<w/2+.42&&forward< -d/2+.66){
          const aft=Math.min(forward,-d/2-.68)
          points.push([offset,aft],[side*edge,aft])
        }else if(u<edge)points.push([side*edge,forward])
        points.push([side*edge,front])
      }else if(u<outer){
        points.push([side*outer,forward])
      }
      if(u>outer+.35||points.length>2)points.push([side*outer,front])
      points.push([side*outer,landing])
      plan.lead={points}
      plan.lead.seconds=walkDuration(plan)
      plan.duration+=plan.lead.seconds
    }else if(Math.hypot(offset-side*outer,forward-landing)>2.58){
      const points=[[offset,forward]],staging=side*(outer+(v.kind==='voidwalker'?0:v.kind==='bus'?.42:.79))
      if(Math.abs(offset)<outer-.1&&Math.abs(forward)>fleetDepth(v.kind)/2)points.push([staging,forward])
      points.push([staging,landing])
      plan.lead={points}
      plan.lead.seconds=walkDuration(plan)
      plan.duration+=plan.lead.seconds
    }
  }
  return plan
}

function fleetDepth(kind){
  return (roadSpecs[kind]??craftSpecs[kind]).d
}

const mix=(a,b,t)=>a+(b-a)*t
function ease(t,start,end){
  const u=Math.min(1,Math.max(0,(t-start)/(end-start)))
  return u*u*(3-2*u)
}
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t

// Only the local start and the chosen bumper travel over the wire. Both
// peers reconstruct the same rounded path and index it by metres walked.
const paths=new WeakMap()
const walk={pace:6.861429,rampTime:.1449,pivot:.217,leadPivot:.238,finish:.2485}
const stealthWalk={pace:9.801429,rampTime:.1015,pivot:.1519,leadPivot:.1666,finish:.1736}
const hiveWalk={pace:8.92,rampTime:.1113,pivot:.1673,leadPivot:.1834,finish:.1911}
const gait=plan=>plan.kind==='stealth'?stealthWalk:plan.kind==='hive'&&!plan.out?hiveWalk:walk
function walkDuration(plan){
  const {pace,rampTime}=gait(plan)
  return pathFor(plan).length/pace+rampTime
}
const handleTime=.2121,pullSeconds=.93128,sitSeconds=1.00891,approachTime=.49154
export const pullAt=(plan,fraction)=>(plan.approachTime??approachTime)+pullSeconds*fraction
function pathFor(plan){
  const {side,swing,kind}=plan,route=plan.route??plan.lead
  if(paths.has(route))return paths.get(route)
  const nodes=route.points??bumperPath(route,kind,side,swing)
  const end=nodes.at(-1)
  return roundedPath(nodes,end,route)
}
function bumperPath(route,kind,side,swing){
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
  return nodes
}
function roundedPath(nodes,end,route){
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
  // A lead bends once toward its landing. A bumper route crosses from
  // one side to the other. Use that direction to unwrap its tangents,
  // including corners whose headings pass through ±π.
  const axis=route.points?Math.atan2(end[0]-nodes[0][0],end[1]-nodes[0][1]):Math.sign(end[0])*Math.PI/2
  function tangent(distance){
    const a=at(distance-.62),b=at(distance+.62)
    return turn(axis,Math.atan2(b[0]-a[0],b[1]-a[1]),1)
  }
  // A hairpin can turn through pi within a single stride. Unwrap from
  // the door backwards before filtering, so rounded packets choose the
  // same winding. Cache the table for arbitrary forward/backward seeks.
  let heading=tangent
  if(route.points&&nodes.length>=4&&length>0){
    const n=Math.ceil(length/.08),angles=[],smoothed=[]
    for(let i=n;i>=0;i--){
      const value=tangent(length*i/n)
      angles[i]=i===n?value:turn(angles[i+1],value,1)
    }
    for(let i=0;i<=n;i++){
      let sum=0
      for(let j=i-11;j<=i+11;j++)sum+=angles[Math.max(0,Math.min(n,j))]
      smoothed.push(sum/23)
    }
    heading=d=>{
      const u=Math.max(0,Math.min(n,d*n/length)),i=Math.floor(u)
      return i===n?smoothed[n]:mix(smoothed[i],smoothed[i+1],u-i)
    }
  }
  const path={at,length,heading}
  paths.set(route,path)
  return path
}

export function planDetour(plan,v,bumper=0){
  plan.side=seatSide(v.kind,plan.seat)
  const {foot}=plan,s=Math.sin(v.yaw),c=Math.cos(v.yaw)
  const x=(foot.x-v.x)*c-(foot.z-v.z)*s
  if(x*plan.side>=-.1)return
  const z=(foot.x-v.x)*s+(foot.z-v.z)*c
  const seat=seatPose(v,plan.seat),row=(seat.x-v.x)*s+(seat.z-v.z)*c
  // Decide the topology before the wire format rounds metres to mm.
  const end=bumper||Math.sign(z)||-1
  const corner=z*end<roadSpecs[v.kind].d/2+.4
  plan.route={x,z,row,bumper:end,corner}
  plan.route.seconds=walkDuration(plan)
  plan.duration=seatTime(plan.kind,plan.out,plan.style)+plan.route.seconds+(plan.handle||0)
}

export function planDriverPull(plan,v,victim,bumper=0){
  delete plan.lead
  delete plan.handle
  plan.victim=victim
  if(!riding(v.kind))planDetour(plan,v,bumper)
  plan.approachTime=plan.route?plan.route.seconds+handleTime:approachTime
  plan.duration=pullAt(plan,1)+sitSeconds
  return plan
}

// At a half-turn the millimetre-rounded path and milliradian-rounded
// heading can disagree on the sign. Resolve that narrow tie by door side.
function pivotTarget(from,to,side){
  const target=turn(from,to,1),delta=target-from
  return Math.PI-Math.abs(delta)<.004&&delta*side<0?target+side*2*Math.PI:target
}

function walkRoute(plan,v,time,facing){
  const {at,length,heading}=pathFor(plan),{seconds}=plan.route??plan.lead
  const t=Math.max(0,time),left=seconds-t
  const {pace,rampTime,pivot,leadPivot,finish:finishTime}=gait(plan)
  const ramp=t=>pace*t*t/(2*rampTime)
  const d=t<rampTime?ramp(t):left<rampTime?length-ramp(left):pace*(t-.5*rampTime)
  // Hold the initial tangent until the feet have turned. Short routes
  // divide the available time between the two pivots.
  const pivotSeconds=plan.lead?leadPivot:pivot
  const start=Math.min(pivotSeconds,seconds/2),finish=Math.max(start,seconds-finishTime)
  // Pick the winding at the start of the final pivot. On exit the tangent
  // can become exactly opposite the doorway while the turn is in progress.
  // Keep both pivots in one continuous angle range, even on a random seek.
  const base=v.yaw+(plan.out?Math.PI:0)
  const ref=base+heading(pace*(finish-.5*rampTime))
  const correction=facing-pivotTarget(ref,facing,plan.side)
  const routeYaw=base+heading(Math.max(d,pace*(start-.5*rampTime)))+correction
  const yaw=t<start?mix(pivotTarget(routeYaw,plan.foot.yaw,plan.side),routeYaw,ease(t,0,start)):
    mix(routeYaw,facing,ease(t,finish,seconds))
  return {point:at(d),fraction:d/length,routeTravel:d,routeYaw,yaw,routeSpeed:pace*Math.min(1,t/rampTime,left/rampTime)}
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
  const clock=plan.out?plan.duration-elapsed:elapsed
  if(plan.lead){
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw),{seconds,points}=plan.lead
    const finalYaw=v.yaw-side*Math.PI/2
    if(clock<=seconds){
      const {point:[a,b],routeTravel,routeSpeed,routeYaw,yaw}=walkRoute(plan,v,clock,finalYaw)
      return {x:v.x+c*a+s*b,y:foot.y,z:v.z-s*a+c*b,yaw,seatMix:0,phase:0,progress,
        style,side,seat,routeTravel,routeSpeed,routeYaw,approaching:true}
    }
    const [a,b]=points.at(-1)
    const target={x:v.x+c*a+s*b,y:foot.y,z:v.z-s*a+c*b,yaw:finalYaw}
    const phase=climbingPhase(plan,clock-seconds)
    return accessPose({...plan,foot:target},v,progress,phase,seatPose(v,seat))
  }
  const facing=v.yaw-(style==='ramp'||style==='pack'?0:side*(style==='bike'?.57:Math.PI/2))
  const walk=route&&clock<=route.seconds?walkRoute(plan,v,clock,facing):null
  let phase=style!=='ramp'&&climbTime(v.kind,plan.out)?climbingPhase(plan,clock):plan.out?1-progress:progress,pull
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
  if(!plan.victim&&(route||plan.handle)){
    const begin=route?.09:0
    const elapsed=clock-(route?.seconds||0),rate=(1-begin)/seatTime(plan.kind,plan.out,style)
    const latch=(.218-begin)/rate,swing=.143/rate+(plan.handle||0)
    const handTime=(plan.handle||0)*Math.min(1,Math.max(0,(elapsed-latch)/swing))
    let clockPhase=begin+(elapsed-handTime)*rate
    if(plan.handle){
      // Spend the slow part of the turn outside the low door. Recover
      // the time as the body settles into the bucket seat.
      const delay=.077*ease(clockPhase,.386,.561)*(1-ease(clockPhase,.561,.855))
      clockPhase-=delay
    }
    phase=walk?.09*walk.fraction:Math.max(0,Math.min(1,clockPhase))
  }
  const end=seatPose(v,seat),spec=roadSpecs[v.kind]??craftSpecs[v.kind]
  if(style==='ramp')return rampPose(plan,v,progress,phase,end)
  if(!plan.victim&&!walk&&hasAccess(v.kind)){
    if(route){
      const [x,z]=pathFor(plan).at(Infinity)
      const from={x:v.x+x*Math.cos(v.yaw)+z*Math.sin(v.yaw),y:foot.y,
        z:v.z+z*Math.cos(v.yaw)-x*Math.sin(v.yaw),yaw:v.yaw-side*Math.PI/2}
      return accessPose({...plan,foot:from},v,progress,phase,end)
    }
    return accessPose(plan,v,progress,phase,end)
  }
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
  let x=mix(v.x+c*lateral+s*longitudinal,end.x,cross)
  let z=mix(v.z-s*lateral+c*longitudinal,end.z,cross)
  const lift=bike?.17:pack?.035:climb||craft?.28:boat?.22:.075
  const step=ease(phase,climb||boat?.26:.36,ramp?.83:.69)
  let y=mix(foot.y,end.y,step)+lift*ease(phase,.31,.58)*(1-ease(phase,.6,.89))
  if(pullTarget&&climb)y+=Math.max(0,pullTarget.y-y-1.46)*ease(pull,0,.2)*(1-ease(pull,.72,1))
  const startYaw=route?facing:turn(foot.yaw,facing,ease(phase,0,.32))
  let yaw=turn(startYaw,end.yaw,ease(phase,.39,.86))
  if(walk){
    const {routeTravel,routeSpeed,routeYaw,yaw}=walk
    return {x,y,z,yaw,progress,phase,seatMix,style,side,routeTravel,routeYaw,routeSpeed}
  }
  const door=(side>0?1:0)+(seat>=2?2:0)
  const angle=hinged?doorAngle(doorRemaining(phase),door,v):0
  const grip=doorStep(plan,phase,angle)
  if(grip){
    x=mix(x,v.x+c*grip.x+s*grip.z,grip.weight)
    z=mix(z,v.z-s*grip.x+c*grip.z,grip.weight)
    yaw=turn(yaw,v.yaw+grip.yaw,grip.weight)
  }
  return {x,y,z,yaw,progress,phase,seatMix,style,side,pull,pullTarget,mount:v,doorAngle:angle,out:plan.out,seat}
}
