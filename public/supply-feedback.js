import { supplyById } from './supply-points.js'
import { sound } from './sfx.js'
import { weapons } from './rules.js'

const shown=new WeakMap()
const labels={hp:'HP',armor:'護甲',helmet:'頭盔耐久'}
export function supplyFeedback(e,me,options) {
  if(e.id!==me.id||!(e.amount>0)||e.seq<=(shown.get(me)??-1))return
  const q=supplyById.get(e.point)
  if(!q)return
  shown.set(me,e.seq)
  if(!options.mute&&!document.hidden)sound('supply',.76)
  const target=document.getElementById(q.field==='ammo'?'kit':q.field)
  target?.animate?.([{filter:'brightness(1.85)'},{filter:'brightness(1)'}],{duration:530})
  const line=document.createElement('div'),messages=document.getElementById('messages')
  const unit=labels[q.field]??(weapons[e.weapon].name+(weapons[e.weapon].throwable?'':'備彈'))
  line.textContent='＋'+e.amount+' '+unit
  line.style.color=q.color
  line.style.fontWeight='bold'
  messages.prepend(line)
  if(messages.childElementCount>4)messages.lastChild.remove()
  line.animate?.([{transform:'translateY(6px)',opacity:.4},{transform:'translateY(0)',opacity:1}],
    {duration:230,easing:'ease-out'})
  setTimeout(()=>line.remove(),2600)
}
