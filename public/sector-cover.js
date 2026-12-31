import {spurY,viaductY,cutY,inCut} from './frontier.js'
import * as T from 'three'
import {inStationCut,stationBed,basement,terrain,bridgeY,expressY} from './world-regions.js'
import {sourceLot} from './sky-collision.js'
import {districtBays} from './district-bays.js'
import {industrialEquipment} from './industrial.js'
import {structure} from './metropolitan.js'

// Shared with the finished surface. The grid splits on both wall faces and
// ramp breaks. Use the lower height only on the inside of the trench.
// Sample the midpoint of the same diagonal used by both render passes.
// Refine only curved terrain. Flat taxiways and runway strips stay one quad.
export function gradedQuad(quad,x,z,w,d,height,tint,depth=0){
  if(depth<6&&(x+w/2>576&&z+d/2>528||x-w/2< -576&&z-d/2< -480)){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2
    const nw=height(a,c),ne=height(b,c),sw=height(a,e),se=height(b,e)
    const delta=(v,i,j)=>Math.abs(v-(i+j)/2)
    const dx=Math.max(delta(height(x,c),nw,ne),delta(height(x,e),sw,se))
    const dz=Math.max(delta(height(a,z),nw,sw),delta(height(b,z),ne,se))
    if(Math.max(dx,dz,delta(height(x,z),nw,se))>.052){
      const splitX=dx===dz?w>=d:dx>dz
      for(const side of [-1,1])gradedQuad(quad,x+(splitX?side*w/4:0),z+(splitX?0:side*d/4),
        splitX?w/2:w,splitX?d:d/2,height,tint,depth+1)
      return
    }
  }
  quad(x,z,w,d,height,tint)
}
export function landFace(quad,x,z,w,d,tint){
  const ramp=basement(x,z)
  if(inCut(x,z))quad(x,z,w,d,(_,v)=>cutY(v)-.054,tint)
  else if(inStationCut(x,z))quad(x,z,w,d,(_,v)=>stationBed(v)-.054,tint)
  else if(ramp==null)gradedQuad(quad,x,z,w,d,(x,z)=>terrain(x,z)-.054,tint)
  else quad(x,z,w,d,(x,z)=>(basement(x,z)??ramp)-.054,0x595f64)
}
export function roadBase({type,z,across}){
  return (a,b)=>type==='slip'?spurY(b):type==='underpass'?cutY(b):type==='flyover'?viaductY(a):type==='parking'?(basement(a,b)??0):type==='bridge'?bridgeY(a):type==='express'?expressY(b):
    across&&z===-480&&Math.abs(a-96)<11?0:terrain(a,b)
}

const skip=()=>{}
const omitted=new Set(['treeTrunk','streetPole','stationRail','stallCounter','stallRack'])
// While the full tile streams, use its real terrain and structural render
// primitives. Collision boxes alone would seal glass, recessed terminals,
// gates, portals and arches. Never fill a cutout or a hidden proxy.
export function* sectorCover(spec,material){
  const xyz=[],colors=[],indices=[],tone=new T.Color()
  let deadline=performance.now()+.45
  const due=()=>performance.now()>=deadline
  function vertex(x,y,z){
    xyz.push(x,y,z)
    colors.push(Math.round(255*tone.r),Math.round(255*tone.g),Math.round(255*tone.b))
  }
  function quad(x,z,w,d,f,color){
    const i=xyz.length/3
    tone.setHex(color)
    const a=x-w/2,b=x+w/2,u=z-d/2,v=z+d/2
    vertex(a,f(a,u),u);vertex(a,f(a,v),v)
    vertex(b,f(b,v),v);vertex(b,f(b,u),u)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const [x,z,w,d,c] of spec.land){
    if(due()){yield;deadline=performance.now()+.45}
    landFace(quad,x,z,w,d,c)
  }
  for(const r of spec.roads){
    if(due()){yield;deadline=performance.now()+.45}
    const {x,z,w,across,length,type}=r,base=roadBase(r)
    gradedQuad(quad,x,z,across?length:w,across?w:length,(a,b)=>base(a,b)+(across?.016:.006),
      type==='runway'?0x484b52:type==='trail'?0x806952:0x33383f)
  }
  function cap(points,y,c,under){
    const start=xyz.length/3
    tone.setHex(c)
    for(const [x,z] of points)vertex(x,y,z)
    for(let j=2;j<points.length;j++)indices.push(start,start+j-(under?0:1),start+j-(under?1:0))
  }
  function solid(rim,base,h,c=0x617482){
    const i=xyz.length/3,n=rim.length
    tone.setHex(c)
    for(const [x,z] of rim)vertex(x,base,z)
    for(const [x,z] of rim)vertex(x,base+h,z)
    for(let j=0;j<n;j++){
      const a=i+j,b=i+(j+1)%n
      indices.push(a,b,b+n,a,b+n,a+n)
      if(j>1)indices.push(i+n,i+n+j-1,i+n+j)
    }
    return i
  }
  function box(x,y,z,w,h,d,c=0x726e67){
    if(h<=0||w<=0||d<=0||Math.max(w,h,d)<.3)return
    const a=x-w/2,b=x+w/2,u=z-d/2,v=z+d/2
    const i=solid([[a,v],[b,v],[b,u],[a,u]],y-h/2,h,c)
    indices.push(i,i+2,i+1,i,i+3,i+2)
  }
  const shell={solid,box,cap,light:skip,detail:skip,panel:skip,strut:skip,solar:skip,meta:{}}
  const kit={box,light:skip,detail:skip,quad:skip,sign:skip,brace:skip,beam:skip,round:skip,
    board:skip,moving:skip,ribbon:skip,bays:{glass:skip,panel:skip},shell}
  const bays=districtBays(kit)
  for(const row of spec.boxes){
    const b=sourceLot(row),{x,z,w,h,d,base,style}=b
    if(b.hidden||b.airliner||omitted.has(style))continue
    if(due()){yield;deadline=performance.now()+.45}
    if(b.paint==null){
      if(style==='rail'&&x<0)continue
      if(b.series!=null&&structure(b,kit))continue
      if(industrialEquipment(b,box,skip,skip,skip,skip)||bays.draw(b))continue
    }
    box(x,base+h/2,z,w,h,d,b.paint)
  }
  if(!indices.length)return null
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true))
  g.setIndex(indices)
  const mesh=new T.Mesh(g,material)
  mesh.name='district-cover'
  mesh.userData.sector={x:spec.x,z:spec.z}
  mesh.matrixAutoUpdate=false
  return mesh
}
