import {streetProps} from './roadside.js'
import {WEAPON,isSniper} from './arsenal.js'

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
    if(hit.target||hit.post||n===range||hypot(hit.end.x-o.x,hit.end.y-o.y,hit.end.z-o.z)<length-.00001)return hit
    o=hit.end
    m=n
  }
}

function slab(a,b,c,r){
  if(abs(b)<1e-8)return abs(c-a)>r?Infinity:-Infinity
  return (c-a-Math.sign(b)*r)/b
}

// Narrow, upright street cover. Fallen items cannot leave an invisible shield.
// Shots into a panel dent it first. A crate sheds splinters on either side.
export function coverHit(start,end,debris){
  const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z
  let closest=1,item
  if(min(start.y,end.y)>1.45||max(start.y,end.y)<0)return
  for(const p of obstacles){
    if(debris?.has(p.id)||p.x<min(start.x,end.x)-.4||p.x>max(start.x,end.x)+.4||
       p.z<min(start.z,end.z)-.4||p.z>max(start.z,end.z)+.4)continue
    const metal=p.kind==='panel',w=metal?.05:.39,h=metal?.72:.39
    const enter=max(0,slab(start.x,x,p.x,w),slab(start.y,y,h,h),slab(start.z,z,p.z,.39))
    const leave=min(-slab(start.x,-x,p.x,w),-slab(start.y,-y,h,h),-slab(start.z,-z,p.z,.39))
    if(enter<closest&&enter<=leave){item=p;closest=enter}
  }
  if(item)return {item,x:start.x+x*closest,y:start.y+y*closest,z:start.z+z*closest}
}
