import test from 'node:test'
import assert from 'node:assert/strict'
import {radarMotion} from '../public/radar-motion.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {craftSpecs,throwPreview,weapons} from '../public/rules.js'
import {transferPlan,transferPose} from '../public/boarding.js'
import {fleetControls} from '../public/fleet-craft-physics.js'
import {World} from '../sim.js'
import {drive,resetDrive} from '../public/driving.js'

for(const syncHz of [15,30])for(const fps of [60,120,144])test('radar samples '+syncHz+' Hz at '+fps+' FPS',t=>{
  const room={syncHz},track=radarMotion()
  const runner={id:'p',x:400,y:0,z:-940,hp:100},jet={...runner,id:'c',y:200,seats:['a'],speed:100}
  let count=0,max=0,old=0
  for(let i=0;i<fps*2;i++){
    const time=i/fps,packet=Math.floor(time*syncHz)
    room.tick=packet*30/syncHz;room.radarAt=packet*1000/syncHz
    track.frame(room,time*1000)
    for(const [v,speed] of [[runner,6],[jet,100]]){
      v.x=400+speed*packet/syncHz
      const {x}=track.at(v)
      if(packet){
        max=Math.max(max,Math.abs(x-400-speed*time))
        old=Math.max(old,Math.abs(v.x-400-speed*time))
      }
    }
    count++
  }
  assert.ok(max<.00001)
  track.frame(room,2130)
  assert.ok(track.at(jet).x<=jet.x+100/syncHz+.0001)
  room.tick+=2;room.radarAt=2140;track.frame(room,2140)
  jet.speed=0;jet.x=880
  assert.equal(track.at(jet).x,880)
  t.diagnostic(JSON.stringify({count,max,old}))
})
test('radar stops at the 101 podium and resets after a seat change, death and teleport',()=>{
  const r=radarMotion(),room={syncHz:15},v={id:'c1',hp:100,x:528,z:-110,seats:['a'],speed:95}
  function packet(k,z){
    room.tick=k*2;room.radarAt=k*1000/15
    r.frame(room,room.radarAt+65)
    v.z=z-15
    return r.at(v).z+15
  }
  packet(0,-95)
  const predicted=packet(1,-101)
  assert.ok(predicted< -101&&predicted>= -104.2)
  v.seats[0]='b'
  assert.equal(packet(2,-99),-99)
  v.hp=0;packet(3,-97);v.hp=100
  assert.equal(packet(4,-95),-95)
  assert.equal(packet(5,500),500)
})

for(const [kind,km] of Object.entries({jet:425,mirage:527,stealth:534,vtol:429})){
  test(kind+' cap, boost and progressive sink',()=>{
    for(const k of [90,149,150,151,km]){
      const v=Object.assign(parkedCraft({kind,x:400,z:-940,yaw:Math.PI/2},33),{grounded:false,speed:k/3.6,rpm:1,mode:1,deploy:1,y:200})
      const step=input=>navigate(v,{flight:true,...input},1/30,[],assert.fail,()=>true)
      for(let i=0;i<45;i++)step({z:k/km})
      assert.ok(Math.abs(v.speed*3.6-k)<.01)
      if(k>=150)assert.equal(v.vy,0)
      else if(k===149)assert.ok(v.vy<0&&v.vy>-.05)
      else assert.ok(v.vy< -1.5)
      const peak={jet:510,mirage:607,stealth:614,vtol:509}[kind]
      v.boost=.8;v.lateral=22;v.mod=3
      for(let i=0;i<42;i++){
        step({z:1,x:.3,sprint:true})
        const cap=km+(peak-km)*(v.boost?1:(v.boostFade||0)/.38)
        const actual=Math.hypot(v.speed,v.lateral)*3.6
        assert.ok(actual<=cap+.001)
        if(i===16)assert.ok(Math.abs(actual-peak)<.01)
        if(i===41)assert.ok(actual<=km+.001)
      }
    }
  })
  test(kind+' rear and wingtip approaches clear the fuselage, including reversed exits',()=>{
    const {w,d}=craftSpecs[kind]
    for(const yaw of [0,.87,-2.8])for(const out of [false,true])for(const side of [0,-1,1]){
      const v=parkedCraft({kind,x:460,z:-940,yaw},8),c=Math.cos(yaw),s=Math.sin(yaw)
      for(const [x,z] of [[side*w*.32,-d/2-.6],[side<0?-w/2-.4:w/2+.4,-1]]){
        const plan=transferPlan(v,0,{x:v.x+c*x+s*z,y:0,z:v.z-s*x+c*z,yaw},out,0)
        const seconds=plan.lead.seconds
        for(let t=0;t<seconds;t+=.025){
          const p=transferPose(plan,v,out?plan.duration-t:t)
          const u=Math.abs(c*(p.x-v.x)-s*(p.z-v.z)),f=s*(p.x-v.x)+c*(p.z-v.z)
          if(f<1&&f> -d/2)assert.ok(u>w/2+.15,[kind,u,f].join(' '))
        }
      }
    }
  })
}
test('rotary hover response, reversal, release',()=>{
  for(const speed of [0,30,205/3.6]){
    const v=Object.assign(parkedCraft({kind:'gunship',x:400,z:-940,yaw:0},30),{grounded:false,rpm:1,speed,y:100})
    let sum=0
    const step=x=>{v.speed=speed;fleetControls(v,{x,z:speed?1:0,flight:true},1/60);sum+=v.spin/60}
    for(let n=0;n<160;n++)step(-1)
    assert.ok(sum>Math.PI)
    const initial=sum
    for(let n=0;n<60;n++)step(0)
    assert.ok(sum-initial<.17&&Math.abs(v.spin)<.001)
    for(let n=0;n<25;n++)step(1)
    assert.ok(v.spin< -1)
  }
})
test('full and light throws meet the requested reach and steep downward throws stay short',()=>{
  for(const [weapon,light,full,peak] of [[7,14.41,20.03,26.44],[8,14.11,22.9,33.57],[22,13.39,20.51,23.76],[23,9.78,14.02,23.47]]){
    const p={id:'me',weapon,x:400,y:0,z:-940,yaw:Math.PI/2}
    const dist=(charge,pitch)=>throwPreview(p,{vehicles:[],players:[],npcs:[],craft:[]},{charge,pitch}).end.x-p.x
    assert.ok(dist(0,0)>=light*2.5&&dist(1,0)>=full*2.5)
    assert.ok(Math.max(...Array.from({length:65},(_,j)=>dist(1,j/60-.24)))>=Math.max(peak*2.5,weapons[weapon].range))
    assert.ok(dist(0,-1.3)<5)
  }
})
test('race launches, corner exits, steady turn radius and braking with steering',()=>{
  for(const [kind,surface,launch,exit,radius] of [['f1','asphalt',1.6,1.12,21],['rally','asphalt',1.6,1.22,26],['rally','gravel',1.7,1.32,28]]){
    const car=km=>{
      const v={kind,surface,x:0,y:0,z:0,yaw:0,hp:320}
      resetDrive(v);v.speed=km/3.6
      return v
    }
    for(const [km,target,x,time] of [[0,100,0,launch],[70,140,.25,exit]]){
      const v=car(km)
      for(let i=0;i<time*60;i++)drive(v,{z:1,x},1/60)
      assert.ok(v.speed*3.6>=target)
    }
    const v=car(90)
    for(let i=0;i<180;i++){v.speed=25;drive(v,{z:1,x:1},1/60)}
    assert.ok(25/Math.abs(v.spin)<radius)
    const braking=car(135)
    for(let i=0;i<45;i++)drive(braking,{z:-1,x:.6},1/60)
    assert.ok(braking.speed<33&&Math.abs(braking.yaw)>.08)
  }
})
test('fighters overtake straight targets but lose sharp crossing and turning targets',()=>{
  for(const kind of ['jet','stealth','vtol','mirage'])for(const [speed,yaw,spin] of [[90,Math.PI/2,0],[100,0,0],[76,-Math.PI/2,.4],[130,Math.PI/2,0]]){
   const dt=1/30,w=new World(),a=w.add('a','Alpha'),b=w.add('b','Bravo')
   const v=parkedCraft({kind,x:500,y:120,z:-830,yaw:0},900)
   v.grounded=false;v.speed=114
   const other=Object.assign(parkedCraft({kind:'jet',x:500,y:120,z:-726,yaw},902),{speed,spin,grounded:false})
   w.craft=[v,other];w.vehicles=[];w.npcs=[];w.shops=[]
   w.board(a,v,0,true); w.board(b,other,0,true);w.actors=[a,b]
   a._.input={aim:true,lockRay:{aim:true,yaw:0,pitch:0},coax:true}
   for(let i=0;i<30;i++)w.flightLock(v,a,w.craft,dt)
   a._.launch=true;w.flightLock(v,a,w.craft,dt)
   const g=w.projectiles.at(-1)
   for(let i=0;i<200;i++){
    other.yaw+=spin*dt;other.z+=speed*dt*Math.cos(other.yaw);other.x+=speed*dt*Math.sin(other.yaw)
    if(!w.boltStep(g,dt))break
   }
   const burst=w.events.find(e=>e.type==='burst')
   assert.ok(burst)
   assert.equal(burst.target,speed===100||speed===130?other.id:null)
   if(speed===90||spin)assert.equal(g.target,null)
  }
})
