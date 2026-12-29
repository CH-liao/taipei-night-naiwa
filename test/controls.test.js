import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {command} from '../missions.js'
import {accounts} from '../profiles.js'
import {nearbyBays} from '../public/contracts.js'
import {remap,resolveKey,bindings,handle,keyHint,migrateKeys,keyVersion} from '../public/controls.js'
import {nearestCar,entrySeat,tach,repairCost,conditionPercent,vehicleStats} from '../public/rules.js'
import {deathNote} from '../public/feedback.js'
import {person} from '../public/people.js'
import {makeCar} from '../public/cars.js'

test('minor dents no longer show full chassis integrity with a nonzero repair bill',()=>{
  for(const [kind,spec] of Object.entries(vehicleStats)){
    const hp=spec.hp
    assert.equal(conditionPercent(hp,hp),100)
    assert.equal(conditionPercent(hp-1,hp),99)
    assert.equal(conditionPercent(.1,hp),1)
    assert.equal(conditionPercent(0,hp),0)
    assert.equal(repairCost({kind,hp:hp-1,x:0,z:0}),1)
  }
})

test('movement and interaction remaps swap both key directions, retaining the emergency shortcuts',()=>{
  const keys={}
  assert.ok(remap(keys,'KeyE','KeyW'))
  assert.equal(resolveKey(keys,'KeyW'),'KeyE')
  assert.equal(resolveKey(keys,'KeyE'),'KeyW')
  assert.ok(remap(keys,'KeyW','BracketLeft'))
  assert.equal(resolveKey(keys,'KeyE'),null)
  assert.equal(resolveKey(keys,'BracketLeft'),'KeyW')
  assert.equal(keyHint(keys,'E 拾取 · WASD · GT'), 'W 拾取 · [ A S D · GT')
  for(const key of ['Escape','Digit0','Digit9','__proto__'])assert.equal(remap(keys,'KeyQ',key),false)
  assert.equal(new Set(Object.keys(bindings).map(k=>keys[k]??k)).size,Object.keys(bindings).length)
})
test('v2 map/camera/summon mappings survive adding Tab and all eight quick slots',()=>{
  const old={KeyM:'KeyP',KeyP:'KeyM',KeyY:'KeyJ',KeyJ:'KeyY'}
  const keys=migrateKeys(old,2)
  assert.deepEqual(keys,old)
  assert.equal(keyVersion,4)
  for(const action of ['Tab',...Array.from({length:8},(_,i)=>'Digit'+(i+1))]){
    assert.ok(remap(keys,action,'KeyW'))
    assert.equal(resolveKey(keys,'KeyW'),action)
    assert.deepEqual(migrateKeys(keys,keyVersion),keys)
    assert.equal(new Set(Object.keys(bindings).map(k=>keys[k]??k)).size,Object.keys(bindings).length)
  }
  assert.equal(keyHint(keys,'8'),'W')
  assert.equal(keyHint(keys,'Tab 武器輪盤 · 彈藥 8 / 20'),'1 武器輪盤 · 彈藥 8 / 20')
})
test('unsafe saved modifiers cannot return, old actions retain safe user-selected keys',()=>{
  const keys=migrateKeys({ControlLeft:'KeyG',KeyG:'ControlLeft',AltLeft:'KeyB',KeyB:'AltLeft',KeyC:'KeyN',KeyN:'KeyC',KeyV:'KeyH',KeyH:'KeyV'},3)
  assert.deepEqual(migrateKeys(keys,4),keys)
  assert.equal(keyHint(keys,'C 下降　V 閃避　反引號 干擾　分號 扶正'),'G 下降　B 閃避　N 干擾　H 扶正')
  assert.equal(resolveKey(keys,'KeyC'),'KeyN')
  assert.equal(resolveKey(keys,'KeyV'),'KeyH')
  for(const modifier of ['AltLeft','AltRight','ControlLeft','ControlRight','MetaLeft','MetaRight']){
    assert.equal(remap(keys,'KeyW',modifier),false)
    assert.equal(resolveKey(keys,modifier),null)
  }
  assert.deepEqual(migrateKeys({KeyW:'ControlLeft',KeyA:'AltLeft'},4),{})
  assert.equal(remap(keys,'KeyW','ShiftRight'),true)
  assert.equal(resolveKey(keys,'ShiftLeft'),'KeyW')
  assert.equal(resolveKey(keys,'ShiftRight'),'KeyW')
})

test('player colors and headgear remain distinct even with identical names',()=>{
  const p={id:'p1',name:'同名',number:1,look:2},q={...p,number:2,look:18}
  assert.notEqual(handle(p),handle(q))
  // The coat is shared. Player colour and headgear live on the ear tag.
  const geom=a=>person(a).getObjectByName('ox-insignia').geometry
  assert.notEqual(geom(p),geom(q))
  assert.ok(geom(q).attributes.position.count>geom(p).attributes.position.count)
})
test('nearby locked private car does not steal the prompt or board request from a usable public car',()=>{
  const w=new World(),p=w.add('a','甲')
  Object.assign(p,{x:.29,z:30,y:0})
  const [left,right]=w.vehicles
  for(const [v,x] of [[left,-1.2],[right,1.8]])Object.assign(v,{kind:'sedan',x,y:0,z:30,speed:0,seats:[null,null]})
  left.owner='friend'
  assert.equal(nearestCar(p,w.vehicles,w.craft,w.players),right)
  assert.equal(entrySeat(p,left,w.players),-1)
  w.act(p.id,'enter')
  settleDoor(w,p)
  assert.equal(p.vehicle,right.id)
  assert.equal(right.seats[0],p.id)
})
test('driver-only ignition, park, horn cooldown, turn and hazard lights, repair quote and service',()=>{
  const w=new World(),p=w.add('a','甲'),q=w.add('b','乙')
  const v=w.vehicles.find(v=>v.kind==='apex'&&!v.seats[0])
  w.board(p,v,0);w.board(q,v,1)
  const press=(value,actor=p)=>w.act(actor.id,'vehicle',value)
  press('engine',q)
  assert.equal(v.ignition,true)
  press('engine');assert.equal(tach(v),'熄火')
  press('engine');press('park')
  for(let i=0;i<10;i++){w.input(p.id,{z:1});w.step(1/30)}
  assert.equal(v.speed,0);assert.equal(tach(v),'駐車')
  press('park')
  press('beam');assert.equal(v.beam,2)
  for(const key of [1,2,3]){press(key);assert.equal(v.blink,key)}
  press(3);assert.equal(v.blink,0)
  press('horn');press('horn')
  assert.equal(w.events.filter(e=>e.type==='horn'&&e.id===v.id).length,1)
  Object.assign(v,{punctures:1,pressure:[.04,1,1,1],lightsBroken:9})
  const price=repairCost(v),money=p.money
  assert.equal(price,59)
  assert.equal(repairCost({...v,x:16,z:-59.5}),45)
  w.act(p.id,'repair')
  assert.equal(p.money,money-price)
  assert.equal(repairCost(v),0)
  assert.equal(v.pressure[0],1)
  assert.ok(v.service)
  w.input(p.id,{z:1});w.step(1/30)
  assert.ok(v.speed>0)
  assert.match(tach(v),/rpm/)
})
test('garage style is owner-checked, billed once, rendered and restored across rooms',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const lease=await db.open('styles')
  const world=new World(),p=world.add('a','甲'),room={world}
  const change=style=>command(room,p.id,'style',{kind:'sport',style})
  change(47)
  assert.equal(p.money,1_000_000)
  p.garage=['sport']
  const v=world.callCar(p,'sport',nearbyBays(p))
  assert.ok(v)
  for(const s of [-1,1.2,48,'2',null,{}])change(s)
  assert.equal(p.money,1_000_000)
  const model=makeCar('sport')
  const wheel=model.getObjectByName('wheels'),base=wheel.geometry
  const body=model.getObjectByName('coachwork'),paint=body.material
  change(47);change(47)
  assert.equal(p.money,999_925)
  assert.equal(v.style,47)
  model.userData.update(v,1,1/60,10)
  assert.notEqual(body.material,paint)
  assert.notEqual(wheel.geometry,base)
  assert.ok(model.getObjectByName('touringWing').visible)
  model.userData.dispose()
  await lease.save(p,true)
  const next=await db.open('styles'),q=new World().add('b','乙')
  next.restore(q)
  assert.equal(q.money,999_925)
  assert.equal(q.styles.sport,47)
  await next.release()
})
test('robbery interrupts with the actual reason and percent, self and environmental deaths have explicit causes',()=>{
  for(const cause of ['店員受驚','玩家倒地','店員倒地','離開櫃檯']){
    const w=new World(),p=w.add('p','甲'),shop=w.shops.find(a=>a.id==='ximen'),clerk=w.find(shop.clerk)
    Object.assign(p,{x:shop.x,z:shop.z+1})
    shop.robber=p.id;shop.progress=.29
    if(cause==='店員受驚')clerk._.fear=2
    if(cause==='玩家倒地')p.hp=0
    if(cause==='店員倒地')clerk.hp=0
    if(cause==='離開櫃檯')p.z+=4
    w.shopStep(shop,1/30)
    assert.equal(shop.progress,0)
    assert.ok(w.events.some(e=>e.text?.includes(cause)&&e.text.includes('搶劫中斷')))
  }
  assert.match(deathNote({by:'p',id:'p',weapon:8},'甲'),/手榴彈.*自傷/)
  assert.match(deathNote({cause:'fall'},'乙'),/高處墜落/)
  assert.match(deathNote({by:'p',id:'q',weapon:2,source:'甲'},'乙'),/甲 擊倒了 乙 · 手槍/)
})
