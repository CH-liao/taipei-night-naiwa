import {weapons} from './rules.js'
import {stepSeconds} from './sync.js'

export const firearm=k=>k>=2&&k<=6
// The simulation can only discharge on a whole tick. Scheduling by the raw
// .09 s SMG delay, for instance, would create an extra report every second.
export const cadence=k=>Math.ceil(weapons[k].rate/stepSeconds-1e-8)*stepSeconds*1000

// Cosmetic reservations only. Neither inventory nor shot events are synthesized.
export function gunPreview(){
  const pending=[],seen=new Set()
  let burst,sequence=0,waitFor=0,next=0
  function command(input){
    sequence=input.seq
    if(input.fire&&!input.wheel){
      burst??={first:sequence,end:Infinity}
    }else if(burst){
      burst.end=sequence
      burst=null
    }
  }
  function preview(p,now){
    if(!burst||waitFor||now+.001<next||!p.hp||p.vehicle||p.bail||p.swimming||p.parachute||
      p.reload||p.action==='dodge'||p.action==='hurt'||!firearm(p.weapon))return
    const weapon=p.weapon,slot=p.inventory[weapon]
    if(!slot?.ammo)return
    let reserved=0
    for(const cue of pending){
      if(cue.weapon===weapon)reserved++
      // A processed press without its report can be cooldown or a rejection.
      // Do not keep inventing feedback while waiting for acceptance.
      if(cue.burst===burst&&cue.acknowledged)return
    }
    if(reserved>=slot.ammo||pending.length>=8)return
    // Keep cadence through fractional render frames within a burst. A new
    // press or a long frame starts from now instead of firing catch-up shots.
    const origin=burst.started&&now-next<stepSeconds*1000?next:now
    const cue={weapon,start:now/1000,burst,sequence,previous:next,due:origin+cadence(weapon)}
    burst.started=true
    pending.push(cue)
    next=cue.due
    return cue
  }
  function accept(e){
    if(e.type!=='shot'||e.seq==null)return true
    if(seen.has(e.seq))return false
    seen.add(e.seq)
    if(seen.size>512)seen.delete(seen.values().next().value)
    return true
  }
  function confirm(e,now){
    const at=pending.findIndex(c=>c.burst.first===e.trigger&&c.weapon===e.weapon)
    if(at<0){
      // A real shot we did not anticipate gets the ordinary playback once.
      next=Math.max(next,now+cadence(e.weapon))
      return false
    }
    pending.splice(at,1)
    return true
  }
  // Always consume the frame's events before its ack. A press and release,
  // or several rounds, may all arrive in a single snapshot.
  function reconcile(p){
    const ack=p.ack??0
    if(ack>=waitFor)waitFor=0
    for(let i=pending.length-1;i>=0;i--){
      const cue=pending[i]
      if(ack<cue.sequence)continue
      if(ack<cue.burst.end&&p.hp&&!p.vehicle&&!p.reload&&!p.bail&&!p.swimming&&!p.parachute&&
        p.action!=='dodge'&&p.weapon===cue.weapon&&p.inventory[cue.weapon]?.ammo){
        cue.acknowledged=true
        continue
      }
      // A rejected preview never incurred a server cooldown. Unwind only
      // the matching reservation, not the timing of an accepted later shot.
      if(next===cue.due)next=cue.previous
      cue.cancelled=true
      pending.splice(i,1)
    }
  }
  function clear(){
    pending.length=0
    seen.clear()
    burst=null
    next=waitFor=sequence=0
  }
  // Wait until an input sent after an equip/reload request was processed.
  return {command,preview,accept,confirm,reconcile,clear,wait(){waitFor=sequence+1}}
}
