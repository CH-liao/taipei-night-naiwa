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
  assert.deepEqual(bounds,{minX:-1000,maxX:1000,minZ:-1000,maxZ:1000})
  assert.deepEqual(airBounds,{minX:-2000,maxX:2000,minZ:-2000,maxZ:2000,maxY:500})
  assert.equal(water[0].d,2000)
  const cells=sectorLayout()
  assert.equal(cells.length,256)
  for(const c of cells){
    assert.ok(c.land.length||c.roads.length||c.boxes.length)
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
    const h=type==='tunnel'?terrain:ground
    for(const kind of ['sedan','apex','bike']){
      scan(a,b,h(a.x,a.z),kind)
      scan(b,a,h(b.x,b.z),kind)
    }
  }
  t.diagnostic(JSON.stringify({metres,segments:regionRoads.length}))
})
test('core connects to every regional landmark without crossing buildings or the water at grade',()=>{
  assert.equal(districts.length,12)
  const spawn={x:16,z:-8,y:0}
  for(const destination of districts)for(const reverse of [false,true]){
    const a=reverse?destination:spawn,b=reverse?spawn:destination
    const points=route(a,b)
    assert.ok(points.length>=3,destination.tag)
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
  for(const [x,z,y] of [[96,-480,0],[-448,192,8],...riverZ.map(z=>[-156,z,6]),[-295,432,bridgeY(-295)],[-448,730,expressY(730)]]){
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
