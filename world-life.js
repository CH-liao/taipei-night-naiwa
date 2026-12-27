import {circuits,terrain} from './public/world-regions.js'
import {ground} from './public/map.js'
import {blockedByWall} from './public/driving.js'
import {vehicleStats} from './public/rules.js'

// Each room owns its residents. Keep dormant sectors in memory, including
// damage and seat assignments, without retransmitting static distant actors.
const lanes=circuits.slice()
function local(tag,x,z,dx,dz,job){
  const walk=[{x:x-dx,z:z-dz},{x:x+dx,z:z-dz},{x:x+dx,z:z+dz},{x:x-dx,z:z+dz}]
  lanes.push({tag,x,z,walk,job})
}
local('airport',463,-737,145,2,'airport')
local('airport',730,-755,147,2,'airport')
local('station',44,-498,25,3,'commuter')
local('station',70,-548,8,11,'clerk')
local('mountain',856,929,75,2,'hiker')
local('park',-238,183,4,61,'courier')
local('hills',-780,-716,38,3,'commuter')
local('market',-512,-430,5,26,'vendor')
local('market',-384,-528,5,26,'vendor')
local('port',-277,692,4,26,'port')
for(const z of [568,746])local('port',-209,z,1,14,'port')
local('industry',743,326,31,3,'port')
local('express',-472,2,11,4,'courier')
for(const {z} of [{z:-720},{z:-384},{z:365},{z:780}])local('park',-101,z,1,15,'ped')

export function cityLife(world,npc,car,atPath){
  let next=0
  const residents=new Map()
  function populate(lane,index){
    const {walk,drive,tag,job}=lane,group=[]
    const actor=(role,pos,path,work)=>{
      const n=npc(role,pos,path)
      n.id='nr'+index+'-'+group.length
      n.job=work
      n._.district=tag
      group.push(n)
      return n
    }
    for(let j=0;j<(job?2:1);j++){
      const pos=atPath(walk,(.15+j*.48+index*.31)%1)
      pos.y=ground(pos.x,pos.z)
      if(!world.free({},pos,null,.55))continue
      const work=job??(tag==='port'?'port':index%6===2?'courier':'commuter')
      const role=job==='vendor'&&!j?'vendor':job==='clerk'&&!j?'clerk':index%11===0&&!job?'cop':'ped'
      const n=actor(role,pos,walk,work)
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
    if(world.time<next)return
    next=world.time+.4
    const players=Array.from(world.players.values())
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
  }
}
