import {WEAPON,weapons,isGun,repeatInterval} from './arsenal.js'

export const firearm=isGun
// The room carries fractional ticks during continuous fire. The breech,
// rather than trigger lockout, limits repeat shots on the rocket launcher.
export const cadence=k=>1000*repeatInterval(k)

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
    if(!burst||waitFor||now+.001<next||!p.hp||p.vehicle&&!p.rideGun||p.bail||p.swimming||p.parachute||
      p.reload||p.action==='dodge'||p.action==='hurt'||!firearm(p.weapon))return
    const weapon=p.weapon,slot=p.inventory[weapon]
    if(!slot?.ammo||p.overheat&&weapon===WEAPON.GATLING){
      burst.spinAt=undefined;burst.motor=false
      return
    }
    if(weapon===WEAPON.GATLING){
      burst.spinAt??=now-450*(p.spin||0)
      if(now-burst.spinAt<450)return
    }
    let reserved=0
    for(const cue of pending){
      if(cue.weapon===weapon)reserved++
      // A processed press without its report can be cooldown or a rejection.
      // Do not keep inventing feedback while waiting for acceptance.
      if(cue.burst===burst&&cue.acknowledged)return
    }
    if(weapon===WEAPON.GATLING&&(p.heat||0)+reserved*weapons[WEAPON.GATLING].heatPerShot>=1-1e-8)return
    if(reserved>=slot.ammo||pending.length>=Math.max(8,Math.ceil(500/cadence(weapon))))return
    // Keep cadence through fractional render frames within a burst. A new
    // press or a long frame starts from now instead of firing catch-up shots.
    const origin=burst.started&&now-next<70?next:now
    const cue={weapon,start:now/1000,burst,sequence,previous:next,due:origin+cadence(weapon)}
    burst.started=true
    pending.push(cue)
    next=cue.due
    return cue
  }
  // A low refresh display can receive several trigger deadlines per frame.
  // Limit the catch-up to one 15 Hz frame and never replay a background tab.
  function frame(p,now,emit){
    for(let i=0;i<3;i++){
      const cue=preview(p,now)
      if(!cue)break
      emit(cue,i)
    }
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
    if(burst&&(p.weapon!==WEAPON.GATLING||p.overheat||p.reload)){burst.spinAt=undefined;burst.motor=false}
    for(let i=pending.length-1;i>=0;i--){
      const cue=pending[i]
      if(ack<cue.sequence)continue
      if(ack<cue.burst.end&&p.hp&&(!p.vehicle||p.rideGun)&&!p.reload&&!p.bail&&!p.swimming&&!p.parachute&&
        p.action!=='dodge'&&!(p.overheat&&cue.weapon===WEAPON.GATLING)&&p.weapon===cue.weapon&&p.inventory[cue.weapon]?.ammo){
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
  return {command,preview,frame,accept,confirm,reconcile,clear,
    reserved:k=>pending.reduce((n,c)=>n+(c.weapon===k),0),
    startSpin(){
      if(burst?.spinAt==null||burst.motor)return false
      burst.motor=true
      return true
    },
    wait(){waitFor=sequence+1}}
}
