import {waypoints,spurY} from '../public/frontier.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {airBounds,bounds,ground,water,nearbyWalls} from '../public/map.js'
import {expressY,regionRoads,districts,terrain,riverZ,bridgeY} from '../public/world-regions.js'
import {vehicleStats,moveBody,traceWall,traceScene,vehiclePose} from '../public/rules.js'
import {movePlayer} from '../public/locomotion.js'
import {blockedByWall,resetDrive} from '../public/driving.js'
import {route} from '../public/navigation.js'
import {unpack,indexFrame,delta,wireNumber} from '../public/sync.js'
import {sectorLayout} from '../public/world-sectors.js'

const dt=1/30
test('expanded ground, flight, navigable water, immutable draw sectors and separate cells',()=>{
  assert.deepEqual(bounds,{minX:-2000,maxX:2000,minZ:-2000,maxZ:2000})
  assert.deepEqual(airBounds,{minX:-2500,maxX:2500,minZ:-2500,maxZ:2500,maxY:500})
  assert.equal(water[0].d,4000)
  const cells=sectorLayout()
  assert.equal(cells.length,753)
  for(const c of cells){
    assert.ok(c.land.length||c.roads.length||c.boxes.length||c.features.some(a=>a.id==='rig'||a.id==='abyss'))
    for(const b of c.boxes)assert.ok(nearbyWalls(b.x,b.z).includes(b))
  }
})

function scan(a,b,startY,kind){
  const dx=b.x-a.x,dz=b.z-a.z,yaw=Math.atan2(dx,dz),steps=Math.ceil(Math.hypot(dx,dz)*2)
  let y=startY
  for(let i=0;i<=steps;i++){
    const x=a.x+dx*i/steps,z=a.z+dz*i/steps,old=y
    y=ground(x,z,y)
    const v={x,z,y,yaw,kind}
    if(Math.abs(y-old)>.32||!moveBody({...v},0,0,.45)||kind&&blockedByWall(v,vehicleStats[kind]))
      assert.fail(JSON.stringify({a,b,x,y,z,old,kind}))
  }
}
test('all road centrelines clear both ways at 0.5 m spacing for walkers, motorbikes, sedans and sports cars',t=>{
  let metres=0
  for(const {x1,z1,x2,z2,type} of regionRoads){
    const a={x:x1,z:z1},b={x:x2,z:z2}
    metres+=Math.hypot(x2-x1,z2-z1)
    const h=type==='slip'?(_,z)=>spurY(z):type==='tunnel'?terrain:type==='parking'?(x,z)=>ground(x,z,-4.2):ground
    for(const kind of ['sedan','apex','bike']){
      scan(a,b,h(a.x,a.z),kind)
      scan(b,a,h(b.x,b.z),kind)
    }
  }
  t.diagnostic(JSON.stringify({metres,segments:regionRoads.length}))
})
test('core connects to every regional landmark without crossing buildings or the water at grade',()=>{
  assert.deepEqual(districts.map(d=>d.tag),[
    'station','office','cinema','market','mountain','airport','park','hills',
    'industry','express','home','port','ntu','ntust','beiping','arena','parkland'
  ])
  const spawn={x:16,z:-8,y:0}
  for(const destination of [...districts,...waypoints])for(const reverse of [false,true]){
    const a=reverse?destination:spawn,b=reverse?spawn:destination
    const points=route(a,b)
    assert.ok(points.length>=3,destination.name)
    assert.equal(points.at(-1).x,b.x)
    assert.equal(points.at(-1).z,b.z)
    for(let i=1;i<points.length;i++){
      const p=points[i-1]
      scan(p,points[i],p.y??ground(p.x,p.z))
    }
  }
})
test('tunnel, bridge decks, underpasses, mountain terrain and disjoint vertical collision',()=>{
  assert.equal(ground(96,-480,-6),-6)
  assert.equal(ground(96,-480,0),0)
  assert.equal(ground(-448,192,0),0)
  assert.equal(ground(-448,192,8),8)
  for(const [x,z,y] of [[96,-480,0],[-448,192,8],...riverZ.map(z=>[-156,z,13.2]),[-295,432,bridgeY(-295)],[-448,730,expressY(730)]]){
    assert.ok(Math.abs(traceWall({x,y:y+2,z},{x:0,y:-1,z:0})-2)<.001)
    assert.ok(traceWall({x,y:y-3,z},{x:0,y:1,z:0})<3)
  }
  assert.ok(Math.abs(vehiclePose({x:730,z:788,y:ground(730,788),kind:'sedan',yaw:Math.PI/2}).slopePitch)>.1)
  const o={x:780,y:terrain(780,788)+2,z:788}
  const hit=traceScene({},o,{x:0,y:-1,z:0},12,[],[],[])
  assert.ok(Math.abs(hit.end.y-terrain(o.x,o.z))<.005)
})

const trails=[
  ...riverZ.map(z=>[-345,z,1,0,354]),
  [-448,-780,0,1,1560],[96,-570,0,1,180],
  [655,788,1,0,259],[-832,-924,0,1,436]
]
test('walk, sprint, jump at ramps, traverse decks and both portals without falling through',()=>{
  for(const [x,z,dx,dz,metres] of trails){
    for(const sprint of [false,true]){
      const a={x,z,y:ground(x,z),stamina:100,hp:100,vy:0}
      for(let i=0;i<Math.ceil(30*(metres+1)/(sprint?7.5:4.5));i++){
        const old=a.y
        movePlayer(a,{x:dx,z:dz,sprint},dt,[],[],{jump:i===65})
        if(Math.abs(a.y-old)>.32||a.y<ground(a.x,a.z,a.y)-.05)assert.fail(JSON.stringify(a))
      }
      assert.ok(Math.hypot(a.x-x,a.z-z)>=metres,JSON.stringify(a))
    }
  }
})
test('authoritative 30 Hz drive with substep collisions at speed over bridges, highway, tunnel and gradients',()=>{
  const w=new World(),driver=w.add('tester','test')
  const fleet=w.vehicles
  w.npcs=[];w.craft=[];w.actors=[driver]
  for(const kind of ['sedan','apex','bike']){
    const v=fleet.find(u=>u.kind===kind&&!u.seats.some(Boolean))
    w.vehicles=[v]
    w.board(driver,v,0,true)
    for(const [x,z,dx,dz,metres] of trails){
      resetDrive(v)
      Object.assign(v,{x,z,y:ground(x,z),yaw:Math.atan2(dx,dz),speed:vehicleStats[kind].speed*.91})
      const hp=v.hp
      w.input(driver.id,{z:1,sprint:true})
      for(let i=0;i<Math.ceil((metres+5)*40/vehicleStats[kind].speed);i++){
        const old=v.y
        w.carStep(v,dt)
        if(v.hp!==hp||v.sinking||Math.abs(v.y-old)>.62)assert.fail(JSON.stringify([kind,x,z,v.x,v.y,v.z,old,v.hp]))
        if(Math.hypot(v.x-x,v.z-z)>=metres)break
      }
      assert.ok(Math.hypot(v.x-x,v.z-z)>=metres,JSON.stringify([kind,x,z,v.x,v.y,v.z]))
    }
    w.leave(driver,null,true)
  }
})
test('regional entities sleep, return and share high altitude deltas without duplication',()=>{
  const w=new World(),p=w.add('local','test'),peer={}
  w.step(dt)
  const base=w.snapshot()
  let prior=indexFrame(base)
  unpack({...base,full:true},peer)
  for(const [x,y,z] of [[672,0,288],[-904,22,-785],[1994.877,498.267,-1997.541],[672,0,288]]){
    Object.assign(p,{x,y,z})
    for(let n=0;n<15;n++)w.step(dt)
    const state=w.snapshot(),packet=delta(state,prior,15,true)
    unpack(JSON.parse(JSON.stringify({...packet,steps:15},wireNumber)),peer)
    prior=indexFrame(state)
    for(const k of ['players','npcs','vehicles','craft']){
      assert.equal(peer[k].size,state[k].length)
      for(const a of state[k])assert.ok(peer[k].has(a.id))
    }
    for(const k of ['x','y','z'])assert.ok(Math.abs(peer.players.get(p.id)[k]-p[k])<.001)
    if(x===672)assert.ok(state.npcs.some(n=>n.id.startsWith('nr')&&n.hp))
  }
})

import {parking} from '../public/world-regions.js'
import {sheltered} from '../public/weather.js'
import {supplyPoints} from '../public/supply-points.js'
import {stepSupplies} from '../supply-system.js'
import {makeFrog,warmFrogs} from '../public/frog.js'

test('garages route through both ramps with solid ceilings and no cross-level grants',()=>{
  const w=new World(),actor=w.add('visitor','visitor')
  w.step(dt)
  for(const {x,z} of parking){
    const aisle={x,y:-4.2,z:z-9},spawn={x:16,y:0,z:-8}
    assert.equal(ground(x,z-9),0)
    assert.equal(ground(x,z-9,-4.2),-4.2)
    assert.ok(Math.abs(traceWall({x,z:z-9,y:-3},{x:0,y:1,z:0})-2.68)<1e-6)
    assert.ok(Math.abs(traceScene({}, {x,z:z-9,y:-3},{x:0,y:-1,z:0},30,[],[],[]).end.y+4.2)<.001)
    for(const [a,b] of [[spawn,aisle],[aisle,spawn]]){
      const way=route(a,b)
      assert.equal(way.at(-1).x,b.x)
      assert.equal(way.at(-1).z,b.z)
      assert.ok(way.some(q=>q.x===x&&q.z===z+48))
    }
    const cache=supplyPoints.find(q=>q.x===x+16&&q.z===z-9)
    Object.assign(actor,{x:cache.x,y:0,z:cache.z,hp:25,armor:0,helmet:0})
    stepSupplies(w)
    assert.ok(!w.supplyTimers.has(cache.id))
    actor.y=-4.2
    stepSupplies(w)
    assert.ok(w.supplyTimers.has(cache.id))
    for(const kind of ['bike','sedan','apex']){
      const v=w.vehicles.find(v=>v.kind===kind&&!v.seats.some(Boolean))
      resetDrive(v)
      Object.assign(v,{x,y:0,z:z+43,yaw:Math.PI})
      w.board(actor,v,0,true)
      const hp=v.hp
      for(const dir of [1,-1]){
        v.speed=dir*7
        w.input(actor.id,{z:dir*.36})
        let i=0
        while((dir===1?v.z>z-7:v.z<z+41)&&i++<460){
          const old=v.y
          w.carStep(v,dt)
          assert.ok(Math.abs(old-v.y)<.25)
        }
        assert.ok(i<460,JSON.stringify([kind,x,z,v.x,v.z,v.y,dir]))
        assert.equal(v.y,dir===1?-4.2:0)
        assert.equal(v.hp,hp)
      }
      w.leave(actor,null,true)
      Object.assign(v,{x:0,y:0,z:0})
    }
  }
})

test('airport and harbour staff share frog rig and react to occupied local craft',()=>{
  const models=new Set(warmFrogs()),styles=new Set()
  for(const [job,x,z,kind] of [['airport',463,-737,'heli'],['port',-277,692,'boat']]){
    const w=new World(()=>0),p=w.add('pilot','pilot')
    Object.assign(p,{x,y:0,z})
    w.step(dt)
    const actor=w.npcs.find(n=>n.job===job&&n.role==='ped'&&Math.hypot(n.x-x,n.z-z)<152)
    assert.ok(actor?.hp)
    const root=makeFrog(actor.role,actor.variant,actor.job)
    assert.ok(models.has(root.children[0].geometry))
    styles.add(root.children[0].geometry)
    root.userData.dispose()
    const v=w.craft.find(a=>a.kind===kind)
    Object.assign(v,{x:actor.x,y:0,z:actor.z+6})
    v.seats[0]=p.id
    w.npcStep(actor,dt)
    assert.equal(actor.intent,job==='airport'?'marshal':'mooring')
    w.alarm(actor,p)
    w.npcStep(actor,dt)
    assert.ok(actor._.fear>0)
  }
  assert.equal(styles.size,2)
})

test('rain reaches the open road but not underground aisles, halls, canopies or the water below bridges',()=>{
  for(const [x,y,z] of [[43,1,-528],[96,-4,-480],[-448,1,288],[76,1,-490],[-155,1,432],[720,-2,-249],[432,-3,663]]){
    assert.equal(sheltered({x,y,z}),true)
    assert.equal(sheltered({x,y:155,z}),false)
  }
  for(const [x,y,z] of [[96,2,-480],[-448,10,288],[-155,15,432],[720,-1,-224]]){
    assert.equal(sheltered({x,y,z}),false)
  }
})
