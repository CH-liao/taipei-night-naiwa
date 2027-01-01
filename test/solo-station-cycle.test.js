import {testHull} from './facility-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {groups,isThrowable} from '../public/arsenal.js'
import {gunOf,stations,hasSecondary,guided} from '../public/gunnery.js'
import {parkedCraft} from '../public/flight.js'
import {stationStep,mountedInput} from '../mounted-guns.js'
const dt=1/30
for(const kind of Object.keys(stations))for(const coax of hasSecondary(kind)?[false,true]:[false]){
  // Seeker cadence includes acquisition and is exercised with live targets in solo-titans.
  if(kind==='tractor')continue // Edge-triggered tow and release are tested separately.
  if(coax&&(guided(kind)||kind==='spider'))continue
  test('held trigger cadence · '+kind+(coax?' MG':''),()=>{
    const w=new World(()=>.5),p=w.add('p','測試')
    const v=testHull(w,p,kind)
    Object.assign(v,{x:620,y:0,z:-940,yaw:Math.PI/2,coax,extension:1})
    w.board(p,v,0,true)
    w.actors=[p]
    assert.equal(v.seats[0],p.id)
    const gun=gunOf(v)
    if(kind==='b2'&&coax)Object.assign(v,{grounded:false,y:60})
    const custom={
      voidwalker:coax?[1.2,3,2]:[1/21,60,2.5],sub:coax?[1.1,2,5]:[1.6,4,5],
      seawolf:coax?[.38,2,3.8]:null,storm:coax?[.52,6,4]:null,frigate:coax?[.115,0,0]:[.6125,5,1.25],salvo:[.2,12,3],fang:coax?[1.3,2,6]:null,hive:coax?[10,1,10]:[.5,1,.5]}[kind]
    if(custom){
      const [interval,capacity,reload]=custom
      assert.equal(gun.interval,interval)
      assert.equal(gun.reload,reload)
      if(kind==='salvo')assert.equal(gun.speed,296)
      if(capacity)assert.equal(gun.clip,capacity)
      let next=0,shots=0
      for(let tick=0;shots<Math.max(5,capacity*2)&&tick<1600;tick++){
        w.time+=dt
        const i={fire:true,trigger:tick}
        mountedInput(p,i,{yaw:v.yaw,coax})
        p._.input=i;p._.last=w.time
        w.events=[]
        stationStep(w,v,[v],dt)
        assert.equal(w.events.filter(e=>e.type==='mounted').length,+(tick===next),kind+' tick '+tick)
        if(tick===next){
          shots++
          if(gun.voidPulse&&shots%capacity)next+=Math.ceil((shots%capacity)*30/21)-Math.ceil((shots%capacity-1)*30/21)
          else next+=Math.ceil((capacity&&shots%capacity===0?reload:interval)/dt-1e-6)
        }
      }
      assert.ok(shots>=Math.max(5,capacity*2))
      return
    }
    const heavy=kind==='b2'&&coax||!coax&&kind==='tank'
    const capacitor=coax?undefined:({mech:.4,railtank:2.6,spider:2.4,ufo2:4.5,skyfort:.625})[kind]
    const clip=kind==='b2'?16:8,cycle=kind==='tank'?66:kind==='b2'?10.5:30
    assert.equal(gun.interval,capacitor??(heavy?kind==='tank'?2.2:kind==='b2'?.35:1:gun.unlimited?kind==='falcon'?.05:kind==='seawolf'?.1:kind==='mirage'?1/23.4:1/27:0))
    assert.equal(gun.reload,capacitor??(heavy?2:0))
    let remaining=clip,next=0
    for(let tick=0;tick<(capacitor?Math.round(3*capacitor/dt)+1:heavy?cycle*(clip-1)+61:120);tick++){
      w.time+=dt
      const state={fire:true,trigger:tick}
      mountedInput(p,state,{yaw:v.yaw,coax})
      p._.input=state;p._.last=w.time
      w.events=[]
      stationStep(w,v,[v],dt)
      const shot=capacitor?tick%Math.round(capacitor/dt)===0:heavy?tick===next:!gun.unlimited||tick%2===0
      if(heavy&&shot){
        remaining=(remaining||clip)-1
        next=tick+(remaining?Math.round(cycle*(clip-remaining))-Math.round(cycle*(clip-remaining-1)):60)
      }
      const count=gun.airCannon||kind==='storm'?tick===0?1:Math.floor(tick*gun.roundsPerSecond/30+1e-7)-Math.floor((tick-1)*gun.roundsPerSecond/30+1e-7):kind==='gunship'?Math.floor((tick+1)*324/125)-Math.floor(tick*324/125):
        kind==='fang'&&!coax?Math.floor((tick+1)*11/10)-Math.floor(tick*11/10):+shot
      assert.equal(w.events.filter(e=>e.type==='mounted').length,count)
      if(heavy)assert.equal(v.rounds,remaining)
      else if(capacitor)assert.ok(Math.abs(v.gunWait-(capacitor-tick%Math.round(capacitor/dt)*dt))<1e-6)
      else assert.equal(v.gunWait,0)
      assert.equal(v.reloadSlot,heavy&&!remaining?'rounds':null)
    }
  })
}

test('UFO pulse reaches 1240 m with manual aim and unchanged direct damage',()=>{
  const gun=stations.ufo.gun
  assert.equal(guided('ufo'),false)
  assert.equal(hasSecondary('ufo'),false)
  assert.equal(gun.radius,0)
  assert.equal(gun.damage,13)
  assert.ok(gun.structure<stations.heli.gun.structure)
  assert.equal(gun.range,1240)
  for(const distance of [100,295,320,1235,1250]){
    const w=new World(),p=w.add('a','solo'),v=w.act(p.id,'callCraft','ufo')
    const far=distance>1000
    Object.assign(v,{x:far?0:300,y:far?220:0,z:-940,yaw:Math.PI/2,extension:1,grounded:!far})
    const u=far?parkedCraft({kind:'heli',x:distance,z:-940,y:220,yaw:0},950):
      w.loanVehicle('sedan',{x:300+distance,z:-940,y:0,yaw:0})
    if(far)u.grounded=false
    w.npcs=[];w.vehicles=far?[]:[u];w.craft=far?[v,u]:[v]
    w.board(p,v,0,true)
    w.input(p.id,{yaw:v.yaw,pitch:0,fire:true})
    w.step(dt)
    const shot=w.events.find(e=>e.type==='mounted')
    assert.ok(shot.pulse)
    assert.equal(shot.targetId===u.id,distance<gun.range,String(distance))
    assert.ok(Math.hypot(shot.tx-shot.x,shot.ty-shot.y,shot.tz-shot.z)<=gun.range+.001)
  }
})

test('UFO beam burns through one full tank, without transferring heat or repeating the explosion',()=>{
  const w=new World(),p=w.add('pilot','測試'),v=w.act(p.id,'callCraft','ufo')
  Object.assign(v,{x:300,y:0,z:-940,yaw:Math.PI/2,extension:1})
  const tank=w.loanVehicle('tank',{x:330,z:-940,y:0,yaw:0})
  const spare=w.loanVehicle('tank',{x:360,z:-940,y:0,yaw:0})
  w.vehicles=[tank,spare];w.npcs=[];w.craft=[v]
  w.board(p,v,0,true)
  const driver=w.add('target','駕駛')
  w.board(driver,tank,0,true)
  let bursts=0
  function step(fire){
    w.events=[]
    w.input(p.id,{fire,yaw:v.yaw,pitch:0})
    w.step(dt)
    bursts+=w.events.filter(e=>e.type==='boom'&&e.wreck===tank.id).length
    return w.events.find(e=>e.type==='plate')
  }
  const cold=step(true)
  assert.equal(cold.target,tank.id)
  assert.equal(cold.heat,0)
  for(let i=0;i<22;i++)step(true)
  const warm=step(true)
  assert.ok(warm.damage>cold.damage&&warm.heat===66)
  tank.z+=20
  const switched=step(true)
  assert.equal(switched.target,spare.id)
  assert.equal(switched.heat,0)
  tank.z-=20
  assert.equal(step(true).heat,69)
  for(let i=0;i<10;i++)step(true)
  for(let i=0;i<10;i++)step(false)
  assert.equal(step(true).heat,100)
  for(let i=0;i<45;i++)step(true)
  const hot=step(true)
  assert.equal(hot.heat,100)
  assert.ok(hot.damage>cold.damage*9)
  for(let i=0;i<120;i++)step(true)
  assert.ok(tank.destroyed)
  assert.equal(driver.hp,0)
  assert.equal(driver.death.mount,'ufo')
  assert.equal(driver.death.armament,stations.ufo.gun.name)
  assert.equal(bursts,1)
})

for(const kind of ['bike','superbike','naked','dirtbike','cruiser','motogp','maglev']){
  test(kind+' · shoot across the moving bike, reload, holster, retain seat and heading',()=>{
    const w=new World(),p=w.add('r','solo'),v=testHull(w,p,kind)
    Object.assign(v,{x:300,y:0,z:-940,yaw:0})
    w.vehicles=w.vehicles.filter(u=>u===v)
    w.craft=w.craft.filter(u=>u===v)
    w.npcs=[]
    w.board(p,v,0,true)
    const step=(fire=false,z=0)=>{
      w.input(p.id,{yaw:Math.PI/2,pitch:0,fire,aim:true,z})
      w.step(dt)
      return w.snapshot().events
    }
    for(const k of [2,3,11,12,13]){
      w.act(p.id,'equip',k)
      w.act(p.id,'equip',19)
      assert.equal(p.weapon,k)
      const slot=p.inventory[k],before=slot.ammo,reserve=slot.reserve
      const events=step(true,1)
      const shot=events.find(e=>e.type==='shot')
      assert.ok(shot&&shot.weapon===k&&shot.tx-shot.x>8)
      assert.ok(!events.some(e=>e.type==='mounted'||e.type==='launch'))
      assert.equal(slot.ammo,before-1)
      assert.ok(Math.abs(p.yaw)<.01&&v.speed>0)
      w.act(p.id,'reload')
      assert.ok(p.reload>0)
      for(let t=0;t<75;t++)step()
      assert.deepEqual([slot.ammo,slot.reserve,p.vehicle],[before,reserve-1,v.id])
    }
    w.act(p.id,'equip',0)
    assert.ok(!p.rideGun)
    w.act(p.id,'equip',2)
    w.leave(p,null,true)
    assert.ok(!p.rideGun&&!p.vehicle)
  })
}

test('hoverbike only fires mounted weapons and retains stored sidearms and throwables',()=>{
  for(const held of [...groups[1],...groups[2],...groups[7]]){
    const w=new World(),p=w.add('r','solo'),v=w.act(p.id,'callCraft','hoverbike')
    w.act(p.id,'equip',held)
    assert.equal(p.weapon,held)
    const before=structuredClone(p.inventory[held])
    if(isThrowable(held)){p.primed=true;p.charge=.7}
    w.board(p,v,0,true)
    assert.equal(p.vehicle,v.id)
    assert.ok(!p.rideGun&&!p.primed&&!p.charge)
    for(const k of [...groups[1],...groups[2],...groups[7]]){
      w.act(p.id,'equip',k)
      assert.equal(p.weapon,held)
      assert.ok(!p.rideGun)
    }
    w.input(p.id,{yaw:v.yaw,pitch:0,fire:true,flight:true})
    w.step(dt)
    assert.equal(v.rounds,8)
    assert.ok(w.events.some(e=>e.type==='mounted'&&e.voice==='mountedMG'))
    assert.ok(!w.events.some(e=>e.id===p.id&&(e.type==='shot'||e.type==='throw')))
    assert.deepEqual(p.inventory[held],before)
    w.leave(p,null,true)
    assert.ok(!p.vehicle&&!p.rideGun)
    assert.equal(p.weapon,held)
  }
})

test('four wheels and jet skis reject handheld fire',()=>{
  for(const kind of ['sedan','jetski']){
    const w=new World(),p=w.add('r','solo'),v=testHull(w,p,kind)
    w.board(p,v,0,true)
    w.act(p.id,'equip',3)
    assert.equal(p.weapon,0)
    assert.ok(!p.rideGun)
  }
})
