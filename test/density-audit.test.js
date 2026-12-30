import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {districtLightMap} from '../public/district-light.js'
import {metrics} from '../tools/density-report.js'
import {decor,solids,blocks} from '../public/world-regions.js'
import {nearbyWalls} from '../public/map.js'
import {techHalls,techPOIs,techNames,promenades} from '../public/tech-campus.js'
import {drawCampus} from '../public/campus-art.js'
import {drawStreet} from '../public/street-detail-art.js'
import {campusWalks,campusLabels} from '../public/campus.js'
import {sectorLayout} from '../public/world-sectors.js'
import {createSigns} from '../public/sign-sheet.js'
import {verticalLabels} from '../public/plaza-sites.js'

test('DENSE 01–07 · district and furniture thresholds by physical location',t=>{
  for(const [name,baseline,value,target] of metrics){
    assert.ok(target?value>=target:value===0,name+' '+value+' / '+target)
    t.diagnostic(name+' '+baseline+' → '+value)
  }
  for(const zone of ['ntu','ntust','park','station','beiping','arena','office','cinema']){
    for(const part of ['station','shelter'])assert.ok(decor.some(a=>a.zone===zone&&a.kind==='street'&&a.part===part),zone+' '+part)
  }
  assert.equal(decor.filter(a=>a.zone==='ntust'&&a.part==='station').length,2)
  for(const o of decor.filter(a=>a.part==='skywalk'))assert.ok(o.backing.base>=6.2)
  for(const o of decor.filter(a=>a.kind==='parkIndustry'&&a.part==='pipe'))assert.ok(o.b.base>=7.2)
})

test('Taiwan Tech · signed buildings, courts, student activities and physical sites',()=>{
  const inTech=p=>p.x>=-96&&p.x<=288&&p.z>=624&&p.z<=840
  assert.ok(!blocks.some(p=>inTech(p)&&p.style==='home'))
  assert.ok(![...campusLabels,...decor.map(a=>a.label)].some(n=>n?.includes('未來實驗工廠')))
  const campus=decor.filter(o=>inTech(o)&&o.kind==='campus')
  assert.ok(!campus.some(o=>o.part==='drum'))
  assert.deepEqual(new Set(techHalls.map(p=>p.id)),new Set(
    'ib rb tr ia ad lib au t1 t2 t3 t4 e1 e2 ee ma btc s third gym guest guest1 d1 d2 d3'.split(' ')))
  const labels=new Map(),noop=()=>{}
  for(const o of campus){
    drawCampus(o,{box:noop,round:noop,detail:noop,light:noop,quad:noop,tri:noop,arc:noop,beam:noop,
      brace:noop,moving:noop,incline:noop,bays:{panel:noop,glass:noop},panel(x,y,z,w,h,name){
        labels.set(name,o)
      }})
  }
  for(const [id,name] of Object.entries(techNames)){
    const obj=labels.get(name)
    assert.ok(obj,name)
    assert.ok(obj.b&&nearbyWalls(obj.b.x,obj.b.z).includes(obj.b),name)
    if(!['ai','cs'].includes(id))assert.ok(techPOIs.some(a=>a.id===id),name)
  }
  for(const b of techHalls){
    const a=labels.get(b.label)
    assert.equal(a.id,b.id)
    assert.ok(blocks.includes(a.b)&&a.b.base===0)
  }
  const people=campusWalks.filter(a=>a.tag==='ntust')
  for(const [x,z,job] of [[10,648,'student'],[149,728,'student'],[153,729,'student'],[212,701,'student'],
    [-54,787,'researcher'],[253,633,'researcher']]){
    assert.ok(people.some(p=>p.job===job&&p.walk.some(q=>Math.hypot(q.x-x,q.z-z)<11)))
  }
  assert.ok(people.filter(p=>p.action==='jog').length>=2)
})

test('Street props and tree trunks · actual wall index, sector membership and rendered bikes',()=>{
  const sectors=sectorLayout()
  const features=new Set(sectors.flatMap(c=>c.features)),boxes=new Set(sectors.flatMap(c=>c.boxes))
  const frames=new Set()
  for(const a of decor){
    if(!['street','plaza','parkIndustry','campus'].includes(a.kind)&&!a.planted)continue
    assert.ok(features.has(a))
    if(a.part==='crossing')continue // Here a and b are the numeric ramp heights.
    for(const b of a.bodies??[a.b??a.backing]){
      if(!b)continue
      assert.ok(boxes.has(b)&&nearbyWalls(b.x,b.z).includes(b))
    }
    if(a.kind!=='street')continue
    let shapes=0,braces=0
    function emit(x,y,z,w,h,d,color){
      assert.ok([x,y,z,w,h,d,color].every(Number.isFinite)&&Math.min(w,h,d)>0,a.part)
      shapes++
    }
    drawStreet(a,{box:emit,detail:emit,light:emit,bays:{glass:emit},trackBox(...args){emit(...args);braces++},
      panel(){},quad(){}})
    assert.ok(shapes>2)
    if(a.bikes){
      const bikes=a.bodies.filter(b=>b.h===1.18)
      assert.equal(bikes.length,a.bikes)
      assert.equal(braces,bikes.length*26)
      for(const b of bikes)frames.add(b.x+','+b.z)
    }
  }
  assert.ok(frames.size>=50+40+18*6)
  assert.equal(solids.filter(b=>b.style==='treeTrunk').length,decor.filter(a=>a.kind==='tree').length)
})

test('Trees, racks and sidewalk furniture keep the whole paved campus promenade open',()=>{
  const low=solids.filter(a=>(a.style==='streetDetail'||a.style==='treeTrunk')&&a.base<2.2)
  for(const [x,z,w,d] of promenades){
    const obstruction=low.find(a=>Math.abs(a.x-x)*2<a.w+w&&Math.abs(a.z-z)*2<a.d+d)
    assert.ok(!obstruction,'promenade '+x+', '+z+' blocked by '+obstruction?.style)
  }
})

test('One sign atlas · no portrait overlaps, no unregistered campus panels',t=>{
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const {texture,signs}=createSigns(decor.filter(o=>o.label).map(o=>o.label))
  for(const key of [...campusLabels,...verticalLabels])assert.ok(signs.has(key),key)
  const used=[]
  for(const [name,[x,y,w,h]] of signs){
    assert.ok(x>0&&y>0&&x+w<1&&y+h<1,name)
    assert.ok(!used.some(b=>x<b.x+b.w&&x+w>b.x&&y<b.y+b.h&&y+h>b.y),name)
    used.push({x,y,w,h})
  }
  texture.dispose()
})

test('Distant and close street surfaces share one bounded contact, shadow and spill mask',()=>{
  const map=districtLightMap([{x:0,z:0,w:4,d:4,h:15,base:0,style:'campus'}],[
    {kind:'tree',x:23,z:47,scale:1},{kind:'street',part:'lamp',x:15,z:16},
    {kind:'street',part:'vending',x:42,z:0}])
  const {width,height,data}=map.image
  assert.equal(width,height)
  assert.ok(data.byteLength<=16*1024*1024)
  const read=(x,z,c)=>data[((z+height/2)*width+x+width/2)*4+c]
  assert.ok(read(0,0,0)>read(-4,-4,0))
  assert.ok(read(-7,-6,1)>read(7,6,1))
  assert.ok(read(23,47,0)>0&&read(20,45,1)>0)
  assert.ok(read(15,16,2)>0&&read(42,0,3)>0)
  map.dispose()
})

test('Library furniture, park landscaping and street planting reach the interior sites',()=>{
  const bench=(x,z,part)=>decor.some(o=>o.kind==='street'&&o.part===part&&o.x===x&&o.z===z)
  assert.ok(bench(188,494,'rest')&&bench(188,538,'rest')&&bench(200,498,'board'))
  const trees=decor.filter(o=>o.kind==='tree'&&o.planted)
  assert.ok(trees.filter(o=>o.x>=0&&o.x<=168&&o.z>=-933&&o.z<=-796).length>=16)
  assert.ok(trees.filter(o=>o.x>=96&&o.x<=288&&Math.abs(o.z+480)<20).length>=12)
})

test('High quality, view distance, three point lights and the 1.5 ms sector budget remain intact',t=>{
  const root=new URL('../public/',import.meta.url),read=f=>readFileSync(new URL(f,root),'utf8')
  const lights=readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.js'))
    .flatMap(file=>[...read(file).matchAll(/new\s+(?:\w+\.)?PointLight\s*\(/g)].map(()=>file))
  assert.deepEqual(lights.sort(),['city.js','city.js','detonation.js'])
  assert.match(read('view.js'),/high:\s*1\.5\b/)
  const source=read('world-sectors.js')
  assert.match(source,/performance\.now\(\)-start>=1\.5\)break/)
  assert.match(source,/group\.traverse\(freezeTransform\)/)
  assert.match(source,/const distance=max\(v\?\.kind==='salvo'\?435:330,330\+max\(0,y-45\)\*1\.76\)/)
  t.diagnostic('DPR 1.5 · PointLight '+lights.length+' · sector 1.5 ms')
})
