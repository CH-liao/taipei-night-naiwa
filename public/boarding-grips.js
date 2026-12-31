import {carShell,roadSpecs,seatPose} from './rules.js'
import {riderGrip,saddle} from './utility-riders.js'
import {thigh,shin} from './stance.js'
import {lowSeat} from './seat-posture.js'

const {sin,cos,atan2,hypot,min,max,abs}=Math
const mix=(a,b,t)=>a+(b-a)*t
function ease(t,a,b){
  const u=max(0,min(1,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const pulse=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d))

// Same hinge, exterior pull and inside armrest as bodywork.js. Rotate
// the contact point with the panel, including a partially obstructed door.
function carGrip(plan,angle,inside=false){
  const {kind,side,seat}=plan,back=seat>=2
  const {belt,seatZ}=roadSpecs[kind]
  const {x,hingeX,doorStart,doorEnd,quarter}=carShell(kind)
  const z=back?doorStart:doorEnd
  const inset=inside?(roadSpecs[kind].performance?.211:.15)+.023:back?.031:.032
  const dx=side*(x-inset-hingeX)
  const dz=inside?((back?quarter:doorStart)-z)*.415:seatZ-(back?.981:.329)-z
  return {x:side*hingeX+dx*cos(angle)+dz*sin(angle),
    y:belt-(inside?(back?.142:.165):back?.143:.144),z:z+dz*cos(angle)-dx*sin(angle)}
}

// Walk backwards with the moving panel. Keep the hip behind its trailing
// corner until the feet can turn inward to cross the sill.
export function doorStep(plan,phase,angle){
  if(plan.style!=='door'||plan.swing==null||plan.victim||phase<=.092||phase>=.505)return
  const h=carGrip(plan,angle),side=plan.side
  if(lowSeat(plan.kind)){
    const a=abs(angle),open=ease(a,.07,.868)
    const pass=ease(phase,.359,.454)
    const yaw=side*(-a-mix(1.46,.812,open)+.97*pass)
    const back=.66+.099*sin(min(Math.PI,a*2.41))**2+.249*pulse(phase,.35,.406,.451,.508)
    const across=side*.247
    return {x:h.x-back*sin(yaw)-across*cos(yaw),z:h.z-back*cos(yaw)+across*sin(yaw),
      yaw,weight:pulse(phase,.092,.211,.41,.505)}
  }
  const yaw=side*(-1.46+.721*abs(angle))
  const back=.66+.143*max(0,sin(Math.min(Math.PI,abs(angle)*2.41)))**2,across=side*.247
  return {x:h.x-back*sin(yaw)-across*cos(yaw),z:h.z-back*cos(yaw)+across*sin(yaw),
    yaw,weight:pulse(phase,.092,.211,.358,.505)}
}

// Convert a point on the chassis or seat to the body's current frame.
function local(frame,origin,x,y,z){
  const a=origin.yaw-frame.yaw
  const dx=origin.x-frame.x,dz=origin.z-frame.z
  return {x:dx*cos(frame.yaw)-dz*sin(frame.yaw)+x*cos(a)+z*sin(a),
    y:origin.y-frame.y+y,z:dx*sin(frame.yaw)+dz*cos(frame.yaw)+z*cos(a)-x*sin(a)}
}
const angleMix=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k
const clamp=x=>max(-1,min(1,x))
function pose(dst,target,weight){
  if(weight<=0)return
  for(const key in target)dst[key]=mix(dst[key]||0,target[key],weight)
}

// Invert the chest rotation, then bend the elbow in the plane of the
// target and shoulder. Bone lengths stay fixed even outside reach.
export function reach(b,body,hip,target,weight,hold,bias=0){
  if(!weight)return
  const {rx,ry,rz}=body
  const x=target.x-hip.x-body.x,y=target.y-hip.y-body.y,z=target.z-hip.z-body.z
  const up=y*cos(rx)+z*sin(rx),front=z*cos(rx)-y*sin(rx)
  const lateral=x*cos(ry)-front*sin(ry)
  const dx=lateral*cos(rz)+up*sin(rz)-b.d*.26
  const dy=up*cos(rz)-lateral*sin(rz)-.221
  const dz=x*sin(ry)+front*cos(ry)
  const bend=Math.acos(clamp((dx*dx+dy*dy+dz*dz-.294**2-.288**2)/(2*.294*.288)))
  const span=.294+.288*cos(bend),horizontal=hypot(dx,dz)
  const offset=clamp(span*sin(bias)/max(.001,horizontal))*.965*horizontal
  const flare=Math.asin(clamp(offset/span))
  const forward=Math.sqrt(horizontal*horizontal-offset*offset)
  const raise=atan2(.288*sin(bend),span*cos(flare))-atan2(forward,-dy)
  const arm=b.transferArm
  pose(arm,{raise,flex:-bend,flare,wrist:.27*hold},weight)
  arm.sweep=angleMix(arm.sweep,atan2(dx,dz)-atan2(offset,forward),weight)
  arm.grasp=hold
}

export function plant(b,hip,target,yaw,weight,tip=0,aligned=false){
  if(!weight)return
  const dx=target.x-hip.x-b.d*.117,dz=target.z-hip.z,down=hip.y-target.y
  const across=dx*cos(yaw)-dz*sin(yaw),ahead=dz*cos(yaw)+dx*sin(yaw)
  const bend=Math.acos(clamp((dx*dx+dz*dz+down*down-thigh**2-shin**2)/(2*thigh*shin)))
  const swing=-atan2(ahead,aligned?down:hypot(across,down))-atan2(shin*sin(bend),thigh+shin*cos(bend))
  pose(b,{swing,bend,yaw,roll:aligned?0:atan2(across,down),pitch:-swing-bend+tip,hipZ:0,grade:0},weight)
}

// A planted foot is a patch on the road in vehicle coordinates. Its
// position stays fixed while the door swings and the pelvis turns. Lead
// and release are phases, offset and toe are relative to the front seat.
const doorStance={
  sedan: {lead:.216,release:.49,offset:.144,toe:1.12},
  patrol:{lead:.205,release:.498,offset:.082,toe:1.03},
  taxi:  {lead:.224,release:.482,offset:.192,toe:1.22},
  suv:   {lead:.206,release:.496,offset:.183,toe:1.04},
  rally: {lead:.209,release:.489,offset:.118,toe:1.11},
  sport: {lead:.214,release:.502,offset:.133,toe:1.08},
  apex:  {lead:.209,release:.505,offset:.126,toe:1.04},
  gt:    {lead:.218,release:.509,offset:.151,toe:1.16},
  nova:  {lead:.216,release:.5,offset:.142,toe:1.25},
  viper: {lead:.21,release:.507,offset:.116,toe:1.01}
}

function threshold(frame,hip,body,limbs,stance,low){
  const {phase:t,side,mount:v,out}=frame
  const {kind}=v,{seatZ,w}=roadSpecs[kind]
  const facing=angleMix(0,v.yaw-frame.yaw,1)
  const board=kind==='suv',bucket=kind==='rally'||kind==='viper'
  const release=stance.release-(out?.006:0)
  const plantAt=low?.484:.461
  // Push off against the planted boot before sitting. On the return,
  // catch the weight first, then bend over the boot to stand clear.
  const pressure=out?pulse(t,.443,plantAt,release-.008,release+.048):
    pulse(t,plantAt-.034,plantAt+.006,release-.009,release+.021)
  const depth=board?.057:bucket?.043:low?.024:.035
  hip.y-=pressure*depth*(out?1.23:.76)
  hip.x+=side*pressure*(out?.03:.014)
  body.rx+=pressure*(out?.068:.024)
  body.hx-=pressure*(out?.057:.018)
  // Tuck the free shoulder inside the two harness rails before pivoting.
  if(bucket)body.ry-=side*.13*pulse(t,.436,.489,.517,.592)
  for(const b of limbs){
    if(b.d===side){
      const brace=ease(t,low?.453:.418,plantAt)*(1-ease(t,release,release+.073))
      const sweep=ease(t,release,release+.082)
      const across=w/2+(board?.499:low?.554:.503)-.18*sweep
      const lift=ease(t,release-.007,release+.03)
      const heel=local(frame,v,side*across,.089+(low?.124:board?.42:.29)*lift,seatZ+stance.offset+.039*sweep)
      heel.y=min(heel.y,hip.y-.123)
      plant(b,hip,heel,facing-side*stance.toe*(1-sweep),brace,-.094*lift)
    }else if(board){
      // The chrome running board is 205 mm wide, 300 mm above the
      // street. Set the leading boot along it before lifting the other.
      const step=pulse(t,.445,.513,.566,.626)
      const rise=.102*(1-pulse(t,.474,.525,.563,.61))
      const rung=local(frame,v,side*(w/2-.065),.454+rise,seatZ-.117)
      plant(b,hip,rung,facing+side*.084,step)
    }
  }
}

function sedan(plan,frame,body,hip,limbs){
  const {phase:t,side,mount:v,doorAngle:a,out}=frame
  const low=lowSeat(plan.kind)
  const stance=doorStance[plan.kind]
  const outer=limbs.find(b=>b.d===side)
  const door=carGrip(plan,a)
  const opening=pulse(t,.103,.204,.359,.449)
  const pull=sin(min(Math.PI,abs(a)*2.41))**2
  const planted=out?pulse(t,.315,.381,.397,.479):0
  if(opening){
    const drop=low?.538-(plan.kind==='apex'?.049:0):.677
    // Drop the shoulder to the lower sports handle. Lean in briefly as
    // the trailing corner passes, then step out of the panel's arc.
    const lean=(low?.385:.35)+.05*pull
    const brace=low?.124*pulse(t,.206,.261,.312,.36):0
    pose(hip,{x:side*(.016-.09*pull),y:drop-.068*pull-.053*planted+v.y-frame.y,
      z:.068+.039*pull-brace},opening)
    const twist=pull*(1-ease(abs(a),.73,1.05))
    pose(body,{x:0,y:.24*cos(lean)-.05*planted,z:.24*sin(lean)-.046*twist+brace,rx:lean,ry:side*(.072-.29*twist),
      rz:side*(.044+.145*pull+.168*ease(abs(a),.698,1.184)),
      hx:-.36-.331*ease(abs(a),.71,1.18),hy:-side*.187},opening)
    // Alternate soles between fixed patches in car space. Interpolating
    // in avatar space would skate along with the opening handle.
    const limit=v['limit'+((side>0?1:0)+(plan.seat>=2?2:0))]??1.31
    const start=doorStep(plan,.225,0)
    const mid=doorStep(plan,.293,-side*limit*.557)
    const end=doorStep(plan,.355,-side*limit)
    for(const b of limbs){
      const first=b.d===side
      const lead=stance.lead+(out?.006:0)
      const step=first?ease(t,lead,lead+.08):ease(t,lead+.045,.346)
      const lift=.132*sin(Math.PI*step)**2
      const clearToe=low&&!first?.269*pulse(t,.237,.287,.329,.38):0
      const widen=plan.kind==='patrol'?.075:plan.kind==='taxi'?-.025:0
      const x=mix(start.x+side*(first?-.115:.162),first?mid.x+side*(.05+widen):end.x-side*(low?.062:.221),step)+side*clearToe
      const z=mix(start.z+(first?.158:-.176),first?mid.z+(low?.191:.281):end.z-.079,step)
      const target=local(frame,v,x,.089+lift,z)
      const swivel=low?(first?1.176*pull:.44*pulse(t,.227,.252,.268,.303)):(first?.56*pull:0)
      plant(b,hip,target,b.d*.11-side*swivel,opening,.41*lift)
    }
    if(low){
      const release=ease(t,.355,.412)
      door.x+=side*.171*release*cos(a)-.703*release*sin(a)
      door.z-=side*.171*release*sin(a)+.703*release*cos(a)
    }
    reach(outer,body,hip,local(frame,v,door.x,door.y,door.z),
      pulse(t,.124,.212,low?.412:.356,low?.449:.438),pulse(t,.197,.22,.359,.391),side*1.19*pulse(t,.222,.284,.377,.432))
  }
  // First heel clears the sill while the other knee carries the load.
  // On exit it catches the weight, with a deeper compression on contact.
  const through=pulse(t,.389,.472,.526,.604)
  if(low)body.y-=.068*pulse(t,.54,.604,.645,.728)
  if(through){
    hip.x+=side*(low?.021:.043)*through
    body.ry+=side*(low?.395:.239)*through
    body.hy-=side*.159*through
    body.hz+=side*.13*through
    if(low)outer.transferArm.flare-=side*.387*pulse(t,.398,.434,.489,.54)
    const load=out?pulse(t,.374,.439,.465,.518):0
    hip.y-=.054*load
    body.rx+=.138*load
    const lift=ease(t,.45,.511)
    const {w,seatX=.49,seatY}=roadSpecs[plan.kind]
    const walkIn=low?.966*(1-ease(t,.43,.522)):0
    const foot=local(frame,seatPose(v,plan.seat),side*(w*.5+.335+walkIn-seatX),
      .089-seatY+(.325+.202*seatY)*lift,.114)
    plant(outer,hip,foot,side*.18,pulse(t,.408,.455,.481,low?.569:.55))
  }
  // Use the *inside* pull to bring the panel home. The torso comes
  // forward off the cushion first and settles back after the latch.
  const inside=pulse(t,.718,.83,.85,.982)
  if(t>.707){
    const handle=carGrip(plan,a,true)
    const opposite=side!==((plan.seat&1)?-1:1)
    const close=inside*abs(a)/1.31*(opposite?.543:1)
    // Shift along the seat instead of leaning the helmet into the seal.
    hip.x+=side*(low?.192:.118)*close
    // The Apex front wheel wells extend alongside the pedals. Pivot
    // the outside leg inward as the pelvis shifts towards the handle.
    if(plan.kind==='apex')outer.yaw-=side*.196*close
    body.rx+=close*(low?.617:.39)
    body.z+=close*(low?.345:.315)
    body.y-=.102*pulse(t,.77,.836,.918,.985)
    body.rz-=side*(low?.313:.41)*close
    body.x+=side*.118*close
    body.hx+=(low?.132:.239)*close
    if(!low){
      body.hx-=.519*pulse(t,.723,.781,.827,.884)
      body.rx-=.178*pulse(t,.724,.776,.797,.845)
    }
    body.hz+=side*.46*close
    const inner=limbs.find(b=>b.d!==side)
    if(!low)pose(inner.transferArm,{raise:-.147,flex:-1.92,sweep:-side*.912,flare:0},inside)
    reach(outer,body,hip,local(frame,v,handle.x,handle.y,handle.z),
      pulse(t,.72,.835,.966,.999),pulse(t,.784,.835,.952,.984))
  }
  if(t>.418&&t<.676)threshold(frame,hip,body,limbs,stance,low)
  if(t>.41&&t<.958){
    // As the shoe passes the sill, rotate the thigh about the hip to
    // lift the lowest corner above it. Preserve the toe angle and both
    // limb lengths, then let each leg settle on its own pedal.
    const floor=carShell(plan.kind).base+v.y-frame.y
    for(const b of limbs){
      const first=b.d!==side
      const push=stance.release-(out?.006:0)
      const lift=first?pulse(t,.418,.463,.72,.85):pulse(t,push-.009,push+(low?.029:.038),.72,.85)
      if(!first)b.pitch-=(low?.22:.127)*pulse(t,push,push+.023,push+.046,push+.076)
      const alpha=atan2(shin*sin(b.bend),thigh+shin*cos(b.bend))
      const length=hypot(thigh+shin*cos(b.bend),shin*sin(b.bend))*cos(b.roll)
      const tip=b.swing+b.bend+b.pitch
      const sole=.089*cos(tip)+.063*sin(tip)+.148*abs(sin(tip))
      const target=hip.y-floor-sole-(low?.106:.147)
      const delta=max(0,b.swing+alpha+Math.acos(clamp(target/length)))*lift
      b.swing-=delta
      b.pitch+=delta
    }
  }
}

export function harnessAmount(phase){
  return min(1,max(0,(phase-.478)/.234))
}

function harness(frame,body,hip,limbs){
  const {phase:t,mount:v,out}=frame
  hip.z+=.164*pulse(t,.113,.226,.344,.435)
  const wear=harnessAmount(t),tight=ease(wear,0,1)
  const k=pulse(t,.248,.431,.742,.898)
  if(!k)return
  const cinch=pulse(t,.562,.715,.735,.811)
  const dip=out?pulse(t,.385,.514,.557,.763):cinch
  pose(hip,local(frame,v,0,.776-.086*dip,.146-.057*tight),k)
  pose(body,{rx:.137+.167*dip,ry:0,rz:frame.side*.044*dip,hx:.28+.137*cinch,
    x:0,y:.233,z:.029},k)
  for(const b of limbs){
    const d=b.d
    const point=local(frame,v,d*.16,.089,.106+d*.052)
    plant(b,hip,point,d*.118,k)
    // Follow the webbing as its hinge closes, then slide down from
    // the shoulder adjuster and pull the buckle towards the chest.
    const down=ease(t,.469,.725)
    const a=d*.85*(1-tight)
    const x=d*(.01-.05*down),z=.5+.019*down
    const handle=local(frame,v,d*.157+x*cos(a)+z*sin(a),1.291-.402*down,
      -.211+z*cos(a)-x*sin(a))
    const near=b.d===frame.side
    const weight=pulse(t,near?.273:.307,near?.413:.449,.776,.886)
    handle.z+=(t<.5?.247:.42)*(1-weight)
    handle.y+=.257*(1-weight)
    reach(b,body,hip,handle,weight,
      pulse(t,.411,.466,.761,.823))
  }
}

// Heel path around the tail in metres from the seat datum. The short
// scooter saddle, the turbine housing and the high racing tails need
// different arcs. Crest and settle are phases of the weight transfer.
const saddleSteps={
  bike:     {back:.26,clear:.058,crest:.55,settle:.617},
  superbike:{back:.51,clear:.15,crest:.568,settle:.663},
  naked:    {back:.412,clear:.103,crest:.559,settle:.643},
  dirtbike: {back:.38,clear:.104,crest:.578,settle:.672},
  cruiser:  {back:.392,clear:.145,crest:.557,settle:.631},
  motogp:   {back:.491,clear:.158,crest:.57,settle:.679},
  hoverbike:{back:.331,clear:.137,crest:.565,settle:.648},
  lumen:   {back:.386,clear:.109,crest:.561,settle:.652},
  maglev:   {back:.386,clear:.109,crest:.561,settle:.652},
  jetski:   {back:.446,clear:.086,crest:.567,settle:.662}
}

function bike(plan,frame,body,hip,limbs,ride){
  const {phase:t,mount:v,side,out}=frame
  const k=pulse(t,.19,.333,.736,.872)
  if(t<=.19)return
  const passenger=frame.seat>0
  const seat=seatPose(v,frame.seat)
  const height=seat.y-v.y
  const {kind}=v
  const path=saddleSteps[kind]
  const rider={...v,seat:frame.seat}
  const setup=saddle(rider)
  const [pegX,pegY,pegZ]=setup.foot
  const race=kind==='superbike'||kind==='motogp'
  const ski=kind==='jetski',wide=ski||kind==='hoverbike'
  const dock=ski&&plan.foot.y>v.y+.18
  const crest=path.crest+(out?.009:0)
  const release=path.settle+(out?.017:0)
  const rise=ease(t,.484,crest),sit=ease(t,release,.814)
  const across=ease(t,.507,.699)
  const pelvis=height+ride.hip.y
  const load=out?pulse(t,.353,.461,.487,.526):pulse(t,.294,.363,.4,.467)
  // Balance on the near boot, push out of the crouch, then compress
  // over the cushion. Dismounts lengthen the brace on both bars.
  const rebound=out?0:pulse(t,release+.04,.793,.812,.862)
  const heave=.293+path.clear*.33+(passenger?.074:0)
  const y=mix(.813-.076*load-(ski&&!dock?.006:0),pelvis+heave,rise)-heave*sit-.032*rebound
  const shift=sin(Math.PI*across)**2
  const offset=passenger?0:wide?.042:kind==='dirtbike'?-.034:0
  const slide=passenger?0:race?.054:kind==='cruiser'?-.038:.014
  pose(hip,local(frame,seat,side*(.392*(1-across)+offset*shift),y-height,
    -.046*(1-across)+slide*shift),k)
  const crouch=passenger?.501:race?.954:kind==='cruiser'?.742:.871
  const lean=mix(mix(passenger?.305:.553,crouch,rise),setup.lean,sit)
  const tall=.065*ease(height,.79,.916)*(1-rise)
  pose(body,{x:-side*(.042+.48*tall)*(1-across),y:.24*cos(lean)+tall,z:.24*sin(lean),rx:lean,
    ry:side*(.153*(1-across)+.12*shift),rz:-side*(.119*(1-across)+offset*shift),
    hx:-.53*lean,hy:side*(.089+(out?.182:-.063)*shift)},k)
  for(const b of limbs){
    const near=b.d===side
    if(near){
      // Leave the weight on the same patch of road until the far
      // knee is above the saddle. Move this foot to the peg last.
      const lift=ease(t,.485,crest+.045)
      const step=ease(t,crest,.719)
      // The jet ski is delivered below the quay. Step into the near
      // footwell there, or stand clear of the chine on dry ground.
      const patch=dock?pegX:ski?.682:.558
      const foot=local(frame,seat,side*mix(patch,pegX+.056,step),
        .089-height+mix(dock?height+pegY:0,mix(.425,height+pegY,step),lift),
        mix(-.07-.094*lift,pegZ-.05,step))
      plant(b,hip,foot,side*.64,pulse(t,.215,.327,.558,.761),.129*lift)
    }else{
      // Swing behind the rider, passing above the pillion with the
      // heel leading, then open the knee over the opposite side.
      const lift=ease(t,out?.369:.38,crest-.016),drop=ease(t,release-.019,.771)
      const arc=ease(t,crest-.078,.704)
      const edge=ski?.234*(1-ease(t,.47,.576)):0
      const x=side*mix(.511+edge,-(wide?.525:.449),arc)
      const z=mix(mix(.117,passenger?-.309:-path.back,lift),pegZ-.05,drop)
      const h=mix(mix(-height+(dock?.52:0),ride.hip.y+path.clear+(passenger?.071:0),lift),pegY,drop)
      const foot=local(frame,seat,x,.089+h,z)
      const yaw=side*(1.21-2.01*ease(t,.543,.709))
      plant(b,hip,foot,yaw,pulse(t,.171,.292,.664,.782),.32*lift)
    }
    const hand=riderGrip(rider,b.d)
    reach(b,body,hip,local(frame,seat,...hand),pulse(t,near?.213:.239,near?.313:.367,.897,.974),
      pulse(t,near?.286:.338,near?.33:.371,.876,.972))
  }
}

export function boardingGrips(s,gait,body,limbs,ride){
  const frame=s.transferPose,plan=s.transfer
  if(!frame.mount||plan.victim)return
  if(frame.style==='door'&&plan.swing!=null)sedan(plan,frame,body,gait.hip,limbs)
  else if(frame.style==='bike')bike(plan,frame,body,gait.hip,limbs,ride)
  else if(frame.style==='pack')harness(frame,body,gait.hip,limbs)
  else return
  // A blended knee can briefly straighten between two bent poses.
  // Retain the clearance of the whole sole during these transitions.
  if(frame.phase<.68){
    const hip=gait.hip
    const floor=frame.mount.y-frame.y
    for(const b of limbs){
      const a=b.swing+b.bend,tilt=a+b.pitch
      const bottom=.089*cos(tilt)+.063*sin(tilt)+.148*abs(sin(tilt))
      const y=floor+(thigh*cos(b.swing)+shin*cos(a))*cos(b.roll)+bottom
      hip.y+=max(0,y-hip.y)*pulse(frame.phase,.086,.129,.543,.68)
    }
  }
}
