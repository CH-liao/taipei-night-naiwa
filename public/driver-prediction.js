import {roadHeight} from './powertrain.js'
import {roadSpecs as vehicleStats,vehicleContact,craftSpecs as craftStats} from './rules.js'
import {drive,velocity,carsTouch,blockedByWall,resetDrive,impact} from './driving.js'
import {nearbyPoles,ground} from './map.js'
import {submerged} from './world-regions.js'
import {motorBounds,suspension,roadJump} from './roadside.js'
import {navigate,craftBlocked} from './flight.js'
import {stepSeconds} from './sync.js'

const {abs,min,max,hypot,ceil,sin,cos,atan2,exp}=Math
const wrap=x=>atan2(sin(x),cos(x))
const dynamics=['speed','lateral','spin','steer','accel','slip','braking','spring','bankRoad','pitchRoad','power','tyreHeat','deploy','hitch','float','lift','liftSpeed','flightPitch','dive','sway','diveRate','swayRate']
const flight=['speed','lateral','spin','steer','pitch','bank','rpm','vy','gear','energy','deploy']
const fields=v=>craftStats[v.kind]?flight:dynamics
const ignoreImpact=()=>{}
const parked={brake:true}

function copy(v){
  const car={...v,_:{}}
  for(const key of fields(v))car[key]??=0
  if(!craftStats[v.kind])car.shiftDelay??=0
  return car
}

// Same vehicle footprints, world bounds, bridge level and standing poles
// as carStep. Never write an impulse, damage or a collision event to a peer.
function poleAt(v,poles){
  const aircraft=craftStats[v.kind]
  // The small grid already covers 7 m, including the jet's 5.3 m half diagonal.
  for(const pole of nearbyPoles(v.x,v.z,0)){
    if(poles?.has(pole.id))continue
    const lamp=pole.kind==='lamp'
    if(aircraft?v.y>=pole.y+(lamp?5.6:7):abs(v.y-pole.y)>1.6)continue
    const push=vehicleContact(v,pole,lamp?.16:.2)
    if(push){
      const depth=hypot(push.x,push.z)
      return {nx:-push.x/depth,nz:-push.z/depth,depth}
    }
  }
  return false
}

function contact(v,bodies,poles,prev){
  if(v.kind!=='amphibian'&&submerged(v.x,v.z,v.y))return {stop:true}
  const wall=blockedByWall(v,vehicleStats[v.kind],prev,motorBounds)
  if(wall)return wall
  for(const other of bodies){
    if(other.id===v.id)continue
    const hit=carsTouch(v,other,prev)
    if(hit)return hit.trailer?hit:{...hit,other}
  }
  return poleAt(v,poles)
}

// As in World.carStep, separate only along the contact normal. Stopping
// all four wheels at a glancing contact leaves the car stuck on a rail
// while the server and its passengers continue along the tangent.
function separate(v,hit,bodies,poles){
  if(hit.stop||hit.depth>.7)return false
  v.x+=hit.nx*(hit.depth+.003)
  v.z+=hit.nz*(hit.depth+.003)
  return !contact(v,bodies,poles,null)
}

function advance(v,input,seconds,bodies,poles){
  while(seconds>1e-8){
    const dt=min(seconds,stepSeconds)
    seconds-=dt
    if(craftStats[v.kind]){
      navigate(v,input,dt,bodies,ignoreImpact,prev=>{
        if(v.kind==='boat'||v.y>=7||!poleAt(v,poles))return true
        Object.assign(v,prev)
        v.speed=v.lateral=v.vy=0
        return false
      })
      continue
    }
    const old={x:v.x,y:v.y,z:v.z,yaw:v.yaw}
    drive(v,v.expired||v.park||v.ignition===false?parked:input,dt)
    // Do not zero the motor's initial sub-tick acceleration at high FPS.
    if(abs(v.speed)<.03&&!v.braking&&(!input.z||input.brake))v.speed=0
    const vel=velocity(v,dt)
    const steps=max(old.yaw!==v.yaw?1:0,ceil(hypot(vel.x,vel.z)*dt/.4))
    for(let i=0;i<steps;i++){
      const safe=i?{x:v.x,y:v.y,z:v.z}:old
      v.x+=vel.x*dt/steps
      v.z+=vel.z*dt/steps
      v.y=roadHeight(v,safe.y)
      const hit=contact(v,bodies,poles,safe)
      if(hit){
        if(!separate(v,hit,bodies,poles))Object.assign(v,safe)
        if(hit.stop)resetDrive(v)
        else{
          const u=hit.other
          impact(v,u?.hp&&!u.roll&&vehicleStats[u.kind]?copy(u):null,hit)
        }
        break
      }
    }
    v.y=roadHeight(v,v.y)
    suspension(v,vehicleStats[v.kind],old,steps,dt)
    roadJump(v,old,v.expired?null:input,dt)
  }
}

// Correct on a swept path. Blending two clear endpoints directly could put
// the camera and passengers through a corner on opposite sides of a wall.
function reconcile(v,goal,dt,bodies,poles){
  const craft=craftStats[v.kind]
  const x=goal.x-v.x,z=goal.z-v.z,y=craft?goal.y-v.y:0,angle=wrap(goal.yaw-v.yaw)
  const d=hypot(x,y,z),sweep=d+abs(angle)*(craft?.d??5.6)/2
  // Bound added correction separately from ordinary travel, even on a
  // late frame. Do not turn an 8 m accumulated error into a one-frame jump.
  // Take up small braking errors while there is still forward travel.
  // Do not accelerate convergence after stopping or across obstacles.
  const braking=!craft&&goal.braking&&v.braking&&d<.18&&v.speed*goal.speed>0
  const rate=braking?7+9*min(1,abs(v.speed)/1.6):7+2*d
  const k=min(1-exp(-dt*min(19,rate)),min(.32,6*dt)/max(.001,sweep))
  const steps=max(1,ceil(sweep*k/.18))
  const a=v.x,b=v.z,c=v.y,yaw=v.yaw
  for(let i=1;i<=steps;i++){
    const f=k*i/steps
    const next={...v,x:a+x*f,z:b+z*f,yaw:wrap(yaw+angle*f)}
    if(craft){
      next.y=c+y*f
      if(craftBlocked(next,bodies)||v.kind!=='boat'&&next.y<7&&poleAt(next,poles))break
    }else{
      next.y=roadHeight(next,v.y)+(v.lift||0)
      const hit=contact(next,bodies,poles,v)
      if(hit&&(!separate(next,hit,bodies,poles)||hypot(next.x-a,next.z-b)>.003+sweep*f))break
    }
    v.x=next.x;v.z=next.z;v.yaw=next.yaw
    v.y=craft?next.y:next.y+v.spring
  }
  const blend=1-exp(-dt*11)
  for(const key of fields(v)){
    if(v.kind==='hovercar'&&(key==='dive'||key==='sway'))continue
    v[key]+=(goal[key]-v[key])*blend
  }
  if(!craft){v.shiftDelay=goal.shiftDelay;v.stopHold=goal.stopHold}
}

// This queue is independent of the on-foot history: changing seat, driver,
// car or life terminates prediction. Non-drivers stay on the remote timeline.
export function driverPrediction(){
  const inputs=[]
  let car,goal,bodies,poles,received,at,clock,arrival,prior,priorAt
  function clear(){
    car=goal=clock=arrival=prior=null
    inputs.length=0
  }
  function send(input,now){
    if(!car)return
    if(!craftStats[car.kind]&&input.z>=0&&!input.footBrake){
      car.stopHold=false
      if(goal)goal.stopHold=false
    }
    inputs.push({input,now})
    if(inputs.length>64)inputs.shift()
  }
  function receive(p,now,tick,reset,nearby,changes){
    const v=p.vehicle&&p.seat===0&&nearby.find(b=>b.id===p.vehicle)
    if(!p.hp||!v?.hp||!(vehicleStats[v.kind]||craftStats[v.kind])||v.returning||v.seats[0]!==p.id||v.roll||v.sinking)return clear()
    // carsTouch rejects axes beyond 20 m. Include the maximum 500 ms
    // replay, next-frame coast and reconciliation headroom. Rebuild at
    // every snapshot so live obstacles never rely on a stale spatial list.
    if(craftStats[v.kind])bodies=nearby
    else{
      const reach=20+Math.max(92,abs(v.speed)+abs(v.lateral||0))*.9
      bodies=nearby.filter(u=>u.kind==='semi'||abs(u.x-v.x)<=reach&&abs(u.z-v.z)<=reach)
    }
    poles=changes
    const lost=now-received>=300
    prior=goal
    priorAt=at
    received=at=now
    if(reset||!car||car.id!==v.id||car.kind!==v.kind||hypot(car.x-v.x,car.y-v.y,car.z-v.z)>(lost?8:25)){
      clear()
      car=copy(v)
      return
    }
    // Track the earliest delivery on the fixed server timeline. The
    // input clock can put a just-processed command in the future. In that
    // case, replay from this timeline instead of resetting the simulation
    // time to each packet's irregular arrival (visible at jet speeds).
    const elapsed=arrival&&(tick-arrival.tick)*stepSeconds*1000
    // Allow the lower envelope to rise 1 ms/s for a slow clock drift.
    const floor=elapsed>0&&elapsed<300?min(now,arrival.at+elapsed*1.001):now
    arrival={tick,at:floor}
    // Controls and health always belong to the latest snapshot.
    for(const key of ['hp','depleted','park','ignition','mod','damage','pressure','punctures','assist','mode','seats','load','surface','frontWing','gearIndex','shiftTime','grade','water','expired','gearBent'])car[key]=v[key]
    while(inputs.length>1&&inputs[1].input.seq<=p.ack)inputs.shift()
    goal=copy(v)
    const ack=inputs[0]
    let start=now
    if(ack&&ack.input.seq===p.ack){
      // A craft snapshot already includes the complete lift/steering
      // step of this command. Replaying half that step again at 55 m/s
      // would add 92 cm to the local pilot's position.
      start=ack.now+stepSeconds*(craftStats[v.kind]?1000:500)
      if(clock&&tick>clock.tick){
        const expected=clock.at+(tick-clock.tick)*stepSeconds*1000
        const err=start-expected
        if(abs(err)<120)start=expected+max(-3,min(3,err*.1))
      }
      start=min(start,floor)
      clock={tick,at:start}
      // Older snapshots predate the explicit motor and shift fields.
      if(vehicleStats[v.kind]&&v.power==null&&!v.braking&&v.accel*ack.input.z>0)goal.power=v.accel
    }else if(ack&&p.ack<ack.input.seq)start=ack.now
    start=max(start,now-500)
    for(let i=0;i<inputs.length;i++){
      const from=i?max(start,inputs[i].now):start
      const to=min(now,inputs[i+1]?.now??now)
      advance(goal,inputs[i].input,(to-from)/1000,bodies,poles)
    }
  }
  function frame(dt,input,p,now){
    if(!car||car.id!==p.vehicle||p.seat!==0||!p.hp)return null
    if(now-received>=300||dt<=0)return car
    advance(car,input,dt,bodies,poles)
    // A RAF timestamp can precede a packet delivered just before its
    // callback. Do not rewind the goal and then count that time twice.
    // At a phase-locked 30 FPS this can happen on every single frame.
    // Keep one preceding goal so correction cannot starve in that case.
    const late=now<at
    const target=late?prior:goal,from=late?priorAt:at
    if(target&&now>=from){
      advance(target,input,min(.085,(now-from)/1000),bodies,poles)
      if(late)priorAt=now
      else at=now
      reconcile(car,target,dt,bodies,poles)
    }
    return car
  }
  return {send,receive,frame}
}

// Only a displayed copy may be changed. Leave the authoritative map intact
// for projectiles, damage and the next snapshot's delta application.
export function displayDrive(cars,v){
  if(!v)return
  const body=cars.get(v.id)
  if(!body||body.seats[0]!==v.seats[0]||body.roll||!body.hp)return
  body.x=v.x;body.y=v.y;body.z=v.z;body.yaw=v.yaw
  for(const key of fields(v))body[key]=v[key]
  if(craftStats[v.kind])body.grounded=v.grounded
  else body.handbrake=v.handbrake
}
