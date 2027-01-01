import {ground,bounds,airBounds,spawns} from './map.js'
import {traceWall,terrainHit} from './rules.js'

export const gateSpec=Object.freeze({radius:30,range:600,minGap:35,maxGap:900,wait:15,link:.45,duration:30,reload:4.8,reentry:.8,hp:450})
export const jumpSpec=Object.freeze({range:65,cooldown:2.4,charge:.15,animation:.2,recovery:.35})
export const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
export const minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
export const along=(a,d,s)=>({x:a.x+s*d.x,y:a.y+s*d.y,z:a.z+s*d.z})
export const length=a=>Math.hypot(a.x,a.y,a.z)
export const separation=(a,b)=>length(minus(a,b))
export function basis(yaw,pitch){
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch)
  return {n:{x:s*u,y:v,z:c*u},r:{x:c,y:0,z:-s},up:{x:-s*v,y:u,z:-c*v}}
}
export function transform(a,b,d){
  return along(along({x:0,y:0,z:0},b.r,-dot(d,a.r)),b.up,dot(d,a.up))
}
export function rotate(a,b,d){
  return along(transform(a,b,d),b.n,-dot(d,a.n))
}
export function portalHit(a,start,delta){
  const relative=minus(start,a),rate=dot(delta,a.n)
  if(Math.abs(rate)<1e-7)return
  const u=-dot(relative,a.n)/rate
  if(u<0||u>1)return
  const at=along(relative,delta,u),r=length(at)
  if(r>gateSpec.radius+.55)return
  return {at,r,u,side:rate<0?1:-1}
}
export function previewGate(v,dir,poles,first){
  const o={x:v.x,y:v.y+2.37,z:v.z}
  const wall=traceWall(o,dir,0,null,poles)
  const deck=dir.y<-.001?(o.y-ground(o.x,o.z,o.y))/-dir.y:Infinity
  const radius=gateSpec.radius,pad=radius+1
  const edge=(x,d,lo,hi)=>d>0?(hi-x-pad-1)/d:d<0?(lo-x+pad+1)/d:Infinity
  const dist=Math.min(gateSpec.range-1,wall-11,deck-1,terrainHit(o,dir,gateSpec.range)-1,
    edge(o.x,dir.x,bounds.minX,bounds.maxX),edge(o.z,dir.z,bounds.minZ,bounds.maxZ),
    dir.y>0?(airBounds.maxY-pad-1-o.y)/dir.y:Infinity)
  const pos=along(o,dir,dist)
  const pitch=Math.abs(dir.y)>.89?(dir.y<0?Math.PI/2:-Math.PI/2):0
  const axes=basis(Math.atan2(-dir.x,-dir.z),pitch)
  const floor=ground(pos.x,pos.z,pos.y)
  const y=Math.max(pos.y,floor+(pitch?1.3:radius))
  const gate={...pos,...axes,y}
  const range=separation(o,gate)
  if(!Number.isFinite(range)||dist<14||range>gateSpec.range+.001||y+(pitch?1:pad)>=airBounds.maxY||
    pos.x<bounds.minX+pad||pos.x>bounds.maxX-pad||pos.z<bounds.minZ+pad||pos.z>bounds.maxZ-pad)
    return {gate,error:'超出範圍或距離不足'}
  const gap=first&&separation(first,gate)
  if(first&&(gap<gateSpec.minGap||gap>gateSpec.maxGap))return {gate,error:'兩門需相隔 35 至 900 公尺'}
  if(spawns.some(s=>Math.hypot(s.x-pos.x,s.z-pos.z)<radius+11))return {gate,error:'出生區禁止開門'}
  const sight=minus(gate,o),ray=along({x:0,y:0,z:0},sight,1/range)
  if(traceWall(o,ray,0,null,poles)<range||terrainHit(o,ray,range)<range)return {gate,error:'視線受阻'}
  return {gate,range}
}
