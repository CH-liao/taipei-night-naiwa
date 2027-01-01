import {testHull} from './facility-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {helicopter,flies,flightKeys,nitrous} from '../public/flight-input.js'
import {craftSpecs,marine,fleetSpecs} from '../public/rules.js'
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
  assert.equal(flightKeys(kind,k=>k==='KeyC').jump,false)
  assert.equal(flightKeys(kind,k=>k==='Space').fire,false)
  assert.equal(flightKeys(kind,k=>k==='ControlRight').jump,true)
  if(helicopter(kind))run(90,['KeyW'])
  run(['jet','mirage','vtol','stealth'].includes(kind)?198:99,['KeyW','ControlLeft'])
  assert.ok(v.y>1&&v.speed>1,JSON.stringify([v.y,v.speed]))
  run(8,['KeyW'],.4)
  assert.ok(yaw>.001)
  run(8,['KeyW'],-.4)
  run(150,['ShiftLeft','KeyS'])
  assert.ok(v.grounded&&v.y<.1,JSON.stringify([v.x,v.z,v.y]))
  const shot=flightKeys(kind,k=>['Space','fire','ShiftLeft'].includes(k))
  assert.equal(shot.fire,true)
  assert.ok(!shot.jump&&!shot.sprint&&!shot.z&&shot.crouch)
  t.diagnostic(JSON.stringify({kind,top,altitude,yaw}))
  if(!nitrous(kind))return
  if(kind==='skycar')v.deploy=1
  if(kind==='jet'||craftSpecs[kind].runway){
    run(1,['KeyX','KeyW','ControlLeft'])
    assert.ok(v.grounded&&!v.boost&&v.charge===1)
    run(198,['KeyW','ControlLeft'])
    assert.ok(!v.grounded)
  }
  run(1,['KeyX','KeyW'])
  assert.ok(v.boost>1&&v.charge===0)
  run(kind==='voidwalker'?89:43,['KeyX','KeyW'])
  assert.ok(v.speed>10)
  run(30,[])
  run(1,['KeyX'])
  assert.ok(!v.boost&&v.charge<.2)
  // Keep the re-arm check airborne instead of gliding into the runway.
  if(['jet','stealth','mirage','vtol'].includes(kind))v.y=160
  run(kind==='voidwalker'?360:220,[])
  assert.equal(v.charge,1)
  run(1,['KeyX'])
  assert.ok(v.boost>1)
})
test('station ring only on the confirmed empty slot and stops on death, exit, swap or explosion',()=>{
  const me={hp:100,id:'p',vehicle:'v',seat:0},v={id:'v',kind:'tank',coax:false,rounds:0,reloadSlot:'rounds',seats:['p'],gunSpan:2,gunWait:2}
  const progress=()=>loadFraction(me,{received:1000},2,v)
  assert.ok(Math.abs(progress()-.5)<1e-6)
  assert.equal(gunOf(v).reload,2)
  for(const [obj,key,val] of [[v,'coax',true],[v,'destroyed',true],[me,'vehicle',null],[me,'hp',0],[v,'rounds',1],[v,'gunWait',0]]){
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
  const w=new World(),p=w.add('a','solo'),v=testHull(w,p,kind)
  Object.assign(v,{x:5,y:72,z:22,yaw:0,grounded:false,mode:1,deploy:1,rpm:1,speed:35})
  w.board(p,v,0,true)
  for(let i=0;i<40;i++){
    const keys=['KeyW',i<14?'ControlLeft':resolveKey({},'ShiftRight')]
    w.input('a',flightKeys(kind,k=>keys.includes(k)))
    w.step(dt)
    if(i===13||i===39){
      const sign=i===13?1:-1
      const level=helicopter(kind)||['hive','ufo','ufo2'].includes(kind)
      assert.ok((level?v.pitch===0:sign*v.pitch>0) && sign*v.vy>0 && v.speed>0,JSON.stringify([v.pitch,v.vy,v.speed]))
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

for(const [kind,s] of Object.entries(craftSpecs))test((kind==='kraken'?'amphibious hull approaches shore and stops at a solid obstacle · ':'wall or bank deflects the hull without overlap · ')+kind,()=>{
  const channel=water[0],boat=marine(kind)
  const start=boat?{x:channel.x+channel.w/2-s.d/2-.18,y:channel.y,z:channel.z,yaw:Math.PI/2}:
    {x:-74.5,z:121.5+s.d/2+.18,y:0,yaw:Math.PI}
  const v=parkedCraft({...start,kind},1)
  if(helicopter(kind))Object.assign(v,{spoolActive:true,rpm:1})
  v.speed=16
  let impact=0
  navigate(v,{},dt,[],speed=>impact=speed,()=>true)
  if(kind==='kraken'){
    // The amphibious hull can cross the water line. The first solid
    // behind this bank must arrest it and register the actual impact.
    assert.ok(v.speed>0&&v.x+s.d/2>channel.x+channel.w/2)
    for(let i=0;i<20;i++)navigate(v,{z:1},dt,[],speed=>impact=Math.max(impact,speed),()=>true)
    assert.ok(impact>14&&v.speed===0&&!blockedByWall(v,s))
    return
  }
  assert.ok(v.speed < -4 && v.speed > -9)
  assert.ok(!blockedByWall(v,s))
  if(boat)assert.ok(v.x+s.d/2<=channel.x+channel.w/2)
  else assert.ok(impact>14)
})

for(const kind of ['hovercar','hoverbike','skycar','jetpack']){
  test(kind+' · speed ceiling through takeoff, strafe, nitro and landing',()=>{
    for(const upgraded of [false,true]){
      const v=parkedCraft({kind,x:kind==='skycar'?320:340,y:0,z:kind==='skycar'?-952:-940,yaw:Math.PI/2},1)
      if(upgraded)Object.assign(v,{kit:2048,mod:2})
      const cruise={z:1,flight:true}
      const step=input=>navigate(v,input,dt,[],(speed,body,landing)=>assert.ok(landing,'unexpected wall'),()=>true)
      for(let i=0;i<115;i++)step(cruise)
      assert.ok(v.grounded)
      const groundSpeed=v.speed,bike=kind==='hoverbike'
      if(bike)assert.equal(Math.round(groundSpeed*3.6),175)
      const fixed=bike||kind==='jetpack'
      const cap=bike?175/3.6:fixed?120/3.6:kind==='skycar'?groundSpeed/.54:groundSpeed*.6
      assert.ok(groundSpeed>18)
      if(kind==='skycar')v.mode=v.deploy=1
      const speed=()=>Math.hypot(v.speed,v.lateral)
      for(let i=0;i<(kind==='skycar'?42:24);i++){
        step({...cruise,jump:true})
        assert.ok(!v.grounded&&speed()<=cap+1e-6)
      }
      assert.ok(v.y>3&&Math.abs(speed()-cap)<1e-6)
      for(let i=0;i<55;i++){
        step({...cruise,sprint:true,nitro:true,x:.8,jump:i>25,crouch:i>25})
        const peak=bike?255/3.6:fixed?200/3.6:cap*2
        const ceiling=cap+(peak-cap)*(v.boost?1:(v.boostFade||0)/.38)
        assert.ok(speed()<=ceiling+1e-6)
        if(i===20)assert.ok(Math.abs(speed()-peak)<.01)
      }
      assert.ok(v.charge<1)
      for(let i=0;i<90;i++)step({flight:true,brake:true,crouch:true})
      assert.ok(v.grounded)
      // Return to the same clear runway for the folded-wing speed check.
      Object.assign(v,{mode:0,x:kind==='skycar'?320:340,z:-940,yaw:Math.PI/2})
      for(let i=0;i<115;i++)step(cruise)
      assert.ok(Math.abs(v.speed-groundSpeed)<1e-6)
    }
  })
}

test('UFO, helicopters and fixed wing aircraft keep full airspeed',()=>{
  for(const kind of ['ufo','heli','gunship','tandem','jet','stealth','bizjet','vtol']){
    const v=parkedCraft({kind,x:340,y:60,z:-940,yaw:Math.PI/2},1)
    Object.assign(v,{speed:craftSpecs[kind].speed,grounded:false,mode:1,deploy:1})
    navigate(v,{flight:true,z:1,sprint:true},dt,[],()=>assert.fail('unexpected impact'),()=>true)
    assert.ok(v.speed>=craftSpecs[kind].speed,kind)
  }
})

test('holding S brakes into reverse across the entire catalogue on land or water',()=>{
  for(const kind of Object.keys(fleetSpecs)){
    const w=new World(),p=w.add('a','solo'),v=testHull(w,p,kind)
    const river=water[0]
    const pos=marine(kind)?{x:kind==='frigate'?-1220:river.x,y:river.y,z:river.z,yaw:0}:{x:620,y:0,z:-940,yaw:Math.PI/2}
    Object.assign(v,pos,{speed:3,grounded:true})
    w.vehicles=w.vehicles.filter(u=>u===v)
    w.craft=w.craft.filter(u=>u===v)
    w.npcs=[]
    w.board(p,v,0,true)
    if(helicopter(kind))Object.assign(v,{rpm:1,spoolActive:true})
    const reverse={z:-1,...flightKeys(kind,k=>k==='KeyS')}
    for(let i=0;i<90;i++){
      w.input(p.id,reverse)
      w.step(dt)
      if(i===0)assert.ok(v.speed>0&&v.speed<3,kind)
    }
    const along=(v.x-pos.x)*Math.sin(pos.yaw)+(v.z-pos.z)*Math.cos(pos.yaw)
    assert.ok(v.speed<0&&along<0&&p.vehicle===v.id,kind)
  }
})
test('reverse cancels jet boost, with airborne braking for wings and backward thrust for hover',()=>{
  for(const kind of Object.keys(craftSpecs).filter(flies)){
    const v=parkedCraft({kind,x:330,y:0,z:-940,yaw:Math.PI/2},1)
    Object.assign(v,{grounded:false,y:112,speed:4,boost:1,deploy:1,mode:1})
    const reverse=flightKeys(kind,k=>['KeyS','Space','KeyX'].includes(k))
    assert.equal(reverse.z,-1)
    assert.ok(!reverse.nitro&&!reverse.sprint)
    for(let i=0;i<50;i++)navigate(v,reverse,dt,[v],()=>{},()=>true)
    assert.ok(!v.boost&&!v.grounded,kind)
    if(kind==='voidwalker')assert.equal(v.speed,0)
    else if(kind==='stealth')assert.ok(v.speed>4&&v.speed<=38)
    else if(kind==='jet'||craftSpecs[kind].runway||kind==='vtol')assert.equal(v.speed,0,kind)
    else assert.ok(v.speed<0,kind)
  }
})
