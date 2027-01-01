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
// The two middle landing aprons retain the old clearance. Each basalt
// shelf is a real strip in the water index as well as the drawn shoreline.
export const reefs=[0,2,5,3,0,0,0,0,4,6,2,0]
export const ledges=reefs.flatMap((r,i)=>[-1,1].map(sign=>{
  const reach=sign<0?r:reefs[11-i],edge=sign<0?ix:ex
  return {sign,reach,x:edge+reach*sign/2,z:iz+6+i*12}
}))
export const waters=[area(left,-limit,right,limit),area(west,mouth,left,limit),
  area(-limit,-limit,west,iz),...ledges.map(({x,z,sign,reach})=>sign<0?
    area(-limit,z-6,ix-reach,z+6):area(ex+reach,z-6,west,z+6)),area(-limit,ez,west,limit)]
function shoreWidth(z,sign){
  const n=(z-iz)/12
  const reach=i=>reefs[sign<0?i:11-i]||0
  return Number.isInteger(n)?Math.min(reach(n),reach(n-1)):reach(Math.floor(n))
}
export const wetAt=(x,z)=>Math.abs(x)<=limit&&Math.abs(z)<=limit&&x<=right&&
  (x>=left||z>=mouth||x<=west&&(z<=iz||z>=ez||x<=ix-shoreWidth(z,-1)||x>=ex+shoreWidth(z,1)))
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
  if(x+rx>ix-7&&x-rx<ex+7&&z+rz>iz&&z-rz<ez){
    for(const edge of ledges){
      if(!edge.reach)continue
      const a=edge.x-edge.reach/2,c=edge.x+edge.reach/2
      if(x+rx>a&&x-rx<c){
        if(z<=edge.z)b.maxZ=Math.min(b.maxZ,edge.z-6)
        else b.minZ=Math.max(b.minZ,edge.z+6)
      }
      if(Math.abs(z-edge.z)<6+rz){
        if(edge.sign<0&&x<ix)b.maxX=Math.min(b.maxX,a)
        if(edge.sign>0&&x>ex)b.minX=Math.max(b.minX,c)
      }
    }
  }
  return b
}
export function depthMargin(x,z){
  let shelf=Infinity
  if(Math.abs(x-island.x)<100&&Math.abs(z-island.z)<100)
    for(const e of ledges)if(e.reach)shelf=Math.min(shelf,Math.hypot(
      Math.max(0,Math.abs(e.x-x)-e.reach/2),Math.max(0,Math.abs(e.z-z)-6)))
  return Math.min(shelf,limit-Math.abs(z),x+limit,right-x,
    Math.hypot(Math.max(0,x-left,west-x),Math.max(0,z-mouth)),
    Math.hypot(Math.max(0,ix-x,x-ex),Math.max(0,iz-z,z-ez)))
}
export function signedShore(x,z){
  if(wetAt(x,z))return depthMargin(x,z)
  if(x>right)return right-x
  if(x>west)return -Math.min(x-west,left-x,mouth-z)
  return -Math.min(x-ix+shoreWidth(z,-1),ex-x+shoreWidth(z,1),z-iz,ez-z)
}
export const inBounds=p=>p.x>=-limit&&p.x<=limit&&Math.abs(p.z)<=limit
export const isRiver=(x,z)=>x>=left&&x<=right&&z<mouth
export const coastCuts={xs:[-limit,ix,ex,west,left,right,limit],zs:[-limit,iz,ez,mouth,limit]}
