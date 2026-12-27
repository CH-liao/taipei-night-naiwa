import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {districtBays} from '../public/district-bays.js'
import {atlasHeight,cellRect} from '../public/district-atlas.js'
import {identity,names} from '../public/architecture.js'
import {blocks,districts,regionAt,solids} from '../public/world-regions.js'

function build(rows){
  const group=new Group(),boxes=[],noop=()=>{}
  const bays=districtBays({group,box:(...args)=>boxes.push(args),light:noop,detail:noop,
    brace:noop,quad:noop,sign:noop,shared:{}})
  for(const b of rows)bays.draw(b)
  bays.finish()
  return {boxes,mesh:group.children[0],meta:group.userData.bays}
}

test('every lot has an independent entrance name and number within 54 metres, including sector boundaries',()=>{
  assert.ok(blocks.length>850)
  let pairs=0,across=0
  for(const [i,b] of blocks.entries()){
    const plan=identity(b)
    assert.ok(names[plan.name]&&plan.front>=0&&plan.front<=3)
    for(let k=0;k<i;k++){
      const n=blocks[k]
      if(Math.hypot(b.x-n.x,b.z-n.z)>=54)continue
      pairs++
      if(Math.floor(b.x/128)!==Math.floor(n.x/128)||Math.floor(b.z/128)!==Math.floor(n.z/128))across++
      assert.notEqual(names[plan.name],names[identity(n).name])
      assert.notEqual(plan.number,identity(n).number)
    }
  }
  assert.ok(pairs>1000&&across>200)
})

test('one atlas mesh carries all names, service yards, stepped upper tiers, rooftop systems and mirrored windows',()=>{
  for(const style of ['home','hills','glass','cinema','station']){
    const rows=blocks.filter(b=>b.style===style)
    assert.equal(new Set(rows.map(b=>identity(b).roof)).size,5)
    const {meta,mesh,boxes}=build(rows)
    assert.equal(meta.addresses,rows.length)
    assert.ok(meta.service>=rows.length&&meta.solar>0)
    if(['glass','cinema','station'].includes(style))assert.ok(meta.steps>0)
    assert.ok(boxes.every(b=>b.slice(0,6).every(Number.isFinite)&&b.slice(3,6).every(n=>n>0)))
    const {position,uv}=mesh.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(uv.array.every(n=>n>0&&n<1))
    let signs=0,plates=0,mirrored=0
    for(let i=0;i<uv.count;i+=4){
      const y=(1-uv.getY(i))*atlasHeight
      if(y<256)signs++
      if(y>512&&y<768&&uv.getX(i)>.75)plates++
      if(uv.getX(i)>uv.getX(i+1))mirrored++
    }
    assert.equal(signs,rows.length)
    assert.equal(plates,rows.length)
    assert.ok(mirrored>0)
  }
})

test('twelve regions retain their original solids, entrance clearance and deterministic atlas coordinates',()=>{
  const before=JSON.stringify(solids)
  for(const {tag} of districts){
    const rows=solids.filter(b=>regionAt(b.x,b.z).tag===tag)
    const {meta}=build(rows)
    assert.ok(meta.addresses||meta.transit||meta.hangars||meta.solar,tag)
  }
  assert.equal(JSON.stringify(solids),before)
  const station=solids.filter(b=>b.style==='station'&&Math.abs(b.x-43)<28&&Math.abs(b.z+528)<20)
  const {boxes}=build(station)
  assert.ok(boxes.length>5)
  for(const [x,y,z,w,h] of boxes)if(y-h/2<2.1)assert.ok(Math.abs(x-43)-w/2>=3.9)
  for(let i=0;i<names.length;i++){
    const [x,y,w,h]=cellRect(100+i)
    assert.ok(x>=0&&x+w<=2048&&y>=0&&y+h<=256)
  }
})
