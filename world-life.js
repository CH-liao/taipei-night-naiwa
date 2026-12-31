import {streets} from './public/contracts.js'
import {districtPaths} from './public/resident-paths.js'
import {circuits,terrain,decor} from './public/world-regions.js'
import {ground} from './public/map.js'
import {blockedByWall} from './public/driving.js'
import {vehicleStats} from './public/rules.js'
import {streetGroups} from './neighbourhood-walks.js'
import {streetLife} from './street-life.js'

// Each room owns its residents. Keep dormant sectors in memory, including
// damage and seat assignments, without retransmitting static distant actors.
export const patrols=districtPaths(circuits,decor)
// Long roads outside the original district loops get short two-way circuits.
// Keep the roads reserved for aircraft, express ramps and campus paths clear.
function trafficLanes(){
  const extra=[]
  for(const r of streets){
    if(!['artery','road','boulevard','parkway','ridge','hill','bank'].includes(r.type)||r.w<10)continue
    const across=r.z1===r.z2,length=across?r.x2-r.x1:r.z2-r.z1
    if(length<75)continue
    const count=Math.ceil(length/180)
    for(let j=0;j<count;j++){
      const m=length*(j+.5)/count,x=r.x1+(across?m:0),z=r.z1+(across?0:m)
      if(Math.abs(x)<264&&Math.abs(z)<245||patrols.some(p=>p.drive&&Math.hypot(p.x-x,p.z-z)<96)||
         extra.some(p=>Math.hypot(p.x-x,p.z-z)<136))continue
      const u=length/count*.42,w=Math.min(3.6,r.w*.27)
      const point=(a,b)=>({x:x+(across?a:b),z:z+(across?b:a)})
      const drive=[point(-u,-w),point(u,-w),point(u+w,0),point(u,w),point(-u,w),point(-u-w,0)]
      extra.push({x,z,drive,tag:'commuter',traffic:true})
    }
  }
  return extra
}
const lanes=patrols.concat(trafficLanes())
export function cityLife(world,npc,car,atPath){
  let next=0
  const visitors=streetLife(world,npc),walkers=streetGroups(world,npc)
  const residents=new Map()
  const origins=new Map()
  function populate(lane,index){
    const {walk,drive,tag,job,action,level}=lane,group=[]
    const site=action&&{i:index,route:{uniform:job,path:walk,work:action},people:[]}
    const actor=(role,pos,path,work)=>{
      const n=npc(role,pos,path)
      n.id='nr'+index+'-'+group.length
      n.job=work
      n._.district=tag
      group.push(n)
      return n
    }
    for(let j=0;walk&&j<(job&&action!=='counter'?2:1);j++){
      const pos=atPath(walk,(.15+j*.48+index*.31)%1)
      if(site){
        const start=j?Math.max(1,Math.floor(walk.length/2)):0
        Object.assign(pos,walk[start],{next:(start+1)%walk.length})
      }
      pos.y=ground(pos.x,pos.z,level)
      if(!world.free({},pos,null,.55))continue
      const work=job??(tag==='port'?'port':index%6===2?'courier':'commuter')
      const role=job==='clerk'&&!j?'clerk':index%11===0&&!job?'cop':'ped'
      const n=actor(role,pos,walk,work)
      if(site){
        site.people[j]=n
        n._.trip={site,j,lap:0,stop:(pos.next+walk.length-1)%walk.length}
      }
      if(role==='ped'){
        if(work==='courier')n.variant=48+n.variant%12
        if(work==='commuter')n.variant=12+n.variant%12
        if(work==='hiker')n.variant=24+n.variant%12
      }
    }
    if(drive){
      const kind=['taxi','suv','sedan','bike'][index%4]
      for(const t of [.123,.61,.37,.84]){
        const pos=atPath(drive,t)
        pos.y=terrain(pos.x,pos.z)
        if(blockedByWall(pos,vehicleStats[kind])||!world.free({},pos,null,2.6)||
           [...world.players.values()].some(p=>Math.hypot(p.x-pos.x,p.z-pos.z)<34))continue
        const v=car(kind,pos,drive)
        v.id='vr'+index
        group.push(v)
        world.board(actor(kind==='bike'?'rider':'driver',pos,drive,'driver'),v,0,true)
        if(kind==='taxi')world.board(actor('passenger',pos,drive,'commuter'),v,1,true)
        break
      }
    }
    if(group.length)residents.set(index,group)
  }
  return ()=>{
    if(world.time<next){
      // A respawn / fast travel can skip the entire prefetch band. Populate
      // on this physics step instead of leaving the destination empty for .4s.
      let moved=false
      for(const p of world.players.values()){
        const last=origins.get(p)
        if(!last||(last.x-p.x)**2+(last.z-p.z)**2>70**2){moved=true;break}
      }
      if(!moved)return
    }
    next=world.time+.4
    const players=Array.from(world.players.values())
    origins.clear()
    for(const p of players)origins.set(p,{x:p.x,z:p.z})
    const near=(a,r)=>players.some(p=>Math.abs(a.x-p.x)<r&&Math.abs(a.z-p.z)<r&&
      (a.x-p.x)**2+(a.z-p.z)**2<r*r)
    for(let i=0;i<lanes.length;i++){
      const lane=lanes[i]
      if(!residents.has(i)){
        if(near(lane,240))populate(lane,i)
        continue
      }
      const group=residents.get(i)
      const awake=near(lane,285)||group.some(a=>!a.hp||a.hit||a._.fear||a._.owner||near(a,230)||
        a.seats?.some(id=>world.players.has(id)))
      for(const a of group)a._.asleep=!awake
    }
    visitors(players)
    walkers(players)
  }
}
