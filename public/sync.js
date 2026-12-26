export const groups=['players','npcs','vehicles','items','shops','projectiles']
export function delta(frame,prior){
  const packet={events:frame.events}
  for(const key of groups){
    const before=prior?.[key]
    const patches=[]
    for(const a of frame[key]){
      const b=before?.get(a.id)
      if(!b){patches.push(a);continue}
      const changed={id:a.id}
      for(const k in a){
        if(a[k]===b[k] || (typeof a[k]==='object'&&JSON.stringify(a[k])===JSON.stringify(b[k]))) continue
        changed[k]=a[k]
      }
      if(Object.keys(changed).length>1) patches.push(changed)
    }
    if(before) for(const id of before.keys()) if(!frame[key].some(a=>a.id===id)) patches.push({id,removed:true})
    if(patches.length) packet[key]=patches
  }
  return packet
}
export function unpack(packet,state){
  for(const key of groups){
    if(packet.full) state[key]=new Map()
    for(const a of packet[key]??[]){
      if(a.removed) state[key].delete(a.id)
      else state[key].set(a.id,Object.assign(state[key].get(a.id)??{},a))
    }
  }
  return state
}
