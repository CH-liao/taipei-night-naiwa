import {thigh,shin} from './stance.js'

const {sin,cos,min,max,hypot,atan2,acos,PI}=Math
const mix=(a,b,k)=>a+(b-a)*k
const clamp=t=>min(1,max(0,t))
function ease(t,a,b){
  const u=min(1,max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}
const angle=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k

// The ramp in utility-heavy.js is a 1.741 m plate rotating about X.
// Transform the top face (+.060 local Z), including its hinge offset.
const hinge=-3.641,sill=.6705
function plate(v){
  const a=-1.924*max(.7,min(1,v.deploy??1)),s=sin(a),c=cos(a)
  const tip=hinge+1.7585*s+.06*c,heel=hinge+.0175*s+.06*c
  return {tip,heel,grade:c/s,start:.617+1.7585*c-.06*s}
}

function surface(r,z){
  const top=r.start+r.grade*(min(z,r.heel)-r.tip)
  if(z<r.tip)return mix(r.road,r.start,ease(z,r.tip-.29,r.tip))
  return mix(top,sill,ease(z,r.heel,hinge+.023))
}

// Join the approach to the aisle at a common velocity. A nearer row leaves
// more time for the ramp. All six passengers share one unobstructed aisle.
function travel(t,a,b,x,y,v0,v1){
  const u=clamp((t-a)/(b-a))
  return mix(x,y,u*u*(3-2*u))+(b-a)*u*(1-u)*(v0*(1-u)-v1*u)
}
export function rampPose(plan,v,progress,phase,end){
  const {foot,side,style}=plan
  const c=cos(v.yaw),s=sin(v.yaw)
  const at=q=>(q.x-v.x)*s+(q.z-v.z)*c
  const across=q=>(q.x-v.x)*c-(q.z-v.z)*s
  const from=at(foot),row=at(end),join=.54-.052*(row+1.45)
  const speed=min(2.1*max(0,hinge-from)/(join-.08),1.5*(row-hinge)/(.913-join))
  // Pass the seat back in the aisle before stepping sideways over the
  // bolster. Settle slightly backwards against the cushion.
  const z=phase<=join?travel(phase,.08,join,from,hinge,0,speed):
    travel(phase,join,.824,hinge,row+.109,speed,0)-.109*ease(phase,.824,.946)
  const x=across(foot)*(1-ease(phase,.033,join+.072))+across(end)*ease(phase,.807,.963)
  const yaw=angle(foot.yaw,end.yaw,ease(phase,0,.233))
  const seatMix=ease(phase,.762,.976)
  const ramp={...plate(v),road:foot.y-v.y,z,turn:yaw-v.yaw,seatY:end.y-v.y}
  const level=surface(ramp,z)
  // For a caller already within the lowered ramp footprint, the simulation
  // starts at the road datum. The joints carry the residual until it blends out.
  ramp.root=mix(mix(ramp.road,level,ease(phase,0,.129)),ramp.seatY,seatMix)
  return {x:v.x+c*x+s*z,y:v.y+ramp.root,z:v.z-s*x+c*z,yaw,progress,phase,seatMix,style,side,ramp}
}

// A full step advances by half a stride. During stance the ankle stays on
// the same longitudinal mark; the other foot arcs ahead and takes the load.
function stepTarget(r,beat,walking,d,hipX){
  const t=beat+(d>0?.5:0),cycle=t-Math.floor(t)
  const swing=clamp(2*cycle-1),lift=sin(PI*swing)**2*walking
  const forward=.88*(.25-cycle+ease(swing,0,1))*walking
  const c=cos(r.turn),s=sin(r.turn)
  const at=r.z-s*(d*.117+hipX)+forward*c
  // The ankle is 89 mm above the sole. Resolve heel, centre and toe to
  // avoid clipping the lip and the change of pitch at the top of the ramp.
  const pitch=-atan2(surface(r,at+.211*c)-surface(r,at-.085*c),.296)
  const cp=cos(pitch),sp=sin(pitch)
  let y=-Infinity
  for(const q of [-.085,.063,.211]){
    const z=at+c*(q*cp-.089*sp),edge=.0825*s
    y=max(y,max(surface(r,z+edge),surface(r,z-edge))+.089*cp+q*sp)
  }
  return {z:forward,y:y+.002+.112*lift,pitch:pitch+.088*lift}
}

export function rampMotion(frame,gait,limbs,body,seated,ride){
  const {ramp:r,phase:t,seatMix:sit}=frame
  if(!r||sit===1)return
  const walk=ease(t,.018,.155)*(1-ease(t,.739,.924))
  // Place the last toe at the hinge, independently of the caller's stance.
  const beat=(r.z-hinge)/.88+.51
  const under=ease(r.z,hinge-.56,hinge+.17)*(1-sit)
  const hip=gait.hip
  hip.x=-.023*sin(2*PI*beat)*walk
  hip.z=0
  const feet=limbs.map(b=>stepTarget(r,beat,walk,b.d,hip.x))
  // Lower the pelvis during double support and when ducking under the
  // armored roof. Neither supporting leg is allowed to exceed its reach.
  let high=surface(r,r.z)+.824-.124*under-walk*(.046+.023*cos(4*PI*beat))
  for(const f of feet)high=min(high,f.y+Math.sqrt((thigh+shin-.001)**2-f.z**2))
  hip.y=mix(high,r.seatY+ride.hip.y,sit)-r.root
  for(let i=0;i<limbs.length;i++){
    const b=limbs[i],f=feet[i],seat=seated[i],knee=seat.swing+seat.bend
    const z=mix(f.z,-thigh*sin(seat.swing)-shin*sin(knee),sit)
    const drop=mix(high-f.y,thigh*cos(seat.swing)+shin*cos(knee),sit)
    const bend=acos(max(-1,min(1,(z*z+drop*drop-thigh*thigh-shin*shin)/(2*thigh*shin))))
    const swing=-atan2(z,drop)-atan2(shin*sin(bend),thigh+shin*cos(bend))
    b.swing=swing
    b.bend=bend
    b.pitch=mix(f.pitch,knee+seat.pitch,sit)-swing-bend
    b.roll=b.grade=b.yaw=b.hipZ=0
  }
  // Draw both elbows in between the seat backs, then release the
  // forearms as the shoulders turn over the cushion.
  const tuck=ease(t,.4,.532)*(1-ease(t,.835,.951))
  for(const b of limbs){
    const arm=b.transferArm
    arm.raise=mix(arm.raise,-.48,tuck)
    arm.flex=mix(arm.flex,-1.17,tuck)
    arm.sweep=mix(arm.sweep,-.26*b.d,tuck)
    arm.flare=mix(arm.flare,-.21*b.d,tuck)
  }
  body.rx+=.214*under
  body.hx-=.064*under
  body.y-=.048*under+.152*sit*(1-sit)
  body.rz+=.052*sin(2*PI*beat)*walk
}
