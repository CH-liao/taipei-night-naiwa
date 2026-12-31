import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {ground} from '../public/map.js'
import {route} from '../public/navigation.js'
import {trips} from '../public/outer-ring.js'
import {rides} from '../public/rides.js'
import {postMap} from '../public/east-post.js'
import {blockedByWall} from '../public/driving.js'
import {moveBody,roadSpecs} from '../public/rules.js'
import {bridgeY,terrain,decor} from '../public/world-regions.js'
import {makeFrog} from '../public/frog.js'
import {frogParts,frogBelly} from '../public/shape.js'
import {findCraftSite} from '../public/summon-sites.js'
import {bomb,gunOf} from '../public/gunnery.js'

const dt=1/30
test('21 destinations are walkable and the final navigation point reaches the actual entrance',()=>{
  for(const a of [...trips,...rides,...postMap,{x:-12,z:-686,name:'park'}]){
    const p={x:a.x,z:a.z,y:ground(a.x,a.z,0)}
    assert.ok(moveBody(p,0,0,.48,1.55),a.name)
    const end=route({x:16,z:-8,y:0},p).at(-1)
    assert.ok(end&&Math.hypot(end.x-a.x,end.z-a.z)<.1,a.name)
  }
  for(let z=-646,y=0;z>=-720;z--){
    const floor=ground(1670,z,y)
    assert.ok(Math.abs(floor-y)<.17)
    y=floor
    if(z<=-682)assert.equal(y,-6)
  }
  for(let z=520;z<=536;z++)assert.equal(terrain(1270,z),0)
})

test('rotation at both airports and both pads retains the departed aircraft and respects the 45 second delay',()=>{
  const w=new World(()=>.998)
  assert.equal(w.runways.length,12)
  for(const prefix of ['cTSA','cAF'])assert.ok(w.runways.some(r=>r.plane.id.startsWith(prefix)&&r.plane.kind==='b2'))
  for(const r of w.runways){
    const v=r.plane
    v._.owner='pilot'
    v.x+=40
    const world={craft:[v],time:0,craftBayClear:()=>true}
    r.step(world,[])
    world.time=44.99
    r.step(world,[])
    assert.equal(r.plane,v)
    world.time=45
    r.step(world,[])
    assert.notEqual(r.plane.kind,v.kind)
    assert.deepEqual(world.craft,[v,r.plane])
  }
  assert.equal(bomb.radius,17.6)
  assert.equal(bridgeY(-149),13.2)
  const p=w.add('p','visitor')
  Object.assign(p,{x:-104,z:-55,y:0})
  assert.ok(findCraftSite(p,'frigate',w).place.x< -107.5)
})

test('egg rig and hit volumes have no hands or feet and follow a hop even at rest',()=>{
  const s={x:0,y:0,z:0,hp:100,action:'idle',form:'egg',age:0,variant:0,role:'ped'}
  const frog=makeFrog('ped'),mesh=frog.children[0]
  for(const range of [1,40]){
    frog.userData.update(s,1,dt,range)
    const joints=mesh.geometry.attributes.skinIndex
    for(const i of new Set(mesh.geometry.index.array)){
      assert.doesNotMatch(mesh.skeleton.bones[joints.getX(i)].name,/^(arm|elbow|wrist|hand|hip|knee|ankle|foot)/)
    }
  }
  assert.ok(frogParts(s).every(b=>b.part==='head'||b.part==='body'))
  assert.ok(frogBelly({...s,age:.25}).y-frogBelly(s).y>.14)
  frog.userData.dispose()
})

test('park lines advance, attendants staff all rides and one driver reuses the parking aisle',()=>{
  const fences=decor.filter(a=>a.kind==='ring'&&a.part==='fence')
  for(const [x,z] of [[-84,-887],[180,-929],[180,-695],[-74,-1106]]){
    assert.ok(fences.some(f=>Math.abs(f.x-x)<=f.w/2&&Math.abs(f.z-z)<=f.d/2))
  }
  const w=new World(),p=w.add('p','visitor')
  Object.assign(p,{x:-12,z:-686,y:0})
  w.step(dt)
  assert.equal(w.vehicles.filter(v=>v._.parkBay).length,12)
  assert.deepEqual(w.npcs.filter(n=>n.host).map(n=>n.host),rides.map(a=>a.id))
  const line=w.npcs.filter(n=>n._.parkRole==='line')
  assert.equal(line.length,24)
  const z=line[1].z
  for(let i=0;i<125;i++)w.step(dt)
  assert.ok(line[1].z<z-.4)
  Object.assign(p,{x:134,z:-983})
  for(let i=0;i<24;i++)w.step(dt)
  const car=w.vehicles.find(v=>v._.parking)
  assert.ok(car&&Math.abs(car.speed)<=1.36)
  for(let i=0;i<330;i++)w.step(dt)
  assert.ok(car.park&&car._.valet&&!car.seats[0])
  w.time+=24
  for(let i=0;i<25;i++)w.step(dt)
  assert.ok(car._.parking&&car.speed<0)
})

test('spider can climb, stop, descend and crest a 200 m facade under driver input',()=>{
  const w=new World(),p=w.add('pilot','visitor')
  const v=w.loanVehicle('spider',{x:528,z:-151,y:0,yaw:0})
  w.vehicles.push(v)
  w.board(p,v,0,true)
  function go(z,n){
    for(let i=0;i<n;i++){w.input(p.id,{z});w.step(dt)}
    return v.y
  }
  const y=go(1,96)
  assert.ok(y>30&&v.cling)
  assert.equal(go(0,12),y)
  assert.ok(go(-1,16)<y-7)
  assert.ok(go(1,385)>200)
  assert.ok(v.hp>0)
})

test('venom splashes the street, affecting a nearby target but not a distant one',()=>{
  const w=new World(),p=w.add('pilot','guest')
  const near=w.loanVehicle('tank',{x:524,z:-940,y:0,yaw:0})
  const far=w.loanVehicle('tank',{x:532,z:-940,y:0,yaw:0})
  w.actors=[p];w.craft=[];w.vehicles=[near,far]
  const hp=far.hp,gun=gunOf({kind:'spider',coax:true})
  const g={x:520,y:1,z:-940,weapon:20,kind:'rocket',by:p.id,fuse:1,source:'spider',
    _:{owner:p,mount:'spider',gun,dir:{x:0,y:-1,z:0}}}
  assert.equal(w.projectileStep(g,dt),false)
  assert.ok(w.events.some(e=>e.type==='venom'&&e.radius===8.5))
  assert.ok(near.hp<hp)
  assert.equal(far.hp,hp)
})

test('spider attaches to thin lab walls on all sides, at a corner and obliquely, crossing three storeys',()=>{
  for(const [x,z,yaw] of [[1579,-1487,0],[1521,-1466,Math.PI/2],[1598,-1444,-Math.PI/2],
    [1568,-1401,Math.PI],[1594.4,-1487,0],[1579,-1489,.7]]){
    const w=new World(),p=w.add('climber','visitor')
    const v=w.loanVehicle('spider',{x,z,y:0,yaw})
    w.actors=[p];w.craft=[];w.vehicles=[v];w.board(p,v,0,true)
    for(let i=0;i<70;i++){w.input(p.id,{z:1});w.step(dt)}
    assert.equal(v.y,22,JSON.stringify({x,z,yaw,height:v.y}))
    assert.ok(!v.cling&&v.hp>0)
  }
})

test('spider clears the trial yard fence without falling into its thin collision box',()=>{
  const w=new World(),p=w.add('climber','visitor')
  const v=w.loanVehicle('spider',{x:1688,z:-1400,y:0,yaw:Math.PI})
  w.actors=[p];w.craft=[];w.vehicles=[v];w.board(p,v,0,true)
  let crossed=false
  for(let i=0;i<88;i++){
    w.input(p.id,{z:1});w.step(dt)
    if(Math.abs(v.z+1404)<3.35){
      assert.ok(v.y>=8)
      crossed=true
    }
  }
  assert.ok(crossed&&v.z< -1408)
})

test('spider rises past low rear obstacles before clearing eaves and narrow roof ridges',()=>{
  for(const [x,z,yaw,height] of [[-16.59,922.5,-Math.PI/2,10],[-80.25,456,Math.PI/2,12.44],
    [-80.25,452.5,Math.PI/2,12.44],[76.75,644,Math.PI/2,0],[-52,743.75,0,0]]){
    const w=new World(),p=w.add('climber','visitor')
    const v=w.loanVehicle('spider',{x,z,y:0,yaw})
    w.actors=[p];w.craft=[];w.vehicles=[v];w.board(p,v,0,true)
    for(let i=0;i<70;i++){
      w.input(p.id,{z:1});w.step(dt)
      assert.ok(!blockedByWall(v,roadSpecs.spider),x+' overlap at tick '+i)
      if(!height)assert.equal(v.y,0,'do not cross overhead stairs or the canopy')
    }
    if(height)assert.ok(v.y>=height&&!v.cling,x+' failed to crest')
  }
})
