import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {stepSupplies} from '../supply-system.js'
import {supplyPoints} from '../public/supply-points.js'
import {sites,basins} from '../public/exploration.js'
import {moveBody} from '../public/rules.js'
import {ground} from '../public/map.js'
import {supportHeight} from '../public/locomotion.js'

test('walk the dry approach to each storey supply and revisit after its shared cooldown',()=>{
 const w=new World(),p=w.add('a','牛來')
 const supplies=supplyPoints.filter(q=>q.indoor)
 for(const s of sites)for(const f of s.floors)
   assert.ok(supplies.some(q=>q.indoor===s.id&&q.y===f.y),s.id+' '+f.y)
 for(const y of [-19,-31,-43])assert.equal(supplies.filter(q=>q.y===y&&q.indoor==='abyss').length,5)
 const remote=supplyPoints.filter(q=>q.tag==='outskirts'||q.tag==='verge')
  for(const [x,z] of [[640,-1024],[768,-1024],[896,-1024],[1024,-1024],[-256,-1280]])
    assert.ok(remote.some(q=>Math.hypot(q.x-x,q.z-z)<50),x+','+z)
 for(const [x,z] of [[-1,-1],[-1,1],[1,-1],[1,1]])assert.ok(remote.some(q=>x*q.x>0&&z*q.z>0))
 const inventory=JSON.stringify(p.inventory)
 for(const q of [...supplies,...remote]){
   const a=q.access??{x:q.x,y:q.y,z:q.z}
   for(let j=0;j<=48;j++){
     const at={x:a.x+(q.x-a.x)*j/48,z:a.z+(q.z-a.z)*j/48,y:q.y}
     assert.ok(moveBody(at,0,0,.48,1.75),q.id)
     assert.ok(Math.abs(supportHeight(at)-q.y)<.03,q.id)
   }
   const set=()=>Object.assign(p,{x:q.x,y:q.y,z:q.z,hp:13,armor:0,helmet:0})
   set();stepSupplies(w)
   const expires=w.time+q.seconds
   assert.equal(w.supplyTimers.get(q.id)?.nextAt,expires,q.id)
   if(q.type==='aid')assert.equal(p.hp,100)
   Object.assign(p,{x:4,y:0,z:128,hp:100,armor:100,helmet:50})
   w.time=expires-.05;stepSupplies(w);assert.ok(w.supplyTimers.has(q.id))
   w.time=expires;stepSupplies(w);assert.ok(!w.supplyTimers.has(q.id))
   set();stepSupplies(w);assert.ok(w.supplyTimers.has(q.id))
 }
 assert.equal(JSON.stringify(p.inventory),inventory)
})
test('feet land once on actual support, including bridge, roofs, interior floor and open water',()=>{
 for(const [x,z,h,swim,level] of [
   [4,128,3,false,0],[4,128,17.99,false,0],[1560,-1407,4,false,-16],
   [1560,-1407,4,false,22],[-149,840,5,false,13.2],
   [-149,230,10,true,0],...basins.slice(4).map(([x,z])=>[x,z,10,true,0])
 ]){
   const w=new World(),p=w.add('ox','牛來')
   Object.assign(p,{x,z,y:level+h,vy:0,airborne:true,armor:0,protect:0})
   for(let j=0;j<68;j++)w.step(1/30)
   assert.equal(p.swimming,swim,[x,z,level].join())
   const impacts=w.events.filter(e=>e.id===p.id&&e.type==='hit'&&e.cause==='fall')
   assert.equal(impacts.length,swim||h<=3?0:1)
   if(swim){
     assert.equal(p.hp,100)
     assert.equal(w.events.filter(e=>e.type==='splash'&&e.id===p.id).length,1)
   }else{
     assert.ok(Math.abs(p.y-level)<.02,[x,z,p.y,level].join())
     assert.equal(p.hp,100-Math.min(99,Math.round((h-3)*100/15)))
   }
 }
})
test('a standing jump and slope walk stay below the fall threshold',()=>{
 const w=new World(),p=w.add('ox','牛來')
 Object.assign(p,{x:4,z:128,y:0,protect:0})
 w.input(p.id,{jump:true})
 let peak=0
 for(let j=0;j<40;j++){w.step(1/30);peak=Math.max(peak,p.y)}
 assert.ok(peak>.5&&p.y===0&&!p.airborne)
 Object.assign(p,{x:292,y:0,z:-1596})
 for(let j=0;j<125;j++){w.input(p.id,{x:1,yaw:Math.PI/2});w.step(1/30)}
 assert.equal(p.y,ground(p.x,p.z,7))
 assert.equal(p.y,7)
 assert.equal(p.hp,100)
})
