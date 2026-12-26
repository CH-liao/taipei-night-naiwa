import {walls,bounds} from './map.js'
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
export const vehicleStats={
  bike:{w:.78,d:2.14,speed:24,hp:125},sedan:{w:2.14,d:4.5,speed:26,hp:280},
  sport:{w:2.16,d:4.42,speed:38,hp:230},patrol:{w:2.14,d:4.6,speed:32,hp:350}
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
  const bike=v.kind==='bike', x=bike?0:seat?.49:-.49, z=bike?(seat?-.54:.28):-.08
  const c=Math.cos(v.yaw), s=Math.sin(v.yaw)
  return {x:v.x+c*x+s*z,y:v.y+(bike?.5:.42),z:v.z+c*z-s*x,yaw:v.yaw}
}

export function moveBody(a,dx,dz,r,h=1.75){
  const y=a.y??0
  function open(x,z){
    if(x<bounds.minX+r||x>bounds.maxX-r||z<bounds.minZ+r||z>bounds.maxZ-r) return false
    for(const b of walls){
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
  for(const b of walls) t=Math.min(t,rayBox(o,d,b,pad))
  return t
}
function local(o,d,a){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw),x=o.x-a.x,z=o.z-a.z
  return [{x:x*c-z*s,y:o.y-a.y,z:z*c+x*s},{x:d.x*c-d.z*s,y:d.y,z:d.z*c+d.x*s}]
}
export function traceCar(origin,dir,v){
  const [o,d]=local(origin,dir,v),{w,d:length}=vehicleStats[v.kind]
  if(v.roll){
    const c=Math.cos(v.roll),s=Math.sin(v.roll),y=o.y-rollLift(v)
    ;[o.x,o.y]=[c*o.x+s*y,c*y-s*o.x]
    ;[d.x,d.y]=[c*d.x+s*d.y,c*d.y-s*d.x]
  }
  if(Math.abs(o.x*d.z-o.z*d.x)>Math.hypot(w,length)/2)return Infinity
  const bike=v.kind==='bike'
  const body=rayBox(o,d,{x:0,z:0,w,d:length,h:bike?.65:.92})
  if(bike)return Math.min(body,rayBox(o,d,{x:0,z:.763,w:.48,d:.27,h:.5,base:.65}))
  // Glass is penetrable, unlike the roof, dashboard, seat backs and window posts.
  let hit=Math.min(body,
    rayBox(o,d,{x:0,z:-.18,w:w-.18,d:2.25,h:.11,base:1.79}),
    rayBox(o,d,{x:0,z:.648,w:1.94,d:.38,h:.1,base:.92}))
  for(const side of [-1,1]){
    hit=Math.min(hit,
      rayBox(o,d,{x:side*.49,z:-.57,w:.74,d:.12,h:.255,base:.92}),
      rayBox(o,d,{x:side*.49,z:-.61,w:.44,d:.15,h:.296,base:1.056}))
    for(const z of [-1.257,-.655,.987]){
      hit=Math.min(hit,rayBox(o,d,{x:side*(w/2-.09),z,w:.08,d:.09,h:.87,base:.92}))
    }
  }
  return hit
}
export function rollLift(v){
  return Math.max(0,-1.9*Math.cos(v.roll))+vehicleStats[v.kind].w/2*Math.abs(Math.sin(v.roll))
}
export function cameraCar(origin,dir,v){
  const [o,d]=local(origin,dir,v),size=vehicleStats[v.kind]
  return rayBox(o,d,{x:0,z:0,base:-.1,w:size.w+.18,d:size.d+.18,h:v.kind==='bike'?1.37:2.03})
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
