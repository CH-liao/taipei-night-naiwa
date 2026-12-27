import { roads, water, bounds } from './map.js'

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
export function curbHeight(x, z) {
  if (abs(x) > 103 || abs(z) > 103) return 0
  const u = abs(x - Math.round(x / 48) * 48), v = abs(z - Math.round(z / 48) * 48)
  const d = min(u,v)
  if (d < 6.28 || d > 7.04 || max(u,v) < 9.4 || abs(x) > 96 && u > v || abs(z) > 96 && v > u) return 0
  return .082 * min(1, (.38 - abs(d - 6.66)) / .28, (max(u,v) - 9.4) * 5)
}

export const streetProps = []
const buckets = new Map()
const cell = (x,z) => Math.floor(x/16) + 128 * Math.floor(z/16)
for (const [kind, spots] of [
  ['cone',[[16,5.8],[18,5.8],[20,5.8],[-5.65,16],[-5.65,18],[-5.65,20],
    [42.35,-19],[42.35,-21],[-28,42.42],[-26,42.42],[-90.25,-56],[-90.25,-58],
    [119,89.9],[122,89.9],[125,89.9],[89.8,174],[89.8,176],[-90.2,-138],[-90.2,-141]]],
  ['bin',[[30,-7.23],[7.28,29],[-7.25,-32],[55.27,-26],[-55.2,-13],[-30,55.23],
    [66,40.78],[76,-88.76],[-88.74,61],[88.74,-149],[103.26,173],[189,103.25]]]
]) for (const [x,z] of spots) {
  const item = { id: 'r' + streetProps.length, kind, x, z, y: 0, radius: kind==='bin'?.34:.19 }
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

// Integrate sprung height, fore-aft pitch and cross-axle roll. The tyre
// follows the contact patch immediately while the body has inertia. Sweep
// the patches with the car so even a fast crossing excites the springs.
export function suspension(v,stats,old,steps,dt) {
  const m=v._,axles=stats.axles
  const c=cos(v.yaw),s=sin(v.yaw)
  const flat=!!v.punctures
  const n=max(1,steps)
  const h=dt/n
  const rate=stats.performance?23:18
  const baseY=v.y
  for(let k=1;k<=n;k++){
    const x=old.x+(v.x-old.x)*k/n,z=old.z+(v.z-old.z)*k/n
    let lift=0,side=0,long=0
    for(let i=0;i<axles.length;i++){
      const [u,r,w]=axles[i]
      let offset=baseY>.3?0:curbHeight(x+c*u+s*w,z-s*u+c*w)
      if(flat)offset+=tyreRadius(v,i,r)-r
      lift+=offset
      side+=u<0?-offset:offset
      long+=w<0?offset:-offset
    }
    if(m.kick){lift+=m.kick;m.kick*=Math.exp(-h*20);if(m.kick<.0001)m.kick=0}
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
