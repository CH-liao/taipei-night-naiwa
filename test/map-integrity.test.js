import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {itineraries} from '../street-life.js'
import {patrols} from '../world-life.js'
import {moveBody} from '../public/rules.js'
import {ground,nearbyWalls} from '../public/map.js'
import {regionAt,regionSpawns,solids,decor,riverAt,crossesRoad} from '../public/world-regions.js'
import {destinations} from '../public/destinations.js'
import {route} from '../public/navigation.js'
import {rides,ridePose,waitSeconds,orbitPeriod,coasterPeriod,dropPeriod} from '../public/rides.js'
import {cabinets} from '../public/arcade.js'
import {attractionAt,attractionHint} from '../public/leisure.js'

const stand=(x,z,y)=>moveBody({x,z,y},0,0,.48,1.55)
const dt=1/30
test('landmarks, spawn points and entrances have a road route and clear ground',()=>{
  const home={x:16,y:0,z:-8}
  assert.ok(destinations.length>=23)
  for(const p of destinations){
    const {x,z,name}=p,y=ground(x,z,0)
    assert.ok(stand(x,z,y),name)
    const path=route(home,p)
    assert.ok(path.length>=3&&path.at(-1).x===x&&path.at(-1).z===z,name)
  }
  for(const {x,z,y,tag} of regionSpawns.slice(-5)){
    assert.equal(regionAt(x,z).tag,tag)
    assert.equal(ground(x,z,y),y)
    assert.ok(stand(x,z,y),tag)
  }
  for(const x of [-96,192])for(const z of [-960,-672])assert.equal(regionAt(x,z).tag,'parkland')
  for(const p of rides)assert.equal(regionAt(p.x,p.z).tag,'parkland')
})
test('quarter-metre sweep of district residents, campus paths, shop and park staff',t=>{
  let samples=0
  for(const lane of [...patrols,...itineraries]){
    const path=lane.walk??lane.path
    let y=ground(path[0].x,path[0].z,lane.level)
    for(const [i,a] of path.entries()){
      const b=path[(i+1)%path.length],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25))
      for(let j=0;j<=n;j++){
        const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n
        y=ground(x,z,y)
        if(!stand(x,z,y)||riverAt(x,z)&&y<1)assert.fail([lane.tag,lane.job,x,y,z].join())
        samples++
      }
    }
  }
  assert.ok(samples>10000)
  t.diagnostic(JSON.stringify({patrols:patrols.length,street:itineraries.length,samples}))
})
test('each sign, rail, support, tower and cabinet has its actual physical backing',()=>{
  const signs=decor.filter(a=>a.kind==='campaign')
  assert.ok(signs.length>=15)
  for(const p of signs){
    assert.ok(nearbyWalls(p.x,p.z).includes(p.backing))
    assert.equal(p.y,p.backing.base+p.backing.h/2)
  }
  const rows=new Set(['campaign','arcade','cabinet','wheelFoot','railPillar','dropShaft','rideGate','lightTrack'])
  let count=0
  for(const b of solids)if(rows.has(b.style)){
    assert.ok(nearbyWalls(b.x,b.z).includes(b),b.style)
    if(b.base<.02&&b.h>.7){
      assert.ok(!crossesRoad(b.x,b.z,Math.min(b.w,b.d)/2),[b.style,b.x,b.z].join())
      assert.ok(!stand(b.x,b.z,b.base),[b.style,b.x,b.z].join())
    }
    count++
  }
  assert.ok(count>450)
})
test('eight distinct swing cabins and server-timed stars cannot be farmed by repeating a press',()=>{
  const w=new World(()=>0)
  w.time=0
  const seats=new Set()
  for(let i=0;i<8;i++){
    const p=w.add('guest'+i,'遊客')
    Object.assign(p,{x:150,y:0,z:-849})
    w.act(p.id,'use')
    assert.equal(p.attraction,'orbit')
    seats.add(p.cabin)
    w.act(p.id,'parkBeat')
    w.act(p.id,'parkBeat')
    assert.equal(p._.stars,1)
  }
  assert.equal(seats.size,8)
  const p=w.players.get('guest0')
  w.time=2
  w.act(p.id,'parkBeat')
  assert.equal(p._.stars,1)
  w.time=6
  w.act(p.id,'parkBeat')
  assert.equal(p._.stars,2)
})
for(const station of rides)test(station.id+' · boarding, high-altitude movement, safe exit, queue and cancellation',()=>{
  const w=new World(()=>0),p=w.add('p','遊客')
  const {id,x,z}=station
  Object.assign(p,{x,y:0,z,protect:0})
  w.time=0
  assert.equal(attractionAt(p),station)
  w.act(p.id,'use')
  assert.equal(p.attraction,id)
  assert.equal(p.action,'chair')
  w.time={wheel:144,drop:16,orbit:20,coaster:17}[id]
  w.input(p.id,{x:1,z:1,jump:true,fire:true})
  w.step(dt)
  const pose=ridePose(id,w.time,p.cabin)
  assert.ok(p.y>12)
  for(const k of ['x','y','z','yaw'])assert.ok(Math.abs(p[k]-pose[k])<1e-6,k)
  w.act(p.id,'enter')
  assert.equal(p.attraction,null)
  assert.equal(p.y,ground(p.x,p.z,0))
  assert.ok(stand(p.x,p.z,p.y)&&Math.hypot(x-p.x,z-p.z)<6)
  w.time={wheel:5,drop:dropPeriod-2,orbit:orbitPeriod-2,coaster:coasterPeriod-2}[id]
  assert.ok(waitSeconds(id,w.time)>0)
  Object.assign(p,{x,z})
  w.act(p.id,'enter')
  assert.equal(p._.queueRide,station)
  const current=()=>attractionHint(w.snapshot().players[0],w.time)
  assert.match(current(),/已排隊.*秒後自動登乘.*N 取消或離開月台/)
  assert.doesNotMatch(current(),/E 候車/)
  w.act(p.id,'leaveArcade')
  assert.equal(w.snapshot().players[0].queuedRide,null)
  assert.match(current(),/E 候車/)
  w.act(p.id,'enter')
  const countdown=Math.ceil(waitSeconds(id,w.time))
  for(let i=0;i<31;i++)w.step(dt)
  assert.ok(current().includes((countdown-1)+' 秒後自動登乘'))
  p.z+=6
  w.step(dt)
  assert.equal(p._.queueRide,null)
  assert.equal(w.snapshot().players[0].queuedRide,null)
  p.z=z
  w.act(p.id,'use')
  for(let i=0;i<130&&!p.attraction;i++)w.step(dt)
  assert.equal(p.attraction,id)
  assert.equal(w.snapshot().players[0].queuedRide,null)
  assert.doesNotMatch(current(),/已排隊/)
  w.act(p.id,'enter')
})
test('both halls · E enters only the cabinet in reach, protects, locks movement and releases on Escape or timeout',()=>{
  const w=new World(()=>0),p=w.add('p','機台')
  assert.equal(cabinets.length,24)
  for(const {x,y,z,game} of cabinets){
    Object.assign(p,{x,y,z,protect:0})
    assert.ok(stand(x,z,y))
    w.act(p.id,'use',{game:9,score:999999})
    assert.equal(p.arcade,game+1)
    const hp=p.hp,cash=p.money
    w.hurt(p,999,null,0,{cause:'crash'})
    w.input(p.id,{x:1,z:1,fire:true})
    w.step(dt)
    assert.deepEqual([p.x,p.y,p.z,p.hp,p.money],[x,y,z,hp,cash])
    w.act(p.id,'leaveArcade')
    assert.equal(p.arcade,null)
  }
  w.act(p.id,'use')
  w.time+=181
  w.step(dt)
  assert.equal(p.arcade,null)
  p.z+=4
  w.act(p.id,'use')
  assert.ok(!p.arcade)
})

test('ride cameras follow the seat frame through crests, banked turns, the plunge and a full look around',async()=>{
  const {PerspectiveCamera,Quaternion,Vector3,Euler}=await import('three')
  const {followCamera}=await import('../public/camera.js')
  const camera=new PerspectiveCamera(60,1.6,.035,500),follow=followCamera(camera),cars=new Map()
  for(const {id} of rides){
    const period={drop:dropPeriod,orbit:orbitPeriod,coaster:coasterPeriod,wheel:288}[id]
    for(let i=0;i<360;i++){
      const p=ridePose(id,period*i/360),r=new Quaternion().setFromEuler(new Euler(-p.pitch,p.yaw,p.roll,'YXZ'))
      for(const firstPerson of [true,false]){
        const yaw=i*Math.PI/18,view={pitch:0,yaw,settings:{firstPerson,fov:70}}
        const rig=follow(p,{attraction:id,hp:100},view,cars,1/60,cars)
        const local=camera.position.clone().sub(p).applyQuaternion(r.clone().invert())
        assert.equal(rig.fov,70)
        assert.equal(rig.hideSelf,firstPerson)
        if(firstPerson){
          assert.ok(local.distanceTo(new Vector3(0,1.32,.14))<1e-8)
          const dir=camera.getWorldDirection(new Vector3()).applyQuaternion(r.clone().invert())
          assert.ok(dir.distanceTo(new Vector3(Math.sin(yaw),0,Math.cos(yaw)))<1e-8)
        }else if(id!=='coaster'){
          assert.ok(local.y<2.05&&local.y>1.35&&Math.abs(local.z)<1&&Math.abs(local.x)<1.1)
        }
      }
    }
  }
})
