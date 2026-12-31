// X east, Z south. Water is the complement of two mainland rectangles
// and a lighthouse island. Keep the collision, terrain mesh and chart in sync.
export const limit=2000, west=-1104, mouth=1160, left=-204, right=-107.5
export const island={x:-1392,z:850,w:96,d:144}
export const worldBounds={minX:-limit,maxX:limit,minZ:-limit,maxZ:limit}
export const seaPiers=[
  {x:west+1.6,z:536,name:'海軍北泊位',coast:true},
  {x:west+1.6,z:816,name:'海軍南泊位',coast:true},
  {x:west+1.6,z:-240,name:'望海渡口',coast:true}
]
function area(a,b,c,d){return {x:(a+c)/2,z:(b+d)/2,w:c-a,d:d-b,y:-.52,depth:14}}
const ix=island.x-island.w/2,iz=island.z-island.d/2,ex=ix+island.w,ez=iz+island.d
export const waters=[area(left,-limit,right,limit),area(west,mouth,left,limit),
  area(-limit,-limit,west,iz),area(-limit,iz,ix,ez),area(ex,iz,west,ez),area(-limit,ez,west,limit)]
export const wetAt=(x,z)=>Math.abs(x)<=limit&&Math.abs(z)<=limit&&x<=right&&
  (x>=left||z>=mouth||x<=west&&(x<=ix||x>=ex||z<=iz||z>=ez))
// Axis-aligned clearance around a rotated hull. Cross the mouths without
// clipping an inland corner, or being confined to a single water rectangle.
export function channelBounds(x,z,rx=0,rz=0){
  const b={...worldBounds,maxX:right}
  if(z<mouth||z-rz<mouth&&(x-rx>=left||x+rx<=west)){
    if(x>(west+left)/2)b.minX=left
    else b.maxX=west
  }
  if(x-rx<left&&x+rx>west&&z>=mouth)b.minZ=mouth
  if(x+rx>ix&&x-rx<ex){
    if(z<=iz)b.maxZ=iz
    else if(z>=ez)b.minZ=ez
  }
  if(z+rz>iz&&z-rz<ez){
    if(x<=ix)b.maxX=ix
    else if(x>=ex)b.minX=ex
  }
  return b
}
export function depthMargin(x,z){
  return Math.min(limit-Math.abs(z),x+limit,right-x,
    Math.hypot(Math.max(0,x-left,west-x),Math.max(0,z-mouth)),
    Math.hypot(Math.max(0,ix-x,x-ex),Math.max(0,iz-z,z-ez)))
}
export function signedShore(x,z){
  if(wetAt(x,z))return depthMargin(x,z)
  if(x>right)return right-x
  if(x>west)return -Math.min(x-west,left-x,mouth-z)
  return -Math.min(x-ix,ex-x,z-iz,ez-z)
}
export const inBounds=p=>p.x>=-limit&&p.x<=limit&&Math.abs(p.z)<=limit
export const isRiver=(x,z)=>x>=left&&x<=right&&z<mouth
export const coastCuts={xs:[-limit,ix,ex,west,left,right,limit],zs:[-limit,iz,ez,mouth,limit]}
