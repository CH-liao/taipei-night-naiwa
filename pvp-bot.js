import {WEAPON} from './public/arsenal.js'
import {ground,airBounds,shops} from './public/map.js'
import {wetAt,limit} from './public/world-coast.js'
import {lockPoint,traceWall,vehicleContact,seatSide,nearestCar,moveBody} from './public/rules.js'
import {flies} from './public/flight-input.js'
import {craftBlocked,parkedCraft} from './public/flight.js'
import {accessAt,hasAccess} from './public/boarding-access.js'
import {carsTouch} from './public/driving.js'
import {jetStarts} from './public/summon-sites.js'
import {fighter,gunPose} from './public/gunnery.js'

const {abs,atan2,cos,sin,hypot,min,max,random,PI}=Math
const clamp=(n,lo=-1,hi=1)=>max(lo,min(hi,n))
const wrap=a=>atan2(sin(a),cos(a))
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)
const pick=a=>a[Math.floor(random()*a.length)]
export const arsenal=Object.freeze(['tank','railtank','salvo','mech','apc','gunship','hoverbike','ufo','jet','stealth','vtol','heli','military','mammoth'])
const interceptors=['gunship','hoverbike','ufo','heli']
const names=new Map([['infantry','步兵'],['ground','全能'],['vehicle','獵鷹']])
const phases=[0,2,4]
const available=p=>p?.hp&&!p.bot&&!p.arcade&&!p.attraction&&!p.waitingSpawn

function retire(w,b){
  const v=b.car
  if(!v)return
  if(b.p.transfer)w.endTransfer(b.p,true)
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
  if(abs(x)>limit-1||abs(z)>limit-1||wetAt(x,z))return
  return {x,z,y:ground(x,z),yaw:wrap(a+PI)}
}
function deploy(w,p,t){
  const start=random()*PI*2
  let fallback
  for(let j=0;j<24;j++){
    const q=nearby(t,start+j*2.4,j<12?28+j%3*6:46+j%4*7)
    if(!q||!w.openSpawn(p,q))continue
    fallback??=q
    if(visible({...q,y:q.y+1.45},lockPoint(t))){fallback=q;break}
  }
  if(!fallback)return false
  Object.assign(p,fallback,{protect:1})
  return true
}
export function botAction(w,p,mode){
  if(p.bot||p.attraction||p.arcade)return
  if(!names.has(mode)||w.recovery)return
  const phase=phases.find(n=>![...w.bots.values()].some(b=>b.phase===n))
  if(phase===undefined||w.players.size>=8)return w.notice(p.id,'陪練或房間人數已滿')
  const id='bot-'+w.nextId++
  const actor=w.add(id,'[BOT] '+names.get(mode)+(phase/2+1))
  actor.bot=mode
  w.markGuestKit(actor)
  const b={p:actor,host:p.id,phase,yaw:actor.yaw,pitch:0,nextRide:0,side:1,
    turnAt:0,pause:w.time+.65,seed:random()*6,respawn:false}
  w.bots.set(id,b)
  spawnAt(w,b,p)
}

// Place a new pilot beside an available aircraft before their first
// snapshot. A living bot never warps to the runway or into a seat.
function spawnAt(w,b,t){
  const p=b.p
  b.route=null
  b.watch=null
  if(b.car){
    const q=door(b.car)
    if(w.free(p,q)){Object.assign(p,q);return}
  }else if(p.bot==='vehicle'){
    b.choice=b.retryKind||pick(arsenal)
    if(fighter(b.choice)){
      if(mount(w,b,t,b.choice,true))return
      b.choice=b.retryKind=null
    }
  }
  if(!deploy(w,p,t)){
    remove(w,b)
    w.notice(t.id,'附近沒有安全的陪練位置，請移到開闊陸地再試')
    return false
  }
  b.yaw=p.yaw
}

function offset(kind){
  const {outer,landing}=hasAccess(kind)?accessAt(kind,0,seatSide(kind,0),0):{outer:1.18,landing:0}
  // Gunship weapon pylons extend beyond the cabin ladder.
  const reach=kind==='gunship'?2.95:kind==='stealth'?2.3:outer+.24
  return {side:seatSide(kind,0)*reach,front:landing}
}
function door(v){
  const {side,front}=offset(v.kind),c=cos(v.yaw),s=sin(v.yaw)
  return {x:v.x+side*c+front*s,z:v.z-side*s+front*c,y:v.y,yaw:v.yaw}
}
const onStrip=p=>jetStarts.some(r=>abs(r.z-p.z)<=7&&p.x>r.from+12&&p.x<r.to-150)
function mount(w,b,t,kind,runway=false){
  const p=b.p,air=flies(kind),bodies=w.vehicles.concat(w.craft)
  const start=atan2(t.x-p.x,t.z-p.z),lane=Math.floor(random()*jetStarts.length)
  const {side,front}=offset(kind)
  for(let i=0;i<6;i++){
    const yaw=fighter(kind)?PI/2:wrap(start+i*2.4),c=cos(yaw),s=sin(yaw)
    const q=runway?{...jetStarts[(lane+i)%jetStarts.length],y:0}:
      {x:p.x-side*c-front*s,z:p.z+side*s-front*c,y:p.y,yaw}
    if(wetAt(q.x,q.z)||abs(q.y-ground(q.x,q.z,q.y))>.28)continue
    const v=air?parkedCraft({...q,kind},w.nextId++):w.loanVehicle(kind,q)
    if(!v||(air?craftBlocked(v,bodies,w.poles):bodies.some(a=>carsTouch(v,a))))continue
    const at=runway?door(v):p
    if(!w.free(p,at)||vehicleContact(v,at,.38)||!nearestCar(at,air?[]:[v],air?[v]:[],w.players))continue
    if([...w.players.values(),...w.npcs].some(a=>a!==p&&a.hp&&!a.vehicle&&abs(a.y-v.y)<3&&distance(a,v)<12&&vehicleContact(v,a,.6)))continue
    v.owner=p.id
    v.practice=true
    ;(air?w.craft:w.vehicles).push(v)
    if(runway)Object.assign(p,at)
    b.car=v
    b.lastKind=kind
    b.choice=b.retryKind=null
    b.pause=w.time+.65
    b.sweep=b.primary=0
    b.route=null
    return true
  }
  b.nextRide=w.time+.6
  return false
}

const walk=(p,q)=>({x:q.x-p.x,z:q.z-p.z,sprint:distance(p,q)>4})

// Bounded local search, only after a blocked approach. Follow the path
// with ordinary movement inputs, never set the actor's position.
function escapePath(w,p,goal){
  const nodes=[{x:p.x,z:p.z,prev:null}],seen=new Set([0])
  let best=nodes[0],cost=distance(best,goal)
  for(let i=0;i<nodes.length&&i<320;i++){
    const a=nodes[i]
    for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){
      const x=a.x+dx,z=a.z+dz,key=Math.round(x-p.x)*1024+Math.round(z-p.z)
      if(seen.has(key))continue
      seen.add(key)
      const q={x,z,y:p.y,prev:a}
      if(!moveBody(q,0,0,.52,1.78,w.poles))continue
      nodes.push(q)
      const score=distance(q,goal)
      if(score<cost){cost=score;best=q}
      if(cost<.8)break
    }
    if(cost<.8)break
  }
  const path=[]
  for(let a=best;a.prev;a=a.prev)path.push(a)
  return path
}

function detour(w,b,t,covered){
  const p=b.p
  const shop=shops.find(s=>s.type==='garage'?abs(p.x-s.x)<13&&p.z>s.z-7.5&&p.z<s.z+16.5:
    abs(p.x-s.x)<5&&p.z>s.z-5.5&&p.z<s.z+5)
  if(!shop&&!covered&&!b.route?.length){b.watch=null;return}
  if(!b.watch||distance(b.watch,p)>1.6)b.watch={x:p.x,z:p.z,time:w.time}
  const stuck=w.time-b.watch.time>1.25
  if((shop&&!b.route?.length||stuck)&&w.time>=(b.repath??0)){
    const goal=shop?{x:shop.x,z:shop.z+(shop.type==='garage'?17:5.5)}:t
    b.route=escapePath(w,p,goal)
    b.repath=w.time+1.6
    b.watch=null
    if(!b.route.length)b.side=-b.side
  }
  while(b.route?.length&&distance(b.route.at(-1),p)<.72)b.route.pop()
  if(b.route?.length)return walk(p,b.route.at(-1))
}

function onFoot(w,b,t,d,covered){
  const p=b.p
  const weapon=t.vehicle&&p.bot!=='infantry'?d<14?WEAPON.GATLING:WEAPON.ROCKET:
    d<12?WEAPON.TACTICAL_SMG:d<24?WEAPON.GATLING:d<68?WEAPON.RIFLE:WEAPON.MARKSMAN
  if(!p.reload&&p.weapon!==weapon)w.act(p.id,'equip',weapon)
  if(!p.inventory[p.weapon]?.ammo&&!p.reload)w.act(p.id,'reload')
  if(p.hit&&random()<.32)w.act(p.id,'dodge')
  const path=detour(w,b,t,covered)
  if(path)return path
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
    coax=aim=k==='hoverbike'&&!!t.vehicle
  }else{
    heading+=b.side*(covered?1.1:clamp((75-d)/20,0,2))
    z=d<27?-.5:d>65||covered?1:.5
    // Reverse out of a blocked street before steering around the corner.
    if(abs(v.speed)>1.1||!covered)b.blockedAt=null
    else if((b.blockedAt??=w.time)+1.4<w.time){
      b.reverseUntil=w.time+1.1
      b.blockedAt=null
      b.side=-b.side
    }
    if(w.time<b.reverseUntil){z=-1;heading=v.yaw+b.side*.82}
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
  if(!t){b.sight=null;return}
  if(b.respawn){
    if(spawnAt(w,b,t)===false)return
    b.respawn=false;b.pause=w.time+.8
  }
  if(w.time>=b.turnAt){b.side=-b.side;b.turnAt=w.time+1.8+random()*2}
  const target=t.vehicle&&(w.vehicles.find(a=>a.id===t.vehicle)??w.craft.find(a=>a.id===t.vehicle))
  const hunt=p.bot==='vehicle',mounted=b.car&&p.vehicle===b.car.id
  if(!mounted)b.sight=null
  const needRide=hunt||p.bot==='ground'&&!!target
  if(!mounted&&needRide&&w.time>=b.nextRide&&!p.airborne&&!p.swimming&&!p._.dodge&&!p.bail){
    if(!b.car){
      const pool=!hunt&&flies(target.kind)?interceptors:arsenal
      const kind=b.choice??b.retryKind??pick(pool.filter(k=>k!==b.lastKind&&(!fighter(k)||onStrip(p))))
      if(!mount(w,b,t,kind))b.choice=null
    }
    if(b.car&&!b.car.roll&&!b.car.sinking){
      const v=b.car
      if(nearestCar(p,w.vehicles,w.craft,w.players)===v){
        w.act(p.id,'enter')
        if(p.transfer)return
      }
      const q=door(v)
      if(distance(p,q)>.65){
        b.control=detour(w,b,q,true)??walk(p,q)
        b.bearing=atan2(q.x-p.x,q.z-p.z);b.tilt=0;b.canShoot=false;b.error=0
        return
      }
    }
  }
  const v=mounted?b.car:null
  if(!v&&hunt){
    // No handheld weapons during a vehicle-only round, even on cooldown.
    b.control=detour(w,b,t,true)??walk(p,t)
    b.bearing=atan2(t.x-p.x,t.z-p.z);b.tilt=0;b.canShoot=false;b.error=0
    return
  }
  if(v&&!needRide){
    // Brake or land before requesting the same safe exit as a human.
    const air=flies(v.kind)
    if((!air||v.grounded)&&hypot(v.speed,v.lateral)<1.5&&!p._.lock){
      w.act(p.id,'enter')
      if(p.transfer)return
    }
    b.bearing=p.yaw;b.tilt=0;b.error=0
    b.sight=null
    b.control={brake:true,flight:air,crouch:air&&!v.grounded,rotorStart:air}
    b.canShoot=false
    return
  }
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
  // Allow time to acquire a new target or recover sight after cover.
  // Driving and flight controls remain responsive throughout.
  const sight=v&&b.canShoot?t.id:null
  if(sight&&b.sight!==sight)b.pause=max(b.pause,w.time+.4)
  b.sight=sight
  if(!v)b.error=clamp(.48/max(8,d),.009,.038)
  else if(fighter(v.kind))b.error=clamp(1/max(8,d),.017,.048)
  else b.error=clamp(.68/max(8,d),.012,.046)
}

export function stepBots(w,dt){
  if(!w.bots.size)return
  w.botTick=(w.botTick+1)%6
  for(const b of w.bots.values()){
    const p=b.p
    if(b.car?.destroyed||b.car?.hp===0){
      if(!p.hp)b.retryKind=b.car.kind
      retire(w,b)
    }
    if(!p.hp){b.respawn=true;b.control=null;continue}
    if(p.transfer){b.sight=null;b.control=null;b.yaw=p.yaw;b.pitch=0;continue}
    if(b.phase===w.botTick){
      decide(w,b)
    }
    const i=b.control
    if(!i){
      // Keep flying between a kill and the next target's respawn.
      const v=p.vehicle&&b.car
      w.input(p.id,v&&flies(v.kind)?{flight:true,z:1,rotorStart:true,jump:v.y<95,x:.75}: {})
      continue
    }
    const t=w.time+b.seed,dy=wrap(b.bearing-b.yaw)
    const pan=(p.vehicle?2.5:3.2)*dt,tilt=(p.vehicle?1.9:2.4)*dt
    b.yaw=wrap(b.yaw+clamp(dy,-pan,pan))
    b.pitch+=clamp(b.tilt-b.pitch,-tilt,tilt)
    const yaw=b.yaw+b.error*sin(t*7.4),pitch=b.pitch+b.error*.74*cos(t*9.2)
    const ready=!i.aim||!p.vehicle||b.car.lock>=1
    const burst=p.vehicle&&fighter(p.kind)?t%2.4<1.4:t%2.3<1.53
    const fire=ready&&b.canShoot&&w.time>b.pause&&abs(dy)<.09&&abs(b.tilt-b.pitch)<.07&&burst
    w.input(p.id,{...i,yaw,pitch,fire})
  }
}
