import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {bodyRadius,roadSpecs,seatPose,vehicleContact} from '../public/rules.js'
import {planDriverPull,transferPlan,transferPose} from '../public/boarding.js'
import {stepSeconds as dt,wireNumber} from '../public/sync.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const pullStart=.49154,pullLength=.93128
const unseat=Math.ceil((pullStart+.76*pullLength)/dt)
const release=Math.ceil((pullStart+pullLength)/dt)
const takeover=Math.ceil(2.43173/dt)

function position(kind='sedan',side=1,offset=2.45){
  const w=new World(),p=w.add('solo','訪客')
  const role=kind==='bike'?'rider':'driver'
  const v=w.vehicles.find(v=>v.kind===kind&&w.find(v.seats[0])?.role===role)
  const [n,passenger]=v.seats.map(id=>w.find(id))
  const spares=w.vehicles.filter(v=>v.kind==='sedan'&&!v.seats.some(Boolean))
  // Keep the original NPCs and their AI. Isolate the car from passing traffic.
  w.vehicles=[v];w.craft=[];w.npcs=[n,passenger].filter(Boolean)
  Object.assign(v,{x:0,y:0,z:144,yaw:0,speed:0,lateral:0})
  Object.assign(n,seatPose(v,0))
  if(passenger)Object.assign(passenger,seatPose(v,1))
  Object.assign(p,{x:side*offset,y:0,z:144,yaw:-side*Math.PI/2})
  return {w,p,v,n,passenger,spares,spare:spares[0]}
}

function scene(...args){
  const actors=position(...args)
  const {w,p,v,n}=actors
  w.act(p.id,'enter')
  const plan=p.transfer
  assert.equal(plan.victim,n.id)
  if(v.kind==='sedan'&&p.x>0)assert.ok(Math.abs(plan.duration-2.43173)<1e-8)
  assert.equal(v.seats[0],n.id)
  assert.equal(v._.boarding[0],p.id)
  assert.equal(p.vehicle,null)
  return {...actors,plan}
}

test('F opens the occupied sedan, pulls the driver out and grants control only after the player sits down',()=>{
  const {w,p,v,n,passenger,plan}=scene()
  const seat=seatPose(v,0)
  let last=seat
  for(let tick=1;tick<=takeover;tick++){
    if([1,22,49,unseat+1,release+2,takeover].includes(tick)){
      w.act(p.id,'enter')
      assert.equal(p.transfer,plan)
      w.input(p.id,{z:1,fire:true,jump:true})
    }
    w.step(dt)
    const driver=tick<unseat?n:tick<takeover?null:p
    assert.equal(v.seats[0],driver?.id??null,'driver on tick '+tick)
    assert.equal(n.vehicle,driver===n?v.id:null)
    assert.equal(p.vehicle,driver===p?v.id:null)
    assert.equal(v.seats.includes(p.id),driver===p)
    assert.equal(v.seats.includes(n.id),driver===n)
    if(tick<takeover){
      assert.equal(v._.boarding[0],p.id)
      assert.equal(p.transfer,plan)
      assert.equal(v.speed,0)
    }
    if(tick*dt<pullStart)assert.ok(distance(n,seat)<.01)
    else if(tick<release){
      assert.equal(n.dragged,plan)
      assert.ok(distance(n,last)<.4,'NPC jumped on tick '+tick)
      assert.ok(Math.hypot(p.x-n.x,p.z-n.z)>=bodyRadius(p)+bodyRadius(n),'bodies overlap on tick '+tick)
      if(tick===54){
        assert.ok(v.door1>0)
        assert.ok(distance(n,seat)>.15,'NPC moves before the seat is released')
      }
    }else assert.ok(!n.dragged)
    if(tick===release)assert.ok(distance(n,seat)>1)
    last={x:n.x,y:n.y,z:n.z}
  }
  assert.ok(!p.transfer&&!v._.boarding[0])
  assert.equal(p.seat,0)
  assert.equal(n.seat,-1)
  assert.ok(distance(p,seatPose(v,0))<.01)
  assert.equal(p.wanted,0,'a single carjacking does not dispatch police')
  assert.equal(p.protect,0)
  for(const npc of [n,passenger]){
    assert.ok(w.events.some(e=>e.type==='voice'&&e.id===npc.id&&e.cue==='panic'),npc.role)
  }
  assert.ok(!w.events.some(e=>e.type==='shot'&&e.id===p.id))
  for(let i=0;i<10;i++){
    w.input(p.id,{z:1})
    w.step(dt)
  }
  assert.ok(v.speed>0)
})

test('disconnect during approach, pull, release or entry frees the NPC and cancels the seat reservation',()=>{
  for(const tick of [8,36,unseat+2,release+12]){
    const {w,p,v,n,plan}=scene()
    for(let i=0;i<tick;i++)w.step(dt)
    assert.equal(p.transfer,plan)
    assert.equal(w.disconnect(p.id),p)
    assert.ok(!p.transfer&&!p._.boarding&&!v._.boarding[0]&&!n.dragged)
    assert.equal(p.vehicle,null)
    assert.ok(!v.seats.includes(p.id))
    assert.equal(n.vehicle===v.id,v.seats[0]===n.id)
    if(n.vehicle)assert.ok(distance(n,seatPose(v,0))<.01,'NPC restored to seat')
    const before={x:n.x,y:n.y,z:n.z}
    assert.equal(w.restore(p),p)
    for(let i=0;i<takeover;i++)w.step(dt)
    assert.ok(!p.transfer&&!n.dragged&&!v.seats.includes(p.id))
    assert.equal(p.vehicle,null)
    assert.equal(n.vehicle===v.id,v.seats[0]===n.id)
    assert.ok(distance(n,before)>.2,'NPC resumes driving or fleeing after interruption at '+tick)
  }
})

test('a vehicle blocking the landing during the pull leaves the NPC in the driver seat',()=>{
  const {w,p,v,n,spare}=scene()
  for(let i=0;i<33;i++)w.step(dt)
  assert.ok(n.dragged&&distance(n,seatPose(v,0))>.15)
  Object.assign(spare,{x:3.16,z:142.4,y:0,yaw:0,speed:0,lateral:0})
  w.vehicles.push(spare)
  for(let i=33;i<unseat;i++)w.step(dt)
  assert.ok(!p.transfer&&!n.dragged&&!v._.boarding[0])
  assert.equal(v.seats[0],n.id)
  assert.equal(n.vehicle,v.id)
  assert.ok(distance(n,seatPose(v,0))<.01)
  assert.equal(p.vehicle,null)
  assert.ok(w.events.some(e=>e.id===p.id&&e.type==='notice'&&e.text.includes('駕駛側')))
})

for(const kind of ['sedan','bike'])for(const side of [-1,1]){
  test('NPC takeover at 30 Hz · '+kind+' · approach from '+(side>0?'+X':'-X'),t=>{
    const spec=roadSpecs[kind],far=kind==='sedan'&&side<0
    const {p,n,v,w,plan}=scene(kind,side,spec.w/2+1.25)
    const approach=plan.approachTime
    assert.ok(Number.isFinite(approach))
    if(far)assert.ok(approach>pullStart)
    else assert.equal(approach,pullStart)
    assert.ok(Math.abs(plan.duration-approach-1.94019)<1e-8)
    const ticks=Math.ceil(plan.duration/dt-1e-8)
    const stats={kind,side,approach,ticks,step:0,npcStep:0,pullStep:0,gap:Infinity}
    const point=a=>({x:a.x,y:a.y,z:a.z})
    let prior=point(p),driver=point(n),crossed=false
    for(let i=1;i<=ticks;i++){
      w.step(dt)
      const elapsed=i*dt
      const step=distance(p,prior),npcStep=distance(n,driver)
      if(step>stats.step){stats.step=step;stats.stepTick=i}
      if(npcStep>stats.npcStep){stats.npcStep=npcStep;stats.npcStepTick=i}
      if(far&&elapsed<=approach){
        // At the passenger side the path must cross the vehicle's
        // centreline beyond a bumper and clear the actual collision box.
        assert.equal(vehicleContact(v,p,bodyRadius(p)),null,'inside body on tick '+i)
        if(prior.x<v.x&&p.x>=v.x){
          const z=prior.z+(p.z-prior.z)*(v.x-prior.x)/(p.x-prior.x)
          assert.ok(Math.abs(z-v.z)>=spec.d/2+bodyRadius(p))
          stats.bumperGap=Math.abs(z-v.z)-spec.d/2
          crossed=true
        }
        if(elapsed+dt>approach)assert.ok(p.x-v.x>=spec.w/2,'did not reach the driver side')
      }
      if(elapsed<approach)assert.ok(distance(n,seatPose(v,0))<.01)
      if(n.dragged){
        assert.equal(n.dragged,plan)
        assert.ok(!stats.released)
        stats.pullStep=Math.max(stats.pullStep,npcStep)
        const gap=Math.hypot(p.x-n.x,p.z-n.z)
        if(gap<stats.gap){stats.gap=gap;stats.gapTick=i}
      }else stats.released??=i
      if(!n.vehicle)stats.unseated??=i
      assert.equal(n.vehicle,stats.unseated?null:v.id)
      assert.equal(v.seats[0],!stats.unseated?n.id:i<ticks?null:p.id)
      if(i<ticks){
        assert.equal(p.transfer,plan)
        assert.equal(p.vehicle,null)
        assert.equal(v._.boarding[0],p.id)
      }
      prior=point(p);driver=point(n)
    }
    t.diagnostic(JSON.stringify(stats))
    assert.equal(crossed,far)
    for(const [tick,expected] of [[stats.unseated,approach+.76*pullLength],[stats.released,approach+pullLength]]){
      assert.ok(tick*dt>=expected-1e-8&&tick*dt<=expected+dt+1e-8)
    }
    assert.ok(stats.step<.243,'player jumped on tick '+stats.stepTick)
    assert.ok(stats.pullStep>0&&stats.npcStep<.243,'NPC jumped on tick '+stats.npcStepTick)
    assert.ok(stats.gap>=.80,'overlap on tick '+stats.gapTick)
    assert.ok(!p.transfer&&!v._.boarding[0]&&!n.dragged)
    assert.equal(p.vehicle,v.id)
    assert.equal(p.seat,0)
    assert.ok(distance(p,seatPose(v,0))<.01)
    assert.equal(n.seat,-1)
    assert.equal(p.wanted,0,'a single carjacking does not dispatch police')
  })
}

function passengerSide(){
  const actors=position('sedan',-1,roadSpecs.sedan.w/2+1.25)
  const {w,v,spares}=actors
  function park(end,gap=.66){
    const car=spares.pop()
    Object.assign(car,{x:v.x,y:0,z:v.z+end*(roadSpecs.sedan.d+gap),yaw:0,speed:0,lateral:0})
    w.vehicles.push(car)
    return car
  }
  return {...actors,park}
}

test('a parked car at the nearer bumper sends the player around the other end',()=>{
  for(const end of [-1,1]){
    const {w,p,v,park}=passengerSide()
    p.z+=end*.13
    const parked=park(end)
    w.act(p.id,'enter')
    const plan=p.transfer
    assert.equal(plan.route.bumper,-end)
    let passed=false
    for(let i=0;i<Math.ceil(plan.duration/dt);i++){
      const prior={x:p.x,y:p.y,z:p.z}
      w.step(dt)
      assert.ok(distance(p,prior)<.243)
      assert.equal(vehicleContact(parked,p,bodyRadius(p)),null)
      if(prior.x<v.x&&p.x>=v.x){
        assert.ok(-end*(p.z-v.z)>=roadSpecs.sedan.d/2+bodyRadius(p))
        passed=true
      }
    }
    assert.ok(passed)
    assert.equal(v.seats[0],p.id)
    assert.equal(p.vehicle,v.id)
  }
})

test('blocking both bumpers rejects the attempt before any alarm, wanted level or reservation',()=>{
  const {w,p,v,n,park}=passengerSide()
  park(-1);park(1)
  w.act(p.id,'enter')
  assert.ok(!n.dragged&&!p.transfer&&!p._.boarding&&!v._.boarding?.[0])
  assert.equal(v.seats[0],n.id)
  assert.equal(n.vehicle,v.id)
  assert.equal(p.wanted,0)
  assert.ok(!w.events.some(e=>e.cue==='panic'))
  assert.ok(w.events.some(e=>e.id===p.id&&e.type==='notice'&&e.text.includes('受阻')))
})

test('a rolling car cuts off the walk and cancels at the last safe point without snapping back',t=>{
  const {w,p,v,n,park}=passengerSide()
  const car=park(-1,1.7),start=car.z
  w.act(p.id,'enter')
  const plan=p.transfer
  assert.equal(plan.route.bumper,-1)
  let tick=0,largest=0
  while(p.transfer&&tick*dt<plan.route.seconds){
    // The second car starts moving only after the player leaves the door.
    if(tick===8)car.speed=4.57
    const prior={x:p.x,y:p.y,z:p.z}
    w.step(dt)
    tick++
    largest=Math.max(largest,distance(p,prior))
    assert.equal(vehicleContact(car,p,bodyRadius(p)),null)
    assert.equal(vehicleContact(v,p,bodyRadius(p)),null)
  }
  t.diagnostic(JSON.stringify({tick,largest,moved:car.z-start,fromStart:distance(p,plan.foot)}))
  assert.ok(car.z-start>.7&&largest<.243)
  assert.ok(distance(p,plan.foot)>2&&w.free(p,p))
  assert.ok(!n.dragged&&!p.transfer&&!v._.boarding[0]&&!p._.boarding)
  assert.equal(p.vehicle,null)
  assert.equal(v.seats[0],n.id)
  assert.equal(n.vehicle,v.id)
  assert.ok(distance(n,seatPose(v,0))<.01)
  assert.ok(w.events.some(e=>e.id===p.id&&e.type==='notice'&&e.text.includes('受阻')))
})

test('corner starts turn continuously, including a rounded copy of the route received by the viewer',()=>{
  for(const kind of ['sedan','suv','sport','taxi','semi']){
    const {w,d}=roadSpecs[kind],v={id:'v1',kind,x:0,y:0,z:0,yaw:0}
    for(const sign of [-1,1])for(const offset of [-.95,.27,.39989,.40012,.45]){
      const x=-w/2-.41,z=sign*(d/2+offset)
      const foot={x,y:0,z,yaw:Math.atan2(-x,-z)}
      const plan=planDriverPull(transferPlan(v,0,foot,false,0),v,'n1')
      const copy=JSON.parse(JSON.stringify(plan,wireNumber))
      let prev=foot
      for(let tick=1;tick*dt<plan.approachTime;tick++){
        const q=transferPose(plan,v,tick*dt)
        const delta=q.yaw-prev.yaw
        assert.ok(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.775)
        assert.equal(vehicleContact(v,q,.4),null)
        assert.ok(distance(q,prev)<.252)
        assert.ok(distance(q,transferPose(copy,v,tick*dt))<.01)
        prev=q
      }
    }
  }
})
