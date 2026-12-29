import {spurY,viaductY,cutY} from './frontier.js'
// Marking gaps are distances along a centreline. Compute them from the full
// roads, not the short pieces sent to individual streamed sectors: a campus
// crossroads can lie in the middle of a piece, even on a sector boundary.
import {regionRoads,bridgeY,expressY,basement,terrain} from './world-regions.js'
import {campusCrossings} from './campus-crossings.js'

const {abs,min,max}=Math
const across=new Map(),along=new Map()
const street=r=>!['runway','taxiway','apron','trail'].includes(r.type)
function height(r,x,z){
  if(r.type==='slip')return spurY(z)
  if(r.type==='underpass')return cutY(z)
  if(r.type==='flyover')return viaductY(x)
  if(r.type==='bridge')return bridgeY(x)
  if(r.type==='express')return expressY(z)
  if(r.type==='parking')return basement(x,z)??0
  // The east-west street stays on the lid of the recessed busway.
  if(r.z1===-480&&r.z2===-480&&abs(x-96)<11)return 0
  return terrain(x,z)
}
function reserve(index,fixed,at,width){
  if(!index.has(fixed))index.set(fixed,new Map())
  const cuts=index.get(fixed)
  // Two adjoining road segments can contribute different widths.
  cuts.set(at,max(cuts.get(at)??0,width/2+.25))
}
const vertical=regionRoads.filter(r=>r.x1===r.x2&&street(r))
for(const h of regionRoads){
  if(h.z1!==h.z2||!street(h))continue
  const z=h.z1
  for(const v of vertical){
    const x=v.x1
    if(x<h.x1||x>h.x2||z<v.z1||z>v.z2)continue
    if(abs(height(h,x,z)-height(v,x,z))>.15)continue
    reserve(across,z,x,v.w)
    reserve(along,x,z,h.w)
  }
}
// Project the oblique Gongguan approach onto the three adjoining kerbs.
reserve(across,564,-90,20)
reserve(along,-96,570,20)
reserve(across,624,-41,22)
// Stop bars sit 0.92 m beyond each zebra edge. Clip every longitudinal
// stripe (including kerb paint) across the entire pedestrian approach.
for(const {x,z,across:horizontal,walk} of Object.values(campusCrossings)){
  reserve(horizontal?across:along,horizontal?z:x,horizontal?x:z,walk+2.2)
}
for(const index of [across,along])for(const [key,cuts] of index){
  index.set(key,[...cuts].map(([at,r])=>[at-r,at+r]).sort((a,b)=>a[0]-b[0]))
}

// Clip continuous edge stripes to both sides of the opening. Do not draw
// a short fragment of a dash inside the approach to a pedestrian crossing.
export function roadPaint(r,band,y){
  const {x,z,type,phase,length}=r
  const axis=r.across?x:z,half=length*.5
  const gaps=street(r)&&(r.across?across.get(z):along.get(x))
  let start=-half,spans
  if(gaps)for(const [lo,hi] of gaps){
    if(lo>=axis+half)break
    if(hi<=axis-half)continue
    spans??=[]
    if(lo-axis>start)spans.push([start,lo-axis])
    start=max(start,hi-axis)
  }
  if(spans&&start<half)spans.push([start,half])
  const crossing=type==='road'&&phase===1&&length>7&&abs(y)<.05&&
    (!spans||spans.some(([a,b])=>a<=-1.4&&b>=2.6))
  // Zebra stripes span ±1.125 m. The stop bar ends 2.305 m past centre.
  if(crossing)spans=(spans??[[-half,half]]).flatMap(([a,b])=>
    [[a,min(b,-1.4)],[max(a,2.6),b]].filter(([u,v])=>u<v))
  if(!spans)return {stripe:band,crossing:false,clear:true}
  function stripe(offset,width,h,color,len=length,advance=0){
    for(const [a,b] of spans){
      const lo=max(a,advance-len*.5),hi=min(b,advance+len*.5)
      if(hi-lo>.15)band(offset,width,h,color,hi-lo,(hi+lo)*.5)
    }
  }
  return {stripe,crossing,clear:false}
}
