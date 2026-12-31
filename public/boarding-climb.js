import {plant,reach} from './boarding-grips.js'
import {thigh,shin} from './stance.js'

const {min,max,sin,cos,PI,sqrt}=Math
const mix=(a,b,u)=>a+(b-a)*u
function ease(t,a,b){
  const u=min(1,max(0,(t-a)/(b-a)))
  return u*u*(3-2*u)
}

// Alternate the two feet. The planted shoe stays on the same tread as
// the other passes it. The last move gathers both shoes at the sill.
function stride(n,u,first,hand){
  let old=0
  for(let i=first?1:2;i<=n+1;i+=2){
    const start=i===1?0:i-1-(hand?.416:.385)
    const end=i===n+1?n:i-1+(hand?.488:.545)
    if(u<=end)return {old,next:min(n,i),p:max(0,(u-start)/(end-start))}
    old=i
  }
  return {old:n,next:n,p:0}
}

// All targets come from the fixed vehicle-space contact geometry, not
// from the height of the moving actor. Facing either side mirrors Z.
function local(frame,marks,move,d,hand){
  const {mount:v,side,yaw}=frame
  const {old,next,p}=move,a=marks[old],b=marks[next]
  const swing=sin(PI*p)**2
  // Clear the riser vertically before moving forward. Reverse that
  // order when stepping down from the quay onto a lower marine deck.
  const down=b.y<a.y&&!hand
  const forward=ease(p,hand||down?.04:.353,down?.625:.94)
  const lateral=m=>m.z+d*side*(hand?m.d:.122)
  const x=mix(a.x,b.x,forward),z=mix(lateral(a),lateral(b),forward)
  const support=m=>m.y+(m.slope||0)*d*side
  const y=mix(support(a),support(b),ease(p,down?.518:0,hand||down?1:.534))
  const dx=v.x-frame.x,dz=v.z-frame.z,turn=v.yaw-yaw
  return {
    x:dx*cos(yaw)-dz*sin(yaw)+x*cos(turn)+z*sin(turn),
    y:v.y-frame.y+y+(hand?.048*swing:.095+.077*swing),
    z:dx*sin(yaw)+dz*cos(yaw)+z*cos(turn)-x*sin(turn)-(hand?.061*swing:.063),
    swing
  }
}

// Drive each movement from the foot currently bearing weight. The
// clock progresses in the direction of travel, even when dismounting:
// the heel catches the load *after* it comes down. Shoulder rotations
// and changes of balance precede the hand and foot solves below.
function climbEffort(frame,feet,hip,body){
  const {phase:t,side,out,access:{kind,climb:{steps,u}}}=frame
  const n=steps.length-1,clock=out?n-u:u
  const strength=ease(t,.198,.234)*(1-ease(t,.479,.536))
  if(!strength)return 0
  const beat=clock%1,first=sin(PI*ease(clock,0,.86))**2
  const push=sin(PI*ease(beat,0,.64))**2,land=sin(PI*ease(beat,.382,1))**2
  const approach=ease(u,max(0,n-.94),n)
  const catchStep=out?land:push
  const shift=feet[0].swing-feet[1].swing
  let dip=0,lean=0,turn=0,bank=0,look=0,elbow=0
  switch(kind){
    case 'amphibian': // Clear the high watertight coaming, check the drop.
      lean=.144*first
      bank=.096*shift
      look=out?.241*land:-.121*push
      dip=.036*land
      break
    case 'storm': case 'tractor': case 'falcon': case 'military': // Keep the shoulder low until clear of the canvas.
      dip=.048*approach+.021*first
      turn=side*(.176*approach-.079*push)
      lean=.133*approach
      break
    case 'armored': // Pull against both handles to break the first rise.
      elbow=.159*push
      lean=.166*push-.049*land
      dip=.034*land
      turn=-.126*shift
      break
    case 'semi': // Climb the cab upright, look into the mirror before stepping off.
      turn=side*(out?-.243*first:.221*approach)
      lean=.101*catchStep
      look=out?.179*land:-.187*push
      elbow=.102*first
      break
    case 'ambulance': // Clear the end of the stretcher with the inside shoulder.
      turn=side*(frame.access.stretcher?-.243:.164)*approach
      dip=.045*land
      bank=.081*shift
      look=.116*first
      break
    case 'firetruck': // Pull hard on the outside grab bar above the wheel.
      lean=.163*push
      bank=.115*shift
      elbow=.138*catchStep
      turn=side*.167*approach
      break
    case 'bus': // Wait for the trailing foot before turning up the aisle.
      dip=.025*land
      turn=side*.246*approach
      look=.107*land
      bank=.062*shift
      break
    case 'bizjet': // A straight, steady approach followed by a bow under the lintel.
      dip=.052*approach
      lean=.175*approach-.058*first
      turn=side*.124*approach
      elbow=-.106*land
      break
    case 'tank': // Haul the chest over the track, then crouch to the hatch.
      lean=.172*push+.091*approach
      elbow=.173*push
      turn=side*.179*approach
      look=out?.19*land:-.113*push
      break
    case 'apc': // Keep a low profile crossing the tyre and brace on each rung.
      bank=.109*shift
      lean=.134*land
      turn=-.117*shift
      elbow=.129*first
      break
    case 'railtank': // Rock back from the hot running gear before the step.
      lean=-.116*push+.182*land
      turn=side*.218*first
      dip=.035*land
      break
    case 'excavator': // Turn away from the boom on its side of the cab.
      turn=side*(frame.access.behindBoom?-.207:.142)*ease(u,0,n)
      lean=.116*push
      elbow=-.125*approach
      bank=.092*shift
      break
    case 'jet': // Lead with the eyes, then tuck down to swing into the cockpit.
      turn=side*.238*approach
      look=-.168*push+.194*approach
      dip=.044*approach
      lean=.139*land
      break
    case 'mirage':case 'stealth': // Elbows close to the narrow inlet.
      elbow=-.218*first
      turn=-.192*shift
      dip=.046*push
      break
    case 'b2': // Brace the first knee and check the underside of the wing.
      bank=.113*shift
      look=out?.207*land:-.178*first
      lean=.153*first+.085*approach
      elbow=.134*land
      break
    case 'vtol': // Board ahead of the duct and look aft for the seat.
      turn=-side*.267*approach
      elbow=-.132*approach
      lean=.085*push
      dip=.029*land
      break
    case 'heli': // Roll onto the runner, arms taking the initial load.
      bank=.156*shift
      lean=.157*first
      dip=.039*land
      elbow=.167*push
      break
    case 'tandem': // Counterbalance along the long runner as each boot lands.
      turn=-.187*shift
      bank=.087*shift
      dip=.031*land
      look=-.097*push
      break
    case 'gunship': // Pull in compactly under the equipment pylon.
      elbow=-.135*push
      lean=.174*approach
      turn=side*.161*catchStep
      break
    case 'boat': // Test the low gunwale before committing the second foot.
      dip=.063*land
      bank=.169*shift
      look=.181*first
      turn=side*.153*approach
      break
    case 'seawolf': case 'catamaran': // Open the shoulders towards the trampoline.
      turn=side*.265*approach
      elbow=.194*first
      lean=-.097*push+.102*land
      break
    case 'sub': // Lower into the curved casing while watching the footing.
      dip=.077*approach
      look=.217*land
      lean=.157*approach
      elbow=-.131*first
      break
    case 'yacht': // Absorb each long stride, then ease off the last rail.
      turn=-.137*shift+side*.203*approach
      bank=.084*shift
      lean=.091*push-.054*land
      look=out?.162*land:-.132*push
      elbow=.112*shift*side
      break
  }
  hip.y-=strength*dip
  hip.x+=strength*.159*bank
  body.rx+=strength*lean
  body.ry+=strength*turn
  body.rz-=strength*bank
  body.hx+=strength*(look-.62*lean)
  body.hy+=strength*(out?-.58:.34)*turn
  body.hz+=strength*.71*bank
  body.z+=strength*.19*lean
  return strength*elbow
}

// Step up onto the chassis, gather the trailing foot, then step across
// the sill. In reverse the outside foot finds the lower support first.
function cabMotion(frame,hip,body,limbs){
  const {phase:t,side,out,access:{climb:{steps,u,brace:grip},kind}}=frame
  const weight=ease(t,.16,.215)*(1-ease(t,.51,.608))
  if(!weight)return
  const k=min(steps.length-2,Math.floor(u)),beat=u-k
  const feet=limbs.map(({d})=>{
    const lead=d===side
    const p=min(1,max(0,(beat-(lead?0:.5))*2))
    const foot=local(frame,steps,{old:k,next:k+1,p},d,false)
    foot.y-=.025*foot.swing
    if(kind==='tank')foot.y+=.136*ease(t,.51,.538)
    return foot
  })
  const shift=feet[0].swing-feet[1].swing
  const squat=sin(PI*beat)**2
  // Keep the hip reachable from the planted foot. Compress the knees
  // under load and on the downward catch instead of translating the legs.
  const rear=-.098-.065*squat
  let h=.765-.09*squat-.052*(out?1:0)*sin(PI*ease(beat,0,.46))**2
  for(const f of feet)h=min(h,f.y+sqrt(max(0,(thigh+shin-.01)**2-(f.z-rear)**2-f.x**2*.15)))
  hip.y=mix(hip.y,h,weight)
  hip.z=mix(hip.z,rear,weight)
  hip.x=mix(hip.x,.025*shift,weight)
  const lean=.135+.13*squat+(out?.04:0)
  body.rx=mix(body.rx,lean,weight)
  body.hx=mix(body.hx,(out?.22:-.14)-.44*lean,weight)
  body.rz=mix(body.rz,-.085*shift,weight)
  body.z=mix(body.z,.22*sin(lean),weight)
  body.y=mix(body.y,.22*cos(lean),weight)
  for(const [i,b] of limbs.entries()){
    plant(b,hip,feet[i],0,weight,0,true)
    const leading=b.d===side
    // Brace against the door jamb instead of reaching up a ladder.
    const bracePoint=['military','storm','tractor','falcon'].includes(kind)?[1.03,1.37,.42]:kind==='tank'?[1.55,1.465,.29]:kind==='apc'?[1.42,1.66,.32]:grip
    const jamb=bracePoint?{x:side*bracePoint[0],y:bracePoint[1],z:kind==='b2'?2.57:steps[0].z,d:bracePoint[2]}:{x:side*(kind==='salvo'?1.193:1.09),
      y:(kind==='salvo'?1.45:1.57)+.76*ease(u,.6,1.8),
      z:kind==='salvo'?2.03:-.32,d:0}
    const hand=local(frame,[jamb],{old:0,next:0,p:0},b.d,true)
    const mantle=bracePoint&&!['military','storm','tractor','falcon'].includes(kind)
    const brace=mantle?weight*(1-ease(u,.88,1.62)):leading?0:weight
    reach(b,body,hip,leading&&!mantle?{x:b.d*.26,y:hip.y+.29,z:.35}:hand,weight,brace,b.d*.12)
  }
}
export function climbMotion(frame,hip,body,limbs){
  const {phase:t,side,access:{climb},out}=frame
  if(climb.type==='sill')return cabMotion(frame,hip,body,limbs)
  const {steps,rails,u,type}=climb,n=steps.length-1
  const weight=ease(t,.152,.215)*(1-ease(t,.51,.581))
  if(n<1)return
  // Hold the hips behind the first riser and raise both forearms
  // above the unfolding stringers before taking the first grip.
  if(n>=3&&t<.215){
    const brace=ease(t,.094,.157)*(1-ease(t,.175,.213))
    hip.z-=.244*brace
    for(const b of limbs){
      b.transferArm.raise-=.41*brace
      b.transferArm.flex-=.652*brace
    }
  }
  const sea=type==='marine'||type==='deck'
  // After the last handhold, leave the leading arm out for balance on
  // deck or tuck it in through a narrow doorway.
  if(t>.51&&t<.704&&!frame.access.fireCab&&!frame.access.behindBoom){
    for(const b of limbs){
      const first=b.d!==side
      const release=ease(t,first?.51:.529,first?.57:.603)*(1-ease(t,.616,.704))
      const arm=b.transferArm
      arm.raise=mix(arm.raise,first?-.51:-.36,release)
      arm.flex=mix(arm.flex,sea?-.69:-1.217,release)
      arm.flare=mix(arm.flare,b.d*(sea?.237:-.033),release)
      arm.sweep=mix(arm.sweep,b.d*(sea?.192:-.182),release)
    }
  }
  if(!weight)return
  const feet=limbs.map(({d})=>local(frame,steps,stride(n,u,d===side,false),d,false))
  const impact=out?sin(PI*ease(t,.159,.278))**2:sin(PI*ease(t,.462,.565))**2
  const lean=.132+.106*(feet[0].swing+feet[1].swing)+.084*impact
  const shift=feet[0].swing-feet[1].swing
  // On a steep ladder keep the pelvis outboard so a bent knee passes
  // in front of the next riser. Bring the chest in towards the rails.
  const steep=steps[1].y-steps[0].y>.31
  hip.x=mix(hip.x,.019*shift,weight)
  hip.z=mix(hip.z,steep?-.203:min(.032,max(-.135,(feet[0].z+feet[1].z)*.35)),weight)
  const crouch=type==='marine'?.576+.104*ease(u,.633,.816):.761
  let height=crouch-.04*impact-.025*cos(2*PI*u)
  for(const [i,f] of feet.entries()){
    const dx=f.x-hip.x-limbs[i].d*.117,dz=f.z-hip.z
    height=min(height,f.y+sqrt(max(0,(thigh+shin-.005)**2-dx*dx-dz*dz)))
  }
  hip.y=mix(hip.y,height,weight)
  body.rx=mix(body.rx,lean,weight)
  body.ry=mix(body.ry,shift*.124,weight)
  body.rz=mix(body.rz,-shift*(sea?.109:.077),weight)
  body.hx=mix(body.hx,-lean*.78+(out?.15:-.083),weight)
  body.hy=mix(body.hy,side*(sea?.22:.112)*ease(u,0,n)-.072*shift,weight)
  body.hz=mix(body.hz,shift*.058,weight)
  body.z=mix(body.z,(steep?.106:0)+.23*sin(lean),weight)
  body.y=mix(body.y,.23*cos(lean),weight)
  const elbow=climbEffort(frame,feet,hip,body)
  for(const [i,b] of limbs.entries()){
    plant(b,hip,feet[i],0,weight)
    if(!rails?.length)continue
    // Reach with the hand opposite the rising knee. Transfer the grip
    // before freeing the supporting leg, including when descending.
    const hand=local(frame,rails,stride(n,u,b.d!==side,true),b.d,true)
    const first=b.d!==side
    const contact=ease(t,first?.152:.169,first?.205:.215)*(1-ease(t,first?.51:.521,first?.559:.581))
    reach(b,body,hip,hand,contact,contact*(1-hand.swing),b.d*(.083+elbow))
  }
}
