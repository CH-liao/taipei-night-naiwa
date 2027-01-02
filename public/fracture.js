// Addressable exterior bays. Work from the same stepped/cut building
// volumes as the collision tree; never cover a doorway or a ramp.
import {walls,buildings,nearbyWalls} from './map.js'
const {min,max,ceil,hypot,abs,floor}=Math
const managed=new Map(),blocks=new Set(buildings)
const districts=new Set(['home','glass','hills','market','cinema','station','airport','campus','outer','hospital','tower'])
for(let i=0;i<walls.length;i++){
  const w=walls[i]
  if(w.h<9||w.w<5||w.d<5||w.base<0||w.track||w.rampPlane||w.noLanding||w.signal)continue
  if(blocks.has(w)||districts.has(w.style))managed.set(w,i)
}
// A finished elevation already has balconies, fins and deep window reveals.
// Keep its hit addresses and destructibility but use its actual cladding
// instead of building a second grid of balconies across all storeys.
const layouts=new WeakMap()
export function bays(w){
  if(!managed.has(w))return
  let faces=layouts.get(w)
  if(faces)return faces
  faces=[]
  const bottom=w.base+(w.base<4?4.62:.31),height=w.base+w.h-.24-bottom
  const rows=max(1,Math.round(height/3.32)),rise=height/rows
  const a=w.x-w.w/2,b=w.x+w.w/2,c=w.z-w.d/2,d=w.z+w.d/2
  const corners=w.rim??[[a,c],[a,d],[b,d],[b,c]]
  for(let j=0;j<corners.length;j++){
    const [x,z]=corners[j],[u,v]=corners[(j+1)%corners.length]
    const length=hypot(u-x,v-z)
    if(length<1.6)continue
    let nx=(z-v)/length,nz=(u-x)/length
    if((x-w.x)*nx+(z-w.z)*nz<0){nx=-nx;nz=-nz}
    const columns=ceil(length/3.87)
    faces.push({index:managed.get(w),j,x:(x+u)/2,z:(z+v)/2,nx,nz,bottom,rise,rows,
      length,width:length/columns,columns,fitted:districts.has(w.style),glass:w.style==='glass'||w.style==='station'||w.h>23})
  }
  layouts.set(w,faces)
  return faces
}
export function bay(f,row,col){
  const t=(col+.5)*f.width-f.length/2
  return {id:'bay.'+f.index+'.'+f.j+'.'+row+'.'+col,x:f.x+t*f.nz,y:f.bottom+(row+.5)*f.rise,z:f.z-t*f.nx,f,row,col}
}
export function atBay(id){
  const [,i,j,r,k]=id.split('.').map(Number)
  const f=bays(walls[i])?.find(s=>s.j===j)
  if(f&&r>=0&&r<f.rows&&k>=0&&k<f.columns)return bay(f,r,k)
}
export function bayAt(f,p){
  const t=(p.x-f.x)*f.nz-(p.z-f.z)*f.nx+f.length*.5
  const row=floor((p.y-f.bottom)/f.rise)
  if(row<0||row>=f.rows||t<0||t>=f.length)return
  return bay(f,row,floor(t/f.width))
}
export const bayState=(changes,id)=>Array.isArray(changes)?changes.find(e=>e.id===id):changes?.get?.(id)
// The service ledge, stone mullion and outer glazing each have depth.
// Once they are gone projectiles travel the remaining gap to the core.
export function bayDepth(b,p,stage){
  if(stage===2)return 0
  const {f}=b
  if(f.fitted)return 0
  const t=(p.x-b.x)*f.nz-(p.z-b.z)*f.nx
  if(abs(p.y-b.y+f.rise*.5-.14)<.13)return .73
  if(t< -f.width*.5+.146)return .35
  if(!stage&&p.y-b.y<1.1-f.rise*.5)return .44
  return 0
}
export function bayStop(w,o,d,hit,changes){
  if(!managed.has(w)||hit<=0)return hit
  const p={x:o.x+d.x*hit,y:o.y+d.y*hit,z:o.z+d.z*hit}
  for(const f of bays(w)){
    const dot=-(d.x*f.nx+d.z*f.nz)
    if(dot<.12||abs((p.x-f.x)*f.nx+(p.z-f.z)*f.nz)>.001)continue
    const tile=bayAt(f,p)
    if(!tile)continue
    const depth=bayDepth(tile,p,bayState(changes,tile.id)?.stage)
    if(!depth)continue
    const t=max(0,hit-depth/dot),point={x:o.x+d.x*t,y:o.y+d.y*t,z:o.z+d.z*t}
    const front=bayAt(f,point)
    if(front&&bayDepth(front,point,bayState(changes,front.id)?.stage)>=depth)return t
  }
  return hit
}

// Both direct and radial impacts are resolved by the room. A column or
// slab is stronger than its glazing. No permanent changes to saved maps.
function breakBay(world,tile,force){
  const {id,f}=tile,old=world.poles.get(id)
  if(old?.stage===2)return
  // Bound history and packet size even during a long bombardment. The
  // underlying collision map never changes. Keep unrelated poles intact.
  if(!old&&world.poles.size>=160){
    let first,count=0
    for(const p of world.poles.values())if(p.stage){
      first??=p.id
      if(++count===160){world.poles.delete(first);break}
    }
  }
  const load=(old?._.load||0)+force
  const stage=load>=(f.glass?90:118)?2:1
  const record=old??{id,stage:0,_:{}}
  record._.load=load
  record._.repair=world.time+85
  if(record.stage===stage)return
  record.stage=stage
  world.poles.set(id,record)
  if(stage===2&&tile.col+2<f.columns){
    // An unsupported span between two failed adjacent supports shears off.
    const end=bay(f,tile.row,tile.col+2)
    if(world.poles.get(end.id)?.stage===2)breakBay(world,bay(f,tile.row,tile.col+1),140)
  }
  if(stage===2&&tile.col>=2&&world.poles.get(bay(f,tile.row,tile.col-2).id)?.stage===2)
    breakBay(world,bay(f,tile.row,tile.col-1),140)
}
export function impactBays(world,p,force,radius=0,blocked){
  const reach=min(9,radius*.91)
  if(p.y+reach<4||!force)return
  for(const w of nearbyWalls(p.x,p.z,reach+1)){
    if(!managed.has(w)||p.y+reach<w.base||p.y-reach>w.base+w.h)continue
    for(const f of bays(w)){
      const gap=(p.x-f.x)*f.nx+(p.z-f.z)*f.nz
      if(gap<-.09||gap>reach+.76)continue
      if(!reach){
        const tile=bayAt(f,p)
        if(tile&&gap<=bayDepth(tile,p,world.poles.get(tile.id)?.stage)+.025){
          breakBay(world,tile,force)
          return
        }
        continue
      }
      const tangent=(p.x-f.x)*f.nz-(p.z-f.z)*f.nx+f.length/2
      const bottom=p.y-f.bottom
      for(let row=max(0,floor((bottom-reach)/f.rise));row<min(f.rows,ceil((bottom+reach)/f.rise));row++){
        for(let col=max(0,floor((tangent-reach)/f.width));col<min(f.columns,ceil((tangent+reach)/f.width));col++){
          const tile=bay(f,row,col)
          const dist=hypot(max(0,gap-.4),max(0,abs(tile.y-p.y)-f.rise*.5),max(0,abs(tangent-(col+.5)*f.width)-f.width*.5))
          if(dist>=reach||blocked?.(tile))continue
          breakBay(world,tile,force*(1-dist/reach))
        }
      }
    }
  }
}
