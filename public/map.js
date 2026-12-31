import {shellFoundation} from './sky-collision.js'
import {hollowBuildings} from './site-layout.js'
import {roadFixtures} from './road-fixtures.js'
import {outerMarinas} from './neo.js'
import {indexLot} from './sky-collision.js'
import {worldBounds,solids,regionAt,riverAt,surface,decor as roadDecor} from './world-regions.js'
import {vendors} from './urban.js'
import {districtShops} from './arena.js'
// Metres. Road centres are spaced 48 m apart. Both simulation and scenery use these footprints.
export const roads = [-96, -48, 0, 48, 96]
export const bounds = worldBounds
export const airBounds = {minX:-2500,maxX:2500,minZ:-2500,maxZ:2500,maxY:500}
// Guard plane below the deepest basement and the sea floor.
export const rayFloor=-16
export const worldDiagonal=Math.hypot(airBounds.maxX-airBounds.minX,airBounds.maxZ-airBounds.minZ,airBounds.maxY-rayFloor)
import {waters,seaPiers,isRiver} from './world-coast.js'
export const water=waters
export const marinas=['北門渡口','大稻埕碼頭','南岸水門','燈港渡口'].map((name,i)=>({
  x:-105.1,z:[-246,-7,188,265][i],name
}))
marinas.push(...outerMarinas,...seaPiers)
export const expressRoads=[]
function road(x1,z1,x2,z2,w=13){expressRoads.push({x1,z1,x2,z2,w})}
for(const z of [-288,-192,192,288])road(-96,z,288,z,15)
for(const x of [-96,96]){
  road(x,-288,x,-96)
  road(x,96,x,288)
}
for(const x of [192,288])road(x,-288,x,288,15)
for(const z of roads)road(96,z,288,z)
for(const x of [-48,48])road(x,-192,x,-96)
road(0,162,0,288)
export const venues=[
  ['station','北門驛站',-28,-213],['works','南港機廠',231,-24],
  ['port','燈港貨棧',78,242],['studio','松菸工坊',151,132]
].map(([id,name,x,z])=>({id,name,x,z,door:{x,z:z+8},shell:[],fixtures:[],props:[]}))
export const combatWings=['jet','stealth','mirage','vtol','b2']
export const docks = [
  {kind:'heli',pad:['heli','gunship','skycar','hoverbike'],x:61,y:0,z:120,yaw:0},
  {kind:'jet',x:-78,y:0,z:144,yaw:Math.PI/2,rotation:combatWings},
  {kind:'boat',x:-109.3,y:water[0].y,z:-7,yaw:-.09},
  {kind:'hoverbike',pad:['hoverbike','jetpack','skycar'],x:0,y:0,z:116,yaw:0}
]
export const spawn = { x: 16, z: -8.1, yaw: Math.PI }
export const spawns = [
  spawn, { x: 18, z: -8.1, yaw: Math.PI }, { x: 27, z: -8.1, yaw: Math.PI },
  { x: 8.3, z: -29, yaw: Math.PI / 2 }, { x: -8.3, z: -15, yaw: -Math.PI / 2 },
  { x: 56, z: -18, yaw: Math.PI / 2 }, { x: -56, z: 14, yaw: -Math.PI / 2 },
  { x: 22, z: 6.4, yaw: 0 }
]
export const shops = [
  { id: 'ximen', type: 'food', x: 16, z: -14.5 },
  { id: 'forge', type: 'arms', x: 31, z: -14.5 },
  { id: 'wharf', type: 'food', x: -32, z: 33.5 },
  { id: 'east', type: 'arms', x: 79, z: 33.5 },
  ...districtShops,
  { id: 'garage', type: 'garage', x: 24, z: -77, yaw: 0 }
]
// Keep static showroom geometry out of the shop records sent over the wire.
export const garage = { ...shops.at(-1), door:{x:24,z:-62.5}, displays:[] }
export const deliveries = [16,32].map(x=>({x,z:-59.5,yaw:0}))
export function district(x, z) {
  if(riverAt(x,z))return isRiver(x,z)?'淡水河航道':'夜線外海'
  if(x< -106||x>302||z< -302||z>310||x>=-86&&x<=-10&&z>=299)return regionAt(x,z).name
  if (z < -106) return '北門驛區'
  if (z > 162) return '燈港物流區'
  if (x > 106) return z>96?'松菸工藝區':'南港機廠區'
  if (z > 106) return '夜線機場'
  if (x < -55) return '河濱公路'
  if (x > 47 || (x > 0 && z < -48)) return '信義街區'
  if (x < 0 && z < 48) return '大稻埕'
  return '西門街區'
}

export const walls = [], buildings = [], walks = [], routes = [], interiors = {}
function wall(x, z, w, d, h, base = 0) {
  const rect = { x, z, w, d, h, base }
  walls.push(rect)
  return rect
}
function block(x, z, w, d, h) {
  buildings.push(wall(x, z, w, d, h))
}
// Keep the river edge free for lifts and the sight line to the helm.
// The support, fascia, lettering and camera use the same shore setback.
export const quaySignX=-103.8
for(const {z} of marinas.slice(0,4)){
  for(const s of [-1,1])wall(quaySignX,z+s*3.72,.12,.12,3.42)
  wall(quaySignX,z,.18,7.85,.24,3.24).shopSign=true
  wall(quaySignX,z,.27,4.87,1.22,2.6).shopSign=true
}
export const benches = [[24,-10.15],[61,-17],[-24,38],[-61,38],[-61,-41]].map(([x,z]) => {
  wall(x, z, 2, .64, .42)
  wall(x, z - .287, 2, .066, .425, .42)
  return {x, y:.42, z, yaw:0}
})
for (const shop of shops) {
  const { x, z } = shop
  if (shop.type === 'garage') {
    const hall = interiors.garage = [
      wall(24,-84.35,26,.3,5.4),wall(11.15,-73.5,.3,22,5.4),wall(36.85,-73.5,.3,22,5.4),
      wall(16.1,-62.61,10.2,.22,5.4),wall(31.9,-62.61,10.2,.22,5.4),
      wall(x,z+.85,3.5,.55,.8),wall(24,-73.5,26,22,4.1,5.4),
      wall(24,-62.61,5.6,.22,1.5,3.9)
    ]
    // Fixed exhibits face inward. Each has its own low bonnet and tall
    // cabin so the third-person camera cannot clip through the roof.
    const models=[
      ['sport',4.42,2.16,1.29,.521],['apex',4.56,2.18,1.18,.351],['gt',4.88,2.16,1.29,.554],
      ['rally',4.30,2.17,1.929,.684],['nova',4.73,2.18,1.22,.478],['viper',4.68,2.18,1.285,.448]
    ]
    models.forEach(([kind,length,width,height,nose],i)=>{
      const side=i<3?1:-1, yaw=side*Math.PI/2
      const x=24-8*side, z=-79.2+(i%3)*5.7
      const view={x:x+side*4.35,z:z+.82,yaw:Math.atan2(-side*4.35,-.82)}
      garage.displays.push({kind,x,y:0,z,yaw,view})
      hall.push(wall(x,z,length,width,nose),
        wall(x-side*.21,z,length*.84,width*.98,.97-nose,nose),
        Object.assign(wall(x-side*.14,z,length*.63,width*.85,height-.97,.97),{exhibit:true}))
    })
    continue
  }
  interiors[shop.id] = [
    wall(x, z - 5.35, 10, .3, 4), wall(x - 4.85, z - 1, .3, 9, 4),
    wall(x + 4.85, z - 1, .3, 9, 4),
    wall(x - 3.5, z + 3.4, 3, .2, 4), wall(x + 3.5, z + 3.4, 3, .2, 4),
    wall(x, z + .85, 3.5, .55, .8), wall(x - 4.3, z - 1.5, .8, 6, 1.8),
    wall(x + 4.3, z - 1.5, .8, 6, 1.8)
  ]
  wall(x, z - 1, 10, 9, shop.type === 'food' ? 10 : 14, 4)
  // The canopy projects beyond the front glass. Keep the doorway clear.
  // city.js builds this fascia and blade for both legacy and district
  // shops. The lettering atlas is the only part that depends on name.
  wall(x,z+3.81,10.1,1,1.29,2.875).shopSign=true
  wall(x+(shop.type==='food'?-4.6:4.6),z+4.57,1.08,.36,4.44,2.6).shopSign=true
}
function loop(x, z, dx, dz = dx) {
  return [{x:x-dx,z:z+dz},{x:x+dx,z:z+dz},{x:x+dx,z:z-dz},{x:x-dx,z:z-dz}]
}
// The old tea warehouse opens onto the riverside road and the lane behind it.
export const warehouse = {x:-31.5, z:-64.5, shell:[], crates:[]}
for (const side of [-1,1]) {
  const {x,z,shell,crates} = warehouse
  shell.push(wall(x,z+side*5.35,11,.3,4.2))
  for (const end of [-1,1]) {
    shell.push(wall(x+end*5.35,z+side*3.8,.3,3.4,4.2))
    crates.push(wall(x+end*2.74,z+side*3.27,2,2,end===side ? 1.8 : .9))
  }
}
warehouse.shell.push(wall(warehouse.x,warehouse.z,11,11,.29,4.2))
for(const v of vendors){
  v.counter=wall(v.x,v.z+.8*v.side,1.98,.5,.88)
  v.awning=wall(v.counter.x,v.counter.z,2.24,1.08,.19,2.20)
  for(const s of [-1,1])wall(v.x+.94*s,v.counter.z,.063,.077,1.4,.83)
}
// Double-ended halls: the same slabs define physical cover, optical
// occlusion and the escape route from either side of each neighbourhood.
for(const {x,z,shell,fixtures,props,id} of venues){
  for(const side of [-1,1]){
    shell.push(wall(x+side*9.84,z,.32,16,5.6),wall(x,z+side*7.84,5.2,.32,1.6,4))
    for(const end of [-1,1]){
      shell.push(wall(x+end*6.3,z+side*7.84,7.4,.32,5.6))
      const [w,d,h]=id==='station'?[4,.8,.48]:id==='works'?[2.4,4.1,1.2]:
        id==='port'?[3,2.6,end===side?2.7:1.35]:[4.1,1.5,.93]
      fixtures.push(wall(x+side*6,z+end*3,w,d,h))
      if(id==='station')props.push(wall(x+side*6,z+end*3.35,4,.11,.41,.48))
      if(id==='works')props.push(wall(x+side*6,z+end*3,1.57,2.66,.84,h))
      if(id==='studio')props.push(wall(x+side*6,z+end*3.38,2.31,.16,1.27,h))
    }
  }
  shell.push(wall(x,z,20,16,.39,5.6))
}
// Keep a clear departure corridor through x=0, x=61 and z=144.
export const outskirts=[]
function skylineBlock(x,z,w,d,h){
  outskirts.push(wall(x,z,w,d,h))
  if(h<=20)return
  const variant=Math.floor(h*1.3)%5,ledge=variant%2?.62:.85
  wall(x,z,w*ledge,d*ledge,2.7,h)
  if(variant===3||variant===1)wall(x-1,z,w*.43,d*.51,2,h+2.51)
  if(h>32)wall(x,z,.2,.2,5,h+2.5)
}
for(let i=0;i<12;i++){
  const x=-75+i*30
  if(x<82&&Math.abs(x-48)>14&&Math.abs(x+48)>14&&Math.abs(x-5)>21)
    skylineBlock(x,-123,14,18,9+i*17%32)
  if(x<190&&Math.abs(x)>11&&Math.abs(x-96)>14&&Math.abs(x-61)>13)
    skylineBlock(x,173,16,14,12+i*19%22)
}
for(let i=0;i<10;i++){
  const z=-120+i*24
  for(const x of [122,169,264]){
    if(z%48===0&&z<120)continue
    skylineBlock(x,z,16,18,x===122?24+(i*13)%32:10+(i*17)%14)
  }
}
for(const z of [-261,-224,-159,225,263])for(const x of [-70,-22,23,74,119,165,218,261]){
  if(z===-224&&x===-22||z===225&&x===74)continue
  skylineBlock(x,z,26,16,7+(x+z+496)*7%12)
}
for(const x of [214,267])for(const z of [117,171])skylineBlock(x,z,25,16,8+z%11)
// Across the river the tea warehouses alternate with stepped flats and
// offices. All remain inside the former 15 x 18 m sites, clear of the quay.
const quayHeights=[8,16,25,12,10,35,14,19,8,12,23,9,15,27,11,8,18,32,12,21,10,14,25,9,19,11]
for(const [i,h] of quayHeights.entries()){
  const tower=h>20
  skylineBlock(-218,(i-12)*25,tower?14:10+i*7%6,tower?13+i%5:12+i*5%7,h)
}
// The podium and street-level collision use the same setbacks.
export const taipei101={x:528,z:-131,name:'台北 101',base:22,module:24,roof:214,tip:236,width:23.6}
export const podium101=Array.from({length:4},(_,i)=>{
  const {x,z,width,base}=taipei101,w=width-.56*i
  const tier=wall(x,z,w,w,base/4,i*base/4)
  tier.noLanding=true
  return tier
})
// Match each flared bay in four bands.
for(let j=0;j<8;j++)for(let i=0;i<4;i++){
  const w=taipei101.width*(.82+.18*(i+1)/4)
  const slab=wall(taipei101.x,taipei101.z,w,w,6,taipei101.base+j*taipei101.module+i*6)
  if(j!==7||i!==3)slab.noLanding=true
}
for(let i=0;i<3;i++){
  const w=(8-2*i)*taipei101.width/12.52
  wall(taipei101.x,taipei101.z,w,w,3,taipei101.roof+3*i)
}
wall(taipei101.x,taipei101.z,1.6,1.6,4,taipei101.roof+9)
wall(taipei101.x,taipei101.z,.4,.4,9,taipei101.roof+13)
// Keep the busiest street first even in low-population rooms.
for (const x of [24, -24, 72, -72]) {
  for (const z of [-24, 24, -72, 72]) {
    if (x !== -72) {
      walks.push(loop(x, z, 15.7))
      routes.push(loop(x, z, 21).reverse())
    } else {
      walks.push(loop(-87.5, z, 1.3, 15.7))
    }
    if (x === -72 || (x === 24 && z === -72)) continue
    if (x === 72 && z === -24) {
      block(78, -30, 14, 14, 60)
      block(79, -14, 12, 6, 5)
      continue
    }
    const h = district(x, z) === '大稻埕' ? 7 : district(x, z) === '信義街區' ? 24 : 14
    const hasShop = shops.filter(s => Math.abs(s.x - x) < 14 && Math.abs(s.z - z) < 14)
    for (const side of [-1, 1]) {
      const cx = x + side * 7.5
      block(cx, z - 7.5, 11, 11, h + ((x + side * z + 192) % 7) * h / 6)
      if (cx === warehouse.x && z + 7.5 === warehouse.z) continue
      if (!hasShop.some(s => Math.abs(s.x - cx) < 6)) {
        block(cx, z + 7.5, 11, 11, h + ((z - side * x + 192) % 9) * h / 8)
      }
    }
  }
}
// These upper volumes match the city block models, including the stepped
// Xinyi mechanical floors. Thin masts and vents obstruct but never support.
buildings.forEach(({x,z,w,d,h},i)=>{
  wall(x,z,w+.35,d+.35,.27,h)
  const area=district(x,z)
  if(area==='信義街區'){
    wall(x,z,w*.8,d*.78,1.935,h)
    if(i%3===0){
      wall(x,z,w*.65,d*.59,2.51,h+1.935)
      wall(x,z,w*.69,d*.63,.31,h+4.435)
    }else if(i%3===1){
      wall(x,z,w*.79,d*.88,.495,h+1.935).noLanding=true
      for(let j=-1;j<=1;j++)wall(x+j*2.75,z,.12,d*.76,.84+j*.38,h+1.66-j*.19).noLanding=true
    }else for(let j=-1;j<=1;j++)wall(x+j*2.75,z,2,d*.43,1.15,h+1.765).noLanding=true
    if(h>32)wall(x+1.5,z,.24,.24,7.755,h+.5).noLanding=true
  }else if(area==='大稻埕'){
    wall(x,z,w+.8,d,.74,h+.27).noLanding=true
    wall(x,z,w+1,.45,.65,h+1).noLanding=true
  }else{
    wall(x+1,z,1.57,1.57,2.3,h+.14).noLanding=true
    wall(x-2,z-2,.13,.13,1.18,h+.27).noLanding=true
  }
})
// Keep the through lane outside local block traffic. The waterfront scooter takes both ramps.
routes.push(loop(0, 0, 98.5), loop(-85.25, 0, 7.75, 93).reverse())
for (const z of [-24, 24, -72, 72]) walks.push(loop(-61, z, 3, 15.7))

// Array positions are the public vehicle ids. Keep the everyday cars beside
// the starts and use separated, signed curbside bays for performance cars.
export const parked = [
  { x: 20, z: -5.28, yaw: Math.PI / 2, kind: 'sedan' },
  { x: 24, z: -5.85, yaw: Math.PI / 2, kind: 'bike' },
  { x: 27, z: -5.85, yaw: Math.PI / 2, kind: 'bike' },
  { x: 34, z: 53.35, yaw: -Math.PI / 2, kind: 'sport' },
  { x: -5.3, z: -28, yaw: 0, kind: 'patrol' },
  { x: -21, z: 5.3, yaw: -Math.PI / 2, kind: 'suv' },
  { x: -31, z: 42.7, yaw: Math.PI / 2, kind: 'bike' },
  { x: -53.3, z: 27, yaw: 0, kind: 'taxi' },
  { x: -53.3, z: -65, yaw: 0, kind: 'sport' },
  { x: -101.3, z: 23, yaw: 0, kind: 'sport' },
  { x: -66, z: -90.7, yaw: -Math.PI / 2, kind: 'bike' },
  { x: 80, z: -42.65, yaw: Math.PI / 2, kind: 'sport' },
  { x: 67, z: 42.65, yaw: Math.PI / 2, kind: 'gt' },
  { x: 53.3, z: 29, yaw: Math.PI, kind: 'patrol' },
  { x: 25, z: 5.35, yaw: -Math.PI / 2, kind: 'bike' },
  { x: 31, z: 90.7, yaw: Math.PI / 2, kind: 'sedan' },
  { x: 53.35, z: -21, yaw: Math.PI, kind: 'bike' },
  { x: 14, z: 42.65, yaw: Math.PI / 2, kind: 'apex' },
  { x: 5.35, z: 69, yaw: Math.PI, kind: 'viper' },
  { x: 31, z: -53.35, yaw: Math.PI / 2, kind: 'nova' },
  { x: -23, z: -42.65, yaw: Math.PI / 2, kind: 'gt' },
  { x: -19, z: 53.35, yaw: -Math.PI / 2, kind: 'rally' },
  { x: -42.65, z: -18, yaw: Math.PI, kind: 'rally' },
  { x: -38, z: 5.35, yaw: -Math.PI / 2, kind: 'taxi' },
  { x: -101.35, z: 69, yaw: 0, kind: 'viper' },
  { x: -101.35, z: -24, yaw: 0, kind: 'nova' },
  { x: 84, z: -5.35, yaw: Math.PI / 2, kind: 'apex' }
]

export const flyoverX = -75
export const bridgeHeight = z => Math.min(5.6, Math.max(0, (89 - Math.abs(z)) * .2))
export function ground(x, z, oldY = 0) {
  if(x< -106||x>302||z< -302||z>310)return surface(x,z,oldY)
  const h = bridgeHeight(z)
  // Stay on the lower road when entering the viaduct from below.
  return Math.abs(x - flyoverX) < 5.7 && oldY >= h - .7 ? h : 0
}
export const piers = [-59, -37, -12, 12, 37, 59].map(z => wall(flyoverX, z, 2.5, 1.8, 5.55))
const viaduct=wall(flyoverX, 0, 11.4, 118, .64, 4.96)
for(const part of [...piers,viaduct])part.viaduct=true
// Fixed rail lamps are mounted on the deck, never on the street below it.
// Match both the shaft and the arm of the fixtures in city.js.
for(let z=-84;z<92;z+=14){
  const base=bridgeHeight(z),x=flyoverX-5.58
  const id='bridge-lamp-'+z
  wall(x,z,.11,.11,5.1,base).post=id
  wall(x,z,1.35,.35,.1,base+5.05).post=id
}
export const skywalk = wall(54, -31, 34, 3, 3.2, 6.74)
export const arcades = [-24,24].map(x => {
  const clearance=x<0?3.16:2.89
  return {
    canopy:wall(x,9.06,26,3.91,.25,clearance),
    pillars:[-11,-6,6,11].map(dx=>wall(x+dx,7.32,.32,.32,clearance+.11))
  }
})
// Keep the bus stops on the building side of the through footpath, with
// open fronts and two exits. Every solid has the same footprint as the model.
export const busStops=[[-10,-24],[38,24],[58,72],[-10,78]].map(([x,z])=>{
  const back=Math.sign(x-48*Math.round(x/48))
  return {x,z,back,roof:wall(x,z,1.65,5.4,.19,2.675),
    posts:[-1,1].map(side=>wall(x,z+side*2.5,.13,.13,2.76)),
    seat:wall(x+back*.36,z,.49,2.63,.435),
    screen:wall(x+back*.67,z,.08,4.81,2.09)}
})
// Recessed counters leave at least 2.64 metres between the stall edges.
export const marketRows=[-24,24].flatMap(x=>[16.75,31.2].map(z=>({
  x,z,roof:wall(x,z,4,5.4,.49,2.7),
  counters:[-1,1].map(side=>wall(x+side*1.66,z,.68,4.5,.84))
})))
for (const x of [flyoverX - 5.6, flyoverX + 5.6]) {
  wall(x, 0, .3, 122, 1.55, 4.95)
  for (const side of [-1, 1]) {
    for (let z = 63; z < 89; z += 4) wall(x, side * z, .3, 4, bridgeHeight(z) + 1)
  }
}

// Airport access is on foot or by road from the southern boulevard.
// Neither the 184 m runway nor the apron has barriers across the taxi paths.
export const airport={
  runway:{x:0,z:144,w:184,d:18},
  hangars:[wall(-74.5,115,26,13,9),wall(80.5,115,16,13,9)],
  terminal:wall(-29.5,114.5,23,12,7.4),
  tower:[wall(-11.5,115,4.8,4.8,13),wall(-11.5,115,7.1,7.1,4.2,13),
    wall(-11.5,115,.31,.31,5.2,17.2)]
}

// Continuous navigation under the river bridge. Higher flying vehicles
// must also clear the deck and the two curved steel ribs above the deck.
wall(-157,-22,101.5,6.3,1.81,12.2)
for(const side of [-1,1]){
  wall(-157+48.714*side,-22,3.83,6.28,13.46,-.99)
  for(let j=0;j<12;j++){
    const h=10*Math.sin(Math.PI*(j+.5)/12)
    wall(-206+(j+.5)*98/12,-22+side*3,98/12,.58,h+.53,13.2)
  }
}

// Three riverside rows flank the viaduct. Keep the gaps at intersections,
// parking bays and the two pedestrian loops, with the same centres in city.js.
export const riversideTrees=new Map()
for(let section=-84;section<92;section+=14){
  const z=section===0?-9:Math.abs(section)===42?Math.sign(section)*39:section
  // Keep the food stall service path clear without trimming the trunk.
  const row=[-104.4,-84.9,z===39?-67.05:-66.5].map(x=>wall(x,x===-104.4&&section===0?21:z,.38,.38,2.8))
  riversideTrees.set(section,row)
}
export const signalPosts=roadFixtures(wall,roads,roadDecor,riversideTrees)
// Road contacts already have the spatially indexed wall, so district
// lamps only need an id lookup for toppling and fallen shaft queries.
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
const breakaway=new Map(signalPosts.map(p=>[p.id,p]))
for(const b of solids){
  const start=walls.length
  indexLot(b,walls)
  if(b.signMounts)for(const post of b.signMounts){
    const head=post.base+post.h
    let foot=b.base
    for(let i=start;i<walls.length;i++){
      const slab=walls[i]
      if(Math.abs(post.x-slab.x)>slab.w/2||Math.abs(post.z-slab.z)>slab.d/2)continue
      if(slab.cuts?.some(({nx,nz,k})=>nx*post.x+nz*post.z>k))continue
      foot=Math.max(foot,slab.base+slab.h)
    }
    post.base=foot
    post.h=head-foot
  }
  if(b.style==='streetPole')breakaway.set(b.post,{id:b.post,kind:'lamp',x:b.x,y:b.base,z:b.z})
}
hollowBuildings(walls,shellFoundation)
export const breakawayPost=id=>breakaway.get(id)
export const breakawayPosts=()=>breakaway.values()
// Keep the compact grid for movement and pole queries. Chase cameras extend
// beyond 7 m, especially on aircraft. Index their longer reach separately so
// neither query has to merge cells, allocate or reorder the static walls.
const cellSize = 12, margin = 7, stride = 1024
const wideSize = 32, wideMargin = 24
const cell = (x, z, size = cellSize) => Math.floor(x / size) + stride * Math.floor(z / size)
function indexWalls(size, padding) {
  const cells = new Map()
  for (const b of walls) {
    const x = b.w / 2 + padding, z = b.d / 2 + padding
    for (let i = Math.floor((b.x - x) / size); i <= (b.x + x) / size; i++) {
      for (let j = Math.floor((b.z - z) / size); j <= (b.z + z) / size; j++) {
        const key = i + j * stride
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(b)
      }
    }
  }
  return cells
}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
const wallCells = indexWalls(cellSize, margin), empty = []
// Include tangencies on a cell seam despite rounding in the camera arm test.
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
const wideWallCells = indexWalls(wideSize, wideMargin + 1e-7)
export function nearbyWalls(x, z, r = 0) {
  if (r > margin) return r > wideMargin ? walls : wideWallCells.get(cell(x, z, wideSize)) ?? empty
  return wallCells.get(cell(x, z)) ?? empty
}

// Street-level poles can break away. Lamps attached to bridge railings stay fixed.
export const poles = []
const poleCells = new Map()
function addPole(kind, x, z, yaw) {
  // Keep lamp bases clear of the river footpath, ramp mouths and arcade doors.
  if(kind==='lamp'){
    if(x===-89.14)x=-89.65
    if(x===-72&&z< -89)x=-67
    if(Math.abs(x)===24&&Math.abs(z)<45)x+=x<0&&z===6.86?1.48:2.6
  }
  const pole = { id: (kind === 'lamp' ? 'l' : 'u') + poles.length, kind, x, y: 0, z, yaw }
  poles.push(pole)
  for (let i = Math.floor((x - margin) / cellSize); i <= (x + margin) / cellSize; i++) {
    for (let j = Math.floor((z - margin) / cellSize); j <= (z + margin) / cellSize; j++) {
      const key = i + j * stride
      if (!poleCells.has(key)) poleCells.set(key, [])
      poleCells.get(key).push(pole)
    }
  }
}
for (const x of roads) for (const z of roads) {
  if (z < 96) addPole('lamp', x + 6.86, z + 24, -Math.PI / 2)
  if (x < 96 && !(Math.abs(x + 24 - flyoverX) < 5.7 && bridgeHeight(z + 6.86) > 0)) {
    addPole('lamp', x + 24, z + 6.86, Math.PI)
  }
  if (z < 96) addPole('pole', x - 6.86, z + 14, Math.PI / 2)
}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
export const nearbyPoles = (x, z, r = 0) => r > 3 ? poles : poleCells.get(cell(x, z)) ?? empty
