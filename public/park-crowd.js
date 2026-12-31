import {Vector3} from 'three'
import {attractionAt} from './leisure.js'

export function parkCrowd(){
  const point=new Vector3(),prompt=document.createElement('div')
  prompt.className='parkPrompt'
  document.querySelector('#hud').appendChild(prompt)
  return (me,players,state,camera,view)=>{
    prompt.hidden=true
    if(!me||Math.abs(me.x-50)>262||Math.abs(me.z+843)>275)return
    const attraction=attractionAt(me)
    if(!attraction)view.declined=null
    if(attraction?.id&&!me.attraction&&me.queuedRide!==attraction.id&&attraction.id!==view.declined){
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
  }
}
