import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {deliveries,garage,interiors,shops,walks,poles,nearbyPoles,airport,airBounds,docks,water} from '../public/map.js'
import {vehicleStats,craftStats,moveBody,traceWall,frontHeight} from '../public/rules.js'
import {followCamera} from '../public/camera.js'
import {blockedByWall} from '../public/driving.js'
import {parkedCraft,navigate} from '../public/flight.js'

function walkTo(p,x,z){
  const dx=x-p.x,dz=z-p.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)*10))
  for(let i=0;i<n;i++)assert.ok(moveBody(p,dx/n,dz/n,.34),JSON.stringify(p))
}

test('a pedestrian can enter the garage, view each car, reach the clerk, and return outside',()=>{
  assert.equal(shops.at(-1).id,garage.id)
  assert.equal(garage.displays.length,6)
  const expected=Object.keys(vehicleStats).filter(k=>vehicleStats[k].performance)
  assert.deepEqual(new Set(garage.displays.map(s=>s.kind)),new Set(expected))
  const start={x:garage.door.x,z:garage.door.z+6,y:0}
  for(const [i,s] of garage.displays.entries()){
    const p={...start}
    walkTo(p,24,-72)
    walkTo(p,s.view.x,-72)
    walkTo(p,s.view.x,s.view.z)
    const {w,d,height}=vehicleStats[s.kind],first=8+i*3
    const [base,,cab]=interiors.garage.slice(first,first+3)
    assert.deepEqual([base.w,base.d,base.h],[d,w,frontHeight[s.kind]])
    assert.ok(Math.abs(cab.base+cab.h-height)<.004)
    assert.equal(moveBody({...s},0,0,.34),false)
    const toward={x:Math.sin(s.view.yaw),y:0,z:Math.cos(s.view.yaw)}
    // Check both the actual exhibit and the newly vacant space over low roofs.
    if(height<1.26)assert.ok(traceWall({...p,y:1.26},toward)>4.5,s.kind+' overhead')
    const toCar=traceWall({...p,y:Math.min(1.26,height-.05)},toward)
    assert.ok(toCar>1.45&&toCar<4.5,s.kind+' view ray')
    // Looking away from a display pushes the camera toward the car.
    const camera=new PerspectiveCamera(65,16/9,.035,330)
    const rig=followCamera(camera)(p,{weapon:2},{yaw:s.view.yaw+Math.PI,pitch:0},new Map(),1/60)
    assert.ok(rig.range<3.42)
    assert.ok(camera.position.distanceTo({x:s.x,y:camera.position.y,z:s.z})>1.25)
    walkTo(p,s.view.x,-72)
    walkTo(p,24,-72)
    walkTo(p,24,garage.z+1.62)
    assert.ok(traceWall({...p,y:1.32},{x:0,y:0,z:-1})>1.62)
    walkTo(p,start.x,start.z)
  }
})

test('each handover bay fits every sports model with space to exit and a clear drive onto the road',()=>{
  assert.ok(deliveries.length>=2)
  for(const bay of deliveries)for(const [kind,spec] of Object.entries(vehicleStats)){
    if(!spec.performance)continue
    const v={...bay,y:0,kind}
    for(const sign of [-1,1])assert.ok(moveBody({x:bay.x+sign*(spec.w/2+.53),z:bay.z},0,0,.34))
    for(const path of walks)for(const corner of path){
      assert.ok(Math.abs(corner.x-v.x)>spec.w/2+.48||Math.abs(corner.z-v.z)>spec.d/2+.48)
    }
    while(v.z< -48){
      assert.ok(!blockedByWall(v,spec),kind+' blocked leaving '+bay.x)
      assert.ok(!poles.some(p=>Math.abs(p.x-v.x)<spec.w/2+.21&&Math.abs(p.z-v.z)<spec.d/2+.21))
      v.z+=.2
    }
  }
})

test('the southern boulevard connects on foot to each pad, with a clear runway and takeoff paths',()=>{
  const vehicles=docks.map(parkedCraft)
  assert.equal(nearbyPoles(0,0,craftStats.jet.w/2),poles)
  assert.deepEqual(new Set(vehicles.map(v=>v.kind)),new Set(Object.keys(craftStats)))
  for(const v of vehicles){
    assert.equal(blockedByWall(v,craftStats[v.kind],null,airBounds),null,v.kind)
    if(v.kind==='boat')continue
    const p={x:0,y:0,z:96}
    walkTo(p,0,105)
    const approach=v.kind==='jet'?-48:v.kind==='heli'?48:0
    walkTo(p,approach,105)
    walkTo(p,approach,v.kind==='jet'?129:v.z)
    if(v.kind==='jet'){
      walkTo(p,v.x,129)
      walkTo(p,v.x,v.z-4.1)
      const {x,z,w}=airport.runway
      for(let px=x-w/2+4.1;px<=x+w/2-4.1;px+=.44){
        assert.equal(blockedByWall({...v,x:px,z},craftStats.jet,null,airBounds),null)
      }
    }else walkTo(p,v.x-(craftStats[v.kind].w/2+.66),v.z)
    assert.ok(Math.hypot(p.x-v.x,p.z-v.z)<4.2)
    if(v.kind==='heli'){
      // W spins up the rotor on the pad. Measure the climb only after
      // all three seconds of stationary startup have elapsed.
      const {x,y,z}=v
      for(let step=0;step<90;step++)navigate(v,{z:1,rotorStart:true},1/30,vehicles,
        ()=>assert.fail('rotor startup blocked'),()=>true)
      assert.deepEqual([v.x,v.y,v.z,v.grounded,v.rpm],[x,y,z,true,1])
    }
    const input={jump:true,z:v.kind==='jet'?1:0}
    const advance=()=>navigate(v,input,1/30,vehicles,()=>assert.fail(v.kind+' launch blocked'),()=>true)
    if(v.kind==='jet'){
      // Test the new roll separately and retain the original airborne climb window.
      const start=v.x
      for(let step=0;step<165&&v.grounded;step++)advance()
      assert.ok(!v.grounded&&v.x-start>122*.85&&v.x-start<128*.85&&v.speed>=59)
    }
    for(let step=0;step<(v.kind==='jet'?52:75);step++)advance()
    assert.ok(!v.grounded&&v.y>17&&v.y<airBounds.maxY)
  }
})

test('the pier has an accessible boarding point and the boat clears the entire central bridge channel',()=>{
  const boat=docks.find(p=>p.kind==='boat')
  const shore={x:-96,y:0,z:-7}
  walkTo(shore,-105.1,-7)
  assert.ok(Math.hypot(shore.x-boat.x,shore.z-boat.z)<5.5)
  const reach=traceWall({...shore,y:1.2},{x:-1,y:0,z:0})
  assert.ok(reach>Math.abs(shore.x-boat.x))
  const channel=water[0],shape=craftStats.boat
  assert.equal(boat.y,channel.y)
  assert.ok(Math.abs(boat.x-channel.x)+shape.w/2<channel.w/2)
  const v=parkedCraft(boat,0)
  for(let step=0;step<90;step++)navigate(v,{z:1},1/30,[v],()=>assert.fail('departure blocked'),()=>true)
  assert.ok(v.z>boat.z+32&&v.y===channel.y)
  const mid={...boat,x:channel.x}
  for(let z=-101;z<=101;z+=.5){
    assert.equal(blockedByWall({...mid,z},shape,null,airBounds),null)
  }
  const bridge={...mid,z:-22}
  assert.ok(Math.abs(traceWall(bridge,{x:0,y:1,z:0})-(12.2-channel.y))<1e-6)
  assert.ok(blockedByWall({...bridge,y:11.5},shape,null,airBounds))
  assert.ok(blockedByWall({...bridge,x:-109.9},shape,null,airBounds))
})
