import test from 'node:test'
import assert from 'node:assert/strict'
import {decor,regionRoads} from '../public/world-regions.js'
import {nearbyWalls,ground} from '../public/map.js'
import {moveBody,traceWall} from '../public/rules.js'
import {schools} from '../public/campus.js'
import {drawCampus} from '../public/campus-art.js'

const items=part=>decor.filter(a=>a.kind==='campus'&&!a.tech&&a.part===part)
const indexed=b=>assert.ok(nearbyWalls(b.x,b.z).includes(b))
const under=(x,z,y=60)=>y-traceWall({x,z,y},{x:0,y:-1,z:0})
function capture(a){
  const boxes=[],triangles=[],lights=[],signs=[]
  const box=(...args)=>boxes.push(args)
  drawCampus(a,{box,round:box,detail:box,incline:box,quad(){},bays:{panel(){}},
    tri:(...p)=>triangles.push(p),light:(...p)=>lights.push(p),panel:(...p)=>signs.push(p)})
  return {boxes,triangles,lights,signs}
}

test('NTU · four physical gate lamps and side nameplates leave the full Palm Avenue axis open',()=>{
  const [entry]=items('gates')
  const avenue=regionRoads.find(r=>r.type==='campus'&&r.z1===516&&r.z2===516)
  assert.equal(avenue.w,16)
  assert.equal(entry.gates.length,2)
  const {signs,lights}=capture(entry)
  for(const side of entry.gates){
    for(const p of [side.wall,side.lodge,side.eave])indexed(p)
    assert.equal(side.piers.length,2)
    for(const {p,lamp} of side.piers){
      indexed(p);indexed(lamp)
      assert.equal(lamp.base,p.h)
      assert.ok(Math.abs(under(p.x,p.z)-lamp.base-lamp.h)<.001)
      assert.ok(lights.some(([x,y,z])=>x===p.x&&z===p.z&&y>p.h))
    }
    assert.ok(signs.some(([x,,,w,,name])=>x<entry.x&&w>5&&name===schools.ntu))
  }
  for(let z=508.5;z<524;z+=.5){
    assert.equal(traceWall({x:entry.x,z,y:.1},{x:0,y:1,z:0}),Infinity)
    assert.ok(moveBody({x:entry.x,z,y:0},0,0,.44))
  }
})

test('NTU · paired ringed palms, crown contacts, shaped fronds and low uplights',t=>{
  const palms=items('palm')
  const slots=new Map()
  let faces=0,low=100,high=0
  for(const s of [-1,1]){
    const row=palms.filter(a=>a.s===s).sort((a,b)=>a.x-b.x)
    assert.equal(row.length,29)
    for(const [j,a] of row.entries()){
      assert.equal(a.z,516+s*9)
      if(j){
        const gap=a.x-row[j-1].x
        if(a.x>96&&row[j-1].x<96)assert.equal(gap,20)
        else assert.ok(gap>=7&&gap<=9)
      }
      slots.set(a.x,(slots.get(a.x)??0)+1)
      for(const b of [a.b,a.skirt,a.fan,...a.beds]){
        indexed(b)
        assert.ok(Math.abs(b.x-96)-b.w/2>=6)
      }
      assert.ok(!moveBody({x:a.x,z:a.z,y:0},0,0,.34))
      assert.ok(Math.abs(under(a.x,a.z)-a.fan.base-a.fan.h)<.001)
      assert.ok(under(a.x+3,a.z)>a.h-.1)
      const {lights,triangles}=capture(a)
      assert.ok(lights.some(([,y])=>y<.35))
      const leaves=triangles.flatMap(([u,v,w])=>[u,v,w])
      const reach=Math.max(...leaves.map(([x,,z])=>Math.hypot(x-a.x,z-a.z)))
      const top=Math.max(...leaves.map(([,y])=>y))
      assert.ok(reach>=3&&reach<4)
      assert.ok(top>=15&&top<=20)
      low=Math.min(low,top);high=Math.max(high,top)
      faces+=triangles.length
    }
  }
  assert.ok([...slots.values()].every(n=>n===2))
  assert.ok(high-low>2)
  assert.ok(faces<=54000)
  for(let z=502;z<=530;z+=.5)assert.ok(moveBody({x:96,z,y:0},0,0,.48))
  assert.ok(moveBody({x:30,z:530,y:0},0,0,.42))
  const [{grove}]=items('paving')
  assert.equal(grove.length,2)
  for(const {bed,trunk,shade} of grove){
    for(const p of [bed,trunk,shade])indexed(p)
    assert.ok(Math.abs(shade.x-30)-shade.w/2>2.4)
  }
  t.diagnostic(palms.length+' palms · '+low.toFixed(2)+'–'+high.toFixed(2)+' m · '+faces+' leaf triangles')
})

test('NTU · west-facing library, five storeys, north tower, pitched gable and twelve risers',()=>{
  const [o]=items('library')
  assert.equal(items('drum').length,0)
  assert.equal(o.portal.x-o.portal.w/2,206)
  assert.equal(o.b.x+o.b.w/2,272)
  assert.equal(o.b.z-o.b.d/2,474)
  assert.equal(o.b.z+o.b.d/2,558)
  assert.equal(o.fifth.base,o.b.h)
  assert.equal(o.fifth.base+o.fifth.h,24)
  assert.ok(o.tower.z<o.z-20&&under(o.tower.x,o.tower.z)>40)
  assert.equal(o.steps.length,12)
  assert.ok(under(224,516)>under(224,530))
  assert.ok(moveBody({x:188,z:516,y:0},0,0,.43))
  assert.ok(moveBody({x:204,z:516,y:1.92},0,0,.43))
  for(const p of [o.b,...o.steps,o.landing,...o.columns,o.canopy,o.portal,o.fifth,...o.gable,
    ...o.wings,o.tower,o.cornice,...o.spire,o.tip])indexed(p)
  for(const [i,p] of o.steps.entries()){
    assert.equal(p.x,190.5+i)
    assert.equal(ground(p.x,p.z,0),.16*(i+1))
  }
  const {signs,triangles}=capture(o)
  assert.ok(signs.some(([x,,,,,name,yaw])=>name===schools.library&&x<206&&yaw===-Math.PI/2))
  assert.ok(triangles.filter(([a])=>a[0]<206&&a[1]>16).length>=80)
})
