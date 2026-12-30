import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {districtBays} from '../public/district-bays.js'
import {atlasHeight,cellRect} from '../public/district-atlas.js'
import {identity,names} from '../public/architecture.js'
import {blocks,districts,regionAt,solids,decor} from '../public/world-regions.js'

function build(rows){
  const group=new Group(),boxes=[],noop=()=>{}
  const bays=districtBays({group,box:(...args)=>boxes.push(args),light:noop,detail:noop,
    brace:noop,quad:noop,sign:noop,shared:{}})
  for(const b of rows)bays.draw(b)
  bays.finish()
  return {boxes,mesh:group.children[0],meta:group.userData.bays}
}

test('every lot has an independent entrance name and number within 54 metres, including sector boundaries',()=>{
  const counts={}
  for(const b of blocks)counts[b.style]=(counts[b.style]||0)+1
  assert.deepEqual(counts,{hills:83,cinema:230,home:188,market:37,station:65,
    airport:5,glass:171,hospital:1,campus:61})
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

test('districts retain their solids, entrance clearance, custom landmarks and deterministic atlas coordinates',()=>{
  const before=JSON.stringify(solids)
  const landmarks={ntu:'campus',ntust:'campus',beiping:'campaign',arena:'arena',parkland:'rides'}
  for(const {tag} of districts){
    const rows=solids.filter(b=>regionAt(b.x,b.z).tag===tag)
    if(landmarks[tag]){
      // Each new district has purpose-built structures and a render pass.
      assert.ok(rows.filter(b=>b.paint!=null).length>=30,tag)
      assert.ok(decor.some(a=>a.kind===landmarks[tag]&&regionAt(a.x,a.z).tag===tag),tag)
      continue
    }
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

test('tower setbacks and shophouse parapets change the actual silhouette with all near-only instances omitted',t=>{
  const offices=blocks.filter(b=>b.style==='glass')
  const {meta,mesh}=build(offices)
  assert.equal(meta.podiums,offices.length)
  assert.equal(meta.curves+meta.chamfers,offices.length)
  assert.ok(meta.curves>40&&meta.chamfers>80)
  const position=mesh.geometry.attributes.position
  const angles=new Set()
  for(let i=0;i<position.count;i+=4){
    const dx=position.getX(i+1)-position.getX(i),dz=position.getZ(i+1)-position.getZ(i)
    if(Math.abs(dx)>.01&&Math.abs(dz)>.01)angles.add(Math.round(Math.atan2(dz,dx)*180/Math.PI))
  }
  assert.ok(angles.size>=12,'multiple chamfers and round returns, independent of textures')
  for(const b of offices){
    const {mesh}=build([b]),p=mesh.geometry.attributes.position
    const width=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
      if(y<b.h-.02||y>b.h+.02)continue
      assert.ok(Math.abs(z-b.z)<=b.d/2+.01)
      width.push(x)
    }
    assert.ok(width.length>=8&&Math.max(...width)-Math.min(...width)<b.w*.95)
  }
  const rows=blocks.filter(b=>['station','cinema'].includes(b.style))
  let units=0
  for(const b of rows){
    const {boxes,meta}=build([b])
    const roofs=boxes.filter(box=>box[4]===.372)
    assert.ok(roofs.length>=2&&new Set(roofs.map(box=>box[1])).size===roofs.length)
    assert.equal(roofs.length,meta.rowHouses)
    units+=roofs.length
  }
  t.diagnostic(JSON.stringify({offices:offices.length,curved:meta.curves,cut:meta.chamfers,units}))
})

test('deep residential openings and sawtooth roof glazing retain geometry in the far batch',t=>{
  const homes=blocks.filter(b=>['hills','home'].includes(b.style))
  const {boxes,meta}=build(homes)
  const slabs=boxes.filter(b=>b[4]===.165&&Math.abs(Math.min(b[3],b[5])-1.36)<1e-6)
  assert.ok(slabs.length>900&&meta.balconies>2000)
  const factories=solids.filter(b=>['factory','crate'].includes(b.style))
  const {mesh,meta:industry}=build(factories)
  const {position:p}=mesh.geometry.attributes
  let tilted=0
  for(let i=0;i<p.count;i+=4){
    if(Math.abs(p.getX(i)-p.getX(i+1))<5)continue
    if(Math.abs(p.getZ(i)-p.getZ(i+2))>2&&p.getY(i+2)-p.getY(i)>.6)tilted++
  }
  assert.equal(tilted,industry.sawteeth)
  assert.ok(tilted>80)
  t.diagnostic(JSON.stringify({balconies:meta.balconies,tilted}))
})
