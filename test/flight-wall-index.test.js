import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createSectors} from '../public/world-sectors.js'
import { walls, nearbyWalls, airBounds } from '../public/map.js'
import { rayBox, traceDeck, traceWall } from '../public/rules.js'

const sites = [
  [0,0], [31.999999,-32], [-32,-32.000001], [14,-8], [80,115], [96,-480],
  [-448,722], [-168,432], [-205.4,568], [43,-528], [624,-144], [679,-702],
  [720,-249], [432,663], [-832,-720], [940,914], [999.9,-999.9],
  [airBounds.minX,airBounds.maxZ], [airBounds.maxX+1,airBounds.minZ-1]
]
const jetReach = zoom => Math.hypot(13.8*zoom, 2.15*zoom) + .3

test('wall candidates match full scans in original object order at both radius thresholds', () => {
  for (const [x,z] of sites) {
    for (const r of [0,.34,3,7,7.000001,jetReach(.65),jetReach(1),jetReach(1.4),24,24.000001,400]) {
      const list = nearbyWalls(x,z,r)
      if (r>24) assert.equal(list,walls)
      const inside = b => Math.abs(b.x-x)<=b.w/2+r && Math.abs(b.z-z)<=b.d/2+r
      const expected = walls.filter(inside), actual = list.filter(inside)
      assert.equal(actual.length, expected.length)
      for (let i=0;i<expected.length;i++) assert.equal(actual[i],expected[i])
      // Repeated reads of either tier must reuse the very same candidate array.
      assert.equal(nearbyWalls(x,z,r),list)
    }
  }
})

test('wide wall cells include every wall at its four expanded corners, including long decks', () => {
  for (const b of walls) for (const sx of [-1,1]) for (const sz of [-1,1]) {
    const x = b.x + sx*(b.w/2+24), z = b.z + sz*(b.d/2+24)
    assert.ok(nearbyWalls(x,z,24).includes(b))
  }
})

test('padded camera rays, bridge approaches and long weapon rays match full geometry', () => {
  for (const [i,[x,z]] of sites.entries()) {
    for (const y of [-4.2,1.5,7.9,145,airBounds.maxY]) {
      const o = {x,y,z}
      for (const [j,range] of [6,jetReach(1)-.3,23.7,2500].entries()) {
        const yaw = (i+j)*.83, pitch = j===3 ? -.25 : .2
        const d = {x:Math.sin(yaw)*Math.cos(pitch), y:Math.sin(pitch), z:Math.cos(yaw)*Math.cos(pitch)}
        const pad = j===3 ? 0 : .079
        const cast = list => {
          let hit = Math.min(range,traceDeck(o,d,pad))
          for (const b of list) hit = Math.min(hit,rayBox(o,d,b,pad))
          return hit
        }
        const full = cast(walls)
        assert.equal(cast(nearbyWalls(x,z,range+.3)),full)
        assert.equal(Math.min(range,traceWall(o,d,pad)),full)
      }
    }
  }
})

test('jet chase camera rejects the same walls with fewer candidate visits', t => {
  let full=0, indexed=0, queries=0
  for (const zoom of [.65,1,1.4]) for (let i=0;i<=64;i++) {
    const x=912-i*25, y=Math.min(i*6,145), z=-852
    const reach=jetReach(zoom), list=nearbyWalls(x,z,reach)
    // Same broad rejection as camera.wallRange before any hard/soft ray test.
    const inside=b=>Math.abs(x-b.x)<=b.w/2+reach && Math.abs(z-b.z)<=b.d/2+reach &&
      Math.abs(y-b.base-b.h/2)<=b.h/2+reach
    assert.deepEqual(list.filter(inside),walls.filter(inside))
    full+=walls.length
    indexed+=list.length
    queries++
  }
  t.diagnostic(queries+' jet samples: '+full+' full visits vs '+indexed+' indexed ('+
    (100*indexed/full).toFixed(3)+'% of original candidates)')
  assert.ok(indexed<full/5)
})


test('a forward jet preload stays resident through the old 18 m eviction band',()=>{
  const doc=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},
    getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})}
  try{
    const loaded=new Set()
    const sectors=createSectors({add:m=>loaded.add(m),remove:m=>loaded.delete(m)})
    const camera=new PerspectiveCamera(60,16/9,.1,506)
    camera.position.set(0,145,-832)
    const jet={kind:'jet',speed:55,yaw:-Math.PI/2}
    function move(x){
      camera.position.x=x
      do sectors.update(camera,jet)
      while(sectors.pending)
      assert.equal(camera.far,x===-900?506:1540)
    }
    // The tile centred at (64, -832) is initially 882 m away,
    // still inside the 884 m forward preload. Moving west brings
    // it closer, so evicting and rebuilding it would be wasted work.
    move(946)
    const initial=[...loaded]
    assert.ok(initial.length>0)
    move(931)
    for(const group of initial)assert.ok(loaded.has(group))
    move(-900)
    assert.ok(initial.some(group=>!loaded.has(group)))
  }finally{
    if(doc===undefined)delete globalThis.document
    else globalThis.document=doc
  }
})
