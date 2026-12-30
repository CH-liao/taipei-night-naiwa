// Offline, one local driver. Supply an optional source directory to replay the same trial on an older tree.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function audit(root='.'){
  const from=file=>import(pathToFileURL(resolve(root,file)))
  const {roadSpecs}=await from('public/rules.js')
  const {drive,resetDrive,velocity,blockedByWall,carsTouch}=await from('public/driving.js')
  const {World}=await from('sim.js')
  const {driverPrediction}=await from('public/driver-prediction.js')
  const {roads,walls,poles}=await from('public/map.js')
  const {moveBody}=await from('public/rules.js')
  const {abs,hypot,min,max,atan2,sin,cos,PI}=Math
  const dt=1/30
  function rig(kind,speed=0){
    const v={id:'trial',yaw:0,x:-64,y:0,z:144,kind,hp:roadSpecs[kind].hp,seats:['p'],surface:'asphalt',_:{}}
    resetDrive(v);v.speed=speed
    return v
  }
  const driver={id:'p',seat:0,hp:100,vehicle:'trial'}
  function gap(ms,speed){
    const motor=driverPrediction(),v=rig('sedan',speed)
    v.yaw=PI/2
    motor.receive(driver,0,0,true,[v])
    const x=v.x
    v.x+=8.23
    motor.receive(driver,ms,Math.round(ms*30/1000),false,[v])
    const shown=motor.frame(1/60,{},driver,ms)
    return shown.x-x
  }
  function measure(kind){
    const s=roadSpecs[kind]
    function turn(z,sprint,brake,side){
      const v=rig(kind,brake?min(s.speed,13):0)
      let yaw=0,first=null,minRoll=Infinity
      for(let i=0;i<45;i++){
        const a=v.yaw
        drive(v,{z,sprint,x:side,brake},dt)
        yaw+=atan2(sin(v.yaw-a),cos(v.yaw-a))
        if(first==null&&abs(v.spin)>1e-5)first=(i+1)*1000*dt
        if(i>=15)minRoll=min(minRoll,z*v.speed)
      }
      return {z,sprint,brake,side,first,yaw,speed:v.speed,minRoll}
    }
    function circle(reverse){
      const v=rig(kind,reverse?-5:5)
      let yaw=0,r=0,time=0
      for(let i=0;i<900&&abs(yaw)<PI;i++){
        const a=v.yaw
        drive(v,{z:abs(v.speed)<=5?(reverse?-1:1):0,x:1},dt)
        yaw+=atan2(sin(v.yaw-a),cos(v.yaw-a))
        v.x+=velocity(v).x*dt;v.z+=velocity(v).z*dt
        r=max(r,abs(v.z-144))
        time+=dt
      }
      return {yaw,r,time}
    }
    const v=rig(kind),target=min(s.speed*.8,15)
    let t=0,stop=0
    while(v.speed<target&&t<15){drive(v,{z:1},dt);t+=dt}
    const speed=v.speed
    for(let j=0;j<300&&v.speed>0;j++){
      const old=v.speed
      drive(v,{footBrake:true},dt)
      stop+=(old+v.speed)*dt/2
    }
    const combinations=[-1,1].flatMap(x=>[turn(1,false,false,x),turn(1,true,false,x),turn(1,false,true,x),turn(-1,false,false,x)])
    return {kind,combinations,speed,seconds:t,stop,radius:circle(false),back:circle(true),sweeps:[15,24,30,60,90,120].flatMap(hz=>[false,true].map(panel=>sweep(kind,hz,panel)))}
  }
  function obstacle(speed,hz){
    const w=new World(),p=w.add('p','試車')
    const v=w.vehicles.find(q=>q.kind==='sedan'&&!q.seats[0])
    const pole=poles.find(b=>b.x===6.86&&b.z===-24)
    Object.assign(v,{x:pole.x,z:pole.z-roadSpecs.sedan.d/2-.35,y:0,yaw:0,speed,park:false})
    w.vehicles=[v];w.actors=[p];w.craft=[];w.npcs=[];w.shops=[]
    w.board(p,v,0,true)
    const local=driverPrediction(),snapshot={...v},changes=new Map()
    local.receive(p,0,0,true,[snapshot],changes)
    for(let i=0;i<6;i++){w.time+=dt;w.input(p.id,{z:1});w.carStep(v,dt)}
    let body
    for(let i=1;i<=hz/5;i++)body=local.frame(1/hz,{z:1},p,i*1000/hz)
    return {speed,hz,gap:hypot(body.x-v.x,body.z-v.z),motor:body.speed,server:v.speed,fallen:w.poles.size,mutated:changes.size}
  }
  // Exercise an entire frame at each display rate. Unlike the stationary
  // inventory above, these probes start clear of a 13 cm shaft at top speed.
  // The adjacent pole has a wider signal head at 2.31 m. For tall
  // cabs it deliberately exercises a pre-existing overlap on arrival.
  function sweep(kind,hz,panel){
    const s=roadSpecs[kind],v=rig(kind,s.speed),motor=driverPrediction()
    // Tall mechs and monster trucks would start inside the cross-arm. Approach the same
    // diameter post from its unobstructed side at the opposite corner.
    const clearArm=(kind==='mech'||kind==='mammoth')&&!panel
    const shaftZ=clearArm?-6.85:6.85
    Object.assign(v,{x:panel||clearArm?6.85:-6.85,z:shaftZ-.065-s.d/2-.04})
    const embedded=!!blockedByWall(v,s)
    motor.receive(driver,0,0,true,[v],new Map())
    const body=motor.frame(1/hz,{z:1},driver,1000/hz)
    // An intact pole still stops a vehicle. Only passage after a predicted
    // breakaway of this exact shaft is permitted by the sweep.
    const pole=walls.find(b=>b.style==='signalPost'&&b.x===v.x&&b.z===shaftZ)
    const fell=body._.fallen?.has(pole.signal)??false
    return {hz,panel,embedded,fell,penetration:!!blockedByWall(body,s)||!fell&&body.z+s.d/2>shaftZ-.065+1e-6}
  }
  function count(){
    const v=rig('bike')
    let signals=0,considered=0,missed=0
    const posts=walls.filter(b=>b.style==='signalPost')
    for(const post of posts){
      Object.assign(v,{x:post.x,z:post.z})
      if(blockedByWall(v,roadSpecs.bike))signals++
    }
    const types={}
    for(const b of walls){
      if(b.cuts||b.style==='deck'||b.h<=.01)continue
      Object.assign(v,{x:b.x,z:b.z,y:b.base})
      considered++
      const type=b.style||'core'
      types[type]=(types[type]||0)+1
      if(!blockedByWall(v,roadSpecs.bike))missed++
    }
    const landing={x:-96,y:0,z:-7}
    let clear=true
    for(let i=0;i<91;i++)if(!moveBody(landing,-.1,0,.46)){clear=false;break}
    return {signals,expected:roads.length**2*4,landingClear:clear,considered,missed,types}
  }
  const high=rig('bike'),truck=rig('semi')
  high.y=2.55
  return {all:Object.keys(roadSpecs).map(measure),gapNormal:gap(100,0),gapLateMoving:gap(333,25),
    posts:[15,30,60,90,120].map(hz=>obstacle(23,hz)),stackedOverlap:!!carsTouch(truck,high),map:count()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(await audit(process.argv[2]),(_,n)=>typeof n==='number'?Math.round(n*1e6)/1e6:n,2))
}
