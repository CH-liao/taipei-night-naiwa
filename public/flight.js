import {swell as waveSlope} from './swell.js'
import {onSurfaceDeck} from './abyss.js'
import {canDock,overPad,carry,padHeight,landingShip} from './carrier-pad.js'
import {inVault,inTube,tunnelExit} from './eclipse.js'
import {crawl} from './kraken.js'
import {channelBounds,west,inBounds} from './world-coast.js'
import {boostStep,helicopter} from './flight-input.js'
import { newCraft } from './fleet-craft-data.js'
import { flightSink, rotationSpeed, boostedLimit, discLimit, wheelBrake, specialAirLimit, craftTune, craftLoadRatio, fleetControls, marineHeight, seaFloor, forwardThrust, takeoffThrust } from './fleet-craft-physics.js'
import { craftSpecs as craftStats, roadSpecs, lockPoint, traceCar, traceWall } from './rules.js'
import {fighter} from './gunnery.js'
import { blockedByWall, carsTouch, velocity, rebound } from './driving.js'
import {cornerDistance} from './sky-collision.js'
import { airBounds, bounds, ground, water, nearbyWalls } from './map.js'

const { abs, sin, cos, min, max, hypot, atan2 } = Math
const clamp = (x, lo, hi) => max(lo, min(hi, x))
const approach = (x, target, delta) => x + clamp(target - x, -delta, delta)
const wrap = a => atan2(sin(a), cos(a))
const wet = (x, z) => water.find(r => abs(x - r.x) <= r.w / 2 && abs(z - r.z) <= r.d / 2)
const isMarine=kind=>kind==='boat'||!!newCraft[kind]?.marine
const fixedWing=kind=>kind==='jet'||!!newCraft[kind]?.runway
const channel=water[0]
const lane=v=>v.x<west?-1210:channel.x
function hullBounds(v,stat){
  const c=abs(cos(v.yaw)),s=abs(sin(v.yaw))
  return channelBounds(v.x,v.z,(stat.w*c+stat.d*s)/2,(stat.w*s+stat.d*c)/2)
}

// Measure the distance on the flight path, rather than to the nearest edge.
// This keeps the guide quiet when cruising parallel to a quay.
export function boundaryGuide(v){
  const kind=v?.kind,stat=craftStats[kind]
  if(!stat)return null
  const boat=isMarine(kind),b=boat?hullBounds(v,stat):airBounds
  const dx=sin(v.yaw),dz=cos(v.yaw)
  const dist=(p,d,lo,hi)=>abs(d)<1e-6?Infinity:((d<0?lo:hi)-p)/d
  const x=dist(v.x,dx,b.minX,b.maxX),z=dist(v.z,dz,b.minZ,b.maxZ)
  const distance=max(0,min(x,z)-stat.d*.5)
  const turning=Number.isFinite(v.assist)
  if(!turning&&(v.speed<3&&distance>4||distance>max(boat?26:38,v.speed*(boat?3:4))))return null
  const heading=turning?v.assist:boat?
    (z<x?(dz>0?Math.PI:0):atan2(lane(v)-v.x,dz>=0?104:-104)):
    atan2(airportAim.x-v.x,airportAim.z-v.z)
  return {distance,turning,heading,bank:boat&&x<z}
}
const airportAim={x:0,z:144}

function guideInput(v,input){
  const i=input??{},boat=isMarine(v.kind)
  if(!input||i.z<0||(!i.z&&v.speed<3)||(boat&&i.brake)){
    v.assist=null
    return input
  }
  const guide=boundaryGuide(v)
  // Preserve precise low-speed approaches to the quay. Coasting or
  // braking lets the skipper dock even if a return manoeuvre had begun.
  if(guide?.bank&&!guide.turning&&(v.speed<8||i.z>0&&i.z<=.36&&v.speed<12))return input
  if(boat&&!i.z&&v.speed<8){
    v.assist=null
    return input
  }
  if(!guide||!guide.turning&&guide.distance>v.speed*(v.kind==='bizjet'?3.6:v.kind==='stealth'?2.86:fixedWing(v.kind)?1.72:boat?1.46:1.28)+4)return input
  let error=wrap(guide.heading-v.yaw)
  if(abs(error)<(boat?.028:.12)){
    v.assist=null
    return input
  }
  // At a bend, commit to the side with room for a full turning circle,
  // even when going the other way would be a few degrees shorter.
  if(boat&&abs(error)>1.57){
    if(!guide.turning || !v._.turnSide) v._.turnSide = guide.turning && abs(v.steer)>.04 ?
      Math.sign(v.steer) : Math.sign((lane(v)-v.x)*cos(v.yaw))||1
    error=abs(error)*(v._.turnSide||1)
  }
  v.assist=guide.heading
  return {...input,sprint:false,x:-clamp(error*1.8,-1,1),z:Math.min(i.z||0,.78)}
}

// Preserve contact zones in local hull coordinates. Allocate a new damage
// object per hit so delta snapshots can compare immutable previous states.
export function dentCraft(v,point,lost){
  const spec=craftStats[v.kind]
  if(!spec||!(lost>0))return
  let side=v.speed<0?'rear':'front'
  if(point){
    const dx=point.x-v.x,dz=point.z-v.z,c=cos(v.yaw),s=sin(v.yaw)
    const x=(dx*c-dz*s)/spec.w,z=(dx*s+dz*c)/spec.d
    side=abs(z)>=abs(x)?z<0?'rear':'front':x<0?'left':'right'
  }
  if(point&&(helicopter(v.kind)||fixedWing(v.kind))){
    const aft=side==='rear',rotary=helicopter(v.kind)
    const part=rotary?(aft?'tailRotor':point.y-v.y>spec.height*.63?'rotor':null):
      aft?'tail':side==='front'?null:side
    if(part)v.airDamage={...v.airDamage,[part]:min(1,(v.airDamage?.[part]||0)+lost*3/spec.hp)}
  }
  v.damage={...v.damage,[side]:min(1,(v.damage?.[side]||0)+lost*2/spec.hp)}
}

export function parkedCraft(pos, i) {
  const { kind, x, z, yaw } = pos, stat = craftStats[kind]
  return {
    id: 'c' + i, kind, x, y: pos.y ?? ground(x, z), z, yaw,
    seats: Array(stat.seats).fill(null), hp: stat.hp, depleted:false, respawn: 0, broken: 0, damage:null, grounded: true,
    speed: 0, spin: 0, lateral: 0, vy: 0, steer: 0, pitch: 0, bank: 0, roll: 0, rpm: 0,
    ...(helicopter(kind)&&{spoolActive:false}),
    target: null, lock: 0, cooldown: 0, assist:null, returning:false, gear:1,
    ...(newCraft[kind]&&{mode:0,deploy:0,energy:1,load:0,stall:false}),
    ...(fixedWing(kind)&&{gearBent:0}),
    _: { home: pos, index: i, abandoned: 0, crash: 0 }
  }
}

// Slew at the actuator's full rate, then damp out the last part of its
// travel. Integrate both phases, including a transition within one substep.
// All state lives in the ordinary craft fields so an acknowledged snapshot
// is sufficient to replay the same input on the next physics tick.
function settle(value, target, rate, band, dt) {
  const gap = abs(target-value), travel = rate*dt
  if (!gap) return target || 0
  if (gap >= band+travel) return value + (target>value ? travel : -travel)
  const tail = min(gap,band)
  const left = tail * Math.exp((gap-tail-travel)/band)
  if (left < .00045) return target || 0
  return target + (value>target ? left : -left)
}

// Roll authority is reserved for the single-seat fighter at safe airspeed.
// Automatic recovery, boundary assist and low-altitude approaches keep yaw.
export function canRollJet(v){
  return v.kind==='jet'&&!v.grounded&&!v.returning&&v.assist==null&&!v.stall&&
    v.speed>24&&v.y-ground(v.x,v.z,v.y)>12
}
const idle = {}
function controls(v, input, dt, ceiling, surface) {
  const boat = v.kind === 'boat', jet = v.kind === 'jet', light = v.kind === 'hoverbike'||v.kind==='ufo'||v.kind==='ufo2'||v.kind==='skyfort'||v.kind==='hovercar'
  const i = input ?? idle, throttle = i.z || 0, turn = -(i.x || 0)
  const {speed:limit,drive,coast,brake:braking,yawRate,climb:rise}=craftTune(v)
  const saucer=v.kind==='ufo'||v.kind==='ufo2'
  const cruise=min(ceiling,limit)
  const target = throttle > 0 ? min(ceiling,throttle * cruise * (i.flight&&i.sprint ? 1.18 : i.sprint||i.flight ? 1 : .8)) :
    jet && !v.grounded ? 0 : throttle * (boat ? 7 : jet ? 5 : saucer?16.2:12)
  const brake = throttle<0&&(v.speed>0||jet&&!v.grounded)||i.brake&&(i.flight||boat||jet&&v.grounded&&!i.jump)
  const resistance = jet && v.grounded ? braking*.5 : coast
  const mass=craftLoadRatio(v,craftStats[v.kind])
  // Keep the flight deck clear of street fixtures during the initial lift.
  const launch=v.kind==='skyfort'&&i.jump?.62+.38*clamp((v.y-surface)/9,0,1):1
  const dive=jet&&!v.grounded&&throttle<0&&(i.crouch||v.vy< -2)
  const old=v.speed
  const power=throttle>0?takeoffThrust(v,forwardThrust(i,old,target,drive*launch)):drive*launch
  const rate=mass*(dive?46:brake?wheelBrake(v,braking):throttle?power:resistance)
  v.speed = settle(old,brake ? 0 : target,rate,rate*(brake ? .018 : .045),dt)

  // Normalise by the vehicle's fixed top speed. Toggling boost alone
  // should not kick the nose or change the turn radius at the same speed.
  const speed = v.speed/cruise, pace = min(1,abs(speed))
  const strafe=(light||v.kind==='heli')&&i.jump&&i.crouch
  const roll=jet&&abs(turn)>.15&&(i.jump&&i.crouch||
    !i.flight&&i.sprint&&!throttle&&!i.jump&&!i.crouch)&&canRollJet(v)
  const steering = strafe||roll ? 0 : yawRate*(jet&&!v.grounded&&!v.returning&&v.assist==null?1.15:1)
  // Keep the low-speed propeller wash for docking. A parked jet needs
  // rolling wheels to turn, including reversed steering while backing up.
  let authority = boat ? clamp(abs(v.speed)/4,.28,1)*(v.speed<0 ? -1 : 1) :
    jet && v.grounded ? clamp(v.speed/10,-1,1) : v.speed<0 ? -1 : 1
  if (!v.returning && v.assist==null)
    authority *= 1-(jet ? .2 : boat ? .12 : .16)*pace*pace
  v.steer = settle(v.steer,turn,light ? 8 : 5,.22,dt)
  v.spin = settle(v.spin,steering*v.steer*authority,mass*(jet || boat ? 4 : 7),.23,dt)
  v.yaw = wrap(v.yaw + v.spin*dt)
  const slide=v.kind==='hoverbike'&&i.brake&&!strafe
  const slip = slide?-v.spin*v.speed*.18:strafe?turn*(saucer?14.85:light?11:7):-v.spin*v.speed*(boat ? .18 : jet ? .035 : .08)
  v.lateral = settle(v.lateral,slip,slide?26:boat?24:16,boat ? 1.5 : .85,dt)
  if(boat&&!turn&&!v.spin&&abs(v.lateral)<.01)v.lateral=0
  if(!helicopter(v.kind))v.rpm = approach(v.rpm, input ? .45 + .55*pace : 0, dt * 1.5)

  // Taper the last metre per second into level flight when keys are released.
  const vertical = (i.jump ? 1 : 0) - (i.crouch ? 1 : 0)
  let climb = vertical * rise * mass
  if(jet){
    const attack=atan2(max(0,v.vy),max(1,v.speed))
    // Holding the nose high near stall cannot produce the same lift as
    // cruising at speed. Apply the separate rotation gate only on the runway.
    const support=clamp((v.speed*v.speed-100)/(17.5*17.5-100),0,1)
    v.stall=!v.grounded&&(support<=.261||v.speed<16&&attack>.68)
    if(climb>=0)climb=(min(climb,17+13*clamp((v.speed-16)/10,0,1))+6)*support-6
    if(!v.grounded&&!vertical)climb=min(climb,-flightSink(v))
    if(roll||abs(v.bank)>.67)climb-=2.6*(1-cos(v.bank))
  }
  if (!input || jet && (v.grounded?v.speed<rotationSpeed(v):v.stall)) climb = -6
  if (!input&&v.kind==='hoverbike'&&v.y<2&&onSurfaceDeck(v.x,v.z))climb=-1.4
  if (boat) climb = 0
  // Double the two saucers' vertical response without turning every
  // sustained descent into a lethal landing. Brake to the prior full
  // descent rate over the last few metres, respecting existing impacts.
  if(saucer&&climb<0&&input){
    const clearance=max(0,v.y-surface-1.25)
    climb=max(climb,-Math.sqrt((rise/2)**2+2*75*clearance))
  }
  const lift = jet?46:saucer?86.4:light ? 32 : v.kind==='heli'&&climb>0 ?
    mass*(21+1.2*clamp(1-(v.y-surface)/3,0,1)) : 21
  v.vy = climb ? approach(v.vy,climb,dt*lift) : settle(v.vy,0,lift,1,dt)

  // Acceleration lifts a planing hull and dips the nose of a rotorcraft.
  // Bank follows yaw rate and forward speed, with little lean on the spot.
  const load = clamp((v.speed-old)/(drive*dt),-1,1)
  // Port and starboard trim is independent of fore/aft wave loading.
  const wave=boat?waveSlope(v,craftStats.boat,.07*pace):null
  if(boat&&pace>.01)v.heave=(v.heave||0)+(wave.support-(v.heave||0))*(1-Math.exp(-dt*8))
  else if(boat&&v.heave)v.heave=0
  const pitch = boat ? .076*speed + .035*load + wave.pitch+wave.trim*.19 : jet ? atan2(v.vy,max(20,v.speed)) :
    saucer||v.kind==='heli'?0:
    (i.flight&&vertical?.26*vertical-.025*speed:-.13*speed) + .006*v.vy - (light ? .038 : .055)*load
  const bank = strafe?-.22*v.steer:-v.spin*(boat ? .09 : light ? .22 : jet ? .52 : .17)*(.28+.72*pace)
  const tilt = v.kind==='skyfort'&&v._.padActive?0:boat ? 1 : v.grounded ? 0 : clamp((v.y-surface)/2,0,1)
  v.pitch = settle(v.pitch,pitch*tilt,1.1,boat ? .13 : .09,dt)
  if(roll)v.bank=wrap(v.bank-clamp(turn,-1,1)*3.5*dt)
  else{
    // At full planing speed the skegs stabilise roll. Bow and stern still
    // follow the swell, and steering heel stays independent of the waves.
    const heel=wave?(wave.bank+wave.roll*.18)*clamp((1-pace)*3,0,1):0
    v.bank=settle(v.bank,bank*tilt+heel,jet&&abs(v.bank)>.67?3.5:1.8,light?.13:.19,dt)
  }
  if(boat&&!turn&&!v.spin&&abs(v.bank)<.001)v.bank=0
}

// Low-speed docking, reversing and last-second steering can still reach a
// map edge. Keep the hull inside without dispatching a collision event.
function contain(v,stat,limits){
  const s=abs(sin(v.yaw)),c=abs(cos(v.yaw))
  const rx=v.kind==='hive'?15.001:(stat.w*c+stat.d*s)/2+.001,rz=v.kind==='hive'?rx:(stat.w*s+stat.d*c)/2+.001
  const x=clamp(v.x,limits.minX+rx,limits.maxX-rx),z=clamp(v.z,limits.minZ+rz,limits.maxZ-rz)
  if(x!==v.x)rebound(v,Math.sign(x-v.x),0)
  if(z!==v.z)rebound(v,0,Math.sign(z-v.z))
  v.x = x
  v.z = z
}

export function validLanding(v) {
  return inBounds(v) && (!wet(v.x, v.z)||v.y>=.39&&onSurfaceDeck(v.x,v.z))
}

// Contact points are in the same local frame as the mesh and seat poses.
// The jet's struts retract by .475 m. A banked wing or pitched fuselage
// can reach the runway before any of the wheels, even with gear extended.
const contactPoints={
  jet:[
    ['gear',0,0,2.183],['gear',-.765,0,-1.34],['gear',.765,0,-1.34],
    ['wing',-3.284,.56,-1.36],['wing',3.284,.56,-1.36],
    ['wing',-3.284,.56,-2.14],['wing',3.284,.56,-2.14],
    ['belly',0,.31,2.38],['belly',0,.409,-3.84],['belly',0,.78,3.86]
  ],
  heli:[
    ['skid',-1.025,0,-.757],['skid',1.025,0,-.757],['skid',-1.025,0,1.97],['skid',1.025,0,1.97],
    ['belly',0,.23,.3],['belly',0,.52,2.66],['belly',0,1.34,-2.68]
  ],
  hovercar:[...[-1,1].flatMap(side=>[
    ['gear',.9*side,0,1.56],['gear',.9*side,0,-1.49],
    ['belly',.72*side,.28,2.37],['belly',.72*side,.31,-2.37]
  ])],
  skyfort:[...[-1,1].flatMap(x=>[-1,1].flatMap(z=>[['gear',x*3.1,0,z*6],['belly',x*4.98,2.75,z*8.95],['belly',x*4,.23,z*5]]))],
  ufo2:[...[-1,1].flatMap(x=>[-1,1].flatMap(z=>[['gear',x*.85,0,z*.84],['belly',x*2.32,1.12,z*2.76],['belly',x*3.18,1.32,z*.91]]))],
  ufo:[
    ...Array.from({length:8},(_,i)=>['belly',2.28*sin(i*Math.PI/4),.68,2.28*cos(i*Math.PI/4)]),
    ...[-1,1].flatMap(x=>[-1,1].map(z=>['gear',.76*x,0,.76*z]))
  ],
  hoverbike:[
    ['fan',-.466,.08,-.728],['fan',.466,.08,-.728],['fan',-.466,.08,.747],['fan',.466,.08,.747],
    ['belly',0,.14,-.06],['belly',0,.26,-1.23]
  ]
}

for(const [kind,s] of Object.entries(newCraft)){
  if(s.marine)continue
  if(kind==='skycar'){
    // Four separate contact patches, low splitter and rear diffuser.
    contactPoints[kind]=[-1,1].flatMap(side=>[
      ['gear',.947*side,0,1.539],['gear',.947*side,0,-1.526],
      ['belly',.42*side,.117,2.456],['belly',.821*side,.145,-2.372],
      ['wing',3.258*side,1.039,-1.289]
    ])
    continue
  }
  const reach=s.w*.5,front=s.d*.31
  contactPoints[kind]=[
    ['gear',0,0,front],['gear',-s.w*.15,0,-front*.63],['gear',s.w*.15,0,-front*.63],
    ['belly',0,.29,s.d*.432],['belly',0,.31,-s.d*.419],
    ['wing',-reach,.58,-front*.57],['wing',reach,.58,-front*.57]
  ]
}

// A roof is a landing surface only from above and with support under the
// centre and the skid, fan or gear patches. Narrow attachments remain solid.
const feet={}
for(const [kind,points] of Object.entries(contactPoints)){
  feet[kind]=points.filter(([part])=>part==='gear'||part==='skid'||part==='fan')
}
function containsPatch(b,x,z){
  return abs(x-b.x)<=b.w/2-.04&&abs(z-b.z)<=b.d/2-.04&&
    (!b.cuts||cornerDistance(b,x,z)<=-.04)
}
export function flightFloor(v,previous=v.y){
  const base=ground(v.x,v.z,previous)
  const pads=feet[v.kind]
  if(!pads||(v.kind==='maglev'||v.kind==='lumen')||previous<2||previous<=base)return base
  let floor=base
  roofs:for(const b of nearbyWalls(v.x,v.z)){
    const top=b.base+b.h
    if(top<=floor||top>previous+.001||top<2||b.w<1.4||b.d<1.4||
      b.noLanding||b.viaduct||b.campusSlope||b.rampPlane||b.track||b.signal||b.airliner||
      !containsPatch(b,v.x,v.z))continue
    const c=cos(v.yaw),s=sin(v.yaw)
    for(const [,x,,z] of pads){
      if(!containsPatch(b,v.x+x*c+z*s,v.z+z*c-x*s))continue roofs
    }
    floor=top
  }
  return floor
}

// The swept discs extend beyond the fuselage, particularly on the gunship.
// A parapet below the blades must not act like a full-height wall.
export const rotors={heli:[[0,2.58,craftStats.heli.rotorRadius]],gunship:[[-.37,3.189,4.114]],
  tandem:[[3.053,3.545,3.697],[-4.398,4.201,3.697]]}
function rotorHit(v,prev){
  const hubs=rotors[v.kind]
  if(!hubs)return
  const c=cos(v.yaw),s=sin(v.yaw)
  for(const [offset,height,r] of hubs){
    const x=v.x+s*offset,z=v.z+c*offset,y=v.y+height+offset*sin(v.pitch||0)
    const sweep=.07+r*hypot(sin(v.bank||0),sin(v.pitch||0))
    for(const b of nearbyWalls(x,z,r)){
      if(y-sweep>=b.base+b.h||y+sweep<=b.base||b.signal)continue
      const dx=x-clamp(x,b.x-b.w/2,b.x+b.w/2),dz=z-clamp(z,b.z-b.d/2,b.z+b.d/2)
      const d2=dx*dx+dz*dz
      if(d2>=r*r||b.cuts&&cornerDistance(b,x,z)>=r)continue
      if(prev){
        // A rotor already overlapping scenery at spawn may back out.
        const px=prev.x+sin(prev.yaw)*offset,pz=prev.z+cos(prev.yaw)*offset
        const oldX=px-clamp(px,b.x-b.w/2,b.x+b.w/2),oldZ=pz-clamp(pz,b.z-b.d/2,b.z+b.d/2)
        if(oldX*oldX+oldZ*oldZ<r*r&&d2>=oldX*oldX+oldZ*oldZ&&prev.y===v.y)continue
      }
      const d=Math.sqrt(d2)
      return {nx:d?dx/d:0,nz:d?dz/d:0,depth:r-d,building:b.h>=2.8||b.noLanding}
    }
  }
}

export function touchdown(v,sink){
  const cp=cos(v.pitch),sp=sin(v.pitch),cb=cos(v.bank),sb=sin(v.bank)
  const gear=fixedWing(v.kind)?v.gear??1:1
  let low=Infinity,part,x,z
  for(const [name,u,y,w] of contactPoints[v.kind]){
    if(name==='wing'&&v.kind==='skycar'&&!(v.deploy>.85))continue
    const vertical=cb*(y+(name==='gear'?.475*(1-gear):0))+sb*u
    const height=cp*vertical+sp*w
    if(height<low){
      low=height
      part=name
      x=cb*u-sb*y
      z=cp*w-sp*vertical
    }
  }
  const exposed=part==='belly'||part==='wing'
  const angle=max(0,abs(v.pitch)-.15)*3.2+max(0,abs(v.bank)-.11)*4.8
  // Grade normal load separately from runway speed and crosswind drift.
  const severity=sink+angle+(exposed?4.1:0)+(1-gear)*2.4+min(4,abs(v.lateral)*.23)
  const fatal=sink>=23||sink>=15&&(abs(v.pitch)>.61||abs(v.bank)>.83)
  const landing=severity<=3.6?'buffer':severity<5.6?'scrape':
    severity<11?'hard':fatal?'crash':'heavy'
  const loss=landing==='crash'?1:landing==='buffer'?0:min(.8,((severity-3.5)/22)**1.7)
  return {x:v.x+x*cos(v.yaw)+z*sin(v.yaw),z:v.z+z*cos(v.yaw)-x*sin(v.yaw),
    clearance:max(0,-low),gear,part,landing,damage:Math.ceil(craftStats[v.kind].hp*loss)}
}

// Avoid allocating a closure and a search callback on each 120 Hz sweep.
// A local replay may use a copy of the pilot's craft alongside the last
// received body list. Test against the other bodies only.
function obstacleAt(v,stat,prev,bodies,poles,onPost,parent,attached) {
  const wall=blockedByWall(v,stat,prev,airBounds,poles)
  if(wall&&!wall.signal)return wall
  const rotor=rotorHit(v,prev)
  if(rotor)return rotor
  for (const u of bodies) {
    if (u===parent || u===v || v.id!=null && u.id===v.id || abs(v.x-u.x)>38 || abs(v.z-u.z)>38) continue
    if (attached?.length&&attached.includes(u))continue
    if (carsTouch(v,u,prev)) return u
  }
  if(wall)return onPost?onPost(wall):wall
}

// A visual correction has to pass the same bounds and hull checks as a
// simulated step. It must not place an airborne camera under a rising slope.
function footprint(v){
  const s=craftStats[v.kind]
  if(!s.span||!v.deploy)return s
  return {...s,w:s.w+(s.span-s.w)*v.deploy}
}

// A full sweep is required before opening the first hinge. Even a parked
// vehicle must not unfold through an adjacent aircraft or a building.
export function wingClear(v,bodies){
  const s=craftStats.skycar
  if(blockedByWall(v,{...s,w:s.span},null,airBounds))return false
  const c=cos(v.yaw),t=sin(v.yaw)
  for(const b of bodies){
    if(v===b||v.id!=null&&v.id===b.id)continue
    const dx=b.x-v.x,dz=b.z-v.z
    if(abs(dx)>18||abs(dz)>18)continue
    const other=craftStats[b.kind]??roadSpecs[b.kind]
    if(!other||b.y>=v.y+s.height||b.y+other.height<=v.y)continue
    const a=b.yaw-v.yaw,l=abs(cos(a)),k=abs(sin(a))
    if(abs(dx*c-dz*t)*2<s.span+other.w*l+other.d*k&&
       abs(dx*t+dz*c)*2<s.d+other.w*k+other.d*l)return false
  }
  return true
}

export function craftBlocked(v,bodies,poles) {
  const stat=footprint(v), boat=isMarine(v.kind)
  const floor=(v.kind==='sub'||v.kind==='kraken')?seaFloor(v):boat?channel.y-(stat.marine?.28:0):validLanding(v)?flightFloor(v):1
  return v.y<floor-.001 || v.y+stat.height>airBounds.maxY+.001 ||
    boat&&blockedByWall(v,stat,null,hullBounds(v,stat)) || obstacleAt(v,stat,null,bodies,poles)
}

// Bound the actual horizontal vector, including drift and sideways thrust.
// Never attenuate vertical lift, or rotate the velocity toward the nose.
export function limitTravel(v,limit){
  const speed=hypot(v.speed,v.lateral)
  if(speed>limit){
    v.speed*=limit/speed
    v.lateral*=limit/speed
  }
}

// Sweep in increments below half a metre. A blocked horizontal step can
// still climb free, and a blocked climb can fly back out under a bridge.
export function navigate(v, input, dt, bodies, onImpact, onMove, poles, onPost) {
  if(v.launchAt)return
  if(v.linkPilot)input={x:0,z:0,brake:true}
  let stat = footprint(v)
  const boat=isMarine(v.kind), extra=newCraft[v.kind],road=v.kind==='skycar',magnet=(v.kind==='maglev'||v.kind==='lumen')
  // Fast craft need the same subdivisions at the 30 Hz server and 120 Hz display.
  const hz=fighter(v.kind)?360:stat.speed>47||magnet?240:120
  const count = Math.ceil(dt * max(hz,(abs(v.speed)+abs(v.lateral)+6)*2.2)), h = dt / count
  const ship=landingShip(v,bodies,stat)
  if(v.carrier&&(!ship||v.carrier!==ship.id||!overPad(v,ship,stat))){
    v.carrier=null;v.grounded=false
  }
  let cargo,maxAltitude=airBounds.maxY-stat.height
  if(v.kind==='skyfort')for(const b of bodies){
    if(!b.hp||!overPad(b,v,craftStats[b.kind]))continue
    // Keep headroom while the departing aircraft is still above the H.
    // Only attached aircraft inherit the rigid deck transform.
    maxAltitude=min(maxAltitude,max(v.y,airBounds.maxY-padHeight-craftStats[b.kind].height-1.25))
    if(v.id&&b.carrier===v.id&&b.grounded)(cargo??=[]).push(b)
  }
  if(road&&v.mode&&v.grounded&&v.deploy<1&&!wingClear(v,bodies))v.mode=0
  v._ ??= {}
  if(v.kind==='skyfort')v._.padActive=!!cargo?.length||bodies.some(b=>b!==v&&Math.abs(b.y-v.y)<14&&Math.abs(b.x-v.x)<14&&Math.abs(b.z-v.z)<14&&canDock(b))
  if(v.gearBent&&v.hp===stat.hp)v.gearBent=0
  if(helicopter(v.kind)){
    if(!v.grounded){
      v.spoolActive=true
      v.rpm=1
    }else{
      const pilot=input&&v.ignition!==false
      if(!pilot)v.spoolActive=false
      else if(input.rotorStart??(input.z>0&&!input.sprint))v.spoolActive=true
      const warming=v.rpm<1||!v.spoolActive
      v.rpm=approach(v.rpm,v.spoolActive?1:0,dt/(v.spoolActive?3:2))
      if(v.rpm>1-1e-8)v.rpm=1
      if(warming){
        if(v.kind==='tandem')v.deploy=approach(v.deploy||0,v.mode?1:0,dt*.81)
        v.speed=v.lateral=v.spin=v.vy=v.steer=0
        return
      }
    }
  }
  // A buckled strut changes the visible gear, not thrust or takeoff controls.
  boostStep(v,input,dt)
  if(v.kind==='kraken'){
    for(let j=0;j<count&&v.hp;j++){
      const before={x:v.x,y:v.y,z:v.z,yaw:v.yaw}
      crawl(v,input??{},h,seaFloor(v),craftTune(v),craftLoadRatio(v,stat),prev=>obstacleAt(v,stat,prev,bodies,poles,onPost),onImpact)
      if(!onMove(before))break
    }
    return
  }
  const disc=v.kind==='ufo'||v.kind==='ufo2'
  if(disc){
    // Only a confirmed discharge starts the ramp. A held trigger keeps
    // the limiter engaged during the gravity weapon's longer recharge.
    if(!input?.fire||v.ignition===false)v.firingDisc=false
    v.discLoad=clamp((v.discLoad||0)+(v.firingDisc?dt:-dt),0,1)
  }
  if(v.kind==='hoverbike'&&(!input?.fire||v.ignition===false))v.bikeFiring=false
  const cruiseLimit=specialAirLimit(v)
  const guided=v.kind==='kraken'?input:guideInput(v,input)
  const thrust=v.boost>0&&!v.assist&&guided&&!guided.brake&&!(v.grounded&&fixedWing(v.kind))
  const cruise=craftTune(v).speed
  const combatJet=fighter(v.kind)
  const airLimit=boostedLimit(v,thrust)
  for (let step = 0; step < count && v.hp; step++) {
    const prev = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }
    const ceiling=v.grounded&&!combatJet?Infinity:airLimit
    const surface=ship&&overPad(v,ship,stat)?ship.y+padHeight:boat?channel.y:flightFloor(v)
    const priorVy=v.vy,priorPitch=v.pitch
    const speedBefore=v.speed
    if(extra)fleetControls(v,guided,h,ceiling,surface)
    else controls(v,guided,h,ceiling,surface)
    if(v._?.rain>.05&&!v.grounded&&!v.roll&&v.y>surface+1.6){
      // Continuous spatial wind field for pilot prediction and authority.
      const breeze=v._.rain*sin(v.x*.016+v.z*.009)*cos(v.y*.037)
      if(helicopter(v.kind)&&v.rpm>.7){
        v.lateral+=breeze*h*.46
        v.bank+=breeze*h*.012
      }else if(v.kind==='ufo'&&abs(v.speed)<3&&abs(v.bank)<.14){
        v.bank+=breeze*h*.017
      }
    }
    if(v.hp<stat.hp*.42&&v.damage){
      // Lose thrust, never brake or reverse authority. A damaged wing
      // needs a small opposing input but cannot initiate a full roll.
      const loss=1-v.hp/(stat.hp*.42)
      if(v.speed>speedBefore&&speedBefore>=0)v.speed-=(v.speed-speedBefore)*.36*loss
      if(!boat&&!v.grounded&&!v.roll&&abs(v.bank)<.8){
        const side=(v.damage.right||0)-(v.damage.left||0)
        v.bank+=side*h*loss*.29
        v.lateral+=side*h*loss*1.5
      }
    }
    if(v.airDamage&&!v.grounded&&!boat&&!v.roll){
      const {rotor=0,tailRotor=0,tail=0,left=0,right=0}=v.airDamage
      const flow=min(1,abs(v.speed)/38)
      v.bank=clamp(v.bank+(right-left)*flow*.38*h,-1.52,1.52)
      v.yaw=wrap(v.yaw+h*(tailRotor*.59+tail*.14*flow*sin(v.x*.09+v.z*.115)))
      v.vy-=h*(rotor*9.2+flow*(left+right)*2.3)
      if(rotor)v.rpm=max(0,v.rpm-h*.23*rotor)
      if(tail)v.pitch+=tail*h*flow*.11
    }
    // Runway rotation leads the flight path. Integrate lift instead of
    // applying the full pull-up acceleration as soon as the wheels unload.
    if(combatJet&&guided?.jump&&!guided.crouch&&!v.stall&&priorVy>=0&&v.y-surface<14&&
       v.ignition!==false&&v.speed>0&&(!v.roll||v.grounded)){
      const vr=rotationSpeed(v),gap=max(0,v.y-surface)
      const elevator=clamp((v.speed-vr+6)/6,0,1)
      const blend=clamp(gap/14,0,1),free=blend*blend*(3-2*blend)
      if(elevator>0){
        const gain=clamp((v.speed/vr)**2-1,0,1)
        // The high rotation speed of the flying wing leaves less runway.
        // Give it ground effect only during a commanded takeoff.
        const cushion=v.kind==='stealth'?2.62*(1-free):0
        const lift=(7+cushion+11*gain)*craftLoadRatio(v,stat)
        const requested=max(0,(v.vy-priorVy)/h)
        v.vy=min(v.vy,priorVy+h*(lift+free*max(0,requested-lift)))
        const aoa=elevator*(.034+.057*clamp(gap/.85,0,1))
        const target=atan2(v.vy,v.speed)+aoa
        const rotation=approach(priorPitch,target,h*.34)
        v.pitch=rotation+(v.pitch-rotation)*free
      }
    }
    // On neutral stick let the residual climb bleed off over the runway.
    // A deliberate push-over or a stall must still have immediate authority.
    if(combatJet&&guided&&!guided.jump&&!guided.crouch&&!guided.brake&&!v.stall&&
       priorVy>0&&v.y-surface<14&&v.ignition!==false&&v.speed>=rotationSpeed(v)){
      v.vy=max(v.vy,priorVy-h*(14+2*max(0,v.y-surface)))
    }
    // A flare can only recover as much speed as the lift available over
    // the remaining distance. A late dive still reaches the surface at speed.
    if(guided&&!v.grounded&&!boat&&!magnet&&v.vy<0&&!v.roll&&!v.stall&&v.ignition!==false){
      const gap=max(0,v.y-surface)
      const lift=combatJet?38:fixedWing(v.kind)?14:disc?66:16
      const sink=Math.sqrt(2.7**2+2*lift*max(0,gap-2.1))
      if(-v.vy>sink)v.vy=max(v.vy,min(-sink,priorVy+lift*h))
      if(gap<6&&v.vy> -12){
        const trim=Math.exp(-h*14*(1-gap/6))
        v.pitch*=trim
        v.bank*=trim
        v.lateral*=trim
      }
    }
    if(thrust){
      const cap=v.kind==='voidwalker'?airLimit:v.grounded&&!v.vy?2*cruise:min(airLimit,2*cruise)
      v.speed=min(cap,v.speed+h*(cap*4.5+24))
      v.lateral*=Math.exp(-h*14)
    }else if(v.boostFade&&v.speed>cruise&&cruiseLimit===Infinity){
      // Finite caps already ease back to cruise over the full fade.
      v.speed=Math.max(cruise,v.speed-h*cruise/.38)
    }
    if(airLimit!==Infinity&&(!v.grounded||v.vy>0||v.kind!=='skycar'&&v.kind!=='hovercar'))limitTravel(v,airLimit)
    if(disc)limitTravel(v,discLimit(v,thrust))
    if(road)stat=footprint(v)
    const vel = velocity(v)
    const banks=boat?hullBounds(v,stat):null
    v.x += vel.x * h
    v.z += vel.z * h
    if((v.kind==='sub'||v.kind==='kraken')&&!v.gateOpen&&Math.abs(v.x+1450)<10&&Math.abs(v.z-137)<4&&Math.abs(v.y+43)<7){
      Object.assign(v,prev,{speed:0,vy:0,lateral:0})
      break
    }
    if(boat){
      const cx=(banks.minX+banks.maxX)/2,cz=(banks.minZ+banks.maxZ)/2
      const side=abs(v.x-cx)-(banks.maxX-cx)
      const edge=abs(v.z-cz)-(banks.maxZ-cz)
      const nx=abs(cos(v.yaw)),nz=abs(sin(v.yaw))
      // Let a grounded boat reverse off the shelf without a teleport.
      const cross=side+(stat.w*nx+stat.d*nz)*.5
      const end=edge+(stat.w*nz+stat.d*nx)*.5
      const toward=cross>end?(v.x-cx)*vel.x:(v.z-cz)*vel.z
      const gap=-max(cross,end)
      v.aground=gap<.098&&toward>=0
      if(v.aground){
        const sx=cross>end?-Math.sign(v.x-cx):0
        const sz=cross>end?0:-Math.sign(v.z-cz)
        if(-(sx*vel.x+sz*vel.z)>2.4)rebound(v,sx,sz)
        else v.speed=v.lateral=0
      }
      // sin(π) leaves a tiny bank-normal component even when moving parallel.
      else if(gap<1.34&&toward>1e-8)v.speed*=Math.exp(-h*2.29*(1.34-gap))
    }
    if(v.kind==='voidwalker'&&prev.y<0&&prev.x>1595&&(inVault(prev.x,prev.z)||inTube(prev.x,prev.z))){
      const dx=Math.abs(v.x-1628),dz=Math.abs(v.z+1444)
      // Keep the full rotating hull clear of the 24 m launch hatch.
      // A climbing pilot can still steer inward from either side of the bay.
      if(prev.y>=-36&&Math.max(dx,dz)>3&&v.vy>=0){
        if(dx>3&&dx>Math.abs(prev.x-1628))v.x=prev.x
        if(dz>3&&dz>Math.abs(prev.z+1444))v.z=prev.z
        if(v.vy>0){
          const shift=Math.min(1,7*h/Math.max(dx,dz))
          v.x+=(1628-v.x)*shift;v.z+=(-1444-v.z)*shift
          v.vy=0
        }
      }
      if(inTube(v.x,v.z)&&v.z>=tunnelExit&&v.z>prev.z){
        const dest={...v,y:32,z:-1320}
        if(!obstacleAt(dest,stat,dest,bodies,poles,onPost)){
          v.y=32;v.z=-1320;v.warpSeq=(v.warpSeq||0)+1
          v.grounded=false
        }else{Object.assign(v,prev);v.speed=0}
      }else if(!inVault(v.x,v.z)&&!inTube(v.x,v.z)){
        Object.assign(v,prev);v.speed=v.lateral=0
      }
    }
    contain(v,stat,boat?banks:magnet||road&&v.grounded&&v.deploy<1?bounds:airBounds)
    let touch,sink,landingFloor
    if(extra?.marine)marineHeight(v,h,onImpact)
    else if(boat)v.y=channel.y
    else {
      const pad=ship&&overPad(v,ship,stat)
      const runway=pad||validLanding(v)
      const floor = pad?ship.y+padHeight:runway ? flightFloor(v,prev.y) : 1
      landingFloor=floor
      if((magnet||road&&v.grounded&&v.deploy<1)&&!runway){
        Object.assign(v,prev,{speed:-v.speed*.38,lateral:-v.lateral*.38,spin:0})
        onImpact(hypot(vel.x,vel.z),null)
        break
      }
      if(fixedWing(v.kind)){
        // Bent gear is drawn by the model, never fed into the following
        // touchdown's clearance or severity calculation.
        const target=v.y-floor>2.5?0:1
        v.gear=target+((v.gear??1)-target)*Math.exp(-6*h)
        if(abs(target-v.gear)<.0001)v.gear=target
      }
      if(v.vy>0||v.grounded)v._.contact=false
      if(v.kind!=='maglev'&&v.kind!=='lumen'&&runway&&!v.grounded&&!v._.contact&&v.vy<0&&v.y-floor<2.9){
        // Crossing a roof edge changes the support, not the sink rate.
        sink=max(0,-v.vy+(abs(floor-surface)<.5?(floor-surface)/h:0))
        const probe=touchdown(v,sink)
        if(v.y+v.vy*h<=floor+probe.clearance)touch={...probe,y:floor}
      }
      v.y = clamp(v.y + v.vy * h, floor, maxAltitude)
      if (v.y <= floor || v.y >= maxAltitude) v.vy = 0
    }
    let carried
    if(cargo?.length){
      // Advance the carrier and every parked airframe as one rigid transform.
      carried=cargo.map(b=>carry(b,prev,v))
      if(cargo.some((b,j)=>obstacleAt({...b,...carried[j]},footprint(b),b,bodies,poles,null,v))){
        Object.assign(v,prev,{speed:0,spin:0,vy:0,lateral:0})
        break
      }
    }
    const hit = obstacleAt(v,stat,prev,bodies,poles,onPost,null,cargo)
    if(carried&&hit){Object.assign(v,prev,{speed:0,spin:0,vy:0,lateral:0});break}
    if(!v.hp)break
    if (hit) {
      const speed = hypot(v.speed, v.lateral), climb = v.vy
      const obstacle = hit.kind ? hit : undefined
      const horizontal = { x: v.x, z: v.z, yaw: v.yaw }, y = v.y
      Object.assign(v, prev, { y })
      if (!boat && obstacleAt(v,stat,prev,bodies,poles)) {
        Object.assign(v, horizontal, { y: prev.y })
        v.vy = !obstacle&&climb>1 ? -.32*climb : 0
        if (obstacleAt(v,stat,prev,bodies,poles)){
          Object.assign(v, prev)
          if(!obstacle)rebound(v,hit.nx,hit.nz)
        }
        onImpact(abs(climb), obstacle, null, hit.building,hit)
      } else if(!obstacle){
        v.spin=0
        onImpact(rebound(v,hit.nx,hit.nz),undefined,null,hit.building,hit)
      } else {
        v.speed = speed > 4 ? -.1 * v.speed : 0
        v.spin = v.lateral = 0
        onImpact(speed, obstacle)
      }
    }else if(touch){
      v._.contact=true
      if(fixedWing(v.kind)&&touch.part==='gear'&&sink>=8.4&&touch.damage>0)v.gearBent=1
      // Cushion the remaining strut travel after the first point touches.
      v.vy*=.35
      v.lateral*=.42
      v.speed*=1-min(.57,touch.damage/stat.hp*.8)
      onImpact(sink,null,touch)
    }
    if(!v.hp)break
    v.grounded = boat ? v.kind!=='sub'&&v.kind!=='kraken'||v.y>=channel.y-.01 : validLanding(v) && v.y <= (hit?flightFloor(v):landingFloor) + .005 && abs(v.vy) < .1
    if(ship&&overPad(v,ship,stat)&&abs(v.y-ship.y-padHeight)<.006&&abs(v.vy)<.1){
      v.grounded=true;v.carrier=ship.id
    }else if(v.carrier){v.carrier=null;v.grounded=false}
    if(airLimit!==Infinity&&!v.grounded)limitTravel(v,airLimit)
    if (v.hp && !onMove(prev)) break
    if(carried)for(let j=0;j<cargo.length;j++)Object.assign(cargo[j],carried[j])
  }
}

export function bearing(a, b) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z
  const dist = hypot(x, y, z) || .0001
  return { x: x/dist, y: y/dist, z: z/dist, dist }
}

// Select the visible object under the view direction. A slightly wider
// retention cone avoids losing a moving target on a single input packet.
export function acquire(v, origin, aim, _actors, bodies, eligible, priority) {
  if (!aim?.aim) return
  const yaw = aim.yaw ?? v.yaw, pitch = aim.pitch || 0
  if (abs(wrap(yaw - v.yaw)) > 1.45) return
  const dx = sin(yaw)*cos(pitch), dy = sin(pitch), dz = cos(yaw)*cos(pitch)
  let best, score = Infinity, rank = -1
  function consider(a) {
    if (a === v || !a.seats || a.destroyed || !a.hp || a.protect) return
    if (eligible && !eligible(a)) return
    const d = bearing(origin, lockPoint(a))
    if (d.dist < 2 || d.dist > (fighter(v.kind)?(a.kind==='stealth'?216:360):(a.kind==='stealth'?108:180))) return
    const current = v.target === a.id
    const error = 1 - (dx*d.x + dy*d.y + dz*d.z)
    if (error > (fighter(v.kind) ? (current ? .078 : .030) : (current ? .035 : .014))) return
    const cost = error + d.dist * .00004 - (current ? .012 : 0)
    const tier=priority?.(a)??0
    if (tier<rank || tier===rank&&cost>=score || traceWall(origin, d) < d.dist) return
    for (const u of bodies) if (u !== v && u !== a && traceCar(origin, d, u) < d.dist) return
    best = a
    rank = tier
    score = cost
  }
  for (const body of bodies) consider(body)
  return best
}
