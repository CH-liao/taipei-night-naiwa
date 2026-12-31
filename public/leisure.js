import {rides,waitSeconds} from './rides.js'
import {cabinets,gameNames} from './arcade.js'

export function attractionAt(p){
  if(!p.hp||p.vehicle||p.swimming||p.bail||p.airborne||p.parachute||Math.abs(p.y)>.72)return
  if(p.z< -780&&p.z> -910)return rides.find(a=>Math.hypot(p.x-a.x,p.z-a.z)<3.3)
  if(Math.abs(p.x+640)<21&&Math.abs(p.z-57)<18||Math.abs(p.x+51)<21&&Math.abs(p.z+710)<18)
    return cabinets.find(a=>Math.abs(p.x-a.x)<1.72&&p.z>=a.z-.55&&p.z<a.z+1.35)
}
export function parkBeat(t){
  const beat=Math.round(t/3)
  return {beat,open:Math.abs(t-beat*3)<=.46}
}
export function attractionHint(p,t){
  if(p.attraction)return rides.find(r=>r.id===p.attraction)?.name+'　'+Math.round(p.y)+' m　'+(parkBeat(t).open?'★ 現在按空白集星！':'☆ 集星倒數 '+Math.ceil(3-t%3))+'　Y 換視角　F 安全離座'
  const a=attractionAt(p)
  if(!a)return
  if(a.game!=null)return 'E　遊玩 '+gameNames[a.game]
  const delay=Math.ceil(waitSeconds(a.id,t))
  if(p.queuedRide===a.id)return a.name+'　已排隊 · '+(delay?delay+' 秒後自動登乘':'正在登乘')+'　N 取消或離開月台'
  return a.name+'　'+(delay?'到站倒數  '+delay+' 秒　E 候車':'E / F　登乘')
}
