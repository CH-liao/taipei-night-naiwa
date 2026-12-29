import test from 'node:test'
import assert from 'node:assert/strict'
import {decor} from '../public/world-regions.js'
import {nearbyWalls} from '../public/map.js'
import {moveBody,traceWall} from '../public/rules.js'
import {drawPlaza} from '../public/plaza-art.js'
import {brickPanels,fixturePanels,movies,shopLabels,verticalLabels} from '../public/plaza-sites.js'
import {createSigns} from '../public/sign-sheet.js'

const sites=decor.filter(p=>p.kind==='plaza')
const by=part=>sites.filter(a=>a.part===part)
function indexed(p){
  assert.ok(nearbyWalls(p.x,p.z).includes(p)&&p.hidden)
  if(p.base===0)assert.equal(moveBody({x:p.x,z:p.z,y:0},0,0,.32),false)
}
function entrance(a){
  const {x,z,backing}=a
  assert.ok(moveBody({x,z,y:0},0,0,.41))
  assert.ok(Math.abs(traceWall({x,z,y:1},{x:0,y:1,z:0})+1-backing.base)<.001)
}

test('Ximen · each projecting shop name has one matching trade, fascia and supported arcade',t=>{
  const blades=by('blade'),posters=by('poster'),fascias=by('marquee')
  const signs=[...blades,...posters,...fascias]
  const names=new Set(signs.map(a=>a.text))
  assert.ok(signs.length>=227&&names.size>=170)
  for(const group of [blades,posters,fascias]){
    assert.ok(new Set(group.map(({backing:b})=>[b.w,b.h,b.d].join('/'))).size>=6)
  }
  const shops=by('arcadeBay')
  assert.equal(shops.length,blades.length)
  for(const a of shops){
    const blade=blades.find(b=>b.i===a.i)
    assert.equal(blade.text,a.brand)
    assert.equal(blade.s,a.s)
    assert.ok([...posters,...fascias].some(b=>b.i===a.i&&b.brand===a.brand&&b.text===a.text))
    assert.equal(a.legs.length,2)
    for(const p of [a.ac,a.shutter,...a.legs])indexed(p)
    entrance(a)
  }
  assert.deepEqual(new Set(posters.map(a=>a.text)),new Set(movies))
  assert.ok(new Set(by('cart').map(a=>a.text)).size>=8)
  t.diagnostic(signs.length+' signs · '+names.size+' names · '+shops.length+' shopfronts')
})

test('Sign atlas · illustrated cinema prints, brick texture and signage occupy separate in-bounds cells',t=>{
  const doc=globalThis.document,drawn=[],texts=[]
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(x,y,w,h){drawn.push({x,y,w,h})},fillText(s){texts.push(s)}
  })})}
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  const labels=decor.filter(p=>p.label).map(p=>p.label)
  const {texture,signs}=createSigns([...labels,...Array.from({length:60},(_,i)=>'legacy '+i)])
  const {width,height}=texture.image
  assert.ok(width<=4096&&height<=4096)
  for(const key of [...shopLabels,...verticalLabels,...fixturePanels])assert.ok(signs.has(key))
  for(const key of [...movies,...brickPanels]){
    const [u,v,du,dv]=signs.get(key)
    const left=u*width,top=(1-v-dv)*height
    const marks=drawn.filter(p=>p.x>left&&p.x<left+du*width&&p.y>top&&p.y<top+dv*height)
    assert.ok(marks.length>60,key)
    if(movies.includes(key))assert.ok(texts.includes(key))
  }
  texture.dispose()
})

test('Xinyi · glazed displays flank the walkable entrance and show three ranges of actual merchandise',()=>{
  const stores=by('boutique'),shelves=by('showcase'),names=new Set()
  assert.ok(stores.length>=19&&shelves.length>=4)
  for(const a of [...stores,...shelves]){
    const glass=[],details=[],labels=[]
    drawPlaza(a,{box(){},quad(){},light(){},detail:(...args)=>details.push(args),
      panel:(...args)=>labels.push(args[5]),bays:{glass:(...args)=>glass.push(args)}})
    const cases=a.windows??[a.backing]
    if(a.windows){
      assert.equal(a.windows.length,2)
      entrance(a)
    }
    for(const [j,p] of cases.entries()){
      indexed(p)
      names.add(labels[j])
      assert.ok(glass.some(([x,,z])=>x===p.x&&Math.abs(z-p.z)>.5))
      assert.ok(details.filter(([x,y,z])=>Math.abs(x-p.x)<p.w/2&&Math.abs(z-p.z)<p.d/2&&y>p.base).length>=9)
    }
  }
  assert.deepEqual(names,new Set(['精品選物','香氛專櫃','城市旅行']))
})

test('Beiping · van wheels, raised horns, stitched flags and booth bracing use sector primitives',()=>{
  for(const a of [...by('van'),...by('tent'),...by('flag')]){
    const beams=[],drums=[],details=[]
    drawPlaza(a,{box(){},quad(){},light(){},panel(){},incline(){},
      beam:(...args)=>beams.push(args),round:(...args)=>drums.push(args),detail:(...args)=>details.push(args)})
    if(a.part==='van'){
      indexed(a.ad);indexed(a.horns)
      assert.ok(drums.length>=12&&drums.every(([,y])=>y>a.horns.base))
      for(const dir of [-1,1])for(const side of [-1,1]){
        const wheel=beams.filter(([x,y,,,z])=>y<1&&Math.sign(x-a.x)===dir&&Math.sign(z-a.z)===side)
        assert.ok(wheel.length>=24)
      }
    }else if(a.part==='tent'){
      for(const p of a.posts)indexed(p)
      assert.ok(beams.length>=16)
    }else{
      indexed(a.cloth)
      assert.ok(details.some(([x,,z])=>x>a.x+.08&&Math.abs(z-a.z)>a.cloth.d/2))
    }
  }
})
