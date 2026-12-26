import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../sim.js'
import {poles,bridgeHeight} from '../public/map.js'
import {walkBody,traceScene,traceWall} from '../public/rules.js'
import {surface} from '../public/feedback.js'
import {movePlayer} from '../public/locomotion.js'
const post=poles.find(p=>p.id==='u28')
const {x,z}=post
test('overpass top, underside and open passage respect the two sloped decks',()=>{
  for(const side of [-1,1]){
    const o={x:-75,y:4.55,z:side*74}
    const d={x:0,y:Math.sin(-1.15),z:-side*Math.cos(-1.15)}
    const {end}=traceScene(null,o,d,60,[],[])
    assert.ok(Math.abs(end.y-bridgeHeight(end.z))<1e-6)
    assert.ok(end.y>3)
    const below={...o,y:.75}
    assert.ok(traceWall(below,{x:0,y:0,z:-side})>8)
    assert.ok(Math.abs(traceWall(below,{x:0,y:1,z:0})-(3-.64-.75))<1e-6)
    assert.equal(traceWall({...o,x:-65},{x:0,y:-1,z:0}),Infinity)
  }
})
test('u28 stops walkers and rounds, reports a metal hit, and after falling can be stepped over',()=>{
  const w=new World(),p=w.add('a','測試')
  assert.deepEqual([x,z],[-6.86,-34])
  for(const role of ['ped',null]){
    const a={x:x-1,y:0,z,role}
    for(let i=0;i<20;i++)walkBody(a,.13,0,[],[],null,w.poles)
    assert.ok(a.x<=x-.53)
  }
  Object.assign(p,{x,y:0,z:z-2,yaw:0,protect:0})
  w.give(p,2)
  w.input(p.id,{fire:true,aim:true,yaw:0,pitch:0})
  w.step(1/30)
  const hit=w.events.find(e=>e.type==='shot'&&e.id===p.id)
  assert.equal(hit.post,post.id)
  assert.equal(surface(hit,new Map(),64),'metal')
  const fallen=new Map([[post.id,{id:post.id,fallYaw:0,tilt:Math.PI/2}]])
  const ray=(y,state=fallen)=>traceScene(null,{x:x-1,y,z:z+3},{x:1,y:0,z:0},2,[],[],null,state)
  assert.equal(ray(.2,[...fallen.values()]).post,post.id)
  assert.equal(ray(1.5).post,undefined)
  assert.equal(ray(.2).post,post.id)
  const walker={x:x-2,y:0,z:z+3,stamina:100}
  let highest=0
  for(let i=0;i<30;i++){
    movePlayer(walker,{x:1},1/30,[],[],{},fallen)
    highest=Math.max(highest,walker.y)
  }
  assert.ok(highest>.38&&highest<=.41)
  assert.ok(walker.x>x+1)
  assert.equal(walker.y,0)
})

test('fixed flyover lamps block shots at deck height while leaving the street beneath open',()=>{
  const d={x:-1,y:0,z:0}
  for(let z=-84;z<92;z+=14){
    const base=bridgeHeight(z)
    const shoot=(y,dz=0)=>traceScene(null,{x:-79.1,y,z:z+dz},d,3,[],[])
    const shaft=shoot(base+1.62)
    assert.ok(Math.abs(shaft.end.x+80.525)<1e-6,'shaft at '+z)
    assert.ok(!poles.some(p=>p.id===shaft.post),'fixed lamps do not break away')
    for(const hit of [shaft,shoot(base+5.1)])assert.equal(surface({type:'shot',weapon:2,post:hit.post},new Map(),3),'metal')
    assert.equal(shoot(base+1.62,.3).post,undefined)
    assert.ok(Math.abs(shoot(base+5.1).end.x+79.905)<1e-6,'arm at '+z)
    assert.equal(shoot(base+1.62,.3).end.x,-82.1)
    if(Math.abs(z)<=56)assert.equal(shoot(1.62).end.x,-82.1,'street underneath at '+z)
  }
})
