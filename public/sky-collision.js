import {identity} from './architecture.js'
import {upperVolumes} from './district-volumes.js'

// The rendering pass describes each closed prism in clockwise order. Supply
// exactly those plans to the static wall index without importing WebGL.
const noop=()=>{}
// Let a render cell hold the actual indexed ground-floor slab. Drawing
// still needs its full lot, including all the separate upper setbacks.
const foundations=new WeakMap(),lots=new WeakMap()
export const foundation=b=>foundations.get(b)??b
export function shellFoundation(source,face){
  foundations.set(source,face)
  lots.set(face,source)
}
export const sourceLot=b=>lots.get(b)??b
export function indexLot(b,walls){
  const {style,base}=b
  const plan=(style==='glass'||style==='cinema'||style==='station')&&identity(b)
  if(!plan){walls.push(b);return}
  const first=Math.min(b.h,style==='glass'?5.1:3.74)
  const baseWall=foundations.get(b)??{...b,h:first}
  foundations.set(b,baseWall)
  lots.set(baseWall,b)
  walls.push(baseWall)
  function solid(rim,base,h){
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    const cuts=[]
    for(let i=0;i<rim.length;i++){
      const [x,z]=rim[i],[u,v]=rim[(i+1)%rim.length]
      x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1)
      if(x===u||z===v)continue
      const span=Math.hypot(u-x,v-z),nx=(z-v)/span,nz=(u-x)/span
      cuts.push({nx,nz,k:x*nx+z*nz})
    }
    const slab={x:(x0+x1)/2,z:(z0+z1)/2,w:x1-x0,d:z1-z0,base,h,style}
    if(cuts.length){slab.cuts=cuts;slab.rim=rim}
    walls.push(slab)
  }
  function box(x,y,z,w,h,d,color){
    if(color===0x26485c||color===0x535961)walls.push({x,z,w,h,d,base:y-h/2,style})
  }
  upperVolumes(b,plan,first,0,{solid,box,light:noop,panel:noop,cap:noop,strut:noop,solar:noop,detail:noop,meta:{}})
}

export function cornerDistance(b,x,z){
  let gap=-Infinity
  for(const p of b.cuts)gap=Math.max(gap,p.nx*x+p.nz*z-p.k)
  return gap
}

// The two craft axes need the actual extremities of the bevel, not the
// enclosing rectangle. The other separating axes are the wall planes.
export function projection(b,nx,nz){
  let radius=0
  for(const [x,z] of b.rim)radius=Math.max(radius,(x-b.x)*nx+(z-b.z)*nz)
  return radius
}
