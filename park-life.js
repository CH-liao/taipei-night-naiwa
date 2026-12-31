import {parkBays} from './public/outer-ring.js'
import {rides} from './public/rides.js'
import {carsTouch} from './public/driving.js'
import {action,angle,distance} from './simulation-common.js'

// Only instantiate the ticket lines and parking fleet once a visitor approaches.
export function amusementLife(w,npc,car,random=Math.random){
  const locals=[]
  const queues=[]
  let ready=false,arriving,next=0,departAt=0
  function person(spot,job,type){
    const n=npc('ped',spot)
    n.job=job
    n._.parkRole=type
    locals.push(n)
    return n
  }
  function populate(){
    ready=true
    for(const a of rides){
      const n=person({x:a.x+2.12,z:a.z+.54,yaw:-1.72},'attendant','host')
      n.host=a.id
    }
    for(const x of [-24,0])for(const side of [-1,1]){
      const line=[]
      for(let i=0;i<6;i++){
        line.push(person({x:x+.93*side,z:-690.44+i*1.04,yaw:Math.PI},['student','tourist','visitor','office'][i%4],'line'))
      }
      queues.push({line,side,next:w.time+2+queues.length*1.2})
    }
    const lane=parkBays[Math.floor(random()*12)].x
    const available=parkBays.filter(a=>a.x!==lane)
    for(let i=0;i<12;i++){
      const spot=available.splice(Math.floor(random()*available.length),1)[0]
      const v=car(['sedan','sport','suv','taxi','gt'][Math.floor(random()*5)],spot)
      v.park=true
      v._.parkBay=spot
    }
    arriving=parkBays.find(a=>a.x===lane)
  }
  return ()=>{
    if(next>w.time)return
    next=w.time+.5
    const guests=[...w.players.values()]
    const near=guests.some(p=>p.x> -230&&p.x<320&&p.z> -1240&&p.z< -532)
    if(!ready&&near)populate()
    for(const n of locals)n._.asleep=n.hp>0&&!n._.fear&&!n._.tumble&&!guests.some(p=>distance(p,n)<142)
    if(!near)return
    for(const q of queues){
      if(q.next>w.time||q.line.some(n=>n._.asleep||!n.hp||n._.fear))continue
      const first=q.line.shift(),x=first._.home.x
      first._.stops=[{x:x+1.8*q.side,z:-690.44},{x:x+1.8*q.side,z:-685.24}]
      q.line.push(first)
      q.line.forEach((n,i)=>{n._.home={x,z:-690.44+i*1.04,yaw:Math.PI}})
      q.next=w.time+8
    }
    if(w.time<departAt||!guests.some(p=>Math.hypot(p.x-134,p.z+1000)<80))return
    if(arriving){
      const start={...arriving,z:-1000,y:0}
      if(w.vehicles.some(v=>Math.abs(v.x-start.x)<3&&Math.abs(v.z+1000)<6)||guests.some(a=>distance(a,start)<4)||w.npcs.some(a=>!a.vehicle&&distance(a,start)<4))return
      const v=car('sedan',start),n=npc('driver',start)
      w.board(n,v,0,true)
      v._.parking=arriving
      arriving=null
    }else{
      // Reuse a parked car and driver. Reverse out, cross the aisle and
      // ease into a free opposite bay without creating an endless fleet.
      const choices=w.vehicles.filter(v=>v._.parkBay&&v.hp&&v.park&&!v.seats.some(Boolean)&&distance(v,v._.parkBay)<.4)
      const v=choices.find(v=>v._.valet&&!w.vehicles.some(u=>u!==v&&Math.abs(v.x-u.x)<3&&Math.abs(u.z+1000)<14))
      if(!v)return
      const n=v._.valet
      if(!n||!n.hp||n.vehicle||n._.fear||distance(n,v)>7)return
      w.board(n,v,0,true)
      v.park=false
      v._.parking=parkBays.find(a=>a.x===v._.parkBay.x&&a.z!==v._.parkBay.z)
    }
    departAt=w.time+32
  }
}
export function easeIntoBay(w,v,n){
  const target=v._.parking
  const gap=Math.abs(v.z-target.z)
  if(gap<.07){
    v.speed=0
    v.park=true
    v._.parkBay=target
    v._.valet=n
    v._.parking=null
    w.leave(n)
    n._.car=null
    n._.home={x:target.x,z:target.z+Math.sign(target.z+1000)*5,yaw:0}
    n._.parkRole="visitor"
    return
  }
  const test={...v,z:v.z+Math.sign(target.z-v.z)*.63}
  const stop=w.vehicles.some(u=>u!==v&&carsTouch(test,u))||w.actors.some(a=>a.hp&&!a.vehicle&&distance(a,test)<3)
  v.speed=stop?0:Math.sign((target.z-v.z)*Math.cos(v.yaw))*Math.min(1.36,.23+gap*.46)
}
export function guestAction(w,n,dt){
  if(n._.stops?.length&&distance(n,n._.stops[0])<.3)n._.stops.shift()
  const home=n._.stops?.[0]||n._.home
  if(distance(home,n)>.3)return w.moveNpc(n,angle(n,home),1.7,dt,'walk')
  n.yaw=home.yaw
  const host=n._.parkRole==='host'
  const phase=(Math.floor(w.time/2.6)+n.variant)%5
  action(n,n._.parkRole==='line'&&home.z===-690.44?'check':host?phase===0?'wave':'idle':['chat','idle','check','laugh','idle'][phase])
}
