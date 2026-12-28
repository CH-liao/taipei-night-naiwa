import test from 'node:test'
import assert from 'node:assert/strict'
import {flies,flightKeys,nitrous} from '../public/flight-input.js'
import {craftSpecs,marine} from '../public/rules.js'
import {water} from '../public/map.js'
import {blockedByWall} from '../public/driving.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {loadFraction} from '../public/load-ring.js'
import {gunOf} from '../public/gunnery.js'
import {resolveKey} from '../public/controls.js'
import {World} from '../sim.js'
const dt=1/30
for(const kind of Object.keys(craftSpecs).filter(flies))test('flight envelope and control edges · '+kind,t=>{
  const v=parkedCraft({kind,x:330,y:0,z:-940,yaw:Math.PI/2},1)
  if(kind==='skycar')v.mode=1
  let top=0,altitude=0,yaw=0
  const run=(n,keys,x=0)=>{
    const i={x,z:+keys.includes('KeyW'),...flightKeys(kind,k=>keys.includes(k))}
    for(let j=0;j<n;j++){
      navigate(v,i,dt,[],()=>{},()=>true)
      top=Math.max(top,v.speed)
      altitude=Math.max(altitude,v.y)
      yaw=Math.max(yaw,Math.abs(v.yaw-Math.PI/2))
    }
  }
  assert.equal(flightKeys(kind,k=>k==='KeyC').jump,true)
  assert.equal(flightKeys(kind,k=>k==='Space').fire,false)
  assert.equal(flightKeys(kind,k=>k==='ControlRight').jump,true)
  run(99,['KeyW','ControlLeft'])
  assert.ok(v.y>1&&v.speed>1,JSON.stringify([v.y,v.speed]))
  run(8,['KeyW'],.4)
  assert.ok(yaw>.001)
  run(8,['KeyW'],-.4)
  run(150,['ShiftLeft','KeyS'])
  assert.ok(v.grounded&&v.y<.1,JSON.stringify([v.x,v.z,v.y]))
  const shot=flightKeys(kind,k=>['Space','fire','ShiftLeft'].includes(k))
  assert.equal(shot.fire,true)
  assert.ok(!shot.jump&&shot.sprint&&shot.crouch)
  t.diagnostic(JSON.stringify({kind,top,altitude,yaw}))
  if(!nitrous(kind))return
  if(kind==='skycar')v.deploy=1
  run(1,['KeyX','KeyW'])
  assert.ok(v.boost>1&&v.charge===0)
  run(43,['KeyX','KeyW'])
  assert.ok(v.speed>10)
  run(30,[])
  run(1,['KeyX'])
  assert.ok(!v.boost&&v.charge<.2)
  run(220,[])
  assert.equal(v.charge,1)
  run(1,['KeyX'])
  assert.ok(v.boost>1)
})
test('station ring only on the confirmed empty slot and stops on death, exit, swap or explosion',()=>{
  const me={hp:100,id:'p',vehicle:'v',seat:0},v={id:'v',kind:'tank',coax:true,belt:0,reloadSlot:'belt',seats:['p'],gunSpan:.65,gunWait:.65}
  const progress=()=>loadFraction(me,{received:1000},1.325,v)
  assert.ok(Math.abs(progress()-.5)<1e-6)
  assert.equal(gunOf(v).reload,0)
  for(const [obj,key,val] of [[v,'coax',false],[v,'destroyed',true],[me,'vehicle',null],[me,'hp',0],[v,'belt',1],[v,'gunWait',0]]){
    const before=obj[key];obj[key]=val;assert.equal(progress(),null);obj[key]=before
  }
})
test('a held X cannot refresh a boost when leaving or boarding',()=>{
  const w=new World(),p=w.add('p','單人'),v=w.act('p','callCraft','hoverbike')
  w.board(p,v,0,true)
  w.input('p',{nitro:true,flight:true,z:1})
  w.step(dt)
  assert.equal(v.charge,0)
  w.leave(p,null,true);w.board(p,v,0,true)
  w.input('p',{nitro:true,flight:true,z:1});w.step(dt)
  assert.equal(w.events.filter(e=>e.type==='nitro').length,1)
})

for(const kind of Object.keys(craftSpecs).filter(flies))test('server follows held flight controls · '+kind,()=>{
  const w=new World(),p=w.add('a','solo'),v=w.act('a','callCraft',kind)
  Object.assign(v,{x:5,y:72,z:22,yaw:0,grounded:false,mode:1,deploy:1,rpm:1,speed:35})
  w.board(p,v,0,true)
  for(let i=0;i<40;i++){
    const keys=['Space',i<14?'ControlLeft':resolveKey({},'ShiftRight')]
    w.input('a',flightKeys(kind,k=>keys.includes(k)))
    w.step(dt)
    if(i===13||i===39){
      const sign=i===13?1:-1
      assert.ok(sign*v.pitch>0 && sign*v.vy>0 && v.speed>0,JSON.stringify([v.pitch,v.vy,v.speed]))
    }
  }
})

test('hover coupe holds position after lift controls are released',()=>{
  const v=parkedCraft({kind:'hovercar',x:330,y:0,z:-940,yaw:0},1)
  const step=jump=>navigate(v,{flight:true,jump},dt,[],()=>assert.fail('unexpected impact'),()=>true)
  for(let i=0;i<50;i++)step(true)
  for(let i=0;i<40;i++)step(false)
  const height=v.y
  for(let i=0;i<90;i++)step(false)
  assert.ok(height>10&&Math.abs(v.y-height)<.001)
  assert.equal(v.vy,0)
  assert.equal(v.x,330)
  assert.equal(v.z,-940)
})

for(const [kind,s] of Object.entries(craftSpecs))test('wall or bank deflects the hull without overlap · '+kind,()=>{
  const channel=water[0],boat=marine(kind)
  const start=boat?{x:channel.x+channel.w/2-s.d/2-.18,y:channel.y,z:channel.z,yaw:Math.PI/2}:
    {x:-74.5,z:121.5+s.d/2+.18,y:0,yaw:Math.PI}
  const v=parkedCraft({...start,kind},1)
  v.speed=16
  let impact=0
  navigate(v,{},dt,[],speed=>impact=speed,()=>true)
  assert.ok(v.speed < -4 && v.speed > -9)
  assert.ok(!blockedByWall(v,s))
  if(boat)assert.ok(v.x+s.d/2<=channel.x+channel.w/2)
  else assert.ok(impact>14)
})
