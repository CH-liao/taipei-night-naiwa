import {poolAt} from './exploration.js'
import {spiderStep} from './spider-climb.js'
import {roadHeight} from './powertrain.js'
import {roadSpecs as vehicleStats,craftSpecs as craftStats,marine} from './rules.js'
import {drive,velocity,carsTouch,blockedByWall,resetDrive,impact} from './driving.js'
import {cityTime} from './urban.js'
import {roadConditions,roadSweep,roadSample,postImpact,postFall,trailerObstruction,streetSample,updateStreet,streetResponse} from './road-step.js'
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

// Tentative falls belong to a private prediction branch. Never commit
// them to the received pole map or emit damage from a replay.
function rememberFall(v,pole,vel,speed){
  v._.fallen??=new Map()
  v._.fallen.set(pole.id,{id:pole.id,...postFall(vel,speed)})
}
// Render only. Authoritative obstruction tests still see the server map.
export function visiblePosts(poles,v,now){
  const falls=v?._?.fallen
  if(!falls?.size)return poles
  const visual=new Map(poles)
  for(const [id,post] of falls){
    const age=max(0,(now-(post.start??now))/1000)
    if(age<.5&&!visual.has(id))visual.set(id,{...post,tilt:min(Math.PI/2,post.tilt+age*post.spin)})
  }
  return visual
}

function contact(v,bodies,poles,prev,moving=false){
  if(trailerObstruction(v,bodies))return {trailerStop:true}
  if(v.kind!=='storm'&&v.kind!=='amphibian'&&!poolAt(v.x,v.z)&&submerged(v.x,v.z,v.y))return {stop:true}
  let wall=blockedByWall(v,vehicleStats[v.kind],prev,motorBounds,poles)
  if(moving&&wall?.signal)wall=postImpact(v,poles,rememberFall,wall)
  if(wall)return wall
  for(const other of bodies){
    if(other.id===v.id)continue
    const hit=carsTouch(v,other,prev)
    if(hit)return hit.trailer?hit:{...hit,other}
  }
  return postImpact(v,poles,moving?rememberFall:null)
}

// As in World.carStep, separate only along the contact normal. Stopping
// all four wheels at a glancing contact leaves the car stuck on a rail
// while the server and its passengers continue along the tangent.
function separate(v,hit,bodies,poles){
  if(hit.stop||hit.trailerStop||hit.depth>.7)return false
  v.x+=hit.nx*(hit.depth+.003)
  v.z+=hit.nz*(hit.depth+.003)
  return !contact(v,bodies,poles,null)
}

function advance(v,input,seconds,bodies,poles){
  // Replay on private deck occupants, never advance an authoritative snapshot.
  if(v.kind==='skyfort'&&v.id)bodies=bodies.map(b=>b.carrier===v.id?{...b}:b)
  while(seconds>1e-8){
    const dt=min(seconds,stepSeconds)
    seconds-=dt
    if(craftStats[v.kind]){
      navigate(v,v.engineLock?{flight:true,brake:true,z:0}:input,dt,bodies,ignoreImpact,prev=>{
        if(marine(v.kind)||v.y>=7||!postImpact(v,poles,rememberFall))return true
        Object.assign(v,prev)
        v.speed=v.lateral=v.vy=0
        return false
      },poles,hit=>postImpact(v,poles,rememberFall,hit))
      continue
    }
    const old={x:v.x,y:v.y,z:v.z,yaw:v.yaw}
    if(v.kind==='semi')old.hitch=v.hitch||0
    if(v.kind==='spider'&&spiderStep(v,v.engineLock||v.expired||v.ignition===false?parked:input,dt,
      q=>bodies.some(u=>u.id!==v.id&&carsTouch(q,u))))continue
    roadConditions(v,v._.rain||0)
    drive(v,v.engineLock||v.expired||v.park||v.ignition===false?parked:input,dt)
    // Do not zero the motor's initial sub-tick acceleration at high FPS.
    if(abs(v.speed)<.03&&!v.braking&&(!input.z||input.brake))v.speed=0
    const sweep=roadSweep(v,old,dt),steps=sweep.steps
    for(let i=0;i<steps;i++){
      const vel=velocity(v),safe=roadSample(v,old,sweep,i,dt,vel)
      const hit=contact(v,bodies,poles,safe,true)
      if(hit){
        if(hit.trailerStop){
          Object.assign(v,safe)
          v.speed*=-.38;v.lateral*=.2
          break
        }
        const clear=separate(v,hit,bodies,poles)
        if(!clear)Object.assign(v,safe)
        if(hit.stop)resetDrive(v)
        else{
          const u=hit.other
          impact(v,u?.hp&&!u.roll&&vehicleStats[u.kind]?copy(u):null,hit)
          if(clear&&!u)continue
        }
        break
      }
      if(!streetResponse(v,vel,poles)){
        Object.assign(v,safe)
        resetDrive(v)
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
function reconcile(v,goal,dt,bodies,poles,fresh){
  const craft=craftStats[v.kind]
  if(v.kind==='spider'&&(v.cling||goal.cling||v.fallSpeed||goal.fallSpeed)){
    // Ordinary suspension projection would pull a climbing body back to the street.
    for(const key of ['cling','climbingSpeed','fallSpeed','pitchRoad','y','yaw','x','z','spring','speed','lateral'])v[key]=goal[key]
    return
  }
  const x=goal.x-v.x,z=goal.z-v.z,y=craft?goal.y-v.y:0,angle=wrap(goal.yaw-v.yaw)
  const d=hypot(x,y,z),sweep=d+abs(angle)*(craft?.d??5.6)/2
  // Bound added correction separately from ordinary travel, even on a
  // late frame. Do not turn an 8 m accumulated error into a one-frame jump.
  // Take up small braking errors while there is still forward travel.
  // Do not accelerate convergence after stopping or across obstacles.
  const braking=!craft&&goal.braking&&v.braking&&d<.18&&v.speed*goal.speed>0
  const rate=braking?7+9*min(1,abs(v.speed)/1.6):7+2*d
  let k=min(1-exp(-dt*min(19,rate)),min(.32,6*dt)/max(.001,sweep))
  // During an impact the replay can reverse before the displayed wheels do.
  // Consume at most the distance travelled this frame until they slow to a stop.
  if(!craft&&abs(v.speed)>.3&&v.speed*goal.speed<=0){
    const vel=velocity(v),opposition=-(x*vel.x+z*vel.z)
    if(opposition>0)k=min(k,dt*(vel.x*vel.x+vel.z*vel.z)/opposition)
  }
  const steps=max(1,ceil(sweep*k/.18))
  const a=v.x,b=v.z,c=v.y,yaw=v.yaw
  for(let i=1;i<=steps;i++){
    const f=k*i/steps
    const next={...v,x:a+x*f,z:b+z*f,yaw:wrap(yaw+angle*f)}
    if(craft){
      next.y=c+y*f
      if(craftBlocked(next,bodies,poles)||!marine(v.kind)&&next.y<7&&postImpact(next,poles))break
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
    // During a newly pressed brake or turn, an older acknowledgement must
    // not immediately undo the local response. Keep position, collision and
    // impact corrections intact and restore full gain after acknowledgement.
    const resist=fresh&&(key==='steer'&&fresh.x&&fresh.x*(goal.steer-v.steer)>0||
      key==='speed'&&(fresh.brake||fresh.footBrake||fresh.z*v.speed<0)&&
      v.speed*goal.speed>0&&abs(goal.speed)>abs(v.speed))
    v[key]+=(goal[key]-v[key])*(resist?1-exp(-dt*4):blend)
  }
  if(!craft)v.shiftDelay=goal.shiftDelay
}

// This queue is independent of the on-foot history: changing seat, driver,
// car or life terminates prediction. Non-drivers stay on the remote timeline.
export function driverPrediction(){
  const inputs=[]
  let car,goal,bodies,poles,received,at,clock,arrival,prior,priorAt,edge
  function clear(){
    car=goal=clock=arrival=prior=edge=null
    inputs.length=0
  }
  function send(input,now){
    if(!car)return
    const last=inputs.at(-1)?.input
    if(last&&(last.x!==input.x||last.z!==input.z||!!last.brake!==!!input.brake||
      !!last.footBrake!==!!input.footBrake))edge={seq:input.seq,now}
    inputs.push({input,now})
    if(inputs.length>64)inputs.shift()
  }
  function receive(p,now,tick,reset,nearby,changes,actors,debris){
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
    // A 300 ms snapshot gap at 90 km/h already covers 7.5 m. Decide
    // continuity from elapsed time and measured speed, not a fixed 8 m
    // threshold. Explicit respawns, seat changes and rescues still reset.
    const outage=(now-received)/1000
    const pace=max(hypot(v.speed,v.lateral||0),hypot(car?.speed||0,car?.lateral||0))
    // Inside the replay horizon, a lost packet is still ordinary traffic.
    const reach=max(outage>.5?8:25,2+min(outage,1)*pace)
    const rain=cityTime((tick||0)/30).wetness
    const scene=vehicleStats[v.kind]?streetSample(v,actors,debris,now):null
    prior=goal
    priorAt=at
    received=at=now
    if(reset||v.launchAt||car?.launchAt||!car||car.id!==v.id||car.kind!==v.kind||hypot(car.x-v.x,car.y-v.y,car.z-v.z)>reach){
      clear()
      car=copy(v)
      if(craftStats[v.kind])arrival={tick,at:now}
      car._.rain=rain
      if(scene)updateStreet(car,scene)
      // A reconnect may start partially embedded in a static corner.
      // Resolve it once before establishing the first displayed pose.
      if(vehicleStats[v.kind]){
        const wall=blockedByWall(car,vehicleStats[v.kind],null,undefined,poles)
        if(wall&&wall.depth<.7){
          const x=car.x,z=car.z
          if(!separate(car,wall,bodies,poles)){car.x=x;car.z=z}
        }
      }
      return
    }
    // Track the earliest delivery on the fixed server timeline. The
    // input clock can put a just-processed command in the future. In that
    // case, replay from this timeline instead of resetting the simulation
    // time to each packet's irregular arrival (visible at jet speeds).
    const elapsed=arrival&&(tick-arrival.tick)*stepSeconds*1000
    // At flight speeds even one millisecond is visible. Seed the envelope
    // with the first snapshot and give airborne clocks 50 ppm drift.
    const floor=elapsed>0&&elapsed<300?min(now,arrival.at+elapsed*(craftStats[v.kind]&&!v.grounded?1.00005:1.001)):now
    arrival={tick,at:floor}
    // Controls and health always belong to the latest snapshot.
    for(const key of ['hp','launchAt','bikeFiring','firingDisc','discLoad','escorts','wingLeft','wingWait','depleted','spoolActive','warningSmoke','destroyed','boost','boostFade','charge','boostHeld','park','ignition','mod','damage','struts','airDamage','coolant','tempGauge','seized','pressure','punctures','assist','mode','seats','load','surface','frontWing','gearIndex','shiftTime','grade','water','expired','gearBent','cling','climbingSpeed','fallSpeed'])car[key]=v[key]
    if(v.spoolActive!=null&&v.grounded&&(!v.spoolActive||v.rpm===1))car.rpm=v.rpm
    while(inputs.length>1&&inputs[1].input.seq<=p.ack)inputs.shift()
    goal=copy(v)
    goal._.rain=car._.rain=rain
    if(scene){updateStreet(goal,scene);updateStreet(car,scene)}
    // Keep an unconfirmed post clear during the prediction horizon. A
    // later rejection or an actual pole respawn must restore collision.
    if(car._.fallen){
      for(const [id,post] of car._.fallen){
        if(changes?.has(id)||now-post.start>500)car._.fallen.delete(id)
      }
    }
    const ack=inputs[0]
    let start=now
    if(ack&&ack.input.seq===p.ack){
      // Road commands are sampled at the midpoint. A craft snapshot
      // already includes its full lift and steering step.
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
    if(car._.fallen?.size)for(const post of car._.fallen.values())post.start??=now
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
      const fresh=edge&&edge.seq>p.ack&&now-edge.now<100&&!craftStats[car.kind]
      reconcile(car,target,dt,bodies,poles,fresh&&input)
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
  if(v.kind==='spider'){
    body.cling=v.cling
    body.climbingSpeed=v.climbingSpeed
    body.fallSpeed=v.fallSpeed
  }
  if(craftStats[v.kind]){body.grounded=v.grounded;body.heave=v.heave}
  else {
    body.handbrake=v.handbrake
    if(v._?.patches)body.wheelRates=v._.patches.map(p=>p.omega)
  }
}
