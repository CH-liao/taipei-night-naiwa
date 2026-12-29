import {rides,waitSeconds} from './rides.js'
import {cabinets,gameNames} from './arcade.js'

export function attractionAt(p){
  if(!p.hp||p.vehicle||p.swimming||p.bail||p.airborne||p.parachute||Math.abs(p.y)>.72)return
  if(p.z< -780&&p.z> -844)return rides.find(a=>Math.hypot(p.x-a.x,p.z-a.z)<3.3)
  if(Math.abs(p.x+640)<21&&Math.abs(p.z-57)<18||Math.abs(p.x+51)<21&&Math.abs(p.z+710)<18)
    return cabinets.find(a=>Math.abs(p.x-a.x)<1.72&&p.z>=a.z-.55&&p.z<a.z+1.35)
}
export function attractionHint(p,t){
  if(p.attraction)return rides.find(r=>r.id===p.attraction)?.name+'　F 安全離座　滑鼠環視'
  const a=attractionAt(p)
  if(!a)return
  if(a.game!=null)return 'E　遊玩 '+gameNames[a.game]
  const delay=Math.ceil(waitSeconds(a.id,t))
  return a.name+'　'+(delay?'到站倒數  '+delay+' 秒　E 候車':'E / F　登乘')
}
