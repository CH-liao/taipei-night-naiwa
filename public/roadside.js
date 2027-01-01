import { roads, water, bounds, ground } from './map.js'
import {regionRoads,parking} from './world-regions.js'
import {takeoff,inStuntPark,jumpGravity as gravity} from './stunts.js'

const { abs, min, max, sin, cos } = Math
export const shore = water[0].x + water[0].w / 2
export const motorBounds = bounds

// Raised, bevelled strips on the long edges of the old square blocks. Leave
// intersections and crossing ramps open. Sampling follows the same grid as
// the mesh instead of raycasting a decorative sidewalk on every physics step.
export const curbs = []
for (const a of roads) for (const b of roads.slice(1)) {
  for (const side of [-1, 1]) {
    curbs.push({ x: a + side * 6.66, z: b - 24, w: .32, d: 29 })
    curbs.push({ x: b - 24, z: a + side * 6.66, w: 29, d: .32 })
  }
}
// Generate drainage and service covers only on actual straight city
// segments. Share their positions with the instanced street renderer.
export const plates=[],drains=[]
let hardwareCells
function furniture(){
  if(hardwareCells)return hardwareCells
  hardwareCells=new Map()
  function index(o){
    const u=Math.floor(o.x/32),v=Math.floor(o.z/32)
    const a=Math.ceil(o.w/64),b=Math.ceil(o.d/64)
    for(let i=u-a;i<=u+a;i++)for(let j=v-b;j<=v+b;j++){
      const key=i+j*256
      if(!hardwareCells.has(key))hardwareCells.set(key,[])
      hardwareCells.get(key).push(o)
    }
  }
  for(const r of regionRoads){
    if(!['road','boulevard','oneway'].includes(r.type))continue
    const x=(r.x1+r.x2)*.5,z=(r.z1+r.z2)*.5
    const across=r.z1===r.z2,len=across?r.x2-r.x1:r.z2-r.z1
    if(len<37||len>161||abs(x)<110&&abs(z)<110||abs(ground(x,z,0))>.05)continue
    const boundsX=across?len/2:r.w/2+1,boundsZ=across?r.w/2+1:len/2
    if(parking.some(p=>abs(p.x-x)<boundsX+7&&abs(p.z+21-z)<boundsZ+29))continue
    for(const s of [-1,1]){
      const side=s*(r.w/2+.24)
      const o={x:x+(across?0:side),z:z+(across?side:0),w:across?len-24:.32,d:across?.32:len-24}
      curbs.push(o);index(o)
      const drain={x:x+(across?0:side*.82),z:z+(across?side*.82:0),w:across?4:1.4,d:across?1.4:4,well:true}
      drains.push(drain);index(drain)
    }
    const plate={x:x+(across?8:3.16),z:z+(across?3.16:8),w:1,d:1,cover:true}
    plates.push(plate);index(plate)
  }
  return hardwareCells
}
export function roadFixtures(){furniture();return {plates,drains}}
function extras(x,z,type){
  const list=furniture().get(Math.floor(x/32)+256*Math.floor(z/32))
  if(list)for(const p of list){
    if((p.cover?1:p.well?2:0)!==type)continue
    const a=abs(x-p.x),b=abs(z-p.z)
    if(a>p.w*.5+.12||b>p.d*.5+.12)continue
    if(type===1)return .019*max(0,min(1,(.46-Math.hypot(a,b))*9))
    if(type===2)return max(0,1-(a*2/p.w)**2-(b*2/p.d)**2)
    return .082*min(1,(p.w*.5+.12-a)*6,(p.d*.5+.12-b)*6)
  }
  return 0
}
export function depression(x,z){
  return extras(x,z,2)
}
export function curbHeight(x, z) {
  if (abs(x) > 103 || abs(z) > 103) return extras(x,z,0)
  const u = abs(x - Math.round(x / 48) * 48), v = abs(z - Math.round(z / 48) * 48)
  const d = min(u,v)
  if (d < 6.28 || d > 7.04 || max(u,v) < 9.4 || abs(x) > 96 && u > v || abs(z) > 96 && v > u) return 0
  return .082 * min(1, (.38 - abs(d - 6.66)) / .28, (max(u,v) - 9.4) * 5)
}

// Raised anti-skid service plates in the outer lanes and steel finger
// joints across the flat bridge spans. Also sampled by rendered tyres.
export function hardware(x,z,y=0){
  if(y>12.8&&y<13.6&&x>=-255&&x<=-81&&[432,-480,-864,840].some(b=>abs(z-b)<8.7)){
    return .024*max(0,1-abs(x-24*Math.round(x/24))/.19)
  }
  if(abs(y)>.26)return 0
  if(abs(x)>99||abs(z)>94)return extras(x,z,1)
  const dx=x-48*Math.round(x/48)-3.16,dz=z-48*Math.floor(z/48)-17.2
  return .019*max(0,min(1,(.46-Math.hypot(dx,dz))*9))
}
export function wheelHeight(x,z,y){
  if(!Number.isFinite(x+z))return 0
  return (y>.3?0:curbHeight(x,z))+hardware(x,z,y)
}
export const streetProps = []
// Fixed anchors are ordered after legacy props so existing ids do not shift.
// Outside travel lanes, crosswalks, doorway thresholds and signal posts.
const deliveries=[[-88.67,-127.78],[-88.67,-31.78],[-88.67,64.22],[-88.67,160.22],
  [-55.33,-174.17],[-40.67,-126.17],[-55.33,-78.17],[-40.67,-30.17],[-55.33,17.83],
  [-40.67,65.83],[-55.33,113.83],[-40.67,161.83],[-55.33,209.83],[-7.33,-172.56],
  [7.33,-124.56],[-7.33,-76.56],[7.33,-28.56],[7.33,67.44],[-7.33,79.56],[7.33,163.44],
  [-7.33,211.44],[40.67,-170.95],[55.33,-122.95],[40.67,-74.95],[40.67,21.05],
  [55.33,69.05],[40.67,77.05],[55.33,165.05],[40.67,213.05],[88.67,-169.34],
  [103.33,-121.34],[88.67,-73.34],[103.33,-25.34],[88.67,22.66],[103.33,70.66],
  [103.33,166.66],[88.67,214.66],[136.67,-167.73],[151.33,-119.73],[136.67,-71.73],
  [151.33,-23.73],[136.67,24.27],[151.33,72.27],[136.67,120.27],[151.33,168.27],
  [136.67,216.27],[184.67,-166.12],[199.33,-118.12],[184.67,-70.12],[199.33,-22.12],
  [184.67,25.88],[199.33,73.88],[184.67,121.88],[199.33,169.88],[184.67,217.88]]
export const propResponse={
  cone:{radius:.19,retained:.988,kick:.12,max:8,gain:.78,spin:6.5,bounce:.26},
  bin:{radius:.34,retained:.94,kick:.25,max:5,gain:.48,spin:4.3,bounce:.26},
  carton:{radius:.26,retained:.995,kick:.065,max:9,gain:.86,spin:8.3,bounce:.11},
  can:{radius:.07,retained:.999,kick:.02,max:11,gain:.94,spin:13,bounce:.44},
  sack:{radius:.22,retained:.994,kick:.073,max:6,gain:.71,spin:7,bounce:.064},
  chair:{yieldSpeed:.74,radius:.31,retained:.974,kick:.14,max:7,gain:.69,spin:5.7,bounce:.33},
  table:{yieldSpeed:1.24,radius:.42,retained:.951,kick:.18,max:6,gain:.49,spin:5,bounce:.19},
  cycle:{radius:.41,retained:.969,kick:.17,max:7,gain:.56,spin:4.9,bounce:.24},
  crate:{yieldSpeed:1.37,radius:.39,retained:.945,kick:.22,max:4,gain:.54,spin:4.3,bounce:.14},
  panel:{yieldSpeed:1.31,radius:.41,retained:.9,kick:.28,max:4,gain:.41,spin:3.2,bounce:.27},
  barrier:{yieldSpeed:1.82,radius:.37,retained:.91,kick:.29,max:4,gain:.37,spin:3.7,bounce:.19}
}
const buckets = new Map()
const cell = (x,z) => Math.floor(x/16) + 128 * Math.floor(z/16)
for (const [kind, spots] of [
  ['cone',[[16,5.8],[18,5.8],[20,5.8],[-5.65,16],[-5.65,18],[-5.65,20],
    [42.35,-19],[42.35,-21],[-28,42.42],[-26,42.42],[-90.25,-56],[-90.25,-58],
    [119,89.9],[122,89.9],[125,89.9],[89.8,174],[89.8,176],[-90.2,-138],[-90.2,-141]]],
  ['bin',[[30,-7.23],[7.28,29],[-7.25,-32],[55.27,-26],[-55.2,-13],[-30,55.23],
    [66,40.78],[76,-88.76],[-88.74,61],[88.74,-149],[103.26,173],[189,103.25]]],
  ['carton',deliveries.filter((_,i)=>i%3).flatMap(([x,z],i)=>i%2?[[x,z],[x,z+.64]]:[[x,z]])],
  ['barrier',deliveries.filter((_,i)=>!(i%3))],
  ...['can','sack','table','cycle','crate','panel','chair'].map((kind,n)=>[kind,
    deliveries.filter((_,i)=>i%6===(n===6?2:n)).map(([x,z])=>[x,z-(n===6?2.32:1.28)])])
]) for (const [x,z] of spots) {
  const item = { id: 'r' + streetProps.length, kind, x, z, y: 0, radius:propResponse[kind].radius }
  streetProps.push(item)
  for(let i=-4;i<=4;i+=8) for(let j=-4;j<=4;j+=8) {
    const k=cell(x+i,z+j)
    if(!buckets.has(k))buckets.set(k,new Set())
    buckets.get(k).add(item)
  }
}
export const nearbyProps = v => abs(v.y)<.45 && buckets.get(cell(v.x,v.z))

export const fullPressure = Object.freeze([1,1,1,1])
export const healthParts = { punctures:0, pressure:fullPressure, lightsBroken:0,
  sinking:0, spring:0, pitchRoad:0, bankRoad:0 }
export function deflate(v,dt) {
  if(!v.punctures)return
  let next
  for(let i=0;i<v.pressure.length;i++)if((v.punctures & (1<<i)) && v.pressure[i]>0){
    next??=v.pressure.slice()
    next[i]=max(0,v.pressure[i]-dt*.72)
  }
  if(next)v.pressure=next
}
export function tyreRadius(v,i,r){
  return r*(1-.21*(1-(v.pressure?.[i]??1)))
}

// Called after suspension, with the pre-sweep position in old. Store vertical
// speed in world coordinates and clearance separately. Re-projecting on each
// tick allows the road to rise under a wheel without launching a second jump.
const preload={mammoth:3.78,buggy:3.08,military:2.45,dirtbike:4.35}
export function jumpCommand(v,input){
  return !!(input?.jump&&input.sprint&&preload[v.kind])
}
export function roadJump(v,old,input,dt){
  if(!(dt>0)||!old||v.roll||v.sinking)return 0
  const pace=abs(v.speed),lift=v.lift||0
  const base=v.y-(v.spring||0)
  const prev=old.y-lift
  const impulse=preload[v.kind]
  const pressed=jumpCommand(v,input)
  const hop=pressed&&!v.jumpHeld&&pace>=4
  v.jumpHeld=pressed
  const rise=base-ground(old.x,old.z,prev)
  const travel=Math.hypot(v.x-old.x,v.z-old.z)
  const grade=travel>.01&&abs(rise)<.4*travel?rise/travel:0
  const ramp=v.takeoffGrade||0
  v.takeoffGrade=lift?0:grade
  let up=v.liftSpeed||0
  let seconds=dt,departure=lift?old.y:v.y
  if(!lift){
    const park=inStuntPark(v.x,v.z)
    const lip=park&&Math.abs(v.x-old.x)>14*dt&&takeoff(old,v)
    if(v._?.stunt)v._.stunt=null
    // An actual uphill crest is necessary for a passive launch. A curb or
    // ordinary braking bounce must not start a ballistic arc.
    const crest=!park&&ramp>.072&&grade<ramp-.055&&pace>14&&travel>.01
    if((!hop&&!crest&&!lip)||v.surface==='water'||v.float>.02)return 0
    // Only the sprung mass rebounds over a smooth crest. Sharp drops
    // continue to accelerate under gravity after leaving the road.
    if(lip){
      // The launch tangent acts on longitudinal motion, not on a sideways
      // drift. Integrate only the fraction of this frame past the lip.
      up=min(6.8,lip.slope*abs(v.x-old.x)/dt)
      departure=lip.height+(v.spring||0)
      seconds=dt*(1-lip.t)
      if(v._)v._.stunt=lip
    }else up=hop?impulse:min(5.4,ramp*pace*.88)
    v.takeoffGrade=0
  }
  const height=departure+(up-gravity*seconds*.5)*seconds
  up-=gravity*seconds
  if(height<=v.y){
    v.lift=v.liftSpeed=v.flightPitch=0
    const force=max(0,-up)
    if(v._)v._.bounce=-min(1.74,force*.284)
    const start=v._?.stunt
    if(start){
      // Interpolate the ground contact inside this frame rather than
      // counting the full last tick as flight.
      const f=lift/(lift+v.y-height||1)
      const x=old.x+(v.x-old.x)*f,z=old.z+(v.z-old.z)*f
      v._.stuntDistance=Math.hypot(x-start.x,z-start.z)
      v._.stunt=null
      // The yielding landing surface absorbs part of the impact after
      // the suspension has already received the full vertical impulse.
      if(inStuntPark(x,z))return force*.52
    }
    return force
  }
  v.lift=height-v.y
  v.liftSpeed=up
  const trick=impulse?max(-1,min(1,(input?.z||0))):0
  const target=-Math.atan2(up,max(9,pace))*.56-trick*(v.kind==='dirtbike'?.23:.094)
  const pitch=v.flightPitch||0
  v.flightPitch=(pitch+(target-pitch)*(1-Math.exp(-8*dt)))*min(1,v.lift*5)
  v.y=height
  return 0
}

// Integrate sprung height, fore-aft pitch and cross-axle roll. The tyre
// follows the contact patch immediately while the body has inertia. Sweep
// the patches with the car so even a fast crossing excites the springs.
export function suspension(v,stats,old,steps,dt) {
  const m=v._,axles=stats.axles
  const c=cos(v.yaw),s=sin(v.yaw)
  const n=max(1,steps)
  const h=dt/n
  // Ride height belongs to the sprung chassis. The server and local
  // prediction move the seats and glazing together, never the tyre contact.
  const kit=stats.performance&&stats.pillars?v.kit|0:0
  const firm=!!(kit&16384)
  const drop=kit&16?.025:0
  const rate=v.kind==='mammoth'?15:firm?30:stats.performance?23:18
  const baseY=v.y
  const links=m.links??=[]
  for(let k=1;k<=n;k++){
    const x=old.x+(v.x-old.x)*k/n,z=old.z+(v.z-old.z)*k/n
    let lift=0,side=0,long=0
    for(let i=0;i<axles.length;i++){
      const [u,,w]=axles[i]
      const collapse=abs(u)>0&&v.punctures?Math.min(.075,axles[i][1]-tyreRadius(v,i,axles[i][1])):0
      const target=wheelHeight(x+c*u+s*w,z-s*u+c*w,baseY)-collapse
      const leg=links[i]??={offset:0,velocity:0}
      const failed=v.struts&(1<<i)
      const stiffness=rate*(failed?1.43:collapse?2.18:3.72)
      // Implicit spring / damper keeps short-wheelbase landings bounded.
      const travel=target-leg.offset-(failed?.067:0)
      leg.velocity=(leg.velocity+h*stiffness*stiffness*travel)/
        (1+h*stiffness*((failed?.36:1.32)+h*stiffness))
      leg.offset+=leg.velocity*h
      if(abs(travel)<.00001&&abs(leg.velocity)<.0005){leg.offset=target-(failed?.067:0);leg.velocity=0}
      const offset=leg.offset
      lift+=offset
      side+=u<0?-offset:offset
      long+=w<0?offset:-offset
    }
    if(m.kick){lift+=m.kick*(firm?.67:1);m.kick*=Math.exp(-h*20);if(m.kick<.0001)m.kick=0}
    lift-=drop*axles.length
    if(!lift&&!side&&!long&&!v.spring&&!v.bankRoad&&!v.pitchRoad&&!m.bounce&&!m.cross&&!m.dive)continue
    spring(v,'spring','bounce',lift/axles.length,rate,h)
    spring(v,'pitchRoad','dive',2*long/(axles.length*(axles[0][2]-axles[1][2])),rate,h)
    if(axles.length>=4)spring(v,'bankRoad','cross',side/(axles.length*abs(axles[0][0])),rate,h)
  }
  v.y=baseY+v.spring
}
function spring(v,key,speed,target,rate,h){
  const m=v._
  const velocity=((m[speed]||0)+(target-v[key])*h*rate*rate)/(1+1.14*h*rate)
  m[speed]=velocity
  v[key]+=velocity*h
  if(abs(velocity)<.002&&abs(v[key]-target)<.00015){v[key]=target;m[speed]=0}
}
