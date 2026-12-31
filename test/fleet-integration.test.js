import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {garage,water} from '../public/map.js'
import {fleetPrices,fleetSpecs,craftSpecs,marine,repairCost} from '../public/rules.js'
import {kitMask,quote} from '../public/sport-package.js'
import {modPrices} from '../public/contracts.js'
import {command} from '../missions.js'
import {endTrials} from '../fleet-operations.js'
import {indexFrame,unpack,delta,wireNumber} from '../public/sync.js'
import {motorBank,signature} from '../public/fleet-sound.js'
const kinds=Object.keys(fleetSpecs)
function visit(w,id){
  const p=w.add(id,id)
  return Object.assign(p,{x:garage.x,z:garage.z+2,y:0,money:1e6})
}
const owned=(w,p,k)=>(craftSpecs[k]?w.craft:w.vehicles).find(v=>v.owner===p.id&&v.kind===k)
const wire=x=>JSON.parse(JSON.stringify(x,wireNumber))
test('all 60 guest purchases use server prices, prevent duplicate charges, reserve the driver and charge only for a completed repair',()=>{
  assert.equal(kinds.length,68)
  for(const k of kinds.filter(k=>!fleetSpecs[k].facility)){
    const w=new World(),p=visit(w,'a'),b=visit(w,'b'),price=fleetPrices[k]
    assert.ok(price>0&&price<=1e6,k)
    p.money=price-1
    w.act(p.id,'order',k)
    assert.equal(owned(w,p,k),undefined,k)
    p.money=1e6
    w.act(p.id,'order',k)
    const v=owned(w,p,k)
    assert.ok(v,k)
    w.time+=3;w.act(p.id,'order',k)
    assert.deepEqual(p.garage,[k])
    assert.equal(p.money,1e6-price)
    w.board(b,v,0)
    assert.equal(v.seats[0],null,k)
    w.board(p,v,0)
    assert.equal(v.seats[0],p.id,k)
    if(v.seats.length>1)w.board(b,v,1)
    const start=structuredClone(w.snapshot())
    const viewers=[{},{}]
    for(const state of viewers)unpack({...wire(start),full:true},state)
    w.dent(v,31,null,{x:v.x,y:v.y+.7,z:v.z+1})
    v.broken|=1
    assert.ok(v.hp<fleetSpecs[k].hp,k)
    const end=w.snapshot(),row=craftSpecs[k]?'craft':'vehicles'
    viewers.forEach((state,i)=>{
      unpack(wire(delta(end,indexFrame(start),1,!!i)),state)
      const seen=state[row].get(v.id)
      assert.equal(seen.hp,wire(v.hp),k)
      assert.equal(seen.broken,v.broken,k)
      assert.deepEqual(seen.seats,v.seats,k)
      assert.equal(seen._,undefined)
    })
    const cost=repairCost(v)
    assert.ok(cost>0,k)
    w.act('b','repair')
    assert.equal(b.money,1e6)
    w.act('a','repair');w.act('a','repair')
    assert.equal(p.money,1e6-price-cost,k)
    assert.equal(v.hp,fleetSpecs[k].hp,k)
  }
})
test('trial timer begins on pickup, stops after expiry, and never grants a saved vehicle or debits the rider',()=>{
  for(const k of kinds.filter(k=>!fleetSpecs[k].facility)){
    const w=new World(),p=visit(w,'a')
    w.act(p.id,'trial',k)
    const v=owned(w,p,k)
    assert.ok(v,k)
    w.time+=91;endTrials(w)
    assert.equal(owned(w,p,k),v,k)
    w.board(p,v,0);assert.equal(v.trialUntil,w.time+90,k)
    w.time+=91;endTrials(w)
    assert.ok(!p.vehicle,k)
    assert.ok(!owned(w,p,k),k)
    assert.deepEqual(p.garage,[],k)
    assert.equal(p.money,1e6,k)
  }
})
test('fleet orders and unsupported tuning fail closed without buying a different shop item',()=>{
  const w=new World(),p=visit(w,'a'),room={world:w}
  for(const v of [null,{},['apex'],'constructor','toString',-1,9])w.act(p.id,'order',v)
  assert.equal(p.money,1e6)
  assert.deepEqual(p.garage,[])
  p.garage=['sub','tank'];p.completed=10
  command(room,p.id,'style',{kind:'tank',style:24})
  command(room,p.id,'tune',{kind:'sub',level:2})
  command(room,p.id,'summon','sub')
  assert.equal(p.money,1e6)
})
test('all 60 owners can mark a favorite, paint, tune and equip, with authoritative totals on the wire',()=>{
  for(const kind of kinds.filter(k=>!fleetSpecs[k].facility)){
    const world=new World(),p=visit(world,'a'),room={world}
    const send=(type,value)=>command(room,p.id,type,{kind,...value})
    send('favorite',{on:true})
    assert.equal(p.favorites,undefined)
    world.act('a','order',kind)
    const v=owned(world,p,kind),kit=kitMask(kind)&(1|128|2048|8192)
    const prior=p.money
    p.completed=2
    for(let i=0;i<2;i++){
      send('favorite',{on:true})
      send('style',{style:4})
      send('kit',{kit,prior:0})
      send('tune',{level:1})
    }
    assert.deepEqual(p.favorites,[kind])
    assert.equal(p.money,prior-75-quote(0,kit)-modPrices[1],kind)
    const key=craftSpecs[kind]?'craft':'vehicles'
    const original=wire(world.snapshot())
    const row=original[key].find(a=>a.id===v.id)
    assert.deepEqual([row.style,row.kit,row.mod],[4,kit,1],kind)
    v.seats[0]='visitor'
    send('style',{style:5})
    send('kit',{prior:kit,kit:0})
    send('tune',{level:2})
    assert.deepEqual([v.style,v.kit,v.mod],[4,kit,1],kind)
    assert.equal(p.money,prior-75-quote(0,kit)-modPrices[1])
    v.seats[0]=null
    send('favorite',{on:false})
    send('kit',{prior:kit,kit:0})
    send('tune',{level:2})
    assert.deepEqual(p.favorites,[])
    assert.equal(p.money,prior-75-quote(0,kit)-modPrices[1]-modPrices[2])
    assert.deepEqual([v.kit,v.mod],[0,2],kind)
  }
})
test('amphibian holds its waterline across server movement and suspension, other road vehicles sink',()=>{
  for(const k of ['amphibian','suv']){
    const w=new World(),p=visit(w,'a')
    w.act('a','order',k);const v=owned(w,p,k)
    Object.assign(v,{x:water[0].x,y:water[0].y,z:188,yaw:0})
    w.board(p,v,0)
    for(let i=0;i<30;i++){w.input('a',{z:1});w.step(1/30)}
    if(k==='suv')assert.ok(v.sinking)
    else{
      assert.ok(Math.abs(v.y-water[0].y)<.15)
      assert.equal(v.surface,'water')
      assert.ok(v.z>188)
    }
  }
})
test('motor synthesis has independent signatures, bounded nodes and finite automation including shifting and damage',()=>{
  const counter={nodes:0,events:0}
  const param=()=>({setTargetAtTime(n,time){assert.ok(Number.isFinite(n+time));counter.events++}})
  const node=()=>{counter.nodes++;return {gain:param(),frequency:param(),connect:x=>x,start(){}}}
  const context={createGain:node,createOscillator:node,createBiquadFilter:node,createBufferSource:node}
  const engine=motorBank(context,{},node(),()=>{})
  const size=counter.nodes,voices=new Set()
  let t=0
  for(const k of kinds){
    assert.ok(signature(k),k)
    voices.add(signature(k).join('/'))
    for(let i=0;i<8;i++){
      const v={kind:k,y:i<3?1:-3,speed:i*5,rpm:.7,hp:51,motorRpm:2200,gearIndex:i,accel:8,braking:i>4,deploy:i/8}
      t+=.1;engine(v,fleetSpecs[k],t,i>5,i<3,t)
    }
    engine(null,null,t,false,false,t)
  }
  assert.equal(voices.size,68)
  assert.equal(counter.nodes,size)
  assert.ok(counter.events>3000)
})

test('a detached container retains its world transform, blocks passing traffic, and can only couple near its kingpin',async()=>{
  const {carsTouch}=await import('../public/driving.js')
  const {trailerPose}=await import('../public/utility-kinematics.js')
  const w=new World(),p=visit(w,'a')
  w.act('a','order','semi')
  const v=owned(w,p,'semi')
  Object.assign(v,{x:490,y:0,z:-805,yaw:0})
  w.board(p,v,0)
  const q=trailerPose(v)
  w.act('a','equipment','mode')
  assert.deepEqual(v.detached,q)
  v.x+=75;w.time+=1
  w.act('a','equipment','mode')
  assert.equal(v.mode,1)
  assert.deepEqual(v.detached,q)
  assert.ok(carsTouch({...q,kind:'sedan'},v)?.trailer)
  const row=wire(w.snapshot()).vehicles.find(u=>u.id===v.id)
  assert.deepEqual(row.detached,wire(q))
  v.x-=75;w.time+=1;w.act('a','equipment','mode')
  assert.equal(v.mode,0)
  assert.equal(v.detached,null)
  assert.deepEqual(trailerPose(v),q)
})

test('tracked chassis counter-rotate at rest and stop without lateral creep',async()=>{
  const {resetDrive,drive}=await import('../public/driving.js')
  for(const kind of ['tank','excavator']){
    const v={kind,hp:fleetSpecs[kind].hp,yaw:0,seats:['p']}
    resetDrive(v)
    for(let i=0;i<60;i++)drive(v,{x:1},1/30)
    assert.ok(v.yaw<-.78,kind)
    assert.equal(Math.hypot(v.speed,v.lateral),0)
    for(let i=0;i<45;i++)drive(v,{},1/30)
    assert.equal(v.spin,0)
  }
})
