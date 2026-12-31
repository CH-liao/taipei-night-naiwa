import {testHull} from './facility-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {makeCar} from '../public/cars.js'
import {craftSpecs,fleetSpecs} from '../public/rules.js'
import {garage} from '../public/map.js'
import {detonation} from '../public/detonation.js'
import {Group} from 'three'
test('wreck geometry and seat eviction for every silhouette, isolated shared materials',()=>{
  for(const kind of Object.keys(fleetSpecs)){
    const w=new World(),p=w.add('solo','測試'),v=testHull(w,p,kind)
    w.board(p,v,0,true)
    const a=makeCar(kind),b=makeCar(kind),shell=m=>m.getObjectByName('coachwork')
    const before=shell(b).geometry
    w.dent(v,v.hp-1,null,null,'collision')
    assert.ok(v.hp&&!v.destroyed)
    w.dent(v,99999,null,null,'heavy')
    w.dent(v,99999,null,null,'heavy')
    assert.equal(w.events.filter(e=>e.wreck===v.id).length,1,kind)
    assert.equal(p.vehicle,null)
    assert.equal(v.hp,0)
    assert.equal(v.ignition,false)
    w.board(p,v,0,true)
    assert.equal(p.vehicle,null)
    a.userData.update(v,1,.016,12)
    assert.notEqual(shell(a).geometry,shell(b).geometry,kind)
    assert.equal(shell(b).geometry,before)
    assert.ok(Number.isFinite(shell(a).geometry.boundingSphere?.radius),kind)
    a.userData.dispose();b.userData.dispose()
  }
})
test('a private wreck is collected once, the garage keeps the title',()=>{
  const w=new World(),p=w.add('p','車主')
  Object.assign(p,{x:garage.x,z:garage.z+2,y:0})
  w.act(p.id,'order','sedan')
  const v=w.vehicles.find(v=>v.owner===p.id),cash=p.money
  assert.ok(v&&p.garage.includes('sedan'))
  w.dent(v,99999,null,null,'heavy')
  for(let i=0;i<550;i++)w.step(1/30)
  assert.ok(!w.vehicles.includes(v)&&p.garage.includes('sedan'))
  assert.equal(p.money,cash)
})
test('pooled particles are bounded, expire and clear when leaving the room',()=>{
  const scene=new Group(),world=new Group(),blank=new Map()
  scene.add(world)
  world.visible=false
  const fx=detonation(world,scene)
  const lights=[]
  scene.traverseVisible(m=>{if(m.isPointLight)lights.push(m)})
  assert.equal(lights.length,1)
  assert.equal(lights[0].intensity,0)
  world.visible=true
  for(let i=0;i<100;i++)fx.emit({x:0,y:.5,z:0,radius:6,metal:true})
  fx.update(.1,0,blank,blank,blank,false)
  assert.ok(fx.group.children.some(b=>b.count))
  for(let i=0;i<80;i++){
    fx.update(.1,i/10,blank,blank,blank,false)
    for(const b of fx.group.children)assert.ok(b.count<=b.instanceMatrix.count)
  }
  assert.ok(fx.group.children.every(b=>!b.count))
  fx.emit({x:0,y:0,z:0});fx.update(.01,0)
  assert.ok(fx.group.children.every(b=>!b.count))
})

test('airborne wrecks drop onto the runway, impact once and expire',()=>{
  const w=new World(),p=w.add('p','試飛'),v=w.act(p.id,'callCraft','heli')
  Object.assign(v,{x:330,y:45,z:-940,grounded:false})
  w.dent(v,99999,null,null,'heavy')
  for(let i=0;i<30;i++)w.step(1/30)
  assert.ok(v.y>30&&v.y<43&&!v.grounded)
  for(let i=0;i<100;i++)w.step(1/30)
  assert.equal(v.y,0)
  assert.ok(v.grounded)
  assert.equal(w.events.filter(e=>e.id===v.id&&e.type==='crash').length,1)
  assert.equal(w.events.filter(e=>e.wreck===v.id).length,1)
  for(let i=0;i<430;i++)w.step(1/30)
  assert.ok(!w.craft.includes(v))
})
