import {Vector3} from 'three'
import {makeFrog} from './frog.js'
import {ridePose} from './rides.js'
import {attractionAt} from './leisure.js'
import {decor} from './world-regions.js'

export function parkCrowd(world){
  const people=decor.filter(a=>a.kind==='parkIndustry'&&['ticket','stall'].includes(a.part))
    .map(a=>({...a,y:.78,z:a.z+.06,role:'vendor'}))
  for(const [id,seats] of [['wheel',[0,2,4,6,8,10,12,14,16,18,20,22]],['coaster',[1,2,3]],['orbit',[1,3,4,5,7]],['drop',[-1,1]]]){
    for(const seat of seats)people.push({id,seat,role:'ped'})
  }
  const point=new Vector3(),prompt=document.createElement('div')
  prompt.className='parkPrompt'
  document.querySelector('#hud').appendChild(prompt)
  let active=false
  return (me,players,state,camera,view,time,dt)=>{
    prompt.hidden=true
    if(!me||Math.abs(me.x-50)>262||Math.abs(me.z+843)>275){
      if(active)for(const a of people)if(a.model)a.model.visible=false
      active=false
      return
    }
    active=true
    const attraction=attractionAt(me)
    if(!attraction)view.declined=null
    if(attraction?.id&&!me.attraction&&attraction.id!==view.declined){
      const host=[...state.npcs.values()].find(n=>n.hp&&n.host===attraction.id)
      if(host){
        point.set(host.x,host.y+2.23,host.z).project(camera)
        const visible=Math.abs(point.z)<1
        prompt.textContent='想玩'+attraction.name+'嗎？\nE 好啊　N 下次'
        prompt.hidden=false
        prompt.style.left=(visible?Math.max(24,Math.min(76,50+point.x*50)):50)+'%'
        prompt.style.top=(visible?Math.max(15,Math.min(77,50-point.y*50)):72)+'%'
      }
    }
    const occupied=new Set()
    for(const player of players.values())if(player.attraction)occupied.add(player.attraction+player.cabin)
    let created=0
    for(const [i,a] of people.entries()){
      const p=a.id?ridePose(a.id,time,a.seat):a
      if(a.id==='drop')p.x+=a.seat*1.66
      const range=Math.hypot(p.x-me.x,p.y-me.y,p.z-me.z)
      if(range>(a.id?100:66)||a.id&&occupied.has(a.id+a.seat)){
        if(a.model)a.model.visible=false
        continue
      }
      if(!a.model){
        if(created>=2)continue
        a.model=makeFrog(a.role,i%12)
        world.add(a.model)
        created++
      }
      const m=a.model
      m.visible=true
      m.position.set(p.x,p.y,p.z)
      const action=a.id?'chair':['wave','idle','chat','check'][Math.floor(time/3+i)%4]
      m.userData.update({role:a.role,hp:100,form:['pink',null,'mouse',null,'egg',null,null][i%7],variant:i%12,action,age:time+i,yaw:p.yaw||0},time,dt,range)
      m.rotation.set(-(p.pitch||0),p.yaw||0,p.roll||0,'YXZ')
    }
  }
}
