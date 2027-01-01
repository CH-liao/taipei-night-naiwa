import {waters,wetAt,left,right,west,mouth,island,ledges,seaPiers} from './world-coast.js'
import {spurY,viaductY,cutY} from './frontier.js'
import {marine,traceWall,cameraCar,moveBody} from './rules.js'
import {streets,project,gap,allContracts as contracts} from './contracts.js'
import {taipei101,bounds,venues,shops,garage,marinas,ground,nearbyWalls} from './map.js'
import {bridgeY,expressY,terrain,riverAt,basement} from './world-regions.js'

import {campusTarget} from './campus-targets.js'
import {scenic} from './scenic-roads.js'
import {promenades} from './tech-campus.js'

const height=(r,x,z)=>r.type==='slip'?spurY(z):r.type==='underpass'?cutY(z):r.type==='flyover'?viaductY(x):r.type==='parking'?(basement(x,z)??0):r.type==='bridge'?bridgeY(x):r.type==='express'?expressY(z):
  r.z1===r.z2&&r.z1===-480&&Math.abs(x-96)<11?0:terrain(x,z)
const lanes=streets.map(r=>({...r,nodes:[]}))
const graph=new Map()
function node(r,x,z){
  const y=height(r,x,z),key=x+','+z+','+Math.round(y*10)
  let p=graph.get(key)
  if(!p){p={x,y,z,edges:[]};graph.set(key,p)}
  if(!r.nodes.includes(p))r.nodes.push(p)
  return p
}
// Two streets crossing in plan only join when they share the same deck.
for(const r of lanes){
  node(r,r.x1,r.z1);node(r,r.x2,r.z2)
  if(r.x1!==r.x2)continue
  for(const s of lanes){
    if(s.z1!==s.z2||r.x1<s.x1||r.x1>s.x2||s.z1<r.z1||s.z1>r.z2)continue
    node(r,r.x1,s.z1);node(s,r.x1,s.z1)
  }
}
const keelung=lanes.find(r=>r.z1===624&&r.z2===624&&r.x1<=-36&&r.x2>=-36)
const gongguan=lanes.find(r=>r.z1===564&&r.z2===564&&r.x1===-96)
if(keelung&&gongguan){
  const a=node(gongguan,-96,564),b=node(keelung,-36,624),cost=Math.hypot(60,60)
  a.edges.push({to:b,cost});b.edges.push({to:a,cost})
}
for(const r of lanes){
  r.nodes.sort((a,b)=>a.x-b.x+a.z-b.z)
  for(let i=1;i<r.nodes.length;i++){
    const a=r.nodes[i-1],b=r.nodes[i]
    const dist=Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)
    const cost=dist*(['express','flyover'].includes(r.type)?.8:['airstrip','runway'].includes(r.type)?2:1)
    a.edges.push({to:b,cost})
    if(r.type!=='oneway')b.edges.push({to:a,cost})
  }
}
const bends=[]
for(const road of scenic){
  let prev
  for(const {x,z} of road){
    const y=terrain(x,z),key=x+','+z+','+Math.round(y*10)
    const next=graph.get(key)??{x,y,z,edges:[]}
    if(prev){
      const cost=gap(prev,next)
      prev.edges.push({to:next,cost})
      next.edges.push({to:prev,cost})
    }
    bends.push(next)
    prev=next
  }
}
function approach(p){
  if(Math.abs(p.x-43)<27&&Math.abs(p.z+528)<20)return {x:43,z:-505}
  for(const v of venues)if(Math.abs(p.x-v.x)<10&&Math.abs(p.z-v.z)<9)return v.door
  if(Math.abs(p.x-garage.x)<13&&p.z<garage.door.z&&p.z>-85)return garage.door
  for(const v of shops)if(v.type!=='garage'&&Math.abs(p.x-v.x)<5&&Math.abs(p.z-v.z)<4)return {x:v.x,z:v.z+4.5}
  if(riverAt(p.x,p.z)&&!(p.y>=5))return marinas.reduce((a,b)=>gap(a,p)<gap(b,p)?a:b)
  return p
}
function clear(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),n=Math.ceil(len/.65)
  let y=a.y??ground(a.x,a.z)
  for(let i=1;i<=n;i++){
    const x=a.x+dx*i/n,z=a.z+dz*i/n,next=ground(x,z,y)
    if(Math.abs(next-y)>.65||!moveBody({x,y:next,z},0,0,.25))return false
    y=next
  }
  return b.y==null||Math.abs(y-b.y)<.75
}
function access(p,start){
  const options=lanes.map(r=>{
    const q=project(p,r)
    q.y=height(r,q.x,q.z)
    const diff=Math.abs((p.y??ground(p.x,p.z))-q.y)
    return {r,q,d:gap(p,q)+diff*2}
  }).sort((a,b)=>a.d-b.d)
  if(p.x>990&&p.z>550||p.x< -810&&p.z< -1100){
    let distance=Math.min(10,options[0].d),closest
    for(const bend of bends){
      const d=gap(p,bend)
      if(d<distance){distance=d;closest=bend}
    }
    if(closest&&clear(p,closest))return {nodes:[closest],q:closest,r:closest}
  }
  for(const {q,r} of options.slice(0,36)){
    if(!clear(p,q))continue
    const points=r.nodes
    const k=points.findIndex(a=>a.x+a.z>=q.x+q.z)
    const nodes=points[k]&&gap(points[k],q)<.01?[points[k]]:
      (r.type==='oneway'?[points[start?k:k-1]]:[points[k-1],points[k]]).filter(Boolean)
    if(nodes.length)return {nodes,q,r}
  }
  // The west teaching court opens onto two narrow alleys beside E2.
  if(p.x>=-85&&p.x<=-10&&p.z>=729&&p.z<=747){
    const r=lanes.find(s=>s.z1===705&&s.z2===705&&s.x1===-96)
    if(r)for(const x of p.x<-46?[-87,-5]:[-5,-87]){
      const a={x:p.x,z:730.2},b={x,z:a.z},q={x,z:705,y:0}
      if(clear(p,a)&&clear(a,b)&&clear(b,q))return {nodes:r.nodes.slice(0,2),q,corner:a,exit:b,r}
    }
  }
  if(p.x>-90&&p.x<184&&p.z>439&&p.z<558){
    // Thread the path through actual openings between palm beds.
    const south=p.z>516,r=lanes.find(l=>l.z1===516&&l.x1===-96)
    if(r)for(const z of (south?[527,537.7,538.5,528]:[503,501,478])){
      const corner={x:p.x,z}
      if(!clear(p,corner))continue
      for(let i=0;i<52;i++)for(const s of [-1,1]){
        const x=p.x+i*s
        if(x< -95||x>179)continue
        const exit={x,z},q={x,z:516,y:0}
        if(!clear(corner,exit)||!clear(exit,q))continue
        const j=r.nodes.findIndex(k=>k.x>=x)
        if(j>0)return {nodes:r.nodes.slice(j-1,j+1),q,corner,exit,r}
      }
    }
  }
  // The recessed library court exits south of the bridge rails.
  if(p.x>=78&&p.x<=127&&p.z>=653&&p.z<=684){
    const r=lanes.find(s=>s.x1===56&&s.x2===56&&s.z1===624)
    if(r)for(const z of [679,680,681.5]){
      const a={x:p.x,z},b={x:56,z}
      if(clear(p,a)&&clear(a,b))return {nodes:r.nodes.slice(0,2),q:b,corner:a,r}
    }
  }
  // Try two corners to get out of a frontage or a recessed passage.
  for(const {q,r} of options.slice(0,15))for(const end of r.nodes){
    for(const corner of [{x:p.x,z:end.z},{x:end.x,z:p.z}]){
      if(clear(p,corner)&&clear(corner,end))return {nodes:[end],q:end,corner,r}
    }
  }
}
const coords=({x,y,z})=>({x,y,z})
function solve(a,b,avoid){
  const pending=new Set(a.nodes),cost=new Map(),previous=new Map()
  for(const p of pending)cost.set(p,gap(a.q,p))
  let target,best=Infinity
  while(pending.size){
    let p,min=Infinity
    for(const v of pending)if(cost.get(v)<min){p=v;min=cost.get(v)}
    if(min>=best)break
    pending.delete(p)
    if(b.nodes.includes(p)&&min+gap(p,b.q)<best){best=min+gap(p,b.q);target=p}
    for(const edge of p.edges){
      const q=edge.to,d=min+edge.cost*(avoid?.has(q)&&avoid.has(p)?6:1)
      if(d>=(cost.get(q)??Infinity))continue
      previous.set(q,p);cost.set(q,d);pending.add(q)
    }
  }
  const out=[]
  for(let p=target;p;p=previous.get(p))out.unshift(p)
  return out
}
function compact(path){
  return path.filter(Boolean).filter((p,i,all)=>!i||gap(all[i-1],p)>.01)
}
const oneWay=lanes.filter(r=>r.type==='oneway')
function againstTraffic(a,b){
  return a.z>b.z&&oneWay.some(r=>a.z>r.z1&&b.z<r.z2&&Math.abs(a.x-r.x1)<r.w/2&&Math.abs(b.x-r.x1)<r.w/2)
}
const onCampus=p=>p.x>=-86&&p.x<=-10&&p.z>=299&&p.z<=326||p.x>=-96&&(p.x<=288||p.x<480&&p.z<528)&&p.z>=352&&p.z<=840
// Named markers, mission steps, live positions and recovery targets keep their
// own coordinates. Map footprints resolve before they become a named pin.
function arrival(p){
  const {x,z,width,name}=taipei101
  if(p&&(!p.name||p.name===name)&&!p.loss&&!p.delivery&&!p.y&&Math.max(Math.abs(p.x-x),Math.abs(p.z-z))<=width/2)
    return {...p,x,z:z+width/2+2,name}
  if(!p||p.name||p.use||p.loss||p.delivery||p.y!=null&&p.y!==0||!onCampus(p))return p
  return campusTarget(p.x,p.z)??p
}
const walks=[...promenades,[72,624,7.6,104],[72,677.8,12,2],[72,556.16,12,2]]
const axes=[...new Set(walks.filter(([, ,w,d])=>d>w).map(([x])=>x))]
const rows=[...new Set(walks.filter(([, ,w,d])=>w>d).map(([,z])=>z))]
// Derive two-turn passages from the gaps between actual obstacles. A
// walkway centreline may miss an alley or meet a net along its extension.
// Here wall projections only propose turns. follow() still checks the
// ground, clearance, poles and current deck along all three legs.
function corridors(a,b,options){
  const reach=22,r=.34
  const minX=Math.min(a.x,b.x)-reach,maxX=Math.max(a.x,b.x)+reach
  const minZ=Math.min(a.z,b.z)-reach,maxZ=Math.max(a.z,b.z)+reach
  const walls=new Set(),y=a.y??ground(a.x,a.z)
  // A radius of 24 uses the spatial index instead of the full wall list.
  for(let x=minX+23;x<maxX+23;x+=46)for(let z=minZ+23;z<maxZ+23;z+=46){
    for(const w of nearbyWalls(x,z,24)){
      if(w.base>=y+1.83||w.base+w.h<=y+.01)continue
      walls.add(w)
    }
  }
  function sweep(axis,cross,width,depth){
    const lo=Math.min(a[axis],b[axis]),hi=Math.max(a[axis],b[axis])
    const near=Math.min(a[cross],b[cross]),far=Math.max(a[cross],b[cross])
    let left=lo-reach,right=hi+reach
    const spans=[]
    for(const w of walls){
      const start=w[cross]-w[depth]/2-r,end=w[cross]+w[depth]/2+r
      if(end<near||start>far)continue
      const u=w[axis]-w[width]/2-r,v=w[axis]+w[width]/2+r
      if(v<left||u>right)continue
      // The first and last legs must reach the same interval.
      for(const p of [a,b]){
        if(p[cross]<start||p[cross]>end)continue
        if(p[axis]<=u)right=Math.min(right,u)
        if(p[axis]>=v)left=Math.max(left,v)
      }
      if(left>=right)return
      spans.push([u,v])
    }
    spans.sort((m,n)=>m[0]-n[0])
    function opening(end){
      if(end-left<.1)return
      // Favour a generous margin at both corners, without detouring
      // through the middle of a wide plaza.
      const inset=Math.min(1,(end-left)/2)
      const t=Math.max(left+inset,Math.min(end-inset,(lo+hi)/2))
      options.push([{[axis]:t,[cross]:a[cross]},{[axis]:t,[cross]:b[cross]},b])
    }
    for(const [u,v] of spans){
      opening(Math.min(u,right))
      left=Math.max(left,v)
      if(left>=right)return
    }
    opening(right)
  }
  sweep('x','z','w','d')
  sweep('z','x','d','w')
}
// Only run on a new plan. Trace a standing person's full width at normal
// 30 Hz walking intervals. Carry the current floor across every corner.
function footway(a,b){
  function follow(corners){
    const path=[a]
    let y=a.y??ground(a.x,a.z)
    for(const end of corners){
      const start=path.at(-1),n=Math.ceil(gap(start,end)/.15)
      for(let i=1;i<=n;i++){
        const x=start.x+(end.x-start.x)*i/n,z=start.z+(end.z-start.z)*i/n
        const next=ground(x,z,y)
        if(Math.abs(next-y)>.28||!moveBody({x,y:next,z},0,0,.34,1.83))return
        y=next
      }
      if(end.y!=null&&Math.abs(y-end.y)>.28)return
      if(n||end===b)path.push({...end,y})
    }
    return path
  }
  const straight=follow([b])
  if(straight){
    // Split the long rising and falling legs for grade-aware progress.
    if(Math.abs(a.x-72)<3.4&&Math.abs(b.x-72)<3.4&&Math.abs(a.z-b.z)>12){
      const levels=[572,612,636,676].filter(z=>(z-a.z)*(z-b.z)<0)
      if(a.z>b.z)levels.reverse()
      return follow([...levels.map(z=>({x:a.x+(b.x-a.x)*(z-a.z)/(b.z-a.z),z})),b])??straight
    }
    return straight
  }
  const options=[[{x:a.x,z:b.z},b],[{x:b.x,z:a.z},b]]
  const short=gap(a,b)<=160
  if(short)corridors(a,b,options)
  const passages=new Set(options)
  for(const x of axes)if(Math.abs(a.x-x)+Math.abs(b.x-x)<Math.abs(a.x-b.x)+40)
    options.push([{x,z:a.z},{x,z:b.z},b])
  for(const z of rows)if(Math.abs(a.z-z)+Math.abs(b.z-z)<Math.abs(a.z-b.z)+40)
    options.push([{x:a.x,z},{x:b.x,z},b])
  // Limit the amount of work on very long cross-campus requests. For more
  // complex journeys the road graph remains connected to all 47 approaches.
  const distance=points=>points.reduce((len,p,i)=>len+gap(points[i-1]??a,p),0)
  let budget=short?8:1
  for(const points of options.sort((p,q)=>distance(p)-distance(q))){
    if(!passages.has(points)&&budget--<=0)continue
    const path=follow(points)
    if(path)return path
  }
}
export function route(from,to,alternate=false){
  return plan(from,arrival(to),alternate,!from.vehicle)
}
// A pin inside a building, fenced lot or disconnected driveway is not
// itself a lane. Guide the driver to a reachable curb on the main network.
const connected=new Set()
const queue=[lanes.find(r=>r.type==='bridge').nodes[0]]
for(const n of queue){
  if(connected.has(n))continue
  connected.add(n)
  for(const e of n.edges)if(!connected.has(e.to))queue.push(e.to)
}
function curbAccess(p){
  let best=Infinity,result
  for(const r of lanes){
    if(!r.nodes.every(n=>connected.has(n))||r.type==='oneway')continue
    const q=project(p,r)
    q.y=height(r,q.x,q.z)
    const score=gap(p,q)+4*Math.abs((p.y??ground(p.x,p.z))-q.y)
    if(score>=best)continue
    const j=r.nodes.findIndex(n=>n.x+n.z>=q.x+q.z)
    if(j<0)continue
    const nodes=r.nodes.slice(Math.max(0,j-1),j+1)
    result={q,r,nodes,curb:true}
    best=score
  }
  return result
}
function plan(from,to,alternate,walking){
  const local=onCampus(from)&&onCampus(to)
  if(local&&walking&&!alternate){
    const path=footway(from,to)
    if(path)return path
  }
  if(!local&&gap(from,to)<32&&!againstTraffic(from,to)&&clear(from,to))return [from,to]
  const first=approach(from),last=approach(to)
  let a=access(first,true),b=access(last,false)
  let path=a&&b?solve(a,b):[]
  if(!path.length&&!walking){
    if(!a?.nodes.some(n=>connected.has(n)))a=curbAccess(first)
    if(!b?.nodes.some(n=>connected.has(n)))b=curbAccess(last)
    if(a&&b)path=solve(a,b)
  }
  if(!path.length)return [from]
  if(alternate)path=solve(a,b,new Set(path))
  if(a.r===b.r&&clear(a.q,b.q)&&
    (a.r.type!=='oneway'||a.q.z<=b.q.z))path=[]
  // Stop at the road approach. Dismounting immediately plans the last leg.
  if(!walking&&(onCampus(to)||b.curb)){
    const drive=compact([from,first,a.corner,a.exit,a.q,...path.map(coords),b.q])
    if(drive.length===1)drive.push(b.q)
    return drive
  }
  const result=compact([from,first,a.corner,a.exit,a.q,...path.map(coords),b.q,b.exit,b.corner,last])
  // The centreline of the small apron passes straight through the
  // parked exhibition bike. Use the taxiway beside it when walking in.
  if(walking&&to.kind==='hive'&&to.z===126&&Math.abs(to.x)>4){
    const i=result.findIndex(q=>q.x===0&&q.z===96)
    if(i>=0){
      const turn={x:to.x,z:96}
      if(clear(result[i],turn)&&clear(turn,to))return [...result.slice(0,i+1),turn,to]
    }
  }
  if(last!==to&&!riverAt(to.x,to.z)&&clear(last,to))result.push(to)
  return result
}
export const mapBox=wide=>wide?bounds:{minX:-116,maxX:116,minZ:-112,maxZ:170}
export function mapPoint(b,u,v){
  const size=Math.max(b.maxX-b.minX+15,b.maxZ-b.minZ+16)
  return {x:Math.round((u-.5)*size+(b.maxX+b.minX)/2),z:Math.round((v-.5)*size+(b.maxZ+b.minZ)/2)}
}
export function mapView(room){
  const base=mapBox(room.wide)
  if(!room.zoom||!room.focus)return base
  const span=Math.max(base.maxX-base.minX+15,base.maxZ-base.minZ+16)/(2*room.zoom)
  const {x,z}=room.focus
  return {minX:x-span+7.5,maxX:x+span-7.5,minZ:z-span+8,maxZ:z+span-8}
}
export function zoomMap(room,factor,u=.5,v=.5){
  const box=mapView(room)
  const size=Math.max(box.maxX-box.minX+15,box.maxZ-box.minZ+16)
  const zoom=Math.min(8,Math.max(1,(room.zoom||1)*factor))
  const delta=size*(1-(room.zoom||1)/zoom)
  room.focus=zoom===1?null:{x:(box.minX+box.maxX)/2+(u-.5)*delta,z:(box.minZ+box.maxZ)/2+(v-.5)*delta}
  room.zoom=zoom
}
// Map markers keep their local range independently of the overhead name tags.
export function nearbyPlayer(me,p,state){
  if(!p.hp||!me.hp||p.protect||p.vehicle)return false
  const distance=gap(me,p)
  if(distance>26||Math.abs(p.y-me.y)>6)return false
  const eye={x:me.x,y:me.y+(me.crouch?1:1.48),z:me.z}
  const d={x:p.x-me.x,y:p.y+(p.crouch?1:1.48)-eye.y,z:p.z-me.z}
  const len=Math.hypot(d.x,d.y,d.z)||1
  d.x/=len;d.y/=len;d.z/=len
  if(traceWall(eye,d,.025)<len)return false
  for(const group of [state.vehicles,state.craft])if(group)for(const v of group.values()){
    if(v.id!==me.vehicle&&gap(me,v)<len+7&&cameraCar(eye,d,v)<len)return false
  }
  return true
}
// Visibility graph around the inland peninsula and lighthouse island.
// Chart lanes leave clearance for the wide boats. Only the final approach
// may come close to a quay.
export function waterRoute(origin,pin){
  const clip=(v,a,b)=>Math.max(a,Math.min(b,v))
  const nearest=waters.map(({x,z,w,d})=>({
    x:clip(pin.x,x-w/2+5,x+w/2-5),z:clip(pin.z,z-d/2+5,z+d/2-5)
  })).sort((a,b)=>Math.hypot(a.x-pin.x,a.z-pin.z)-Math.hypot(b.x-pin.x,b.z-pin.z))[0]
  const end=wetAt(pin.x,pin.z)?pin:nearest
  if(origin.x>=left&&origin.x<=right&&end.x>=left&&end.x<=right&&
      origin.z<mouth&&end.z<mouth&&Math.abs(end.z-origin.z)>36)
    return compact([origin,{x:-156,z:origin.z},{x:-156,z:end.z},end])
  const nodes=[origin,end,{x:-121,z:-33},{x:-121,z:-12},{x:west-28,z:mouth+28},{x:(left+right)/2,z:mouth+28}]
  for(const a of [-1,1])for(const b of [-1,1])
    nodes.push({x:island.x+a*(island.w/2+16),z:island.z+b*(island.d/2+16)})
  function blocked(a,b,x0,z0,x1,z1){
    let lo=0,hi=1
    for(const [p,v,l,r] of [[a.x,b.x-a.x,x0,x1],[a.z,b.z-a.z,z0,z1]]){
      if(!v){if(p<=l||p>=r)return false;continue}
      const t=(l-p)/v,u=(r-p)/v
      lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u))
    }
    return lo<hi
  }
  const links=nodes.map(()=>[]),cost=nodes.map(()=>Infinity),seen=new Set()
  cost[0]=0;links[0]=[origin]
  while(seen.size<nodes.length){
    let i=-1
    for(let k=0;k<nodes.length;k++)if(!seen.has(k)&&cost[k]<(cost[i]??Infinity))i=k
    if(i<0)return []
    if(i===1)return compact(links[1])
    seen.add(i)
    const a=nodes[i]
    for(const [j,b] of nodes.entries()){
      if(seen.has(j)||blocked(a,b,-115,-29,right,-15)||blocked(a,b,west,-1600,left,mouth)||
        blocked(a,b,island.x-island.w/2,island.z-island.d/2,island.x+island.w/2,island.z+island.d/2)||
        ledges.some(e=>e.reach&&blocked(a,b,e.x-e.reach/2,e.z-6,e.x+e.reach/2,e.z+6)))continue
      const d=cost[i]+Math.hypot(b.x-a.x,b.z-a.z)
      if(d<cost[j]){cost[j]=d;links[j]=[...links[i],b]}
    }
  }
}
// Ordinary pins, lost property and delivery approaches can interrupt each
// other. The job comes from the server and never lives in the pin stack.
export function setDestination(room,point){
  room.pin=arrival(point)
  room.beforeDelivery=room.beforeLoss=room.nav=null
}
export function guideLoss(room,item,name){
  if(room.pin?.delivery)finishDelivery(room)
  if(!room.pin?.loss)room.beforeLoss=room.pin??null
  room.pin={x:item.x,y:item.y,z:item.z,loss:item.id,name}
  room.nav=null
}
export function finishLoss(room){
  if(room.pin?.loss){
    room.pin=room.beforeLoss??null
    room.nav=null
  }
  if(room.beforeDelivery?.loss)room.beforeDelivery=room.beforeLoss??null
  room.beforeLoss=null
}
// A delivery temporarily guides the owner to its boarding point. It must
// never discard an ordinary pin or clear a pin shared with teammates.
export function guideDelivery(room,event){
  if(!room.pin?.delivery)room.beforeDelivery=room.pin??null
  room.nav=null
  room.pin={x:event.x,y:event.y,z:event.z,name:event.name,delivery:event.vehicle}
}
export function finishDelivery(room){
  if(room.pin?.delivery){room.pin=room.beforeDelivery??null;room.nav=null}
  room.beforeDelivery=null
}
const separation=(a,b)=>Math.hypot(gap(a,b),(a.y??ground(a.x,a.z))-(b.y??ground(b.x,b.z)))
// Positive yaw looks from +Z toward +X (screen left). The HUD glyph
// points up, unlike the map triangle whose tip is along the +Z axis.
export function routeBearing(nav,view,seated){
  if(!nav?.next||nav.unreachable)return null
  const dx=nav.next.x-view.pos.x,dz=nav.next.z-view.pos.z
  if(dx*dx+dz*dz<.0625)return null
  return view.yaw+(seated&&view.rear?Math.PI:0)-Math.atan2(dx,dz)
}
// Project onto the next few legs, including grade. Never snap across a
// multi-level junction just because the roads overlap in plan view.
function advancePath(path,me){
  let best=144,passed=-1
  for(let i=1;i<path.length&&i<=5;i++){
    const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z
    const t=Math.max(0,Math.min(1,((me.x-a.x)*dx+(me.z-a.z)*dz)/(dx*dx+dz*dz||1)))
    const x=me.x-a.x-dx*t,z=me.z-a.z-dz*t,d2=x*x+z*z
    if(d2>=best)continue
    const y=(a.y??ground(a.x,a.z))*(1-t)+(b.y??ground(b.x,b.z))*t
    if(Math.abs((me.y??0)-y)>=2.5)continue
    passed=i-1
    best=d2
  }
  if(passed>0)path.splice(0,passed)
  return passed>=0
}
export function navigate(room,me,state){
  if(room.pin&&!room.pin.name)room.pin=arrival(room.pin)
  const spec=me.job&&contracts[me.job.kind],goal=spec?.steps[me.job.index]
  const craft=state.craft.get(me.vehicle),pin=room.pin??goal,nav=room.nav
  if(!pin){room.nav=null;return}
  const offshore=pin.x===-1750&&pin.z===530||pin.x===-1530&&pin.z===15
  const swimming=me.swimming&&wetAt(me.x,me.z)
  const mode=marine(craft?.kind)||swimming&&(offshore||me.x< -1104)?'boat':craft||(!room.pin&&goal?.mode==='air')?'air':'land'
  const driving=mode==='land'&&!!me.vehicle
  const same=nav&&nav.pin===pin&&nav.mode===mode&&nav.alt===room.alt&&!!nav.driving===driving
  const onPath=same&&nav.path.length>=2&&(nav.direct||advancePath(nav.path,me))
  if(!same||(!onPath&&room.tick-nav.tick>12)){
    const vehicle=driving&&state.vehicles?.get(me.vehicle)
    const origin={x:vehicle?.x??me.x,y:vehicle?.y??me.y,z:vehicle?.z??me.z}
    // Seat height is not the street grade. Use the supporting deck.
    if(driving)origin.y=ground(origin.x,origin.z,origin.y)
    const path=mode==='air'?[origin,pin]:mode==='boat'?waterRoute(origin,pin):plan(origin,pin,room.alt,!driving)
    let pier
    if(offshore&&mode==='land'&&path.length>=2&&gap(path.at(-1),pin)>3){
      const edge=path.at(-1)
      pier=seaPiers.reduce((a,b)=>Math.abs(a.z-edge.z)<=Math.abs(b.z-edge.z)?a:b).name
      path.push(...waterRoute({x:west-4,z:edge.z},pin))
    }
    room.nav={pier,origin,pin,driving,direct:mode==='air',mode,alt:room.alt,tick:room.tick,path}
  }
  const path=room.nav.path
  const campusWalk=mode==='land'&&!driving&&onCampus(me)&&onCampus(pin)
  let next,distance=0,prev=me
  for(let i=1;i<path.length;i++){
    const p=path[i]
    if(!next&&gap(me,p)>(campusWalk?.55:6))next=p
    distance+=separation(prev,p)
    prev=p
  }
  const curb=driving&&path.length>1&&(onCampus(pin)||gap(path.at(-1),pin)>3)
  room.nav.transfer=room.nav.pier?room.nav.pier+'轉船或游泳':swimming?'游泳接駁':''
  room.nav.curb=curb
  room.nav.next=next??(curb?path.at(-1):pin)
  room.nav.distance=Math.round(distance)
  room.nav.unreachable=path.length<2&&separation(me,pin)>3
}
