import {playVenue} from './venue-games.js'
import {chute} from './public/splash-park.js'
import {ground} from './public/map.js'
import {berth,prototypeBay,demoClock} from './public/eclipse.js'
import {sites,stopAt,siteAt,poolAt,deepPool,inShaft,launchCycle} from './public/exploration.js'
import {moveBody} from './public/rules.js'
import {parkedCraft} from './public/flight.js'
import {runwayStand} from './airport-operations.js'
import {enterWater} from './recovery.js'

export function visit(w,p){
  const destination=stopAt(p)
  if(!destination||p.bail||p.climb||p.webbed)return false
  const m=p._
  if(destination.activity){playVenue(w,p,destination);return true}
  if(destination.ride){
    if(destination.ride==='float'){p.ring=!p.ring;return true}
    for(const a of w.players.values())if(a.transit?.type===destination.ride){
      w.notice(p.id,'請等上一位入水再出發')
      return true
    }
    p.transit={type:destination.ride,ride:destination.label,start:w.time,from:{x:p.x,y:p.y,z:p.z}}
    p.walkX=p.walkZ=p.speed=p.vy=0
    m.jump=m.press=null
    return true
  }
  if(destination.bath){
    p.bathing=m.bathing=!m.bathing
    p.crouch=m.bathing
    return true
  }
  if(w.time<m.nextLift)return true
  if(destination.shore)destination.y=ground(destination.x,destination.z,0)
  if(destination.hangar)destination.y=launchCycle(w.time,w.lab?.lift).floor
  const {x,y,z,label}=destination
  // Check the actual body clearance and occupied landing before moving anyone.
  const at={x,y,z}
  if(destination.exit&&x===-1750){
    Object.assign(p,at)
    enterWater(w,p)
  }else{
    if(!moveBody(at,0,0,.48,1.75)||!w.free(p,at)){
      w.notice(p.id,'出口有人或被擋住，請稍後再試')
      return true
    }
    Object.assign(p,at,{airborne:false,swimming:false,vy:0,speed:0,walkX:0,walkZ:0,action:'idle'})
  }
  m.nextLift=w.time+.52
  m.jump=m.press=null
  w.notice(p.id,label)
  return true
}
export function waterRide(w,p){
  const ride=p.transit
  const elapsed=w.time-ride.start,slide=ride.type==='slide'
  const f=(elapsed-2.5)/(slide?2.3:1.8)
  const pose=chute(slide,Math.min(1,Math.max(-1,f<0?(elapsed-2.5)/2:f)))
  if(elapsed<.5)for(const key of ['x','y','z'])pose[key]=ride.from[key]+(pose[key]-ride.from[key])*elapsed*2
  Object.assign(p,pose,{action:f<0?'walk':slide?'sit':'jump',yaw:0,speed:f<0?3:7})
  if(f>=1){
    p.transit=null
    enterWater(w,p,slide?1.3:2.4)
  }
}
export function resortStep(w,p,dt){
  if(p.ring&&(!p.swimming||p.climb||Math.hypot(p.x-234,p.z-1704)>12))p.ring=false
  const m=p._,pool=poolAt(p.x,p.z)
  if(p.soak||pool&&p.z<0&&m.bathing){
    // Only the outdoor hot springs use a submerged seat. Never apply the
    // pose to the hotel's bath interaction or carry it across a warp.
    const seated=m.bathing&&!p.hit&&!m.input.x&&!m.input.z&&!m.input.fire&&!m.jump
    p.soak=pool&&p.z<0&&!p.vehicle&&!p.airborne&&!p.swimming
      ?Math.max(0,Math.min(1,(p.soak||0)+dt*(seated?1.75:-2.8))):0
  }
  if(p.survey?.id==='glide'&&p.survey.end-.8<=w.time&&p.survey.hit&&!p.visit?.paperWing&&p.hp){
    p.visit={...p.visit,paperWing:true}
    p.stamps=(p.stamps||0)+1
    w.notice(p.id,'穿環成功 · 取得紙翼紀念章')
  }
  if(p.survey?.end<=w.time)p.survey=null
  if(m.bathing&&!pool&&p.y===42&&siteAt(p.x,p.z)?.id==='inn'&&!p.vehicle&&!p.airborne){
    if(!p.hit&&!m.input.x&&!m.input.z&&!m.input.fire&&!m.jump){p.action='idle';p.speed=0;return true}
  }
  if(!pool||p.airborne||p.vehicle||p.swimming){
    if(m.bathing)p.bathing=false
    m.wade=m.bathing=false
    return false
  }
  if(!m.wade)w.events.push({type:'splash',id:p.id,x:p.x,y:p.y+.1,z:p.z,force:.82})
  m.wade=true
  if(deepPool(p.x,p.z)){
    enterWater(w,p,.9)
    return true
  }
  if(!m.bathing||p.rescue)return false
  if(p.hit||m.input.x||m.input.z||m.input.fire||m.jump){p.bathing=m.bathing=false;return false}
  Object.assign(p,{crouch:true,action:'idle',speed:0,walkX:0,walkZ:0})
  return true
}
// The second member of each shift stays on station while the other
// checks nearby equipment. Emergency routes end behind the benches.
const shifts=[
 [0,1534,-1415.9,1540,'chat','pink'],[0,1577,-1418.9,1587,'stock','mouse'],
 [7,1530,-1413.3,1538,'chat','egg'],[7,1580,-1431,1586,'survey','mouse'],
 [14,1533,-1411,1540,'survey','pink'],[14,1580,-1419,1586,'chat','mouse'],
 [-8,1535,-1423,1544,'stock','mouse'],[-8,1576,-1468,1586,'survey','egg'],
 [-16,1535,-1423,1545,'survey','pink'],[-16,1576,-1468,1586,'stock','mouse'],
 [-26,1535,-1423,1545,'survey','egg'],[-26,1575,-1423,1585,'chat','pink'],
 [-65,1535,-1423,1544,'survey','mouse'],[-65,1575,-1468,1585,'stock','pink']
]
const venueJobs={
  tower:'attendant',mall:'attendant',medical:'medic',inn:'host',terminal:'airport',
  west:'conductor',east:'conductor',command:'security',atc:'pilot',rig:'engineer',
  aquarium:'analyst',ship:'sailor',power:'engineer',sky:'analyst',prison:'security',
  casino:'host',home:'port',ruins:'engineer'
}
const watch={
  '-1605':'sonar','-1523':'host','-1498':'engineer','-1556':'analyst','-1580':'engineer',
  '-1526':'analyst','-1480':'engineer','-1459':'sonar','-1515':'analyst'
}
function labUniform(y,x,form){
  if(y===7&&x===1580)return 'director'
  if(y===14)return x<1560?'sonar':'pilot'
  if(form==='mouse')return 'engineer'
  return form==='egg'?'analyst':'researcher'
}
export function explorationLife(w,npc,car,random){
  let next=0
  const staff=[],opened=new Set()
  function post(job,x,y,z,postSite,form,station){
    const guard=job==='guard',pos={x,z,y,yaw:Math.PI}
    if(!moveBody(pos,0,0,.44,1.7))return
    const a=npc(guard?'swat':'ped',pos)
    a.y=y
    a.job=job
    if(station)a.uniform=labUniform(y,x,form)
    if(postSite==='abyss'&&job==='researcher')a.uniform=watch[x]??job
    if(form)a.form=form
    a._.postSite=postSite
    if(station)a._.station=station
    a._.nextVisit=w.time+4+(staff.length%11)*2
    a._.sector=staff.length
    a._.home=pos
    a._.indoor=true
    staff.push(a)
  }
  function open(s){
    opened.add(s.id)
    if(s.id==='lab'){
      for(const [kind,z,delay]of [['ufo',-1422,60],['ufo2',-1466,120]]){
        const stand=runwayStand({x:prototypeBay.x,y:prototypeBay.y,z,yaw:0,rotation:[kind],delay},kind,random,kind)
        if(kind==='ufo')w.assemblyBay=stand
        w.runways.push(stand)
        w.craft.push(stand.plane)
      }
      // One persistent public hull, with ordinary destruction/return semantics.
      w.craft.push(Object.assign(parkedCraft(berth,'classified'),{generation:1}))
      w.craft.push(parkedCraft({kind:'hive',x:1679,z:-1444,y:launchCycle(w.time,w.lab?.lift).floor,yaw:0},'research'))
      for(const h of [-65,-16])post('guard',1556,h,-1444,s)
      for(const x of [1606,1626])post('guard',x,0,-1488)
      for(const [y,x,z,end,action,form] of shifts)post('researcher',x,y,z,s,form,{end,action})
      return
    }
    if(s.id==='medical')car('ambulance',{x:541,z:-12,yaw:0})
    if(s.id==='inn')car('bus',{x:-868,z:-1576,yaw:Math.PI/2})
    if(s.id==='casino')car('nova',{x:1596,z:168,yaw:Math.PI/2})
    for(const f of s.floors){
      const job=venueJobs[s.id]??'attendant'
      if(f.y===214||s.roof&&f.y===Math.max(...s.floors.map(q=>q.y)))continue
      post(job,s.x-2,f.y,s.z,s)
      if(s.w>40)post(job,s.x+2,f.y,s.z-4,s)
    }
  }
  return ()=>{
    if(opened.has('lab')){
      const lab=w.lab??={}
      const ship=w.craft.find(v=>v.id==='cresearch')
      if(ship?.hp&&inShaft(ship.x,ship.z)&&ship.seats[0]&&lab.lift==null)lab.lift=w.time
      if(lab.lift!=null){
        const elapsed=w.time-lab.lift
        if(elapsed>=40)delete lab.lift
        else if(elapsed>=31&&w.craft.some(v=>v.hp&&inShaft(v.x,v.z)&&v.y<25&&(v.y>1||v.seats[0])))lab.lift=w.time-31
      }
      const {floor}=launchCycle(w.time,w.lab?.lift)
      for(const v of w.craft)if(inShaft(v.x,v.z)&&v.hp&&v.grounded&&v.y<1){
        v.y=floor
        if(v.id==='cresearch')v._.home.y=floor
      }
    }
    if(w.time<next)return
    next=w.time+.28
    const players=[...w.players.values()]
    for(const p of players){
      p._.lab=p.x>1524&&p.x<1712&&Math.abs(p.z+1444)<44
      for(const s of sites)if(!opened.has(s.id)&&Math.abs(p.x-s.x)<s.w/2+138&&Math.abs(p.z-s.z)<s.d/2+138)open(s)
      if(p.x< -1250&&Math.abs(p.z-90)<320&&!opened.has('abyss')){
        opened.add('abyss')
        for(const [job,x,y,z,form] of [
          ['sailor',-1542,.4,37],['researcher',-1526,.4,30,'mouse'],
          ['researcher',-1605,-19,102],['researcher',-1523,-19,107,'egg'],
          ['researcher',-1498,-19,102,'mouse'],['researcher',-1556,-31,105,'pink'],
          ['researcher',-1580,-31,80,'mouse'],['researcher',-1526,-31,84,'egg'],
          ['researcher',-1480,-43,102,'mouse'],['guard',-1542,-43,100],
          ['researcher',-1459,-43,100],['researcher',-1515,-43,96,'egg']
        ])post(job,x,y,z,'abyss',form)
      }
      const basin=poolAt(p.x,p.z,90)
      if(basin&&!opened.has(basin)){
        opened.add(basin)
        const [x,z]=basin
        for(const u of [-8,0,8])post(z<0?'host':'guardPool',x+u,z<0?36:0,z+14)
      }
    }
    for(const n of staff)n._.asleep=n.hp>0&&!n.hit&&!n._.fear&&!n._.tumble&&!players.some(p=>Math.abs(p.y-n.y)<11&&Math.hypot(p.x-n.x,p.z-n.z)<125)
  }
}
export function patrolSite(w,n,dt){
  const m=n._,a=m.home,s=m.postSite
  if(m.fear>0&&m.threat)return w.evade(n,dt)
  if(n.uniform==='director'&&!(w.labAlarm>w.time)&&(w.archiveUntil>w.time||n.z<a.z-.29)){
    // Walk around the desk's east end both ways. Face the badge reader.
    const go=w.archiveUntil>w.time,x=1588.45,z=go&&n.x>1588?-1437:a.z
    if(Math.hypot(n.x-x,n.z-z)>.23)w.moveNpc(n,Math.atan2(x-n.x,z-n.z),1.85,dt,'walk')
    else {n.speed=0;n.crouch=false;n.yaw=-Math.PI/2;n.action='survey';n.age=w.time%2.6}
    return
  }
  if(m.station){
    const alert=w.labAlarm>w.time,task=m.station
    const sample=!alert&&a.y===-26&&a.x===1535
    const rate=sample&&w.lab?.slow>w.time ? .08 : 1
    const phase=((sample?demoClock(w.lab,w.time):w.time)+m.sector*1.7)%24
    const tx=alert?a.x:phase>8&&phase<20?task.end:a.x
    if(Math.hypot(n.x-tx,n.z-a.z)>.29){
      n.crouch=false
      w.moveNpc(n,Math.atan2(tx-n.x,a.z-n.z),alert?3.7:1.39*rate,dt,alert?'flee':'walk')
    }else{
      n.speed=0;n.crouch=alert;n.yaw=a.y===0?0:Math.PI
      n.action=alert?'scared':task.action
      n.age=phase%2.4
    }
    return
  }
  // Staff walk along the clear middle aisle, wait at a shared landing and
  // change storeys only when the receiving floor is free and active.
  const canVisit=s&&s!=='abyss'&&s.floors.length>1&&!s.sea&&!s.existing&&s.id!=='mall'
  if(canVisit&&w.time>=m.nextVisit&&m.tripFloor==null){
    const f=s.floors.find(f=>f.y!==n.y&&Math.abs(f.y-n.y)<=10&&
      [...w.players.values()].some(p=>p.hp&&Math.abs(p.y-f.y)<2&&siteAt(p.x,p.z)===s))
    m.tripFloor=f?.y??null
    m.nextVisit=w.time+15+m.sector%9
  }
  const duty=n.uniform??n.job,cycle=(w.time+m.sector*1.37)%14
  const evacuation=s==='abyss'&&w.repairAt>w.time&&a.y===-31
  const dispatch=s==='abyss'&&a.y===-43&&(w.abyssUnlock>w.time||w.gateEnd>w.time)
  const second=cycle>=7
  let x=a.x,z=a.z+(evacuation?3:dispatch?1.7:second?1.6:-1.6)
  if(m.tripFloor!=null){
    x=s.landing.x-1.45;z=s.landing.z
    if(Math.hypot(x-n.x,z-n.z)<.6){
      const dest={x,y:m.tripFloor,z}
      if(w.free(n,dest)){
        Object.assign(n,dest,{speed:0,warpSeq:(n.warpSeq||0)+1})
        a.y=dest.y
        m.tripFloor=null
        m.nextVisit=w.time+24
      }else if(w.time>=m.nextVisit)m.tripFloor=null
      n.action='idle'
      return
    }
  }
  n.crouch=false
  if(Math.hypot(x-n.x,z-n.z)>.42){
    w.moveNpc(n,Math.atan2(x-n.x,z-n.z),evacuation?3.7:1.25,dt,evacuation?'flee':'walk')
  }else{
    n.speed=0
    n.yaw=dispatch?0:duty==='sonar'||duty==='guardPool'?Math.PI+Math.sin(cycle*.9)*.76:second?0:Math.PI
    n.age=cycle%2.35
    n.crouch=evacuation
    n.action=evacuation?'scared':dispatch?'wave':
      duty==='engineer'||duty==='port'||duty==='medic'?second?'survey':'stock':
      duty==='host'||duty==='attendant'||duty==='conductor'?second?'wave':'chat':
      duty==='security'||duty==='guardPool'?second?'survey':'warn':'survey'
  }
}
export function liftPassenger(w,p){
  if(p.vehicle||!inShaft(p.x,p.z)||p.y>1)return
  const {floor}=launchCycle(w.time,w.lab?.lift)
  if(p.y<=floor+.26&&p.vy<=0){
    p.y=floor
    p.airborne=false
    p.vy=0
  }
}
export function liftContact(w,v,prev){
  if(!inShaft(v.x,v.z))return
  const {floor,aperture}=launchCycle(w.time,w.lab?.lift)
  if(v.y<floor){v.y=floor;v.vy=0;v.grounded=true}
  const hive=v.kind==='hive',r=hive?15:4,h=hive?8.7:4
  if(Math.abs(v.x-1679)+r>aperture&&v.y+h>18.7&&v.y<19.3){
    v.y=prev.y>=19.3?19.3:18.7-h
    v.vy=0
  }
}
