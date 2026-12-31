import {booths} from './market-sites.js'
import {sites} from './exploration.js'
import {floors,marineDeck,bayX,leakZone} from './abyss.js'
import { bounds, district, ground, nearbyPoles, nearbyWalls, parked, docks, spawns, walks,
  shops, venues, warehouse, marinas, expressRoads, water, deliveries } from './map.js'
import { bridgeY, supplySites, riverZ, expressY, decor, parking, crossesRoad } from './world-regions.js'
import { arenaCaches, districtShops } from './arena.js'
import { groups } from './arsenal.js'
import { streetProps } from './roadside.js'

export const pickupRadius = 1.5
// Match ammunition families against owned slots, regardless of the equipped
// weapon. Heavy rounds and throwable stacks are never interchangeable.
const ammo=(name,icon,seconds,color,targets)=>Object.freeze({
  field:'ammo',amount:null,name,icon,seconds,color,targets:Object.freeze(targets.slice())
})
export const supplyTypes = Object.freeze({
  patch:   { name:'小型補血包', field:'hp', amount:25, seconds:8, color:'#ff9182', icon:'+' },
  case:    { name:'大型補血包', field:'hp', amount:50, seconds:15, color:'#ff514f', icon:'+' },
  aid:     { name:'完整急救包', field:'hp', amount:100, seconds:30, color:'#ff2864', icon:'+' },
  plate:   { name:'小型護甲', field:'armor', amount:25, seconds:10, color:'#7bdcff', icon:'盾' },
  vest:    { name:'防彈背心', field:'armor', amount:50, seconds:15, color:'#4da4ff', icon:'盾' },
  suit:    { name:'完整護甲', field:'armor', amount:100, seconds:30, color:'#707bff', icon:'盾' },
  helmet:  { name:'防彈頭盔', field:'helmet', amount:50, seconds:20, color:'#42edd0', icon:'盔' },
  ammo:    ammo('手槍備彈','手',10,'#ffbf48',groups[1]),
  smg:     ammo('衝鋒槍備彈','衝',15,'#89ec87',groups[2]),
  shells:  ammo('霰彈槍備彈','霰',15,'#ff785d',groups[3]),
  rifle:   ammo('步槍備彈','步',15,'#4dd8f6',groups[4]),
  sniper:  ammo('狙擊槍備彈','狙',25,'#cfa0ff',groups[5]),
  belt:    ammo('加特林彈鏈','鏈',45,'#ffe16b',[19]),
  rocket:  ammo('火箭彈','箭',60,'#ff5664',[20]),
  launcher:ammo('榴彈發射器備彈','榴',45,'#ff913b',[21]),
  flash:   ammo('震爆球','震',25,'#94aeff',[7]),
  grenade: ammo('手榴彈','雷',30,'#aad754',[8]),
  smoke:   ammo('煙霧彈','煙',20,'#c7deee',[22]),
  fire:    ammo('燃燒瓶','燃',35,'#ff8767',[23]),
  military:ammo('全武器軍用補給箱','全',90,'#ffdc95',groups.slice(1).flat())
})

// Server and client derive the same stationary layout. Only active timers
// travel on the wire. The simulation owns both the clock and the award.
const cellSize=24, key=(i,j)=>i+1024*j, cell=n=>Math.floor(n/cellSize)
const cells=new Map(), empty=[]
export const supplyPoints=[]
export const supplyById=new Map()
export function visitPoints(x,z,r,visit) {
  for(let i=cell(x-r);i<=cell(x+r);i++){
    for(let j=cell(z-r);j<=cell(z+r);j++){
      for(const p of cells.get(key(i,j))??empty)visit(p)
    }
  }
}

// Preindex the small interaction radius including both sides of cell edges.
// A moving player needs a single lookup per physics step.
const vicinity=new Map()
export const closePoints=(x,z)=>vicinity.get(key(cell(x),cell(z)))??empty
const abs=Math.abs
function inside(p,b,r) {
  return abs(p.x-b.x)<b.w/2+r && abs(p.z-b.z)<b.d/2+r
}
function free(x,y,z,r) {
  if(x<bounds.minX+r||x>bounds.maxX-r||z<bounds.minZ+r||z>bounds.maxZ-r)return false
  for(const b of nearbyWalls(x,z,r)){
    // Reserve hangar doors and interiors for aircraft even where a person
    // could walk under the lintel. Opening a door must not add a cache.
    if(y>=b.base+b.h-.01||(b.style!=='hangar'&&y+1.88<=b.base))continue
    if(abs(x-b.x)<b.w/2+r&&abs(z-b.z)<b.d/2+r)return false
  }
  for(const p of nearbyPoles(x,z,r)){
    if(y+1.88>p.y&&y<p.y+7&&(x-p.x)**2+(z-p.z)**2<(r+.2)**2)return false
  }
  return true
}
const exclude=[
  ...decor.filter(p=>p.kind==='taxi'||p.kind==='crane'||p.kind==='pad').map(p=>({...p,r:p.kind==='taxi'?3:7})),
  ...parked.map(p=>({...p,r:p.kind==='bike'?1.9:3})),
  ...docks.map(p=>({...p,r:7})),
  ...deliveries.map(p=>({...p,r:3})),
  ...spawns.map(p=>({...p,r:3.3,start:true})),
  ...streetProps.map(p=>({...p,r:p.radius+.65}))
]
function supported(x,y,z) {
  if(abs(ground(x,z,y)-y)<.025)return true
  return nearbyWalls(x,z).some(b=>abs(b.base+b.h-y)<.025&&
    abs(x-b.x)<b.w/2-.35&&abs(z-b.z)<b.d/2-.35)
}

// Require headroom for a standing player, a supported footprint and a
// traversable approach, including ramps. No automatic rooftop projection.
export function validSupplySite(p) {
  const {x,y,z}=p
  if(![x,y,z].every(Number.isFinite)||!supported(x,y,z)||!free(x,y,z,.52))return false
  if(water.some(b=>inside(p,b,.75)&&y<=b.y+1)&&marineDeck(x,z,y)!==y&&!(p.indoor&&sites.some(s=>s.id===p.indoor&&abs(x-s.x)<s.w/2&&abs(z-s.z)<s.d/2&&s.floors.some(f=>f.y===y))))return false
  // An auto-pickup must not consume the need for a meal at a counter.
  if(abs(y)<1&&x<-370&&x>-920&&z<-300&&z>-565&&booths.some(b=>{
    const side=(x-b.x)*b.front
    return side>2.24-pickupRadius&&side<3.94+pickupRadius&&abs(z-b.z)<1.91+pickupRadius
  }))return false
  if(exclude.some(a=>!(a.start&&p.x===15&&p.z===-9&&y===0)&&abs((a.y??0)-y)<2&&(a.x-x)**2+(a.z-z)**2<a.r*a.r))return false
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const h=ground(x+dx*.4,z+dz*.4,y)
    if(abs(h-y)>.12&&!supported(x+dx*.4,y,z+dz*.4))return false
  }
  const target=p.access
  const dirs=target?[[target.x-x,target.z-z]]:[[2,0],[-2,0],[0,2],[0,-2]]
  for(const [dx,dz] of dirs){
    let h=y,ok=true
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.45))
    for(let k=1;k<=n;k++){
      const u=x+dx*k/n,v=z+dz*k/n
      const g=ground(u,v,h)
      const f=abs(g-h)>.25&&supported(u,h,v)?h:g
      if(abs(f-h)>.25||!free(u,f,v,p.indoor?.55:.35)){ok=false;break}
      h=f
    }
    if(ok&&(!Number.isFinite(target?.y)||abs(h-target.y)<.25))return true
  }
  return false
}

const mix=['patch','plate','case','helmet','patch','vest','ammo','case','plate','patch','suit','aid','vest','case','helmet','plate']
function add({x,z,y=ground(x,z),tag='street',access,type,region,indoor}) {
  const p={x,y,z,tag,access,type,indoor}
  if(!validSupplySite(p))return
  let crowded=false
  visitPoints(x,z,5,q=>{if((q.x-x)**2+(q.z-z)**2+(q.y-y)**2<25)crowded=true})
  if(crowded)return
  const n=supplyPoints.length
  type??=tag==='hospital'?'aid':mix[n%mix.length]
  // Convert at the single map boundary, before model, minimap, collision
  // and timer records diverge. Never change the inventory of a dropped gun.
  if(supplyTypes[type].field==='ammo')type='aid'
  const tiltX=ground(x-.5,z,y)-ground(x+.5,z,y)
  const tiltZ=ground(x,z-.5,y)-ground(x,z+.5,y)
  const row=Object.freeze({...p,tiltX,tiltZ,id:'s'+n,type,region:region??district(x,z),...supplyTypes[type]})
  supplyPoints.push(row)
  supplyById.set(row.id,row)
  const k=key(cell(x),cell(z))
  if(!cells.has(k))cells.set(k,[])
  cells.get(k).push(row)
  for(let i=cell(x-2);i<=cell(x+2);i++)for(let j=cell(z-2);j<=cell(z+2);j++){
    const v=key(i,j)
    if(!vicinity.has(v))vicinity.set(v,[])
    vicinity.get(v).push(row)
  }
  return row
}
// IDs double as timer keys. Preserve each original slot even where a
// replacement building occupied the old point or its approach. Evaluate
// the closest open apron first, never projecting a box onto a roof.
function place(p){
  const exact=add(p)
  if(exact)return exact
  for(let r=0;r<=32;r+=2)for(let i=0;i<(r?12:1);i++){
    const x=p.x+Math.round(r*Math.cos(i*Math.PI/6)),z=p.z+Math.round(r*Math.sin(i*Math.PI/6))
    if(crossesRoad(x,z,.57))continue
    const y=ground(x,z,p.y)
    if(abs(y-p.y)>.5)continue
    const row=add({...p,x,z,y,access:undefined})
    if(row)return row
  }
  throw new Error('No clear supply approach near '+p.x+','+p.z)
}
// These intersections, cranes and hangar aprons were never released as
// pickups. Replacing the scenery must not insert new IDs mid-sequence.
function reserved({x,z}){
  return (x===-296||x===-48)&&riverZ.some(v=>abs(z-v)===12)||
    x===-268&&[480,576,672,780,900].includes(z)||x===-296&&z===780||
    abs(x-96)===12&&abs(z+480)===48||
    z===-737&&[727,771,815].includes(x)
}
const core=(x,z,type,tag,y)=>add({x,z,type,tag,y:y??ground(x,z)})
// Retain the original ammunition and health/armour caches at their old
// positions if still clear. The weapon and throwable seeds stay manual.
core(15,-9,'ammo','shop')
for(const [i,path] of walks.slice(1,20).entries()){
  if(!(i%2))continue
  const k=.37*path.length,a=path[Math.floor(k)],b=path[(Math.floor(k)+1)%path.length],f=k%1
  core(a.x+f*(b.x-a.x),a.z+f*(b.z-a.z),['aid','suit','ammo'][i%3])
}

core(9.8,-8.4,'patch','shop')
for(const s of shops){
  if(districtShops.includes(s))continue
  if(s.type==='garage')core(24,-68,'helmet','parking')
  else core(s.x+(s.type==='food'?-3:3),s.z+6.1,s.type==='food'?'patch':'vest','shop')
}
for(const hall of venues)core(hall.x,hall.z,hall.id==='works'?'suit':'case','lobby')
core(warehouse.x,warehouse.z,'helmet','lobby')
core(-75,28,'plate','bridge',0)
core(-75,-48,'case','bridge',0)
core(-50,127,'vest','airport')
core(18,122,'case','airport')
core(77,127,'ammo','airport')
// The three coastal berths must not shift saved pickup IDs.
for(const q of marinas)if(!q.coast)core(q.x+(q.west?-1.3:1.3),q.z,'patch','park')
for(const x of [-88,-56,-40,-8,8,40,56,88]){
  for(const z of [-88,-40,8,56,88]){
    if(abs(x)<42&&z===8&&abs(x)>30)continue
    core(x,z,undefined,'corner')
  }
}
for(const {x1,x2,z1,z2,w} of expressRoads){
  if(Math.max(abs(x1),abs(x2))>300||Math.max(abs(z1),abs(z2))>300)continue
  const length=Math.hypot(x2-x1,z2-z1),n=Math.ceil(length/48)
  for(let i=0;i<n;i++){
    const d=(i+.5)/n,k=(i%2?-1:1)*(w*.5+1.1)/length
    core(x1+(x2-x1)*d+(z2-z1)*k,z1+(z2-z1)*d-(x2-x1)*k)
  }
}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
const streetAnchors=[]
for(const p of supplySites)if(!p.expansion&&!reserved(p)){
  const row=place(p)
  streetAnchors.push({...p,id:row.id})
}
// Separate access paths above and below the expressway. Keep caches on
// the shoulders so they cannot be collected from the crossing road below.
for(let i=-5;i<=5;i++){
  const z=i*120,x=-448+(i%2?7.9:-7.9),y=expressY(z)
  add({x,y,z,tag:'express',access:{x:-448,y,z}})
}
for(const z of [-576,-384,-192,0,192,336,528]){
  add({x:-455,y:0,z:z+7.8,tag:'bridge',access:{x:-455,y:0,z}})
}
for(const z of riverZ){
  add({x:-149,y:bridgeY(-149),z:z+6.5,tag:'bridge',region:'淡水河濱',access:{x:-149,y:bridgeY(-149),z}})
}
// Append to the existing 1,317 sites. Keep every existing health/armour
// approach, ammunition location and id stable. Pair selected street sites
// with a box along the same clear pedestrian route, off the vehicle lanes.
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
const streets=['smg','rifle','shells','grenade','smg','rifle','flash','sniper','shells','smoke','fire']
const depot=['belt','rocket','launcher','rifle','smg','sniper','belt','launcher','rocket','shells','military']
let ordinary=0,heavy=0
for(const q of streetAnchors){
  const depotSite=['airport','industry','port'].includes(q.tag)
  if(!depotSite&&!['park','market','home','station','office','cinema'].includes(q.tag))continue
  if(!q.access||(!depotSite&&Number(q.id.slice(1))%2))continue
  const dx=q.access.x-q.x,dz=q.access.z-q.z,d=Math.hypot(dx,dz)
  // Deep factory halls and the runway threshold have no paired depot.
  if(d<6||q.tag==='industry'&&d>20||q.tag==='airport'&&q.z===-737&&q.x===859)continue
  const type=depotSite?depot[heavy%depot.length]:streets[ordinary%streets.length]
  place({...q,x:q.x-7*dz/d,z:q.z+7*dx/d,type})
  depotSite?heavy++:ordinary++
}
// Offset from the mid-block weapon pickups so both remain accessible.
for(const x of [-96,-48,0,48,96])for(const z of [-77,-29,19,67]){
  for(const side of [-1,1]){
    add({x:x+side*7.9,z,type:streets[ordinary++%streets.length],access:{x,z,y:0}})
  }
}
for(const [i,{x,z}] of parking.entries()){
  for(const [offset,type] of [[-16,'military'],[-8,i?'rocket':'launcher'],[8,'belt']]){
    add({x:x+offset,z:z-(offset===-16?9:16),y:-4.2,type,tag:'parking',access:{x,z:z-9,y:-4.2}})
  }
}
// Ground-level bridge caches and ammunition on the high shoulder use
// different vertical grid checks even where both have identical x/z.
for(const z of [-576,-384,-192,0,192,336,528]){
  const y=expressY(z+7.8)
  add({x:-455,y,z:z+7.8,type:streets[ordinary++%streets.length],tag:'express',access:{x:-448,y,z:z+7.8}})
}
for(const q of arenaCaches)place({...q,tag:'arena'})
for(const s of districtShops){
  const food=s.type==='food'
  place({x:s.x+(food?-3:3),z:s.z+6.1,y:0,type:food?'patch':'vest',tag:'shop'})
}
for(const p of supplySites)if(p.expansion)place(p)
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
// Append after the legacy addresses so their persistent identifiers stay stable.
for(const [x,z,type] of [[-828,-1584,'aid'],[-744,-1844,'sniper'],[1410,1845,'sniper'],[1848,1200,'aid'],
  [1425,1770,'aid'],[1210,1698,'vest'],[1646,235,'patch'],[1761,266,'belt'],[1900,414,'rocket'],
  [-842,-1735,'aid'],[192,1718,'vest'],[134,1790,'plate'],[392,1588,'vest'],[580,-1557,'rifle'],
  [1024,-1553,'rocket'],[1608,-1492,'suit'],[1746,-1392,'aid'],[1852,-852,'belt'],[1524,-616,'vest'],
  [1900,-1330,'rifle'],[1652,130,'plate'],[316,-1558,'patch'],[-1072,-1830,'vest'],[40,-1832,'aid']]){
  add({x,z,y:ground(x,z),tag:type==='rocket'||type==='belt'?'industry':'street',type})
}
// Append only. Pick a supported location with a clear path from the landing
// on each floor. Markers for different storeys do not share a cooldown.
const care=['aid','vest','helmet','case','plate','patch','suit']
let indoorIndex=0
function stockFloor(indoor,x,y,z,reach){
  for(const dz of [-6,-9,-4,-12,-2,6,9])for(const dx of [3,-3,0,5,-5,7,-7,9,-9]){
    const p={x:x+dx,y,z:z+dz,type:care[indoorIndex%care.length],tag:'inside',indoor,access:{x,y,z}}
    if(leakZone(p)||Math.hypot(dx,dz)>=reach)continue
    if(add(p)){indoorIndex++;return}
  }
}
for(const s of sites)for(const f of s.floors)stockFloor(s.id,s.landing.x,f.y,s.landing.z,s.d-2)
for(const y of floors)for(let i=0;i<5;i++)stockFloor('abyss',bayX(i),y,100,24)
add({x:519,y:214,z:-122,type:'aid',tag:'inside',indoor:'tower',access:{x:528,y:214,z:-122.5}})
stockFloor('platform',-1530,.4,45,20)
stockFloor('prototype',1480,-16,-1444,20)
stockFloor('vault',1600,-65,-1444,20)
// Keep the outer ring stocked away from the original street network.
// Use deterministic sites with walkable approaches, not a per-frame scatter.
for(let i=-15;i<=15;i++)for(let j=-15;j<=15;j++){
  if(Math.max(abs(i),abs(j))<11)continue
  const x=i*128,z=j*128
  if(crossesRoad(x,z,1)||sites.some(s=>abs(s.x-x)<s.w/2+4&&abs(s.z-z)<s.d/2+4))continue
  if(supplyPoints.some(p=>abs(p.x-x)<52&&abs(p.z-z)<52))continue
  add({x,z,tag:'outskirts',type:care[((i+15)*3+j+15)%care.length]})
}
// Fill sparse parts of the original perimeter after assigning legacy IDs.
// Sample the verge on both sides of a road. Keep aircraft paths and the
// six military hardstands clear even in the gaps between painted lanes.
for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
  const cx=i*128,cz=j*128
  let covered=false
  visitPoints(cx,cz,106,p=>{
    if(!p.indoor&&abs(p.y-ground(cx,cz))<5&&(p.x-cx)**2+(p.z-cz)**2<106**2)covered=true
  })
  if(covered)continue
  for(const [dx,dz] of [[0,0],[16,0],[-16,0],[0,16],[0,-16],[18,18],[-18,-18],[-18,18],[18,-18],[0,34],[0,-34]]){
    const x=cx+dx,z=cz+dz
    if(x>236&&x<1460&&(z< -1225||z> -968&&z< -735))continue
    if(crossesRoad(x,z,1.6)||sites.some(s=>abs(s.x-x)<s.w/2+4&&abs(s.z-z)<s.d/2+4))continue
    if(add({x,z,tag:'verge',type:care[((i+10)*3+j+10)%care.length]}))break
  }
}
// Trail clearing south of the summit, off the ridge road.
add({x:768,z:1936,tag:'outskirts',type:'aid'})
Object.freeze(supplyPoints)
