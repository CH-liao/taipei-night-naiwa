import {plant,reach} from './boarding-grips.js'
import {climbMotion} from './boarding-climb.js'
import {thigh,shin} from './stance.js'

const {min,max,sin,cos,PI}=Math
const lowHatches=new Set(['semi','salvo','military','storm','tractor','falcon','mech','apc','tank','bus','firetruck'])
const mix=(a,b,k)=>a+(b-a)*k
function ease(t,a,b){
  const u=max(0,min(1,(t-a)/(b-a)))
  return u*u*(3-2*u)
}

// Resolve each pole in the passenger's current frame. The deck itself
// slides along Z while the cab door swings, then rises with both hands.
function pole(frame,d,y){
  const {mount:v,access:a,side,yaw}=frame
  const x=side*(a.edge-.53+(1.06-.245)*a.reach)
  const z=a.landing+d*side*.444,turn=v.yaw-yaw
  const dx=v.x-frame.x,dz=v.z-frame.z
  return {x:dx*cos(yaw)-dz*sin(yaw)+x*cos(turn)+z*sin(turn),y,
    z:dx*sin(yaw)+dz*cos(yaw)+z*cos(turn)-x*sin(turn)}
}

const pulse=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d))

// The mech lift accelerates at .243 and finishes at .565. Let the pelvis
// trail the deck on ascent, then absorb the stop. On descent the knees
// take the load just after touchdown instead of anticipating it.
function balanceLift({phase:t,side,out},hip,body){
  const load=out?pulse(t,.131,.206,.233,.324):pulse(t,.201,.269,.298,.409)
  const coast=pulse(t,.392,.472,.503,.555)
  const settle=out?0:pulse(t,.518,.567,.593,.654)
  const dip=.076*load-.014*coast+.046*settle
  const turn=pulse(t,.394,.529,.568,.737)
  const shift=side*(pulse(t,.183,.252,.293,.371)-pulse(t,.317,.413,.469,.552))
  hip.y-=dip
  hip.x+=.018*shift
  hip.z+=.037*turn-.053*load
  const lean=1.85*dip+.078*turn
  const roll=.046*shift
  body.z+=.213*lean
  body.rx+=lean
  body.ry+=side*.16*turn
  body.rz-=roll
  body.hx-=.61*lean
  body.hy+=side*.155*pulse(t,.314,.441,.49,.641)
  body.hz+=.67*roll
}

// The walking chassis throws weight sideways, the carrier makes a
// long vertical run, and the two saucers approach different hatches.
// Catch the load on the trailing leg on descent. Nothing here offsets
// a sole or grip: both are solved from the actual deck afterwards.
function balanceCarrier({phase:t,side,out,access:{kind}},hip,body){
  const start=out?pulse(t,.465,.527,.563,.599):pulse(t,.19,.262,.286,.344)
  const stop=out?pulse(t,.149,.213,.246,.316):pulse(t,.497,.557,.579,.647)
  const coast=pulse(t,.269,.339,.455,.52)
  let bend=0,turn=0,pitch=0,roll=0
  if(kind==='spider'){
    const scan=side*(pulse(t,.196,.257,.304,.378)-pulse(t,.352,.417,.479,.557))
    bend=.049*start+.025*coast+.056*stop
    turn=.166*scan
    roll=.104*scan
    pitch=.127*start+.098*stop
  }else if((kind==='skyfort'||kind==='frigate')){
    bend=.086*start-.011*coast+.073*stop
    pitch=.143*start+.196*stop
    turn=side*.185*pulse(t,.358,.478,.512,.606)
    body.hx+=(out?.184:-.106)*coast
  }else if(kind==='ufo'){
    // Sink on departure, rise onto the loaded leg as the ring clears.
    bend=.037*start-.014*coast+.031*stop
    pitch=.092*start-.096*coast+.102*stop
    roll=side*.084*(start-stop)
    turn=side*.126*coast
  }else if(kind==='ufo2'){
    // Enter the second ring shoulder first, then pivot towards the pod.
    bend=.056*start+.053*stop
    turn=side*(.217*pulse(t,.322,.446,.499,.594)-.149*start)
    roll=-.419*turn
    pitch=.129*stop
  }
  hip.y-=bend
  hip.x+=.196*roll
  hip.z-=.19*pitch
  body.rx+=pitch
  body.ry+=turn
  body.rz-=roll
  body.z+=.219*pitch
  body.hx-=.71*pitch
  body.hy+=(out?-.52:.61)*turn
  body.hz+=.734*roll
}

// Briefly loosen the sliding hand while its mate takes the weight.
function carrierGrip(frame,b,body,hip,floor,grip){
  const {phase:t,access:{kind}}=frame,near=b.d===frame.side
  let height,slide,bias
  if(kind==='spider'){
    slide=near?ease(t,.265,.331):ease(t,.36,.438)
    height=near?mix(.887,.82,slide):mix(.829,.899,slide)
    bias=.155
  }else if((kind==='skyfort'||kind==='frigate')){
    slide=near?ease(t,.365,.446):ease(t,.281,.36)
    height=near?mix(.826,.89,slide):mix(.891,.829,slide)
    bias=-.091
  }else if(kind==='ufo'){
    slide=near?ease(t,.255,.345):ease(t,.35,.45)
    height=near?.828+.063*slide:.815+.069*slide
    bias=.083
  }else{
    slide=near?ease(t,.342,.45):ease(t,.247,.328)
    height=near?mix(.892,.819,slide):mix(.824,.887,slide)
    bias=near?-.121:.106
  }
  const hold=grip*(1-.39*sin(PI*slide)**2)
  reach(b,body,hip,pole(frame,b.d,floor+height),grip,hold,b.d*bias)
}

// Transfer the load one hand at a time. Both palms stay on the rails
// through the ascent, with the relaxed hand sliding to its next hold.
function railHands(frame,b,body,hip,floor,travel){
  const {phase:t,side}=frame,first=b.d===side
  const slide=first?ease(t,.282,.364):ease(t,.365,.444)
  const level=first?mix(.777,.871,slide):mix(.872,.758,slide)
  const grip=ease(t,first?.144:.178,first?.219:.242)*
    (1-ease(t,first?.445:.484,first?.515:.558))*(1-ease(travel,.067,.351))
  if(grip){
    const hold=grip*(1-.44*sin(PI*slide)**2)
    reach(b,body,hip,pole(frame,b.d,floor+level),grip,hold,-b.d*.09)
  }
  const free=pulse(t,first?.484:.524,first?.561:.61,.633,.767)*(1-grip)
  if(!free)return
  // Clear the cockpit rim elbow first.
  const arm=b.transferArm
  arm.raise=mix(arm.raise,-.497,free)
  arm.flex=mix(arm.flex,-1.48,free)
  arm.sweep=mix(arm.sweep,-b.d*.314,free)
  arm.flare=mix(arm.flare,-b.d*.104,free)
}

// The route clock runs in reverse for dismounts. Stop on two planted
// feet for the lift, then drive each half-step by travel into the cabin.
export function liftMotion(s,gait,limbs,body,seated,ride){
  const frame=s.transferPose,{mount:v,phase:t,side,access:a}=frame
  const low=ride.hip.y<.2
  const arrive=s.transfer.route?ease(t,.09,.123):ease(t,.021,.081)
  // Wait until the trailing heel has passed the wheel before lowering
  // it into the footwell. A far-side approach clears the wheel earlier.
  const sit=a.clearance?ease(t,side*a.x>0||a.stretcher?.745:.649,.892):low?ease(t,.552,.813):ease(t,.626,.881)
  // Tuck under the low lintel. In a hinged cab lead with the shoulder
  // away from the rear jamb, keeping the gaze roughly level.
  if(lowHatches.has(a.kind)){
    const tank=a.kind==='tank'
    const duck=ease(t,.42,.59)*(1-(tank?ease(t,.748,.897):ease(t,.703,.912)))
    body.y-=(a.kind==='semi'?.23:tank?.124:.09)*duck
    if(['military','storm','tractor','falcon'].includes(a.kind)||a.kind==='firetruck'||a.kind==='bus'){
      const lean=side*(a.fireCab?.146:a.kind==='firetruck'?.307:.174)*duck
      body.x+=.34*lean
      body.rz-=lean
      body.hz+=.67*lean
    }
    if(tank||a.kind==='apc'){
      const lean=ease(t,.489,.713)*(1-ease(t,.844,.927))
      body.rx+=(tank?.388:.237)*lean
      if(tank)body.hx+=.096*lean
      body.y-=(tank?.069:.044)*lean
    }
    body.rx+=.253*duck
    body.hx+=.232*duck
  }
  const {fireCab}=a
  if(!arrive||sit===1&&!fireCab)return
  const floor=v.y+a.height-frame.y
  const x=(frame.x-v.x)*cos(v.yaw)-(frame.z-v.z)*sin(v.yaw)
  const travel=t<.4?0:max(0,a.outer-side*x)
  const beat=travel/.772
  const move=a.kind==='b2'?0:ease(travel,0,.052)*(1-ease(t,.666,.799))*(1-.77*ease(travel,.78,1.84))
  const transfer=side*(.022*sin(2*PI*beat)*move-.019*ease(t,.37,.453)*(1-ease(t,.453,.516)))
  const hip=gait.hip,weight=arrive*(1-sit)
  hip.x=mix(hip.x,transfer,weight)
  hip.z=mix(hip.z,0,weight)
  // Compress on the first landing and load the standing knee before
  // crossing. Keep the hips between folded and full leg extension.
  const load=.024*sin(PI*ease(t,.193,.308))**2+.022*move*cos(4*PI*beat)
  const h=a.clearance?max(.418,min(.795,hip.y-floor)-load-(a.clearance-a.deck)*a.lift):
    max(low?.54-.159*ease(t,.366,.543):.56,min(.793,hip.y-floor)-load)
  hip.y=mix(hip.y,h+floor,weight)
  const mech=a.kind==='mech'
  if(mech)balanceLift(frame,hip,body)
  else if(!a.climb)balanceCarrier(frame,hip,body)
  for(const [i,b] of limbs.entries()){
    const lead=b.d===side
    const u=(beat+(lead?.5:0))%1
    const swing=ease(u,.5,1)
    const lift=sin(PI*swing)**2*move
    const stride=.772*(.25-u+swing)
    const step=sin(PI*ease(t,lead?.098:.158,lead?.188:.243))**2
    const z=mix(lead?-.139:.123,stride,move)
    // Ankle to sole is 89 mm. The raised ribs add 7 mm to the deck.
    const pivot=.004*ease(t,.373,.425)+.014*ease(t,.45,.5)
    const edge=.018*(1-ease(t,.059,.138))
    // Lead with the near foot. The trailing heel bears the load
    // until the first foot has cleared the raised pad.
    const ground=(a.stop||0)*(1-ease(t,lead?.055:.102,lead?.117:.157))
    const y=floor-ground+.101+edge+pivot+.104*step+.144*lift+
      (a.kind==='tank'?.135*pulse(t,.48,.515,.563,.625):0)
    const toe=.089*lift-.061*step
    if(fireCab&&t>=.66){
      // The wheel arch is flush with the seat cushion. Reach forward
      // over its leading edge before lowering each heel into the cab.
      const goal=seated[i],angle=goal.swing+goal.bend
      const fold=ease(t,lead?.707:.672,lead?.812:.782)
      const forward=-thigh*sin(goal.swing)-shin*sin(angle)
      const drop=thigh*cos(goal.swing)+shin*cos(angle)
      const target={x:b.d*.117,y:mix(y,hip.y-drop,ease(t,.791,.882)),z:mix(z,forward,fold)}
      plant(b,hip,target,0,1,mix(toe,angle+goal.pitch,fold),true)
    }else if(low&&t>=.513){
      // Reclining race seats place the pedals above the hips. Fold the
      // knees forward in sequence, without rotating an ankle backwards
      // as it passes hip height. Drop each heel only after the sill.
      const goal=seated[i],fold=ease(t,lead?.513:.535,lead?.72:.744)
      const pedal=Math.hypot(goal.x-b.d*.117,goal.z)
      const forward=mix(z,pedal,fold),yaw=goal.yaw*fold
      const target={x:hip.x+b.d*.117+forward*sin(yaw),
        y:mix(y,hip.y+goal.y-ride.hip.y,ease(t,.668,.813)),z:hip.z+forward*cos(yaw)}
      plant(b,hip,target,yaw,1,mix(toe,goal.swing+goal.bend+goal.pitch,fold),true)
    }else plant(b,hip,{x:b.d*.126,y,z},0,weight,toe)

    // Draw the outside heel in until the narrow tread has retracted.
    if(fireCab&&lead)b.roll-=side*.206*ease(t,.711,.775)*(1-ease(t,.867,.927))
    if(a.kind==='vtol'&&lead)b.roll-=side*.109*pulse(t,.676,.729,.768,.854)
    if(mech){
      railHands(frame,b,body,hip,floor,travel)
      continue
    }
    const grip=ease(t,lead?.156:.179,lead?.227:.243)*(1-ease(t,lead?.453:.471,lead?.538:.554))*
      (1-ease(travel,.067,.351))
    if(!a.climb&&grip)carrierGrip(frame,b,body,hip,floor,grip)
    // Turn the leading toe away from the rear wheel arch before sitting.
    if(a.kind==='bus'&&a.seat===7&&side<0&&lead){
      b.yaw+=.556*ease(t,.523,.615)*(1-ease(t,.76,.846))
    }
    // Pivot the inside knee around the gear lever on a cross-cab entry.
    if(a.kind==='apc'&&a.seat<2&&side*a.x<0&&!lead){
      const tuck=pulse(t,.625,.687,.743,.784)
      if(tuck)reach(b,body,hip,{x:b.d*.154,y:hip.y+.352,z:.315},tuck,0)
      b.yaw-=side*.47*ease(t,.62,.686)*(1-ease(t,.733,.803))
    }
    if(fireCab||a.behindBoom){
      const tuck=ease(t,.437,.489)*(1-ease(t,a.behindBoom?.645:.789,a.behindBoom?.723:.853))
      if(tuck)reach(b,body,hip,{x:b.d*.15,y:hip.y+.399,z:.307},tuck,0)
    }
  }
  if(a.climb)climbMotion(frame,hip,body,limbs)
}
