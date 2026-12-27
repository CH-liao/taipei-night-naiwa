import {finishLoss} from './navigation.js'
import {weapons} from './rules.js'

export const remaining=(item,tick)=>Math.max(0,Math.ceil((item.expiresTick-tick)/30))
export const dropTitle=i=>weapons[i.weapon].name+(i.count?' ×'+i.count:'')
export function missingHint(k,drops=[]){
  return weapons[k].name+(drops.some(i=>i.weapon===k)?'已掉落，按 P 定位，靠近後按 E 拾回':'未持有，可前往橘色軍需店購買')
}
export function trackDrops(room,me,state,notify,spawn){
  const prev=room.drops
  const drops=room.drops=[]
  for(const item of state.items.values()){
    if(item.lostBy===me.id&&remaining(item,room.tick))drops.push(item)
  }
  drops.sort((a,b)=>b.expiresTick-a.expiresTick)
  const loss=room.pin?.loss??room.beforeDelivery?.loss
  if(loss&&!drops.some(i=>i.id===loss))finishLoss(room)
  if(spawn&&me.hp&&drops.length){
    notify(dropTitle(drops[0])+' 掉落 · 剩 '+remaining(drops[0],room.tick)+' 秒　P 定位拾回')
  }else if(prev)for(const old of prev){
    if(!drops.some(i=>i.id===old.id)){
      if(!remaining(old,room.tick))notify(dropTitle(old)+' 已過期')
      else if(!me.inventory[old.weapon]||old.count)notify(dropTitle(old)+' 已被拾取')
      break
    }
  }
}
export function lossNote(room,me){
  if(!me.death)return ''
  const items=room.drops?.filter(i=>i.expiresTick===me.death.dropTick+1800)
  if(!items?.length)return ''
  return '掉落 '+items.map(dropTitle).join('、')+' · 剩 '+remaining(items[0],room.tick)+' 秒 · 重生後按 P 定位'
}
