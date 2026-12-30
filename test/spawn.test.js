import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { spawn } from '../public/map.js'
import { vehicleContact, seatPose } from '../public/rules.js'
const dt=1/30
function step(w,n){for(let i=0;i<n;i++)w.step(dt)}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

test('a car at the default spawn blocks insertion, reconnect and respawn; a clear initial room keeps the pistol route',()=>{
  const world=new World(),p=world.add('p','甲'),q=world.add('q','乙')
  p.inventory[2]=null
  assert.deepEqual([p.x,p.z,q.x,q.z],[16,-8.1,18,-8.1])
  world.act('p','use')
  assert.equal(p.weapon,2)
  const w=new World(),v=w.vehicles[0]
  Object.assign(v,spawn)
  const a=w.add('a','a')
  assert.ok(w.free(a,a))
  assert.equal(vehicleContact(v,a,.34),null)
  const saved=w.disconnect(a.id)
  Object.assign(v,{x:a.x,z:a.z})
  assert.equal(w.restore(saved),a)
  assert.ok(w.free(a,a))
  assert.equal(vehicleContact(v,a,.34),null)
  w.hurt(a,100,null,0)
  step(w,120)
  assert.equal(a.hp,100)
  assert.ok(w.free(a,a))
})

test('real first entry retries a completely blocked candidate set, preserving the profile that loads after entry',()=>{
  const w=new World(),safe=w.safeAt
  w.safeAt=()=>false
  const p=w.add('p','甲')
  assert.ok(p.waitingSpawn&&!p.hp&&p.respawn>0)
  Object.assign(p,{money:2488,armor:42})
  step(w,10)
  assert.ok(p.waitingSpawn&&!p.hp)
  w.safeAt=safe
  step(w,9)
  assert.deepEqual([p.hp,p.money,p.armor,p.waitingSpawn],[100,2488,42,false])
  assert.ok(w.free(p,p))
})

for(const role of ['ped','clerk','dealer','vendor','cop','swat','driver','passenger','rider']){
  test(role+' reappears clear of an occupied home or occupied seat after ten seconds',()=>{
    const w=new World(),a=w.npcs.find(n=>n.role===role),p=w.add('p','甲')
    const original=a._.home,v=w.vehicles.find(v=>v.id===a.vehicle)
    const hp=a.hp,seat=a.seat
    w.hurt(a,1000,null,0)
    if(v){
      // Keep the original cabin but let a player claim the vacant seat.
      w.board(p,v,seat)
      assert.equal(v.seats[seat],p.id)
    }else Object.assign(p,{x:original.x,z:original.z})
    step(w,299)
    assert.equal(a.hp,0)
    step(w,1)
    assert.equal(a.hp,hp)
    assert.equal(a.vehicle,null)
    assert.ok(distance(a,p)>=.8)
    assert.ok(w.free(a,{...a}))
    if(v)assert.equal(v.seats[seat],p.id)
    if(['clerk','vendor','dealer'].includes(role))assert.ok(distance(a,original)<2)
    assert.equal(w.npcs.filter(n=>n.id===a.id).length,1)
  })
}

test('moving car, visible firing lane, blast, live throw and approaching bolt each invalidate a free location',()=>{
  const w=new World(),p=w.add('p','甲'),v=w.vehicles[0]
  const at={x:-25,y:0,z:144}
  assert.ok(w.safeAt({},at))
  Object.assign(v,{x:-53,z:144,speed:30,yaw:Math.PI/2})
  assert.ok(!w.safeAt({},at))
  v.yaw=-Math.PI/2
  assert.ok(w.safeAt({},at))
  Object.assign(p,{x:-39,z:144})
  w.give(p,2)
  w.input('p',{fire:true,aim:true,yaw:Math.PI/2,pitch:-.03})
  assert.ok(!w.safeAt({},at))
  step(w,1)
  w.remove('p')
  assert.ok(!w.safeAt({},at))
  step(w,32)
  assert.ok(w.safeAt({},at))
  w.projectiles.push({kind:'bolt',x:-60,z:144,y:1,_:{dir:{x:1,y:0,z:0}}})
  assert.ok(!w.safeAt({},at))
  w.projectiles.pop()
  w.projectiles.push({id:'g',kind:'throwable',by:'p',weapon:8,x:-31,z:144,y:.1,vx:0,vy:0,vz:0,fuse:.01,bounces:0,rest:true})
  assert.ok(!w.safeAt({},at))
  step(w,1)
  w.snapshot()
  assert.equal(w.projectiles.length,0)
  assert.ok(!w.safeAt({},at))
  step(w,32)
  assert.ok(w.safeAt({},at))
})

function surround(){
  const w=new World(),p=w.add('p','甲'),v=w.vehicles[0]
  const cars=[v]
  Object.assign(v,{x:-30,y:0,z:144,yaw:0})
  for(const [x,z] of [[-2.25,0],[2.25,0],[0,-4.7],[0,4.7]]){
    const car=new World().vehicles[0]
    Object.assign(car,{id:'block'+cars.length,x:v.x+x,z:v.z+z,yaw:0})
    cars.push(car)
  }
  w.vehicles=cars;w.shops=[];w.npcs=[]
  w.board(p,v,0)
  step(w,16)
  return {w,p,v,cars}
}

test('four cars block all exits; ordinary F and leave retain the occupied seat until one side or end opens',()=>{
  for(const i of [1,2,3,4]){
    const {w,p,v,cars}=surround()
    assert.equal(w.exitSpot(p,v),undefined)
    assert.equal(w.leave(p),false)
    w.act('p','enter')
    settleDoor(w,w.players.get('p'))
    assert.deepEqual([v.seats[0],p.vehicle,p.seat,p.x],[p.id,v.id,0,seatPose(v,0).x])
    assert.ok(w.events.some(e=>e.text?.includes('車門被擋住')))
    cars.splice(i,1)
    if(i===1){
      // A vacant far-side spot alone is insufficient. The driver-side
      // exit and both approaches around the bumpers are still blocked.
      w.act(p.id,'enter')
      settleDoor(w,p)
      assert.equal(v.seats[0],p.id)
      assert.ok(w.events.some(e=>e.text?.includes('兩側通道受阻')))
      cars.splice(1,1)
    }
    w.act('p','enter')
    settleDoor(w,w.players.get('p'))
    assert.deepEqual([p.vehicle,v.seats[0]],[null,null])
    assert.ok(w.free(p,p))
    assert.ok([null,p.x>v.x,p.x>v.x,p.z<v.z,p.z>v.z][i])
  }
})

test('destruction kills a boxed-in driver, forced leave and disconnect remain idempotent',()=>{
  for(const force of [true,false]){
    const {w,p,v}=surround()
    w.dent(v,1000,null)
    assert.equal(v.depleted,true)
    assert.deepEqual([p.vehicle,v.seats[0],p.hp],[null,null,0])
    if(force)w.leave(p,null,true)
    else w.disconnect(p.id)
    assert.equal(p.vehicle,null)
    assert.equal(v.seats[0],null)
    assert.ok(p.respawn>0)
    assert.equal(p.hp,0)
  }
})

test('revive searches around the casualty or nearest shore across the entire map',async()=>{
  const {wetAt}=await import('../public/world-coast.js')
  const w=new World(),p=w.add('p','local')
  for(const [x,z,limit] of [[0,0,56],[445,-884,36],[-890,812,56],[1499,1499,56],
    [650,-1580,120],[-150,826,85],[-1350,-510,300],[-1392,850,56],[-701,1430,330]]){
    Object.assign(p,{x,z,y:70,hp:0})
    w.revive(p)
    assert.ok(p.hp&&p.protect===5&&!wetAt(p.x,p.z)&&w.openSpawn(p,p))
    assert.ok(distance(p,{x,z})<limit,[x,z,p.x,p.z])
  }
})
