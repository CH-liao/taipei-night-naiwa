import {decor} from './public/world-regions.js'
import {booths,marketOpen,onDuty} from './public/market-sites.js'
import {ground} from './public/map.js'
import {traceWall} from './public/rules.js'
import {isSniper,weapons} from './public/arsenal.js'
import {addRounds,roundStep} from './neighbourhood-life.js'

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
circuit('cinema','friends',2,-636,19,-634.3,23,'meet','wait')
circuit('cinema','browse',3,-632,19.6,-618,24.5,'browse','wait')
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
  for(const [side,offset] of main?[[-1,22],[1,30],[-1,14]]:[[1,30]]){
    const z=a.z-offset,x=a.x
    const booth=booths.find(b=>b.x===x+side*11&&b.z===z)
    const {x:line}=booth.customer
    trip('market','stall',4,[[line,z],[line,z],[line-side*1.48,z],[line-side*2.96,z],
      [line,z+2.22],[x+side*2.55,z+2.22],[x+side*2.55,z-2.72]])
    itineraries.at(-1).booth=booth
  }
}

// Secondary streets use short, individually surveyed pavements, including
// the far edges of the city. Alternate private errands and pairs of neighbours.
for(const [tag,streets] of Object.entries({
  cinema:[[-659,47,-656.9,58],[-970,118,-968,128],[-815,208,-805,210],[-591,242,-589,252]],
  home:[[344,733,346,742],[-747,346,-745,356],[411,899,421,901],[61,948,71,950],[45,772,55,774],
    [244,584,246,594],[458,636,468,638],[566,737,568,747]],
  hills:[[-795,-725,-793,-719],[-735,-884,-733,-874],[-934,-664,-932,-654],[-948,-946,-946,-936]],
  // Pass inside the two visible lookout sign posts at (938/946,912).
  mountain:[[939,905,941,917],[698,749,700,759],[850,693,852,703],[889,899,891,909]],
  office:[[914,-37,916,-27],[430,-72,432,-62],[428,-523,430,-513],[780,-457,782,-447],[854,-612,856,-602]],
  station:[[176,-720,178,-710],[28,-926,30,-916]],
  park:[[-328,-146,-326,-136],[-300,-270,-298,-260],[-230,-534,-228,-524],[-272,316,-270,326],[-246,224,-244,236]],
  industry:[[913,457,915,467],[914,202,916,212],[787,376,789,386],[517,209,527,211]],
  port:[[-228,660,-226,670],[-226,590,-224,600],[-391,777,-389,787],[-540,655,-538,665]]
})){
  streets.forEach(([x,z,u,v],i)=>{
    if(tag==='industry'||tag==='port')circuit(tag,'cargo',2,x,z,u,v,'load','unload')
    else if(tag==='park')circuit(tag,'riverside',2,x,z,u,v,'watch','stretch')
    else if(i%2)circuit(tag,'errand',1,x,z,u,v,'collect','return')
    else circuit(tag,'neighbours',2,x,z,u,v,'meet',tag==='mountain'?'watch':'wait')
  })
}
for(const z of [-632,-159,228,595])circuit('express','shelter',2,-444,z,-442,z+21,'rest','wait')
circuit('airport','traveller',3,414,-702,433,-700,'hail','depart')
// Beneath A8's enclosed skybridge, between supports rather than on the ramp.
circuit('airport','traveller',2,328.7,-689,330.6,-696,'hail','depart')
// A porter brings a package to the transfer point. A second worker must
// actually meet the first before carrying that same load to its destination.
for(const [tag,x,z] of [['industry',710,249],['port',-246,752]]){
  trip(tag,'relay',2,[[x,z,'load'],[x+6.6,z,'send'],[x+7.9,z,'receive'],[x+14,z,'unload']])
}
// Append rather than interleave: existing nLife-<route>-<actor> identities survive.
addRounds(itineraries)
// Busy stalls keep their original three regulars. Every other counter
// has its own employee without inventing a second queue across the aisle.
const queued=new Set(itineraries.map(a=>a.booth))
const sites=itineraries.concat(booths.filter(b=>!queued.has(b)).map(booth=>
  ({tag:'market',work:'stall',count:1,booth,path:[booth.customer]})))
const jobs={commute:'commuter',cargo:'port',relay:'port',run:'hiker',friends:'commuter',
  traveller:'commuter',riverside:'hiker',errand:'courier'}
const span=140
const bucket=(x,z)=>Math.floor(x/span)+Math.floor(z/span)*128
const squared=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
export function streetLife(world,npc){
  const cells=new Map()
  sites.forEach((route,i)=>{
    const xs=route.path.map(p=>p.x),zs=route.path.map(p=>p.z)
    const x=(min(...xs)+max(...xs))/2,z=(min(...zs)+max(...zs))/2
    const radius=max(...route.path.map(p=>hypot(x-p.x,z-p.z)))
    const k=bucket(x,z)
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push({route,i,x,z,radius,people:[],queue:[]})
  })
  function populate(site,players){
    const {route,i,people}=site,{path,work,count}=route
    for(let j=0;j<count;j++){
      if(people[j])continue
      const vendor=work==='stall'&&!j
      let start=route.uniform?(work==='porch'?j:j*3):work==='relay'?j*3:
        ['stall','friends','neighbours','traveller'].includes(work)?j:(j+((i%2)*2))%path.length
      let pos
      // If the visitor arrives right on a stop, use the opposite end of
      // the route. Never materialise on the spot they just stepped off.
      for(let k=0;k<(route.uniform?2:1);k++){
        const at=path[start],next=(start+1)%path.length
        const spot=vendor?{...route.booth.owner}:{...at,y:ground(at.x,at.z),next,
          yaw:facing(at,route.booth?.owner??path[next])}
        if((!route.uniform||!players.some(p=>squared(p,spot)<2.4**2))&&world.free({},spot,null,.56)){
          pos=spot
          break
        }
        start=(start+2)%path.length
      }
      if(!pos)continue
      const n=npc(vendor?'vendor':'ped',pos,path)
      n.id=vendor?route.booth.id:'nLife-'+i+'-'+j
      n.job=vendor?'vendor':route.uniform??jobs[work]??'visitor'
      const uniform=vendor||n.job==='port'?0:n.job==='hiker'?24:n.job==='courier'?48:
        work==='browse'||work==='stall'||work==='kitchen'?36:12
      n.variant=uniform+(i*5+j*7)%12
      n._.district=route.tag
      const stagger=.14*((i*7+j*3)%9)
      const initial=work==='cargo'?1.65:work==='friends'||work==='neighbours'?2.07:work==='traveller'?3.5:.25
      if(vendor)n._.worksite=site
      if(!vendor||count>1)n._.trip={site,j,lap:0,release:world.time+initial+stagger,stop:start}
      if(work==='traveller'){n.carry='bag';n._.carryUntil=Infinity}
      people[j]=n
      if(work==='stall'&&!vendor)site.queue.push(n)
    }
  }
  const active=new Set()
  return players=>{
    let keep=232
    for(const p of players){
      const center=bucket(p.x,p.z)
      // Wake the whole loop before the nearest end reaches view. Previously
      // the far station exit could materialise at 59 m. Leave a packet and
      // one activation interval of headroom for sprinting / driving.
      const range=p.vehicle?max(138,112+abs(p.speed||0)*.46):isSniper(p.weapon)?236:
        max(112,(weapons[p.weapon]?.range||0)+20)
      const cellsOut=Math.ceil((range+24)/span)
      keep=max(keep,range+10)
      for(let dx=-cellsOut;dx<=cellsOut;dx++)for(let dz=-cellsOut;dz<=cellsOut;dz++){
        const sites=cells.get(center+dx+dz*128)
        if(!sites)continue
        for(const site of sites){
          if(squared(p,site)>=(range+site.radius)**2)continue
          if(site.people.length<site.route.count||site.people.includes(undefined))populate(site,players)
          active.add(site)
        }
      }
    }
    for(const site of active){
      let awake=false
      for(const n of site.people){
        if(!n)continue
        const m=n._
        const sleep=!!n.hp&&!m.fear&&!n.hit&&!m.alert&&!players.some(p=>squared(n,p)<keep*keep)
        if(sleep&&!m.asleep)m.slept=world.time
        if(!sleep&&m.asleep){
          // Continue the interrupted task. A clock jump on waking must not
          // finish a sale, empty a queue or advance everybody simultaneously.
          const pause=world.time-m.slept,trip=m.trip
          for(const key of ['release','serving','pause'])if(trip?.[key])trip[key]+=pause
          if(n.carry)m.carryUntil+=pause
        }
        m.asleep=sleep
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
export function behindCounter(w,n,dt,action){
  const site=n._.worksite,b=site.route.booth
  const scared=n._.fear>0,open=marketOpen(w.weather.hour)
  // The rear of the stall is a reserved refuge. A normal pedestrian
  // escape route would run around the booth and strand the cook outside.
  const dx=(scared?b.x-b.front*.91:b.owner.x)-n.x,dz=b.z-n.z,d=hypot(dx,dz)
  if(scared||!open){site.handoff=0;site.customer=null}
  n.carry=null
  if(scared||d>.034){
    n.intent=scared?'shelter':'return'
    turn(n,scared?b.owner.yaw+PI:b.owner.yaw,dt)
    const step=min(d,dt*(scared?3.25:1.62))
    if(d>.034&&w.walk(n,dx*step/d,dz*step/d)){
      n.speed=step/dt
      action(n,scared?'flee':'walk')
    }else action(n,scared?'scared':'idle')
    return
  }
  turn(n,b.owner.yaw,dt)
  const phase=(w.time+site.i*1.79)%8.4
  if(!open){
    n.intent='closed'
    action(n,phase<1.72?'stock':'chin')
    return
  }
  const buyer=site.handoff>w.time?site.customer:null
  const guest=buyer??site.queue.find(available)
  const trade=buyer||guest&&distance(n,guest)<2.8&&guest._.trip.serving>w.time
  n.intent=trade?'trade':phase>6.4?'greet':'work'
  if(guest)n.look=max(-.55,min(.55,-b.front*(guest.z-n.z)*.42))
  if(trade){
    const left=(buyer?site.handoff:guest._.trip.serving)-w.time
    action(n,left>1.48?'register':'trade')
    if(left<=1.48)n.carry=b.type===3?'drink':'bag'
  }else action(n,phase<1.75?'stock':phase<3.3?'register':phase<4.91?'trade':phase<6.4?'stock':'wave')
}
function market(w,n,m,dt,action){
  const {site,j}=m,{queue,people}=site,{path,booth}=site.route
  const {hour,rain}=w.weather,open=marketOpen(hour)
  const seller=people[0]
  const idx=queue.indexOf(n)
  if(!open||!available(seller)||!onDuty(booth,seller)){
    if(idx!==-1)queue.splice(idx,1)
    m.serving=0
    m.exit=6
    const standby={x:path[6].x,z:path[6].z+(j-1)*1.35}
    if(approach(w,n,standby,1.46,'wait',dt,action))action(n,j===2?'yawn':'chin')
    return
  }
  if(m.exit){
    if(!approach(w,n,path[m.exit],1.42+.33*rain,'browse',dt,action))return
    // Stop clear of the queue for a sip, or hurry past in a downpour.
    if(m.exit===5&&rain<.56&&n.carry){
      if(!m.pause)m.pause=w.time+(n.carry==='drink'?1.75:.74)
      if(w.time<m.pause){
        turn(n,facing(n,seller),dt)
        action(n,n.carry==='drink'?'belly':'tilt')
        return
      }
    }
    m.pause=0
    m.exit=m.exit===6?0:m.exit+1
    if(m.exit)return
  }
  if(idx===-1){queue.push(n);return}
  let position=0
  for(let i=0;i<idx;i++)if(available(queue[i]))position++
  if(!approach(w,n,path[position+1],1.28+j*.09,position?'queue':'shop',dt,action))return
  turn(n,facing(n,seller),dt)
  if(position||distance(n,seller)>2.8||site.handoff>w.time){
    if(site.handoff>w.time)m.serving=0
    const first=queue[idx-1]
    if(available(first)&&position&&((w.time+j+site.i)%7)<2){
      turn(n,facing(n,first),dt)
      action(n,'chat')
    }else action(n,j===1?'tilt':'chin')
    return
  }
  if(!m.serving)m.serving=w.time+1.62+j*.24+((site.i*7+m.lap)%9)*.15
  action(n,m.serving-w.time>1.48?'point':'trade')
  if(w.time>=m.serving){
    w.voice(seller,'thanks')
    n.carry=(m.lap++ +j)%2?'drink':'bag'
    n._.carryUntil=w.time+8
    m.serving=0
    m.exit=4
    queue.splice(idx,1)
  }
}

function relay(w,n,m,dt,action){
  const {site,j}=m,{path}=site.route,pal=site.people[1-j]
  const holding=n.carry==='bag'
  const transfer=j?!holding:holding
  const target=path[j?(transfer?2:3):(transfer?1:0)]
  if(!approach(w,n,target,holding?1.27:1.59,holding?'haul':'shift',dt,action)){
    m.release=0
    return
  }
  if(!transfer){
    if(!m.release)m.release=w.time+1.64+(j&&w.weather.lull?1.8:0)
    action(n,'stock')
    n.intent=target.stop
    if(w.time>=m.release){
      n.carry=j?null:'bag'
      n._.carryUntil=Infinity
      m.release=0
      if(j)m.lap++
    }
    return
  }
  const ready=available(pal)&&distance(n,pal)<2.22&&!!pal.carry!==holding
  n.intent=ready?'handoff':'wait'
  if(available(pal))turn(n,facing(n,pal),dt)
  if(!ready){
    site.exchange=0
    action(n,holding?'idle':'wave')
    return
  }
  action(n,'trade')
  if(!site.exchange)site.exchange=w.time+1.05
  if(j||w.time<site.exchange)return
  pal.carry='bag'
  pal._.carryUntil=Infinity
  n.carry=null
  site.exchange=0
  m.lap++
  w.voice(pal,'thanks')
}

const gestures={check:'point',stretch:'stretch',rest:'recover',browse:'tilt',meet:'wave',
  watch:'point',collect:'trade',return:'wave',hail:'wave',depart:'check'}
export function journey(w,n,dt,action){
  const a=n._,m=a.trip,{site,j}=m,{path,work}=site.route
  const {rush,lull,rain,hour}=w.weather
  // Rain cover is a property of the current floor. Avoid a vertical ray
  // on every tick for stationary queues, and stagger walkers' checks.
  if(rain>.27&&(!m.roofAt||w.time>=m.roofAt&&(m.roofX!==n.x||m.roofZ!==n.z||m.roofY!==n.y))){
    m.sheltered=traceWall({x:n.x,y:n.y+1.58,z:n.z},{x:0,y:1,z:0})<12
    m.roofX=n.x
    m.roofY=n.y
    m.roofZ=n.z
    m.roofAt=w.time+.21+.014*(n.variant%7)
  }
  if(work==='stall')return market(w,n,m,dt,action)
  if(work==='relay')return relay(w,n,m,dt,action)
  if(site.route.uniform)return roundStep(w,n,m,dt,action,approach,turn,facing)
  const load=work==='cargo',run=work==='run'
  const social=work==='friends'||work==='neighbours'
  const traveller=work==='traveller'
  if(traveller&&!n.carry){n.carry='bag';a.carryUntil=Infinity}
  if(m.stop!=null){
    const goal=path[m.stop]
    const pal=site.people[1-j]
    const chat=social&&available(pal)&&distance(pal,n)<2.7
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
      }else if(chat){
        const reply=(m.lap+j+Math.floor(w.time/1.4))%3
        action(n,['chat','laugh','wave'][reply])
      }else if(traveller&&rain>.42){
        n.intent=m.sheltered?'shelter':'hail'
        action(n,j?'chin':'wave')
      }else if(work==='shelter'){
        n.intent=rain>.25?'shelter':'rest'
        action(n,rain>.25?'cross':'stretch')
      }else action(n,gestures[state]??'chin')
      return
    }
    m.stop=null
  }
  const exercise=run||work==='riverside'&&hour>=5&&hour<11&&rain<.5
  const speed=exercise?2.65+.16*j-.6*rain:load?n.carry?1.07:1.46:
    work==='commute'?1.51+.9*rush+.65*rain:1.22+.41*rain+.053*j
  const intent=exercise?'jog':load?n.carry?'haul':'shift':work
  if(!approach(w,n,path[a.next],speed,intent,dt,action))return
  const index=a.next,stop=path[index].stop
  a.next=(index+1)%path.length
  if(!a.next)m.lap++
  if(!stop&&!social)return
  m.stop=index
  const delay=.23*((n.variant+m.lap*3)%5)
  const breakTime=load&&stop==='unload'&&Math.floor(hour/8)%site.route.count===j
  const hold=breakTime?6.4:load?1.86:social?2.8:traveller&&stop==='hail'?3.8+rain*4:
    work==='shelter'?2.4+rain*5:stop==='watch'?3.5:1.42
  m.release=w.time+hold+delay+1.9*lull-.52*rush
  if(social&&available(site.people[1-j])&&distance(n,site.people[1-j])<3)w.voice(n,'chat')
  if(work==='errand'){n.carry=stop==='collect'?'bag':null;a.carryUntil=w.time+17}
  if(work==='browse'&&stop==='browse'){n.carry='drink';a.carryUntil=w.time+9}
  action(n,'idle')
}
