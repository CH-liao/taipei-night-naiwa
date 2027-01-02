import {missileMode,isGunner,gunOf} from './gunnery.js'
import {weapons,reloadDuration,isGun} from './arsenal.js'

// A partial tube reload makes one lap for the entire requested batch.
// Animations still use their per-shell phases. Do not refill the HUD early.
export function loadFraction(me,view,now,station){
  if(me?.vehicle&&isGunner(station,me)){
    const gun=gunOf(station)
    if((!gun?.interval||gun.unlimited)&&!missileMode(station.kind,station.coax))return null
    const slot='rounds'
    if(station.reloadSlot!==slot||station[slot]!==0||!station.gunSpan||!station.gunWait)return null
    const left=station.gunWait-Math.max(0,now-(view.received??now*1000)/1000)
    return left>0?Math.max(0,1-left/station.gunSpan):null
  }
  const k=me?.weapon
  if(!me?.hp||me.vehicle&&!me.rideGun||me.swimming||!isGun(k))return null
  if(me.reload>0){
    const span=me.reloadSpan||weapons[k].reload
    const since=Math.min(.11,Math.max(0,now-(view.received??now*1000)/1000))
    return Math.max(0,Math.min(1,1-(me.reload-since)/span))
  }
  const cue=view.reloadCue
  if(cue?.weapon!==k||me.ack>=cue.seq)return null
  const span=reloadDuration(k,me.inventory?.[k])
  const t=now-cue.start
  return span&&t>=0&&t<Math.min(.42,span)?t/span:null
}
export function reloadDial(el){
  const arc=el.querySelector?.("circle:last-child")
  let k=-1,prior=-1,value=0
  return (me,view,t,station)=>{
    const next=loadFraction(me,view,t,station)
    if(next==null){
      if(k!==-1)el.hidden=true
      k=prior=-1
      return
    }
    const key=station&&!me.rideGun?station.id+station.reloadSlot:me.weapon,remaining=me.rideGun?me.reload:station?.gunWait??me.reload
    const restart=k!==key||remaining>prior+.005&&prior>0
    value=restart?next:Math.max(value,next)
    prior=remaining||0
    k=key
    if(el.hidden)el.hidden=false
    if(arc)arc.setAttribute('stroke-dashoffset',(100-value*100).toFixed(2))
    else el.style.setProperty('--loaded',(value*360).toFixed(2)+'deg')
    const percent=Math.floor(value*100)
    if(el.ariaValueNow!==String(percent))el.ariaValueNow=String(percent)
  }
}
