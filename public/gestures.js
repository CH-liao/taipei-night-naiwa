import {fireInterval} from './arsenal.js'

// Ordered WS events fill the gaps between poses even on a coalesced stream.
// They never apply damage or change inventory.
export function gestures(){
  const lanes=new Map()
  function accept(e,t){
    if(!['swing','reload','dodge'].includes(e.type)||!Number.isSafeInteger(e.seq))return
    const lane=lanes.get(e.id)??{last:-1,queue:[]}
    if(lane.last>=e.seq)return
    lanes.set(e.id,lane)
    lane.last=e.seq
    const span=e.type==='swing'?Math.min(.26,fireInterval(e.weapon,e.heavy)):e.type==='reload'?Math.min(.22,e.span):.34
    if(e.type!=='swing')lane.queue.length=0
    const start=Math.max(t,lane.queue.at(-1)?.until??0)
    lane.queue.push({...e,start,until:start+span})
    if(lane.queue.length>6)lane.queue.shift()
  }
  function pose(p,t){
    const q=lanes.get(p.id)?.queue
    if(!q)return p
    if(!p.hp||p.vehicle||p.stunned||p.swimming||p.parachute)q.length=0
    while(q.length&&(q[0].until<=t||q[0].weapon!=null&&q[0].weapon!==p.weapon))q.shift()
    const e=q[0]
    if(!e||t<e.start)return p
    const age=t-e.start
    if(e.type==='swing')return {...p,action:e.heavy?'heavy':'punch',age,combo:e.combo}
    if(e.type==='dodge')return {...p,rollLeft:e.until-t,rollYaw:e.heading,action:'dodge',age}
    return p.reload?{...p,action:'reload',age}:p
  }
  return {accept,pose,clear:()=>lanes.clear(),prune:players=>{for(const id of lanes.keys())if(!players.has(id))lanes.delete(id)}}
}
