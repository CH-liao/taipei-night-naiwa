import {stations,isGunner,gunPose} from './gunnery.js'
import {WEAPON,throwLoft,isSniper,scopedRifle,scopePower} from './arsenal.js'
function clamp(p,kind,weapon){
  const limit=kind==='salvo'?1.45:!kind&&weapon===WEAPON.GRENADE?Math.PI/2-throwLoft:.97
  return Math.max(-1.18,Math.min(limit,p))
}
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
// Default glance after boarding, centring or enabling the helmet camera.
// Manual pitch always wins. Leave the road and the horizon above the bars.
const visor={bike:-.255,superbike:-.258,motogp:-.272,naked:-.252,dirtbike:-.252,cruiser:-.224,
  lumen:-.269,maglev:-.269,jetski:-.269,hoverbike:-.269}
export const ridingPitch=kind=>visor[kind]

export function lookControl(view,settings){
  let drag,stamp,previousX,previousY,since=0,last=0,manual=false
  function reset(e,now){
    drag=e&&{x:e.clientX,y:e.clientY}
    stamp=undefined
    previousX=previousY=0
    since=now
  }
  let align=null
  function turn(x,y,t,source,kind,weapon){
    if(!x&&!y)return
    align=null
    view.yaw+=x
    view.pitch=clamp(view.pitch+y,kind,weapon)
    view.turnSource=source
    last=t
    manual=true
  }
  function mouse(e,locked,me,now){
    const at=e.timeStamp>0&&e.timeStamp<=now+1?e.timeStamp:now
    // Reject pre-transition and queued motion instead of playing it back on
    // focus, lock or wheel release. A drag must restart at a fresh anchor.
    if(at<since||at<stamp)return
    if(now-at>80){
      if(!locked&&drag)drag=e.buttons?{x:e.clientX,y:e.clientY}:null
      return
    }
    let x=e.movementX,y=e.movementY
    if(!locked){
      if(!drag||!e.buttons){drag=null;return}
      if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return
      x=e.clientX-drag.x;y=e.clientY-drag.y
      drag.x=e.clientX;drag.y=e.clientY
    }
    if(!Number.isFinite(x)||!Number.isFinite(y)||!x&&!y)return
    if(at===stamp&&x===previousX&&y===previousY)return
    // A lone screen-sized jump has no directional lead-in. Keep full gain
    // for real flicks made of consecutive samples, with no inertia or queue.
    const size=Math.hypot(x,y),prior=Math.hypot(previousX,previousY)
    const continuing=at-stamp<=42&&x*previousX+y*previousY>.8*size*prior
    const limit=continuing?Math.max(112,Math.min(360,prior*3)):112
    stamp=at
    if(size>limit){previousX=previousY=0;return}
    previousX=x;previousY=y
    const scoped=scopedRifle(me,view)
    const factor=view.aim?.00031*(scoped?settings.scope:settings.ads):.00059*settings.hip
    // The zoom ratio cancels optical magnification. The cube root then
    // halves screen travel across the three stops from 2x to 16x.
    const ratio=scoped?scopePower(view)/2:1
    const gain=factor/(scoped?ratio*Math.cbrt(ratio):view.magnification||1)
    const speed=settings.sensitivity*gain
    turn(-x*speed*settings.horizontal,-y*speed*settings.vertical,now,1,me?.kind,me?.weapon)
  }
  function center(me,v,t){
    align=null
    view.yaw+=angle((v?.yaw??me.yaw)-view.yaw)
    view.pitch=v?(settings.firstPerson&&me.seat===0?ridingPitch(v.kind)??-.14:-.14):-.09
    view.turnSource=4
    last=t
    manual=false
  }
  function frame(me,v,flight,held,t,dt){
    const x=+held('ArrowLeft')-held('ArrowRight'),y=+held('ArrowUp')-held('ArrowDown')
    if(x||y){
      const scoped=view.aim&&!v&&isSniper(me.weapon)
      const divisor=scoped?scopePower(view)/2:view.magnification||1
      const k=Math.max(.5,Math.min(3,Number(settings.keyTurn)||1))/divisor
      turn(x*dt*1.7*k,y*dt*.94*k,t,2,v?.kind,me?.weapon)
      return
    }
    if(me?.parachute&&!settings.steady&&settings.follow!=='off'&&!view.rear&&!view.aim&&t-last>350){
      const pull=1-Math.exp(-4.8*dt)
      // Horizontal steering is relative to the view. Only pitch follows.
      view.pitch+=((me.skydive?-.39:-.23)-view.pitch)*pull
      return
    }
    if(align){
      if(!v||me.seat!==0||v.id!==align.id||view.rear||view.aim||held('KeyS')||held('Space'))align=null
      else{
        align.time+=Math.min(dt,.05)
        const u=Math.min(1,align.time/.26),ease=u*u*(3-2*u)
        align.goal+=angle(v.yaw-align.goal)
        view.yaw=align.from+(align.goal-align.from)*ease
        const pitch=settings.firstPerson?ridingPitch(v.kind)??-.055:-.14
        view.pitch=align.pitch+(pitch-align.pitch)*ease
        view.turnSource=6
        last=t
        if(u===1)align=null
        return
      }
    }
    if(!v||stations[v.kind]||me.rideGun||me.seat!==0||settings.steady||settings.follow==='off'||view.rear||view.aim||
      v.speed<3||Math.abs(v.lateral||0)>v.speed*.26||held('KeyS')||held('Space')&&!flight){
      last=t
      return
    }
    if(manual&&settings.follow!=='delay'||t-last<settings.delay*1000)return
    const delta=angle((view.rideYaw??v.yaw)-view.yaw)
    const lift=flight?(flight.grounded?-.14:-.28)-view.pitch:0
    if(Math.abs(delta)+Math.abs(lift)<.00001)return
    const mix=1-Math.exp(-settings.turnSpeed*dt)
    view.yaw+=delta*mix
    view.pitch+=lift*mix
    view.turnSource=3
  }
  function board(t,me,v){
    last=t;manual=false
    // The rider's helmet still needs the instrument panel and both grips.
    const helmet=settings.firstPerson&&v&&ridingPitch(v.kind)!=null
    if(v&&me&&isGunner(v,me)&&!helmet){
      // On re-entry use the existing sight axis. Do not slew a parked
      // turret to the previous on-foot view during the boarding blend.
      const {dir}=gunPose(v)
      view.yaw+=angle(Math.atan2(dir.x,dir.z)-view.yaw)
      view.pitch=clamp(Math.asin(Math.max(-1,Math.min(1,dir.y))),v.kind)
      align=null
      return
    }
    align=v&&me?.seat===0&&!view.rear&&!view.aim?
      {id:v.id,from:view.yaw,goal:view.yaw+angle(v.yaw-view.yaw),pitch:view.pitch,time:0}:null
  }
  return {mouse,frame,center,reset,get drag(){return !!drag},board}
}
