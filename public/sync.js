export const groups=['players','npcs','vehicles','items','shops','projectiles','poles','craft','debris','supplyTimers']
// The original protocol and offline simulations always run two ticks per
// packet. Version 2 carries the actual step count, including alternating 1/2.
export const ticksPerPacket=2,stepSeconds=1/30
export const broadcastHz=30
export function sendAt(tick,hz){
  return hz===30 || (hz===20 ? tick%3!==1 : tick%2===0)
}
export const wireNumber=(key,v)=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*1000)/1000:v

// Version 2: [id, field mask, values in bit order, optional object patch].
// New entities, removals and full refreshes are ordinary objects. Positions
// use the difference of two rounded integers to avoid accumulating drift.
// Keep the retired stamina slot unused so existing field masks stay aligned.
const fields=['x','z','yaw','speed','y','steer','spin','accel','look','pitch','stamina',
  'gaitPhase','stride','ack','hit','vy','braking','slip','pitchRoad','bankRoad','spring','lateral']
const bits=Object.fromEntries(fields.map((k,i)=>[k,1<<i]))
const prefix={npcs:'n',vehicles:'v',craft:'c'}
const units=v=>Math.round(v*1000)
function equivalent(v,old){
  if(v===old)return true
  if(!v||!old||typeof v!=='object'||typeof old!=='object')return false
  if(Array.isArray(v)){
    if(!Array.isArray(old)||v.length!==old.length)return false
    for(let i=0;i<v.length;i++)if(!equivalent(v[i],old[i]))return false
    return true
  }
  if(Array.isArray(old))return false
  for(const k in v)if(!equivalent(v[k],old[k]))return false
  for(const k in old)if(!(k in v))return false
  return true
}
function encode(a,b,mask,other,key){
  const p=prefix[key],id=p&&Number(a.id.slice(1))
  const row=[p&&p+id===a.id?id:a.id,mask]
  while(mask){
    const k=fields[31-Math.clz32(mask&-mask)]
    row.push(k==='stride'||k==='ack'?a[k]:units(a[k])-units(b[k]))
    mask&=mask-1
  }
  if(other)row.push(other)
  return row
}

// Version 3 sends only changed inventory slots. A missing weapon is explicit
// so spending the last throwable cannot silently revive it on the next frame.
function inventoryDelta(slots,before){
  let changes
  for(let k=0;k<slots.length;k++){
    const slot=slots[k],prior=before[k]
    if(slot===prior||slot&&prior&&slot.ammo===prior.ammo&&slot.reserve===prior.reserve)continue
    changes??=[]
    changes.push(k,slot?.ammo??null,slot?.reserve??null)
  }
  return changes
}
function assignPatch(a,patch,key){
  if(key==='craft'&&patch.trailDelta){
    const {trailDelta:[drop,...added],...fields}=patch
    return Object.assign(a,fields,{ribbon:a.ribbon.slice(drop).concat(added)})
  }
  // A vehicle's numeric kit is its installed tuning package, including on
  // full frames. Only player deltas can carry sparse inventory triples.
  if(key!=='players'||!Array.isArray(patch.kit))return Object.assign(a,patch)
  const {kit,...fields}=patch
  const inventory=a.inventory.slice()
  for(let i=0;i<kit.length;i+=3){
    inventory[kit[i]]=kit[i+1]===null?null:{ammo:kit[i+1],reserve:kit[i+2]}
  }
  return Object.assign(a,fields,{inventory})
}
function apply(rows,patch,key){
  const [id,flags]=patch
  const a=rows.get(typeof id==='number'?prefix[key]+id:id)
  let mask=flags,i=2
  while(mask){
    const k=fields[31-Math.clz32(mask&-mask)],v=patch[i++]
    a[k]=k==='stride'||k==='ack'?v:(units(a[k])+v)/1000
    mask&=mask-1
  }
  if(i<patch.length)assignPatch(a,patch[i],key)
}

export function indexFrame(frame){
  const current={}
  for(const key of groups){
    const map=current[key]=new Map()
    for(const a of frame[key]??[])map.set(a.id,a)
  }
  return current
}

export function delta(frame,prior,steps=ticksPerPacket,packed=false,current,compactKit=false){
  const packet={events:frame.events}
  const interval=steps*stepSeconds
  for(const key of groups){
    const before=prior?.[key]
    const patches=[]
    const rows=frame[key]??[]
    for(const a of rows){
      const b=before?.get(a.id)
      if(!b){patches.push(a);continue}
      let mask=0,other
      for(const k in a){
        // Age must also reset when the same action restarts within a packet.
        if(k==='age'&&(key==='players'||key==='npcs')){
          if(Math.abs(a.age-b.age-interval)>=1e-6)(other??={}).age=a.age
          continue
        }
        const v=a[k],old=b[k]
        if(v===old)continue
        // Light-wall segments are immutable. Send only expired count and
        // additions to v3 peers; full frames and older peers remain complete.
        if(compactKit&&key==='craft'&&k==='ribbon'&&old?.length&&v?.length){
          const drop=old.indexOf(v[0])
          if(drop>=0&&v[old.length-drop-1]===old.at(-1)){
            (other??={}).trailDelta=[drop,...v.slice(old.length-drop)]
            continue
          }
        }
        if(compactKit&&key==='players'&&k==='inventory'&&Array.isArray(v)&&v.length===old?.length){
          const changes=inventoryDelta(v,old)
          if(changes)(other??={}).kit=changes
          continue
        }
        if(packed&&bits[k]&&typeof v==='number'&&typeof old==='number'){
          if(k==='ack'||units(v)!==units(old))mask|=bits[k]
          continue
        }
        if(typeof v==='object'&&equivalent(v,old))continue
        if(packed&&k==='stride'&&Array.isArray(v))mask|=bits[k]
        else (other??={})[k]=v
      }
      if(mask)patches.push(encode(a,b,mask,other,key))
      else if(other)patches.push({id:a.id,...other})
    }
    if(before)for(const id of before.keys()){
      if(current?!current[key].has(id):!rows.some(a=>a.id===id))patches.push({id,removed:true})
    }
    if(patches.length)packet[key]=patches
  }
  return packet
}

// Preserve the original caller-facing frame shape. A full packet (including
// late joins and slow client recovery) always carries independent room info.
const lobbyByState=new WeakMap()
export function unpack(packet,state){
  if(packet.steps!=null){
    if(packet.online)lobbyByState.set(state,{host:packet.host,online:packet.online,locked:packet.locked})
    else if(!packet.full)Object.assign(packet,lobbyByState.get(state))
  }
  const interval=(packet.steps??ticksPerPacket)*stepSeconds
  for(const key of groups){
    if(packet.full||!state[key])state[key]=new Map()
    else if(key==='players'||key==='npcs')for(const actor of state[key].values())actor.age+=interval
    for(const a of packet[key]??[]){
      if(Array.isArray(a))apply(state[key],a,key)
      else if(a.removed)state[key].delete(a.id)
      else state[key].set(a.id,assignPatch(state[key].get(a.id)??{},a,key))
    }
  }
  return state
}
