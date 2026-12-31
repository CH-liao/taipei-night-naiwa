import {posters} from '../public/airport-posters.js'
import {airportGates,fenceLines,renderPerimeter} from '../public/songshan-perimeter.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {ground,water,marinas} from '../public/map.js'
import {wetAt,channelBounds,west,mouth,limit,depthMargin} from '../public/world-coast.js'
import {route,waterRoute} from '../public/navigation.js'
import {findCraftSite} from '../public/summon-sites.js'
import {parkedCraft,navigate,validLanding} from '../public/flight.js'
import {blockedByWall} from '../public/driving.js'
import {traceDeck,vehicleStats} from '../public/rules.js'
import {seaFloor} from '../public/fleet-craft-physics.js'
import {decor} from '../public/world-regions.js'
import {frontierArt} from '../public/frontier-art.js'

test('coast rectangles, depth and air landing agree around every shore and island',()=>{
  for(let x=-limit;x<=limit;x+=7)for(let z=-limit;z<=limit;z+=9){
    const wet=water.some(b=>2*Math.abs(x-b.x)<=b.w&&2*Math.abs(z-b.z)<=b.d)
    assert.equal(wetAt(x,z),wet)
    assert.equal(validLanding({x,z}),!wet)
    if(wet){
      const m=channelBounds(x,z)
      assert.ok(m.minX<=x&&x<=m.maxX&&m.minZ<=z&&z<=m.maxZ)
    }
  }
  assert.ok(seaFloor({x:-1220,z:500})< -12)
  assert.ok(depthMargin(-1392,850)===0)
})
test('chart paths between the river, opposite sides of the island and the navy piers stay wet',()=>{
  const pins=[[-156,-1340],[-143,1260],[-1260,755],[-1460,850],[-1460,946],[-1107,536],[-800,1360]]
  for(const [x,z] of pins)for(const [u,v] of pins){
    const path=waterRoute({x,z},{x:u,z:v})
    assert.equal(path.at(-1).x,u)
    assert.equal(path.at(-1).z,v)
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z))
      for(let j=0;j<n;j++)assert.ok(wetAt(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n))
    }
  }
})
test('continuous marine simulation crosses the estuary and both river and sea banks without jumping',()=>{
  for(const [x,z,yaw] of [[-156,1100,0],[-1210,1100,0],[-170,1270,-Math.PI/2],[-1140,1270,Math.PI/2]]){
    const v=parkedCraft({x,z,yaw,y:water[0].y,kind:'boat'},1)
    for(let i=0;i<240;i++){
      const a=v.x,b=v.z
      navigate(v,{x:0,z:1},1/30,[],()=>assert.fail('collision'),()=>true)
      assert.ok(wetAt(v.x,v.z)&&Math.hypot(v.x-a,v.z-b)<2)
    }
    assert.ok(yaw===0?v.z>mouth+10:yaw<0?v.x< -220:v.x>west+20)
  }
})
test('single visitor can order marine craft at each new berth, disembark, swim, climb, and request the new runway',()=>{
  const w=new World(),p=w.add('p','岸線')
  for(const m of marinas.filter(m=>m.coast)){
    Object.assign(p,{x:m.x,z:m.z,y:0})
    for(const kind of ['boat','sub','yacht']){
      const site=findCraftSite(p,kind,w)
      assert.ok(site&&site.place.x<west&&Math.abs(site.place.z-m.z)<20)
      const spot=w.exitSpot(p,parkedCraft(site.place,1))
      assert.ok(spot&&!wetAt(spot.x,spot.z))
    }
  }
  Object.assign(p,{x:312,z:-1346,y:0})
  assert.equal(findCraftSite(p,'jet',w)?.place.z,-1360)
  Object.assign(p,{x:west+.7,z:650,y:0})
  function run(input,n){for(let i=0;i<n;i++){w.input(p.id,input);w.step(1/30)}}
  run({x:-1,sprint:true},32)
  assert.ok(p.swimming&&p.x<west&&p.x>west-12)
  run({x:1},120)
  run({jump:true},28)
  assert.ok(!p.swimming&&p.x>west)
})
test('interchange ramps, highway and tunnel keep separate routes and shot heights',()=>{
  assert.equal(ground(1200,0,0),0)
  assert.equal(ground(1200,0,8),8)
  assert.equal(ground(1200,192,0),0)
  assert.equal(ground(1200,192,-8),-8)
  assert.equal(ground(1140,53.5,4),4)
  assert.equal(ground(1140,53.5,0),0)
  for(const [x,z] of [[1008,0],[1392,0],[1140,53.5],[1260,-53.5]]){
    assert.ok(Math.abs(traceDeck({x,y:9,z},{x:0,y:-1,z:0})-5)<.001)
  }
  for(const [x,z,u,v] of [[960,0,1140,96],[1200,96,1200,432],[1440,0,1260,-96]]){
    const path=route({x,z,y:0,vehicle:'v'},{x:u,z:v})
    assert.ok(path.length>=2)
    assert.equal(path.at(-1).z,v)
  }
})
test('frontier decor compiles into finite instanced primitives with registered signs',()=>{
  const parts=new Set()
  for(const a of decor.filter(d=>d.kind==='frontier')){
    let count=0
    const kit=new Proxy({},{get:(_,name)=>(...args)=>{
      count++
      for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),a.part+' '+name)
      if(name==='panel')assert.ok(a.part==='fence'?posters.some(p=>'TSA/'+p[0]===args[5]):args[5]&&args[5]===a.label)
    }})
    if(a.part==='fence'||a.part==='checkpoint')renderPerimeter(a,kit)
    else frontierArt(a,kit)
    assert.ok(count,a.part)
    parts.add(a.part)
  }
  assert.ok(parts.size>=23)
})

test('Songshan has only two road entrances and vehicle routes use them in both directions',()=>{
  assert.deepEqual(airportGates.map(p=>p.x),[260,950])
  for(const kind of ['sedan','apex','bike']){
    const hit=(x,z,yaw=0)=>blockedByWall({x,z,y:0,kind,yaw},vehicleStats[kind])
    for(const [x,z,u,v] of fenceLines){
      const n=Math.ceil(Math.hypot(u-x,v-z)*2)
      for(let i=0;i<=n;i++)assert.ok(hit(x+(u-x)*i/n,z+(v-z)*i/n,x===u?Math.PI/2:0))
    }
    assert.ok(hit(323,-678.8),'A8 is pedestrian access')
    for(const gate of airportGates)for(const offset of [-3,0,3]){
      for(let z=-672;z>=-702;z-=.25)assert.ok(!hit(gate.x+offset,z),kind+' lane '+(gate.x+offset)+' at '+z)
    }
  }
  const used=new Set()
  for(const [x,z] of [[240,-768],[960,-624],[1450,-1030],[0,0]])for(const reverse of [false,true]){
    const start={x,z,vehicle:'v',y:0},end={x:605,z:-835,vehicle:'v',y:0}
    const p=reverse?route(end,start):route(start,end)
    assert.ok(p.length>2)
    const gates=p.filter(a=>a.z===-672&&airportGates.some(m=>m.x===a.x))
    assert.equal(gates.length,1)
    used.add(gates[0].x)
  }
  assert.equal(used.size,2)
})
