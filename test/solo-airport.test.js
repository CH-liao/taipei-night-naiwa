import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {airportPlan} from '../airport-operations.js'
import {airBounds,docks} from '../public/map.js'
import {craftSpecs,nearestCar,seatPose,vehicleContact} from '../public/rules.js'
import {carsTouch,blockedByWall} from '../public/driving.js'
import {supplyPoints} from '../public/supply-points.js'
import {heliPads,jetStarts} from '../public/summon-sites.js'
import {makeCar} from '../public/cars.js'

const dt=1/30
const fleet=['bizjet','bizjet','heli','tandem','gunship','jet','stealth','jet']
const wrap=t=>Math.atan2(Math.sin(t),Math.cos(t))
const clamp=n=>Math.min(1,Math.max(-1,n))
const staff=n=>n._.district==='airport'
const round=n=>Number(n.toFixed(3))
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

test('松山 · 機坪和機庫亂序，保留全數跑道、直升機坪、補給與登機通道',t=>{
  const layouts=new Set(),bays=new Set()
  const supplies=supplyPoints.filter(p=>p.x>280&&p.z< -660)
  for(let i=0;i<64;i++){
    const planes=airportPlan(rng(i*1009))
    assert.deepEqual(planes.slice(0,5).map(v=>v.kind),fleet.slice(0,5))
    assert.equal(new Set(planes.slice(5).map(v=>v.kind)).size,3)
    assert.ok(planes.slice(5).every(v=>['jet','stealth','mirage','vtol','b2'].includes(v.kind)))
    assert.equal(new Set(planes.map(v=>v.stand)).size,fleet.length)
    assert.equal(new Set(planes.map(v=>v.id)).size,fleet.length)
    layouts.add(planes.map(v=>v.stand).join())
    for(const v of planes){
      bays.add(v.stand)
      assert.match(v.id,/^cTSA-\d+$/)
      assert.ok(!v.summoned&&!v.owner&&v.grounded)
      const s=craftSpecs[v.kind]
      assert.equal(v.hp,s.hp)
      assert.equal(v.seats.length,s.seats)
      assert.ok(v.seats.every(id=>!id))
      assert.ok(!blockedByWall(v,s,null,airBounds))
      assert.ok(planes.every(a=>a===v||!carsTouch(a,v)))
      assert.ok(supplies.every(p=>!vehicleContact(v,p,.55)))
      assert.ok(jetStarts.every(a=>Math.abs(a.z-v.z)>10+s.d/2))
      assert.ok(heliPads.every(a=>Math.hypot(a.x-v.x,a.z-v.z)>s.radius+7))
      for(const side of [-1,1]){
        const p={x:v.x+side*(s.w/2+.9),y:0,z:v.z,yaw:-side*Math.PI/2}
        assert.equal(nearestCar(p,[],planes),v)
      }
      // Inspect the swept body along the straight departure to the taxiway.
      for(let z=v.z;z>=-748;z-=1){
        const q={...v,z}
        assert.ok(!blockedByWall(q,s,null,airBounds))
        assert.ok(planes.every(a=>a===v||!carsTouch(a,q)))
      }
    }
  }
  assert.equal(bays.size,11)
  assert.ok(layouts.size>60)
  t.diagnostic(JSON.stringify({plans:64,layouts:layouts.size,bays:[...bays].sort(),aircraftPerRoom:fleet.length}))
})

test('松山 · 公共客運塗裝共用幾何，私人機無塗裝，原機位被占時延後復原',()=>{
  const w=new World(()=>0),p=w.add('p','旅客')
  const [v,u]=w.craft.slice(docks.length)
  const model=makeCar(v.kind),other=makeCar(u.kind)
  model.userData.update(v,1,dt,20)
  other.userData.update(u,1,dt,20)
  const mark=model.getObjectByName('airline')
  assert.ok(mark.visible&&mark.geometry.index.count>0)
  assert.equal(mark.geometry,other.getObjectByName('airline').geometry)
  assert.ok([...mark.geometry.attributes.position.array].every(Number.isFinite))
  for(const a of [{...v,hp:0},{...v,airline:false}]){
    model.userData.update(a,2,dt,20)
    assert.ok(!mark.visible)
  }
  model.userData.dispose()
  other.userData.dispose()
  const {x,z,id,stand}=v
  Object.assign(p,{x,z,y:0})
  Object.assign(v,{hp:0,respawn:0,x:x+28,broken:7})
  w.step(dt)
  assert.equal(v.hp,0)
  p.x=x-20
  w.step(dt)
  assert.deepEqual([v.id,v.stand,v.airline,v.x,v.z,v.hp,v.broken],[id,stand,true,x,z,craftSpecs.bizjet.hp,0])
  const frame=w.snapshot()
  assert.ok(frame.craft.some(a=>a.id===id&&a.airline&&a.stand===stand))
})

test('松山 · 巡查奶蛙腳步、登機引導、受傷與重新生成',()=>{
  const w=new World(()=>0),p=w.add('p','旅客'),v=w.craft[docks.length]
  // Observe from the far side so eye contact does not pause the patrol.
  Object.assign(p,{x:v.x-6.5,z:v.z,y:0})
  w.step(dt)
  const n=w.npcs.find(n=>n.id==='nTSA-0')
  assert.equal(n.job,'airport')
  assert.equal(n.role,'ped')
  const pilot=w.npcs.find(n=>n.id==='nTSA-0-flight')
  assert.ok(pilot.role==='ped'&&pilot.job==='pilot'&&pilot.intent==='preflight')
  const start={x:n.x,z:n.z}
  for(let i=0;i<32;i++)w.step(dt)
  assert.ok(Math.hypot(n.x-start.x,n.z-start.z)>.5)
  w.act(p.id,'enter')
  for(let frame=0,limit=Math.ceil(Math.min(10,p.transfer?.duration||0)/dt)+1;p.transfer&&frame<limit;frame++)w.step(dt)
  w.step(dt)
  assert.equal(v.seats[0],p.id)
  assert.equal(n.intent,'marshal')
  assert.equal(n.action,'wave')
  assert.ok(n.hp>0)
  w.hurt(n,200,p,0,{cause:'shot'})
  assert.equal(n.hp,0)
  assert.ok(n.respawn>0)
  for(let i=0;i<360&&n.hp===0;i++)w.step(dt)
  assert.ok(n.hp>0&&n.job==='airport'&&n.role==='ped')
})

// A single local pilot spawns beside a parked aircraft. From there, use
// only the ordinary entry and input path. No seat, flight or gear overrides.
for(const kind of new Set(fleet))test('松山 · '+kind+' 登機、起飛、緩衝著陸與煞停',t=>{
  const w=new World(()=>0),p=w.add('p','飛行員')
  const v=w.craft.find(a=>a.stand&&a.kind===kind),s=craftSpecs[kind]
  const runway=kind==='jet'||s.runway
  const sign=v.x<600?1:-1,lane=jetStarts.at(-1).z
  Object.assign(p,{x:v.x+s.w/2+3.2,y:0,z:v.z,yaw:-Math.PI/2})
  w.step(dt)
  assert.ok(w.free(p,{...p}))
  const approach=p.x
  for(let i=0;i<15;i++){
    w.input(p.id,{x:-1,yaw:-Math.PI/2})
    w.step(dt)
  }
  assert.ok(approach-p.x>2)
  assert.equal(nearestCar(p,w.vehicles,w.craft,w.players),v)
  w.act(p.id,'enter')
  for(let frame=0,limit=Math.ceil(Math.min(10,p.transfer?.duration||0)/dt)+1;p.transfer&&frame<limit;frame++)w.step(dt)
  assert.equal(v.seats[0],p.id)
  const samples=[]
  const record=phase=>samples.push({phase,t:round(w.time),x:round(v.x),z:round(v.z),y:round(v.y),speed:round(v.speed)})
  // Fly the circuit at approach speed after rotation. Cruise throttle
  // can use the rest of the strip before a faster-climbing jet settles.
  const approachThrottle=kind==='jet'?.4:kind==='stealth'?.32:.63
  let phase=runway?'taxi':'rotate',peak=0,touch=0
  if(['heli','gunship','tandem'].includes(kind))for(let j=0;j<90;j++){w.input(p.id,{z:1});w.step(dt)}
  record('board')
  for(let i=0;i<620;i++){
    let ctrl={}
    if(phase==='taxi'){
      const turn=lane+(kind==='jet'?10:kind==='stealth'?12:15)
      const aim=v.z>turn?Math.PI:Math.atan2(sign,(lane-v.z)*.058)
      ctrl={z:.16,x:clamp(wrap(v.yaw-aim)*3)}
      if(sign*Math.sin(v.yaw)>.993&&Math.abs(v.z-lane)<1.6&&Math.abs(v.spin)<.1){
        phase='rotate'
        record('align')
      }
    }else if(phase==='rotate'){
      ctrl={z:runway?1:0,jump:true}
      if(v.y>2.5)phase='level'
    }else if(phase==='level'){
      ctrl={z:runway?approachThrottle:0}
      if(Math.abs(v.vy)<.05){phase='descend';record('level')}
    }else if(phase==='descend'){
      ctrl={brake:!!runway,crouch:true}
      if(v.grounded){phase='brake';touch=i;record('touch')}
    }else{
      ctrl={brake:true}
      if(i>touch+20&&Math.abs(v.speed)<.08)break
    }
    if(phase!=='taxi'&&runway){
      ctrl.x=clamp(wrap(v.yaw-Math.atan2(sign,(lane-v.z)*.014))*1.6)
      assert.ok(Math.abs(v.z-lane)<2&&v.x>280&&v.x<940)
    }
    w.input(p.id,ctrl)
    w.step(dt)
    peak=Math.max(peak,v.y)
    assert.equal(v.hp,s.hp)
    assert.equal(p.vehicle,v.id)
    const at=seatPose(v,0)
    assert.deepEqual([p.x,p.y,p.z],[at.x,at.y,at.z])
  }
  record('stop')
  assert.ok(peak>4&&touch>0&&v.grounded&&Math.abs(v.speed)<.08)
  const land=w.events.filter(e=>e.id===v.id&&e.type==='crash')
  assert.deepEqual(land.map(e=>e.landing),['buffer'])
  assert.ok(w.npcs.filter(staff).every(n=>n.hp===100))
  w.act(p.id,'enter')
  for(let frame=0,limit=Math.ceil(Math.min(10,p.transfer?.duration||0)/dt)+1;p.transfer&&frame<limit;frame++)w.step(dt)
  assert.ok(!p.vehicle&&!v.seats[0])
  t.diagnostic(JSON.stringify({kind,stand:v.stand,id:v.id,peak:round(peak),hp:v.hp,damage:land[0].damage,landing:land[0].landing,samples}))
})
