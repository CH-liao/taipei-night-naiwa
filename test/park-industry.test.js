import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {decor} from '../public/world-regions.js'
import {nearbyWalls} from '../public/map.js'
import {moveBody,traceWall} from '../public/rules.js'
import {drawParkIndustry} from '../public/park-industry-art.js'
import {parkIndustryLabels} from '../public/park-industry.js'

const sites=decor.filter(a=>a.kind==='parkIndustry')
const select=part=>sites.filter(a=>a.part===part)
test('Nangang cargo decks have aligned tiers and trusses clear the whole truck lane',t=>{
  const yard=sites.filter(a=>a.zone==='industry')
  // Count individual installations, not steel legs, tank bands or lights.
  assert.ok(yard.filter(a=>a.part!=='mast').length>=150)
  for(const p of yard)assert.ok(p.x>=480&&p.x<=960&&p.z>=144&&p.z<=528)
  for(const k of ['gasTank','oilTank','server','guard','charger','mast','pipe','gantry']){
    assert.ok(select(k).length>=2,k)
  }
  const freight=select('container')
  assert.equal(new Set(freight.map(a=>a.color)).size,4)
  for(const {x,z,b} of freight){
    const tiers=freight.filter(p=>p.x===x&&p.z===z).map(a=>a.b).sort((a,b)=>a.base-b.base)
    assert.equal(tiers.length,2)
    assert.equal(tiers[0].base,0)
    assert.equal(tiers[1].base,tiers[0].h)
    assert.ok(!moveBody({x,z,y:b.base},0,0,.34,1.83))
  }
  for(const {x,z,b,feet} of select('pipe')){
    assert.ok(b.base>=7.2)
    for(const foot of feet)assert.equal(foot.base+foot.h,b.base)
    for(let dx=-6;dx<=6;dx++){
      const h=traceWall({x:x+dx,y:1,z},{x:0,y:1,z:0})
      assert.ok(Math.abs(h+1-b.base)<1e-5)
    }
  }
  t.diagnostic(JSON.stringify(Object.fromEntries([...new Set(yard.map(a=>a.part))].map(k=>[k,select(k).length]))))
})

test('gates, services, benches and gardens have indexed contacts and registered shopfronts',()=>{
  for(const part of ['ticket','arch','fountain','carousel','bench','garden','guide','fence','paving']){
    assert.ok(select(part).length,part)
  }
  assert.equal(new Set(select('stall').map(a=>a.text)).size,16)
  assert.equal(select('carousel').length,1)
  for(const a of sites){
    if(a.text)assert.ok(parkIndustryLabels.includes(a.text))
    if(a.part==='paving'||a.part==='walkway')continue
    for(const b of [a.b,...a.feet??[],...a.crown??[],...a.shell??[],...a.rails??[],...a.segments??[],...a.rig??[]]){
      assert.ok(nearbyWalls(b.x,b.z).includes(b),a.part)
      assert.ok(b.hidden&&Math.min(b.w,b.d,b.h)>0)
    }
  }
  for(const part of ['ticket','fountain','carousel','stall','garden','bench','guide','fence']){
    for(const {x,z} of select(part))assert.ok(!moveBody({x,z,y:0},0,0,.34,1.83),part)
  }
  for(let z=-778;z<=-682;z++)assert.ok(moveBody({x:-12,y:0,z},0,0,3.68,6.94))
})

test('horse and fountain batches cull against both cameras and resume on the simulation clock',()=>{
  const shared={cube:new T.BoxGeometry(),wall:new T.MeshLambertMaterial(),glow:new T.MeshBasicMaterial()}
  const off={intersectsSphere:()=>false},on={intersectsSphere:()=>true}
  for(const part of ['carousel','fountain']){
    const group=new T.Group(),noop=()=>{}
    let tick
    drawParkIndustry(select(part)[0],{shared,group,animate:fn=>{tick=fn},
      quad:noop,round:noop,arc:noop,trackBox:noop,light:noop,box:noop,panel:noop})
    assert.equal(group.children.length,1)
    const mesh=group.children[0]
    assert.ok(mesh.isInstancedMesh&&mesh.geometry===shared.cube)
    const before=mesh.instanceMatrix.array.slice(),version=mesh.instanceMatrix.version
    tick(8,off,off)
    assert.equal(mesh.instanceMatrix.version,version)
    tick(10,off,on)
    assert.notDeepEqual(mesh.instanceMatrix.array,before)
    const pose=mesh.instanceMatrix.array.slice()
    tick(100,off,off)
    tick(10,on)
    assert.deepEqual(mesh.instanceMatrix.array,pose)
    const corner=new T.Vector3(),matrix=new T.Matrix4()
    for(const t of [1,5,11,16.2,32.1,71.8]){
      tick(t,on)
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
          corner.set(x,y,z).applyMatrix4(matrix)
          assert.ok(mesh.boundingSphere.containsPoint(corner))
        }
      }
    }
  }
})
