import {testHull} from './facility-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {gunOf,stations,hasSecondary} from '../public/gunnery.js'
import {burstImpact,stationStep} from '../mounted-guns.js'
import {craftSpecs} from '../public/rules.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {craftTune,specialAirLimit} from '../public/fleet-craft-physics.js'
import {flies} from '../public/flight-input.js'
import {makeCar} from '../public/cars.js'
import {fieldEffects} from '../public/gravity-field.js'
import {Group} from 'three'

import {weapons,isGun} from '../public/arsenal.js'
const dt=1/30
for(const kind of ['jet','stealth','vtol','mirage'])test(kind+' secondary mode selects thermal seeker only, lock and rearm across switches',()=>{
  const w=new World(),p=w.add('p','pilot'),v=testHull(w,p,kind)
  Object.assign(v,{x:500,y:130,z:-830,yaw:0,grounded:false,extension:1,rpm:1})
  w.board(p,v,0,true)
  const t=parkedCraft({kind:'heli',x:500,y:130,z:-710,yaw:0},99)
  Object.assign(t,{y:130,grounded:false})
  w.board(w.add('rival','rival'),t,0,true)
  w.actors=[p];w.craft=[v,t];w.vehicles=[];w.events=[]
  const tick=(coax,fire,aim=false)=>{
    w.time+=dt
    w.input(p.id,{yaw:0,pitch:.01,coax,fire,aim})
    w.flightLock(v,p,w.craft,dt)
    stationStep(w,v,w.craft,dt)
  }
  assert.equal(v.hp,({jet:280,stealth:250,vtol:270,mirage:214})[kind])
  for(let i=0;i<10;i++)tick(false,false,true)
  // The target subtends a smaller angle than the MG dispersion at 120 m.
  tick(false,true,true)
  const fired=w.events.find(e=>e.type==='mounted')
  assert.equal(fired.voice,'autocannon')
  assert.ok(fired.tz>fired.z+.99)
  const shell=w.projectiles.shift()
  assert.ok(shell.airCannon&&shell.vz>390)
  assert.equal(v.target,null)
  tick(true,false,true)
  assert.equal(gunOf(v).name,'熱追蹤導彈')
  assert.ok(v.lock<1&&v.lock>.5)
  tick(true,false,true)
  assert.equal(v.lock,1)
  assert.equal(w.projectiles.length,0)
  assert.ok(v.lock>0)
  tick(false,false)
  assert.equal(v.lock,0)
  for(let i=0;i<236;i++)tick(true,i>=25,true)
  assert.equal(w.projectiles.length,8)
  assert.ok(w.projectiles.every(g=>g._.thermal&&g.target===t.id))
  assert.equal(v.rounds,0)
  assert.equal(v.reloadSlot,'rounds')
  const ammo=v.gunWait,ms=w.projectiles[0],before=t.hp
  for(let i=0;i<8;i++)tick(false,true)
  assert.equal(gunOf(v).name,'空用高爆機砲')
  assert.ok(v.gunWait<ammo&&v.rounds===0)
  for(let i=0;i<85;i++)tick(true,false,true)
  assert.equal(v.rounds,8)
  t.x+=3
  for(let i=0;i<30;i++)if(w.boltStep(ms,dt)===false)break
  assert.ok(ms._.dir.x>0&&t.hp<before)
})
for(const kind of Object.keys(craftSpecs).filter(flies))test(kind+' full-speed facade damage depends on craft class and remaining durability',()=>{
  const w=new World(),p=w.add('a','pilot'),v=testHull(w,p,kind)
  const approach={x:-859.3384,y:16,z:-268.7-craftSpecs[kind].d/2-.28,boost:1,charge:0,speed:craftSpecs[kind].speed*2,yaw:0,grounded:false,vy:0,rpm:1,mode:1,deploy:1}
  Object.assign(v,approach)
  w.board(p,v,0,true)
  assert.ok(p.vehicle)
  w.actors=[p];w.events=[]
  const hit=()=>{
    Object.assign(v,approach)
    for(let i=0;i<8;i++){
      w.time+=dt;w.input(p.id,{nitro:true,flight:true,z:1,yaw:0});w.craftStep(v,[v],dt)
      if(v.destroyed)break
    }
  }
  // One collision can now destroy a weakened hull. An intact slow
  // aircraft may survive several impacts, depending on its armour.
  v.hp=1
  hit()
  assert.ok(v.destroyed&&!v.hp&&!p.hp&&!p.vehicle)
  w.act(p.id,'exit')
  w.hurt(p,200,null,0,{cause:'crash'})
  for(let i=0;i<17;i++)w.step(dt)
  assert.ok(!p.hp&&!p.vehicle)
  w.step(dt)
  assert.ok(!p.hp&&!p.vehicle&&!v.seats.includes(p.id)&&!p.parachute)
  assert.equal(w.events.filter(e=>e.type==='kill'&&e.id===p.id&&e.cause==='buildingImpact').length,1)
  const blasts=w.events.filter(e=>e.type==='boom'&&e.wreck===v.id)
  assert.deepEqual(blasts.map(e=>e.radius),[10])
  assert.deepEqual(blasts[0].crew,[p.id])
})
test('the same facade deflects a glancing 55 m/s pass and a slow head-on tap',()=>{
  for(const [yaw,speed] of [[0,9],[0,17],[1.34,55],[1.46,55]]){
    const w=new World(),p=w.add('a','pilot'),v=w.act(p.id,'callCraft','jet')
    const z=-268.6825-3.3*Math.sin(yaw)-4.1*Math.cos(yaw)-.1
    Object.assign(v,{x:-863,y:16,z,speed,yaw,grounded:false,vy:0,rpm:1})
    w.board(p,v,0,true);w.actors=[p];w.events=[]
    for(let i=0;i<6;i++){w.time+=dt;w.input(p.id,{flight:true,z:1,yaw});w.craftStep(v,[v],dt)}
    assert.ok(w.events.some(e=>e.type==='crash'&&e.speed>0&&e.speed<18))
    assert.ok(p.vehicle===v.id&&!v.destroyed&&v.hp>0)
    assert.ok(!w.events.some(e=>e.type==='boom'))
  }
})

for(const [k,weapon] of weapons.entries())if(isGun(k))test(weapon.name+' reload immediately on last shot with released trigger',()=>{
  for(const reserve of [0,weapon.clip+1]){
    const w=new World(),p=w.add('p','pilot')
    w.act(p.id,'equip',k)
    w.actors=[p];p.spin=1
    const m=Object.assign(p.inventory[k],{ammo:1,reserve})
    w.attack(p,{fire:true,pitch:.33,yaw:0})
    assert.equal(m.ammo,0)
    assert.equal(p.reload,reserve?weapon.reload:0)
    for(let i=0;i<Math.ceil(weapon.reload/dt)+3;i++)w.playerStep(p,dt)
    assert.equal(p.reload,0)
    assert.deepEqual([m.ammo,m.reserve],reserve?[weapon.clip,1]:[0,0])
  }
})

for(const kind of Object.keys(craftSpecs).filter(flies))test(kind+' X drives forward within the boost ceiling with or without W',()=>{
  for(const z of [0,1]){
    const v=parkedCraft({kind,x:0,y:270,z:-100,yaw:0},1)
    Object.assign(v,{deploy:1,mode:1,rpm:1,grounded:false,energy:1})
    const base=Math.min(specialAirLimit(v),craftTune(v).speed)
    const step=i=>navigate(v,{flight:true,z,nitro:true,...i},dt,[],()=>assert.fail('collision'),()=>true)
    for(let i=0;i<15;i++)step()
    const peak={voidwalker:442,heli:260,jet:510,mirage:607,stealth:614,gunship:313.5,vtol:509,jetpack:200,hoverbike:255,hive:230}[kind]
    const ratio=peak?peak/3.6/base:2
    assert.ok((v.speed-base)*3.6>=80-1e-6)
    assert.ok(Math.abs(v.speed/base-ratio)<1e-6)
    const start=v.z
    for(let i=0;i<15;i++)step()
    assert.ok(Math.abs(v.z-start-base*ratio/2)<.001)
    assert.equal(v.charge,0)
    step({brake:true})
    assert.equal(v.boost,0)
    assert.ok(v.speed>base&&v.speed<2*base)
    for(let i=0;i<20;i++)step()
    assert.ok(v.speed<=base+.01)
    assert.ok(v.charge<.2)
  }
})

test('all mounted MG slots burst on solid impact only, original heat pulse stays independent',()=>{
  const slots=[]
  for(const kind of Object.keys(stations))for(const coax of hasSecondary(kind)?[false,true]:[false]){
    const gun=gunOf({kind,coax})
    if(gun.voice!=='mountedMG')continue
    if(kind==='ufo'){assert.ok(gun.melt&&!gun.burstRadius);continue}
    assert.equal(gun.name,kind==='storm'?'重機槍':kind==='railtank'?'同軸輕機槍':'爆裂機槍')
    assert.equal(gun.burstRadius,1.35)
    slots.push(kind)
  }
  assert.ok(slots.length>=10)
  const w=new World(),p=w.add('pilot','測試'),v=w.act(p.id,'callCraft','military')
  Object.assign(v,{x:385,y:0,z:-940,yaw:Math.PI/2})
  w.board(p,v,0,true);w.actors=[p]
  const shoot=pitch=>{
    for(let i=0;i<31;i++){
      w.time+=dt;p._.last=w.time;p._.input={yaw:v.yaw,pitch,fire:i===30}
      stationStep(w,v,[v],dt)
    }
    return w.events.at(-1)
  }
  assert.equal(shoot(.44).burst,undefined)
  const floor=shoot(-.38)
  assert.equal(floor.burst,1.35)
  assert.ok(Math.abs(floor.ty)<.01)
})
test('burst has radial falloff, no double damage, no transfer across a wall or spawn shield',()=>{
  const p={id:'p'},v={id:'v'},direct={id:'d',hp:100,x:385,y:0,z:-940}
  const at=x=>({...direct,x:385+x})
  const near=at(.22),edge=at(.92),far=at(1.42),protectedActor={...near,protect:1}
  const hits=[]
  const w={actors:[direct,near,edge,far,protectedActor],hurt:(a,d)=>hits.push([a,d])}
  const burst=()=>burstImpact(w,stations.military.gun,p,v,direct,{...direct,y:.93},{x:0,y:0,z:1},[v])
  burst()
  assert.equal(hits.length,2)
  assert.equal(hits[0][0],near)
  assert.equal(hits[1][0],edge)
  assert.ok(hits[0][1]>hits[1][1]&&hits[0][1]<=4)
  hits.length=0
  Object.assign(direct,{x:-74.5,z:121.55})
  w.actors=[{...direct,z:121.2}]
  burst()
  assert.deepEqual(hits,[])
})

test('black hole forms only on impact, attracts nearby exposed bodies, bursts exactly once after 60 ticks',()=>{
  const w=new World(),owner=w.add('pilot','測試')
  const gun=stations.ufo2.gun
  Object.assign(owner,{x:390,z:-940,y:0,protect:0})
  const npc=w.npcs.find(n=>n.role==='ped'&&!n.vehicle)
  Object.assign(npc,{x:382,y:0,z:-940,protect:0})
  const edge={...npc,id:'edge',x:399},outside={...npc,id:'outside',x:403.1}
  const far={...npc,x:395},safe={...npc,x:387,protect:1}
  const car=w.vehicles.find(v=>v.kind==='sedan')
  Object.assign(car,{x:385,z:-935,y:0,yaw:0,speed:0,lateral:0})
  const flying=parkedCraft({kind:'ufo',x:385,y:3,z:-944,yaw:0},2)
  flying.grounded=false
  w.actors=[owner,npc,far,safe,edge,outside];w.vehicles=[car];w.craft=[flying];w.npcs=[npc];w.mobile=[car,flying]
  const g={kind:'rocket',id:'r',by:owner.id,source:'ship',weapon:20,x:385,y:1,z:-940,
    vx:0,vy:-48,vz:0,fuse:1,_:{owner,dir:{x:0,y:-1,z:0},gun}}
  assert.equal(w.projectileStep(g,dt),true)
  assert.equal(g.field,'gravity');assert.equal(g.fuse,2)
  assert.equal(g.fieldRadius,18)
  assert.equal(gun.pullRadius,9)
  for(let i=0;i<59;i++)assert.equal(w.projectileStep(g,dt),true)
  assert.equal(w.events.filter(e=>e.type==='boom').length,0)
  assert.ok(npc.x>382)
  assert.equal(owner.x,390);assert.equal(far.x,395);assert.equal(safe.x,387)
  assert.equal(edge.x,399);assert.equal(edge.hp,100);assert.equal(outside.hp,100)
  assert.ok(car.speed<0&&flying.speed>0&&flying.vy<0)
  assert.equal(w.projectileStep(g,dt),false)
  assert.equal(w.events.filter(e=>e.type==='boom').length,1)
  assert.ok(npc.hp<100)
  assert.ok(edge.hp<100 && edge.hp>0,'14 m receives falloff damage beyond attraction')
  assert.equal(outside.hp,100,'18.1 m stays outside the blast')
})

test('field visuals reuse the same geometry, then retire when a projectile leaves',()=>{
  const root=new Group(),update=fieldEffects(root)
  const field={x:1,y:2,z:3,fuse:1.4,field:'gravity',fieldRadius:15}
  for(let i=0;i<100;i++){
    update(i,[field]);assert.equal(root.children.length,1);assert.ok(root.children[0].visible)
    update(i,[]);assert.equal(root.children[0].visible,false)
  }
  for(const kind of ['spider','mech','ufo2','skyfort','railtank']){
    const m=makeCar(kind)
    m.userData.update({kind,speed:14,hp:100},.3,dt)
    m.updateMatrixWorld()
    m.traverse(c=>assert.ok(c.matrixWorld.elements.every(Number.isFinite)))
    m.userData.dispose()
  }
})
