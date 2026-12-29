import {campusWalks} from './public/campus.js'
import {halls} from './public/arcade.js'
import {circuits,terrain,decor} from './public/world-regions.js'
import {ground} from './public/map.js'
import {blockedByWall} from './public/driving.js'
import {vehicleStats} from './public/rules.js'
import {streetLife} from './street-life.js'

// Each room owns its residents. Keep dormant sectors in memory, including
// damage and seat assignments, without retransmitting static distant actors.
export const patrols=circuits.slice()
const lanes=patrols
function local(tag,x,z,dx,dz,job){
  const walk=[{x:x-dx,z:z-dz},{x:x+dx,z:z-dz},{x:x+dx,z:z+dz},{x:x-dx,z:z+dz}]
  lanes.push({tag,x,z,walk,job})
}
// Passenger check-in walk and the service passage between hangars.
// Keep both outside the tow-out lanes leading to the runways.
local('airport',463,-700,124,1.5,'airport')
local('airport',745,-716,2,14,'airport')
local('station',44,-498,25,3,'commuter')
local('station',79,-557,8,11,'clerk')
local('mountain',856,929,75,2,'hiker')
local('park',-238,183,4,61,'courier')
local('hills',-782,-718,38,3,'commuter')
local('market',-512,-430,5,26,'courier')
local('market',-392,-528,5,26,'courier')
local('port',-271,686,4,26,'port')
for(const z of [568,746])local('port',-209,z,1,14,'port')
local('industry',718,325,10,1,'port')
local('express',-472,2,11,4,'courier')
for(const {z} of [{z:-720},{z:-384},{z:365},{z:780}])local('park',-101,z,1,15,'ped')

// Short shopfront routes supplement the main pavement circuits. A new
// service lane wakes within the maximum precision sightline, just like
// all other residents. Its two people use the normal damage and AI paths.
for(const {x,z,label} of decor)if(label?.startsWith('士林')){
  const bank=(Math.abs(x+z)%3===0?1:-1)
  local('market',x+bank*7.5,z-30,.52,17,'courier')
  local('market',x-bank*5.75,z-30,1.6,23,'commuter')
}
for(const [tag,x,z,dx,dz,job] of [
  ['cinema',-640,80,21,1,'courier'],['cinema',-674,48,1.83,22,'commuter'],
  ['office',682,-147,1.35,31,'commuter'],['office',632,-202,26,1,'courier'],
  ['hills',-810,-721,12,1,'hiker'],['home',339,735,21,.91,'commuter'],
  ['industry',745,298,28,.8,'port'],['industry',778,252,.7,22,'courier'],
  ['park',-236,256,.78,17,'hiker'],['mountain',704,584.6,35,.45,'hiker'],
  ['port',-241,753,.8,27,'port'],['station',54,-504,22,.72,'commuter']
])local(tag,x,z,dx,dz,job)

// District jobs have the same room-local state, fear, respawn and activation
// bands as traffic. Waypoints may cross an upper deck or reverse at a pier.
function shift(tag,job,x,z,u,v,action,level=0){
  lanes.push({x,z,tag,job,action,level,walk:[{x,z},{x:u,z},{x:u,z:v},{x,z:v}]})
}
lanes.push(...campusWalks)
for(const [x,z,u,v] of [
  [119,-504,129,-502],[134,-507,140,-505],[152,-507,158,-505],
  [163,-504,173,-502],[129,-496,161,-494],[18,-503,32,-501],
  [53,-503,64,-501]
])shift('beiping','campaigner',x,z,u,v,'wave')
shift('arena','attendant',417,204,447,206,'wave')
shift('arena','visitor',412.5,213,451.5,267,'cheer',5.5)
shift('office','engineer',624,-182,649,-180,'check')
shift('industry','engineer',692,209,698,211,'check')
shift('port','sailor',-244,574,-242,604,'check')
shift('cinema','attendant',-654,30,-626,32,'wave')
shift('parkland','attendant',20,-825,60,-823,'wave')
shift('parkland','visitor',91,-817,142,-815,'cheer')
shift('parkland','student',5,-787,36,-785,'photo')
shift('parkland','visitor',-68,-686,-38,-684,'chat')
shift('parkland','attendant',110,-834,141,-832,'wave')
for(const {cx,cz} of halls){
  const tag=cx< -100?'cinema':'parkland'
  shift(tag,'attendant',cx+13,cz+12.5,cx+15,cz+13.5,'counter')
  shift(tag,'visitor',cx-15,cz-4,cx+15,cz+7,'cheer')
}
export function cityLife(world,npc,car,atPath){
  let next=0
  const visitors=streetLife(world,npc)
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
    for(let j=0;j<(job&&action!=='counter'?2:1);j++){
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
    if(drive&&index%2===0){
      const pos=atPath(drive,.123),kind=['taxi','suv','sedan','bike'][index/2%4]
      pos.y=terrain(pos.x,pos.z)
      if(!blockedByWall(pos,vehicleStats[kind])&&world.free({},pos,null,2.6)){
        const v=car(kind,pos,drive)
        v.id='vr'+index
        group.push(v)
        world.board(actor(kind==='bike'?'rider':'driver',pos,drive,'driver'),v,0,true)
        if(kind==='taxi')world.board(actor('passenger',pos,drive,'commuter'),v,1,true)
      }
    }
    residents.set(index,group)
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
  }
}
