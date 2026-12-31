import {traceWall,roadSpecs,marine} from './rules.js'
import {blockedByWall,carsTouch} from './driving.js'
import {articulation} from './powertrain.js'

export const crewTitles=Object.freeze({
  cabDriver:'計程車司機',busDriver:'公車司機',firefighter:'消防員',medic:'救護人員',
  engineer:'工程人員',pilot:'飛行員',sailor:'船員',garageClerk:'車行店員'
})

const station={x:76,z:-490,y:0}
const platform=[{x:75,z:-487.2},{x:78.7,z:-487.2},{x:78.7,z:-486.7},{x:75,z:-486.7}]
const loop=[{x:3,z:-573},{x:189,z:-573},{x:189,z:-483},{x:3,z:-483}]
const {hypot,abs,atan2,max}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)

// Jobs are permanent on the room's ordinary physical actors. Keep an
// airport marshal and dock worker on duty alongside each new specialist.
function assign(world,n){
  if(n.garageShop){n.job='garageClerk';return}
  if(n.role==='driver'&&n.kind==='taxi'){n.job='cabDriver';return}
  if(n.role!=='ped'||!n._.district)return
  const district=n._.district
  const peers=world.npcs.filter(a=>a.role==='ped'&&a._.homePath===n._.homePath)
  const second=peers.indexOf(n)===1
  if(district==='airport'&&second&&n.job==='airport')n.job='pilot'
  if(district==='port'&&second&&n.job==='port')n.job='sailor'
  if(district==='industry'&&n.job==='port')n.job=second?'engineer':'firefighter'
  if(district==='station'&&n.job==='commuter'&&second)n.job='medic'
}

// The existing station canopy is on the north curb. The bus crosses the
// underpass on the deck and turns at full-width intersections to its east
// and west. Use the same traffic solver, seats and revival as local cars.
export function installCrew(world,npc,car,atPath){
  const press=pressRoutes(world,npc,car,atPath)
  let bus,driver,check=0,headcount=0
  const riders=[]
  const known=new WeakSet()
  function sync(){
    if(headcount===world.npcs.length)return
    headcount=world.npcs.length
    for(const n of world.npcs)if(!known.has(n)){known.add(n);assign(world,n)}
  }
  sync()
  return function update(){
    sync()
    if(check>world.time)return
    check=world.time+.45
    const near=(o,r)=>{
      for(const a of world.players.values())if(distance(o,a)<r)return true
      return false
    }
    press(near)
    if(!bus){
      if(!near(station,163))return
      const pos=atPath(loop,.58)
      pos.y=0
      const candidate={...pos,kind:'bus'}
      if(blockedByWall(pos,roadSpecs.bus)||world.poleContact(candidate,true)||
         world.vehicles.some(a=>carsTouch(candidate,a))||world.craft.some(a=>carsTouch(candidate,a))||
         [...world.players.values(),...world.npcs].some(n=>n.hp&&!n.vehicle&&distance(n,pos)<6.3))return
      bus=car('bus',pos,loop)
      bus.id='vStation'
      driver=npc('driver',pos,loop)
      driver.id='nStation'
      driver.job='busDriver'
      world.board(driver,bus,0,true)
    }
    if(riders.length<2&&near(station,155)){
      const wait={...atPath(platform,riders.length?.384:.134),y:0}
      if(world.free({},wait,null,.55)){
        const rider=npc('ped',wait,platform)
        rider.id=riders.length?'nShuttle2':'nShuttle'
        rider.job='commuter'
        rider.variant=(riders.length?36:12)+rider.variant%12
        rider._.platform=bus
        riders.push(rider)
      }
    }
    const awake=near(station,220)||near(bus,225)||near(driver,225)||!bus.hp||!driver.hp||
      driver.hit||driver._.fear||bus._.owner||bus.seats.some(id=>world.players.has(id))
    driver._.asleep=bus._.asleep=!awake
    for(const rider of riders)rider._.asleep=!(awake||near(rider,220)||!rider.hp||rider.hit||rider._.fear||
      rider.vehicle&&rider.vehicle!==bus.id)
  }
}

function visible(n,v){
  return traceWall({x:n.x,y:n.y+1.09,z:n.z},{x:v.x-n.x,y:v.y-n.y,z:v.z-n.z})>.995
}
function exchange(world,v){
  for(let i=1;i<v.seats.length;i++){
    const n=world.find(v.seats[i])
    if(!n?.role||n._.shuttle!==v.id)continue
    const to=world.exitSpot(n,v)
    if(!to||to.z>=v.z||!world.leave(n,to))continue
    // Returning commuters follow the platform after alighting. The
    // normal emergency exit fallback leads to the nearest downtown walk.
    if(n._.homePath){
      n._.path=n._.homePath
      n._.next=n._.path.reduce((best,p,j)=>distance(p,n)<distance(n._.path[best],n)?j:best,0)
    }
    n._.shuttle=undefined
    n._.transfer=world.time+10
  }
  // Platform commuters board first. Leave one standing place for a player
  // when the other pedestrians already have their own walking itineraries.
  let riders=0
  for(const platform of [true,false])for(const n of world.npcs){
    if(riders===3)return
    if((n._.platform===v)!==platform||(!platform&&n._.trip&&riders>=2))continue
    if(n.role!=='ped'||!n.hp||n.vehicle||n._.asleep||n._.fear||n.hit||n._.crossing||
       n._.transfer>world.time||n.z>v.z||distance(n,station)>5.4||!visible(n,v))continue
    const seat=roadSpecs.bus.seatOffsets.findIndex(([x],i)=>x<0&&v.seats[i]===null)
    if(seat<1)return
    world.board(n,v,seat)
    if(n.vehicle===v.id){
      n._.shuttle=v.id
      riders++
    }
  }
}

export function busStop(v,driver,time,dt,world){
  if(driver.job!=='busDriver')return false
  const m=v._
  if(driver._.fear||m.detour||m.backing||m.crash){
    m.layover=m.depart=0
    m.exchanged=false
    v.mode=0
    articulation(v,dt)
    return false
  }
  if(time<m.depart||v.x<73||v.x>87||abs(v.z+483)>2.4||Math.sin(v.yaw)>-.94){
    if(v.deploy||v.mode){v.mode=0;articulation(v,dt)}
    m.layover=0
    m.exchanged=false
    return false
  }
  // Brake within the existing solver's safety envelope, never accelerate
  // toward an occupied curb and keep both doors closed until stationary.
  if(!m.layover){
    if(v.x>80+v.speed*v.speed/14&&v.x>80.08)return false
    v.speed=max(0,v.speed-7*dt)
    if(world&&v.speed>0){
      const limit=world.trafficSpeed(v,driver,roadSpecs.bus.speed,dt,false)
      if(limit<v.speed){v.speed=limit;return true}
    }
    if(!v.speed)m.layover=time+4.1
  }
  if(m.layover&&time>=m.layover){
    m.depart=time+15
    m.layover=0
    m.exchanged=false
    v.mode=0
    articulation(v,dt)
    return false
  }
  if(m.layover){
    v.mode=+(time<m.layover-.72)
    articulation(v,dt)
    if(world&&v.deploy===1&&!m.exchanged&&time>m.layover-3.37){
      m.exchanged=true
      exchange(world,v)
    }
  }
  m.reason='station'
  return true
}

const assignment={
  firefighter:['firetruck','warn','signal'],
  medic:['ambulance','check','triage'],
  engineer:['excavator','stock','inspect'],
  pilot:['air','wave','preflight'],
  sailor:['water','point','dock']
}
export function crewTask(world,n,action){
  if(n._.platform&&!n.vehicle&&n.hp&&!n._.fear){
    const bus=n._.platform
    if(bus.hp&&distance(n,bus)<16&&Math.sin(bus.yaw)<-.86&&bus.x>n.x){
      n.intent='hail'
      n.yaw=atan2(bus.x-n.x,bus.z-n.z)
      action(n,bus.mode?'idle':'wave')
      return true
    }
  }
  if(!Object.hasOwn(assignment,n.job)||n.vehicle||n._.crossing||n._.fear||!n.hp)return false
  const [duty,pose,intent]=assignment[n.job]
  const aviation=duty==='air',sea=duty==='water',craft=aviation||sea
  let target,dist=craft?19:12
  for(const v of craft?world.craft:world.vehicles){
    if(v._.asleep||!v.hp||abs(v.y-n.y)>3)continue
    if(craft?marine(v.kind)!==sea:v.kind!==duty)continue
    const d=distance(n,v)
    if(d>=dist||!visible(n,v))continue
    target=v
    dist=d
  }
  if(!target)return false
  if(dist<7&&abs(target.speed)>4){world.alarm(n,target);return true}
  if(n.intent!==intent)n._.taskUntil=world.time+3.8
  if(n._.taskUntil<world.time){
    n._.restUntil=world.time+6
    n.intent=''
    return false
  }
  if(n._.restUntil>world.time)return false
  n.yaw=atan2(target.x-n.x,target.z-n.z)
  n.intent=intent
  action(n,pose)
  return true
}

// Two street crews share the long van chassis and traffic solver.
// The stationary plaza vehicle remains a separate scenery prop.
function pressRoutes(world,npc,car,atPath){
  const crews=[],district={x:146,z:-480}
  const loops=[
    [[3,-573],[189,-573],[189,-485.65],[3,-485.65]],
    [[3,-474.55],[285,-474.55],[285,-387],[3,-387]]
  ].map(route=>route.map(([x,z])=>({x,z})))
  return near=>{
    const active=near(district,204)
    for(const [i,path] of loops.entries()){
      if(!crews[i]){
        if(!active)continue
        const pos=atPath(path,i ? .101 : .525)
        pos.y=0
        const body={...pos,kind:'armored'}
        if(blockedByWall(body,roadSpecs.armored)||world.poleContact(body,true)||
          world.vehicles.some(v=>carsTouch(body,v))||world.craft.some(v=>carsTouch(body,v))||
          [...world.players.values(),...world.npcs].some(n=>n.hp&&!n.vehicle&&distance(n,pos)<4))continue
        const van=car(body.kind,pos,path),driver=npc('driver',pos,path)
        van.id='vPress'+(i+1)
        driver.job='pressDriver'
        world.board(driver,van,0,true)
        crews[i]={van,driver}
      }
      const {van,driver}=crews[i]
      const cruising=van.seats[0]===driver.id
      van._.asleep=driver._.asleep=!!(cruising&&van.hp&&driver.hp&&!active&&!driver.hit&&!driver._.fear&&
        !van._.owner&&!van.seats[1]&&!near(van,210))
    }
  }
}
