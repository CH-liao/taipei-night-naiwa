import test from 'node:test'
import assert from 'node:assert/strict'
import {driverPrediction,displayDrive} from '../public/driver-prediction.js'
import {motorBank} from '../public/fleet-sound.js'
import {suspension} from '../public/roadside.js'
import {World} from '../sim.js'
import {drive,resetDrive,velocity} from '../public/driving.js'
import {roadSpecs,vehiclePerformance,vehiclePose,tach,setVehicleHealth,vehicleHealth} from '../public/rules.js'

const {abs,atan2,sin,cos,max,min,hypot,PI}=Math
const kinds=Object.keys(roadSpecs)
const car=(kind,speed=0,extra={})=>{
  const v={kind,x:0,z:0,y:0,yaw:0,hp:roadSpecs[kind].hp,surface:'asphalt',...extra}
  resetDrive(v)
  v.speed=speed
  return v
}
function stop(kind,speed,hand,extra={}){
  const v=car(kind,speed,extra)
  let metres=0,ticks=0,pitch=0
  while(v.speed>0&&ticks<1800){
    const before=v.speed
    drive(v,hand?{z:1,sprint:true,brake:true}:{z:-1},1/120)
    pitch=max(pitch,vehiclePose(v).pitch)
    metres+=(before+v.speed)/240
    ticks++
  }
  return {seconds:ticks/120,metres,pitch}
}
const steer=(kind,run,surface='asphalt',damage={})=>{
  const spec=roadSpecs[kind]
  const tight=run==='u',cross=run==='turn',boost=run==='lane'||run==='weave'
  const start=tight?5:cross?9:run==='lane'?spec.speed*.9:run==='tap'?8:min(spec.speed*.72,20)
  const v=car(kind,start,{surface,...damage})
  const n=tight||cross?720:run==='lane'?54:run==='tap'?3:run==='drift'?12:90
  let total=0,peakSlip=0,peakSide=0,peakSpin=0,peakYaw=0,time=0,maxX=0,maxZ=0,overshoot=0
  for(let i=0;i<n;i++){
    const x=run==='lane'?i<5?-1:i<9?0:i<14?1:0:run==='weave'?(i/13|0)%2?1:-1:-1
    const z=tight||cross?+(v.speed<=start):1
    const yaw=v.yaw
    drive(v,{x,z,sprint:boost,brake:run==='drift'&&i<10},1/30)
    total+=atan2(sin(v.yaw-yaw),cos(v.yaw-yaw))
    const vel=velocity(v)
    v.x+=vel.x/30;v.z+=vel.z/30
    time=(i+1)/30
    maxX=max(maxX,abs(v.x));maxZ=max(maxZ,abs(v.z))
    peakYaw=max(peakYaw,abs(total));peakSpin=max(peakSpin,abs(v.spin))
    peakSlip=max(peakSlip,v.slip)
    peakSide=max(peakSide,abs(v.lateral))
    if(run==='lane'&&i>15)overshoot=max(overshoot,-total)
    if(tight&&total>=PI||cross&&total>=PI/2)break
  }
  return {time,x:v.x,z:v.z,maxX,maxZ,peakYaw,peakSpin,peakSlip,peakSide,overshoot,yaw:total,speed:v.speed,spin:v.spin,lateral:v.lateral,steer:v.steer}
}

function sample(kind){
  const speed=roadSpecs[kind].speed
  const brakes=[8,...(speed>=20?[20]:[]),speed*.93].map(from=>({from,service:stop(kind,from,false),hand:stop(kind,from,true)}))
  const u=steer(kind,'u'),corner=steer(kind,'turn'),tap=steer(kind,'tap'),lane=steer(kind,'lane'),weave=steer(kind,'weave'),drift=steer(kind,'drift')
  return {kind,brakes,uWidth:u.maxX,uTime:u.time,cornerReach:corner.maxZ,cornerTime:corner.time,tapYaw:tap.yaw,weaveSlip:weave.peakSlip,weaveSide:weave.peakSide,driftSlip:drift.peakSlip,driftYaw:drift.yaw,lanePeak:lane.peakYaw,laneOffset:lane.x,laneSlip:lane.peakSlip,laneSide:lane.peakSide,laneFinal:lane.yaw,laneFinalSpin:lane.spin}
}

for(const kind of kinds)test('solo handling · '+kind,t=>{
  const s=roadSpecs[kind],data=sample(kind)
  t.diagnostic(JSON.stringify(data,(_,v)=>typeof v==='number'?Math.round(v*100000)/100000:v))
  assert.ok(data.tapYaw>0&&data.tapYaw<(kind==='spider'?.065:.06))
  assert.ok(data.uTime<24&&data.cornerTime<24)
  assert.ok(data.lanePeak<.3&&abs(data.laneFinal)<.08&&abs(data.laneFinalSpin)<.001)
  assert.ok(data.laneOffset>0)
  for(const {service,hand} of data.brakes){
    assert.ok(service.seconds>0&&hand.seconds>0)
    assert.ok(service.metres>0&&service.metres<hand.metres)
    assert.ok(service.pitch>0&&hand.pitch>0)
  }
  // A complete stop on the service brake, even while W remains held.
  for(const grade of [-.28,0,.28]){
    for(const surface of ['asphalt','wet']){
      const v=car(kind,8,{grade,surface})
      let parked=false
      for(let j=0;j<150;j++){
        drive(v,{footBrake:true,sprint:true,z:0},1/30)
        assert.equal(v.braking,1)
        assert.equal(v.power,0)
        assert.ok(v.speed>=0)
        if(parked)assert.equal(v.speed,0)
        parked=v.speed===0
      }
      assert.ok(parked)
      drive(v,{z:1},1/30)
      assert.ok(v.speed>0&&v.braking===0)
    }
  }
  // Brake to reverse, then hold both keys and finally hold Space in gear.
  const v=car(kind,2)
  let stopFrames=0
  for(let i=0;i<45;i++){
    drive(v,{z:-1},1/30)
    if(!v.speed)stopFrames++
    if(v.speed<0)assert.ok(stopFrames>0)
  }
  assert.ok(stopFrames>0)
  assert.ok(v.speed<0)
  for(let i=0;i<90;i++)drive(v,{z:1,sprint:true,brake:true},1/30)
  assert.equal(v.speed,0)
  assert.equal(v.handbrake,true)
  assert.equal(v.braking,1)
  const wet=stop(kind,8,false,{surface:'wet'})
  assert.ok(wet.metres>data.brakes[0].service.metres)
  const both=car(kind,8),single=car(kind,8)
  for(let i=0;i<10&&single.speed;i++){
    drive(both,{footBrake:true},1/30)
    drive(single,{z:-1},1/30)
    assert.ok(abs(single.speed-both.speed)<1e-6)
  }
  // Catalogue specs stay fixed. Severe damage limits available torque until repair.
  const damage={front:1,left:1,right:.12,rear:.7}
  const flat={punctures:1,pressure:[0,1,1,1],frontWing:1,lightsBroken:15}
  const depleted={damage,...flat}
  setVehicleHealth(depleted,.01)
  assert.equal(vehicleHealth(depleted),.01)
  const variants=[{hp:s.hp*.42,damage},{hp:1,damage,...flat},flat,depleted]
  const base=car(kind,6,{mod:2,kit:8192})
  const others=variants.map(extra=>({...base,...extra}))
  for(const a of others)assert.deepEqual(vehiclePerformance(a),vehiclePerformance(base))
  for(let i=0;i<120;i++){
    const input={z:i<90?1:-1,x:i<25?.4:i<45?-.8:0,sprint:i<60,brake:i>=61&&i<67}
    drive(base,input,1/30)
    for(const a of others){
      drive(a,input,1/30)
      for(const k of ['speed','spin','yaw','lateral','accel','power','steer','braking','slip']){
        if(a.hp>=s.hp*.42)assert.equal(a[k],base[k])
        else assert.ok(Number.isFinite(a[k]))
      }
      if(i===0&&a.hp<s.hp*.42)assert.ok(a.speed>6&&a.speed<base.speed)
      if(i===89)assert.ok(a.speed>0)
    }
  }
  // A removed or sunken shell is distinct from zero working condition.
  const wreck=car(kind,4,{hp:0,sinking:5})
  drive(wreck,{z:1,x:1,sprint:true},1/30)
  assert.equal(wreck.speed,0)
  assert.equal(wreck.power,0)
})

test('single driver · differential steering unwinds after a sustained countersteer',()=>{
  for(const kind of ['tank','excavator']){
    const v=car(kind,roadSpecs[kind].speed*.9)
    for(let i=0;i<65;i++){
      drive(v,{z:1,sprint:true,x:i<14?-1:i<18?0:i<32?1:0},1/30)
      v.x+=velocity(v).x/30
    }
    assert.ok(v.x>2&&v.x<6)
    assert.ok(abs(v.yaw)<.09)
    assert.equal(v.spin,0)
  }
})
test('single driver · combined pedals, brake lamps and the first predicted step agree',()=>{
  const w=new World(),p=w.add('p','駕駛')
  const v=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats[0])
  w.vehicles=[v];w.npcs=[];w.craft=[];w.shops=[];w.items=[]
  Object.assign(v,{x:-448,y:0,z:-767,yaw:0,speed:15,park:false,surface:'asphalt'})
  w.board(p,v,0)
  w.input('p',{});w.step(1/30) // use the actual surface at the test site
  const pred=driverPrediction()
  pred.receive(p,0,w.tick,true,[v],new Map())
  const both={footBrake:true,z:0,sprint:true,seq:1}
  pred.send(both,0)
  const visual=pred.frame(1/30,both,p,33)
  w.input('p',both);w.step(1/30)
  assert.equal(v.braking,1)
  assert.equal(visual.braking,1)
  assert.ok(v.speed>13&&v.speed<15)
  assert.ok(abs(visual.speed-v.speed)<.001)
  assert.match(tach(v),/制動/)
  const copy={...v}
  displayDrive(new Map([[v.id,copy]]),pred.frame(1/30,{z:1,brake:true},p,66))
  assert.match(tach(copy),/手煞/)
  assert.equal(v.handbrake,false)
  w.input('p',{z:1,brake:true});w.step(1/30)
  assert.match(tach(v),/手煞/)
  w.input('p',{});w.step(1/30)
  assert.ok(!v.braking&&!v.handbrake)
})
test('flat tyres compress a sprung corner without shifting the underlying road',()=>{
  for(const kind of ['apex','bike','bus','f1']){
    const a=car(kind,8,{_:{},spring:0,pitchRoad:0,bankRoad:0,x:20,z:5})
    const b={...a,_:{},pressure:[0,1,1,1],punctures:1}
    for(let i=0;i<24;i++){
      for(const v of [a,b]){
        const old={x:v.x,y:v.y,z:v.z}
        v.y=0;v.z+=.22
        suspension(v,roadSpecs[kind],old,3,1/30)
      }
      assert.equal(b.y-b.spring,a.y-a.spring)
      assert.ok(abs(b.y-a.y)<.08&&abs(b.bankRoad-a.bankRoad)<.13)
      if(i===23){
        if(roadSpecs[kind].axles[0][0])assert.ok(b.spring<a.spring&&abs(b.bankRoad-a.bankRoad)>.001)
        else assert.deepEqual(vehiclePose(a),vehiclePose(b))
      }
    }
  }
})
test('pedal and rear lock use separate sounds, no brake while jumping or at rest',()=>{
  const events=[]
  const param=()=>({setTargetAtTime(){}})
  const node=()=>({gain:param(),frequency:param(),connect:x=>x,start(){}})
  const ctx={createGain:node,createOscillator:node,createBiquadFilter:node,createBufferSource:node}
  const bank=motorBank(ctx,{},node(),(name,volume)=>events.push([name,volume]))
  const v=car('sedan',20)
  const step=(input,t)=>{
    drive(v,input,1/30)
    bank(v,roadSpecs[v.kind],t,!!input.brake,false,t)
  }
  step({z:-1},.1)
  step({brake:true},.2)
  assert.deepEqual(events.map(e=>e[0]),['brake','skid'])
  assert.ok(events.every(([,vol])=>vol>.35&&vol<=1))
  resetDrive(v);step({brake:true},1)
  Object.assign(v,{kind:'buggy',speed:9})
  step({z:1,sprint:true,brake:true,jump:true},2)
  assert.equal(events.length,2)
})
