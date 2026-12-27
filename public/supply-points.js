import { bounds, district, ground, nearbyPoles, nearbyWalls, parked, docks, spawns, walks,
  shops, venues, warehouse, marinas, expressRoads, water, deliveries } from './map.js'
import { supplySites, riverZ, expressY, decor } from './world-regions.js'
import { streetProps } from './roadside.js'

export const pickupRadius = 1.5
export const supplyTypes = Object.freeze({
  patch:   { name:'小型補血包', field:'hp', amount:25, seconds:8, color:'#ff9182', icon:'+' },
  case:    { name:'大型補血包', field:'hp', amount:50, seconds:15, color:'#ff514f', icon:'+' },
  aid:     { name:'完整急救包', field:'hp', amount:100, seconds:30, color:'#ff2864', icon:'+' },
  plate:   { name:'小型護甲', field:'armor', amount:25, seconds:10, color:'#7bdcff', icon:'盾' },
  vest:    { name:'防彈背心', field:'armor', amount:50, seconds:15, color:'#4da4ff', icon:'盾' },
  suit:    { name:'完整護甲', field:'armor', amount:100, seconds:30, color:'#707bff', icon:'盾' },
  helmet:  { name:'防彈頭盔', field:'helmet', amount:50, seconds:20, color:'#42edd0', icon:'盔' },
  ammo:    { name:'彈藥補給', field:'ammo', amount:null, seconds:15, color:'#ffbf48', icon:'彈' }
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
    if(y+1.88<=b.base||y>=b.base+b.h-.01)continue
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
  if(water.some(b=>inside(p,b,.75)&&y<=b.y+1))return false
  if(exclude.some(a=>!(a.start&&p.type==='ammo')&&abs((a.y??0)-y)<2&&(a.x-x)**2+(a.z-z)**2<a.r*a.r))return false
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
      if(abs(f-h)>.25||!free(u,f,v,.35)){ok=false;break}
      h=f
    }
    if(ok&&(!Number.isFinite(target?.y)||abs(h-target.y)<.25))return true
  }
  return false
}

const mix=['patch','plate','case','helmet','patch','vest','ammo','case','plate','patch','suit','aid','vest','case','helmet','plate']
function add({x,z,y=ground(x,z),tag='street',access,type,region}) {
  const p={x,y,z,tag,access,type}
  if(!validSupplySite(p))return
  let crowded=false
  visitPoints(x,z,5,q=>{if((q.x-x)**2+(q.z-z)**2+(q.y-y)**2<25)crowded=true})
  if(crowded)return
  const n=supplyPoints.length
  type??=tag==='hospital'?'aid':mix[n%mix.length]
  const tiltX=ground(x-.5,z,y)-ground(x+.5,z,y)
  const tiltZ=ground(x,z-.5,y)-ground(x,z+.5,y)
  const row=Object.freeze({...p,tiltX,tiltZ,...(type==='ammo'?{supply:'ammo'}:{}),id:'s'+n,type,region:region??district(x,z),...supplyTypes[type]})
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
export const originalAmmo=supplyPoints.filter(q=>q.type==='ammo')
core(9.8,-8.4,'patch','shop')
for(const s of shops){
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
for(const q of marinas)core(q.x+(q.west?-1.3:1.3),q.z,'patch','park')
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
for(const p of supplySites)add(p)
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
  add({x:-149,y:6,z:z+6.5,tag:'bridge',region:'淡水河濱',access:{x:-149,y:6,z}})
}
Object.freeze(supplyPoints)
