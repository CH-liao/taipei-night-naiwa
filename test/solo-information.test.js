import test from 'node:test'
import assert from 'node:assert/strict'
import {displays,vendorKit,cityDisplays,sectorDisplays,foodSteam} from '../public/city-services.js'
import {solids} from '../public/world-regions.js'
import {Group} from 'three'

test('platform boards and dock warnings follow room clock, weather and local traffic',()=>{
  const initial=displays(0),later=displays(60),midnight=displays(120)
  assert.equal(initial.length,12)
  assert.notEqual(later[0],initial[0])
  assert.match(later[6],/濕滑/)
  assert.match(later[7],/雨天/)
  assert.match(midnight[1],/停駛/)
  assert.match(initial[2],/A8.*參觀/)
  const fleet=[{x:432,z:672,y:0},{x:720,z:-240,y:-4.2},{x:721,z:-240,y:-4.2}]
  const air=[{x:455,z:-713,y:51},{x:420,z:-689,y:0}]
  const active=displays(0,fleet,air)
  assert.match(active[3],/1 架/)
  assert.match(active[4],/11 位/)
  assert.match(active[5],/12 位/)
  assert.match(displays(0,Array(6).fill({x:-448,z:0,y:8}))[7],/車流密集/)
})

test('all market lanes keep separate menus, variable canopies and a clear aisle',()=>{
  const stalls=solids.filter(b=>b.style==='stall'),kits=stalls.map(({x,z})=>vendorKit(x,z))
  assert.equal(kits.length,168)
  assert.equal(new Set(kits.map(k=>k.menu)).size,8)
  assert.equal(new Set(kits.map(k=>k.roof)).size,4)
  for(const [i,{x,z}] of stalls.entries()){
    const k=kits[i],j=stalls.findIndex(b=>b.x===x+k.front*22&&b.z===z)
    assert.ok(j>=0)
    assert.notEqual(k.menu,kits[j].menu)
    assert.ok(k.depth>=5.5&&k.depth<7&&k.height>=2.7)
    assert.deepEqual(vendorKit(x,z),k)
  }
})
test('one board batch across sector reloads, no uploads for an unchanged clock, bounded local steam',t=>{
  const prev=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  t.after(()=>{if(prev)globalThis.document=prev;else delete globalThis.document})
  const services=cityDisplays(),root=new Group(),map=services.mesh.material.map
  const version=map.version
  services.update(8);assert.equal(version,map.version)
  services.update(61);assert.equal(map.version,version)
  const sector=sectorDisplays(root,{services},()=>{},()=>{})
  sector.board(1,3,2,5,11,-1);sector.board(7,4,4,9.7,0,1,.76);sector.finish();services.flush()
  const geo=services.mesh.geometry,uv=geo.attributes.uv,verts=geo.attributes.position
  assert.equal(geo.drawRange.count,6*(14+18))
  assert.ok(verts.getZ(14*6+8*6)>verts.getZ(14*6)+.73)
  const start=uv.version
  services.update(120)
  assert.ok(uv.version>start)
  assert.equal(map.version,version)
  services.update(121);assert.equal(uv.version,start+1)
  for(let time=0;time<720;time+=.5){
    for(const [i,text] of displays(time).entries()){
      assert.deepEqual(services.missing(text),[])
      assert.ok(text.replace(/ +/g,' ').length<=[18,13,13,16,13,13,13,11,16,14,15,14][i])
    }
  }
  services.remove(root);services.flush();assert.equal(services.mesh.geometry.drawRange.count,0)
  const steam=foodSteam(root)
  steam.update({x:-512,z:-440,y:1},2)
  assert.ok(root.children[0].visible)
  steam.update({x:40,z:-495,y:2},3)
  assert.ok(!root.children[0].visible)
})
