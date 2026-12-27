import { supplyById } from './supply-points.js'
import { sound } from './sfx.js'
import { weapons } from './arsenal.js'
import { keyHint } from './controls.js'

const unit=k=>weapons[k].name+(weapons[k].throwable?'':'備彈')
const detail=([k,n])=>unit(k)+' +'+n

const shown=new WeakMap()
const labels={hp:'HP',armor:'護甲',helmet:'頭盔耐久'}
export function supplyHint({point,reason},me,keys={}){
  const q=supplyById.get(point)
  if(!q)return ''
  if(reason==='missing')return q.name+' · 未持有對應裝備'
  if(reason==='recovery')return q.name+' · 維護期間暫停補充'
  if(Number.isInteger(reason)&&weapons[reason]){
    const how=me.weapon!==reason?'切換至此槍並按 R 換彈':me.reload?'換彈完成後可補給':'按 R 換彈後可補給'
    return weapons[reason].name+'備彈已滿 · '+keyHint(keys,how)
  }
  return (labels[q.field]??q.name)+'已滿 · 未取用'
}

// A refusal stays silent and never lights the meters like an actual award.
export function showSupplyHint(hold,me,keys){
  if(!globalThis.document||document.hidden)return
  const messages=document.getElementById?.('messages')
  if(!messages)return
  const line=document.createElement('div')
  line.textContent=supplyHint(hold,me,keys)
  line.style.color='#ffe4ae'
  messages.prepend(line)
  if(messages.childElementCount>4)messages.lastChild.remove()
  setTimeout(()=>line.remove(),2400)
}

export function supplyFeedback(e,me,options) {
  if(e.id!==me.id||!(e.amount>0)||e.seq<=(shown.get(me)??-1))return
  const q=supplyById.get(e.point)
  if(!q)return
  shown.set(me,e.seq)
  if(!options.mute&&!document.hidden)sound('supply',.76)
  const target=document.getElementById(q.field==='ammo'?'kit':q.field)
  target?.animate?.([{filter:'brightness(1.85)'},{filter:'brightness(1)'}],{duration:530})
  const line=document.createElement('div'),messages=document.getElementById('messages')
  const many=e.gains?.length>1
  if(many){
    // One message per transaction. Keep all individual amounts visible even
    // when the military box fills more slots than the message history holds.
    Object.assign(line.style,{display:'grid',gridTemplateColumns:'repeat(2,max-content)',gap:'0 1em',
      justifyContent:'end',fontSize:'clamp(10px,1.15vw,13px)',lineHeight:1.45,padding:'5px 8px',
      background:'#101a2dc9',borderRadius:'6px',width:'max-content',marginLeft:'100%',translate:'-100% 0'})
    for(const gain of e.gains){
      const entry=document.createElement('span')
      entry.textContent=detail(gain)
      line.append(entry)
    }
  }else line.textContent=e.gains?.length?detail(e.gains[0]):'＋'+e.amount+' '+(labels[q.field]??unit(e.weapon))
  line.style.color=q.color
  line.style.fontWeight='bold'
  messages.prepend(line)
  if(messages.childElementCount>4)messages.lastChild.remove()
  line.animate?.([{transform:'translateY(6px)',opacity:.4},{transform:'translateY(0)',opacity:1}],
    {duration:230,easing:'ease-out'})
  setTimeout(()=>line.remove(),many?Math.min(7500,3100+220*e.gains.length):2600)
}
