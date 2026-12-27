import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera} from 'three'
import {createSectors} from '../public/world-sectors.js'
import {decor,solids,crossesRoad} from '../public/world-regions.js'
import {walls,poles,nearbyWalls,roads,riversideTrees,expressRoads,outskirts,district} from '../public/map.js'
import {moveBody,traceWall} from '../public/rules.js'
import {blockedByWall} from '../public/driving.js'
import {vehicleStats} from '../public/rules.js'

// Node-only geometry probe. There is no renderer, browser or network.
function stage(t){
  const doc=globalThis.document
  const signs=new Set()
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(text){signs.add(text)},createLinearGradient(){return {addColorStop(){}}}
  })})}
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  const root=new Group(),camera=new PerspectiveCamera(60,16/9,.1,330),cache=createSectors(root)
  function move(x,z,y=2){
    camera.position.set(x,y,z)
    let n=0
    do{
      cache.update(camera,null,600)
      assert.ok(++n<300,'bounded preload')
    }while(cache.pending)
  }
  return {root,signs,move}
}

test('street bays have room textures, recessed frames and a separate near layer with hysteresis',t=>{
  const {root,signs,move}=stage(t)
  move(720,288)
  for(const label of ['城南旅店','西門影城','松柏金融','動 力 機 房','松山空港  SONGSHAN'])assert.ok(signs.has(label))
  const cell=root.children.find(g=>g.userData.sector.x===704&&g.userData.sector.z===320)
  assert.ok(cell.userData.bays.loading>0)
  const close=cell.getObjectByName('district-near'),far=cell.getObjectByName('district-facades')
  assert.ok(close.visible&&close.count>100)
  assert.ok(far.geometry.index.count>=6*cell.userData.bays.loading)
  assert.equal(far.material.map.image.width,2048)
  for(const n of far.geometry.attributes.uv.array)assert.ok(n>0&&n<1)
  move(888,320)
  assert.ok(close.visible)
  move(912,320)
  assert.ok(!close.visible&&cell.visible&&far.visible)
  move(878,320)
  assert.ok(!close.visible)
  move(850,320)
  assert.ok(close.visible)
  assert.equal(cell.getObjectByName('district-near'),close)
  move(-832,-720)
  assert.ok(!root.children.includes(cell),'evict geometry outside preload')
  move(720,288)
  assert.ok(root.children.some(g=>g.userData.bays.loading&&g.getObjectByName('district-near')?.visible))
})

test('Songshan has two runway ends per strip, five gate bridges and four open hangars',t=>{
  const {root,move,signs}=stage(t)
  move(620,-814)
  const total=key=>root.children.reduce((n,g)=>n+g.userData.bays[key],0)
  assert.equal(total('thresholds'),16)
  assert.equal(total('bridges'),5)
  assert.equal(total('hangars'),4)
  assert.equal(total('gantries'),4)
  assert.equal(total('trusses'),28)
  assert.ok(total('clerestories')>=100)
  assert.ok(total('workbenches')>=8)
  assert.equal(total('security'),2)
  assert.equal(district(440,-669),'松山空港')
  for(const label of ['松山機場　國內線','安檢入口　↑','H 01','H 02','H 03','H 04'])assert.ok(signs.has(label))
  let highPanels=0
  for(const g of root.children){
    assert.ok(g.children.length<=7,'batch each material once')
    for(const m of g.children){
      const {position,uv}=m.geometry.attributes
      assert.ok(position.array.every(Number.isFinite))
      if(m.material.map)assert.equal(position.count,uv.count)
      if(m.name!=='district-facades')continue
      for(let i=0;i<position.count;i+=4){
        const x=position.getX(i),z=position.getZ(i)
        if(x<692||x>913||z< -738||z> -688||position.getY(i)<5)continue
        highPanels++
        assert.ok(uv.getY(i)<.125,'hangar upper wall uses clerestory or steel, never freight shutters')
      }
    }
  }
  assert.ok(highPanels>=100)
  for(let i=0;i<4;i++){
    const x=717+i*57
    assert.ok(traceWall({x,z:-748,y:3},{x:0,y:0,z:1})>48)
    for(let z=-748;z<=-698;z++)assert.ok(moveBody({x,y:0,z},0,0,3.4))
  }
})

test('quay skyline has varied occupied footprints, old shops and high offices inside previous lot boundaries',()=>{
  const bank=outskirts.filter(b=>b.x===-218)
  assert.equal(bank.length,26)
  assert.ok(new Set(bank.map(b=>b.h)).size>=12)
  assert.ok(new Set(bank.map(b=>b.d)).size>=5)
  assert.ok(new Set(bank.map(b=>b.w)).size>=4)
  assert.ok(bank.some(b=>b.h<10)&&bank.some(b=>b.h>30))
  for(const [i,b] of bank.entries()){
    assert.equal(b.z,(i-12)*25)
    assert.ok(b.w<=15&&b.d<=18)
    assert.ok(walls.includes(b)&&nearbyWalls(b.x,b.z).includes(b))
    assert.ok(moveBody({x:-209.5,y:0,z:b.z},0,0,.46))
  }
})

test('tree and lamp solids match rendered bases and avoid the full carriageways and intersections',()=>{
  const trees=decor.filter(t=>t.kind==='tree')
  const trunks=solids.filter(b=>b.style==='treeTrunk'),lamps=solids.filter(b=>b.style==='streetPole')
  assert.ok(trees.length>500&&lamps.length>1000)
  assert.deepEqual(trunks.map(b=>[b.x,b.base,b.z,b.w,b.h]),trees.map(t=>[t.x,t.y,t.z,.32*t.scale,2.5*t.scale]))
  assert.equal(new Set(lamps.map(b=>b.post)).size,lamps.length)
  assert.equal(poles.length,57)
  for(const b of [...trunks,...lamps]){
    assert.ok(!crossesRoad(b.x,b.z,b.w/2))
    assert.ok(!expressRoads.some(r=>b.x>=r.x1-r.w/2-b.w/2&&b.z>=r.z1-r.w/2-b.d/2&&
      b.x<=r.x2+r.w/2+b.w/2&&b.z<=r.z2+r.w/2+b.d/2))
    assert.ok(nearbyWalls(b.x,b.z).includes(b))
  }
  const core=[...riversideTrees.values()].flat()
  assert.equal(core.length,39)
  for(const b of core){
    assert.ok(walls.includes(b))
    assert.ok(roads.every(r=>Math.min(Math.abs(b.z-r),Math.abs(b.x-r))>6.5+b.w/2))
  }
  for(const b of [core[0],trunks[0],lamps[0]]){
    const v={x:b.x,y:b.base,z:b.z,kind:'sedan',yaw:0}
    assert.ok(!moveBody({...v},0,0,.34))
    assert.ok(blockedByWall(v,vehicleStats.sedan))
    const contact={}
    const hit=traceWall({x:b.x-1,y:b.base+1.25,z:b.z},{x:1,z:0,y:0},0,contact)
    assert.ok(Math.abs(hit-(1-b.w/2))<1e-6)
    if(b.post)assert.equal(contact.post,b.post)
  }
})
