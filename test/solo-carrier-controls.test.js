import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {stationStep,escortStep} from '../mounted-guns.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {gunOf,gunPose} from '../public/gunnery.js'
import {drive,resetDrive} from '../public/driving.js'
import {roadSpecs} from '../public/rules.js'
import {dashLimit,dashSpeed} from '../public/dash-speed.js'
import {impactImpulse,impactOffset} from '../public/impact-feedback.js'
import {emergencyExit,specialMovement} from '../recovery.js'
import {transferPose,transferPlan} from '../public/boarding.js'
const dt=1/30
function flight(kind){
  const w=new World(),p=w.add('a','solo')
  const v=Object.assign(parkedCraft({kind,x:400,z:-940,yaw:0},320),{grounded:false,y:120,rpm:1,extension:1})
  w.actors=[p];w.vehicles=[];w.npcs=[];w.craft=[v]
  w.board(p,v,0,true)
  const move=(input,n=1)=>{for(let j=0;j<n;j++)navigate(v,{flight:true,...input},dt,[],()=>{},()=>true)}
  return {w,p,v,move}
}
for(const [axis,sign] of [['x',1],['x',-1],['z',1],['z',-1]])test('five seconds to return beyond '+axis+sign+', timer resets and a single blast kills the crew',()=>{
  const {w,v,p}=flight('heli')
  const passenger=w.add('b','crew')
  w.board(passenger,v,1,true)
  const step=n=>{for(let j=0;j<n;j++){w.time+=dt;w.craftStep(v,[v],dt)}}
  v[axis]=1500*sign
  step(1)
  assert.ok(!v.flightDeadline)
  v[axis]=1502*sign
  step(90)
  assert.ok(v.flightDeadline>w.time)
  const frame=w.snapshot().craft.find(c=>c.id===v.id)
  assert.equal(frame.flightDeadline,v.flightDeadline)
  v[axis]=1499*sign
  step(1)
  assert.equal(v.flightDeadline,0)
  v[axis]=1502*sign
  step(151)
  assert.ok(v.hp&&p.hp&&passenger.hp)
  step(1)
  assert.ok(v.destroyed&&!v.hp&&!p.hp&&!passenger.hp)
  assert.ok(!p.vehicle&&!passenger.vehicle&&v.seats.every(id=>!id))
  assert.equal(p.death.cause,'boundary')
  assert.equal(p[axis],v[axis])
  step(3)
  assert.equal(w.events.filter(e=>e.type==='boom'&&e.wreck===v.id).length,1)
})
test('emergency exit outside the map keeps the deadline until the pilot returns',()=>{
  const {w,v,p}=flight('ufo')
  v.x=1570
  w.craftStep(v,[v],dt)
  assert.ok(emergencyExit(w,p,v))
  assert.ok(p.parachute&&p.flightDeadline===v.flightDeadline)
  w.time=5+dt
  w.playerStep(p,dt)
  assert.equal(p.hp,0)
  assert.equal(p.death.cause,'boundary')
})
test('gravity ball travels 225 m/s, ends at 330 m, catches a hull between ticks',()=>{
  for(const hit of [false,true]){
    const {w,p,v}=flight('ufo2')
    w.input(p.id,{fire:true,yaw:0,pitch:0,flight:true})
    stationStep(w,v,[v],dt)
    const g=w.projectiles.at(-1),start={...g}
    if(hit)w.craft.push(Object.assign(parkedCraft({kind:'heli',x:g.x,z:g.z+61,yaw:0},14),{grounded:false,y:g.y-.4}))
    assert.ok(g.gravityOrb&&Math.abs(Math.hypot(g.vx,g.vy,g.vz)-225)<.001)
    let n=0
    while(!g.field&&n++<48)w.projectileStep(g,dt)
    const distance=Math.hypot(g.x-start.x,g.y-start.y,g.z-start.z)
    assert.ok(hit?distance>50&&distance<63:Math.abs(distance-330)<.02)
    if(!hit)assert.equal(n,44)
    assert.equal(g.field,'gravity');assert.equal(g.fuse,2)
  }
})
for(const aim of [false,true])test('bike confirmed '+(aim?'seeker':'machine gun')+' shot limits, coasting, boost, HUD and low speed',()=>{
  const {w,v,p,move}=flight('hoverbike')
  move({z:1,aim},120)
  assert.equal(Math.round(v.speed*3.6),175)
  const shoot=()=>{
    w.time+=dt
    w.input(p.id,{yaw:0,pitch:0,coax:aim,fire:true,flight:true,z:1})
    stationStep(w,v,[v],dt)
    w.flightLock(v,p,[v],dt)
  }
  shoot()
  if(aim)assert.equal(w.projectiles.at(-1)?.kind,'bolt')
  else assert.equal(w.events.at(-1).voice,'mountedMG')
  assert.equal(v.speed*3.6,150)
  move({aim,fire:true,z:1,nitro:true},40)
  assert.equal(Math.round(v.speed*3.6),230)
  assert.equal(Math.round(dashLimit(v)*3.6),230)
  assert.ok(Math.abs(230-dashSpeed(v,true,false,1))<=2)
  move({z:1,aim},80)
  assert.equal(dashLimit(v)*3.6,175)
  assert.equal(Math.round(v.speed*3.6),175)
  w.time+=10;v.speed=2;shoot()
  assert.equal(v.speed,2)
})
test('armed helicopter cruises at 225.5 and boosts to 313.5 even with upgrades',()=>{
  for(const mod of [0,2]){
    const {v,move}=flight('gunship')
    Object.assign(v,{mod,kit:mod?2048:0,ignition:true,spoolActive:true})
    move({z:1},210)
    assert.equal(Math.round(v.speed*3.6),226)
    move({z:1,nitro:true},15)
    assert.equal(Math.round(Math.hypot(v.speed,v.lateral)*3.6),314)
    assert.equal(Math.round(dashLimit(v)*3.6),314)
    const samples=Array.from({length:50},(_,i)=>dashSpeed(v,true,false,i/10))
    assert.equal(Math.min(...samples),312)
    assert.equal(Math.max(...samples),316)
    assert.equal(dashSpeed(v,false,false,1),314)
  }
})
test('carrier hover and 150 km/h cruise, 230 km/h boost, 22 m/s climb and descent',()=>{
  const {v,move}=flight('hive')
  move({z:1,nitro:true},30)
  assert.equal(Math.round(v.speed*3.6),230)
  move({z:1},120)
  assert.equal(Math.round(v.speed*3.6),150)
  assert.equal(Math.round(dashLimit(v)*3.6),150)
  move({jump:true},42);assert.equal(v.vy,22)
  move({},30);assert.equal(v.vy,0)
  move({crouch:true},42);assert.equal(v.vy,-22)
  Object.assign(v,{x:550,z:-940,y:45,speed:0});move({crouch:true},140)
  assert.ok(v.grounded&&v.hp>0&&v.vy===0)
})
test('carrier keeps the faster entry and a separate exit sequence',()=>{
  const {v}=flight('hive')
  v.y=0;v.grounded=true
  const foot={x:v.x+15.9,z:v.z+2.1,y:0,yaw:0}
  for(const out of [false,true]){
    const plan=transferPlan(v,0,foot,out,1)
    assert.ok(Math.abs(plan.duration-(out?2.33863:1.27358))<1e-5)
    assert.ok(Math.abs(transferPose(plan,v,1+plan.duration).phase-(out?0:1))<1e-5)
  }
})
test('mother ship beam strikes at the barrel, disintegrates a hull, plasma remains independent',()=>{
  const {w,p,v}=flight('hive')
  const target=Object.assign(parkedCraft({kind:'jet',x:400,z:-870,yaw:0},18),{grounded:false,y:120})
  w.craft.push(target)
  w.input(p.id,{fire:true,yaw:0,pitch:0,coax:true})
  stationStep(w,v,w.craft,dt)
  const e=w.events.find(e=>e.forceBeam)
  assert.equal(gunOf(v).name,'原力炮')
  assert.ok(e?.ash&&e.width===8.5&&target.hp===0&&!w.craft.includes(target))
  assert.equal(w.events.filter(b=>b.type==='boom'&&b.wreck===target.id&&b.forceWreck).length,1)
  assert.ok(Math.abs(gunPose(v).muzzle.z-e.z)<.01)
  assert.ok(v.gunWait===10&&v.gunSpan===10&&Math.abs(e.tz-2000)<.001,JSON.stringify([v.gunWait,v.gunSpan,e.tz]))
  w.input(p.id,{fire:true,yaw:0,pitch:0,coax:false})
  stationStep(w,v,w.craft,dt)
  assert.equal(w.projectiles.length,1)
  w.input(p.id,{fire:true,yaw:0,pitch:0,coax:true})
  stationStep(w,v,w.craft,dt)
  assert.equal(w.events.filter(e=>e.forceBeam).length,1)
})
test('force beam edge, multiple hulls, one blast and one attributed hit per occupied seat',()=>{
  for(const air of [false,true]){
    const {w,p,v}=flight('hive')
    const target=air?parkedCraft({kind:'tandem',x:400,z:-870,yaw:0},18):
      new World().vehicles.find(a=>a.kind==='sedan')
    v.y=air?120:0
    Object.assign(target,{x:404.3,z:-870,y:v.y,yaw:0,grounded:!air})
    if(air)w.craft.push(target)
    else w.vehicles=[target]
    const rear=Object.assign(parkedCraft({kind:'heli',x:400,z:-825,yaw:0},68),{grounded:!air,y:v.y})
    w.craft.push(rear)
    const crew=target.seats.map((_,i)=>{
      const a=w.add('c'+i,'passenger'+i)
      w.board(a,target,i,true)
      assert.equal(a.vehicle,target.id)
      return a
    })
    w.actors=[p,...crew]
    w.events=[]
    w.input(p.id,{fire:true,yaw:0,pitch:0,coax:true})
    stationStep(w,v,[...w.craft,...w.vehicles],dt)
    const blast=w.events.filter(e=>e.type==='boom')
    assert.equal(blast.length,2)
    assert.equal(blast[1].wreck,rear.id)
    assert.equal(blast[0].wreck,target.id)
    assert.equal(blast[0].id,p.id)
    assert.deepEqual(blast[0].crew,crew.map(a=>a.id))
    assert.ok(target.ashed&&rear.ashed&&!rear.hp)
    for(const a of crew){
      const hits=w.events.filter(e=>e.type==='hit'&&e.id===a.id)
      assert.equal(hits.length,1)
      assert.equal(hits[0].by,p.id)
      assert.equal(hits[0].cause,'wreck')
      assert.equal(a.hp,0)
      assert.equal(w.events.filter(e=>e.type==='kill'&&e.id===a.id&&e.by===p.id).length,1)
    }
    w.time+=9.9
    w.input(p.id,{fire:true,yaw:0,pitch:0,coax:true})
    stationStep(w,v,w.craft,dt)
    assert.equal(w.events.filter(e=>e.forceBeam).length,1)
    w.time+=.1
    stationStep(w,v,w.craft,dt)
    assert.equal(w.events.filter(e=>e.forceBeam).length,2)
  }
})
test('carrier plasma intercepts a crossing helicopter and emits one energy impact',()=>{
  const {w,p,v}=flight('hive')
  const target=Object.assign(parkedCraft({kind:'heli',x:391,z:-850,yaw:0},18),{grounded:false,y:120})
  w.craft.push(target)
  const before=target.hp
  w.input(p.id,{fire:true,yaw:0,pitch:0,coax:false})
  stationStep(w,v,w.craft,dt)
  const [g]=w.projectiles
  assert.ok(g.plasma&&w.events.some(e=>e.plasma&&e.projectile===g.id))
  assert.equal(g.vz,180)
  assert.equal(v.gunWait,.5)
  for(let j=1;j<=30;j++){
    target.x=391+18*dt*j
    if(!w.projectileStep(g,dt)){assert.equal(j,14);break}
  }
  assert.ok(Math.abs(before-target.hp-62.4)<1e-6)
  assert.equal(w.events.filter(e=>e.type==='boom'&&e.plasma&&e.projectile===g.id).length,1)
})

test('four drones close to attack, fire from their actual flight positions, recall on loss and retire',()=>{
  const {w,p,v}=flight('hive')
  const a=Object.assign(parkedCraft({kind:'heli',x:400,z:-856,yaw:0},45),{grounded:false,y:120,seats:['guard']})
  w.craft.push(a)
  w.act(p.id,'equipment','mode')
  assert.equal(v.wingWait,23)
  let far=0,shots=0
  for(let j=0;j<160;j++){
    w.time+=dt;w.events=[]
    escortStep(w,v,w.craft,dt)
    assert.equal(v.escorts.length,4)
    for(const u of v.escorts)far=Math.max(far,u.z-v.z)
    for(const e of w.events.filter(x=>x.escort)){
      const d=v.escorts[e.drone]
      assert.deepEqual([e.x,e.y,e.z],[d.x,d.y,d.z]);shots++
    }
  }
  assert.ok(far>65&&shots>3)
  w.craft=[v];w.events=[]
  for(let j=0;j<60;j++){w.time+=dt;escortStep(w,v,w.craft,dt)}
  assert.ok(!w.events.some(e=>e.escort)&&v.escorts.every(u=>Math.hypot(u.x-v.x,u.z-v.z)<22.5))
  w.time+=3;escortStep(w,v,w.craft,dt)
  assert.equal(v.escorts,null)
})
test('camera-relative steering at the map edge and no idle thrust after braking',()=>{
  const {w,p,v}=flight('mirage')
  Object.assign(v,{speed:38,z:1493})
  assert.ok(emergencyExit(w,p,v))
  w.craft=[]
  const go=(yaw,x,z,n)=>{for(let i=0;i<n;i++){
    w.input(p.id,{yaw,glideX:x,glideZ:z,jump:true})
    specialMovement(w,p,dt)
  }}
  go(0,0,1,45);assert.ok(p.z<=1499.5)
  const start=p.z
  go(2,0,1,60);assert.ok(p.z<start-8)
  go(2,0,-1,35)
  const at={x:p.x,z:p.z}
  go(2,0,0,120)
  assert.ok(Math.hypot(p.x-at.x,p.z-at.z)<.01&&p.speed<.01)
})
test('Space and S, left and right on wet descents, reverse starts after stop',()=>{
  for(const kind of ['sedan','suv','apex','sport','viper','fang']){
    const brake=(x,hand)=>{
      const v={kind,yaw:0,hp:roadSpecs[kind].hp,surface:'wet',grade:-.2}
      resetDrive(v);v.speed=20
      let stop=false,yaw
      for(let i=0;i<180;i++){
        drive(v,{x,z:hand?1:-1,brake:hand},dt)
        if(!v.speed&&!stop){stop=true;yaw=v.yaw}
        if(v.speed<0)assert.ok(stop&&!hand)
      }
      assert.ok(stop&&(hand?v.speed===0:v.speed<0),kind)
      return yaw
    }
    for(const hand of [true,false]){
      const left=brake(-1,hand),right=brake(1,hand)
      assert.ok(left>.1&&Math.abs(left+right)<.0001,kind+' '+left+' '+right)
    }
  }
})
test('local directional impact is attenuated in the cockpit and decays without shaking other drivers',()=>{
  const event={id:'a',speed:24,nx:1,nz:0}
  assert.equal(impactImpulse(null,event,'b',{},0),null)
  const k=impactImpulse(null,event,'a',{},0)
  assert.equal(impactImpulse(k,event,'a',{},60),k)
  const first=impactOffset(k,'a',30,true,false).x,third=impactOffset(k,'a',30,false,false).x
  assert.ok(first>0&&first<third&&third<.1&&impactOffset(k,'a',30,true,true).x<first)
  assert.equal(impactOffset(k,'a',250,false,false),undefined)
})