import {regionAt,crossesRoad} from './public/world-regions.js'
import {wetAt} from './public/world-coast.js'
import {ground} from './public/map.js'
import {moveBody} from './public/rules.js'

// A short out-and-back on dry, unobstructed ground. Cache only cells a
// visitor reaches. Never allocate a crowd over the entire 16 km² at startup.
const local={
  port:['sailor','survey','wave'],naval:['sailor','survey','check'],
  base:['pilot','survey','wave'],airport:['airport','check','wave'],
  market:['tea','sip','laugh'],cinema:['attendant','cheer','wave'],
  station:['courier','check','survey'],industry:['engineer','check','survey'],
  ntu:['student','chat','wave'],ntust:['researcher','survey','chat'],
  mountain:['hiker','stretch','survey'],hills:['hiker','stretch','chin'],
  park:['hiker','stretch','wave'],beach:['visitor','cheer','stretch'],
  parkland:['attendant','wave','cheer'],arena:['attendant','cheer','wave']
}
const size=64
function route(x,z,seed){
  // Reserve approaches, runways and the apron tow paths.
  if(Math.abs(x)<270&&Math.abs(z)<270||z< -672&&z> -1010&&x>205&&x<980||
     z< -1230&&z> -1410&&x>255&&x<1480)return
  for(let i=0;i<12;i++){
    const dx=(seed+i)%2?1:0,dz=1-dx
    const px=x+Math.round(21*Math.cos(i*2.4)),pz=z+Math.round(22*Math.sin(i*2.4))
    if(Math.max(Math.abs(px),Math.abs(pz))>1986||px>=1490&&pz< -180&&pz> -1230)continue
    const a={x:px-9*dx,z:pz-9*dz},b={x:px+9*dx,z:pz+9*dz}
    const y=ground(a.x,a.z,0)
    if(y<0)continue
    let clear=true
    for(let k=0;k<=18;k++){
      const x=a.x+dx*k,z=a.z+dz*k,h=ground(x,z,y)
      if(wetAt(x,z)||Math.abs(h-y)>2.3||crossesRoad(x,z,.82)||
        !moveBody({x,z,y:h},0,0,.77,1.88)){clear=false;break}
    }
    if(clear)return [a,b]
  }
}
export function streetGroups(world,npc){
  const known=new Set(),active=new Map(),sleeping=new Map()
  function create(x,z,key){
    if(world.npcs.filter(n=>n.hp&&!n.vehicle&&Math.abs(x-n.x)<42&&Math.abs(z-n.z)<42).length>=4)return
    const path=route(x,z,Math.abs(key))
    if(!path)return
    const {tag}=regionAt(x,z)
    const [job,one,two]=local[tag]??['commuter','chat','chin']
    const people=[]
    for(let i=0;i<3;i++){
      const t=.13+.37*i,at={x:path[0].x*(1-t)+path[1].x*t,z:path[0].z*(1-t)+path[1].z*t,next:i%2}
      at.y=ground(at.x,at.z,0)
      if(!world.free({},at,null,.62))continue
      const n=npc('ped',at,path)
      n.id='nWalk'+key+'-'+i
      n.job=i===2?'visitor':job
      n.variant=(i===2?0:job==='hiker'?24:job==='tea'?36:job==='courier'?48:12)+n.variant%12
      n._.district=tag
      n._.routine=[one,two,'laugh']
      people.push(n)
    }
    if(people.length)active.set(key,{x,z,people})
  }
  return players=>{
    for(const p of players){
      const c=Math.round(p.x/size),r=Math.round(p.z/size)
      for(let u=c-2;u<=c+2;u++)for(let v=r-2;v<=r+2;v++){
        const x=u*size,z=v*size,key=u*128+v
        if((p.x-x)**2+(p.z-z)**2>127**2)continue
        if(!known.has(key)){
          known.add(key)
          create(x,z,key)
        }else if(sleeping.has(key)){
          const group=sleeping.get(key)
          sleeping.delete(key)
          active.set(key,group)
          for(const n of group.people)n._.asleep=false
        }
      }
    }
    for(const [key,g] of active){
      if(players.some(p=>(p.x-g.x)**2+(p.z-g.z)**2<156**2)||
         g.people.some(n=>!n.hp||n.hit||n._.fear||n.vehicle||n._.tumble||players.some(p=>(p.x-n.x)**2+(p.z-n.z)**2<114**2)))continue
      for(const n of g.people)n._.asleep=true
      sleeping.set(key,g)
      active.delete(key)
    }
  }
}
