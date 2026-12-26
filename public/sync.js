export const groups=['players','npcs','vehicles','items','shops','projectiles','poles','craft','debris']
export const ticksPerPacket=2,stepSeconds=1/30
const interval=ticksPerPacket*stepSeconds
export function delta(frame,prior){
  const packet={events:frame.events}
  for(const key of groups){
    const before=prior?.[key]
    const patches=[]
    const rows=frame[key]??[]
    for(const a of rows){
      const b=before?.get(a.id)
      if(!b){patches.push(a);continue}
      const changed={id:a.id}
      for(const k in a){
        // The simulation advances action time uniformly between transitions.
        if(k==='age'&&(key==='players'||key==='npcs')){
          if(Math.abs(a.age-b.age-interval)>=1e-6)changed.age=a.age
          continue
        }
        if(a[k]===b[k] || (typeof a[k]==='object'&&JSON.stringify(a[k])===JSON.stringify(b[k]))) continue
        changed[k]=a[k]
      }
      if(Object.keys(changed).length>1) patches.push(changed)
    }
    if(before) for(const id of before.keys()) if(!rows.some(a=>a.id===id)) patches.push({id,removed:true})
    if(patches.length) packet[key]=patches
  }
  return packet
}
export function unpack(packet,state){
  for(const key of groups){
    if(packet.full||!state[key]) state[key]=new Map()
    else if(key==='players'||key==='npcs')for(const actor of state[key].values())actor.age+=interval
    for(const a of packet[key]??[]){
      if(a.removed) state[key].delete(a.id)
      else state[key].set(a.id,Object.assign(state[key].get(a.id)??{},a))
    }
  }
  return state
}
