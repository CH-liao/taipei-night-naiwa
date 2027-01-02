import test from 'node:test'
import assert from 'node:assert/strict'
import {roadSpecs} from '../public/rules.js'
import {drive,resetDrive,blockedByWall} from '../public/driving.js'
import {roadConditions} from '../public/road-step.js'
import {decor} from '../public/world-regions.js'
import {siteMap,sites,stopAt} from '../public/exploration.js'
import {inBounds} from '../public/world-coast.js'
import {walkingFinish} from '../public/foot-surfaces.js'
import {plantedApproach} from '../public/urban-nature.js'
import {roomBays} from '../public/venue-fixtures.js'
import {Group,MeshBasicMaterial} from 'three'
import {blocks} from '../public/world-regions.js'
import {districtBays} from '../public/district-bays.js'

test('District lettering has an unobstructed face after all trim is fitted',()=>{
  const blocked=[],shared={facades:new MeshBasicMaterial()},noop=()=>{}
  let total=0
  for(const b of blocks){
   const group=new Group(),boxes=[],put=(...v)=>boxes.push(v)
   const k=districtBays({group,shared,box:put,detail:put,light:put,brace:noop,quad:noop,sign:noop})
   k.draw(b)
   for(const s of group.userData.lettering??[]){
     total++
     const hit=boxes.find(([x,y,z,w,h,d])=>{
       const run=(x-s.x)*s.dx+(z-s.z)*s.dz+(Math.abs(s.dx)>.5?w:d)*.5
       const width=Math.abs(s.dx)>.5?d:w
       return run>.004&&Math.abs((x-s.x)*s.dz-(z-s.z)*s.dx)<width*.5+s.w*.43&&Math.abs(y-s.y)<h*.5+s.h*.36
     })
     if(hit)blocked.push([b.style,s.art.key,s.x,s.y,s.z,hit])
   }
  }

  assert.equal(total,blocks.length)
  assert.deepEqual(blocked,[])
})

test('Indoor directory is navigable and contains all lift sites without revealing a locked base',async t=>{
  const old=globalThis.Path2D
  globalThis.Path2D=class{rect(){}}
  t.after(()=>{if(old)globalThis.Path2D=old;else delete globalThis.Path2D})
  const {entrances}=await import('../public/atlas.js')
  const doors=entrances({})
  assert.equal(new Set(doors.map(a=>a.name)).size,doors.length)
  for(const d of doors)assert.ok(inBounds(d)&&d.indoor&&d.use.includes('室內'),d.name)
  for(const q of siteMap)assert.ok(doors.some(d=>d.x===q.x&&d.z===q.z&&q.name===d.name),q.name)
  const east=doors.find(d=>d.name==='北嶺東側機庫')
  assert.equal(stopAt({...east,hp:100,y:0}).entrance,true)
  assert.equal(entrances({abyss:true}).length,doors.length+1)
  assert.ok(!doors.some(q=>q.name.includes('ABYSS')))
})

test('Surface finish follows the two drawn triangles and retires with its sector',()=>{
  const g={userData:{}},floor=walkingFinish()
  floor.add(g,-8,-8,6,6,0,.14,.25,.08)
  floor.add(g,-8,-8,6,6,5)
  assert.equal(floor.lift(-8,0,-8),.125)
  assert.equal(floor.lift(-8,0,-5),.195)
  assert.equal(floor.lift(-8,0,-11),.04)
  assert.equal(floor.lift(-2,0,-8),0)
  floor.remove(g)
  assert.equal(floor.lift(-8,0,-8),0)
})

test('Garden approach is clear of meadow tufts and a GT1 cannot park inside the hedges',()=>{
  const gardens=decor.filter(a=>a.kind==='frontier'&&a.part==='garden')
  assert.ok(gardens.length)
  for(const g of gardens){
    assert.ok(plantedApproach(g.x,g.z+g.d/2+5))
    for(const bed of g.beds){
      const car={...bed,kind:'gt1',yaw:0,_:{}}
      assert.ok(blockedByWall(car,roadSpecs.gt1),g.x+' / '+g.z)
    }
  }
})

test('All room partitions match their physical layout and leave the lift clear',()=>{
  for(const s of sites)for(const [i,f] of s.floors.entries()){
    const draw=[],hit=[],ignore=()=>{}
    roomBays(s,i,f.y,(...v)=>draw.push(v),ignore,ignore)
    roomBays(s,i,f.y,(...v)=>hit.push(v))
    assert.deepEqual(hit,draw)
    for(const [x,,z,w,,d] of hit)assert.ok(Math.abs(x-s.landing.x)>w/2+2.5||Math.abs(z-s.landing.z)>d/2+2.5,s.id)
  }
})

test('Service and hand brake stop the fleet without reversing or spinning on straight dry and wet approaches',()=>{
  for(const [kind,s] of Object.entries(roadSpecs))for(const rain of [0,1])for(const brake of [false,true]){
    const v={x:0,y:0,z:0,yaw:0,hp:s.hp,kind,_:{}}
    resetDrive(v)
    v.speed=Math.min(s.speed,200/3.6)
    let distance=0
    for(let j=0;j<600&&v.speed>.001;j++){
      const before=v.speed
      roadConditions(v,rain)
      drive(v,{brake,z:brake?0:-1},1/60)
      distance+=(before+v.speed)/120
      assert.ok(v.speed<=before+.001&&v.speed>=-.001,kind)
    }
    assert.ok(v.speed<=.001&&Math.abs(v.yaw)<(rain?.04:.001),kind)
    if(kind==='gt1'&&!rain)assert.ok(distance<(brake?68:65),kind)
  }
})
