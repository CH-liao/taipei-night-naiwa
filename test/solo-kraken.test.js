import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {hatchTravel} from '../public/abyss.js'
import {krakenArms} from '../public/kraken.js'
import {inInk} from '../kraken-combat.js'
import {insideInk} from '../public/kraken-effects.js'
import {paneHits} from '../mounted-guns.js'
import {projectileTrails} from '../public/projectile-trails.js'

function dock(){
 const w=new World(),p=w.add('test','test')
 function step(n,input={}){for(let i=0;i<n;i++){w.input(p.id,input);w.step(1/30)}}
 Object.assign(p,{x:-1530,y:-43,z:94})
 step(1)
 w.act(p.id,'use')
 step(245)
 Object.assign(p,{x:-1461,y:-43,z:125})
 step(2)
 w.act(p.id,'enter')
 return {w,p,step,v:w.craft.find(c=>c.id==='cabyss')}
}

test('F opens both leaves before casting off, clears the lock and settles at sea',()=>{
 const {w,p,step,v}=dock()
 assert.equal(p.transfer.id,v.id)
 let slide=0
 for(let i=0;i<470;i++){
   const {y,z}=v
   step(1)
   const next=hatchTravel(v,w.time)
   assert.ok(next>=slide&&next-slide<.025)
   if(next<.995)assert.equal(v.z,125)
   if(v.z<155)assert.equal(v.y,-43)
   assert.ok(v.z>=z&&v.z-z<.45&&v.y>=y&&v.y-y<.35)
   slide=next
 }
 assert.equal(v.hp,2400)
 assert.ok(v.z>210&&v.speed<.05&&!v.departure)
 assert.equal(v.y,-.52)
 assert.equal(p.vehicle,v.id)
})
test('manual helm overrides departure and remains in control',()=>{
 const {step,v}=dock()
 step(150)
 assert.equal(v.departure,2)
 step(60,{brake:true})
 step(120)
 assert.ok(!v.departure&&v.z<140&&v.y===-43)
})
test('Kraken pressure canopy resists twenty salvos and resets on service',()=>{
 const {w,p,step,v}=dock()
 step(470)
 const o={x:v.x,y:v.y+2,z:v.z+10},end={...o,z:v.z+3}
 const shot=salvo=>paneHits(w,o,end,[],{target:p,craft:[v],salvo})
 for(let j=0;j<21;j++){
   const salvo=new Map()
   for(let i=0;i<9;i++)assert.equal(shot(salvo),0)
   assert.equal(v.broken,j===20?1:0)
 }
 assert.equal(shot(),1)
 assert.equal(w.events.filter(e=>e.type==='glass').length,1)
 w.act(p.id,'repair')
 assert.equal(v.broken,0)
 assert.equal(shot(),0)
 assert.equal(v.canopyHits,1)
})
test('dive floor to shore, boost capped at 70 and reverse back to sea without a rebound',()=>{
 const {v,step}=dock()
 step(95)
 Object.assign(v,{x:-1130,y:-13.8,z:300,yaw:Math.PI/2,speed:22})
 for(const z of [1,-1]){
   for(let i=0;i<(z===1?68:110);i++){
     const before=v.y
     step(1,{z,nitro:z===1})
     assert.ok(Math.abs(v.y-before)<1.1)
     if(i>25)assert.ok(v.speed*z>=0)
     if(v.x>-1104)assert.ok(Math.abs(v.speed)*3.6<=70.001)
   }
   if(z===1)assert.ok(v.medium==='陸行'&&v.x>-1095&&v.speed*3.6>69.9)
   else assert.ok(v.x< -1108&&v.y<0)
 }
})
test('only four armaments, matching bore trails, magazine timing and blast radius',()=>{
 const {v,w,p,step}=dock()
 step(470)
 assert.deepEqual(krakenArms.map(g=>[g.interval,g.reload,g.radius]),[[1/12,1,4.5],[1/24,4.5,2.5],[1,undefined,6],[.49,1.05,18]])
 for(let i=0;i<4;i++){
   step(1,{fire:true,yaw:0,pitch:0})
   assert.equal(p.krakenGun,i)
   if(i===2)assert.ok(v.smash)
   else{
     const g=w.projectiles.find(q=>q.by===p.id)
     assert.ok(g)
     if(i!==0){
       const fx=projectileTrails(),live=new Map([[g.id,g]])
       fx.update(1/30,live)
       fx.update(1/30,new Map([[g.id,{...g,z:g.z+6}]]))
       assert.ok(fx.mesh.count)
       assert.ok(Math.abs(fx.mesh.instanceMatrix.array[15]-(i===1?.558:.124))<.001)
     }
   }
   step(150)
   w.act(p.id,'equipment','next')
 }
 assert.equal(p.krakenGun,0)
})
test('ink uses a wide, vertically bounded volume for vision and opposing locks',()=>{
 const {v,w,p,step}=dock()
 step(470)
 for(const deep of [false,true]){
   if(deep){step(210);v.y=-25}
   w.act(p.id,'equipment','mode')
   const q=v.ink
   assert.deepEqual([q.r,q.h,q.by],[deep?120:80,deep?48:32,p.id])
   const a={...q,x:q.x-130},b={...q,x:q.x+130}
   assert.ok(inInk(w,a,b)&&!inInk(w,a,b,p.id))
   assert.ok(insideInk(q,{...q,y:q.y+q.h-.01}))
   a.y=b.y=q.y+q.h+.01
   assert.ok(!inInk(w,a,b)&&!insideInk(q,a))
 }
})
