import {streetProps} from './roadside.js'
import {WEAPON,isSniper} from './arsenal.js'

import {weaponTip} from './stance.js'
import {traceWall} from './rules.js'

export function barrelBlock(actor,origin,poles){
  if(!actor.hp||actor.vehicle||!Number.isFinite(actor.x))return
  const tip=weaponTip(actor)
  if(!tip)return
  const ray={x:tip.x-origin.x,y:tip.y-origin.y,z:tip.z-origin.z}
  const k=traceWall(origin,ray,.022,null,poles)
  if(k>=0&&k<1)return {end:{x:origin.x+k*ray.x,y:origin.y+k*ray.y,z:origin.z+k*ray.z},blocked:true}
}
const obstacles=streetProps.filter(p=>p.kind==='crate'||p.kind==='panel')
const {min,max,hypot,abs}=Math
// A sighted rifle is zeroed for the first 150 m. Both preview and authority
// trace the same chords, including intervening roofs and elevated targets.
export function rifleTrace(k,start,dir,range,cast){
  if(!isSniper(k)||range<=150||start.y< -22)return cast(start,dir,range)
  const speed=k===WEAPON.HEAVY_SNIPER?990:k===WEAPON.MARKSMAN?765:880
  let o=start
  for(let m=0;m<range;){
    const n=min(range,m+(m?96:150))
    const fall=4.905*((n-150)/speed)**2
    const x=start.x+dir.x*n-o.x,y=start.y+dir.y*n-fall-o.y,z=start.z+dir.z*n-o.z
    const length=hypot(x,y,z)
    const hit=cast(o,{x:x/length,y:y/length,z:z/length},length)
    if(hit.blocked||hit.target||hit.post||n===range||hypot(hit.end.x-o.x,hit.end.y-o.y,hit.end.z-o.z)<length-.00001)return hit
    o=hit.end
    m=n
  }
}

// Inspect each ballistic chord before advancing to the next. A plate
// beyond the first solid hit is never included, even when it is penetrable.
export function barrierTrace(k,start,dir,range,cast,debris,damage){
  if(damage===Infinity)return rifleTrace(k,start,dir,range,cast)
  let cover,previous,first
  let remaining=damage
  const hit=rifleTrace(k,start,dir,range,(o,d,l)=>{
    const h=cast(o,d,l)
    for(;;){
      const layer=coverHit(o,h.end,debris,previous)
      if(!layer)break
      if(cover)cover.next=layer
      first??=layer
      cover=layer
      previous??=new Set()
      previous.add(layer.item.id)
      remaining*=transmission(layer,remaining)
      if(!remaining)return {end:layer,blocked:true}
    }
    return h
  })
  return first?{...hit,cover:first}:hit
}
export function transmission(cover,damage){
  const metal=cover.item.kind==='panel'
  const ratio=max(.3,min(3,(cover.thickness??(metal?.1:.78))/(metal?.1:.78)))
  if(damage<(metal?64:25)*ratio)return 0
  return (metal?.34:.58)**(abs(ratio-1)<1e-6?1:ratio)
}
function slab(a,b,c,r){
  if(abs(b)<1e-8)return abs(c-a)>r?Infinity:-Infinity
  return (c-a-Math.sign(b)*r)/b
}

// Narrow, upright street cover. Fallen items cannot leave an invisible shield.
// Shots into a panel dent it first. A crate sheds splinters on either side.
export function coverHit(start,end,debris,previous){
  const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z
  let closest=1,item,thickness
  if(min(start.y,end.y)>1.45||max(start.y,end.y)<0)return
  for(const p of obstacles){
    if(previous?.has(p.id)||debris?.has(p.id)||p.x<min(start.x,end.x)-.4||p.x>max(start.x,end.x)+.4||
       p.z<min(start.z,end.z)-.4||p.z>max(start.z,end.z)+.4)continue
    const metal=p.kind==='panel',w=metal?.05:.39,h=metal?.72:.39
    const enter=max(0,slab(start.x,x,p.x,w),slab(start.y,y,h,h),slab(start.z,z,p.z,.39))
    const leave=min(-slab(start.x,-x,p.x,w),-slab(start.y,-y,h,h),-slab(start.z,-z,p.z,.39))
    if(enter<closest&&enter<leave){item=p;closest=enter;thickness=(leave-enter)*hypot(x,y,z)}
  }
  if(item)return {item,thickness,x:start.x+x*closest,y:start.y+y*closest,z:start.z+z*closest}
}
