import {walls,bounds,nearbyWalls} from './map.js'
import {FROG_RADIUS,frogParts} from './shape.js'

export const weapons = [
  {name:'徒手',damage:19,range:1.7,rate:.36,clip:0,reload:0,spread:0,price:0},
  {name:'短棍',damage:34,range:2.2,rate:.52,clip:0,reload:0,spread:0,price:120},
  {name:'手槍',damage:35,range:64,rate:.24,clip:12,reload:1.3,spread:.009,price:260},
  {name:'衝鋒槍',damage:18,range:54,rate:.09,clip:30,reload:1.7,spread:.037,price:520},
  {name:'霰彈槍',damage:14,range:30,rate:.8,clip:6,reload:2.3,spread:.085,price:650},
  {name:'步槍',damage:30,range:90,rate:.15,clip:25,reload:2,spread:.017,price:800},
  {name:'精準步槍',damage:104,range:172,rate:1.3,clip:5,reload:2.6,spread:.002,price:1100},
  {name:'震爆球',damage:115,range:22,rate:1.1,clip:1,reload:1,spread:0,price:300}
]
export const supplies={
  food:{name:'鮪魚飯糰',price:35},drink:{name:'冬瓜茶',price:20},med:{name:'急救包',price:90},
  ammo:{name:'彈藥補給',price:70},armor:{name:'防護背心',price:180}
}
// Lengths in metres. Acceleration and braking are m/s², turn is radians/s.
export const vehicleStats={
  bike:{name:'輕型機車',w:.78,d:2.14,seatY:.5,roof:1.35,hp:125,speed:24,accel:9.84,brake:18,turn:2.6},
  sedan:{name:'都會轎車',w:2.14,d:4.5,seatY:.42,seatZ:-.08,hp:280,speed:26,accel:10.66,brake:21,turn:1.7},
  patrol:{name:'巡邏警車',w:2.14,d:4.6,seatY:.42,seatZ:-.08,hp:350,speed:32,accel:13.12,brake:24,turn:1.82},
  taxi:{name:'台北小黃',w:2.14,d:4.58,seatY:.42,seatZ:-.08,hp:290,speed:28,accel:11.5,brake:22,turn:1.88},
  suv:{name:'山岳休旅',w:2.18,d:4.85,seatY:.59,seatZ:-.08,hp:390,speed:30,accel:9.6,brake:20,turn:1.51},
  sport:{name:'疾風跑車',performance:true,w:2.16,d:4.42,seatY:.28,seatZ:-.08,hp:245,speed:46,accel:18.5,brake:28,turn:2.06},
  apex:{name:'極峰超跑',performance:true,w:2.18,d:4.56,seatY:.21,seatZ:.06,hp:225,speed:57,accel:22,brake:33,turn:1.96},
  gt:{name:'星馳 GT',performance:true,w:2.16,d:4.88,seatY:.29,seatZ:-.28,hp:295,speed:49,accel:17.5,brake:26,turn:1.77},
  rally:{name:'碎石拉力',performance:true,w:2.17,d:4.3,seatY:.38,seatZ:-.02,hp:310,speed:43,accel:19,brake:30,turn:2.42},
  nova:{name:'星芒電跑',performance:true,w:2.18,d:4.73,seatY:.23,seatZ:.02,hp:260,speed:55,accel:25,brake:35,turn:1.91},
  viper:{name:'赤蛇賽車',performance:true,w:2.18,d:4.68,seatY:.24,seatZ:-.07,hp:235,speed:53,accel:21,brake:37,turn:2.22}
}
// Front top/base and rear top/base, relative to the seat along the local Z axis.
const pillars={
  sport:[.53,1.34,-.82,-1.53],apex:[.42,1.47,-.76,-1.52],gt:[.49,1.22,-.96,-1.58],
  rally:[.71,1.31,-1.24,-1.48],nova:[.5,1.49,-.91,-1.74],viper:[.43,1.39,-.78,-1.52],
  suv:[.78,1.36,-1.25,-1.49]
}
for(const [kind,spec] of Object.entries(vehicleStats)){
  spec.performance??=false
  const low=spec.performance&&kind!=='rally'
  spec.belt=kind==='bike'?.65:spec.seatY+(low?.79:.72)
  spec.roof??=spec.seatY+(low?1.43:1.48)
  spec.pillars=pillars[kind]??[.71,1.31,-1.03,-1.46]
}
const fixtures={
  taxi:[{x:0,z:.05,w:.643,d:.262,base:vehicleStats.taxi.roof,h:.21}],
  patrol:[{x:0,z:-.108,w:1.297,d:.32,base:vehicleStats.patrol.roof,h:.172}],
  rally:[{x:0,z:.117,w:.6,d:.716,base:vehicleStats.rally.roof,h:.126},
    {x:0,z:-1.506,w:1.878,d:.289,base:vehicleStats.rally.roof+.04,h:.12}],
  viper:[{x:0,z:-2.141,w:2.055,d:.327,base:vehicleStats.viper.belt+.56,h:.10}]
}
for(const [kind,spec] of Object.entries(vehicleStats)){
  spec.height=Math.max(spec.roof,...(fixtures[kind]??[]).map(b=>b.base+b.h))
}
export const eyeHeight=p=>p.crouch?1:1.48
export const maxHealth=a=>a?.role==='swat'?150:a?.role==='cop'?125:100
export function needsRest(p){
  // Use the same precision as the network snapshot at both thresholds.
  const stamina=Math.round(p.stamina*1000)/1000
  return p.exhausted?stamina<25:stamina<=1
}
export const heavyInput=(p,held)=>p?.weapon<2&&held===true

export const supplyField=key=>key==='armor'?'armor':key==='drink'?'stamina':'hp'
export function canSupply(p,key){
  if(key==='ammo')return p.inventory[p.weapon].reserve<weapons[p.weapon].clip*6
  return p[supplyField(key)]<100
}

// Using the whole displacement as the ray direction makes t=1 the target.
function reachable(p,target,from,to){
  const y=p.y+from
  return traceWall({x:p.x,y,z:p.z},{x:target.x-p.x,y:target.y+to-y,z:target.z-p.z})>=1
}

export function nearestCar(p,vehicles){
  let best,range=3.4
  for(const v of vehicles.values()){
    if(Math.abs(v.x-p.x)>range||Math.abs(v.z-p.z)>range||!v.hp||v.roll||Math.abs(v.speed)>11||Math.abs(p.y-v.y)>=1.5)continue
    const d=Math.hypot(p.x-v.x,p.z-v.z)
    if(d>range||!reachable(p,v,1.1,1.1))continue
    range=d;best=v
  }
  return best
}

export function nearestPickup(p,items){
  if(!p.hp||p.vehicle)return
  let best,range=2
  for(const item of items.values()){
    const d=Math.hypot(p.x-item.x,p.z-item.z)
    if(d>range||Math.abs(p.y-item.y)>=1.9)continue
    if(item.supply?!canSupply(p,item.supply):p.inventory[item.weapon])continue
    if(!reachable(p,item,1,.3))continue
    best=item
    range=d
  }
  return best
}

export function useTarget(p,state){
  const item=nearestPickup(p,state.items)
  let shop,range=3.3
  for(const s of state.shops.values()){
    const d=Math.hypot(p.x-s.x,p.z-s.z)
    if(d<=range){shop=s;range=d}
  }
  const clerk=shop&&state.npcs.get(shop.clerk)
  const open=!!(p.hp&&!p.vehicle&&clerk?.hp&&!shop.paused&&!shop.robber&&reachable(p,clerk,1.1,1.1))
  return {item,shop,open}
}

export function seatPose(v,seat){
  const {seatY,seatZ}=vehicleStats[v.kind]
  const bike=v.kind==='bike', x=bike?0:seat?.49:-.49, z=bike?(seat?-.54:.28):seatZ
  const c=Math.cos(v.yaw), s=Math.sin(v.yaw)
  return {x:v.x+c*x+s*z,y:v.y+seatY,z:v.z+c*z-s*x,yaw:v.yaw}
}

export function moveBody(a,dx,dz,r,h=1.75){
  const y=a.y??0
  function open(x,z){
    if(x<bounds.minX+r||x>bounds.maxX-r||z<bounds.minZ+r||z>bounds.maxZ-r) return false
    for(const b of nearbyWalls(x,z,r)){
      if(y>=b.base+b.h-.01||y+h<=b.base) continue
      const u=Math.max(0,Math.abs(b.x-x)-b.w/2),v=Math.max(0,Math.abs(b.z-z)-b.d/2)
      if(u*u+v*v<r*r) return false
    }
    return true
  }
  const ox=open(a.x+dx,a.z)
  if(ox) a.x+=dx
  const oz=open(a.x,a.z+dz)
  if(oz) a.z+=dz
  return ox&&oz
}

export const bodyRadius = a => a.role ? FROG_RADIUS : .34

// Local contact vector from the vehicle surface to a circular character.
export function vehicleContact(v, a, r) {
  const { w, d } = vehicleStats[v.kind]
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
  const dx = a.x - v.x, dz = a.z - v.z
  const x = dx * c - dz * s, z = dx * s + dz * c
  const ox = w / 2 + r - Math.abs(x), oz = d / 2 + r - Math.abs(z)
  if (ox <= 0 || oz <= 0) return null
  const u = ox < oz ? (x < 0 ? -ox : ox) : 0
  const k = ox >= oz ? (z < 0 ? -oz : oz) : 0
  return { x: u * c + k * s, z: k * c - u * s }
}

export const playerHeight=a=>a.crouch?1.52:1.83

export function walkBody(a, dx, dz, actors, vehicles) {
  const x = a.x, z = a.z, r = bodyRadius(a)
  const height = a.role ? 1.55 : playerHeight(a)
  const ok = moveBody(a, dx, dz, r, height)
  for (const b of actors) {
    if (a.id === b.id || !b.hp || b.vehicle || Math.abs(a.y - b.y) > 1.3) continue
    const gap = r + bodyRadius(b)
    if (Math.abs(a.x - b.x) >= gap || Math.abs(a.z - b.z) >= gap) continue
    const d = Math.hypot(a.x - b.x, a.z - b.z)
    if (d >= gap || d >= Math.hypot(x - b.x, z - b.z)) continue
    const yaw = Math.atan2(a.x - b.x, a.z - b.z)
    moveBody(a, Math.sin(yaw) * (gap - d), Math.cos(yaw) * (gap - d), r, height)
  }
  for (const v of vehicles) {
    if (Math.abs(a.x - v.x) > 4 || Math.abs(a.z - v.z) > 4 || Math.abs(a.y - v.y) > 1.55) continue
    const push = vehicleContact(v, a, r)
    if (push) moveBody(a, push.x, push.z, r, height)
  }
  return ok && Math.hypot(a.x - x, a.z - z) > Math.hypot(dx, dz) * .25
}

export function rayBox(o,d,b,pad=0){
  let t0=0,t1=Infinity
  function slab(offset,velocity,half){
    half+=pad
    if(Math.abs(velocity)<1e-9) return Math.abs(offset)<=half
    const a=(offset-half)/velocity,c=(offset+half)/velocity
    t0=Math.max(t0,Math.min(a,c))
    t1=Math.min(t1,Math.max(a,c))
    return t1>=t0
  }
  return slab(b.x-o.x,d.x,b.w/2)&&slab(b.z-o.z,d.z,b.d/2)&&slab((b.base??0)+b.h/2-o.y,d.y,b.h/2)?t0:Infinity
}
export function traceWall(o,d,pad=0){
  let t=Infinity
  const dx=Math.abs(d.x),dz=Math.abs(d.z)
  for(const b of walls){
    // Project onto the horizontal normal to the ray. Also valid for non-unit pickup rays.
    const x=b.x-o.x,z=b.z-o.z,w=b.w/2+pad,l=b.d/2+pad
    if(Math.abs(x*d.z-z*d.x)>w*dz+l*dx+1e-8)continue
    if(x*d.x<0&&Math.abs(x)>w||z*d.z<0&&Math.abs(z)>l)continue
    t=Math.min(t,rayBox(o,d,b,pad))
  }
  return t
}
function local(o,d,a){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw),x=o.x-a.x,z=o.z-a.z
  return [{x:x*c-z*s,y:o.y-a.y,z:z*c+x*s},{x:d.x*c-d.z*s,y:d.y,z:d.z*c+d.x*s}]
}
export const frontHeight={sedan:.758,patrol:.783,taxi:.766,suv:.932,
  sport:.555,apex:.493,gt:.609,rally:.684,nova:.534,viper:.516}
// Two slopes from the windscreen base to the nose. The raised wheel arches
// flank the lower central panel. Build the local sections only once per model.
const bonnets={}
for(const [kind,tip] of Object.entries(frontHeight)){
  const {w,d,belt,seatZ,pillars}=vehicleStats[kind],start=seatZ+pillars[1],nose=d/2-.17
  const mid=(start+nose)/2,panels=[]
  for(const side of [0,-1,1]){
    const high=side?belt-.04:belt-.121,low=side?tip+.041:tip
    const half=high+(low-high)*(side?.356:.423)
    for(const [from,to,h,end] of [[start,mid,high,half],[mid,nose,half,low]]){
      const width=w*(from===start?.95:.89)
      panels.push({x:side*width*.415,z:(from+to)/2,w:side?width*.17:width*.66,
        d:to-from,h,from,to,slope:(end-h)/(to-from)})
    }
  }
  bonnets[kind]={start,panels,
    cabin:{x:0,z:(start-d/2)/2,w,d:d/2+start,h:belt},
    bumper:{x:0,z:nose+.085,w:w*.84,d:.17,h:tip-.05}}
}
function traceBody(o,d,kind){
  const {start,panels,cabin,bumper}=bonnets[kind]
  let hit=rayBox(o,d,cabin)
  if(o.z<start&&d.z<=0)return hit
  hit=Math.min(hit,rayBox(o,d,bumper))
  for(const panel of panels){
    const t=rayBox(o,d,panel,1e-8)
    if(t>=hit)continue
    // Clip the box entry against its inclined top plane, keeping ray distance.
    const gap=o.y+d.y*t-panel.h-panel.slope*(o.z+d.z*t-panel.from)
    if(gap<=0){hit=t;continue}
    const rate=d.y-panel.slope*d.z
    if(rate>=0)continue
    const at=t-gap/rate,z=o.z+d.z*at
    if(at<hit&&z>=panel.from-1e-8&&z<=panel.to+1e-8&&Math.abs(o.x+d.x*at-panel.x)<=panel.w/2+1e-8)hit=at
  }
  return hit
}
export function traceCar(origin,dir,v){
  const [o,d]=local(origin,dir,v),{w,d:length,belt,roof,seatY,seatZ,pillars}=vehicleStats[v.kind]
  if(v.roll){
    const c=Math.cos(v.roll),s=Math.sin(v.roll),y=o.y-rollLift(v)
    ;[o.x,o.y]=[c*o.x+s*y,c*y-s*o.x]
    ;[d.x,d.y]=[c*d.x+s*d.y,c*d.y-s*d.x]
  }
  if(Math.abs(o.x*d.z-o.z*d.x)>Math.hypot(w,length)/2)return Infinity
  if(v.kind==='bike')return Math.min(rayBox(o,d,{x:0,z:0,w,d:length,h:belt}),
    rayBox(o,d,{x:0,z:.763,w:.48,d:.27,h:.5,base:.65}))
  let body=traceBody(o,d,v.kind)
  if(fixtures[v.kind])for(const b of fixtures[v.kind])body=Math.min(body,rayBox(o,d,b))
  // Glass is penetrable, unlike the roof, dashboard, seat backs and window posts.
  o.z-=seatZ
  const height=roof-.07-belt
  let hit=Math.min(body,
    rayBox(o,d,{x:0,z:(pillars[0]+pillars[2])/2,w:w*.8,d:pillars[0]-pillars[2],h:.07,base:roof-.07}),
    rayBox(o,d,{x:0,z:.728,w:1.94,d:.38,h:.1,base:seatY+.50}))
  for(const side of [-1,1]){
    hit=Math.min(hit,
      rayBox(o,d,{x:side*.49,z:-.49,w:.74,d:.12,h:.255,base:seatY+.50}),
      rayBox(o,d,{x:side*.49,z:-.53,w:.44,d:.15,h:.296,base:seatY+.636}))
    // Shear the ray into each sloping pillar's local frame, preserving t.
    const dx=-side*w*.062/height
    for(let i=0;i<=4;i+=2){
      const z=i===4?-.55:pillars[i+1],dz=i===4?0:(pillars[i]-z)/height
      hit=Math.min(hit,rayBox(
        {x:o.x-dx*(o.y-belt),y:o.y,z:o.z-dz*(o.y-belt)},
        {x:d.x-dx*d.y,y:d.y,z:d.z-dz*d.y},
        {x:side*w*.447,z,w:.08,d:i===2?.14:.09,h:height,base:belt}))
    }
  }
  return hit
}
export function rollLift(v){
  const {w,height}=vehicleStats[v.kind]
  return Math.max(0,-height*Math.cos(v.roll))+w/2*Math.abs(Math.sin(v.roll))
}
export function cameraCar(origin,dir,v){
  const [o,d]=local(origin,dir,v),size=vehicleStats[v.kind]
  return rayBox(o,d,{x:0,z:0,base:-.1,w:size.w+.18,d:size.d+.18,h:size.height+.13})
}

export function cameraLimit(origin,dir,vehicles,own){
  let limit=traceWall(origin,dir)
  for(const v of vehicles)if(v.id!==own)limit=Math.min(limit,cameraCar(origin,dir,v))
  return limit
}

function humanParts(a){
  const seated=!!a.vehicle, off=seated?.48:a.crouch?.42:0
  return [
    {x:0,y:1.59-off,z:0,rx:.18,ry:.21,rz:.18,part:'head'},
    {x:0,y:1.1-off,z:0,rx:.32,ry:.49,rz:.22,part:'body'},
    {x:0,y:seated?.26:.42,z:seated?.22:0,rx:.23,ry:seated?.23:.43,rz:seated?.36:.21,part:'leg'}
  ]
}
export function traceActor(origin,dir,actor){
  const hit={dist:Infinity,part:null}
  if(actor.hp<=0) return hit
  const [o,d]=local(origin,dir,actor)
  if(Math.abs(o.x*d.z-o.z*d.x)>1 || Math.abs(o.y)>2 && o.y*d.y>=0) return hit
  // Transform each animated ellipsoid to a unit sphere, preserving world ray distance.
  for(const b of actor.role?frogParts(actor):humanParts(actor)){
    const x=(o.x-b.x)/b.rx,y=(o.y-b.y)/b.ry,z=(o.z-b.z)/b.rz
    const u=d.x/b.rx,v=d.y/b.ry,w=d.z/b.rz
    const A=u*u+v*v+w*w,B=x*u+y*v+z*w,C=x*x+y*y+z*z-1
    const disc=B*B-A*C
    if(disc<0||!A) continue
    const t=C<=0?0:(-B-Math.sqrt(disc))/A
    if(t>=0 && t<hit.dist){hit.dist=t;hit.part=b.part}
  }
  return hit
}

// Use the same centre ray for HUD projection and the server's individual pellets.
export function traceScene(source, origin, dir, range, vehicles, actors) {
  let d = Math.min(range, traceWall(origin, dir)), target, part
  for (const v of vehicles) {
    if (Math.abs(v.x-origin.x)>d+4 || Math.abs(v.z-origin.z)>d+4) continue
    const t = traceCar(origin, dir, v)
    if (t < d) {
      target = v
      d = t
    }
  }
  for (const a of actors) {
    if (!a.hp || a === source || Math.hypot(origin.x - a.x, origin.z - a.z) > d + 1) continue
    const across = (a.x - origin.x) * dir.z - (a.z - origin.z) * dir.x
    if (Math.abs(across) > 1.1) continue
    const hit = traceActor(origin, dir, a)
    if (hit.dist < d) {
      d = hit.dist
      part = hit.part
      target = a
    }
  }
  return { target, part, end: {x:origin.x+dir.x*d, y:origin.y+dir.y*d, z:origin.z+dir.z*d} }
}
