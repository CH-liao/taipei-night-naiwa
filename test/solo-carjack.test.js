import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {bodyRadius,seatPose} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const pullStart=.95,pullLength=1.8
const unseat=Math.ceil((pullStart+.76*pullLength)/dt)
const release=Math.ceil((pullStart+pullLength)/dt)
const takeover=Math.round(4.7/dt)

function scene(){
  const w=new World(),p=w.add('solo','訪客')
  const v=w.vehicles.find(v=>v.kind==='sedan'&&w.find(v.seats[0])?.role==='driver')
  const [n,passenger]=v.seats.map(id=>w.find(id))
  const spare=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats.some(Boolean))
  // Keep the original NPCs and their AI. Isolate the car from passing traffic.
  w.vehicles=[v];w.craft=[];w.npcs=[n,passenger]
  Object.assign(v,{x:0,y:0,z:144,yaw:0,speed:0,lateral:0})
  Object.assign(n,seatPose(v,0))
  Object.assign(passenger,seatPose(v,1))
  Object.assign(p,{x:2.45,y:0,z:144,yaw:-Math.PI/2})
  w.act(p.id,'enter')
  const plan=p.transfer
  assert.equal(plan.victim,n.id)
  assert.equal(plan.duration,4.7)
  assert.equal(v.seats[0],n.id)
  assert.equal(v._.boarding[0],p.id)
  assert.equal(p.vehicle,null)
  return {w,p,v,n,passenger,plan,spare}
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
  assert.equal(p.wanted,1)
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
  for(const tick of [12,52,unseat+2,release+12]){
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
  for(let i=0;i<55;i++)w.step(dt)
  assert.ok(n.dragged&&distance(n,seatPose(v,0))>.15)
  Object.assign(spare,{x:3.16,z:142.4,y:0,yaw:0,speed:0,lateral:0})
  w.vehicles.push(spare)
  for(let i=55;i<unseat;i++)w.step(dt)
  assert.ok(!p.transfer&&!n.dragged&&!v._.boarding[0])
  assert.equal(v.seats[0],n.id)
  assert.equal(n.vehicle,v.id)
  assert.ok(distance(n,seatPose(v,0))<.01)
  assert.equal(p.vehicle,null)
  assert.ok(w.events.some(e=>e.id===p.id&&e.type==='notice'&&e.text.includes('駕駛側')))
})
