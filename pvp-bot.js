import {WEAPON} from './public/arsenal.js'
import {ground,airBounds} from './public/map.js'
import {wetAt} from './public/world-coast.js'
import {lockPoint,traceWall,vehicleContact} from './public/rules.js'
import {flies} from './public/flight-input.js'
import {craftBlocked,parkedCraft} from './public/flight.js'
import {carsTouch} from './public/driving.js'
import {jetStarts} from './public/summon-sites.js'
import {fighter,gunPose} from './public/gunnery.js'

const {abs,atan2,cos,sin,hypot,min,max,random,PI}=Math
const clamp=(n,lo=-1,hi=1)=>max(lo,min(hi,n))
const wrap=a=>atan2(sin(a),cos(a))
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)
const pick=a=>a[Math.floor(random()*a.length)]
const counters=['tank','railtank','salvo','mech']
export const arsenal=Object.freeze([...counters,'apc','gunship','hoverbike','ufo','jet','stealth','vtol','heli','military','mammoth'])
const phases=[0,2,4]
const available=p=>p?.hp&&!p.bot&&!p.arcade&&!p.attraction&&!p.waitingSpawn

function retire(w,b){
  const v=b.car
  if(!v)return
  if(b.p.vehicle===v.id)w.leave(b.p,null,true)
  const list=flies(v.kind)?w.craft:w.vehicles
  const index=list.indexOf(v)
  if(index!==-1)list.splice(index,1)
  b.car=null
  b.nextRide=w.time+2.4
}
function remove(w,b){
  const id=b.p.id
  retire(w,b)
  w.bots.delete(id)
  w.disconnect(id)
  w.projectiles=w.projectiles.filter(g=>g.by!==id&&g._?.owner!==b.p)
  for(const p of w.players.values())p._.taken?.delete(b.p)
}
export function yieldBotSeat(w){
  if(w.players.size>=8&&w.bots.size)remove(w,w.bots.values().next().value)
}
export function clearBots(w){
  for(const b of w.bots.values())remove(w,b)
}
function visible(o,t){
  return traceWall(o,{x:t.x-o.x,y:t.y-o.y,z:t.z-o.z})>=1
}
function nearby(target,a,r){
  const x=target.x+r*sin(a),z=target.z+r*cos(a)
  if(abs(x)>1480||abs(z)>1480||wetAt(x,z))return
  return {x,z,y:ground(x,z),yaw:wrap(a+PI)}
}
function deploy(w,p,t){
  const start=random()*PI*2
  let fallback
  for(let j=0;j<12;j++){
    const q=nearby(t,start+j*2.4,28+j%3*6)
    if(!q||!w.openSpawn(p,q))continue
    fallback??=q
    if(visible({...q,y:q.y+1.45},lockPoint(t))){fallback=q;break}
  }
  if(fallback)Object.assign(p,fallback,{protect:1})
}
export function botAction(w,p,mode){
  if(p.bot||p.attraction||p.arcade)return
  if(mode!=='ground'&&mode!=='vehicle'||w.recovery)return
  const phase=phases.find(n=>![...w.bots.values()].some(b=>b.phase===n))
  if(phase===undefined||w.players.size>=8)return w.notice(p.id,'陪練或房間人數已滿')
  const id='bot-'+w.nextId++
  const actor=w.add(id,'[BOT] '+(mode==='ground'?'突擊':'獵鷹')+(phase/2+1))
  actor.bot=mode
  w.markGuestKit(actor)
  deploy(w,actor,p)
  w.bots.set(id,{p:actor,host:p.id,phase,yaw:actor.yaw,pitch:0,nextRide:0,side:1,
    turnAt:0,pause:w.time+.65,seed:random()*6,respawn:false})
}

// A fixed number of candidate bays, never a road graph search. No garage,
// rental, profile, socket or room membership is created for a practice pilot.
function mount(w,b,t,kind){
  const air=flies(kind),runway=fighter(kind),bodies=w.vehicles.concat(w.craft)
  const start=atan2(b.p.x-t.x,b.p.z-t.z),lane=Math.floor(random()*jetStarts.length)
  for(let i=0;i<6;i++){
    const q=runway?{...jetStarts[(lane+i)%jetStarts.length],y:0}:nearby(t,start+i*2.4,44+i*3)
    if(!q||!w.free(b.p,q,null,1.1))continue
    const v=air?parkedCraft({...q,kind},w.nextId++):w.loanVehicle(kind,q)
    if(!v||(air?craftBlocked(v,bodies,w.poles):bodies.some(a=>carsTouch(v,a))))continue
    if([...w.players.values(),...w.npcs].some(a=>a!==b.p&&a.hp&&!a.vehicle&&abs(a.y-v.y)<3&&distance(a,v)<12&&vehicleContact(v,a,.6)))continue
    v.owner=b.p.id
    v.practice=true
    const list=air?w.craft:w.vehicles
    list.push(v)
    w.board(b.p,v,0,true)
    if(b.p.vehicle!==v.id){list.pop();continue}
    b.car=v
    b.lastKind=kind
    b.pause=w.time+.65
    b.sweep=0
    b.primary=0
    return
  }
  b.nextRide=w.time+.4
}

function onFoot(w,b,t,d,covered){
  const p=b.p
  const weapon=t.vehicle?d<14?WEAPON.GATLING:WEAPON.ROCKET:
    d<12?WEAPON.TACTICAL_SMG:d<24?WEAPON.GATLING:d<68?WEAPON.RIFLE:WEAPON.MARKSMAN
  if(!p.reload&&p.weapon!==weapon)w.act(p.id,'equip',weapon)
  if(!p.inventory[p.weapon]?.ammo&&!p.reload)w.act(p.id,'reload')
  if(p.hit&&random()<.32)w.act(p.id,'dodge')
  const a=atan2(t.x-p.x,t.z-p.z),approach=covered||d>35?1:d<10?-.7:0
  const strafe=b.side*(covered?1:d>50?.25:.72)
  return {x:sin(a)*approach+cos(a)*strafe,z:cos(a)*approach-sin(a)*strafe,
    aim:!covered,sprint:covered||d>75,jump:covered&&random()<.15}
}
function drive(w,b,t,d,covered){
  const v=b.car,k=v.kind,air=flies(k),jet=fighter(k)
  const bearing=atan2(t.x-v.x,t.z-v.z),height=v.y-ground(v.x,v.z,v.y)
  let heading=bearing,coax=false,aim=false,z=1,jump=false,crouch=false
  if(b.p.threat===2&&!b.p.jamCooldown)w.act(b.p.id,'jam')
  if(jet){
    const edge=min(v.x-airBounds.minX,airBounds.maxX-v.x,v.z-airBounds.minZ,airBounds.maxZ-v.z)
    if(d<65||edge<235)b.sweep=w.time+3
    const climb=b.sweep>w.time||d>300||covered
    const altitude=max(t.y+35,climb?106:42)
    jump=v.grounded||v.y<altitude-4
    crouch=!v.grounded&&v.y>altitude+8&&height>38
    if(v.grounded||height<14)heading=v.yaw
    else if(edge<235)heading=atan2(-v.x,-v.z)
    else if(b.sweep>w.time)heading=v.yaw
    coax=aim=!!t.vehicle&&d>105&&w.time%7<4
  }else if(air){
    const altitude=max(26,t.y+24)
    jump=height<18||v.y<altitude-3
    crouch=height>28&&v.y>altitude+5
    heading+=b.side*clamp((86-d)/30,0,1.6)
    z=v.grounded?1:d>75?.9:.34
    aim=k==='hoverbike'&&!!t.vehicle
  }else{
    heading+=b.side*(covered?1.1:clamp((75-d)/20,0,2))
    z=d<27?-.5:d>65||covered?1:.5
    if(k==='tank'||k==='railtank'){
      if(!v.coax&&v.gunWait>.1)b.primary=w.time+v.gunWait
      coax=b.primary>w.time+.08
    }
  }
  const turn=wrap(heading-v.yaw)
  return {x:clamp(-turn*1.7),z,flight:air,rotorStart:air,jump,crouch,coax,aim}
}
function decide(w,b){
  const p=b.p
  let t=w.players.get(b.host)
  if(!available(t)){
    t=null
    for(const a of w.players.values())if(available(a)&&(!t||distance(a,p)<distance(t,p)))t=a
  }
  b.control=null
  if(!t)return
  if(b.respawn){deploy(w,p,t);b.respawn=false;b.pause=w.time+.8}
  if(w.time>=b.turnAt){b.side=-b.side;b.turnAt=w.time+1.8+random()*2}
  const hunt=p.bot==='vehicle'
  if(t.vehicle)b.counterUntil=w.time+3
  if(b.car&&!hunt&&!t.vehicle&&w.time>=b.counterUntil)retire(w,b)
  if(!b.car&&(hunt||t.vehicle)&&w.time>=b.nextRide){
    const pool=hunt?arsenal:counters
    mount(w,b,t,pick(pool.filter(k=>k!==b.lastKind)))
  }
  const v=b.car
  const target=t.vehicle&&(w.vehicles.find(a=>a.id===t.vehicle)??w.craft.find(a=>a.id===t.vehicle))
  const point=lockPoint(target||t)
  const o=v?gunPose(v).pivot:{x:p.x,y:p.y+1.47,z:p.z}
  const d=distance(o,point),covered=!visible(o,point)
  const lead=target?min(.55,d/190)*(.65+random()*.5):0
  const dx=point.x-o.x+(target?sin(target.yaw)*target.speed*lead:0)
  const dz=point.z-o.z+(target?cos(target.yaw)*target.speed*lead:0)
  b.control=v?drive(w,b,t,d,covered):onFoot(w,b,t,d,covered)
  b.bearing=atan2(dx,dz)
  b.tilt=atan2(point.y-o.y+(target?.vy||0)*lead,hypot(dx,dz))
  b.canShoot=!covered&&(!v||!fighter(v.kind)||!v.grounded&&abs(wrap(b.bearing-v.yaw))<.76)
  b.error=clamp(.48/max(8,d),.009,.038)
}

export function stepBots(w,dt){
  if(!w.bots.size)return
  w.botTick=(w.botTick+1)%6
  for(const b of w.bots.values()){
    const p=b.p
    if(!p.hp){if(b.car)retire(w,b);b.respawn=true;b.control=null;continue}
    if(b.phase===w.botTick){
      if(b.car&&(!b.car.hp||b.car.roll||b.car.sinking||p.vehicle!==b.car.id))retire(w,b)
      decide(w,b)
    }
    const i=b.control
    if(!i){
      // Keep flying between a kill and the next target's respawn.
      const v=b.car
      w.input(p.id,v&&flies(v.kind)?{flight:true,z:1,rotorStart:true,jump:v.y<95,x:.75}: {})
      continue
    }
    const t=w.time+b.seed,dy=wrap(b.bearing-b.yaw)
    b.yaw=wrap(b.yaw+clamp(dy,-3.2*dt,3.2*dt))
    b.pitch+=clamp(b.tilt-b.pitch,-2.4*dt,2.4*dt)
    const yaw=b.yaw+b.error*sin(t*7.4),pitch=b.pitch+b.error*.74*cos(t*9.2)
    const ready=!i.aim||!b.car||b.car.lock>=1
    const fire=ready&&b.canShoot&&w.time>b.pause&&abs(dy)<.09&&abs(b.tilt-b.pitch)<.07&&t%2.3<1.53
    w.input(p.id,{...i,yaw,pitch,fire})
  }
}
