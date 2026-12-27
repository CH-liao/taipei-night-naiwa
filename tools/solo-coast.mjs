// node tools/solo-coast.mjs [checkout root]  —  pure, single-vehicle simulation.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const load=name=>import(pathToFileURL(resolve(process.argv[2]||'.','public',name+'.js')).href)
const {drive,resetDrive,velocity,chassis}=await load('driving')
const {roadSpecs,vehiclePose}=await load('rules')
const hz=30,dt=1/hz,deg=180/Math.PI
const {abs,sin,cos,atan2,hypot,min,max}=Math
const pedal={z:-1},hand={brake:true,jump:true},gas={z:1},boost={...gas,sprint:true}
function car(kind,speed,surface='asphalt',grade=0){
  const v={kind,hp:roadSpecs[kind].hp,x:0,y:0,z:0,yaw:0,surface,grade,seats:['driver'],_:{}}
  resetDrive(v)
  v.speed=speed
  const ranges=chassis[kind].range
  if(ranges)v.gearIndex=1+ranges.filter((limit,i)=>i<ranges.length-1&&speed>limit*.955).length
  return v
}
function step(v,input){
  drive(v,input,dt)
  if(![v.speed,v.spin,v.lateral,v.yaw,v.slip].every(Number.isFinite))throw Error('Invalid motion: '+v.kind)
}
function coast(v){
  const speeds=[],initial=v.speed
  let distance=0,maxDrop=0,halt=null
  for(let i=1;i<=hz*5;i++){
    const before=v.speed
    step(v,{})
    if(halt===null&&v.speed<=0)halt=i*dt
    distance+=(before+v.speed)*.5*dt
    maxDrop=max(maxDrop,before-v.speed)
    if(i%hz===0)speeds.push(v.speed)
  }
  return {initial,speeds,distance,maxDrop,halt}
}
function releaseShift(kind){
  const v=car(kind,0)
  let at1s
  for(let i=1;i<=hz*8;i++){
    step(v,boost)
    if(i===hz)at1s=v.speed
  }
  const initial=v.speed,releaseBoth=coast(structuredClone(v))
  let maxDrop=0,first
  for(let i=1;i<=hz*2;i++){
    const before=v.speed
    step(v,gas)
    maxDrop=max(maxDrop,before-v.speed)
    if(i===1)first=v.speed
  }
  return {at1s,initial,first,maxDrop,final:v.speed,releaseBoth}
}

// Detect a zero crossing even if the transmission reverses within one tick.
// Track the stop separately from any subsequent reverse commanded by held S.
function brake(v,input){
  let distance=0,stopTick=0,peakDecel=0,noseDown=0,noseUp=0
  const pitch=()=>{
    const pose=vehiclePose(v)
    return (pose.pitch-(pose.slopePitch||0))*deg
  }
  for(let i=1;i<=hz*12;i++){
    const before=v.speed
    step(v,input)
    distance+=(before+max(0,v.speed))*.5*dt
    peakDecel=max(peakDecel,(before-v.speed)*hz)
    noseDown=max(noseDown,pitch())
    if(v.speed<=0){stopTick=i;break}
  }
  if(!stopTick)return {stop:null,distance:null,terminal:v.speed,peakDecel,noseDown}
  const held=structuredClone(v),repress=structuredClone(v)
  let lastOutside=0,reverseTick=v.speed<0?0:null,repressTick=null
  for(let i=1;i<=2*hz;i++){
    step(held,input)
    if(held.speed<0&&reverseTick===null)reverseTick=i
    step(repress,i<=6?{}:input)
    if(i>6&&repress.speed<0&&repressTick===null)repressTick=i-6
    step(v,{})
    const angle=pitch()
    noseDown=max(noseDown,angle)
    noseUp=max(noseUp,-angle)
    if(abs(angle)>.05)lastOutside=i
  }
  return {stop:stopTick*dt,distance,peakDecel,noseDown,noseUp,
    settle:lastOutside===2*hz?null:(lastOutside+1)*dt,
    heldSpeed:held.speed,reverseDelay:reverseTick===null?null:reverseTick*dt,
    repressSpeed:repress.speed,repressDelay:repressTick===null?null:repressTick*dt}
}
function straight(kind,start,surface,grade){
  const make=()=>car(kind,start,surface,grade)
  return {start,surface,grade,coast:coast(make()),S:brake(make(),pedal),space:brake(make(),hand)}
}

function turn(kind,mode,surface){
  const tight=mode==='u',lane=mode==='lane'
  const start=tight?5:min(lane?25:16,roadSpecs[kind].speed*.9)
  const v=car(kind,start,surface)
  let x=0,z=0,yaw=0,peakYaw=0,peakSlip=0,peakSide=0,peakSpin=0,lastSlide=0
  let ticks=0,completed=false
  for(let i=0;i<hz*(tight?24:3);i++){
    const old=v.yaw
    if(tight)step(v,{x:-1,z:+(v.speed<=start)})
    else if(lane)step(v,{x:i<5?-1:i<9?0:i<14?1:0,z:1})
    else step(v,i<10?{...hand,x:-1}:gas)
    const vel=velocity(v)
    x+=vel.x*dt;z+=vel.z*dt
    yaw+=atan2(sin(v.yaw-old),cos(v.yaw-old))
    peakYaw=max(peakYaw,abs(yaw))
    peakSpin=max(peakSpin,abs(v.spin))
    peakSlip=max(peakSlip,v.slip)
    peakSide=max(peakSide,abs(v.lateral))
    if(abs(v.lateral)>.1||abs(v.spin)>.05)lastSlide=i+1
    ticks=i+1
    if(tight&&abs(yaw)>=Math.PI){completed=true;break}
  }
  const result={start,time:ticks*dt,x,z,yaw:yaw*deg,peakYaw:peakYaw*deg,peakSpin,peakSlip,
    peakSide,endSide:v.lateral,endSpin:v.spin,endSpeed:v.speed}
  if(tight)result.turnHalfWidth=completed?abs(x)/2:null
  else result.recovery=lastSlide===ticks?null:max(0,lastSlide+1-(lane?14:10))*dt
  return result
}
function sample(kind){
  const c=chassis[kind],limit=roadSpecs[kind].speed
  const runs=[],turns={}
  for(const surface of ['asphalt','wet']){
    for(const grade of [0,.1,-.1])runs.push(straight(kind,8,surface,grade))
    if(limit>=20)runs.push(straight(kind,20,surface,0))
    turns[surface]=Object.fromEntries(['u','lane','drift'].map(m=>[m,turn(kind,m,surface)]))
  }
  return {kind,drive:c.label,frontDriveFraction:c.ratio,mass:c.mass,wheelbase:c.base,limit,
    releaseShift:releaseShift(kind),runs,turns}
}
const conditions={
  hz,scope:'drive() inputs on an isolated plane, one driver, default cargo and tyres. No map contacts, network or renderer.',
  units:'m, s, m/s, m/s², kg. Yaw and dynamic pitch in degrees, spin in rad/s, slip is the simulation index.',
  straight:'8 m/s all types. Also 20 m/s if rated >=20. grade is drive() signed rise/run, positive uphill. Trapezoidal speed integral.',
  coast:'Neutral input for 5 s, speeds at each second. maxDrop is largest signed speed loss in one tick.',
  releaseShift:'Flat dry W+Shift from rest for 8 s, then W alone for 2 s. initial, first, final refer to Shift release. releaseBoth coasts from same state.',
  brake:'S is z=-1. Space is brake+jump. First nonpositive speed within 12 s. At stop branch to hold, release, or release 6 ticks then press again. Speeds after 2 s.',
  reverse:'reverseDelay counts from stop with input held. repressDelay counts from second press. Null for no reversal.',
  settle:'After release, first sampled time pitch stays within ±0.05° through 2 s. noseDown and noseUp are positive magnitudes.',
  u:'Full lock, W when speed <=5. turnHalfWidth is half lateral displacement at first 180°, approximate centreline radius.',
  lane:'W with 5 ticks left, 4 centred, 5 opposite, centred to 3 s. Initial min(25,90% rated).',
  drift:'Space+full lock for 10 ticks, W straight to 3 s. Initial min(16,90% rated).',
  recovery:'Seconds from end of steering until lateral speed <=0.1 m/s and spin <=0.05 rad/s through end. Null if event not observed.'
}
const cars=Object.keys(roadSpecs).map(sample)
console.log(JSON.stringify({conditions,cars},(key,n)=>{
  if(typeof n!=='number')return n
  if(!Number.isFinite(n))throw Error('Invalid '+key)
  return Math.round(n*1e5)/1e5
}))
