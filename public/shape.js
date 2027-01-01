// Units are metres in the character's (+Z forward) frame, relative to feet or seat.
import {saddle,riderGrip,standing} from './utility-riders.js'
import {busStand,busBalance,busGrip} from './utility-bus.js'
import {newCraft} from './fleet-craft-data.js'
import {lowSeat,seatedGrip,steeringRoll,shiftStyle,driverGrip} from './seat-posture.js'
export const FROG_RADIUS = 0.46
const { sin, cos, abs, min, max, PI } = Math
const saddleHeight={bike:.5,superbike:.738,naked:.764,cruiser:.615,dirtbike:.927,motogp:.792}
const clamp = x => max(0, min(1, x))
function ease(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const mix = (a, b, k) => a + (b - a) * k

// A few centimetres of variation inside the same 46 cm walking clearance.
// Seat and counter fixtures stay metric. Both mesh and hit ellipsoids use
// this scale at the origin, without stretching the hands off their targets.
const eggScale=[1,.68],mouseScale=[.9,.79]
export const residentHeight=a=>a.form==='egg'?1.06:a.form==='mouse'?1.35:1.7
export function frogBuild(s) {
  if(s.form==='egg')return eggScale
  if(s.form==='mouse')return mouseScale
  if (s.role !== 'ped' || !s.variant || s.vehicle || s.action==='chair') return null
  const i = s.variant % 6
  return builds[i]
}
const builds = [null,[1.045,.978],[.971,1.027],[1.028,1.014],[.965,.989],[1.041,.993]]

// Same joint targets drive the mesh and the server's collision volumes.
export function frogPose(s) {
  const drag=s.dragPose??s._?.dragPose
  return drag&&s.hp!==0?pulledDriver(s,drag):baseFrogPose(s)
}

// The root follows the door path. Keep joint motion on that same clock so
// transferring ownership of the seat cannot snap the knees or hands.
function pulledDriver(s,drag){
  const t=clamp(drag.pull),side=drag.side<0?-1:1
  const ramp=(a,b)=>ease((t-a)/(b-a))
  const arc=(a,b)=>sin(PI*clamp((t-a)/(b-a)))**2
  const kind=drag.kind??s.kind
  const p=baseFrogPose({...s,vehicle:s.vehicle??true,kind,seat:drag.seat??0,action:'drive'})
  if(!t)return p
  const fear=baseFrogPose({...s,vehicle:null,seat:null,kind:null,action:'surprise',age:0})
  if(t===1)return fear
  const rise=1-clamp(drag.seatMix??1-ramp(.22,.76))
  const alarm=ramp(.02,.21),clear=ramp(.55,.76),settle=ramp(.85,1)
  const pull=ramp(.17,.42)*(1-ramp(.55,.76))
  const land=arc(.68,.89),recover=arc(.845,1)
  for(const key in p)if(key!=='sides')p[key]=mix(p[key],fear[key],rise)
  // Tuck below the door header, turn toward the threat, then catch the
  // weight on the leading foot. A low bucket stays reclined until it clears.
  const low=lowSeat(kind),tuck=pull*(low?rise:1)
  const duck=low?ramp(.2,.37)*(1-ramp(.49,.67)):0
  p.x+=side*(.061*pull-.042*land+.018*recover)
  p.y-=.086*tuck+.083*land+.033*recover+.071*duck
  p.z+=.039*pull-.025*land
  p.lean+=.397*tuck+.28*land-.052*recover
  p.tilt+=side*(-.248*pull+.176*land-.083*recover-(kind==='gt1'?1.055:.92)*duck)
  p.nod+=.128*tuck+.119*land
  p.roll+=side*(.103*pull-.069*land+.21*duck)
  p.turn=mix(p.turn,side*(.57-.24*clear),alarm*(1-settle))
  // A rider rolls back from the handlebars under the tug. In a car the
  // driver pivots on the edge of the cushion and leads with the shoulder
  // instead of pitching the face straight into the person pulling.
  if(saddle({kind})){
    p.lean-=.759*pull
    p.tilt+=side*.561*pull
    p.x-=side*.102*pull
    p.nod+=.274*pull
  }else{
    p.x-=side*(low?.164*pull:.259*ramp(.079,.226)*(1-ramp(.55,.76)))
    p.z-=.166*tuck+.079*ramp(.53,.638)*(1-ramp(.69,.818))
  }
  p.surprise=max(p.surprise,alarm*(1-ramp(.29,.66)))
  p.scared=max(p.scared,alarm)
  for(let i=0;i<2;i++){
    const limb=p.sides[i],end=fear.sides[i],d=limb.side,lead=d===side
    const release=lead?ramp(.055,.28):ramp(.11,.35)
    const reach=clear*(1-settle),brace=lead?land:recover
    // The nearer hand lets go first. Keep both elbows tucked in the cab
    // before the arms sweep wide to recover balance outside.
    const hand=[d*(.345+.216*reach),1.259+.044*pull-.118*brace,.27+.055*pull]
    const bend=[d*(.43+.069*reach),1.01-.046*brace,.174]
    if(!lead&&duck){
      hand[0]-=d*.145*duck
      hand[1]-=.17*duck
      hand[2]+=.073*duck
      bend[0]-=d*.061*duck
      bend[1]-=.079*duck
    }
    const swing=lead?arc(.23,.7):arc(.36,.81)
    const step=lead?arc(.82,.98):arc(.716,.91)
    limb.hip=torsoPoint(p,[d*.166,.455,0])
    for(let k=0;k<3;k++){
      limb.palm[k]=mix(limb.palm[k],mix(hand[k],end.palm[k],settle),release)
      limb.elbow[k]=mix(limb.elbow[k],mix(bend[k],end.elbow[k],settle),release)
      limb.foot[k]=mix(limb.foot[k],end.foot[k],rise)
      limb.knee[k]=mix(limb.knee[k],end.knee[k],rise)
    }
    limb.grip*=1-release
    limb.pitch=mix(limb.pitch,mix(-1.15+.38*brace,end.pitch,settle),release)
    limb.yaw=mix(limb.yaw,mix(-.23*d,end.yaw,settle),release)
    limb.ankle=mix(limb.ankle,end.ankle,rise)+.23*swing+.24*step
    limb.foot[0]+=side*((lead?.161:-.069)*swing+.108*step)+d*.056*land
    limb.foot[1]+=.127*swing+.101*step
    limb.foot[2]+=(lead?-.114:.057)*swing-.181*step+(lead?.081:-.081)*land
    limb.knee[0]+=side*(lead?.106:-.036)*swing+d*.05*land
    limb.knee[1]+=.069*swing+.058*step-.052*land
    limb.knee[2]+=.041*swing-.059*step+.073*land
  }
  return p
}

function baseFrogPose(s) {
  const a = s.hp === 0 ? 'dead' : s.action
  const age = max(0, s.age ?? 1), t = age + (Number(s.variant) || 0) * 1.73
  const chair = a === 'chair'
  const seated = chair || s.vehicle != null || a === 'drive' || a === 'ride'
  const rider = seated && !chair && saddle(s)
  const low = seated && !chair && lowSeat(s.kind)
  const balance = busStand(s) ? busBalance(s) : null
  const bike = rider || (!s.kind && a === 'ride')
  const steer = seated && !chair ? max(-1, min(1, s.steer || 0)) : 0
  const passenger = s.seat > 0 || (s.seat !== 0 && s.role === 'passenger')
  const brake = seated && !chair ? clamp(s.braking || 0) : 0
  const brace = seated && !chair && a !== 'enter' ? clamp(max(s.brace || 0, (s.hit||0)/.36, a==='scared'?1:0)) : 0
  // Road seats alternate +X/-X from the driver, including every rear row.
  const bank = newCraft[s.kind]?.seatOffsets?.[s.seat]?.[0]
  const door = bank ? Math.sign(bank) : (passenger && s.seat%2!==0 ? -1 : 1) * (bike ? -1 : 1)
  const entering = a === 'enter' ? 1 - ease(age / .38) : 0
  const exiting = a === 'exit' ? 1 - ease(age / .32) : 0
  const fast = a === 'run' || a === 'flee', jog = a === 'jog', back = a === 'back', lateral = a === 'sidestep'
  const walking = fast || jog || back || lateral || a === 'walk'
  const character = (s.variant || 0) % 5
  const yawn = a==='yawn' ? ease(age/.44)*(1-ease((age-1.31)/.62)) : 0
  const breathe = a==='recover' ? 1-ease(age/1.04) : 0
  const wobble = a==='stumble' ? sin(clamp(age/.54)*PI)*sin(age*11) : 0
  const stock = a==='stock' ? ease(age/.52)*(1-ease((age-1.28)/.43)) : 0
  const concern = a==='check', chat = a==='chat'
  const handFree = !seated && !['dead','stand','exit','enter','flee','hurt','scared','surprise','cover','stumble','brake'].includes(a)
  const parcel = handFree && s.carry==='bag', drink = handFree && s.carry==='drink'
  const umbrella = handFree && !!s.umbrella
  const sip=drink&&a==='sip'?ease(age/.54)*(1-ease((age-1.37)/.44)):0
  const survey=a==='survey'?ease(age/.46)*(1-ease((age-1.54)/.49)):0
  const rate = (fast ? 3.15 : jog ? 2.35 : 1.65) * (1 + character * .018)
  const phase = (t * rate) % 1
  const stride = walking ? sin(phase * 2 * PI) : 0
  const stop = a === 'brake' ? 1 - ease(age / .37) : 0
  const land = a === 'jump' ? max(0, 1 - abs(age - .55) / .1) : 0
  const laugh = a === 'laugh' || a === 'point'
  const quake = laugh ? sin(age * 16) : 0
  const surprise = a === 'surprise'
  const scared = a === 'scared' || back || surprise, angry = a === 'angry'
  const warn = a === 'warn', punch = a === 'punch'
  const point = a === 'point' || warn
  const strike = punch ? ease(age / .14) * (1 - ease((age-.14) / .23)) : 0
  const trade = a === 'trade', register = a === 'register'
  const keying = register ? 1 : trade ? 1 - ease((age - .36) / .31) : 0
  const pass = trade ? ease((age - .62) / .37) * (1 - ease((age - 1.27) / .33)) : 0
  const arms = a === 'aim' || a === 'shoot' || a === 'reload'
  const sit = a === 'sit' || a === 'cheeks'
  const fall = a === 'dead' ? ease(age / .53) : a === 'stand' ? 1 - ease(age / .65) : 0
  const squat = sit ? .22 : a === 'cover' ? .24 : surprise ? .018 : scared ? .09 : exiting * .18 + .07 * (land + stop)
  const lift = a === 'jump' ? .28 * sin(clamp(age / .5) * PI) : 0
  const hit = s.hit > 0 ? sin(clamp(s.hit / .36) ** 2 * Math.PI) : 0
  const impact = (s.impact || 0) - (s.yaw || 0)
  const buckle = !seated && s.hitPart === 'leg' ? hit : 0
  const bounce = abs(stride) * (fast ? .063 : jog ? .043 : .027) * (1 + .05 * character)
  const duck = seated ? s.kind==='jetpack' ? 0 : .295-.191*standing(s) : squat + fall * .305
  const lean = chair ? .023 : seated ? (rider ? rider.lean*.72+.14*standing(s) : bike ? .14 : -.025) - (passenger ? .081 : 0) :
    fast ? .18 : jog ? .095 : a === 'point' ? .13 : a === 'laugh' ? -.23 :
    register || trade ? .122 : angry || arms || warn ? .08 : punch ? .16 * strike :
    scared ? -.12 : sit ? .09 : a === 'stretch' ? -.092 : 0
  const slant = a === 'chin' ? -.22 : a === 'tilt' ? .16 : stride * -.078
  const pose = {
    x: stride * .036 + (scared ? .012 * sin(t * 39) : 0) + door * (.31 * entering - .137 * exiting),
    y: lift + bounce - duck + quake * .016 - entering * .09 + .004 * sin(t * 2.8) - .111*buckle,
    z: chair ? .125 : -fall * .15 - (scared ? .06 : 0) - (seated && passenger ? .022 : 0),
    lean: lean + brace * (passenger ? .24 : .126) + .21 * (entering + exiting) - .19 * stop - fall * 1.57 + quake * .04 + hit * .31 * cos(impact),
    tilt: slant - hit * .25 * sin(impact) + steer * (bike ? -.22 : .093),
    nod: laugh ? -.18 + quake * .07 : scared ? -.13 : keying ? .26 * keying : arms ? .055 : .029 * sin(t * 2.1) + brace * .21,
    roll: a === 'chin' ? -.28 : a === 'tilt' ? .26 : a === 'cheeks' ? .16 : .022 * sin(t * 2.7),
    turn: max(-.63, min(.63, (s.look || 0) + steer * .29 + .49 * keying + (seated && passenger ? door*.21 : 0) + (scared ? .36 * sin(age * 10) :
      !walking && !arms && !laugh ? .16 * sin(t * 1.4) : 0))),
    belly: 1 + (.018 + breathe*.034) * sin(t * (2.41+.053*character) + 4.3*breathe) + quake * .05 + abs(stride) * .022,
    laugh: +laugh, scared: max(+scared,brace*.68), surprise: max(+surprise,brace), angry: +(angry || arms || warn || punch), hit, fall,
    smile: +(a === 'tilt' || a === 'cheer' || a === 'belly'), point: +point,
    trade: trade ? ease((age-.43)/.21) * (1 - ease((age-1.34)/.16)) : 0, arms: +arms,
    jump: lift, yawn, drink:+drink, sip, bag:+parcel, umbrella:+umbrella, sides: []
  }
  // Drive the mesh and its hit volumes from the very same pose clock.
  if(a==='idle'&&!seated){
    pose.y+=.007*sin(t*2.6)
    pose.turn+=.095*sin(.91*t)*max(0,cos(.64*t))
  }
  if(surprise){
    const flinch=sin(PI*min(1,age/.2))
    pose.y+=.046*flinch
    pose.nod-=.11*flinch
  }
  if(s.jostle>.45&&!seated&&!s.hit&&!scared&&s.hp){
    const stumble=.14*sin((.75-s.jostle)*PI/.3)
    pose.lean+=stumble
    pose.tilt+=stumble
  }
  pose.lean += brake*(passenger?.113:.074)+.071*abs(wobble)+stock*.24+breathe*.19
  pose.nod += brake*.086-.26*yawn+.24*stock+.14*breathe+(concern?.33:0)+(chat?.105*sin(age*8):0)
  pose.tilt += wobble*.33 + .116*stock
  pose.y -= .091*abs(wobble)+.058*stock+(concern?.183:0)
  if (s.intent==='hail') pose.turn = -.57
  if (s.intent==='watch'||concern) pose.scared = max(pose.scared,.34)
  if (chat) pose.smile = .8
  if(sip){
    pose.turn*=1-sip
    pose.nod+=.046*sip
    pose.smile=.5*sip
  }
  if(survey){
    pose.turn+=.22*survey*sin(age*3.1)
    pose.nod-=.087*survey
  }
  if (stock) pose.trade = stock
  // The clerk scans the order, looks up to the customer and gives a
  // small nod at hand-off. Same joint motion for render and ray tests.
  if(trade){
    pose.nod+=.16*sin(Math.PI*clamp((age-.66)/.51))
    pose.smile=max(pose.smile,pass)
  }
  if(register||stock)pose.turn+=.081*sin(age*7.5+character)
  if (a==='brake') {
    pose.tilt -= .11*stop
    pose.nod += .21*stop
  }
  if (s.hitPart === 'head') {
    pose.nod += hit * .32 * cos(impact)
    pose.roll -= hit * .39 * sin(impact)
    pose.turn += hit * .19
  }
  if(balance){
    pose.lean=balance.lean
    pose.tilt=balance.tilt
    pose.roll-=balance.tilt*.41
    pose.nod-=balance.lean*.33
    pose.x=-.037*balance.tilt-.12*entering
    pose.y=-.061*balance.load-.043*entering
    pose.z=.135*balance.lean
  }
  if(low){
    // Rotate the pear-shaped torso back into the bucket while bringing
    // the face forward at the neck. Do not rescale a seated character.
    const recoil=brace*.029+brake*.021
    const helmet=s.role==='rider'
    const cap=s.role==='cop'||s.role==='swat'||s.role==='clerk'||s.job==='cabDriver'||s.job==='busDriver'||s.job==='pilot'
    pose.lean=(low.craft?-1.208:helmet?-1.337:cap?-1.308:-1.241)+recoil+hit*.026*cos(impact)
    pose.tilt=steer*.055-hit*.051*sin(impact)
    // Raise the eyes just above the forward curve of the abdomen.
    pose.nod=-pose.lean-(helmet?.153:.085)+.015*sin(t*2.1)+recoil*.62
    pose.roll*=.36
    pose.x=door*entering*.047
    pose.y=(low.craft?-.286:-.292)-recoil*.22+.002*sin(t*2.8)
    pose.z=.018+entering*.029
  }
  for (const d of [-1, 1]) {
    // During stance, slide the local foot back at the same speed as the advancing body.
    const contact = fast ? .255 : jog ? .38 : .5
    const cycle = (phase + (d > 0 ? .5 : 0)) % 1
    const swing = max(0, (cycle - contact) / (1 - contact))
    const offGround = walking ? sin(PI * swing) : 0
    const step = walking ? cycle <= contact ? 1 - 2 * cycle / contact : -cos(PI * swing) : 0
    const pace = abs(s.speed || (fast ? 4.9 : jog ? 2.45 : 1.31))
    const travel = step * min(.235, pace * contact / (rate * 2))
    const forward = lateral ? 0 : back ? -travel : travel
    const hip = torsoPoint(pose, [d * .166, .455, 0])
    const sideStep = lateral ? (s.side || 1) * travel * .62 : 0
    const foot = chair ? [d * .171, -.375, .461] :
      seated ? [d * (bike ? .27 : .165), bike ? -.19 : -.118, (bike ? .175 : .344) - (passenger ? .07 : 0)] :
      [d * (.173 + squat * .22) + sideStep, .045 + offGround * (fast ? .145 : .083) + lift * 1.3, forward + squat * .38 + .135 * stop]
    const knee = chair ? [d * .188, -.021, .45] : seated ? [d * (bike ? .285 : .18), .135, .304] :
      [d * (.169 + squat * .46), .235 + (foot[1] - .044) * .65 - squat * .26, .022 + forward * .56 + squat * .99]
    if (rider) {
      const [x,y,z] = rider.foot
      foot[0] = d*x
      foot[1] = y+.046
      foot[2] = z
      knee[0] = d*(x+.026)
      knee[1] = .081+.074*standing(s)
      knee[2] = z*.51+(s.kind==='jetpack'?.139:.266)
      if(s.kind==='jetpack')knee[0]=d*.165
      if(d<0&&!passenger&&!entering&&!exiting&&saddleHeight[s.kind]&&Number.isFinite(s.speed)){
        const down=ease(1-abs(s.speed)/1.6)
        foot[0]-=.119*down
        foot[1]=mix(foot[1],.058-saddleHeight[s.kind],down)
        foot[2]=mix(foot[2],.057,down)
        knee[0]-=.091*down
        knee[1]-=.27*down
      }
    }
    knee[0] += sideStep * .65
    knee[2] += buckle * .105
    if (concern) {
      knee[2] += .175
      foot[2] += .12*d
    }
    if (seated && !chair && !bike) {
      foot[2] += passenger ? d*(.042+.012*sin(t*2.1)) : d*brake*.038
      knee[2] += passenger ? d*.031 : d*brake*.024
    }
    if (entering || exiting) {
      const step = entering || exiting
      knee[0] += door * (.19 * entering - .079 * exiting)
      foot[0] += door * (.24 * entering - .024 * exiting)
      if (d === door) foot[2] -= step * .158
      else foot[1] += step * .098
    }
    if(low){
      foot[0]=d*.18
      foot[1]=.053+low.pedal
      foot[2]=.668+d*(passenger?.017:brake*.021)
      knee[0]=d*.197
      knee[1]=.205+.021*brake+.48*low.pedal
      knee[2]=.439
    }
    if(balance){
      foot[0]=d*.18
      foot[1]=.045
      foot[2]=-d*.078
      knee[0]=d*.186
      knee[1]=.241+pose.y*.45
      knee[2]=foot[2]*.5+.059+.084*balance.load
    }
    const angle = offGround * .32 - 1.42 * fall - (seated&&!chair&&!bike&&!balance ? (passenger?.042:d>0?.18*(1-brake):.15*brake) : 0)
    if (fall) {
      const ankle = torsoPoint(pose, [d * .195, .044, -.24])
      const thigh = torsoPoint(pose, [d * .214, .24, -.11])
      for (let i = 0; i < 3; i++) {
        foot[i] = mix(foot[i], ankle[i], fall)
        knee[i] = mix(knee[i], thigh[i], fall)
      }
      // Keep the rolling heel tangent to the road during collapse and recovery.
      foot[1] = max(foot[1], .038 * sin(angle) + Math.hypot(.045 * cos(angle), .135 * sin(angle)))
      knee[1] = max(knee[1], .118)
    }
    // Right and left targets are in torso space. Hands meet the steering controls in seat space.
    let elbow = [.43, .79, .09 - step * .1], palm = [.452, .609, .125 - step * (fast ? .22 : .155)]
    let pitch = 1.34, yaw = -.3, grip = 0
    if (chair) {
      elbow = [.37, .78, .236]
      palm = [.21, .563, .392]
      pitch = .48
      yaw = -1.22
    } else if(balance){
      if(d<0){
        // The post is in bus coordinates. Invert the leaning torso before
        // parenting the hand so both skinned fingers and ray volumes follow.
        palm=toTorso(pose,busGrip(d))
        palm[0]*=d
        elbow=[.442,.916,.181]
        pitch=-.49-pose.lean
        yaw=-.41
        grip=1
      }else{
        elbow=[.398,.81,.04]
        palm=[.358,.633+.18*balance.load,.264]
        pitch=.69-.42*balance.load
        yaw=-.78
      }
    } else if(low){
      const protect=passenger?max(brace,brake*.61):0
      const hand=passenger?[d*.238,.419+.238*protect,.242-.304*protect]:
        seatedGrip(low,d,steeringRoll(s,true))
      elbow=toTorso(pose,[d*.343,.342+.065*protect,.009])
      palm=toTorso(pose,hand)
      elbow[0]*=d
      palm[0]*=d
      pitch=-pose.lean-(passenger?protect*.87:.13)
      yaw=passenger?-.76:-.31
      grip=passenger?0:1
    } else if (seated) {
      elbow = [.39, .793, .186]
      if (passenger) {
        palm = bike ? [.355, .701, .336] : [.168, .644, .416]
        pitch = bike ? .22 : .34
        yaw = bike ? -.35 : -1.26
        if (!bike && d>0) {
          const adjust = ease((sin(t*.93-.92)-.47)/.39)*(1-brake)
          palm[0] += .061*adjust
          palm[1] += .621*adjust
          palm[2] -= .28*adjust
          pitch -= 1.36*adjust
          yaw += .96*adjust
          elbow[1] += .149*adjust
        }
        if (brace) {
          palm[0] = mix(palm[0], .206, brace)
          palm[1] = mix(palm[1], 1.145, brace)
          palm[2] = mix(palm[2], .248, brace)
          pitch = mix(pitch, -1.31, brace)
          yaw = mix(yaw, -.35, brace)
          elbow[1] += .083 * brace
        }
      } else {
        const wheel = -steer * min(.61, abs(s.speed||0)*.18)
        const target = bike ? riderGrip(s,d) : shiftStyle(s.kind) ? driverGrip(s.kind,d,wheel,s.gearPull) :
          [d*.18*cos(wheel), .71+d*.18*sin(wheel)*cos(.361), .45+d*.18*sin(wheel)*sin(.361)]
        palm = toTorso(pose, target)
        palm[0] *= d
        pitch = -.1
        yaw = -.39
        grip = 1
        if(s.gearPull){
          const load=abs(s.gearPull)
          if(bike){
            pitch+=d>0?-.35*load:-.21*s.gearPull
            if(d>0)grip+=.22*load
          }else if(d<0){
            pitch-=.37*load
            elbow[0]+=.081*load
            elbow[1]-=.105*load
          }
        }
      }
      if (entering && d === door) {
        palm[0] += entering * .17
        palm[1] += entering * .142
        palm[2] -= entering * .263
        pitch -= entering * .85
      }
    } else if (d < 0 && umbrella) {
      palm = [.317,1.013,.321]
      elbow = [.404,.833,.249]
      pitch = .05
      grip = 1
    } else if (d > 0 && (parcel || drink)) {
      palm = drink ? [.286-.299*sip,.86+.188*sip+.018*sin(t*5)*(1-sip),.415-.03*sip] : [.501,.669+.036*sin(t*6),.157]
      elbow = [.425-.122*sip,.778+.093*sip,.212+.06*sip]
      pitch = drink ? .04-.61*sip : .63
      grip = .91
    } else if (a==='survey'&&d<0) {
      palm = [.437-.322*survey,.724+.683*survey,.163+.144*survey]
      elbow = [.435,.82+.368*survey,.115+.043*survey]
      pitch = -1.49*survey
      yaw = -.76*survey
    } else if (a==='stock' && d>0) {
      palm = [.451-.24*stock,.642+.32*stock,.236+.32*stock]
      elbow = [.45,.78,.237+.12*stock]
      pitch = .11
      grip = .55*stock
    } else if (a==='yawn') {
      palm = d<0 ? [.485-.413*yawn,.584+.638*yawn,.126+.206*yawn] : [.506,.706+.795*yawn,.105]
      elbow = d<0 ? [.424,.79+.172*yawn,.243] : [.433,.786+.425*yawn,.062]
      pitch = 1.24-2.56*yawn
    } else if (concern || chat) {
      palm = [.291,.73+(chat?.299+.089*sin(t*7+d):.011),.451+(chat?.035*sin(t*6+d):.155)]
      elbow = [.41,.803,.257]
      pitch = chat?-.41:.24
      yaw = -.456
    } else if (a==='stumble'||a==='brake') {
      const weight = abs(wobble) + stop
      palm = [.48+.213*weight,.62+.35*weight+d*wobble*.19,.115+.124*weight]
      elbow = [.422+.112*weight,.782+.145*weight,.104]
      pitch = 1.2-.867*weight
    } else if (a === 'chin' && d > 0 || a === 'cheeks') {
      elbow = [.347, .856, .34]
      palm = [.203, 1.18, .203]
      pitch = -1.27
      yaw = -.49
    } else if ((trade || register) && d > 0) {
      const key = toTorso(pose, [.48, .955 + .024 * cos(age * 22), .659])
      const handoff = toTorso(pose, [.173, .864 + .134 * pass, .62 + .225 * pass])
      palm = handoff.map((v,i) => mix(v,key[i],keying))
      elbow = [.335 + .113 * keying, .848, .366 + .079 * pass]
      pitch = .11 + .092 * keying
      yaw = -.13
      grip = .34 * pose.trade
    } else if (punch) {
      const reach = d < 0 ? strike : 0
      elbow = [.297, .95 + .068 * reach, .365]
      palm = [.169, 1.115, .368 + .37 * reach]
      pitch = -.18
      yaw = -.26
      grip = 1
    } else if (point && d < 0 || arms) {
      const recoil = a === 'shoot' ? max(0, 1 - age * 5) : 0
      elbow = [.319, arms ? .98 : .93, .326]
      if (a === 'reload') {
        const insert = ease(age / .507)
        palm = d < 0 ? [.068, 1.067, .464] : [.217 - .178 * insert, .76 + .213 * insert, .387 + .077 * insert]
      } else palm = [arms ? .049 : .224, 1.118 + recoil * .09, .577 - recoil * .064]
      pitch = -.1
      yaw = -.054
      grip = arms ? .93 : .86
    } else if (a==='fish') {
      const pull=sin(age*1.35)*.5+.5
      elbow=[.353,.806,.29]
      palm=[d<0?.11:.047,.864+pull*.19,.524]
      pitch=-.49
      yaw=-.89
      grip=.78
    } else if (laugh || a === 'belly' || a === 'cross' || a === 'sit' || register || trade) {
      const cross = a === 'cross'
      elbow = [.402, cross ? .882 : .725, .263]
      palm = cross ? [-.097, .919 + d * .055, .354] :
        [.19, .702 + .043 * sin(t * 4 + d), .423 * pose.belly]
      pitch = cross ? -.14 : .176
      yaw = -1.34
    } else if (a === 'cover' || a === 'hurt') {
      elbow = [.373, .943, .304]
      palm = [.228, 1.34, .148]
      pitch = -1.28
    } else if (a === 'stretch' || a === 'cheer') {
      const stretch = a === 'stretch', reach = stretch ? ease(age / .62) : .5 + .5 * sin(t * 13 + d)
      elbow = [.427 + .06 * (1-reach), 1.076 + .14 * reach, .04]
      palm = [.422 + .102 * (1-reach), 1.266 + .167 * reach, stretch ? -.019 : .176]
      pitch = -1.46
      yaw = .24
    } else if (scared || a === 'exit' || a === 'wave' && d > 0 || a === 'jump' || angry) {
      elbow = [.471, 1.047, .105]
      palm = surprise ? [.464, 1.159, .279] : [.507 + .083 * sin(t * 10), 1.316 + .031 * sin(t * 13), .189]
      pitch = -1.31
      yaw = .17
      if (angry) grip = 1
    } else if (fast || jog) {
      palm = [.404, .88 - step * .11, .266 - step * .21]
      pitch = -.32
    } else if (fall) {
      elbow = [.49, .791, -.12]
      palm = [.589, .595, -.247]
    }
    elbow[0] *= d
    palm[0] *= d
    if (s.hitPart === 'arm' && (!seated || passenger) && !(balance&&d<0) && d * sin(impact) <= 0) {
      elbow[0] += d * .073 * hit
      palm[1] += .133 * hit
      palm[2] -= .14 * hit
    }
    if(s.tumble&&!seated){
      const k=s.tumble,phase=s.tumblePhase||0,lag=sin(phase-.6*d)
      palm[0]+=d*k*(.16+.081*lag)
      palm[1]+=k*(.18+.16*lag)
      elbow[0]+=d*k*.098
      knee[2]+=k*(.085+.061*lag)
      foot[1]+=k*(.148-.071*lag)
      foot[2]-=k*(.19+.082*lag)
    }
    pose.sides.push({ hip, knee, foot, elbow, palm, pitch, yaw: yaw * d, grip,
      ankle: angle+(bike&&!passenger&&d>0?.242*(s.gearPull||0):0), side: d })
  }
  if(!seated&&!fall){
    if(s.form==='egg'){
      // Ballistic hops drive both the mesh and the damage volumes.
      const phase=(t*1.94)%1,arc=4*phase*(1-phase)
      pose.y=arc*(fast?.52:walking?.39:.26)
      pose.tilt=.105*sin(t*6.095)*arc
      pose.lean=.07*sin(2*PI*phase)
      pose.belly=1+.08*(1-arc)**4
    }else if(s.form==='mouse'){
      pose.turn+=.094*sin(t*5.6)
      pose.y+=.039*abs(stride)
      pose.nod+=.048*sin(t*9)
    }
    if(s.hit>0||s.tumble){
      const kick=.092*hit+.14*(s.tumble||0)
      pose.x+=sin(impact)*kick
      pose.z+=cos(impact)*kick
      pose.nod+=hit*.19*cos(impact)
      pose.roll-=hit*.17*sin(impact)
      pose.belly-=hit*.089
      if(s.tumble){
        const k=s.tumble,phase=s.tumblePhase||0
        pose.lean+=.42*k*cos(impact)
        pose.tilt-=.46*k*sin(impact)
        pose.nod-=k*.24*sin(phase-.48)
        pose.y-=.114*k
      }
    }
  }
  return pose
}

function rotate([x, y, z], pitch, tilt, yaw = 0) {
  const r = x * cos(yaw) + z * sin(yaw), f = z * cos(yaw) - x * sin(yaw)
  const u = r * sin(tilt) + y * cos(tilt)
  return [r * cos(tilt) - y * sin(tilt), u * cos(pitch) - f * sin(pitch), u * sin(pitch) + f * cos(pitch)]
}

function toTorso(p, [x,y,z]) {
  const v = rotate([x-p.x, y-.66-p.y, z-p.z], -p.lean, 0)
  const local = rotate(v, 0, -p.tilt)
  local[1] += .66
  return local
}

export function torsoPoint(p, [x, y, z], head = false) {
  if (head) {
    const r = rotate([x, y - 1.083, z], p.nod, p.roll, p.turn)
    x = r[0]
    y = r[1] + 1.083
    z = r[2]
  }
  const [xx, yy, zz] = rotate([x, y - .66, z], p.lean, p.tilt)
  return [xx + p.x, yy + .66 + p.y, zz + p.z]
}

// The belly skin weight on the milk-frog rig tapers to zero at .966 m.
// Split the first surface hit in the original pear profile, not by height
// above the road. A crouch, slouch or a rolled car moves this plane too.
export function frogTorsoRegion(state,p,x,y,z) {
  const build = frogBuild(state)
  if (build) {
    x /= build[0]
    y /= build[1]
    z /= build[0]
  }
  const h = (y-.66-p.y)*cos(p.lean) + (z-p.z)*sin(p.lean)
  return .66 + h*cos(p.tilt) - (x-p.x)*sin(p.tilt) >= .966 ? 'chest' : 'body'
}

// Unaimed melee reaches the near face of the abdomen. Pointing at its
// centre from eye height would cut through the upper chest at close range.
export function frogBelly(state) {
  const p=frogPose(state), build=frogBuild(state)
  const [x,y,z]=torsoPoint(p,[0,.689,.042*p.belly])
  const w=build?.[0]??1, h=build?.[1]??1, yaw=state.yaw||0
  return {
    x:state.x+w*(x*cos(yaw)+z*sin(yaw)),
    y:state.y+h*y,
    z:state.z+w*(z*cos(yaw)-x*sin(yaw)),
    radius:.409*w
  }
}

export function frogParts(state,p = frogPose(state)) {
  const parts = []
  function add(part, [x, y, z], rx, ry, rz) { parts.push({ x, y, z, rx, ry, rz, part }) }
  add('head', torsoPoint(p, [0, 1.313, .05], true), .222, .239, .224)
  if(state.form==='mouse')for(const d of [-1,1])
    add('head',torsoPoint(p,[d*.286,1.483,-.014],true),.205,.217,.081)
  if(state.form==='egg'){
    add('body',torsoPoint(p,[0,.405,.04]),.41,.368,.37)
    add('body',torsoPoint(p,[0,.905,.035]),.399,.352,.358)
  }
  if (state.role === 'rider') add('head', torsoPoint(p,[0,1.433,-.026],true),.247,.202,.25)
  if (['driver','clerk','cop','swat'].includes(state.role)||state.vehicle&&lowSeat(state.kind)&&
      ['firefighter','medic','engineer','pilot','sailor','cabDriver','busDriver'].includes(state.job)) {
    add('head', torsoPoint(p,[0,1.519,.041],true),.203,.071,.195)
    add('head', torsoPoint(p,[0,1.475,.198],true),.17,.023,.144)
  }
  add('body', torsoPoint(p, [0, .995, .016]), .31, .304, .299)
  const belly = .397 * p.belly
  add('body', torsoPoint(p, [0, .689, .042 * p.belly]), .422,
    Math.hypot(.394 * cos(p.lean), belly * sin(p.lean)), Math.hypot(.394 * sin(p.lean), belly * cos(p.lean)))
  for (const side of p.sides) {
    const { hip, knee, foot, elbow, palm, side: d, pitch, yaw, ankle } = side
    add('head', torsoPoint(p, [d * .112, 1.399, .236], true), .054, .056, .039)
    if(state.form==='egg')continue
    add('leg', hip.map((v, i) => mix(v, knee[i], .56)), .123, .149, .145)
    add('leg', knee, .109, .11, .109)
    add('leg', knee.map((v, i) => mix(v, foot[i], .43)), .079, .123, .099)
    const shoe = (y,z) => rotate([0,y,z], ankle, 0, d * .135).map((v,i) => foot[i]+v)
    add('leg', shoe(0,.038), .086, .046 + .09 * abs(sin(ankle)), .135 - .09 * sin(ankle) ** 2)
    add('leg', shoe(-.013,.137), .078, .033 + .025 * abs(sin(ankle)), .058)
    const shoulder = [d * .282, .959, .039]
    // The rounded shoulder ends 79 mm above the first arm joint. Centre
    // the cap just inside the sleeve so it cannot mask exposed upper chest.
    add('arm', torsoPoint(p, shoulder.map((v,i)=>mix(v,elbow[i],.03))), .102, .089, .094)
    add('arm', torsoPoint(p, shoulder.map((v,i) => mix(v, elbow[i], .48))), .106, .11, .106)
    add('arm', torsoPoint(p, elbow), .103, .113, .11)
    add('arm', torsoPoint(p, elbow.map((v, i) => mix(v, palm[i], .54))), .092, .099, .092)
    const hand = (x,z) => {
      const offset = rotate([x, -z * sin(pitch), z * cos(pitch)], 0, 0, yaw)
      return torsoPoint(p, palm.map((v, i) => v + offset[i]))
    }
    add('arm', hand(0,.039), .086, .089, .086)
    if (p.point && d < 0) add('arm', hand(.038,.158), .033, .038, .063)
  }
  const build = frogBuild(state)
  if (build) for (const b of parts) {
    b.x *= build[0]
    b.y *= build[1]
    b.z *= build[0]
    b.rx *= build[0]
    b.ry *= build[1]
    b.rz *= build[0]
  }
  return parts
}
