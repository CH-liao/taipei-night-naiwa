import test from 'node:test'
import assert from 'node:assert/strict'
import {basins,poolAt} from '../public/exploration.js'
import {sonar,tractorStep} from '../field-equipment.js'
import {World} from '../sim.js'
import {parkedCraft} from '../public/flight.js'
import {basis} from '../public/wormhole.js'
import {beginGates,finishGates,command,place,rayThrough} from '../wormhole.js'
function rig(){
 const w=new World(()=>.5),p=w.add('p','試飛')
 const v=parkedCraft({kind:'voidwalker',x:420,y:26,z:-940,yaw:Math.PI/2},910)
 v.grounded=false
 w.npcs=[];w.vehicles=[];w.craft=[v];w.actors=[p];w.board(p,v,0,true)
 return {w,v,p}
}
const east=basis(Math.PI/2,-.27).n,west=basis(-Math.PI/2,-.29).n
function link(w,p,v){
 place(w,v,p,east,[v])
 place(w,v,p,west,[v])
 w.time=.46
 beginGates(w)
}

for(const point of basins)test('pool staff are assigned to the nearest pool '+point,()=>{
  const w=new World(),p=w.add('solo','水池')
  const [x,z]=point
  assert.equal(poolAt(x,z,90),point)
  Object.assign(p,{x,z,y:z<0?36:0})
  w.step(1/30)
  const staff=w.npcs.filter(a=>a.job===(z<0?'host':'guardPool')&&!a._.asleep&&Math.hypot(a.x-x,a.z-z)<19)
  assert.ok(staff.length>=2,'visible staff '+staff.length)
})
for(const kind of ['voidwalker','sedan','tank','player','gunship','jet']){
 test('fast swept entry, exit and re-entry guard · '+kind,()=>{
  const {w,p,v}=rig()
  link(w,p,v)
  const x=v.portals.a.x,y=['voidwalker','gunship','jet'].includes(kind)?8:0
  const a=kind==='voidwalker'?v:kind==='player'?w.add('qa','試行'):kind==='jet'||kind==='gunship'?parkedCraft({kind,x,y,z:-940,yaw:Math.PI/2},987):w.act(w.add('qa','試行').id,'callCraft',kind)
  if(kind==='gunship'||kind==='jet')w.craft.push(a)
  Object.assign(a,{x:x-2,y,z:-940,yaw:Math.PI/2,speed:90,lateral:0})
  const bodies=[...w.craft,...w.vehicles]
  beginGates(w);a.x+=4;finishGates(w,bodies)
  assert.ok(a.x>325&&a.x<345&&Math.abs(a.y-y)<.01)
  assert.equal(a.warpSeq,1)
  assert.equal(a.speed,90)
  if(kind==='voidwalker')assert.ok(p.warpSeq===1&&Math.hypot(p.x-v.x,p.z-v.z)<6)
  beginGates(w);a.x=324;finishGates(w,bodies)
  assert.equal(a.warpSeq,1)
 })
}
test('an occupied exit cancels transfer without placing the ship in the obstruction',()=>{
 const {w,p,v}=rig();link(w,p,v)
 const b=parkedCraft({kind:'heli',x:v.portals.b.x+5,y:9,z:-940,yaw:0},3)
 w.craft.push(b);const x=v.portals.a.x-1
 Object.assign(v,{x,y:9,speed:60})
 beginGates(w);v.x+=3;finishGates(w,w.craft)
 assert.equal(v.x,x);assert.equal(v.speed,0);assert.ok(!v.warpSeq)
})
test('link time, return direction, ring damage, and cooldown follow the pilot',()=>{
 const {w,p,v}=rig();link(w,p,v)
 const {a,b}=v.portals
 const cast=(h,z=0)=>{const o={x:h.x-3,y:h.y,z:h.z+z};return rayThrough(w,o,{x:1,y:0,z:0},{end:{...o,x:o.x+6}},6,225)}
 w.time=.44
 assert.ok(!cast(a).through)
 w.time=.46
 assert.ok(Math.abs(cast(a).end.x-b.x-3)<.04)
 assert.ok(Math.abs(cast(b).end.x-a.x-3)<.04)
 assert.ok(cast(a,22).through)
 assert.ok(!cast(a,30.7).ring)
 assert.ok(cast(a,29.9).ring)
 assert.equal(v.portals.hp,225)
 cast(b,29.9)
 beginGates(w)
 assert.equal(v.portals,null)
 const next=parkedCraft({kind:'voidwalker',x:420,y:26,z:-940,yaw:Math.PI/2},130)
 place(w,next,p,east,[next]);assert.ok(!next.portals)
 w.time+=4.79;place(w,next,p,east,[next]);assert.ok(!next.portals)
  w.time+=.02;place(w,next,p,east,[next]);assert.ok(next.portals)
 w.time+=15.1;w.craft=[next];beginGates(w);assert.equal(next.portals,null)
})
test('vertical redirection preserves projectile energy, timer and remaining range',()=>{
 const {w,p,v}=rig();link(w,p,v)
 const {a,b}=v.portals
 Object.assign(b,basis(0,Math.PI/2),{y:12})
 const o={x:a.x-3,y:10,z:-940}
 const g={...o,kind:'rocket',vx:105,vy:0,vz:0,fuse:1.2,_:{dir:{x:1,y:0,z:0}}}
 const hit=rayThrough(w,o,g._.dir,{end:{...o,x:o.x+6}},6,34,g)
 assert.ok(hit.through&&Math.abs(hit.remaining-3)<1e-6&&Math.abs(g.vy-105)<1e-6)
 assert.equal(g.fuse,1.2)
 assert.ok(g._.gateWait>w.time)
})
test('jump cannot skip a nearby occupied rotor or reset cooldown by swapping hulls',()=>{
 const {w,p,v}=rig();p._.input={}
 const b=parkedCraft({kind:'gunship',x:450,y:26,z:-940,yaw:0},3)
 command(w,p,v,'mode');w.time=.14;finishGates(w,[v,b])
 assert.equal(v.x,420)
 w.time=.16;finishGates(w,[v,b])
 assert.ok(v.x>420&&v.x<440)
 assert.ok(v._.safeUntil>w.time)
 const next=parkedCraft({kind:'voidwalker',x:420,y:26,z:-940,yaw:0},1)
 command(w,p,next,'mode');assert.ok(!next.jumpCharge)
 w.time=2.55;command(w,p,next,'mode');assert.ok(!next.jumpCharge)
 w.time=2.57;command(w,p,next,'mode');assert.ok(next.jumpCharge)
})
test('gravity tool pulls a parked car, drops occupied vehicles and never damages a driver',()=>{
 const w=new World(),p=w.add('p','試車'),v=w.act(p.id,'callCraft','tractor')
 const car=w.vehicles.find(a=>a.kind==='sedan'&&!a.seats.some(Boolean))
 Object.assign(v,{x:400,z:-940,y:0,yaw:Math.PI/2,extension:1})
 Object.assign(car,{x:423,z:-940,y:0,yaw:Math.PI/2})
 const pose={muzzle:{x:404,y:.87,z:-940},dir:{x:1,y:0,z:0}}
 w.actors=[]
 const run=press=>tractorStep(w,v,p,pose,press,[v,car],1/30)
 run({});assert.equal(v.towing,car.id)
 assert.ok(car.x<423)
 car.seats[0]='actor';run();assert.ok(!v.towing)
 car.seats[0]=null;w.time+=1;run({});w.time+=1;run({})
 assert.ok(car.speed>10&&!v.towing)
 const shot=w.events.at(-1)
 assert.equal(shot.push,true)
 assert.deepEqual([shot.tx,shot.tz],[car.x,car.z])
})
test('sonar returns rounded contacts with short duration and a server cooldown',()=>{
 const {w,p,v}=rig();v.kind='sub'
 w.craft.push(parkedCraft({kind:'boat',x:438,y:0,z:-940,yaw:0},5))
 sonar(w,v,p);const before=v.ping
 assert.equal(before.contacts.length,1)
 assert.equal(before.contacts[0].x%12,0)
 w.time+=2;sonar(w,v,p);assert.equal(before,v.ping)
 assert.ok(before.until<=4)
})
