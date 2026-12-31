import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,MeshLambertMaterial} from 'three'
import {urbanNature,treeKind,groveMaterial} from '../public/urban-nature.js'
import {decor,solids,crossesRoad,terrain,regionRoads} from '../public/world-regions.js'
import {sectorLayout} from '../public/world-sectors.js'
import {riversideTrees,marinas,poles} from '../public/map.js'

const material=new MeshLambertMaterial({vertexColors:true})
const ground=()=>({xyz:[],rgb:[],index:[],groundUV:[]})
function build(f){
  const g=new Group(),n=urbanNature(),street=ground()
  f(n)
  n.finish(g,material,street)
  assert.ok(g.children.length<=1)
  return {mesh:g.children[0],street}
}
test('nature · all districts keep physical trunks, six crown silhouettes and bounded opaque batches',t=>{
  const trees=decor.filter(o=>o.kind==='tree'),trunks=solids.filter(b=>b.style==='treeTrunk')
  const palms=decor.filter(o=>o.kind==='campus'&&o.part==='palm')
  const baseline=trees.filter(o=>!o.planted)
  assert.equal(baseline.length,570+24)
  assert.ok(trees.length>=1200)
  assert.equal(decor.filter(o=>o.kind==='rides'&&o.id==='lantern').length,24)
  assert.equal(palms.length,58)
  for(const p of palms)assert.ok(solids.some(b=>b.x===p.x&&b.z===p.z&&b.h===p.h&&b.w===.48&&b.d===.48))
  assert.equal(trunks.length,trees.length)
  assert.equal(poles.length,57)
  assert.equal([...riversideTrees.values()].flat().length,39)
  const variants=new Map()
  let triangles=0,vertices=0,bytes=0,baselineBytes=0,baselineTriangles=0
  for(const [i,o] of trees.entries()){
    const {x,y,z,scale:s}=o
    const solid=trunks[i]
    assert.deepEqual([solid.x,solid.base,solid.z,solid.w,solid.h],[x,y,z,.32*s,2.5*s])
    const kind=treeKind(x,z)
    variants.set(kind,1+(variants.get(kind)||0))
    const {mesh}=build(n=>n.tree(o))
    const g=mesh.geometry,{position:p,normal,color}=g.attributes
    assert.equal(g.attributes.uv.count,p.count)
    assert.ok(g.attributes.uv.normalized)
    assert.equal(p.count,color.count)
    assert.equal(p.count,normal.count)
    assert.equal(mesh.material.transparent,false)
    assert.ok(normal.array.every(Number.isFinite)&&p.array.every(Number.isFinite))
    assert.ok(g.index.array.every(i=>i<p.count))
    const roads=regionRoads.filter(a=>x>=a.x1-a.w/2-9&&x<=a.x2+a.w/2+9&&z>=a.z1-a.w/2-9&&z<=a.z2+a.w/2+9)
    let stem=0,height=0
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i)
      assert.ok(!roads.some(r=>a>=r.x1-r.w/2&&a<=r.x2+r.w/2&&c>=r.z1-r.w/2&&c<=r.z2+r.w/2),[kind,x,z,a,c].join(' '))
      if(Math.abs(b-y-.65*s)<.0001&&Math.hypot(a-x,c-z)<.17*s)stem++
      height=Math.max(height,b-y)
    }
    assert.equal(stem,16)
    assert.ok(height>3.9*s&&height<7.4*s)
    triangles+=g.index.count/3
    vertices+=p.count
    const packed=g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)
    bytes+=packed
    if(!o.planted){baselineBytes+=packed;baselineTriangles+=g.index.count/3}
  }
  assert.equal(variants.size,6)
  // Keep the original 4.8 MB allowance and bound the extra packed trees individually.
  assert.ok(baselineBytes<4800000&&baselineTriangles<baseline.length*332)
  assert.ok(bytes-baselineBytes<(trees.length-baseline.length)*8700)
  const before=trees.length*(80*4+12*6)
  assert.ok(triangles<trees.length*332)
  t.diagnostic(JSON.stringify({trees:trees.length,variants:Object.fromEntries(variants),before,triangles,vertices,bytes}))
})
test('nature · slopes keep the road clear and reeds stay on dry land',t=>{
  let hillTriangles=0,bankTriangles=0,groves=0
  for(const chunk of sectorLayout())for(const r of chunk.roads){
    const {type,across,x,z,w,phase}=r
    const hill=type==='hill'&&across&&x>=656&&x<=926&&phase%2===0
    if(!hill&&type!=='bank')continue
    const {mesh,street}=build(n=>{
      if(!hill)return n.bank(r)
      for(const dir of [-1,1]){
        const shade=Math.sin(x*.19+z*1.3+dir)
        for(let i=0;i<3;i++)n.verge(x+i*1.27-1.3,z+dir*(8.6+i+shade),i,shade)
      }
    })
    const points=mesh?.geometry.attributes.position.array??street.xyz
    for(let i=0;i<points.length;i+=3){
      const a=points[i],b=points[i+1],c=points[i+2]
      assert.ok(Number.isFinite(a+b+c))
      if(hill){
        assert.ok(Math.abs(c-z)>w/2)
        assert.ok(b-terrain(a,c)<1)
      }else{
        assert.ok(a< -204)
        assert.ok(a-x>11.35,'outside the cycle path')
        assert.ok(!crossesRoad(a,c,0),'clear at crossings')
      }
    }
    if(hill){groves+=mesh.userData.groves;hillTriangles+=mesh.geometry.index.count/3}
    else bankTriangles+=street.index.length/3
  }
  assert.equal(groves,1620)
  assert.ok(bankTriangles>0&&bankTriangles+hillTriangles<groves*80)
  t.diagnostic(JSON.stringify({groves,before:groves*80,hillTriangles,bankTriangles}))
})
test('nature · coils use the existing pier deck margin outside all fourteen landing corridors',()=>{
  for(const [i,{x,z,west}] of marinas.entries()){
    const bank=west?1:-1,core=i<4
    const {mesh,street}=build(n=>{
      for(const d of [-1,1])n.mooring(core?-107.11:x+bank*1.29,z+(core?4.29:4.89)*d,bank,core)
    })
    assert.equal(mesh,undefined)
    assert.equal(street.groundUV.length*3,street.xyz.length*2)
    assert.equal(street.rgb.length,street.xyz.length)
    for(let j=0;j<street.xyz.length;j+=3){
      const u=street.xyz[j],y=street.xyz[j+1],v=street.xyz[j+2]
      assert.ok(Math.abs(v-z)>4&&Math.abs(v-z)<5.5)
      assert.ok(u> -107.5||u< -204)
      assert.ok(y>.01&&y<.075)
    }
  }
})

test('nature · packed bark, broad leaves and fronds are reproducible with cutout depth and no blended pass',()=>{
  const a=groveMaterial(),b=groveMaterial()
  assert.deepEqual(a.map.image.data,b.map.image.data)
  assert.equal(a.map.image.width,256)
  assert.equal(a.map.image.data.byteLength,262144)
  assert.ok(a.alphaTest>0&&a.depthWrite&&!a.transparent&&a.map.generateMipmaps)
  let foliage=0,needles=0
  for(let z=0;z<256;z++)for(let x=0;x<256;x++){
    const alpha=a.map.image.data[(z*256+x)*4+3]
    if(z<128)assert.equal(alpha,255)
    else if(alpha){if(x<128)foliage++;else needles++}
  }
  assert.ok(foliage>5000&&foliage<14000)
  assert.ok(needles>2500&&needles<12000)
  a.map.dispose();b.map.dispose();a.dispose();b.dispose()
})

test('nature · verges, meadow deposits and canopy tiers share one batch per planted sector',t=>{
  let clumps=0,patches=0,batches=0,triangles=0,street=0,bytes=0,compressed=0
  for(const cell of sectorLayout()){
    const hasTrees=cell.features.some(a=>a.kind==='tree')
    const g=new Group(),soil=ground(),n=urbanNature(hasTrees)
    for(const [x,z,w,d,tint] of cell.land)if(tint===0x456446||tint===0x57725a){
      const position=[x-w/2,0,z-d/2,x-w/2,0,z+d/2,x+w/2,0,z+d/2,x+w/2,0,z-d/2]
      const rgb=position.map(()=>1)
      n.meadow(x,z,w,d,tint,position,rgb)
      assert.ok(rgb.every(c=>Number.isFinite(c)&&c>0))
      if(new Set(rgb).size>4)patches++
      const single=build(q=>q.meadow(x,z,w,d,tint,position,rgb)).street
      if(!single.xyz.length)continue
      clumps++
      const roads=regionRoads.filter(r=>Math.abs(x-r.x1)<w+10+Math.abs(r.x2-r.x1)&&Math.abs(z-r.z1)<d+10+Math.abs(r.z2-r.z1))
      for(let i=0;i<single.xyz.length;i+=3){
        const X=single.xyz[i],Y=single.xyz[i+1],Z=single.xyz[i+2]
        assert.ok(!roads.some(r=>X>=r.x1-r.w/2&&X<=r.x2+r.w/2&&Z>=r.z1-r.w/2&&Z<=r.z2+r.w/2))
        assert.ok(Y-terrain(X,Z)<.85)
        assert.ok(X< -204||X> -107.5)
      }
    }
    for(const a of cell.features){
      if(a.kind==='tree')n.tree(a)
      if(a.kind==='treeBase')n.core(a)
      if(a.kind==='pier'||a.kind==='quayRope'){
        const bank=a.west?1:-1,core=a.kind==='quayRope'
        for(const d of [-1,1])n.mooring(core?-107.11:a.x+bank*1.29,a.z+d*(core?4.29:4.89),bank,core)
      }
    }
    for(const r of cell.roads){
      if(r.type==='bank')n.bank(r)
      if(r.type!=='hill'||!r.across||r.x<656||r.x>926||r.phase%2)continue
      for(const dir of [-1,1]){
        const shade=Math.sin(r.x*.19+r.z*1.3+dir)
        for(let i=0;i<3;i++)n.verge(r.x+i*1.27-1.3,r.z+dir*(8.6+i+shade),i,shade)
      }
    }
    n.finish(g,material,soil)
    street+=soil.index.length/3
    bytes+=soil.index.length*2+soil.xyz.length/3*44
    for(const {geometry:m} of g.children){
      batches++
      compressed+=m.index.array.byteLength+Object.values(m.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)
      triangles+=m.index.count/3
    }
  }
  t.diagnostic(JSON.stringify({patches,clumps,batches,triangles,street,bytes,compressed}))
  assert.ok(patches>4000&&clumps>400)
  const planted=new Set(decor.filter(o=>o.kind==='tree').map(o=>Math.floor(o.x/128)+128*Math.floor(o.z/128)))
  assert.equal(batches,planted.size)
  const added=decor.filter(a=>a.planted)
  const original=new Set(decor.filter(a=>a.kind==='tree'&&!a.planted).map(o=>Math.floor(o.x/128)+128*Math.floor(o.z/128)))
  const core=new Set(decor.filter(o=>o.kind==='tree'&&!o.outer).map(o=>Math.floor(o.x/128)+128*Math.floor(o.z/128)))
  // Preserve the core budget and cap additional planted sectors per square kilometre.
  assert.ok(original.size<=143&&core.size<=220&&batches-core.size<=12*35)
  assert.ok(triangles+street<320000+added.length*300)
})
