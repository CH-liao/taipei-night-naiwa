import {wetAt} from '../public/world-coast.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {World} from '../sim.js'
import {airBounds,bounds,docks,water,marinas,expressRoads,venues,arcades,busStops,marketRows} from '../public/map.js'
import {signalAt,businessOpen,cityTime,vendors} from '../public/urban.js'
import {specialAirLimit} from '../public/fleet-craft-physics.js'
import {navigate,parkedCraft,boundaryGuide} from '../public/flight.js'
import {blockedByWall} from '../public/driving.js'
import {craftStats,vehicleStats,moveBody,traceWall} from '../public/rules.js'
import {delta,unpack,stepSeconds as dt} from '../public/sync.js'
import {followCamera} from '../public/camera.js'

const clear={z:1,jump:true}
const noop=()=>true
const unexpected=s=>assert.fail('Unexpected impact, speed '+s)

test('all departures have a clear corridor, a warning, then a rate-limited automatic return on cruise and boost',()=>{
  for(const dock of docks)for(const sprint of [false,true]){
    const v=parkedCraft(dock,0),stat=craftStats[v.kind]
    if(v.kind==='heli'){
      // Boost alone cannot start a parked helicopter. Spin up using W
      // before measuring both cruise and boosted departures.
      for(let i=0;i<90;i++)navigate(v,{z:1,rotorStart:true},dt,[v],unexpected,noop)
      assert.deepEqual([v.grounded,v.speed,v.rpm],[true,0,1])
    }
    const input=v.kind==='boat'?{z:1,sprint}:{...clear,sprint}
    let warning=0,turned=0,released=false,first=-1
    const metres=v.kind==='boat'?water[0].d/2:airBounds.maxX
    const seconds=Math.ceil(metres/(Math.min(stat.speed,specialAirLimit(v))*(sprint?1:.8)))+18
    for(let i=0;i<30*seconds;i++){
      const prev=v.yaw
      navigate(v,input,dt,[v],unexpected,noop)
      const guide=boundaryGuide(v)
      if(guide&&!turned&&!guide.turning)warning++
      if(guide?.turning){
        turned++
        if(first===-1)first=i*dt
      }else if(turned)released=true
      assert.ok(Math.abs(Math.atan2(Math.sin(v.yaw-prev),Math.cos(v.yaw-prev)))<=(v.kind==='hoverbike'?2.521:2.251)*dt)
      assert.ok(v.y+stat.height<=airBounds.maxY)
      assert.ok(v.x>=airBounds.minX&&v.x<=airBounds.maxX&&v.z>=airBounds.minZ&&v.z<=airBounds.maxZ)
      if(v.kind==='boat'){
        const c=water[0]
        assert.equal(v.y,c.y)
        assert.ok(wetAt(v.x,v.z),'remain afloat including the open estuary')
      }
      if(i>150)assert.ok(v.speed>12,v.kind+' stalled on a turn')
    }
    assert.ok(warning>30&&first>=10&&released,v.kind+' '+JSON.stringify({warning,first,released}))
  }
})

test('short edge corrections are harmless, bridge piers and terminal walls still stop a moving craft',()=>{
  for(const kind of ['heli','jet','hoverbike','boat']){
    const v=parkedCraft(docks.find(d=>d.kind===kind),0)
    const boat=kind==='boat'
    const limit=boat?water[0].z+water[0].d/2:airBounds.maxZ
    Object.assign(v,{yaw:0,z:limit-craftStats[kind].d/2-.001,speed:15,y:boat?v.y:56,grounded:boat})
    for(let j=0;j<20;j++)navigate(v,{z:0},dt,[v],unexpected,noop)
    assert.ok(v.z<limit)
  }
  for(const [kind,x,z,y] of [['boat',-109.3,-36,-.52],['heli',-29,96,1]]){
    const v=parkedCraft({kind,x,z,y,yaw:0},0)
    if(kind==='heli')v.grounded=false // Already flying at 1 m.
    v.speed=16
    let impact=0
    for(let i=0;i<30;i++)navigate(v,{z:1},dt,[v],s=>{impact=Math.max(impact,s)},noop)
    assert.ok(impact>=12,kind)
  }
})

// Complete boarding before moving a craft to its test position, and
// complete the exit before evaluating the actual quay landing point.
function transfer(w,p){
  w.act(p.id,'enter')
  assert.ok(p.transfer?.duration>0&&p.transfer.duration<8)
  const limit=Math.ceil(p.transfer.duration/dt)+1
  for(let frame=0;p.transfer&&frame<limit;frame++)w.step(dt)
  assert.ok(!p.transfer)
}

test('two independent decoders agree on the turn and pilot disconnect at the edge, with narrow chase framing',()=>{
  const w=new World(()=>0),p=w.add('pilot','飛行員'),v=w.craft.find(v=>v.kind==='jet')
  Object.assign(p,{x:-78,z:139})
  transfer(w,p)
  assert.equal(v.seats[0],p.id)
  // Start near the approach warning to isolate replication from cruise time.
  Object.assign(v,{x:airBounds.maxX-112,y:80,z:144,speed:44,grounded:false})
  const peers=[{},{}],camera=new PerspectiveCamera(72,390/844,.035,330)
  const chase=followCamera(camera)
  let prior
  function sync(){
    const frame=structuredClone(w.snapshot())
    const wire=JSON.stringify({...delta(frame,prior),full:!prior})
    prior=unpack({...frame,full:true},{})
    for(const client of peers){
      unpack(JSON.parse(wire),client)
      const craft=client.craft.get(v.id)
      assert.deepEqual(craft,frame.craft.find(c=>c.id===v.id))
      assert.equal(craft.hp,craftStats.jet.hp)
      assert.equal(!!client.players.get(p.id),!!v.seats[0])
    }
    assert.ok(!frame.events.some(e=>e.type==='crash'&&e.id===v.id))
  }
  sync()
  let seen=false
  for(let n=0;n<48;n++){
    w.input(p.id,clear)
    w.step(dt)
    if(n%2===1)sync()
    const {craft,vehicles}=peers[0]
    if(!boundaryGuide(craft.get(v.id))?.turning)continue
    seen=true
    const anchor=craft.get(v.id)
    const rig=chase(p,p,{yaw:anchor.yaw,pitch:-.2},vehicles,dt,craft)
    assert.ok(rig.range>12)
    camera.updateMatrixWorld()
    const pos=new Vector3(anchor.x,anchor.y+1,anchor.z).project(camera)
    assert.ok(Math.abs(pos.x)<.88&&Math.abs(pos.y)<.88&&Math.abs(pos.z)<=1)
  }
  assert.ok(seen)
  const saved=w.disconnect(p.id)
  w.step(dt)
  sync()
  assert.equal(saved.vehicle,null)
  assert.equal(v.assist,null)
  assert.ok(w.restore(saved))
  assert.ok(w.free(saved,{...saved}))
})

test('each marked quay allows a low-speed approach, disembarkation, boarding and walking back onto the river road',()=>{
  for(const m of marinas){
    const w=new World(),p=w.add('p','船長'),v=w.craft.find(v=>v.kind==='boat')
    Object.assign(p,{x:-105.1,z:-7})
    transfer(w,p)
    assert.equal(v.seats[0],p.id)
    Object.assign(v,{x:m.coast?-1106.67:m.west?-201.33:-110.17,z:m.z,yaw:0,speed:2.6})
    for(let i=0;i<16;i++){
      w.input('p',{brake:true})
      w.step(dt)
    }
    assert.equal(v.speed,0)
    transfer(w,p)
    assert.equal(p.vehicle,null)
    assert.ok(Math.hypot(p.x-m.x,p.z-m.z)<1)
    const walk={...p}
    for(let i=0;i<(m.coast?326:m.west?116:90);i++)assert.ok(moveBody(walk,m.west?-.1:.1,0,.34))
    assert.ok(Math.abs(walk.x+(m.coast?1070:m.west?217:96))<.2)
    for(let j=0;j<16;j++)w.step(dt)
    transfer(w,p)
    assert.equal(v.seats[0],p.id)
  }
})

test('every express lane is clear for a sedan and all new halls are traversable both ways with physical cover',()=>{
  let length=0
  for(const {x1,x2,z1,z2} of expressRoads){
    const across=x1!==x2,n=x2-x1+z2-z1
    length+=n
    for(const lane of [-3.4,0,3.4])for(let i=0;i<=n;i++){
      const x=x1+(across?i:lane),z=z1+(across?lane:i)
      assert.equal(blockedByWall({x,y:0,z,yaw:across?Math.PI/2:0},vehicleStats.sedan,null,bounds),null)
    }
  }
  assert.ok(length>=4400)
  for(const v of venues){
    const p={x:v.door.x,y:0,z:v.door.z+2}
    for(const d of [-1,1])for(let i=0;i<200;i++)assert.ok(moveBody(p,0,d*.1,.34))
    for(const obj of v.fixtures){
      assert.ok(!moveBody({x:obj.x,y:0,z:obj.z},0,0,.34))
    }
    const origin={x:v.x,y:1.68,z:v.z}
    assert.ok(traceWall(origin,{x:1,y:0,z:0})<10)
    assert.ok(traceWall(origin,{x:0,y:0,z:1})>10)
  }
})

test('street vendors have free approaches and physical counters, and store business hours stop an ongoing robbery',()=>{
  for(const v of vendors){
    for(const z of [v.z,v.z-v.side*1.1,v.customerZ])assert.ok(moveBody({x:v.x,y:0,z},0,0,.46),v.id)
    assert.ok(!moveBody({x:v.x,z:v.counter.z,y:0},0,0,.34))
    assert.ok(businessOpen(v.id,0))
  }
  const w=new World(),p=w.add('p','甲'),s=w.shops.find(s=>s.id==='wharf')
  Object.assign(p,{x:s.x,z:s.z+1.82})
  assert.ok(w.atShop(p,s))
  s.robber=p.id
  s.progress=.45
  w.time=60
  w.shopStep(s,dt)
  assert.ok(s.closed&&s.paused&&!w.atShop(p,s))
  assert.equal(s.robber,null)
  assert.equal(s.progress,0)
  w.time=300
  w.shopStep(s,dt)
  assert.ok(!s.closed&&!s.paused&&w.atShop(p,s))
  for(const id of ['ximen','forge'])for(let t=0;t<720;t+=30)assert.ok(businessOpen(id,t))
})

test('one shared city clock drives green, amber and pedestrian phases, rain, mist and daylight',()=>{
  const at=t=>signalAt(t,0,0)
  assert.equal(at(0).x,'green')
  assert.equal(at(7.5).x,'yellow')
  assert.equal(at(9.1).z,'green')
  assert.equal(at(16.6).z,'yellow')
  assert.equal(at(18.2).walk,true)
  for(let i=0;i<774;i++){
    const phase=at(i/30)
    assert.equal([phase.walk,phase.x!=='red',phase.z!=='red'].filter(Boolean).length,1)
    assert.ok(phase.remaining>0)
  }
  assert.equal(cityTime(0).label,'20:00')
  assert.equal(cityTime(120).label,'00:00')
  assert.equal(cityTime(480).night,0)
  assert.equal(cityTime(54).weather,'雷雨')
  assert.ok(cityTime(132).mist>.95)
})

test('covered markets and transit shelters admit walkers but stop bodies, bullets and rain at the same structure',async()=>{
  const {sheltered}=await import('../public/weather.js')
  assert.ok(arcades[0].canopy.base!==arcades[1].canopy.base)
  assert.equal(busStops.length,4)
  assert.equal(marketRows.length,4)
  for(const {x,z,roof,posts,seat,screen,counters,back} of [...marketRows,...busStops]){
    const centre={x:x-(back||0)*.59,y:0,z}
    assert.ok(sheltered(centre))
    assert.ok(!sheltered({...centre,y:roof.base+roof.h+.1}))
    for(let i=-24;i<=24;i++)assert.ok(moveBody({...centre,z:z+i*.1},0,0,.46))
    assert.ok(Math.abs(traceWall({...centre,y:1.48},{x:0,y:1,z:0})-roof.base+1.48)<1e-6)
    for(const block of counters||[seat,screen,...posts])assert.ok(!moveBody({...block,y:0},0,0,.34))
  }
})

test('morning rush, midnight and daytime vary foot and vehicle pace even under identical weather',()=>{
  function sample(time){
    const w=new World()
    const n=w.npcs.find(a=>a.role==='ped'),driver=w.npcs.find(a=>a.role==='driver')
    const car=w.vehicles.find(v=>v.id===driver.vehicle)
    w.vehicles=[car];w.actors=w.npcs=[n,driver];w.time=time;w.weather=cityTime(time)
    assert.equal(w.weather.rain,0)
    Object.assign(n,{x:24,z:-8.3,y:0,variant:13})
    Object.assign(n._,{path:[{x:34,z:-8.3}],next:0,cycle:0,walkTime:4,wait:0,bench:null,shopAt:Infinity})
    w.patrol(n,dt)
    const pace=n.speed
    n._.walkTime=0
    w.patrol(n,dt)
    Object.assign(car,{x:23,y:0,z:-45,speed:5,yaw:Math.PI/2})
    const target=w.trafficSpeed(car,driver,8.5,dt,false)
    return {pace,wait:n._.wait,target}
  }
  const quiet=sample(180),rush=sample(360),day=sample(540)
  assert.ok(quiet.pace<day.pace&&day.pace<rush.pace)
  assert.ok(rush.wait<day.wait&&day.wait<quiet.wait)
  assert.ok(rush.target<day.target&&quiet.target!==day.target)
})
