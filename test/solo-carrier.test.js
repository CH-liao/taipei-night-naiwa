import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {fleetSpecs} from '../public/rules.js'
import {gunSeat,isGunner} from '../public/gunnery.js'
import {wakeStep} from '../carrier-operations.js'

test('classified hull size and survivability',()=>{
  for(const [kind,w,d,height,hp] of [['kraken',10.45,9.5,7.5,2400],['voidwalker',13.225,10.925,5.52,1500]]){
    const spec=fleetSpecs[kind]
    assert.deepEqual([spec.w,spec.d,spec.height,spec.hp],[w,d,height,hp])
  }
})

test('grip and left fire distinguish ordinary cars, pull-only armor and tanks',()=>{
  for(const kind of ['fang','sedan','apc','tank','bike']){
  const w=new World(()=>.5),p=w.add('p','試行')
   const a=w.act(p.id,'callCraft',kind)
   assert.ok(a)
   const v=parkedCraft({kind:'kraken',x:420,y:0,z:-940,yaw:0},910)
   w.npcs=[];w.vehicles=[a];w.craft=[v];w.actors=[p];w.board(p,v,0,true)
   Object.assign(a,{x:v.x,y:v.y,z:v.z+10,yaw:0})
   w.input(p.id,{yaw:0});w.act(p.id,'equipment','grip')
   assert.equal(!!v.gripping,kind!=='tank')
   for(let i=0;i<18;i++){w.input(p.id,{yaw:0});w.step(1/30)}
   w.input(p.id,{yaw:0,fire:true});w.step(1/30)

   const lift=kind==='bike'||kind==='sedan'
   assert.equal(a.speed,lift?15:0)
   assert.equal(a.liftSpeed||0,lift?3:0)
   assert.ok(!v.gripping)
  }
})

test('power station basement swims through the wet band then walks to the breaker',()=>{
  const w=new World(),p=w.add('one','試行')
  Object.assign(p,{x:1830,y:-6,z:413})
  let count=0
  for(let i=0;i<180;i++){
    w.input(p.id,{z:-1,yaw:Math.PI});w.step(1/30)
    if(p.swimming&&p.action==='swim')count++
  }
  assert.ok(count>90&&!p.swimming&&p.z<396)
  w.act(p.id,'use')
  assert.ok(p._.grid>w.time)
})

test('H pad retains local pose through climb and yaw, then releases on takeoff',()=>{
  const plane=(kind,y,z,id)=>({...parkedCraft({kind,x:420,y,z,yaw:0},id),y,grounded:false,rpm:1})
  const s=plane('skyfort',32,-940,1),b=plane('hoverbike',37,-935,2)
  function move(v,i){navigate(v,{flight:true,x:0,z:0,...i},1/30,[s,b],()=>{},()=>true)}
  for(let j=0;j<40;j++)move(b,{crouch:true})
  assert.ok(b.grounded&&b.carrier===s.id)
  for(let j=0;j<80;j++){move(s,{jump:true,z:1,x:.28});move(b,{})}
  assert.ok(b.grounded&&s.y>50&&Math.abs(b.y-s.y-3.09)<.001)
  assert.ok(Math.abs(Math.hypot(s.x-b.x,s.z-b.z)-5)<.001)
  for(let j=0;j<30;j++)move(b,{jump:true})
  assert.ok(!b.carrier&&!b.grounded&&b.y>s.y+7)
  s.seats=['pilot','gunner']
  assert.equal(gunSeat(s),1)
  assert.ok(isGunner(s,{hp:100,seat:1,vehicle:s.id}))
  assert.ok(!isGunner(s,{hp:100,seat:0,vehicle:s.id}))
})

test('tandem loads, slings and parachutes a single medical crate',()=>{
  const w=new World(),p=w.add('tester','運輸')
  const v=parkedCraft({kind:'tandem',x:420,y:0,z:-940,yaw:0},910)
  w.npcs=[];w.vehicles=[];w.craft=[v];w.actors=[p];w.board(p,v,0,true)
  function fly(n,input={}){for(let j=0;j<n;j++){w.input(p.id,input);w.step(1/30)}}
  w.act(p.id,'equipment','mode')
  fly(45);fly(96,{z:1});fly(100,{jump:true})
  assert.ok(v.load&&v.sling&&v.sling.y<v.y-6)
  w.act(p.id,'equipment','mode')
  assert.ok(!v.load&&!v.sling&&v.drop?.y>5)
  fly(160);assert.ok(v.drop.end>w.time&&v.drop.y===0)
  const other=w.add('patient','測試')
  Object.assign(other,{x:v.drop.x+1.7,y:0,z:v.drop.z,hp:45})
  fly(1)
  assert.equal(other.hp,100)
  assert.equal(v.drop,null)
})

test('wake transfers once to a dinghy after the large vessel leaves and expires',()=>{
 const ship={kind:'frigate',hp:10,x:-1800,z:0,yaw:0,speed:18,_:{}}
 const ski={kind:'jetski',hp:10,x:-1789.4,z:-16.2,vy:0,yaw:0,bank:0,lateral:0,_:{}}
 const w={craft:[ship,ski],time:1}
 wakeStep(w)
 assert.equal(ski.vy,0)
 w.craft=[ski];w.time=2
 wakeStep(w)
 const lift=ski.vy
 assert.ok(lift>1&&ski.lateral>0)
 wakeStep(w)
 assert.equal(ski.vy,lift)
 w.time=6;wakeStep(w)
 assert.equal(w.wakes.length,0)
})

test('multi-carrier landing picks the supporting H pad, independent of craft order',()=>{
  const plane=(kind,y,z,id)=>({...parkedCraft({kind,x:420,y,z,yaw:0},id),y,grounded:false,rpm:1})
  for(const kind of ['heli','hoverbike','jetpack','hovercar','ufo']){
    for(const reverse of [true,false])for(const [x,y] of [[405,32],[420,14],[420,55]]){
      const s=plane('skyfort',32,-940,1),b=plane(kind,37,-935,2)
      const other={...plane('skyfort',y,-940,3),x}
      const bodies=reverse?[b,s,other]:[other,s,b]
      let impacts=0
      for(let j=0;j<60;j++)navigate(b,{flight:true,x:0,z:0,crouch:true},1/30,bodies,(speed,body,touch)=>{if(!touch)impacts++},()=>true)
      assert.equal(b.carrier,s.id,kind)
      assert.equal(impacts,0)
      assert.ok(b.grounded&&Math.abs(b.y-35.09)<.001)
    }
  }
})

test('loaded flight deck leaves room to lift off at the ceiling',()=>{
  const plane=(kind,y,z,id)=>({...parkedCraft({kind,x:420,y,z,yaw:0},id),y,grounded:false,rpm:1})
  const s=plane('skyfort',490,-940,1),b=plane('heli',495,-935,2)
  const move=(v,i)=>navigate(v,{flight:true,x:0,z:0,...i},1/30,[s,b],()=>{},()=>true)
  for(let j=0;j<60;j++)move(b,{crouch:true})
  assert.equal(b.carrier,s.id)
  for(let j=0;j<50;j++){move(s,{jump:true});move(b,{})}
  assert.ok(b.y+2.7<=500)
  for(let j=0;j<30;j++)move(b,{jump:true})
  assert.ok(!b.grounded&&!b.carrier&&b.y>s.y+4)
})

test('climbing together cannot recapture the aircraft at the ceiling in either update order',()=>{
  const plane=(kind,y,z,id)=>({...parkedCraft({kind,x:420,y,z,yaw:0},id),y,grounded:false,rpm:1})
  for(const kind of ['heli','hoverbike','jetpack','hovercar','ufo'])for(const reverse of [false,true]){
    const s=plane('skyfort',490,-940,1),b=plane(kind,495,-935,2)
    const bodies=reverse?[b,s]:[s,b]
    let impacts=0
    const move=(v,i)=>navigate(v,{flight:true,x:0,z:0,...i},1/30,bodies,(speed,body,touch)=>{if(!touch)impacts++},()=>true)
    for(let j=0;j<60;j++)move(b,{crouch:true})
    assert.equal(b.carrier,s.id,kind)
    for(let j=0;j<50;j++){move(s,{jump:true});move(b,{})}
    for(let j=0;j<150;j++){
      for(const v of bodies)move(v,{jump:true})
      if(j>30)assert.ok(!b.carrier&&!b.grounded,kind+' recaptured at '+j)
    }
    assert.equal(impacts,0,kind)
    assert.ok(b.y-s.y>4,kind+' gap '+(b.y-s.y))
    const height=s.y
    b.x+=50
    for(let j=0;j<30;j++)move(s,{jump:true})
    if(kind==='heli')assert.ok(s.y>height+.5)
  }
})
