import {fleetSpecs,seatPose} from './rules.js'
import {cabSupports} from './cab-supports.js'
import {curbs} from './roadside.js'

// Boarding equipment in vehicle space, measured from the centre line.
// [boarding position, sill height, hatch half-span, mechanism]. Aircraft
// use the fuselage and canopy here, never the span of the wings.
const profiles={
  invert:[4.22,.76,.9,'canopy'],kraken:[6.065,1.08,.89,'canopy'],
  storm:[1.57,.47,.59,'cab'],falcon:[1.57,.47,.59,'cab'],tractor:[1.57,.47,.59,'cab'],
  seawolf:[2.28,.31,.79,'canopy'],voidwalker:[7.935,.9315,1.012,'canopy'],
  salvo:[1.82,1.19,.71,'cab'],mammoth:[2.865,2.0685,1.11,'cab'],fang:[1.55,.21,.8,'canopy'],
  frigate:[5.04,3.98,.86],hive:[15.9,5.13,.9],mirage:[1.64,.39,.84,'canopy'],
  f1:[1.42,.14,.78,'canopy'],buggy:[1.63,.44,.74],gt1:[1.39,.14,.86,'canopy'],
  amphibian:[1.46,.489,.56],military:[1.57,.47,.59,'cab'],armored:[1.74,.74,.61,'cab'],semi:[1.57,1.09,.64,'cab'],
  ambulance:[1.65,.45,.67,'cab'],firetruck:[1.78,.87,.62,'cab'],
  apc:[2.01,.72,.66],tank:[2.17,.32,.72],bus:[1.77,.53,.62],excavator:[1.92,1.08,.66],
  dragster:[1.48,.25,.74,'canopy'],mech:[2.63,3.59,.88],railtank:[2.39,.46,.82],spider:[3.34,1.15,.79],
  heli:[1.67,.38,.72],jet:[1.51,.42,.86,'canopy'],b2:[2.22,.85,.86,'canopy'],
  stealth:[1.64,.39,.84,'canopy'],gunship:[1.61,.93,.82],bizjet:[1.97,.7,.72],
  tandem:[2.26,.69,.71],vtol:[1.64,.42,.86,'canopy'],skycar:[1.52,.18,.75,'canopy'],
  yacht:[3.19,3.49,.81],catamaran:[2.28,.31,.79,'canopy'],sub:[2.29,.33,.86],
  hovercar:[1.53,.21,.77,'canopy'],ufo:[2.77,.46,.94,'canopy'],
  skyfort:[5.52,3.02,.93],ufo2:[3.88,.72,.88,'canopy'],boat:[1.86,.37,.68,'open']
}
// Side of the seat tub, in body coordinates. Rear and front contact
// points are on the two lips left by the open cockpit. The offsets and
// the available room over the sill vary even for the two race chassis.
const cockpits={
  fang:{stand:1.357,back:[1.01,.77,-.44],front:[1.017,.77,.42],crouch:.617,over:.273,shift:.438},
  f1:{stand:1.152,back:[.802,.575,-.825],front:[.824,.575,.30],crouch:.492,over:.253,shift:.442},
  gt1:{stand:1.284,back:[.94,.575,-.824],front:[.973,.51,.30],crouch:.427,over:.226,shift:.465},
  dragster:{stand:.844,back:[.45,.64,-.42],front:[.405,.64,.39],crouch:.537,over:.302,shift:.413},
  hovercar:{stand:1.357,back:[1.01,.77,-.44],front:[1.017,.77,.42],crouch:.617,over:.316,shift:.438},
  skycar:{stand:1.384,back:[1.05,.705,-.47],front:[.988,.705,.39],crouch:.561,over:.273,shift:.452},
  buggy:{stand:1.223,back:[.79,.51,-.45],front:[.78,.705,.36],crouch:.493,over:.533,shift:.384}
}
export const lowCockpit=kind=>!!cockpits[kind]
export const hasAccess=kind=>!!profiles[kind]
function ease(t,a,b){
  const u=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const mix=(a,b,u)=>a+(b-a)*u

// Each row describes an actual foothold, ordered from outside to inside.
// Distances are metres in chassis space. A shore step begins at quay level,
// half a metre above the waterline. Only powered machinery rides a lift.
const profilesByKind={

  seawolf:['marine',1,.355],
  armored:['cab',2,.245],railtank:['track',1,.33],
  boat:['marine',1,.358],catamaran:['marine',1,.355],sub:['marine',1,.36],
  yacht:['deck',8,.222]
}
const utilitySills={
  excavator:[1.4,1,.34],semi:[1.145,1.34,.44],firetruck:[1.15,1.17,.43],
  ambulance:[1.15,.59,.36],bus:[1.04,.52,.46],amphibian:[.85,.37,.37]
}
// Fixed skid / wing root and door frame. Use the same contacts in reverse
// on dismount. No deployable rail or telescoping platform on aircraft.
const aircraftHolds={
  heli:[.87,1.22],gunship:[.79,1.61],tandem:[1.12,1.54],bizjet:[1.04,1.51],
  jet:[.89,1.12],stealth:[.95,1.14],mirage:[.95,1.14],vtol:[.98,1.18],
}
const stairsCache=new Map()
function footpath(kind,seat,side,t,outer,landing,top){
  // Fixed running tube, armoured skirt and track edge. The APC's
  // passenger ramp has its own path and never comes through here.
  if(['military','storm','tractor','falcon'].includes(kind)||kind==='apc'||kind==='tank'){
    const supports=['military','storm','tractor','falcon'].includes(kind)?[[1.11,.491]]:kind==='tank'?[[1.576,.754]]:[[1.456,1.203]]
    const steps=[{x:side*outer,y:0,z:landing},...supports.map(([x,y])=>({x:x*side,y,z:landing}))]
    return {type:'sill',steps,u:supports.length*Math.min(1,Math.max(0,(t-.215)/.295))}
  }
  if(aircraftHolds[kind]){
    const [lip,hand]=aircraftHolds[kind]
    const steps=[{x:side*outer,y:0,z:landing},{x:side*lip,y:top,z:landing}]
    return {type:'sill',steps,brace:[lip-.08,hand,.27],u:Math.min(1,Math.max(0,(t-.215)/.295))}
  }
  if(kind==='b2'){
    // Step across the leading edge onto the wing root, then crouch
    // through the canopy. Both directions share these fixed contacts.
    const steps=[{x:outer*side,y:0,z:landing},{x:1.4*side,y:.817,z:landing,slope:-.019}]
    return {type:'sill',steps,brace:[1.21,1.04,.16],u:Math.min(1,Math.max(0,(t-.215)/.295))}
  }
  if(utilitySills[kind]){
    const [x,y,d]=kind==='ambulance'&&seat===2?[.93,.39,.4]:utilitySills[kind]
    const steps=[{x:outer*side,y:0,z:landing},{x:x*side,y,z:landing}]
    return {type:'sill',steps,brace:[x,Math.min(1.65,y+.94),d],u:Math.min(1,Math.max(0,(t-.215)/.295))}
  }
  const cab=cabSupports[kind]
  if(cab){
    const steps=[{x:side*outer,y:0,z:landing},...cab.map(([x,y,,z])=>({x:x*side,y,z}))]
    return {type:'sill',steps,u:2*Math.min(1,Math.max(0,(t-.215)/.295))}
  }
  const spec=profilesByKind[kind]
  if(!spec)return
  const key=kind+':'+seat+':'+side
  let base=stairsCache.get(key)
  if(!base){
    const [type,count,run]=spec
    const water=type==='marine'||type==='deck'
    const initial=water?.52:0
    const n=kind==='ambulance'&&seat===2&&side===-1?2:Math.max(1,Math.ceil(count*Math.min(1,Math.abs(top-initial)/(count*.21))))
    const steps=[],rails=[]
    for(let i=0;i<=n;i++){
      const x=side*(outer+(n-i)*run),y=mix(initial,top,i/n)
      steps.push({x,y,z:landing})
      const hand=type==='marine'?.83:.99
      rails.push({x:x-side*.32,y:y+hand,z:landing,d:.36})
    }
    base={type,steps,rails}
    stairsCache.set(key,base)
  }
  const n=base.steps.length-1
  const u=n*Math.min(1,Math.max(0,(t-.215)/.295))
  return {...base,u}
}
// The hydraulic pad has to clear the raised kerb even when only
// a corner of the pad straddles it. Test the deployed footprint, not
// the wheel contact at the centre of the vehicle. Thickness includes
// the bottom gussets, so the rails and tread can slide out together.
const depth={kraken:.13,invert:.13,voidwalker:.16,hive:.16,ufo2:.091,ufo:.123,mech:.165,skyfort:.161,spider:.098}
function liftStop(kind,v,side,outer,landing){
  if(!v||v.y>.26||!depth[kind])return 0
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  const x=v.x+c*side*outer+s*landing,z=v.z-s*side*outer+c*landing
  const half=kind==='ufo'?.61:.57,width=kind==='ufo'?.57:.51
  const dx=Math.abs(c)*half+Math.abs(s)*width,dz=Math.abs(s)*half+Math.abs(c)*width
  for(const b of curbs){
    if(Math.abs(x-b.x)<=b.w/2+dx&&Math.abs(z-b.z)<=b.d/2+dz){
      return Math.max(0,.082+depth[kind]+.006-v.y)
    }
  }
  return 0
}
export function accessAt(kind,seat,side,t,v){
  const profile=profiles[kind]
  if(!profile)return
  const [outer,deck,span,mode='slide']=profile
  const {x,y,z}=seatPose({kind,x:0,y:0,z:0,yaw:0},seat)
  const cab=fleetSpecs[kind].cab
  const hinged=cab&&seat<cab.count
  // Stand forward of the ducts, behind the excavator's boom or behind
  // the wheel rim in the narrow racing cockpit.
  const behindBoom=kind==='excavator'&&side<0
  const racing=kind==='f1'||kind==='gt1'
  const fireCab=kind==='firetruck'&&seat<2
  const landing=kind==='skyfort'?-2.35:kind==='kraken'?4.97:kind==='voidwalker'?6.233:kind==='semi'?z+.09:kind==='b2'?3.03:['military','storm','tractor','falcon'].includes(kind)&&seat>=2?-.7:cabSupports[kind]?.[0][3]??(behindBoom?z-.51:kind==='vtol'||kind==='stealth'?z+.74:racing?z-.26:
    hinged?z+(fireCab?.193:-.22):z)
  const rise=seat?Math.min(deck,Math.max(.12,y-.32)):deck
  const wing=kind==='b2'||kind==='mirage'||kind==='stealth'
  // Open the wide aft panel before the elbows reach it, and keep the
  // longer sills clear until the last shoe swings into the footwell.
  const wide=kind==='bizjet'&&seat>=4
  const stretcher=kind==='ambulance'&&seat===2&&side<0
  const late=wide||stretcher||kind==='tank'||kind==='apc'||(kind==='catamaran'||kind==='seawolf')&&seat===1||kind==='bus'&&seat===5
  const open=ease(t,wide||wing||lowCockpit(kind)?0:.085,wide?.085:wing||lowCockpit(kind)?.18:.315)*(1-ease(t,late?.905:.824,late?.999:.987))
  const low=cockpits[kind]
  if(low)return {kind,seat,side,mode,outer,edge:outer-.53,deck:rise,span,x,y,z,landing,open,low,racing,
    station:low.stand,height:0,reach:0,lift:0,bridge:0}
  // Pass above the track or wheel before crossing. Keep the opening at
  // the original sill: the tread can lift higher than the cabin floor.
  const clearance=stretcher?.948:kind==='tank'?.79:kind==='apc'?1.13:fireCab?1.278:0
  const climb=footpath(kind,seat,side,t,outer,landing,clearance||rise)
  const stop=climb?0:liftStop(kind,v,side,outer,landing)
  // Allow a shorter lead-in when the pad must extend above the road.
  const reach=ease(t,stop?.095:.018,climb?.184:stop?.213:.197)*(1-ease(t,.696,fireCab?.809:.872))
  const lift=ease(t,.243,.565)
  let height=mix(stop,rise,lift),station=outer
  if(climb){
    const {steps,u}=climb,i=Math.min(Math.floor(u),steps.length-2)
    const k=climb.type==='sill'?ease(u-i,.26,.83):ease(u-i,.13,.91)
    height=mix(steps[i].y,steps[i+1].y,k)
    station=side*mix(steps[i].x,steps[i+1].x,k)
    if(climb.type==='sill'&&!cabSupports[kind]){
      // Keep the centre of mass outboard until both boots have cleared
      // the tyre. The ankle targets stay on the vehicle, not on this arc.
      station=mix(outer,station,.42*(1-ease(t,.47,.59)))
      height=mix(height,clearance||rise,ease(t,.51,.59))
    }
  }
  // Withdraw the inboard section as the shoes fold down towards the
  // pedals. A higher tread over the near wheel carries the heel longer.
  const fold=clearance&&side*x>0?.729:.645
  const bridge=1-ease(t,fold,fold+.059)
  // Tread projects from beneath the sill. Twin telescoping rails stay
  // outboard while the rider turns through the hatch.
  const edge=outer-.53
  return {kind,seat,side,mode,hinged,outer,edge,deck:rise,span,x,y,z,landing,open,lift,reach,height,
    climb,station,stop,clearance,bridge,behindBoom,racing,fireCab,stretcher}
}

export function accessPose(plan,v,progress,phase,end){
  const {kind,side,seat,style,foot,out}=plan
  const access=accessAt(kind,seat,side,phase,v)
  const {outer,landing:row,height,climb,station,low}=access
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw),dx=foot.x-v.x,dz=foot.z-v.z
  const lateral=dx*c-dz*s,forward=dx*s+dz*c
  const behind=Math.abs(forward)>fleetSpecs[kind].d/2&&Math.abs(lateral)<outer
  // Start outside the flying wing's swept leading edge. Give the
  // sliding panel time to clear the hands before approaching its ladder.
  const arrive=ease(phase,plan.route?.09:kind==='b2'?.046:0,climb?.215:.243)
  const x0=mix(lateral,side*station,behind?ease(phase,0,.124):arrive)
  const targetRow=climb?.type==='sill'?mix(row,climb.steps.at(-1).z,ease(climb.u,1.26,1.83)):row
  let z0=mix(forward,targetRow,kind==='vtol'?ease(phase,0,.104):behind?ease(phase,.072,climb?.215:.263):arrive)
  if(access.hinged&&phase<.22){
    // Step outside the trailing edge as the cab opens, then turn onto
    // the first foothold. On exit wait until the rear heel is clear.
    const brace=plan.swing-.36
    z0=mix(z0,brace,ease(phase,plan.route?.09:0,.112)*(1-ease(phase,.146,.217)))
  }
  const cross=ease(phase,low?low.shift+(out?.016:0):climb?.51:.454,.87)
  // Finish the lateral step before sliding forward past the machinery.
  const slide=access.fireCab?ease(phase,.713,.874):
    access.behindBoom?ease(phase,.718,.876):access.racing?ease(phase,.59,.81):cross
  const offset=(access.z-z0)*(slide-cross)
  const x=mix(v.x+c*x0+s*z0,end.x,cross)+s*offset
  const z=mix(v.z-s*x0+c*z0,end.z,cross)+c*offset
  const sit=ease(phase,.59,.896)
  const twin=kind==='seawolf'||kind==='catamaran'
  const step=.045*Math.sin(Math.PI*ease(phase,.491,.794))**2+
    (twin?.075*ease(phase,.58,.69)*(1-ease(phase,.838,.895)):0)
  // Transfer the pelvis onto the raised step after the leading foot
  // reaches it. Keep the walking pose at the two ground endpoints.
  const rise=height-(access.stop||0)*(1-ease(phase,.094,.226))
  // Pull up outside the skirt before crossing it. Reverse this arc on exit.
  const riseTime=kind==='storm'&&foot.y<v.y-.5?ease(phase,plan.route?.09:0,.158):arrive
  const y=low?mix(foot.y,end.y,sit):mix(climb?mix(foot.y,v.y+height,riseTime):mix(foot.y,v.y,arrive)+rise,end.y,sit)+step
  const facing=v.yaw-side*Math.PI/2
  const yaw=foot.yaw+Math.atan2(Math.sin(facing-foot.yaw),Math.cos(facing-foot.yaw))*arrive+
    Math.atan2(Math.sin(end.yaw-facing),Math.cos(end.yaw-facing))*ease(phase,low?.502:.55,.868)
  return {x,y,z,yaw,phase,progress,style,seat,side,out,access,mount:v,seatMix:sit}
}
