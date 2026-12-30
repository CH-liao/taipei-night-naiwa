// Offline, one guest per fresh World. No listener, profile, browser or network.
// Run from the project root with node tools/armed-audit.js.
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {World} from '../sim.js'
import {craftSpecs,fleetSpecs,marine,vehicleHealth} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'
import {stations,gunPose,guided} from '../public/gunnery.js'
import {blockedByWall,carsTouch} from '../public/driving.js'
import {poles,breakawayPost} from '../public/map.js'

const {sin,cos,PI,atan2,hypot,abs,max}=Math
const distance=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const angle=d=>atan2(sin(d),cos(d))
const at=v=>({x:v.x,y:v.y,z:v.z,yaw:v.yaw})
const driveSeat=(p,v)=>p.vehicle===v.id&&p.seat===0&&v.seats[0]===p.id
function useDoor(w,p){
  w.act(p.id,'enter')
  const ticks=Math.ceil(Math.min(10,p.transfer?.duration||0)/dt)+1
  for(let i=0;p.transfer&&i<ticks;i++)w.step(dt)
}
function delivery(kind){
  const w=new World(),p=w.add('local','單人測試')
  const v=w.act(p.id,'callCraft',kind)
  const arrive=()=>{
    const event=w.events.findLast(e=>e.type==='craftDelivery'&&e.id===p.id)
    if(!event||!v)return false
    // Start at the destination indicated by the summon UI. Don't warp the
    // vehicle or force an occupied seat if the boarding action fails.
    Object.assign(p,{x:event.x,y:event.y,z:event.z,yaw:atan2(v.x-event.x,v.z-event.z)})
    useDoor(w,p)
    return driveSeat(p,v)
  }
  function tick(input){
    w.input(p.id,input)
    w.step(dt)
  }
  return {w,p,v,arrive,tick}
}

function warm(kind,tick){
  if(['heli','gunship','tandem'].includes(kind))for(let j=0;j<90;j++)tick({z:1})
}
function route(kind){
  const {w,p,v,arrive,tick}=delivery(kind)
  if(!v)return {delivery:false,notice:w.events.at(-1)}
  const from=at(v),boarded=arrive()
  if(!boarded)return {delivery:true,from,boarded,notice:w.events.at(-1)}
  warm(kind,tick)
  const airborne=!!craftSpecs[kind]&&!marine(kind)
  const armed=!!stations[kind]
  let sideways=0,speed=0,steering=0,yaw=0,travel=0,onset=null,traverse=0,precise=false
  const shots=[],contacts=[]
  for(let i=0;i<36;i++){
    const aim=armed&&(i<21||!guided(kind))
    const start=w.events.length
    const demand=from.yaw+(armed?Math.min(stations[kind].arc*.58,.46):0)
    const fire=armed&&(i===24||kind==='gunship'&&i===33)
    tick({x:i<16?0:-.57,z:1,sprint:true,jump:airborne,yaw:demand,pitch:.075,aim,fire,seq:i+1})
    speed=max(speed,abs(v.speed))
    sideways=max(sideways,abs(v.lateral||0))
    steering=max(steering,abs(v.steer||0))
    yaw=max(yaw,abs(angle(v.yaw-from.yaw)))
    travel=max(travel,distance(v,from))
    if(onset===null&&distance(v,from)>.0001)onset=i+1
    for(let j=start;j<w.events.length;j++){
      const event=w.events[j]
      if(event.id===v.id&&event.type==='crash')contacts.push({tick:i+1,at:at(v),speed:event.speed,other:event.other})
    }
    if(armed){
      precise||=aim&&p._.input.aim&&Number.isFinite(v.trackError)
      traverse=max(traverse,abs(v.turret||0))
      for(let j=start;j<w.events.length;j++){
        const e=w.events[j]
        if(e.type!=='mounted'||e.source!==v.id)continue
        const reference=gunPose({...v,recoil:0})
        shots.push({tick:i+1,trigger:e.trigger,voice:e.voice,speed:v.speed,vy:v.vy||0,steer:v.steer,lateral:v.lateral,yaw:v.yaw,
          azimuth:v.turret,elevation:v.elevation,point:{x:e.x,y:e.y,z:e.z},
          error:distance(e,reference.muzzle),rounds:v.rounds,cooldown:v.gunWait})
      }
    }
  }
  return {delivery:true,from,boarded,active:driveSeat(p,v)&&v.ignition!==false,
    speed,steering,sideways,yaw,travel,onset,contacts,...armed&&{precise,traverse,shots,extension:v.extension}}
}

function service(kind){
  const {w,p,v,arrive,tick}=delivery(kind)
  if(!arrive())return {boarded:false}
  const losses={}
  for(const channel of ['bullet','blast','heavy','collision']){
    const before=vehicleHealth(v)
    w.dent(v,Math.min(40,Math.floor(fleetSpecs[kind].hp/5)),null,v,channel)
    losses[channel]=before-vehicleHealth(v)
  }
  const remaining=vehicleHealth(v)
  const retained=driveSeat(p,v)&&remaining>0&&remaining<fleetSpecs[kind].hp
  for(let i=0;i<15;i++)tick({yaw:v.yaw})
  useDoor(w,p)
  const exited=!p.vehicle
  for(let i=0;i<18;i++)tick({})
  useDoor(w,p)
  const reboarded=exited&&driveSeat(p,v)
  for(let i=0;i<15;i++)tick({yaw:v.yaw})
  useDoor(w,p)
  // Advance only the M cooldown, without using a production save.
  w.time+=16
  const next=w.act(p.id,'callCraft',kind)
  const recall=!!next&&next.id!==v.id&&next.kind===kind&&
    !(craftSpecs[kind]?w.craft:w.vehicles).includes(v)&&vehicleHealth(next)===remaining
  if(!recall)return {losses,retained,exited,reboarded,recall,notice:w.events.at(-1)}
  const e=w.events.findLast(e=>e.type==='craftDelivery')
  Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:atan2(next.x-e.x,next.z-e.z)})
  for(let i=0;i<18;i++)tick({})
  useDoor(w,p)
  warm(kind,tick)
  // Lift the long tandem airframe clear of street traffic before pitching
  // forward. Still require positive speed and a powered turn after recall.
  if(kind==='tandem')for(let i=0;i<16;i++)tick({jump:true,brake:true,yaw:next.yaw})
  const origin=at(next)
  for(let i=0;i<22;i++)tick({z:1,x:i>12?.35:0,jump:!!craftSpecs[kind],yaw:next.yaw})
  const driven=driveSeat(p,next)&&vehicleHealth(next)>0&&vehicleHealth(next)<=remaining&&distance(next,origin)>.08&&next.speed>0
  return {losses,retained,exited,reboarded,recall,driven,metres:distance(next,origin),speed:next.speed}
}

// Contact fixtures start at speed on real map geometry. Exercise both
// craftStep and carStep, not a hand-authored impulse or damage estimate.
function collision(kind,obstacle,speed=16){
  const {w,p,v,arrive,tick}=delivery(kind)
  if(!arrive())return {boarded:false}
  const craft=!!craftSpecs[kind],s=fleetSpecs[kind],half=s.d/2
  const sedan=w.vehicles.find(u=>u.kind==='sedan'&&!u.seats.some(Boolean)&&!u.owner)
  w.vehicles=craft?[]:[v]
  w.craft=craft?[v]:[]
  w.npcs=[]
  // At the compact intersection the aft deck starts across the opposite pole.
  const post=kind==='hive'?breakawayPost('s23'):poles.find(q=>q.kind==='pole'&&(kind==='skyfort'?q.x===-102.86&&q.z===62:q.x===-6.86&&q.z===-34))
  if(kind==='frigate'){
    // The ocean starts at x=-1104. Keep the ship on its own side of the quay.
    Object.assign(v,{x:-1104-half-.8,y:0,z:536,yaw:PI/2})
    warm(kind,tick)
    v.speed=speed
    let nearest=Infinity
    for(let i=0;i<16;i++){tick({yaw:PI/2});nearest=Math.min(nearest,-1104-v.x-half)}
    return {nearest,speed:v.speed,driver:driveSeat(p,v)}
  }
  if(obstacle==='sedan'){
    Object.assign(sedan,{x:0,y:0,z:144,yaw:PI/2,speed:0})
    Object.assign(v,{x:-half-fleetSpecs.sedan.d/2-.81,y:0,z:144,yaw:PI/2})
    w.vehicles.push(sedan)
  }else if(obstacle==='pole'){
    Object.assign(v,{x:post.x+half+.98,y:0,z:post.z,yaw:-PI/2})
    // The carrier spans both sides of the street. Start with the poles
    // inside its parking area already knocked down, leaving the tested pole up.
    if(kind==='hive')for(const pole of poles)if(pole!==post&&abs(v.x-pole.x)<half+.6&&abs(v.z-pole.z)<half+.6)
      w.poles.set(pole.id,{id:pole.id,fallYaw:0,tilt:PI/2,respawn:30,_:{pole,spin:0}})
  }else Object.assign(v,{x:-74.5,z:121.5+half+1.52,y:0,yaw:PI})
  warm(kind,tick)
  Object.assign(v,{speed,lateral:0,spin:0})
  const from=at(v),hp=vehicleHealth(v)
  const embedded=!!blockedByWall(v,s)||!!w.poleContact(v,true)
  let touched=false,overlap=0,turnedOver=false,peakSpeed=0
  for(let i=0;i<12;i++){
    const start=w.events.length
    tick({yaw:from.yaw})
    for(let j=start;j<w.events.length;j++){
      const e=w.events[j]
      if(e.id===v.id&&(obstacle==='pole'?e.type==='pole'&&e.pole===post.id:
        e.type==='crash'&&(obstacle==='sedan'?e.other===sedan.id:!e.other)))touched=true
    }
    if(blockedByWall(v,s,null,undefined,w.poles)||obstacle==='sedan'&&carsTouch(v,sedan))overlap++
    turnedOver||=!!v.roll
    peakSpeed=max(peakSpeed,abs(sedan.speed))
    // A light craft may stop at the post instead of bringing it down.
    // Stop on first contact so the building behind it cannot affect the result.
    if(obstacle==='pole'){
      const gap=v.x-post.x-half
      const stopped=gap>=0&&gap<.5&&abs(v.speed)<.01&&w.events.slice(start).some(e=>e.id===v.id&&e.type==='crash')
      if(touched||stopped){touched=true;break}
    }
  }
  return {from,approach:speed,embedded,touched,overlap,turnedOver,driver:driveSeat(p,v),speed:v.speed,
    loss:hp-vehicleHealth(v),...obstacle==='sedan'&&{otherSpeed:peakSpeed,otherLoss:fleetSpecs.sedan.hp-vehicleHealth(sedan)},
    ...obstacle==='pole'&&{fallen:w.poles.has(post.id),gap:v.x-post.x-half},...obstacle==='wall'&&{frontZ:v.z-half}}
}

// Isolated flat range, same-pitch broadside sedan. Keep the ordinary
// command, trigger, barrel, flight, pane and damage paths in World.step.
function range(kind){
  const {w,p,v,arrive,tick}=delivery(kind)
  if(!arrive())return {boarded:false}
  // Fixed, small off-axis sample for repeatable single-round impact checks.
  w.gunRandom=()=>.01
  const target=w.vehicles.find(a=>a.kind==='sedan'&&!a.seats.some(Boolean))
  w.vehicles=craftSpecs[kind]?[target]:[v,target]
  w.craft=craftSpecs[kind]?[v]:[]
  w.npcs=[]
  Object.assign(v,{x:300,y:0,z:-940,yaw:PI/2})
  Object.assign(target,{x:kind==='skyfort'?343:330,y:0,z:-940,yaw:0})
  if(kind==='frigate'){
    Object.assign(v,{x:-1148,z:536})
    Object.assign(target,{x:-1098,z:536})
    for(let i=0;i<30;i++)tick({yaw:PI/2})
  }
  const {joint}=gunPose(v),before=vehicleHealth(target)
  const yaw=atan2(target.x-joint.x,target.z-joint.z)
  const pitch=atan2(.705-joint.y,hypot(target.x-joint.x,target.z-joint.z))
  for(let i=0;i<50+Math.ceil((stations[kind].gun.delay||0)*30);i++)tick({yaw,pitch,fire:i===24,seq:i+1})
  const shots=w.events.filter(e=>e.type==='mounted'&&e.source===v.id)
  const hit=w.events.find(e=>e.type==='boom'&&e.projectile===shots[0]?.projectile)
  const plates=w.events.filter(e=>e.type==='plate'&&e.target===target.id)
  const shot=shots[0]
  const web=w.events.find(e=>e.type==='web'&&e.projectile===shot?.projectile)
  const point=web??(hit?{x:hit.x,y:hit.y,z:hit.z}:shot&&!shot.projectile?{x:shot.tx,y:shot.ty,z:shot.tz}:null)
  let offAxis=null,metres=null
  if(point){
    metres=distance(shot,point)
    const dx=shot.tx-shot.x,dy=shot.ty-shot.y,dz=shot.tz-shot.z
    const a=metres/hypot(dx,dy,dz)
    offAxis=hypot(shot.x+dx*a-point.x,shot.y+dy*a-point.y,shot.z+dz*a-point.z)
  }
  return {shots:shots.length,confirmations:plates.length,loss:before-vehicleHealth(target),
    point,offAxis,metres,burst:!!hit,broken:!!target.broken}
}

function blockedBarrel(kind){
  const {w,p,v,arrive,tick}=delivery(kind)
  if(!arrive())return {boarded:false}
  w.vehicles=[v];w.npcs=[];w.craft=[]
  Object.assign(v,{x:-74.5,z:121.5+fleetSpecs[kind].w/2+.127,y:0,yaw:PI/2})
  // Use a tall obstruction in reach of the short, elevated turrets.
  if(kind==='fang'){
    // Fixed forward ports cannot turn through 90 degrees.
    Object.assign(v,{yaw:PI,z:121.5+fleetSpecs[kind].d/2+.022})
  }
  if(kind==='mech'||kind==='spider'||kind==='mammoth'){
    const s=fleetSpecs[kind]
    const obstacle={...v,id:'shield',kind:'mech',x:v.x,z:v.z-s.w/2-(kind==='mammoth'?.96:1.22),seats:[null]}
    w.vehicles.push(obstacle)
  }
  for(let i=0;i<60;i++)tick({yaw:PI,pitch:0,fire:i===59,seq:i+1})
  return {extension:v.extension,remaining:v.rounds,shots:w.events.filter(e=>e.type==='mounted'&&e.source===v.id).length}
}

function liftOff(kind){
  const {w,v,arrive,tick}=delivery(kind)
  if(!arrive())return {boarded:false}
  warm(kind,tick)
  if(kind==='skycar'){
    v.mode=1
    for(let i=0;i<46;i++)tick({})
  }
  const from=at(v)
  for(let i=0;i<60;i++)tick({yaw:from.yaw,pitch:0,jump:true,z:i<36?0:1,x:i>52?.35:0})
  return {height:v.y-from.y,speed:v.speed,crashes:w.events.filter(e=>e.id===v.id&&e.type==='crash').length}
}

export function auditKind(kind){
  const result={kind,name:fleetSpecs[kind].name,route:route(kind)}
  if(stations[kind]){
    result.service=service(kind)
    result.range=range(kind)
    if(!craftSpecs[kind])result.blocked=blockedBarrel(kind)
    if(guided(kind)&&kind!=='jet'&&kind!=='stealth')result.verticalStart=liftOff(kind)
    result.impacts=kind==='frigate'?{quay:collision(kind,'quay')}:Object.fromEntries(['sedan','pole','wall'].map(key=>[key,collision(kind,key)]))
    if(kind==='hoverbike')result.impacts.fastPole=collision(kind,'pole',32)
  }
  return result
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=Object.keys(fleetSpecs).map(kind=>{
    try{return auditKind(kind)}
    catch(e){process.exitCode=1;return {kind,error:e.stack}}
  })
  const dir=new URL('../evidence/art/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  writeFileSync(new URL('fleet.json',dir),JSON.stringify({dt,mode:'single-guest offline',rows},null,2)+'\n')
  for(const {kind,error,route,service,impacts} of rows){
    if(error){console.error(error);continue}
    console.log(kind,route.boarded,route.speed?.toFixed(2),route.yaw?.toFixed(3),route.shots?.length??'-',
      service?.driven??'-',impacts?Object.values(impacts).map(i=>[i.touched,i.overlap,i.turnedOver]):'')
  }
}
