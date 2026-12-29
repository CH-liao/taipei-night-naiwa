import * as T from 'three'
import {parts,carbon,dark,chrome,rubber,ice,amber,cyan,red,enamel} from './coach.js'
import {newRoad,cabs} from './utility-data.js'
import {shiftStyle} from './seat-posture.js'
export {parts,carbon,dark,chrome,rubber,ice,amber,cyan,red,enamel}
export const sides=[-1,1],white=0xf3f6ff,gold=0xe6a03a,steel=0x738196,leather=0x473638
export const {PI,sin,cos,abs,min,max,hypot}=Math,Y=PI/2
const cylinder=new T.CylinderGeometry(.5,.5,1,12)
const ball=new T.SphereGeometry(.5,12,8)
const hoop=new T.TorusGeometry(1,.095,6,24)
export const disc=(m,c,x,y,z,w,h,d,p=0,q=0,r=0)=>m.stamp(cylinder,c,x,y,z,w,h,d,p,q,r)
export const oval=(m,c,x,y,z,w,h,d,p=0,q=0,r=0)=>m.stamp(ball,c,x,y,z,w,h,d,p,q,r)
export const ring=(m,c,x,y,z,r,p=0,q=0)=>m.stamp(hoop,c,x,y,z,r,r,r,p,q)
export const steps=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
// Generate sections normal to the centreline. Unlike oriented cylinders the
// sections meet at bends, so spring wires and exhaust headers stay continuous.
export function tube(m,c,line,r=.03,n=7){
  const xy=abs(line.at(-1)[1]-line[0][1])>abs(line.at(-1)[0]-line[0][0])
  let ax=xy?1:0,ay=xy?0:1,az=0
  m.skin(c,line.map(([x,y,z,w=r],i)=>{
    const a=line[max(0,i-1)],b=line[min(line.length-1,i+1)]
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    let bx=dy*az-dz*ay,by=dz*ax-dx*az,bz=dx*ay-dy*ax
    if(hypot(bx,by,bz)<1e-8){bx=0;by=-dz;bz=dy}
    const l=hypot(bx,by,bz)||1
    bx/=l;by/=l;bz/=l
    const d=hypot(dx,dy,dz)||1
    ax=(by*dz-bz*dy)/d;ay=(bz*dx-bx*dz)/d;az=(bx*dy-by*dx)/d
    return steps(n,t=>{
      const u=w*cos(2*PI*t),v=w*sin(2*PI*t)
      return [x+ax*u+bx*v,y+ay*u+by*v,z+az*u+bz*v]
    })
  }))
}
// Horizontal stations are z, half-width, bottom, shoulder, optional crown.
// Split the surface at both chamfers for a sharp, light-catching belt line.
export function hull(m,c,sections,x=0,chamfer=.115,well){
  // Split the skin at the sill and bulkhead edges. A section passing below
  // a seat must never cap the cabin across the driver's torso.
  if(well){
    const {rear,front,axles}=well
    sections=sections.slice()
    const cuts=[rear,front]
    if(well.cab){
      const {quarter,doorStart,doorEnd}=well.cab
      cuts.push(quarter??doorStart,doorEnd)
    }
    for(const [,r,z] of axles)for(let i=0;i<=16;i++)cuts.push(z+(r+.063)*cos(i*PI/16))
    for(const cut of cuts){
      const i=sections.findIndex(a=>a[0]>cut)
      if(i<1||sections[i-1][0]===cut)continue
      const a=sections[i-1],b=sections[i],f=(cut-a[0])/(b[0]-a[0])
      sections.splice(i,0,[cut,...a.slice(1,4).map((v,j)=>v+f*(b[j+1]-v))])
    }
  }
  if(well?.cab){
    // Duplicate only the two jamb edges, keeping the unbroken exterior
    // and the cabin wall joined to a lowered sill under the swinging door.
    const {quarter,doorStart,doorEnd,base}=well.cab,start=quarter??doorStart
    sections=sections.flatMap(row=>{
      const [z,w,y]=row
      if(z<start||z>doorEnd)return [row]
      const sill=[z,w,y,base]
      return z===start?[row,sill]:z===doorEnd?[sill,row]:[sill]
    })
  }
  const rows=sections.map(([z,w,y,h,top=h+.014])=>{
    // The painted side and the underside both turn up above the tyre.
    // Leave the cabin floor at its original height under the passenger seats.
    if(well)for(const [,r,station] of well.axles){
      const sq=(r+.063)**2-(station-z)**2
      if(sq>=-1e-8)y=min(h-.06,max(y,r+Math.sqrt(max(0,sq))))
    }
    const a=min((h-y)*.35,chamfer),b=min(w*.43,chamfer)
    return [[x-w+b,y,z],[x-w,y+a,z],[x-w,h-a,z],[x-w+b,h,z],
      [x,top,z],[x+w-b,h,z],[x+w,h-a,z],[x+w,y+a,z],[x+w-b,y,z]]
  })
  for(const [i,j] of [[0,1],[1,2],[2,3],[3,5],[5,6],[6,7],[7,8]])
    if(!well||i!==3)m.skin(c,rows.map(row=>row.slice(i,j+1)))
    else {
      const {rear,front,y}=well
      for(let k=1;k<rows.length;k++){
        const before=rows[k-1],after=rows[k]
        if(before[0][2]>=rear&&after[0][2]<=front){
          const under=a=>[a[0],y,a[2]]
          m.skin(dark,[before,after].map(row=>[row[3],under(row[3]),under(row[5]),row[5]]))
          for(const q of [before,after])if(!well.openRear&&q[0][2]===rear||q[0][2]===front)
            m.face(steel,[q[3],q[5],under(q[5]),under(q[3])])
        }else m.skin(c,[before.slice(3,6),after.slice(3,6)])
      }
    }
  // Keep the wheel arches outboard of the APC gangway and the
  // tank's footwell. Only recess the central part of the belly.
  const keel=well?.keel??(well?.openRear ? .57 : null)
  m.skin(c,rows.map(row=>{
    const a=row.at(-1),b=row[0],z=a[2]
    if(keel==null)return [a,b]
    const inner=min(.91,a[0]-x-.01)
    const floor=well.openRear||z>=well.rear&&z<=well.front?min(keel,a[1]):a[1]
    return [a,[x+inner,a[1],z],[x+inner,floor,z],[x-inner,floor,z],[x-inner,b[1],z],b]
  }))
  if(!well?.openRear)m.face(c,rows[0].slice().reverse())
  m.face(c,rows.at(-1))
}
export function loft(m,c,rows,x=0,n=16){
  m.skin(c,rows.map(([z,y,w,h])=>steps(n,t=>[x+cos(2*PI*t)*w,y+sin(2*PI*t)*h,z])))
}
export function well(s,rear,front){
  const axles=s.noTyres?[]:s.axles.filter(([x,,,t])=>x>0&&x-t/2<s.w*.36+.15)
  return {rear,front,axles,cab:s.cab,y:Math.max(s.clearance+.028,Math.min(...s.seatOffsets.map(o=>o[1]))-.38)}
}
export function seat(m,x,y,z,color=0x283348,bucket=false,nose=.295){
  hull(m,color,[[z-.273,.278,y-.114,y-.018],[z+min(.137,nose*.45+.01),.309,y-.127,y],[z+nose,.28,y-.096,y+.036]],x,.048)
  m.add(color,x,y+.342,z-.269,.564,.744,.123,.135)
  m.add(color,x,y+.822,z-.335,.368,.235,.135,.115)
  m.add(steel,x,y+.715,z-.32,.16,.109,.045)
  for(const j of sides){
    const xx=x+j*.25
    tube(m,bucket?0x7e7273:steel,[[xx,y+.03,z+min(.18,nose*.75)],[xx,y+.117,z-.127],[xx,y+.515,z-.201],
      [x+j*.169,y+.691,z-.216]],bucket?.04:.016)
    if(bucket)m.add(dark,x+j*.122,y+.577,z-.221,.114,.076,.024,.136)
  }
}
export function cockpit(ctx,trim=0x313849,extraSeats=[]){
  const {m,s,kind,moving}=ctx
  const x=s.seatX,y=s.seatY,z=s.seatZ
  for(const [a,b,c] of [...s.seatOffsets,...extraSeats]){
    const nose=kind==='tank'?.19:kind==='apc'&&c===z?.041:undefined
    seat(m,a,b,c,trim,s.performance||kind==='buggy',nose)
  }
  const width=kind==='excavator'||kind==='dragster'?.713:s.w*.776
  const ox=kind==='excavator'?x:0
  m.add(dark,ox,y+.478,z+.725,width,.147,.304,-.147)
  m.add(carbon,x,y+.58,z+.648,.46,.225,.105,-.245)
  m.add(0x122434,x,y+.583,z+.581,.42,.17,.013,-.245)
  for(const j of sides){
    disc(m,steel,x+j*.107,y+.59,z+.562,.125,.02,.125,Y)
    disc(m,dark,x+j*.107,y+.59,z+.546,.109,.02,.109,Y)
    m.rail(j<0?red:cyan,[x+j*.107,y+.59,z+.533],[x+j*.107+.035,y+.624,z+.533],.011)
    m.add(steel,x+j*.226,y+.205,z+.566,.075,.088,.1)
  }
  if(s.seats>1&&kind!=='bus'){
    m.add(carbon,0,y+.157,z+.283,.267,.335,.791)
    m.add(steel,0,y+.311,z+.473,.224,.285,.042,-.382)
    m.add(cyan,0,y+.321,z+.451,.184,.212,.023,-.382)
    if(shiftStyle(kind)==='stick'){
      const lever=moving('shiftLever',[.018,y+.323,z+.165])
      disc(lever,chrome,0,.054,0,.032,.125,.032)
      oval(lever,carbon,0,.119,0,.086,.092,.091)
      lever.add(steel,0,.16,0,.045,.01,.044)
    }else{
      disc(m,chrome,0,y+.35,z+.165,.032,.142,.032)
      oval(m,carbon,0,y+.442,z+.165,.086,.092,.091)
    }
  }
  if(kind==='bus'){
    const stalk=moving('columnShift',[x-.208,y+.692,z+.477])
    m.rail(steel,[x-.017,y+.697,z+.474],[x-.213,y+.692,z+.477],.023)
    stalk.add(steel,-.047,0,0,.101,.018,.02)
    stalk.add(carbon,-.104,0,0,.073,.041,.041)
    stalk.add(amber,-.081,0,0,.009,.043,.043)
  }
  const steering=moving('steering',[x,y+.71,z+.45])
  if(kind==='tank'||kind==='excavator'){
    for(const j of sides)tube(steering,carbon,[[j*.193,-.247,.048],[j*.193,0,0],[j*.193,.074,0,.034]],.022)
  }else{
    ring(steering,rubber,0,0,0,.19)
    for(const j of [-1,0,1])steering.rail(chrome,[0,0,0],[j*.19,j?0:-.19,0],.032,.028)
    disc(steering,carbon,0,0,0,.136,.061,.114,Y)
    m.rail(dark,[x,y+.71,z+.45],[x,y+.411,z+.749],.071)
  }
}
export function outline(ctx,thick=.028){
  const {m,panes}=ctx
  for(const {points,indices} of panes){
    const n=indices[1]
    if(!n)continue
    const end=points.length-n
    for(const i of [0,end])tube(m,carbon,points.slice(i,i+n),thick)
    for(const i of [0,n-1])tube(m,carbon,points.filter((_,j)=>j%n===i),thick)
  }
}
export function cabin(ctx){
  const {m,s,kind}=ctx,[x,r,h,back,base,top,taper]=cabs[kind]
  hull(m,enamel,[[back-.068,r*taper+.043,h,h+.106],[top-.11,r*taper+.055,h,h+.129],[top+.076,r*taper,h,h+.086]],x,.042)
  const fixed=s.cab?[ctx.panes[0],...ctx.panes.slice(1+s.cab.count)]:ctx.panes
  outline({m,panes:fixed},kind==='armored'?.051:.036)
  for(const j of sides){
    const xx=x+j*r
    m.rail(enamel,[xx,s.belt,base],[x+j*r*taper,h,top],.085)
    m.rail(enamel,[xx,s.belt,back],[x+j*r*taper,h,back],.099)
    if(s.cab){
      const start=s.cab.quarter??s.cab.doorStart
      m.face(enamel,[[xx,s.belt,back],[xx,s.belt,start],[xx*taper,h,start],[xx*taper,h,back]])
      m.add(carbon,xx,s.belt-.017,(base+s.cab.doorEnd)*.5,.075,.064,base-s.cab.doorEnd)
    }else m.add(carbon,xx,s.belt-.017,(back+base)*.5,.075,.064,base-back)
    if(kind!=='bus'&&!s.cab){
      const xi=x+j*(r-.116),handle=s.seatZ+.128
      m.add(0x383948,xi,s.belt-.17,handle,.096,.257,.692)
      m.add(0x252838,xi-j*.054,s.belt-.208,handle,.088,.068,.588)
      m.add(steel,xi-j*.055,s.belt-.083,handle+.173,.038,.04,.16)
      for(let q=0;q<3;q++)m.add(dark,xi-j*.066,s.belt-.111,handle-.136+.039*q,.052,.017,.025)
    }
    if(kind==='excavator'||kind==='apc'||kind==='bus')continue
    const xp=x+j*(r+.175)
    tube(m,carbon,[[xx,s.belt+.068,base-.17],[xp,s.belt+.198,base-.153],[xp,s.belt+.51,base-.121]],.029)
    m.add(dark,xp,s.belt+.418,base-.119,.208,.389,.109,0,-j*.29)
    m.add(chrome,xp+j*.014,s.belt+.418,base-.185,.181,.357,.019,0,-j*.29)
    if(!s.cab)m.add(dark,xx,s.belt-.201,back+.288,.066,.046,.232)
  }
  const y=s.belt
  for(const j of sides)m.rail(dark,[x+j*r*.86,y+.076,base+.054],[x+j*.026,y+.048,base+.087],.032)
}
export function grille(m,z,y,width,height,n=5,c=steel){
  m.add(dark,0,y,z,width,height,.061)
  for(let i=0;i<n;i++)m.add(c,0,y+height*((i+.5)/n-.5),z+.036,width*.969,height*.39/n,.045)
}
export const shockMount=(x,z)=>[Math.sign(x)*.519,1.14,z*.805]
export function arch(m,c,x,r,z,width,thickness=.075){
  const dir=Math.sign(x)||1
  const at=(t,w,a)=>[x+w*dir,r+a*sin(t*PI),z+a*cos(t*PI)]
  const profile=t=>[[0,r+.041],[width*.49,r+.041],[width*.54,r+.071],[width*.49,r+thickness+.05],[-width*.54,r+thickness+.05]]
    .map(([w,a])=>at(t,w,a))
  m.skin(c,steps(18,profile))
}
export function emergency(ctx,y,z,r=.81){
  const {m,moving}=ctx
  m.add(carbon,0,y-.091,z,r*2,.066,.226)
  for(const j of sides){
    m.add(0x9c0b12,r*j*.5,y,z,r-.03,.124,.213)
    const led=moving(j<0?'beaconA':'beaconB',[r*j*.5,y,z])
    for(let i=0;i<6;i++)led.add(i===4?ice:red,r*(i-2.5)/6,0,0,r*.141,.119,.231)
  }
}

// Catmull–Rom interpolation for tapered bodywork and windswept trim.
// A fourth point coefficient, where present, is local paint brightness.
export function curves(points,n=4){
  const out=[]
  for(let i=0;i<points.length-1;i++){
    const a=points[max(0,i-1)],b=points[i],c=points[i+1],d=points[min(points.length-1,i+2)]
    for(let k=0;k<n;k++){
      const t=k/n
      out.push(b.map((x,j)=>x+.5*t*(c[j]-a[j]+t*(2*a[j]-5*x+4*c[j]-d[j]+
        t*(-a[j]+3*x-3*c[j]+d[j])))))
    }
  }
  out.push(points.at(-1))
  return out
}
