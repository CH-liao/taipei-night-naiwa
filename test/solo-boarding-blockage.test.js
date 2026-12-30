import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {transferPose} from '../public/boarding.js'
import {stepSeconds as dt} from '../public/sync.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

function delivery(kind,out){
  const w=new World(),p=w.add('p','試駕')
  const v=w.act(p.id,'callCraft',kind)
  const e=w.events.findLast(e=>e.type==='craftDelivery')
  const ped=w.npcs.find(n=>n.role==='ped'&&n.hp&&!n.vehicle)
  const car=w.vehicles.find(q=>q.kind==='sedan'&&!q.seats.some(Boolean))
  Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:Math.atan2(v.x-e.x,v.z-e.z),protect:0})
  w.vehicles=w.vehicles.filter(q=>q===v)
  w.craft=w.craft.filter(q=>q===v)
  w.npcs=[ped]
  if(out){
    w.board(p,v,0)
    for(let i=0;i<15;i++)w.step(dt)
  }
  w.act(p.id,'enter')
  const plan=p.transfer
  assert.equal(plan?.out,out)
  assert.ok(plan.lead)
  return {w,p,v,ped,plan,car}
}

function block(kind,out,x,z){
  const {w,p,v,ped,plan}=delivery(kind,out)
  const mark={x,y:0,z}
  let inserted=false,prior
  for(let i=0;p.transfer&&i<Math.ceil(plan.duration/dt);i++){
    prior={x:p.x,y:p.y,z:p.z,yaw:p.yaw}
    if(!inserted&&transferPose(plan,v,w.time).approaching&&distance(p,mark)<1.1&&w.free(ped,mark)){
      Object.assign(ped,mark,{speed:0})
      inserted=true
    }
    w.step(dt)
  }
  assert.ok(inserted)
  assert.ok(w.events.some(e=>e.type==='notice'&&e.id===p.id&&e.text==='上下車路徑受阻'))
  assert.equal(p.transfer,null)
  assert.equal(p._.boarding,null)
  assert.equal(p.vehicle,null)
  assert.equal(v.seats[0],null)
  assert.ok(!v._.boarding?.[0])
  assert.ok(w.free(p,p))
  assert.equal(p.action,'idle')
  assert.equal(p.speed,0)
  return {w,p,prior}
}

for(const [kind,x,z] of [
  ['skyfort',5.75,-67.34],['bus',6.27,-6.18],['tandem',8.50,-2.92],['vtol',301.55,-781.61]
]){
  test(kind+' stops at the last footfall when a pedestrian cuts off the walk to the entrance',()=>{
    const {w,p,prior}=block(kind,false,x,z)
    assert.ok(distance(p,prior)<.001)
    assert.equal(p.yaw,prior.yaw)
    w.step(dt)
    assert.ok(distance(p,prior)<.243)
  })
}

for(const [kind,x,z] of [['tandem',10.95,-2.58],['vtol',300.42,-790.48]]){
  test(kind+' releases the seat when a pedestrian blocks the walk away from the entrance',()=>{
    const {w,p,prior}=block(kind,true,x,z)
    assert.ok(distance(p,prior)<.001)
    assert.equal(p.yaw,prior.yaw)
    w.step(dt)
    assert.ok(distance(p,prior)<.243)
  })
}

test('an occupied footfall is rechecked and the exiting pilot steps clear',()=>{
  // During egress a seated pilot is transparent to the pedestrian's ground
  // movement. The pedestrian can now occupy the previous walking sample.
  const {w,p,prior}=block('tandem',true,8.50,-2.92)
  assert.ok(!w.free(p,prior))
  assert.ok(distance(p,prior)<=.81)
})

test('a rolling car cuts across the second leg of the skyfort approach',()=>{
  const {w,p,v,plan,car}=delivery('skyfort',false)
  Object.assign(car,{x:8.84,y:0,z:-63.1,yaw:-Math.PI/2,speed:0,lateral:0,park:false})
  w.vehicles.push(car)
  for(let t=0;t<plan.lead.seconds;t+=dt)assert.ok(w.free(p,transferPose(plan,v,t)))
  let prior
  for(let i=0;p.transfer&&i*dt<plan.lead.seconds;i++){
    if(i===24)car.speed=5.02
    prior={x:p.x,y:p.y,z:p.z}
    w.step(dt)
    assert.ok(distance(p,prior)<.243)
    assert.ok(w.free(p,p))
  }
  assert.ok(car.x<8&&distance(p,plan.foot)>6)
  assert.ok(w.events.some(e=>e.type==='notice'&&e.id===p.id&&e.text==='上下車路徑受阻'))
  assert.equal(p.transfer,null)
  assert.equal(p.vehicle,null)
  assert.equal(v._.boarding[0],null)
})
