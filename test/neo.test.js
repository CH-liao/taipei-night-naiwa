import test from 'node:test'
import assert from 'node:assert/strict'
import {solids,expressY,crossesRoad,terrain,decor} from '../public/world-regions.js'
import {nearbyWalls} from '../public/map.js'
import {moveBody,traceWall,vehicleStats} from '../public/rules.js'
import {blockedByWall} from '../public/driving.js'
import {cellRect,atlasHeight} from '../public/district-atlas.js'
import {outerMarinas} from '../public/neo.js'
const of=style=>solids.filter(b=>b.style===style)
const up={x:0,y:1,z:0}

test('all sixteen Huansi gantries clear both expressway directions, including the ramps',()=>{
  const arches=of('railArch')
  assert.equal(arches.length,16)
  for(const [i,b] of arches.entries()){
    assert.equal(b.z,i*96-720)
    assert.ok(nearbyWalls(b.x,b.z).includes(b))
    for(const x of [-456,-448,-440]){
      const y=expressY(b.z)+1
      assert.ok(Math.abs(traceWall({x,y,z:b.z},up)-(b.base-y))<.001)
      assert.ok(b.base-expressY(b.z+.38)>=6.5)
    }
    const legs=of('railFoot').filter(p=>p.z===b.z)
    assert.equal(legs.length,2)
    for(const p of legs){
      assert.ok(of('acoustic').some(w=>w.x===p.x&&Math.abs(w.z-p.z)<=w.d/2&&p.base===w.base+w.h))
      assert.ok(Math.abs(p.base+p.h-b.base)<1e-6)
    }
  }
  assert.equal(decor.filter(b=>b.part==='strip').length,of('acoustic').length)
  for(const x of [-457.9,-438.1]){
    const walls=of('acoustic').filter(b=>b.x===x).sort((a,b)=>a.z-b.z)
    for(let i=1;i<walls.length;i++){
      const a=walls[i-1],b=walls[i],z=a.z+a.d/2
      assert.equal(z,b.z-b.d/2)
      const height=Math.abs(a.base+a.h-(b.base+b.h))
      if(height>.001)assert.ok(decor.some(d=>d.x===x&&d.z===z&&d.part==='step'&&Math.abs(d.height-height)<.001))
    }
  }
})

test('Nangang has two open drive-through lanes with real side walls, roof and cooling towers',()=>{
  for(const x of [712,720,728])for(let z=202;z<=278;z++){
    const v={x,y:0,z,kind:'apex',yaw:0}
    assert.equal(blockedByWall(v,vehicleStats.apex),null)
    assert.ok(moveBody({...v},0,0,3.85,10.5))
  }
  for(const b of [...of('coolingBase'),...of('bayWall'),...of('bayButtress')]){
    assert.ok(!moveBody({x:b.x,z:b.z,y:0},0,0,.36,1.8))
  }
  assert.ok(Math.abs(traceWall({x:720,y:1,z:245},up)-15)<1e-5)
})

test('beacons approach the turn off-road, pier shelters keep the boarding lane open, theatre signs hang above traffic',()=>{
  const lamps=of('trailLamp')
  assert.ok(lamps.some(a=>a.x>0)&&lamps.some(a=>a.x<0))
  for(const b of lamps){
    assert.ok(!crossesRoad(b.x,b.z,b.w/2))
    assert.ok(b.base<=terrain(b.x,b.z))
    assert.ok(nearbyWalls(b.x,b.z).includes(b))
  }
  for(const {x,z} of outerMarinas){
    assert.ok(moveBody({x,y:0,z},0,0,.4,1.8))
    for(const s of [-1,1])assert.ok(!moveBody({x,y:0,z:z+s*4.4},0,0,.4,1.8))
    assert.ok(Math.abs(traceWall({x,y:1,z},up)-3)<1e-5)
  }
  assert.ok(of('filmBoard').length>=9)
  for(const b of of('filmBoard')){
    assert.ok(crossesRoad(b.x,b.z,0))
    assert.ok(!nearbyWalls(b.x,b.z).some(p=>p.style==='cinema'&&
      Math.abs(p.x-b.x)<(p.w+b.w)/2&&Math.abs(p.z-b.z)<(p.d+b.d)/2))
    assert.ok(b.base>=6.5)
  }
})

test('the new curtain-wall, campus brick and portrait LEDs share disjoint high resolution UV cells',()=>{
  for(let index=54;index<=63;index++){
    const [x,y,w,h]=cellRect(index)
    assert.ok(x>=0&&x+w<=2048&&y>=0&&y+h<=atlasHeight)
    assert.ok(w*h>=65536)
    for(let j=0;j<index;j++){
      const [u,v,p,q]=cellRect(j)
      assert.ok(x>=u+p||x+w<=u||y>=v+q||y+h<=v)
    }
  }
})
