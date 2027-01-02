import {overPad} from './carrier-pad.js'
import {poolAt} from './exploration.js'
import {viaductY,spurs,spurY} from './frontier.js'
import {bridgeY,expressY,riverZ} from './world-regions.js'
import {projection} from './sky-collision.js'
import {trailerBody} from './utility-kinematics.js'
import {jumpCommand} from './roadside.js'
import {inStuntPark} from './stunts.js'
import {buildPowertrain,traction,shift,articulation} from './powertrain.js'
import { aircraftSections,roadSpecs as vehicleStats, craftSpecs as craftStats, vehiclePerformance } from './rules.js'
import { bounds, nearbyWalls, flyoverX, bridgeHeight, ground } from './map.js'

const { abs, atan2, cos, hypot, max, min, sign, sin, tanh } = Math
const clamp = (n, lo, hi) => max(lo, min(hi, n))
const approach = (a, b, amount) => a + clamp(b - a, -amount, amount)

// Game tuning: mass (kg), wheelbase (m), static front load fraction,
// centre of mass height (m), peak lateral acceleration (m/s²).
const setup = {
  bike: [235, 1.56, .47, .62, 11.2], sedan: [1490, 2.95, .56, .56, 10.4],
  taxi: [1580, 2.98, .57, .57, 10.2], patrol: [1760, 3.02, .55, .6, 11.2],
  suv: [2230, 3.14, .54, .83, 9.5], sport: [1370, 2.81, .49, .46, 15.2],
  apex: [1410, 2.95, .43, .41, 16.9], gt: [1810, 3.14, .53, .49, 16],
  rally: [1280, 2.857, .55, .57, 19.1], nova: [1990, 3.07, .48, .46, 18.4],
  viper: [1450, 3.035, .46, .42, 18.3]
}
for(const [kind,s] of Object.entries(vehicleStats)){
  if(setup[kind])continue
  const base=s.axles[0][2]-s.axles[1][2]
  const grip={salvo:17,mammoth:31.5,fang:16.9,gt1:21.8,f1:24.3,motogp:17,superbike:15,naked:13,cruiser:10,dirtbike:11,dragster:14.3,hovercar:7.3,buggy:13}
  setup[kind]=[s.mass,base,s.bike?.51:kind==='semi'?.62:kind==='dragster'?.31:s.performance?.43:.55,
    s.bike?.66:s.performance?.32:s.roof*.34,grip[kind]??(s.tracks?12:s.mass>5000?8.4:10)]
}
export const chassis = {}
for (const [kind, [mass, base, front, height, grip]] of Object.entries(setup)) {
  const { w, d } = vehicleStats[kind]
  // The turret sits above the ring. The power pack, transmission and
  // running gear sit low, unlike the raised bodies of cargo trucks.
  const cg={tank:.82,apc:.91,military:.79,armored:.92}[kind]??height
  const c = chassis[kind] = { ...buildPowertrain(kind,vehicleStats[kind]), mass, base, front, height:cg, grip, inertia: mass * (w*w + d*d) / 12 }
  // Rack response, torque rise time, coast drag and gear engagement time.
  const bike = kind === 'bike'||vehicleStats[kind].bike, electric = c.ev
  const race=vehicleStats[kind].performance,heavy=c.mass>5000
  c.rack = kind==='mammoth'?9.25:kind==='f1'?8.08:kind==='rally'?7.85:kind==='gt1'?7.84:bike ? 8.55 : race ? 7.12 : clamp(21.5/c.base,4.15,7.4)
  c.lock = kind==='mammoth'?1.23:bike ? 1.22 : kind==='bus' ? 2.1 : kind==='dragster' ? 2.55 : kind==='rally'?1.48:kind==='f1'?1.42:kind==='gt1'?1.41:
    heavy ? 1.88 : race ? 1.36 : clamp(.55+.37*c.base,1.43,1.85)
  // Reserve tyre force for sustained bends. A short lane correction stays
  // close to the centre of the rack and never reaches this regime.
  c.bend = kind==='dragster'?.62:kind==='hovercar'?.52:bike?.24:heavy?.44:race?.21:kind==='suv'?.28:.32
  c.corner = bike ? 1.52 : heavy ? 1.33 : race ? 1.26 : 1.39
  // Integrating mean torque over each step needs a shorter sports ramp
  // than sampling at the end to preserve the original launch pace.
  c.rise = kind==='salvo' ? .044 : electric ? .079 : bike ? .078 : vehicleStats[kind].performance ? .093 : min(.148, .116 * c.mass / 1490)
  c.coast = electric ? 1.42 : bike ? 1.19 : .86 + .14 * 1490 / c.mass
  c.shift = kind==='salvo' ? .054 : electric ? .083 : bike ? .1 : vehicleStats[kind].performance ? .117 : .142
  c.springRate = race ? 18 : bike ? 16 : heavy ? 10.4 : 13
  c.damping = race ? .78 : bike ? .73 : heavy ? .64 : .69
  c.pitchGain = (race?.0031:heavy?.0045:.0041)*clamp(c.height/base*5.6,.74,1.4)
  c.rollGain = (race?.0019:heavy?.0045:.0034)*clamp(c.height/w*3,.7,1.5)
}

export function resetDrive(v) {
  v.speed = v.spin = v.lateral = v.steer = v.accel = v.braking = v.slip = 0
  v.handbrake=false
  delete v.dive;delete v.sway
  v.diveRate=v.swayRate=0
  v.power = v.shiftDelay = 0
  v.gearIndex=1;v.shiftTime=0;v.motorRpm=0
}

// Sustained steering gets extra rack travel and lateral tyre reserve.
const raceAssist={fang:.71,sport:.62,apex:.66,gt:.64,rally:.69,nova:.74,viper:.4,f1:.62,gt1:.66,dragster:.76}
const speedBlend=s=>clamp((s-14)/13,0,1)
// Read-only counterpart of the straight-line governor used by the dash.
export function roadCeiling(v,sprint){
  const s=vehiclePerformance(v)
  const fast=steeringSpeed(v.kind==='bike'||s.bike,abs(v.speed))
  const reserve=sprint?.3*clamp(traction(v,chassis[v.kind]),.25,1):0
  const boost=reserve*(1-(.38+.24*fast)*abs(v.steer||0))
  return s.speed*(1+.084*(v.kind==='f1'?v.deploy||0:0))*(1+.23*boost)
}
const steeringSpeed = (bike, speed) => clamp((speed - (bike ? 8 : 13)) / (bike ? 16 : 32), 0, 1)

// Integrate sprung mass separately from wheel contact and the world root.
// This also runs at rest so the body settles without moving the tyres.
function suspensionLoad(v,c,h,bike,oldSpeed,oldSide){
  if(v.kind==='hovercar')return
  const w=c.springRate,d=2*c.damping*w
  const ax=(v.speed-oldSpeed)/h-v.lateral*v.spin
  const ay=(v.lateral-oldSide)/h+v.speed*v.spin
  const pitch=clamp(-ax*c.pitchGain,-.054,.075)
  const bank=bike?clamp(-v.spin*v.speed*(v.kind==='bike'?.029:.044),v.kind==='cruiser'?-.44:v.kind==='bike'?-.38:-.91,v.kind==='cruiser'?.44:v.kind==='bike'?.38:.91):
    clamp(ay*c.rollGain+(v._?.bank||0)*.52,-.075,.075)
  const x=v.dive||0,y=v.sway||0
  v.diveRate=(v.diveRate||0)+h*(w*w*(pitch-x)-d*(v.diveRate||0))
  v.swayRate=(v.swayRate||0)+h*(w*w*(bank-y)-(bike?1.8*w:d)*(v.swayRate||0))
  v.dive=x+h*v.diveRate
  v.sway=y+h*v.swayRate
  if(!pitch&&abs(v.dive)<1e-5&&abs(v.diveRate)<1e-4)v.dive=v.diveRate=0
  if(!bank&&abs(v.sway)<1e-5&&abs(v.swayRate)<1e-4)v.sway=v.swayRate=0
}

// The front tyre mesh and the contact patch take the same wheel angle.
export function steeringAngle(kind, steer, speed, turn) {
  const bike = kind === 'bike'||vehicleStats[kind].bike, fast = steeringSpeed(bike, abs(speed))
  const ratio = (.75 + .25 * abs(steer)) * (1 - fast * (bike ? .36 : .29))
  // Extra lock in alleys. Leave a smaller range at motorway speed so
  // a tap changes lane progressively instead of snapping to full lock.
  const fraction=clamp((abs(speed)-5)/16,0,1)
  const lowSpeedLock = 1+(chassis[kind].lock-1)*(1-fraction*fraction*(3-2*fraction))
  const rack=min(bike?.65:.935,turn*.285*lowSpeedLock*(1+chassis[kind].bend*clamp((abs(speed)-3)/6,0,1)*(1-fast))/(1+abs(speed)*.038))
  const assist=(raceAssist[kind]||0)*speedBlend(abs(speed))*abs(steer)**2
  return steer*ratio*rack*(1-.14*fast)*(1+assist*(kind==='dragster'?.84:.48))
}

// Resolve tyre braking at each patch. Integrate angular momentum in
// rad/s and limit the longitudinal reaction by normal load and friction.
export function brakeAssist(kind,s,speed,hand,turn){
  // Pressure rises progressively above manoeuvring speed. Preserve a
  // deliberate turn-in on the parking brake, even on a very fast car.
  const heavy=s.tracks||s.noTyres||['semi','bus','firetruck','mammoth','excavator','salvo','armored','apc','tractor'].includes(kind)
  const gain=heavy?.144:s.bike||kind==='bike'?.185:s.performance?.286:kind==='patrol'?.274:kind==='suv'||kind==='buggy'?.224:.245
  const t=clamp((speed-4)/24,0,1)
  // Keep the short, narrow city bike's established handbrake travel
  // during low-speed manoeuvres. Blend in the extra pressure on exit.
  const ramp=kind==='bike'&&hand?clamp((speed-12)/6,0,1):
    kind==='spider'||kind==='dragster'?clamp((speed-8)/9,0,1):1
  return 1+gain*ramp*(.69+.31*t*(2-t))*(hand?1-.84*turn:1-(s.bike||kind==='bike'?.98:.46)*turn)
}
export function wheelBrakes(v,s,mass,brake,h,hand){
  const patches=v._?.patches
  if(!patches?.length)return brake
  let sum=0,weight=0
  for(const p of patches)weight+=p.load
  if(!weight)return 0
  for(let i=0;i<patches.length;i++){
    const p=patches[i],r=s.axles[i][1]*(.79+.21*p.pressure)
    const inertia=max(.12,.022*mass*r*r/patches.length)
    const road=(v.speed-(v.spin||0)*s.axles[i][0])/r
    const target=hand&&s.axles[i][2]<0?0:road
    const demand=mass*brake*p.load/weight
    const limit=mass*p.brake*brake/max(.01,v._.grip)/weight
    const force=min(limit,demand*1.3)
    p.torque=force*r
    const omega=p.omega??road
    const follow=(target-omega)*min(1,h*64)*p.contact
    const free=omega+follow
    p.omega=free-sign(free)*min(abs(free)*(hand?1:.14),p.torque*h/inertia)
    p.locked=abs(road)>2&&abs(p.omega)<.07*abs(road)
    sum+=force
  }
  return sum/mass
}

// +Z forward, -X screen right when looking along the vehicle's heading. Front wheel velocity
// includes yaw about the centre of mass, as does the rear in the opposite sense.
export function drive(v, input, dt) {
  if (!(dt > 0)) return
  if(v.hp===0)return resetDrive(v)
  if(v.lift>0&&inStuntPark(v.x,v.z)){
    // Neither the tyres nor the brakes have traction over the jumps.
    // Preserve the horizontal velocity as the chassis continues to yaw.
    const yaw=(v.spin||0)*dt,c=cos(yaw),s=sin(yaw)
    const forward=v.speed,side=v.lateral
    v.yaw=atan2(sin(v.yaw+yaw),cos(v.yaw+yaw))
    v.speed=forward*c+side*s
    v.lateral=side*c-forward*s
    v.accel=v.braking=0
    return
  }
  const s = vehiclePerformance(v), c = chassis[v.kind]
  const wheel = clamp(-(input.x || 0), -1, 1)
  const hand = !!input.brake && !jumpCommand(v,input)
  // Opposing torque below brakes to zero and observes the chassis shift
  // delay. Only simultaneous pedals are a sustained service brake.
  const foot = !hand&&!!input.footBrake
  const throttle = foot||v.seized?0:clamp(input.z || 0, -1, 1)
  v.handbrake=hand
  const a = c.base * (1 - c.front), b = c.base * c.front
  const n = Math.ceil(dt * 120), h = dt / n, old = v.speed
  const bike = v.kind === 'bike'||s.bike
  const health=clamp(v.hp/s.hp,0,1)
  const limp=health<.42?1-.44*(1-health/.42):1
  const accel=s.accel*limp*(1-.64*clamp(((v.tempGauge||0)-48)/52,0,1))*(bike&&throttle>0?1.1:1)
  const mu=v._?.grip||traction(v,c)
  const balance=v._?.grip?clamp(v._.frontBias/(2*mu),-.25,.25):0
  // A held accelerator requests extra drive torque, not a velocity jump.
  // Limit the extra load in a bend and on low-grip surfaces. Normal brakes,
  // gear engagement and tyre slip still act on the same driveline.
  const reserve=input.sprint&&throttle>0&&!hand?.3*throttle*clamp(mu,.25,1):0
  let payload=0
  if(v.seats)for(let i=1;i<v.seats.length;i++)if(v.seats[i])payload+=76
  if(v.kind==='semi'&&!v.mode)payload+=3200+5100*(v.load??1)
  if(v.kind==='firetruck')payload+=2800*(v.water??1)
  if(v.kind==='armored')payload+=1400*(v.load||0)
  const inertia=c.mass/(c.mass+payload)
  // Hydraulic capacity covers the first passenger. Cargo needs a longer stopping distance.
  // Coupled trailers also have brakes on their own axles.
  const brakeReserve=c.mass/(c.mass+max(0,payload-76)*(v.kind==='semi'?.36:1))
  const immersed=(v.kind==='storm'||v.kind==='amphibian')
  const walker=v.kind==='mech'||v.kind==='spider'
  const cornering=raceAssist[v.kind]||0
  const racing=v.kind==='f1'
  const chute=v.kind==='dragster'
  // Both values must survive a snapshot. A replay should continue the
  // torque ramp or gear change instead of engaging from rest at each ack.
  v.power ??= 0
  v.shiftDelay ??= 0
  for (let i = 0; i < n; i++) {
    // A resting contact can leave tiny signed impulse round-off. It is
    // already stationary and should not trigger another brake/shift cycle.
    if (abs(v.speed) < 1e-9) v.speed = 0
    const approachSpeed=v.speed,oldSide=v.lateral,speed=abs(approachSpeed)
    const transmission=shift(v,c,speed,h,hand||foot||throttle<0||v.speed<0)
    const curve=throttle<0?1:transmission
    if(immersed)v.float=(v.float||0)+clamp((v.surface==='water'?1:0)-(v.float||0),-h*1.3,h*1.3)
    const water=v.float||0
    if(c.slick)v.tyreHeat=clamp((v.tyreHeat||0)+h*(.023*speed/25+.16*v.slip-.012-(mu<.75?.063:0)),0,1)
    const thermal=c.slick?.81+.19*(v.tyreHeat||0):1
    const wing=racing?v.deploy||0:0
    const downforce=1+(c.aero+(v.kit&65536?.23:0)+(v.kit&32?.056:0))*(speed/s.speed)**2*(1-.52*wing)
    const bite=mu*thermal*(throttle<0?1:downforce)
    articulation(v,h)
    const steer = wheel
    const fast = steeringSpeed(bike, speed)
    const lock = abs(v.steer)
    const unwind = !steer || v.steer * steer < 0 || abs(steer) < lock
    // A brief tap gives a lane correction. Full lock remains available
    // in a tight junction, and opposite lock unwinds the wheel first.
    const rack = unwind ? 10.2 + 3.4 * lock + fast : c.rack * (.95 + .62 * lock) * (1 - .42 * fast)
    const recovery=hand&&!unwind?1.6:walker&&unwind?1.5:1
    v.steer = approach(v.steer, steer, h * rack * recovery * (walker?1.45:1+.25*cornering*speedBlend(speed)))
    const angle = steeringAngle(v.kind, v.steer, speed, s.turn)
    // Torque reserve follows actual rack travel and grip. Touching A/D
    // must not instantly cut boost while the rack is still centred.
    const boost=reserve*(1-(.38+.24*fast)*abs(v.steer))
    const cs = cos(angle), sn = sin(angle)
    const opposing = foot || throttle * v.speed < 0
    // The front axle contributes to a straight emergency stop. Applying
    // steering with Space progressively releases the rear for a slide.
    const driftInput=cornering&&v.speed>0?abs(wheel)*clamp((speed-4)/6,0,1):0
    const release=.16*driftInput+(bike?.13:v.kind==='viper'?.39:.30)*(.58*abs(wheel)+.42*lock)
    const wheels=!s.tracks&&!bike&&water<.5
    const service=wheels&&(foot||opposing&&throttle<0)&&!hand
    // Maintain front braking while the handbrake releases the rear.
    const force=hand?(wheels?.93-.36*release*min(1,speed/8):
      (s.tracks?.86:bike?.85:.76)-release*min(1,speed/8)):foot?1:abs(throttle)
    const lateralUse=clamp(abs(v.spin*v.speed)/(c.grip*mu*thermal*downforce),0,.88)
    // Allow the outside tyres to turn while ABS meters brake force.
    const budget=Math.sqrt(1-.68*lateralUse*lateralUse)
    const absGain=wheels&&(hand||service)?1.22+.32*clamp(speed/34,0,1):1
    const boostBrake=(opposing&&throttle<0||hand||foot)&&water<.5
      ?brakeAssist(v.kind,s,speed,hand,abs(wheel)):1
    const requestedBrake = boostBrake*s.brake*(bike?1.1:1)*min(1.28,mu*thermal)*brakeReserve*force*budget*(1+.57*(downforce-1))*min(absGain,max(1,(21.5+.6*max(0,speed-8))/s.brake))
    const braking=hand||opposing||foot
    const reaction=wheelBrakes(v,s,c.mass,braking?requestedBrake:0,h,hand)
    const brake=braking?reaction:requestedBrake
    const slope=speed>.1?(v.grade||0)*(v.kind==='mammoth'?5.4:9.81):0
    const retardation=max(0,brake+sign(v.speed)*slope)
    // Complete a stop before engaging reverse, independent of how many
    // substeps happen to fit in the current render or physics frame.
    const available = speed < .05 ? max(0, h - v.shiftDelay) : h
    const shifting = available <= 1e-9 && !!throttle && !hand
    const stop = !hand && opposing && speed <= retardation * h + 1e-9
    v.braking = hand || foot ? 1 : opposing || shifting ? abs(throttle) : 0
    if (stop && !shifting && speed>0) v.shiftDelay = c.shift - max(0, h - speed / retardation)
    else if (hand || speed >= .05) v.shiftDelay = 0
    else v.shiftDelay = max(0, v.shiftDelay - h)
    let longitudinal
    if (hand || shifting || opposing) {
      longitudinal = -sign(v.speed) * min(speed / h, brake)
      v.power = 0
    } else if (throttle) {
      // Low gearing is grip limited at launch. Payload progressively matters
      // as wheel torque drops and the driveline becomes power limited.
      const driveForce=speed<2.4?1:curve*(1-(1-inertia)*min(1,(speed-2.4)*.2))
      // Preserve the flagship’s broad boost plateau after the launch gears.
      const falloff=v.kind==='gt'?.12:v.kind==='apex'||chute?.09:.28
      const power = throttle*accel*driveForce*(1-falloff*(speed/s.speed)**2)*(s.waterSpeed?1:1-.55*water)*(1+boost)
      const prev = v.power * throttle > 0 ? clamp(v.power, -accel, accel*1.3) : 0
      v.power = approach(prev, power, accel * available * (1+1.8*boost) / (wheels&&v.slip>.22&&throttle>0?.065:c.rise))
      longitudinal = (prev + v.power) * .5 * (available / h)
    } else {
      // Closing the throttle removes thrust immediately. Let engine drag
      // build as the driveline unloads instead of instantly snapping to it.
      v.power = approach(v.power, 0, s.accel * h * 7)
      const drag = (v._?.resistance||0)+c.coast * (.78 + .034 * speed + .00155 * speed * speed)
      longitudinal = -sign(v.speed) * min(speed / h, drag * (1 - .7 * min(1, abs(v.power) / s.accel)))
    }
    // Weight transfers to the front wheels under braking. Locking the rear
    // wheels removes most of their lateral grip until the handbrake releases.
    const corner=hand||opposing&&!service||s.tracks?0:abs(v.steer)**2*clamp((speed-2)/5,0,1)*(1-.68*fast)*clamp((24-speed)/8,.08,1)
    if(throttle>0&&!opposing&&!hand){
      const reserve=clamp((speed-4)/(chute||v.kind==='hovercar'?5:7),0,1)*corner
      longitudinal*=1-(chute?.65:v.kind==='hovercar'?.97:.84)*reserve
    }
    const drag=water*(s.waterSpeed?.003:.053)*speed*speed
    if(drag&&speed)longitudinal-=sign(v.speed)*min(speed/h,drag)
    longitudinal-=slope
    // Account for the extra load carried by the driven wheels on launch.
    const demand=abs(longitudinal)/(accel*(1+.72*boost))
    const excess=throttle<0||opposing||hand?0:max(0,demand-mu*thermal*(c.ratio>0&&c.ratio<1?1.15:1.004))
    if(!opposing&&!hand)longitudinal*=max(.28,1-.74*excess)
    if(throttle&&!opposing&&!hand&&!s.tracks&&v.kind!=='hovercar'){
      // Limit engine force at the driven contact patches. When load
      // moves aft, a front-drive car runs out of traction before AWD.
      const balance=clamp(c.front+(v.dive||0)*c.height/(c.pitchGain*9.81*c.base),.24,.79)
      const powered=c.ratio===1?balance:c.ratio===0?1-balance:1
      // The dragster's wide rear slicks supply launch thrust, not extra
      // lateral grip. Unload them progressively during steering and reverse.
      // Give the rear tyre extra purchase on straight launches, tapering
      // it away at full lock so acceleration cannot defeat corner grip.
      const launchGrip=bike&&throttle>0?1+.09*(1-lock):1
      const driveGrip=v.kind==='nova'&&throttle>0?c.grip+(23.5-c.grip)*(1-lock)*clamp((35-speed)/8,0,1):chute&&throttle>0?c.grip+(58-c.grip)*(1-.84*lock):c.grip*launchGrip
      const tractionLimit=driveGrip*mu*thermal*downforce*(.66+.34*powered)*(.97+.54*boost)*budget
      const target=longitudinal+slope
      longitudinal=clamp(target,-tractionLimit,tractionLimit)-slope
    }
    // Torque governor. Releasing boost unloads the motor. Do not delete
    // momentum on a downhill, or replace coasting drag with a speed cap.
    const limit=s.waterSpeed?s.speed+(s.waterSpeed-s.speed)*water:s.speed*(1+.084*wing)*(1+.23*boost)
    if(v.speed>limit&&throttle>0&&!hand&&!opposing){
      v.power=0
      longitudinal=-min((v.speed-limit)/h,3.55,c.coast*(1.4+.026*speed+.0006*speed*speed))-slope
    }
    // Parachute drag acts on the chassis independently of tyre grip.
    // Limit the opening load and taper drag as the car slows.
    if(chute&&v.deploy&&speed)longitudinal-=sign(v.speed)*min(speed/h,v.deploy*min(24,.013*speed*speed))
    const ceiling=max(limit,v.speed-h*min(0,slope))
    if(s.tracks){
      // A skid-steer chassis turns by commanding opposite belt speeds.
      // No tyre aligning torque or steering rack resists a pivot in place.
      const rate=walker?(v.kind==='mech'?5.6:11.8):v.kind==='tank'?2.38:1.73
      // Reverse the turn only when travelling backwards. A/D alone can
      // still pivot in place, and braking from forward speed keeps its sign.
      const direction=v.speed<0||(!v.speed&&throttle<0)?-1:1
      const target=v.kind==='spider'?direction*v.steer*s.turn*(1-.26*fast):hand||foot?0:direction*v.steer*s.turn*1.22*(1-.58*fast)*Math.min(1,mu)
      // Braking the faster track to match the slower one is quicker than
      // building differential speed. Avoid carrying the turn through a lane change.
      const planted=walker?.46+.54*(v._?.support??1):1
      if(walker&&longitudinal*(v.speed||throttle)>0)longitudinal*=planted
      const neutral=abs(v.spin)>abs(target)||v.spin*target<0
      v.spin=approach(v.spin,target*planted,h*rate*(.45+.55*mu)*(neutral?2.45:1))
      if(!walker&&v.hp<s.hp*.42&&v.damage&&speed>.5){
        const left=max(0,(v.damage.left||0)-.32),right=max(0,(v.damage.right||0)-.32)
        if(longitudinal*v.speed>0)longitudinal*=1-(left+right)*.185
        v.spin+=direction*h*(right-left)*min(1,speed/5)*1.45
      }
      const yaw=v.spin*h
      v.yaw+=yaw
      const forward=clamp(v.speed+h*longitudinal,-s.speed*.42,ceiling)
      const side=v.lateral*Math.exp(-h*(6+10*mu))
      v.speed=(stop||shifting||opposing&&forward*v.speed<0)?0:forward*cos(yaw)+side*sin(yaw)
      v.lateral=side*cos(yaw)-forward*sin(yaw)
      v.slip=min(1,abs(v.lateral)*.37+abs(v.spin)*.16)
      suspensionLoad(v,c,h,bike,approachSpeed,oldSide)
      continue
    }
    const transfer=-longitudinal*(c.height-(v.kit&16?.025:0))/(c.base*9.81*downforce)
    const load=clamp(c.front+transfer*(service?.39:opposing||hand?.72:.35),.32,service?.68:.79)
    // Solve cornering in the direction of travel. In reverse the rear
    // leads, so the body follows the requested side from the first turn
    // instead of swinging the nose across it before the tail catches up.
    // A collision can also push an unsteered or abandoned car backwards.
    // Keep its passive tyre response intact.
    const direction=v.speed<0&&(wheel||throttle<0&&v.steer)?-1:1
    const vf = (v.lateral + direction*a*v.spin) * cs - direction*v.speed*sn
    const vr = v.lateral - direction*b*v.spin
    const frontSlip = atan2(vf, max(4, speed))
    const rearSlip = atan2(vr, max(4, speed))
    const push=hand||opposing?0:min(1,demand*abs(v.steer)+excess)
    const rearBias=v.kind==='viper'?.66:v.kind==='gt'?.46:v.kind==='sport'?.073:.21
    const combined=opposing?Math.sqrt(1-(service?.21:.49)*force*force*budget*budget):1
    // Short chassis need less cornering assistance at residential speeds.
    const assist=c.base>4||c.mass>5000?1:clamp((speed-7)/4,0,1)
    const loaded=hand||opposing&&!service||v.speed<0?0:(service?.68:1)*cornering*speedBlend(speed)*abs(v.steer)**2
    const grip=(bike&&!hand?1+.14*fast:1)*(1+loaded)*c.grip*(1+c.bend*corner*assist)*(hand?1+.16*min(1,speed/16):c.corner)*combined
    const frontForce = -c.mass * load * grip * bite * (1+balance) * s.frontGrip * tanh(frontSlip * (8.4+corner*2.4))*
      (1-.21*c.ratio*push*(1-.7*corner)/(1+loaded))
    // With the steering centred, meter rear lock on split-traction
    // surfaces. Release this assist with the first steering input.
    const straightStop=hand&&wheels&&!wheel&&!throttle&&!cornering&&!v.broken
      ?clamp(1-abs(v.steer)*5-abs(v.spin)*.9-abs(v.lateral)*.16,0,1):0
    const rearGrip = s.rearGrip*bite*(1-balance)*(1-.54*rearBias*(1-c.ratio)*push*(v.kit&32768?.67:1))*
      (hand ? 1 - (1-.93*straightStop)*(bike?.83:v.kind==='rally'?.95:.91) * min(1, speed / 7) : 1)
    const rearForce = -c.mass * (1 - load) * grip * tanh(rearSlip * (11.8+2.2*corner)) * rearGrip
    const fx = frontForce * cs
    // The monster truck uses opposite-phase rear steering. Split wheel
    // deflection between the axles to limit tyre scrub in a tight bend.
    const scrub=v.kind==='mammoth'&&!hand?sin(angle*.5):sn
    const forward = v.speed + h * (longitudinal - direction * frontForce * scrub / c.mass)
    const lateral = v.lateral + h * (fx + rearForce) / c.mass
    const split=v._?.grip?v._.split:0
    const pull=clamp(split*(opposing?brake:-longitudinal)*s.w*.38,-1.65,1.65)
    const torque = direction * (fx * a - rearForce * b) + c.mass*pull*min(1,speed/6)
    v.spin = clamp(v.spin + h * torque / c.inertia, -3.2, 3.2)
    const steering = min(1, abs(steer) * 3) * clamp((speed - 2) / 3, 0, 1)
    // A hard stop unloads the rear tyre, especially on the bike. Bleed
    // excess yaw as the body slides, preserving intentional handbrake drift.
    const instability = service ? .52+min(1,abs(v.lateral)/4)*1.6 : opposing ? (foot?1:abs(throttle)) * (2+min(1,abs(v.lateral)/3)*(bike?7:3.5)) : 0
    const damping = 1.05 - .54*corner + instability + (1 - steering) * (3.45 + fast * 3.4) + fast*.86
    v.spin *= Math.exp(-h * (hand && speed > 5 ? .23+straightStop*(damping+2) : damping))
    // A deliberate Space + turn gets a quick initial rotation. Feed
    // back measured tyre slip so holding the key sustains a slide
    // instead of winding the body through a half-turn.
    const slide=cornering&&v.speed>0?clamp((hypot(speed,v.lateral)-2)/6,0,1):0
    if(hand&&slide){
      const angle=atan2(-v.lateral,speed)
      const target=(chute?.34:.48-.055*fast)*steer*clamp((speed-1)/8,0,1)
      const bend=steer*min(1.1,c.grip*mu*.91/speed)
      const desired=clamp((target-angle)*5+bend,-2.45,2.45)
      const response=steer&&steer*angle<0?9:14
      v.spin+=(desired-v.spin)*slide*(1-Math.exp(-h*response))
    }
    // Dampen residual rotation relative to travelling speed. Let the rack
    // stay turned through the neutral pause so reverse takes up smoothly.
    if(wheels&&(hand||service||shifting||throttle<0&&speed<5)){
      const low=clamp(1-speed/6,0,1)
      const desired=clamp(v.speed*Math.tan(angle)/c.base,-1.7,1.7)
      v.spin+=(desired-v.spin)*(1-Math.exp(-h*low*14))
    }
    const exitGrip=wheels&&!hand&&!steer&&throttle>0&&v.slip>.22?clamp((v.slip-.22)*2,0,1):0
    if(exitGrip)v.spin*=Math.exp(-h*exitGrip*6)
    const yaw = h * v.spin
    v.yaw += yaw
    // Recover grip progressively on release, including at full slip.
    const stabilise=hand?slide*(steer?.52+clamp((9-speed)/4,0,2):2.1):
      (1.1+fast*(bike?4.6:3.2)+corner*1.2)*min(1,mu)*clamp(1-v.slip,0,1)+
      slide*clamp((abs(rearSlip)-.1)*3,0,1)*2.5
    const settle=wheels&&(service||hand||shifting)?(service?2.2:0)+clamp(1-speed/7,0,1)*15:0
    v.lateral = (lateral * cos(yaw) - forward * sin(yaw))*Math.exp(-h*(stabilise+settle+exitGrip*7))
    v.speed = clamp(forward * cos(yaw) + lateral * sin(yaw), -min(s.speed * .42, 12), ceiling)
    if(poolAt(v.x,v.z)){
      v.speed=clamp(v.speed,-4,6)
      v.lateral*=Math.exp(-5*h)
    }
    const slip = max(excess,abs(rearSlip) * 2.2, abs(frontSlip) * .65, hand ? .55 : 0)
    v.slip = approach(v.slip, min(1, slip) * min(1, hypot(speed, v.lateral) / 6), h * 6)
    // On a slide yaw can rotate lateral momentum across zero before
    // the nominal braking distance. Count that as the same single stop.
    if (stop || shifting || (hand && (abs(v.speed) < .05 || wheels&&approachSpeed*v.speed<=0)) || (foot && approachSpeed*v.speed<=0)) v.speed = 0
    else if (opposing && !foot && !hand && throttle * v.speed >= 0) {
      v.shiftDelay = c.shift - h * abs(v.speed) / (speed + abs(v.speed))
      v.speed = 0
    } else if (speed === 0 && throttle * v.speed < 0) v.speed = 0
    suspensionLoad(v,c,h,bike,approachSpeed,oldSide)
  }
  v.yaw = atan2(sin(v.yaw), cos(v.yaw))
  if ((!throttle&&!foot || hand || v.shiftDelay > 0) && abs(v.speed) < .03 && abs(v.lateral) < .05 && abs(v.spin) < .03) {
    v.speed = v.lateral = v.spin = v.slip = 0
  }
  v.accel = (v.speed - old) / dt
}

// Integrate the mean longitudinal speed on both timelines. Using the
// end speed as the average loses half a tick of travel at the server and
// a different fraction of a tick on 24/60/120 Hz displays during a stop.
export function velocity(v,dt=0) {
  const c = cos(v.yaw), s = sin(v.yaw)
  const forward=v.speed-(v.accel||0)*dt*.5
  return { x: s * forward + c * v.lateral, z: c * forward - s * v.lateral }
}

// Bound the speed away from a static surface. Change only the normal
// component so a glancing strike still carries the vehicle along the wall.
export function rebound(v,nx,nz,incoming,lever=0){
  const s=sin(v.yaw),c=cos(v.yaw)
  const forward=nx*s+nz*c,side=nx*c-nz*s
  const out=v.speed*forward+v.lateral*side
  const speed=incoming??-out
  if(speed<=0)return 0
  // Soften successive low-speed taps under held throttle to avoid a bounce loop.
  const spring=.18+.27*clamp((speed-10)/6,0,1)
  const exit=speed<.45?0:min(7.65,speed*spring)/(1+.35*abs(lever))
  const change=max(0,exit-out)
  v.speed+=change*forward
  v.lateral+=change*side
  return speed
}

// The carrier's spun hull has no square corners. Resolve the nearest
// point on the other body's local rectangle, including rounded poles.
function discContact(disc,box,shape,yaw){
  const x=disc.x-box.x,z=disc.z-box.z,c=cos(yaw),s=sin(yaw)
  let u=x*c-z*s,w=x*s+z*c
  const circle=box.round||box.kind==='hive'
  const a=circle?0:shape.w/2,b=circle?0:shape.d/2
  const dx=u-clamp(u,-a,a),dz=w-clamp(w,-b,b)
  const distance=hypot(dx,dz)
  // Measured rim at y=2.6–3.4 m, narrower crown above the shoulder.
  const bottom=(box.base??box.y??disc.y)-disc.y
  const radius=bottom>5.5?5.25:bottom>4.1?max(8.5,13.8-(bottom-4.1)*4.5):15
  let depth=radius+(circle?shape.w/2:0)-distance
  if(depth<=0)return null
  if(distance>1e-9){u=dx/distance;w=dz/distance}
  else if(a-abs(u)<b-abs(w)){depth+=a-abs(u);u=sign(u)||1;w=0}
  else{depth+=b-abs(w);w=sign(w)||1;u=0}
  let nx=u*c+w*s,nz=w*c-u*s
  if(box.cuts)for(const edge of box.cuts){
    const gap=edge.k+radius-disc.x*edge.nx-disc.z*edge.nz
    if(gap<=0)return null
    if(gap<depth){depth=gap;nx=edge.nx;nz=edge.nz}
  }
  return {nx,nz,depth,arm:0,otherArm:z*nx-x*nz}
}

// Minimum translation axis of the two rectangular footprints. The interval
// shared along the tangent gives a contact arm for off-centre impacts.
function sectionAt(v,p){
  const s=sin(v.yaw),c=cos(v.yaw)
  return {x:v.x+c*p.x+s*p.z,z:v.z+c*p.z-s*p.x,yaw:v.yaw,y:v.y+p.base,
    base:v.y+p.base,h:p.h,section:p}
}
function overlap(v,b,shape,yaw,previous){
  const coarse=boxOverlap(v,b,shape,yaw,previous)
  if(!coarse)return null
  const first=aircraftSections(v),second=aircraftSections(b)
  if(!first&&!second)return coarse
  let best=null
  for(const a of first??[null]){
    const body=a?sectionAt(v,a):v
    for(const part of second??[null]){
      const other=part?sectionAt(b,part):b
      const floor=other.base??other.y,top=floor+(other.h??shape.height)
      if(body.y>=top||body.y+(body.h??footprint(v).height)<=floor)continue
      const contact=boxOverlap(body,other,part??shape,yaw,previous&&a?sectionAt(previous,a):previous)
      if(contact&&(!best||contact.depth>best.depth))best=contact
    }
  }
  return best
}
function boxOverlap(v, b, shape, yaw, previous) {
  if(v.kind==='hive'||b.kind==='hive'){
    const reverse=v.kind!=='hive'
    const hit=reverse?discContact(b,v,footprint(v),v.yaw):discContact(v,b,shape,yaw)
    if(!hit)return null
    if(reverse){
      hit.nx*=-1;hit.nz*=-1;hit.arm=hit.otherArm;hit.otherArm=0
    }
    // A previously intersecting craft may retreat or rise clear, but
    // cannot enter a second obstruction or move deeper into the first.
    if(previous){
      const outward=(v.x-previous.x)*hit.nx+(v.z-previous.z)*hit.nz
      const base=b.base??b.y??0,top=base+(b.h??shape.height??Infinity)
      const alreadyAlongside=previous.y>=base&&previous.y<top
      if((outward>1e-8&&(!Number.isFinite(previous.y)||v.y===previous.y||alreadyAlongside))||
        !reverse&&alreadyAlongside&&v.y>previous.y&&outward>=-1e-8)return null
    }
    return hit
  }
  const x = v.x - b.x, z = v.z - b.z
  const s = footprint(v), c = cos(v.yaw), t = sin(v.yaw), u = cos(yaw), r = sin(yaw)
  const a = abs(c*u + t*r), d = abs(c*r - t*u)
  const right = x*c - z*t, forward = x*t + z*c, across = x*u - z*r, along = x*r + z*u
  // For a round trunk the closest feature of the *rotated* vehicle
  // may be a corner. A square enclosing the cylinder invents two walls
  // on a diagonal scrape, in particular on the east flyover approach.
  if(b.round){
    const u=right-clamp(right,-s.w/2,s.w/2),v=forward-clamp(forward,-s.d/2,s.d/2)
    const gap=hypot(u,v),depth=shape.w/2-gap
    if(depth<=0)return null
    if(gap>1e-9){
      const nx=(u*c+v*t)/gap,nz=(v*c-u*t)/gap
      return {nx,nz,depth,arm:x*nz-z*nx,otherArm:0}
    }
  }
  const p = s.w/2 + (b.cuts?projection(b,c,-t):(a*shape.w + d*shape.d)/2) - abs(right)
  const q = s.d/2 + (b.cuts?projection(b,t,c):(d*shape.w + a*shape.d)/2) - abs(forward)
  const j = (shape.w + a*s.w + d*s.d)/2 - abs(across)
  const k = (shape.d + d*s.w + a*s.d)/2 - abs(along)
  let depth = min(p, q, j, k)
  if (depth <= 0) return null
  // The shortest push-out can be sideways after the nose clips a narrow post.
  // On a sweep, take the last separating plane crossed by the moving car.
  const dx = previous ? previous.x - v.x : 0, dz = previous ? previous.z - v.z : 0
  let nx, nz, elapsed = Infinity
  function plane(penetration, x, z, offset) {
    const side = sign(offset) || 1
    const travel = (dx*x + dz*z) * side
    const time = travel > 0 ? penetration / travel : Infinity
    if (time <= 1.000001 ? time < elapsed : elapsed === Infinity && penetration === depth) {
      if (time <= 1.000001) elapsed = time
      depth = penetration
      nx = x * side
      nz = z * side
    }
  }
  plane(p, c, -t, right)
  plane(q, t, c, forward)
  plane(j, u, -r, across)
  plane(k, r, u, along)
  if(b.cuts)for(const cut of b.cuts){
    const {nx:a,nz:f}=cut
    const radius=(abs(a*c-f*t)*s.w+abs(a*t+f*c)*s.d)/2
    const delta=cut.k+radius-v.x*a-v.z*f
    if(delta<=0)return null
    depth=min(depth,delta)
    plane(delta,a,f,1)
  }
  const halfA = (abs(nx*t + nz*c)*s.w + abs(nx*c - nz*t)*s.d)/2
  const halfB = (abs(nx*r + nz*u)*shape.w + abs(nx*u - nz*r)*shape.d)/2
  const separation = x*nz - z*nx
  const arm = (max(-halfA, separation-halfB) + min(halfA, separation+halfB))/2
  return { nx, nz, depth, arm, otherArm: arm - separation }
}

function footprint(v){
  if(v.section)return v.section
  const s=vehicleStats[v.kind]??craftStats[v.kind]
  if(v.trailer)return s.trailer
  return s.span&&v.deploy?{...s,w:s.w+(s.span-s.w)*v.deploy}:s
}
export function carsTouch(a, b, previous) {
  if(b.kind==='semi'&&!b.trailer){
    const box=trailerBody(b)
    if(box){
      const hit=carsTouch(a,box,previous)
      if(hit)return {...hit,trailer:true}
    }
  }
  if (abs(a.x - b.x) > 38 || abs(a.z - b.z) > 38) return null
  const sa=craftStats[a.kind]??vehicleStats[a.kind],sb=craftStats[b.kind]??vehicleStats[b.kind]
  if(a.y+sa.height<=b.y||b.y+sb.height<=a.y)return null
  if(a.kind==='skyfort'&&overPad(b,a,sb)||b.kind==='skyfort'&&overPad(a,b,sa))return null
  return overlap(a, b, footprint(b), b.yaw, previous)
}

// Clip a sloped approach at cab height. Only the part with insufficient
// headroom can obstruct a lower road. A car driving up the ramp already
// follows its deck height. Test against the actual rotated footprint.
function approachHit(v,stats,previous,rx,rz){
  const {x,y,z}=v
  if(y>7.8)return
  if(x>1130-rx&&x<1270+rx)for(const s of spurs){
    if(abs(x-s.x)>7+rx||s.side*z<11-rz||s.side*z>96+rz||y>=spurY(z)-.24)continue
    const span=min(85,(y+stats.height+.91)*85/8)
    if(span<=0)return
    const b={x:s.x,z:s.side*(96-span/2),w:14,d:span}
    return overlap(v,b,b,0,previous)
  }
  if(abs(z)<11+rz&&x>=960-rx&&x<=1440+rx&&y<viaductY(x)-.24){
    const span=min(96,(y+stats.height+.91)*12)
    if(span<=0||x>1056+rx&&x<1344-rx)return
    const b={x:x<1200?960+span/2:1440-span/2,z:0,w:span,d:22}
    return overlap(v,b,b,0,previous)
  }
  if(x>=-336-rx&&x<=rx&&y<bridgeY(x)-.24){
    for(const k of riverZ)if(abs(z-k)<9+rz){
      const top=y+stats.height+.76,span=min(60,top/.22)
      if(span<=0||x>-264+rx&&x< -72-rx)return
      const b={x:x< -168?-324+span/2:-12-span/2,z:k,w:span,d:18}
      return overlap(v,b,b,0,previous)
    }
  }
  if(abs(x+448)<10+rx&&abs(z)>681-rz&&y<expressY(z)-.24){
    const span=min(87,(y+stats.height+.91)*87/8)
    if(span<=0)return
    const b={x:-448,z:sign(z)*(768-span/2),w:20,d:span}
    return overlap(v,b,b,0,previous)
  }
}

export function blockedByWall(v, stats, previous, limits = bounds, changes) {
  const c = abs(cos(v.yaw)), s = abs(sin(v.yaw))
  const rx = v.kind==='hive'?15:(stats.w*c + stats.d*s)/2, rz = v.kind==='hive'?15:(stats.w*s + stats.d*c)/2
  if (v.x - rx < limits.minX) return { nx: 1, nz: 0, depth: limits.minX - v.x + rx }
  const east=limits.maxX
  if (v.x + rx > east) return { nx: -1, nz: 0, depth: v.x + rx - east }
  if (v.z - rz < limits.minZ) return { nx: 0, nz: 1, depth: limits.minZ - v.z + rz }
  if (v.z + rz > limits.maxZ) return { nx: 0, nz: -1, depth: v.z + rz - limits.maxZ }
  const slab=approachHit(v,stats,previous,rx,rz)
  if(slab)return slab
  // A high cab may touch the pole, control box and countdown panel
  // together. Resolve their outermost face in a single substep.
  let signal
  for (const b of nearbyWalls(v.x, v.z, max(rx, rz))) {
    if(b.signal&&(changes?.has(b.signal)||v._?.fallen?.has(b.signal)))continue
    if (v.y >= b.base + b.h - .01 || v.y + stats.height <= b.base || b.style==='deck'&&v.y>b.base) continue
    if (abs(v.x - b.x) >= rx + b.w/2 || abs(v.z - b.z) >= rz + b.d/2) continue
    // The front axle reaches the slab before the chassis centre crests
    // the 1:5 ramps. Keep all piers and the soffit solid for the lower road.
    // The bridge centre slab starts at the upper lip of both 22% grades.
    // Classify the road layer at the chassis centre, not under the bumper.
    // A truck below the same span must still hit the underside.
    if(b.style==='deck'&&b.x===-168&&b.w===192&&riverZ.includes(b.z)&&
       abs(v.z-b.z)<=9&&v.y>=bridgeY(v.x)-.24)continue
    // On the 1:7 car park approach the back of a long roof passes
    // under the lintel while the front axle is still well up the incline.
    // Test vertical clearance at the slab edge, retaining the full roof.
    if(b.style==='deck'&&b.base<0&&v.y<0&&v.z>b.z+b.d/2){
      const edge=b.z+b.d/2
      const floor=ground(v.x,edge,v.y)
      const slope=(v.y-floor)/(v.z-edge)
      if(floor<0&&abs(slope)<.18&&floor+stats.height*hypot(1,slope)<=b.base)continue
    }
    if(b.viaduct&&v.y>0&&abs(v.x-flyoverX)<5.7&&v.y>=bridgeHeight(v.z)-.18)continue
    const hit = overlap(v, b, b, 0, previous)
    if(!hit)continue
    if(!b.signal){
      if(!b.viaduct&&b.h>=2.8&&Math.max(b.w,b.d)>=4)hit.building=true
      return hit
    }
    if(!signal||hit.depth>signal.depth)signal={...hit,signal:b.signal}
  }
  return signal??null
}

function impulse(v, nx, nz, normal, tangent, arm) {
  const c = chassis[v.kind], s = sin(v.yaw), t = cos(v.yaw)
  const x = nx*normal - nz*tangent, z = nz*normal + nx*tangent
  const side = (t*x - s*z) / c.mass
  v.speed += (s*x + t*z) / c.mass
  v.lateral += side
  v.spin = clamp(v.spin + normal*arm/c.inertia, -3.2, 3.2)
  // A tripping impulse must overcome the energy needed to pivot the centre
  // of mass above the outside tyre. Straight-on impacts don't cause a roll.
  const halfTrack = vehicleStats[v.kind].w * .43
  const rise = hypot(c.height, halfTrack) - c.height
  const coupling=v.kind==='tank'?.12:v.kind==='apc'?.19:v.kind==='military'?.235:.26
  const work = (coupling * side * c.height) ** 2 / (halfTrack**2 + c.height**2)
  return { delta: abs(normal) / c.mass, flip: work > 19.62 * rise ? sign(side) : 0 }
}

export function impact(v, other, { nx, nz, arm = 0, otherArm = 0 }) {
  const a = chassis[v.kind], b = other && chassis[other.kind]
  const va = velocity(v), vb = other ? velocity(other) : { x: 0, z: 0 }
  const x = va.x - vb.x, z = va.z - vb.z
  const closing = -(x*nx + z*nz + v.spin*arm - (other?.spin || 0)*otherArm)
  if (closing <= 0) return null
  const slide = z*nx - x*nz
  const scrape = closing < abs(slide) * .32
  const direction = -(nx*sin(v.yaw) + nz*cos(v.yaw))
  const face = scrape ? 'scrape' : abs(direction) < .6 ? 'side' : direction > 0 ? 'front' : 'rear'
  const inverse = 1/a.mass + arm**2/a.inertia + (b ? 1/b.mass + otherArm**2/b.inertia : 0)
  // A high energy head-on impact dissipates more energy in deformation.
  const restitution = scrape || closing < 2 ? 0 : other ? .16 : .2-.097*clamp((closing-16)/32,0,1)
  const normal = (1 + restitution)*closing / inverse
  const tangent = -clamp(slide / inverse, -.28*normal, .28*normal)
  const first = impulse(v, nx, nz, normal, tangent, arm)
  const second = other && impulse(other, nx, nz, -normal, -tangent, otherArm)
  if(!other)rebound(v,nx,nz,-(va.x*nx+va.z*nz),arm)
  return { face, closing, first, second }
}
