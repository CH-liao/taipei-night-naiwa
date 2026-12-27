import {traceWall,cameraCar} from './rules.js'
import {streets,project,gap,contracts} from './contracts.js'
import {bounds,venues,shops,garage} from './map.js'

const crossings=[]
for(const a of streets)for(const b of streets){
  if(a.x1!==a.x2||b.z1!==b.z2)continue
  const p={x:a.x1,z:b.z1}
  if(!gap(project(p,a),p)&&!gap(project(p,b),p)&&!crossings.some(q=>!gap(p,q)))crossings.push(p)
}

function approach(p){
  for(const v of venues)if(Math.abs(p.x-v.x)<10&&Math.abs(p.z-v.z)<9)return v.door
  if(Math.abs(p.x-garage.x)<13&&p.z<garage.door.z&&p.z>-85)return garage.door
  for(const v of shops)if(v.type!=='garage'&&Math.abs(p.x-v.x)<5&&Math.abs(p.z-v.z)<4)return {x:v.x,z:v.z+4.5}
  return p
}
const nearest=p=>streets.map(r=>project(p,r)).reduce((a,b)=>gap(p,a)<gap(p,b)?a:b)
function graph(start,end){
  const vertices=[nearest(start),nearest(end),...crossings]
  const edges=vertices.map(()=>new Set())
  for(const r of streets){
    const path=vertices.map((p,i)=>[p,i]).filter(([p])=>gap(project(p,r),p)<.01)
      .sort(([a],[b])=>a.x-b.x+a.z-b.z)
    for(let i=1;i<path.length;i++){
      const a=path[i-1][1],b=path[i][1]
      edges[a].add(b);edges[b].add(a)
    }
  }
  function solve(avoid=[]){
    const cost=vertices.map(()=>Infinity),seen=new Set(),prev=[]
    cost[0]=0
    for(;;){
      let i=-1
      for(let j=0;j<vertices.length;j++)if(!seen.has(j)&&cost[j]<(cost[i]??Infinity))i=j
      if(i===-1)return []
      if(i===1)break
      seen.add(i)
      for(const j of edges[i]){
        const score=cost[i]+gap(vertices[i],vertices[j])*(avoid.includes(j)&&avoid.includes(i)?6:1)
        if(score<cost[j]){cost[j]=score;prev[j]=i}
      }
    }
    const path=[]
    for(let j=1;j!==undefined;j=prev[j])path.unshift(j)
    return path
  }
  const best=solve()
  return alternate=>(alternate?solve(best):best).map(i=>vertices[i])
}

export function route(from,to,alternate=false){
  if(from.x<bounds.minX||to.x<bounds.minX||from.y>8||
      gap(from,to)<32&&traceWall({...from,y:1},{x:to.x-from.x,y:0,z:to.z-from.z},.34)>=1)return [from,to]
  const a=approach(from),b=approach(to)
  const path=[from,a,...graph(a,b)(alternate),b,to]
  return path.filter((p,i)=>i===path.length-1||gap(p,path[i+1])>.01)
}
export const mapBox=wide=>wide?{minX:-220,maxX:310,minZ:-348,maxZ:370}:{minX:-116,maxX:116,minZ:-112,maxZ:170}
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
// Names and map markers use the same sight restrictions. The simulation
// still receives remote poses for rendering and authoritative combat.
export function nearbyPlayer(me,p,state){
  if(!p.hp||!me.hp||p.protect||p.vehicle)return false
  const distance=gap(me,p)
  if(distance>26||Math.abs(p.y-me.y)>6)return false
  const eye={x:me.x,y:me.y+(me.crouch?1:1.48),z:me.z}
  const d={x:p.x-me.x,y:p.y+(p.crouch?1:1.48)-eye.y,z:p.z-me.z}
  const len=Math.hypot(d.x,d.y,d.z)||1
  d.x/=len;d.y/=len;d.z/=len
  if(traceWall(eye,d)<len)return false
  for(const group of [state.vehicles,state.craft])if(group)for(const v of group.values()){
    if(v.id!==me.vehicle&&gap(me,v)<len+5&&cameraCar(eye,d,v)<len)return false
  }
  return true
}
export function navigate(room,me,state){
  const spec=me.job&&contracts[me.job.kind],goal=spec?.steps[me.job.index]
  const craft=state.craft.get(me.vehicle)
  const pin=room.pin??goal
  const nav=room.nav
  if(!pin){room.nav=null;return}
  const direct=!!craft||goal?.mode==='air'
  if(!nav||gap(nav.pin,pin)>.1||nav.direct!==direct||nav.alt!==room.alt||
      (room.tick-nav.tick>12&&gap(me,nav.origin)>4)){
    const origin={x:me.x,y:me.y,z:me.z}
    room.nav={origin,pin,direct,alt:room.alt,tick:room.tick,
      path:direct?[origin,pin]:route(origin,pin,room.alt)}
  }
  const path=room.nav.path
  const next=path.slice(1).find(p=>gap(me,p)>6)??pin
  room.nav.next=next
  room.nav.distance=Math.round(gap(me,pin))
}
