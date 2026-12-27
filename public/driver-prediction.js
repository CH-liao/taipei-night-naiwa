import {vehicleStats,vehicleContact} from './rules.js'
import {drive,velocity,carsTouch,blockedByWall,resetDrive} from './driving.js'
import {nearbyPoles,ground} from './map.js'
import {submerged} from './world-regions.js'
import {motorBounds,suspension} from './roadside.js'
import {stepSeconds} from './sync.js'

const {abs,min,max,hypot,ceil,sin,cos,atan2,exp}=Math
const wrap=x=>atan2(sin(x),cos(x))
const dynamics=['speed','lateral','spin','steer','accel','slip','braking','spring','bankRoad','pitchRoad']
const parked={brake:true}

function copy(v){
  const car={...v,_:{power:0}}
  for(const key of dynamics)car[key]??=0
  return car
}

// Same vehicle footprints, world bounds, bridge level and standing poles
// as carStep. Never write an impulse, damage or a collision event to a peer.
function blocked(v,bodies,poles){
  if(submerged(v.x,v.z,v.y)||blockedByWall(v,vehicleStats[v.kind],null,motorBounds))return true
  for(const other of bodies){
    if(other.id===v.id)continue
    const x=other.x-v.x,z=other.z-v.z
    if(abs(x)>11||abs(z)>11)continue
    // Snapshots round positions and angles. Keep a few millimetres of
    // clearance, equal to the server's separation after a contact.
    const pad=.003/max(.01,hypot(x,z))
    if(carsTouch(v,{...other,x:other.x-pad*x,z:other.z-pad*z}))return true
  }
  for(const pole of nearbyPoles(v.x,v.z,0)){
    if(abs(v.y-pole.y)>1.6||poles?.has(pole.id))continue
    if(vehicleContact(v,pole,pole.kind==='lamp'?.16:.2))return true
  }
  return false
}

function advance(v,input,seconds,bodies,poles){
  while(seconds>1e-8){
    const dt=min(seconds,stepSeconds)
    seconds-=dt
    const old={x:v.x,y:v.y,z:v.z,yaw:v.yaw}
    drive(v,v.park||v.ignition===false?parked:input,dt)
    // Do not zero the motor's initial sub-tick acceleration at high FPS.
    if(abs(v.speed)<.03&&(!input.z||input.brake))v.speed=0
    const steps=max(old.yaw!==v.yaw?1:0,ceil(hypot(v.speed,v.lateral)*dt/.4))
    const vel=velocity(v)
    for(let i=0;i<steps;i++){
      const x=v.x,y=v.y,z=v.z
      v.x+=vel.x*dt/steps
      v.z+=vel.z*dt/steps
      v.y=ground(v.x,v.z,y)
      if(blocked(v,bodies,poles)){
        v.x=x;v.y=y;v.z=z
        if(!i)v.yaw=old.yaw
        resetDrive(v)
        return
      }
    }
    v.y=ground(v.x,v.z,v.y)
    suspension(v,vehicleStats[v.kind],old,steps,dt)
  }
}

// Correct on a swept path. Blending two clear endpoints directly could put
// the camera and passengers through a corner on opposite sides of a wall.
function reconcile(v,goal,dt,bodies,poles){
  const x=goal.x-v.x,z=goal.z-v.z,angle=wrap(goal.yaw-v.yaw)
  const d=hypot(x,z),k=1-exp(-dt*min(19,7+2*d))
  const steps=max(1,ceil((d+abs(angle)*2.8)*k/.24))
  const a=v.x,b=v.z,yaw=v.yaw
  for(let i=1;i<=steps;i++){
    const f=k*i/steps
    const next={...v,x:a+x*f,z:b+z*f,yaw:wrap(yaw+angle*f)}
    next.y=ground(next.x,next.z,v.y)
    if(blocked(next,bodies,poles))break
    v.x=next.x;v.z=next.z;v.yaw=next.yaw
    v.y=next.y+v.spring
  }
  const blend=1-exp(-dt*11)
  for(const key of dynamics)v[key]+=(goal[key]-v[key])*blend
  v._.power+=(goal._.power-v._.power)*blend
}

// This queue is independent of the on-foot history: changing seat, driver,
// car or life terminates prediction. Non-drivers stay on the remote timeline.
export function driverPrediction(){
  const inputs=[]
  let car,goal,bodies,poles,received,at,clock
  function clear(){
    car=goal=clock=null
    inputs.length=0
  }
  function send(input,now){
    if(!car)return
    inputs.push({input,now})
    if(inputs.length>64)inputs.shift()
  }
  function receive(p,now,tick,reset,nearby,changes){
    const v=p.vehicle&&p.seat===0&&nearby.find(b=>b.id===p.vehicle)
    if(!p.hp||!v?.hp||!vehicleStats[v.kind]||v.seats[0]!==p.id||v.roll||v.sinking)return clear()
    bodies=nearby;poles=changes
    received=at=now
    if(reset||!car||car.id!==v.id||car.kind!==v.kind||hypot(car.x-v.x,car.z-v.z)>25){
      clear()
      car=copy(v)
      return
    }
    // Controls and health always belong to the latest snapshot.
    for(const key of ['park','ignition','mod','damage','pressure','punctures'])car[key]=v[key]
    while(inputs.length>1&&inputs[1].input.seq<=p.ack)inputs.shift()
    goal=copy(v)
    const ack=inputs[0]
    let start=now
    if(ack&&ack.input.seq===p.ack){
      start=ack.now+stepSeconds*500
      if(clock&&tick>clock.tick){
        const expected=clock.at+(tick-clock.tick)*stepSeconds*1000
        const err=start-expected
        if(abs(err)<120)start=expected+max(-3,min(3,err*.1))
      }
      clock={tick,at:start}
      // The motor integrator is private to the server. Infer its current
      // output from signed acceleration instead of restarting every packet.
      if(!v.braking&&v.accel*ack.input.z>0)goal._.power=v.accel
    }else if(ack&&p.ack<ack.input.seq)start=ack.now
    start=max(start,now-500)
    for(let i=0;i<inputs.length;i++){
      const from=i?max(start,inputs[i].now):start
      const to=inputs[i+1]?.now??now
      advance(goal,inputs[i].input,(to-from)/1000,bodies,poles)
    }
    // Resume at confirmed state after a teleport, a lost link or a hard
    // contact that displaced the driver into a now-occupied footprint.
    if(hypot(car.x-goal.x,car.z-goal.z)>8||blocked(car,bodies,poles)&&!blocked(goal,bodies,poles)){
      car=goal;goal=null
    }
  }
  function frame(dt,input,p,now){
    if(!car||car.id!==p.vehicle||p.seat!==0||!p.hp)return null
    if(now-received>=300||dt<=0)return car
    advance(car,input,dt,bodies,poles)
    if(goal){
      advance(goal,input,min(dt,max(0,(now-at)/1000)),bodies,poles)
      at=now
      reconcile(car,goal,dt,bodies,poles)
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
  for(const key of dynamics)body[key]=v[key]
}
