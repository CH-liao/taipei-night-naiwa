import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {newCraft} from '../public/fleet-craft-data.js'
import {craftSpecs,craftPanes,seatPose,traceGlass,traceCar} from '../public/rules.js'
import {parkedCraft,navigate,acquire,touchdown} from '../public/flight.js'
import {makeCar,warmCar} from '../public/cars.js'
import {delta,unpack,wireNumber} from '../public/sync.js'
import {water} from '../public/map.js'

const river=water[0]
function fresh(kind,options={}){
  const marine=craftSpecs[kind].marine
  const site=marine?{x:river.x,y:river.y,z:-700,yaw:0}:{x:300,z:-940,y:0,yaw:Math.PI/2}
  return parkedCraft({kind,...site,...options},5)
}
function pilot(v,input,ticks,others=[],dt=1/30,onImpact=()=>assert.fail('unexpected impact '+v.kind)){
  for(let i=0;i<ticks;i++)navigate(v,input,dt,others,onImpact,()=>true)
}
const power={z:1,jump:true,sprint:true}
const movement=['x','y','z','yaw','pitch','bank','speed','vy','lateral','rpm','gear','deploy','energy']

for(const [kind,spec] of Object.entries(newCraft)){
  test(kind+' geometry, seats, pane damage and articulated parts',()=>{
    assert.equal(craftSpecs[kind],spec)
    const m=makeCar(kind),v=fresh(kind,{x:0,y:0,z:0,yaw:0})
    const art=warmCar(kind),body=m.getObjectByName('coachwork')
    assert.equal(body.geometry,art.closedFrame)
    assert.ok(body.geometry.index.count>950,kind+' missing hull details')
    const bbox=new T.Box3().setFromObject(body,true)
    assert.ok(bbox.max.x<=spec.w/2+.09 && bbox.min.x>=-spec.w/2-.09,kind+' width mismatch '+JSON.stringify(bbox))
    assert.ok(bbox.max.y<=spec.height+.09,kind+' height mismatch '+JSON.stringify(bbox))
    assert.ok(bbox.min.z>=-spec.d/2-.09&&bbox.max.z<=spec.d/2+.09,kind+' length mismatch '+JSON.stringify(bbox))
    for(const node of m.children)if(node.geometry){
      const g=node.geometry
      for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),node.name)
      assert.ok(g.index.array.every(ix=>ix<g.attributes.position.count))
    }
    assert.equal(v.seats.length,spec.seatOffsets.length)
    for(const [i,[x,y,z]] of spec.seatOffsets.entries()){
      const p=seatPose(v,i)
      assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<1e-5)
    }
    assert.ok(new Set(spec.seatOffsets.map(String)).size===spec.seats)
    const glass=m.getObjectByName('glass')
    for(const [index,g] of craftPanes(kind).entries()){
      const at=3*Math.floor(.39*g.indices.length/3)
      const triangle=new T.Triangle(...g.indices.slice(at,at+3).map(id=>new T.Vector3(...g.points[id])))
      const p=triangle.getMidpoint(new T.Vector3()),n=triangle.getNormal(new T.Vector3())
      const a=p.clone().addScaledVector(n,-.18),b=p.clone().addScaledVector(n,.18)
      assert.ok(traceGlass(a,b,[],[v]).some(h=>h.pane===index),kind+' missing glass contact '+index)
      const broken={...v,broken:1<<index}
      assert.ok(!traceGlass(a,b,[],[broken]).some(h=>h.pane===index))
      m.userData.update(broken,.25,.016,1)
      assert.equal(glass.geometry.drawRange.count,art.closedGlass.index.count-g.indices.length)
    }
    assert.ok([.25,.5,.7].some(k=>Number.isFinite(traceCar({x:0,y:k*spec.height,z:12},{x:0,y:0,z:-1},v))))
    for(const t of [0,.25,.5,.75,1]){
      m.userData.update({...v,deploy:t,gear:1-t,rpm:t,speed:t*spec.speed},t,.25,3)
      m.updateMatrixWorld(true)
      m.traverse(n=>assert.ok(n.matrixWorld.elements.every(Number.isFinite),n.name))
    }
    m.userData.dispose()
  })
  test(kind+' powered travel, deterministic integrated steps and replay',()=>{
    const v=fresh(kind)
    if(kind==='skycar')v.mode=1
    pilot(v,power,150)
    assert.ok(v.speed>2,kind+' no thrust')
    if(!spec.marine&&kind!=='maglev')assert.ok(v.y>2)
    if(kind==='maglev')assert.ok(v.y>.1&&v.y<1)
    const visible={...v}
    delete visible._
    const split=structuredClone(v),copy=JSON.parse(JSON.stringify(visible,wireNumber))
    const input={...power,x:-.64}
    pilot(v,input,1)
    pilot(copy,input,1,[visible])
    pilot(split,input,4,[],1/120)
    for(const key of movement){
      assert.ok(Math.abs(v[key]-split[key])<1e-7,kind+' substep discrepancy '+key)
      assert.ok(Math.abs(v[key]-copy[key])<.005,kind+' replay discrepancy '+key)
    }
    assert.ok(v.spin>0)
    if(!spec.marine)assert.ok(Number.isFinite(touchdown(v,7).damage))
  })
}


test('runway lift, high pitch loss of airspeed, stall recovery and wheel contact',()=>{
  for(const kind of ['stealth','bizjet']){
    const v=fresh(kind)
    pilot(v,{jump:true},25)
    assert.equal(v.y,0)
    pilot(v,power,132)
    assert.ok(!v.grounded&&v.gear<.1&&v.vy>0)
    const disoriented={...v,y:100,speed:11,vy:15}
    pilot(disoriented,power,1)
    assert.ok(disoriented.stall)
    pilot(disoriented,power,120)
    assert.equal(disoriented.stall,false)
    const level={...v,bank:0,pitch:0,lateral:0}
    assert.ok(touchdown({...level,gear:0},3).damage>touchdown({...level,gear:1},3).damage)
  }
})

test('tandem hoist slows and lengthens braking under cargo weight',()=>{
  const empty=fresh('tandem'),loaded=fresh('tandem')
  loaded.load=1
  pilot(empty,power,85)
  pilot(loaded,power,85)
  assert.ok(loaded.y<empty.y && loaded.speed<empty.speed)
  loaded.speed=empty.speed
  pilot(empty,{},30)
  pilot(loaded,{},30)
  assert.ok(loaded.speed>empty.speed)
})

test('VTOL fans rotate progressively and road wings are interlocked by obstacles',()=>{
  const v=fresh('vtol')
  pilot(v,{jump:true},40)
  assert.ok(v.y>4)
  v.mode=1
  pilot(v,power,20)
  assert.ok(v.deploy>.1&&v.deploy<.5)
  pilot(v,power,60)
  assert.equal(v.deploy,1)
  const car=fresh('skycar')
  const neighbour=fresh('maglev',{z:-937.4})
  neighbour.id='other'
  car.mode=1
  pilot(car,{jump:true},90,[neighbour])
  assert.ok(car.grounded&&car.deploy===0)
  car.mode=1
  pilot(car,{jump:true},90)
  assert.ok(car.y>5&&car.deploy===1)
  car.mode=0
  pilot(car,{},10)
  assert.equal(car.deploy,1)
})

test('jetpack spends pack energy then limits emergency descent and recharges',()=>{
  const v=fresh('jetpack')
  pilot(v,{jump:true},40)
  v.energy=.001
  pilot(v,{jump:true},40)
  assert.equal(v.energy,0)
  assert.ok(v.vy<0&&v.vy>-3)
  pilot(v,{},280,[],1/30,(_n,_u,hit)=>assert.equal(hit.damage,0))
  assert.ok(v.grounded&&v.energy>.5)
})

test('submarine descent stops at bed, releases to neutral trim, surfaces on pilot loss',()=>{
  const v=fresh('sub')
  pilot(v,{crouch:true},210,[],1/30,n=>assert.ok(n>0))
  assert.ok(v.y<river.y-1&&v.y>river.y-river.depth)
  pilot(v,{jump:true},22)
  pilot(v,{},30)
  const y=v.y
  pilot(v,{},50)
  assert.equal(v.y,y)
  pilot(v,null,290)
  assert.equal(v.y,river.y)
  assert.ok(v.grounded)
})

test('stealth target breaks acquisition earlier than a conventional jet',()=>{
  const near=fresh('stealth',{y:60,x:0,z:30})
  const far={...near,z:80}
  const pilot={x:0,y:60,z:0,yaw:0,kind:'hoverbike'}
  const aim={aim:true,yaw:0,pitch:0}
  assert.equal(acquire(pilot,pilot,aim,[],[far]),undefined)
  assert.equal(acquire(pilot,pilot,aim,[],[near]),near)
  const jet={...far,kind:'jet'}
  assert.equal(acquire(pilot,pilot,aim,[],[jet]),jet)
})

