import {weapons,reloadDuration,isGun} from './arsenal.js'

// A partial tube reload makes one lap for the entire requested batch.
// Animations still use their per-shell phases. Do not refill the HUD early.
export function loadFraction(me,view,now){
  const k=me?.weapon
  if(!me?.hp||me.vehicle||me.swimming||!isGun(k))return null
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
  let k=-1,prior=-1,value=0
  return (me,view,t)=>{
    const next=loadFraction(me,view,t)
    if(next==null){
      if(k!==-1)el.hidden=true
      k=prior=-1
      return
    }
    const restart=k!==me.weapon||me.reload>prior+.005&&prior>0
    value=restart?next:Math.max(value,next)
    prior=me.reload||0
    k=me.weapon
    el.hidden=false
    el.style.setProperty('--loaded',(value*360).toFixed(2)+'deg')
    const percent=Math.floor(value*100)
    if(el.ariaValueNow!==String(percent))el.ariaValueNow=String(percent)
  }
}
