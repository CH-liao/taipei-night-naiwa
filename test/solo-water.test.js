import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {World} from '../sim.js'
import {water,nearbyWalls} from '../public/map.js'
import {stepSeconds as dt} from '../public/sync.js'
import {climbPose,climbLimb} from '../public/water-climb.js'
import {waterEffects} from '../public/water-effects.js'
import {enterWater} from '../recovery.js'

const lake=water[0]
function setup(x,z){
  const w=new World(),p=w.add('p','岸線')
  Object.assign(p,{x,z,y:0})
  const move=(input,n=1)=>{
    for(let i=0;i<n;i++){w.input(p.id,input);w.step(dt)}
  }
  return {w,p,move}
}
for(const dir of [-1,1])for(const jump of [true,false]){
  test((dir===1?'east':'west')+' bank '+(jump?'jump':'walk')+', swim diagonally, grab and climb without a second jump',()=>{
    const edge=lake.x+dir*lake.w/2
    const {w,p,move}=setup(edge+dir*.7,100)
    move({x:-dir,jump,sprint:true},34)
    assert.ok(p.swimming&&!p.airborne&&p.y<lake.y)
    assert.equal(w.events.filter(e=>e.type==='splash'&&e.id===p.id).length,1)
    move({x:dir,z:.41,sprint:true},112)
    assert.ok(p.swimming&&!p.climb&&p.z>101&&Math.abs(p.x-edge)<.5)
    move({jump:true},4)
    assert.ok(p.climb>0)
    move({})
    assert.ok(p.swimming&&!p.climb)
    const heights=[]
    for(let i=0;i<24;i++){
      move({jump:true})
      heights.push(p.y)
    }
    assert.ok(!p.swimming&&!p.airborne&&p.y===0&&dir*(p.x-edge)>.4)
    assert.ok(heights.every((y,i)=>!i||y>=heights[i-1]))
    move({jump:true},6)
    assert.ok(!p.airborne&&p.y===0)
    move({});move({jump:true})
    assert.ok(p.airborne&&p.vy>0)
  })
}
test('overhead clearance, quay lamp, vehicle, pier and bridge keep the swimmer on the correct side',()=>{
  const {w,p,move}=setup(-107.86,100)
  enterWater(w,p)
  const walls=nearbyWalls(p.x,p.z)
  const lintel={x:-107.05,z:100,w:.54,d:2,base:1.61,h:.27}
  walls.push(lintel)
  try{
    move({jump:true},26)
    assert.ok(p.swimming&&!p.climb&&p.x< -107.5)
  }finally{walls.splice(walls.indexOf(lintel),1)}
  const car=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats.some(Boolean))
  Object.assign(car,{x:-106.8,z:100,y:0,yaw:0})
  move({jump:true},28)
  assert.ok(p.swimming&&!p.climb)
  p.z=-7+4.29
  move({jump:true},26)
  assert.ok(p.swimming&&!p.climb)
  Object.assign(p,{x:-111,z:-22})
  move({x:1,jump:true},32)
  assert.ok(p.x< -110.5&&p.swimming&&!p.climb)
  Object.assign(p,{x:-135,z:432,y:6,swimming:false})
  move({x:1},24)
  assert.ok(!p.swimming&&!p.airborne&&p.y===6)
})
for(const dir of [-1,1])test('inertia and drag point into the river from bank '+dir+'; F releases the driver',()=>{
  const edge=lake.x+dir*lake.w/2,{w,p,move}=setup(edge+dir*4,102)
  const v=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats.some(Boolean))
  Object.assign(v,{x:p.x,z:p.z,y:0,yaw:-dir*Math.PI/2,speed:18})
  w.board(p,v,0)
  move({z:1},10)
  assert.ok(v.sinking>0&&v.hp>0&&!v.ignition)
  const x=v.x
  move({},6)
  const d1=(x-v.x)*dir,second=v.x
  move({},6)
  assert.ok(d1>(second-v.x)*dir&&(second-v.x)*dir>0)
  w.act(p.id,'enter')
  assert.ok(p.swimming&&!p.vehicle&&!v.seats[0]&&p.hp===100)
  move({},130)
  assert.ok(!v.hp&&v.y< -3)
  assert.equal(w.events.filter(e=>e.type==='splash'&&e.id===v.id).length,1)
})
test('ripples and ballistic spray expire without leaving geometry, and climbing changes the hand and knee pose',()=>{
  const world=new Group(),fx=waterEffects(world)
  const p={x:-131,z:120,y:1.1,speed:2.6,swimming:true}
  const ring=world.getObjectByName('surface-ripples'),spray=world.getObjectByName('water-spray')
  fx.splash({...p,force:1.3})
  fx.update(1,p,{},p,p)
  fx.update(1.2,p,{},p,p)
  assert.ok(ring.visible&&spray.visible&&ring.count>3&&spray.count>10)
  assert.ok(spray.instanceMatrix.array.every(Number.isFinite))
  fx.update(3,p,{},p,p)
  assert.ok(!spray.visible&&ring.count===3)
  fx.reset()
  assert.ok(world.children.every(o=>!o.visible))
  assert.ok(climbPose(.6).angle>climbPose(1).angle)
  assert.ok(climbLimb(.24,-1).raise<climbLimb(.9,-1).raise)
  assert.ok(climbLimb(.55,1).swing<climbLimb(.55,-1).swing)
})
