import test from 'node:test'
import {World} from '../sim.js'
import {siteMap,sites,stopAt} from '../public/exploration.js'
import {setDestination,navigate} from '../public/navigation.js'
import {facilityTarget} from '../public/summon-ui.js'
import {interact} from '../public/abyss.js'
import assert from 'node:assert/strict'
const state={craft:new Map(),vehicles:new Map()}
// Use the live player movement and interaction paths without ambient traffic.
// No placement at the pin, no bypassing the walls or internal lift checks.
for(const [i,pin] of [...siteMap,facilityTarget('kraken')].entries())test('spawn, navigate and enter '+pin.name,()=>{
 const s=sites[i],w=new World(),p=w.add('one','訪客'),r={tick:1}
 w.actors=[p];w.mobile=[]
 setDestination(r,pin);navigate(r,p,state)
 const d=q=>Math.hypot(p.x-q.x,p.z-q.z)
 function step(input={}){
   w.time+=1/30;w.input(p.id,input);w.playerStep(p,1/30)
 }
 function walk(q){
   const max=Math.ceil(d(q)*21)+40
   for(let j=0;d(q)>.21&&j<max;j++){
     const yaw=Math.atan2(q.x-p.x,q.z-p.z)
     step({x:Math.sin(yaw),z:Math.cos(yaw),yaw})
   }
   return d(q)<.22
 }
 function wait(){for(let i=0;i<29;i++)step()}
 const go=()=>{wait();w.act(p.id,'use');wait()}
 for(const q of r.nav.path.slice(1))assert.ok(walk(q),pin.name)
 assert.ok(d(pin)<.22)
 const name=s?.id||'abyss'
 if(!s){
   assert.ok(p.swimming)
   assert.equal(interact(p)[0],'ladder')
   w.act(p.id,'use')
   assert.equal(p.transit?.type,'ladder')
   let climbing=false
   for(let i=0;i<130&&p.transit;i++){
     const {x,y,z}=p
     step()
     assert.ok(Math.hypot(x-p.x,y-p.y,z-p.z)<.32)
     if(p.climb>0)climbing=true
   }
   assert.ok(climbing&&!p.swimming&&p.y===.4&&p.z===17.25)
   assert.ok(walk({x:-1530,z:24}))
   return
 }
 if(s.existing||s.sea||name==='lab')go()
 else walk(s.landing)
 wait()
 for(const floor of s.floors){
   assert.ok(p.hp>0&&Math.abs(p.y-floor.y)<.05,floor.label)
   const stop=stopAt(p)
   assert.ok(stop&&!stop.exit&&!stop.activity)
   go()
 }
 assert.ok(Math.abs(p.y-s.base)<.05)
 if(name==='lab')return
 assert.ok(walk({...s.landing,x:s.landing.x-1.8}))
 assert.ok(stopAt(p)?.exit)
 go()
 assert.ok(d(s.street)<.5)
 if(s.existing||s.sea)go()
 else walk(s.landing)
 assert.ok(d(s.landing)<1&&Math.abs(p.y-s.base)<.05)
})
