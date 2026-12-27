import {decor} from './public/world-regions.js'
import {ground} from './public/map.js'

const {hypot,atan2,sin,cos,abs,min,max,PI}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const facing=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const turn=(n,yaw,dt)=>{
  const d=yaw-n.yaw
  n.yaw+=max(-dt*5,min(dt*5,atan2(sin(d),cos(d))))
  n.yaw=atan2(sin(n.yaw),cos(n.yaw))
}

// Every stop is a physical pavement point. A shared schedule contains
// coordinates only. Staff, queue order, inventory and pauses belong to a room.
export const itineraries=[]
function trip(tag,work,count,points){
  const path=points.map(([x,z,stop='',yaw=0])=>({x,z,stop,yaw}))
  itineraries.push({tag,work,count,path,x:path[0].x,z:path[0].z})
}
function circuit(tag,work,count,x,z,u,v,first,last){
  trip(tag,work,count,[[x,z,first,PI],[u,z],[u,v,last,0],[x,v]])
}
circuit('station','commute',4,41.35,-492,44.65,-537,'wait','check')
circuit('station','friends',2,46,-496,48,-503,'meet','wait')
circuit('office','commute',3,681,-201,689,-210,'check','wait')
circuit('office','friends',2,685,-203,686.7,-207,'meet','check')
circuit('cinema','friends',2,-636,46,-634.3,50,'meet','wait')
circuit('cinema','browse',3,-632,45.6,-618,50.5,'browse','wait')
circuit('hills','friends',2,-820,-713,-818.2,-702,'meet','wait')
circuit('hills','browse',2,-816,-718,-812,-706,'browse','check')
circuit('home','friends',2,348,739,349.8,742,'meet','wait')
circuit('home','browse',2,345,735,357,737,'check','browse')
circuit('park','run',3,-246,204,-243.5,258,'stretch','rest')
circuit('park','run',2,-269,208,-266.5,239,'rest','stretch')
circuit('park','run',2,-106,-752,-104.5,-731,'stretch','rest')
circuit('mountain','run',2,663,584.7,685,586.4,'stretch','rest')
circuit('mountain','friends',2,672,588,673.8,591,'meet','rest')
circuit('express','run',2,-435,-751,-433,-723,'stretch','rest')
// Enter through the open eight-metre factory portal. Keep the transfer
// loop away from the arterial road, including during the change of shift.
circuit('industry','cargo',3,718.5,278,721.5,252,'load','unload')
circuit('industry','cargo',3,727,296.5,745,298.3,'load','unload')
circuit('industry','cargo',2,753,265,756,274,'load','unload')
circuit('port','cargo',3,-230,742,-226,754,'load','unload')
circuit('port','cargo',2,-209,739,-207.4,753,'unload','load')
circuit('airport','commute',3,402,-698.3,437,-696.4,'wait','check')
circuit('airport','friends',2,440,-698.1,441.8,-695.6,'meet','check')
for(const a of decor)if(a.label?.startsWith('士林')){
  const main=a.x===-512&&a.z===-402
  for(const [side,offset] of main?[[-1,38],[1,30],[-1,14]]:[[1,30]]){
    const z=a.z-offset,x=a.x
    trip('market','stall',4,[[x+side*8.23,z],[x+side*6.74,z],[x+side*5.27,z],[x+side*3.8,z],
      [x+side*6.74,z+2.22],[x+side*2.55,z+2.22],[x+side*2.55,z-2.72]])
  }
}

const jobs={commute:'commuter',cargo:'port',run:'hiker',friends:'commuter'}
export function streetLife(world,npc){
  const districts=itineraries.map((route,i)=>({route,i,people:[],queue:[]}))
  function populate(site){
    const {route,i,people}=site,{path,work,count}=route
    for(let j=0;j<count;j++){
      if(people[j])continue
      const vendor=work==='stall'&&!j
      const start=work==='stall'||work==='friends'?j:(j+((i%2)*2))%path.length
      const next=(start+1)%path.length
      const pos={...path[start],y:ground(path[start].x,path[start].z),next,
        yaw:facing(path[start],path[work==='stall'&&!vendor?0:next])}
      if(!world.free({},pos,null,.56))continue
      const n=npc(vendor?'vendor':'ped',pos,path)
      n.id='nLife-'+i+'-'+j
      n.job=vendor?'vendor':jobs[work]??'visitor'
      const uniform=vendor||work==='cargo'?0:work==='run'?24:work==='browse'||work==='stall'?36:12
      n.variant=uniform+(i*5+j*7)%12
      n._.district=route.tag
      const stagger=.14*((i*7+j*3)%9)
      n._.trip={site,j,lap:0,release:world.time+(work==='cargo'?1.65:work==='friends'?2.07:.25)+stagger,stop:start}
      people[j]=n
      if(work==='stall'&&!vendor)site.queue.push(n)
    }
  }
  const active=new Set()
  return players=>{
    for(const site of districts){
      const near=players.some(p=>abs(p.x-site.route.x)<104&&abs(p.z-site.route.z)<104&&
        distance(p,site.route)<104)
      if(near){
        if(site.people.length<site.route.count||site.people.includes(undefined))populate(site)
        active.add(site)
      }
    }
    for(const site of active){
      let awake=false
      for(const n of site.people){
        if(!n)continue
        const m=n._
        m.asleep=!!n.hp&&!m.fear&&!n.hit&&!m.alert&&!players.some(p=>distance(n,p)<232)
        if(!m.asleep)awake=true
      }
      if(!awake)active.delete(site)
    }
  }
}

const available=a=>a?.hp&&!a._.fear&&!a._.asleep&&!a.hit&&!a.vehicle
function approach(w,n,to,speed,intent,dt,action){
  n.intent=intent
  const d=distance(n,to)
  if(d<.32)return true
  w.moveNpc(n,facing(n,to),min(speed,d/dt),dt,speed>2.02?'jog':'walk')
  return false
}
function market(w,n,m,dt,action){
  const {site,j}=m,{queue,people}=site,{path}=site.route
  const {hour,rain}=w.weather,open=hour>=16||hour<2
  const seller=people[0]
  if(!j){
    if(!approach(w,n,path[0],1.35,'return',dt,action))return
    const guest=queue.find(available)
    const trade=open&&available(guest)&&distance(n,guest)<1.9
    turn(n,facing(n,trade?guest:path[1]),dt)
    n.intent=!open?'closed':trade?'trade':'work'
    action(n,!open?'stock':trade?'trade':(w.time+site.i)%6<1.6?'register':'wave')
    return
  }
  const idx=queue.indexOf(n)
  if(!open||!available(seller)){
    if(idx!==-1)queue.splice(idx,1)
    m.serving=0
    m.exit=6
    const standby={x:path[6].x,z:path[6].z+(j-1)*1.35}
    if(approach(w,n,standby,1.46,'wait',dt,action))action(n,j===2?'yawn':'chin')
    return
  }
  if(m.exit){
    if(!approach(w,n,path[m.exit],1.42+.33*rain,'browse',dt,action))return
    m.exit=m.exit===6?0:m.exit+1
    if(m.exit)return
  }
  if(idx===-1){queue.push(n);return}
  let position=0
  for(let i=0;i<idx;i++)if(available(queue[i]))position++
  if(!approach(w,n,path[position+1],1.28+j*.09,position?'queue':'shop',dt,action))return
  turn(n,facing(n,seller),dt)
  if(position||distance(n,seller)>2){action(n,j===1?'tilt':'chin');return}
  if(!m.serving)m.serving=w.time+1.62+j*.24+((site.i*7+m.lap)%9)*.15
  action(n,'trade')
  if(w.time>=m.serving){
    w.voice(seller,'thanks')
    n.carry=(m.lap++ +j)%2?'drink':'bag'
    n._.carryUntil=w.time+8
    m.serving=0
    m.exit=4
    queue.splice(idx,1)
  }
}

export function journey(w,n,dt,action){
  const a=n._,m=a.trip,{site,j}=m,{path,work}=site.route
  const {rush,lull,rain,hour}=w.weather
  if(work==='stall')return market(w,n,m,dt,action)
  const load=work==='cargo',run=work==='run'
  if(m.stop!=null){
    const goal=path[m.stop]
    const pal=site.people[1-j]
    const chat=work==='friends'&&available(pal)&&distance(pal,n)<2.7
    if(w.time<m.release){
      const state=goal.stop
      turn(n,chat?facing(n,pal):goal.yaw,dt)
      n.intent=chat?'chat':state||'wait'
      if(load&&state){
        action(n,'stock')
        if(m.release-w.time<.87){
          n.carry=state==='load'?'bag':null
          a.carryUntil=w.time+42
        }
      }else if(chat)action(n,j?'laugh':'chat')
      else action(n,({check:'point',stretch:'stretch',rest:'recover',browse:'tilt',meet:'wave'})[state]??'chin')
      return
    }
    m.stop=null
  }
  const speed=run?2.65+.16*j-.6*rain:load?n.carry?1.07:1.46:
    work==='commute'?1.51+.9*rush+.65*rain:1.22+.41*rain+.053*j
  const intent=run?'jog':load?n.carry?'haul':'shift':work
  if(!approach(w,n,path[a.next],speed,intent,dt,action))return
  const index=a.next,stop=path[index].stop
  a.next=(index+1)%path.length
  if(!a.next)m.lap++
  if(!stop&&work!=='friends')return
  m.stop=index
  const delay=.23*((n.variant+m.lap*3)%5)
  const breakTime=load&&stop==='unload'&&Math.floor(hour/8)%site.route.count===j
  m.release=w.time+(breakTime?6.4:load?1.86:work==='friends'?2.8:1.42)+delay+1.9*lull-.52*rush
  if(work==='friends'&&available(site.people[1-j]))w.voice(n,'chat')
  if(work==='browse'&&stop==='browse'){n.carry='drink';a.carryUntil=w.time+9}
  action(n,'idle')
}
