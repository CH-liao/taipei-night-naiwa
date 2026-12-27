const clamp=p=>Math.max(-1.18,Math.min(.97,p))
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))

export function lookControl(view,settings){
  let drag,stamp,previousX,previousY,since=0,last=0,manual=false
  function reset(e,now){
    drag=e&&{x:e.clientX,y:e.clientY}
    stamp=undefined
    previousX=previousY=0
    since=now
  }
  function turn(x,y,t,source){
    if(!x&&!y)return
    view.yaw+=x
    view.pitch=clamp(view.pitch+y)
    view.turnSource=source
    last=t
    manual=true
  }
  function mouse(e,locked,weapon,now){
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
    const factor=view.aim?.00031*(weapon===6?settings.scope:settings.ads):.00059*settings.hip
    const speed=settings.sensitivity*factor
    turn(-x*speed*settings.horizontal,-y*speed*settings.vertical,now,1)
  }
  function center(me,v,t){
    view.yaw+=angle((v?.yaw??me.yaw)-view.yaw)
    view.pitch=v?-.14:-.09
    view.turnSource=4
    last=t
    manual=false
  }
  function frame(me,v,flight,held,t,dt){
    const x=+held('ArrowLeft')-held('ArrowRight'),y=+held('ArrowUp')-held('ArrowDown')
    if(x||y){turn(x*dt*1.7,y*dt*.94,t,2);return}
    if(!v||me.seat!==0||settings.steady||settings.follow==='off'||view.rear||view.aim||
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
  return {mouse,frame,center,reset,get drag(){return !!drag},board(t){last=t;manual=false}}
}
