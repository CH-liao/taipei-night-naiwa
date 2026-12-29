import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { shotCue, strikePeak, swingAge } from '../public/feedback.js'
import { moveBody } from '../public/rules.js'

function fight() {
  const world = new World()
  const p = world.add('p', '甲'), q = world.add('q', '乙')
  q.x = p.x + 1.2
  q.protect = 0
  q.armor=q.helmet=p.armor=p.helmet=0
  return { world, p, q }
}

function advance(world, frames = 1) {
  for (let i = 0; i < frames; i++) world.step(1 / 30)
  return world.snapshot()
}

test('protection ends exactly after 90 ticks even when the attacker steps first',()=>{
  const world=new World(),p=world.add('p','甲'),q=world.add('q','乙')
  q.x=p.x+1.15
  advance(world,89)
  assert.ok(q.protect>0)
  advance(world)
  assert.equal(q.protect,0)
  world.input(p.id,{fire:true,yaw:Math.PI/2})
  const hit=advance(world,4).events.find(e=>e.type==='hit')
  assert.deepEqual([hit.part,hit.damage],['arm',12])
})

function checkContact(hit, events, weapon) {
  const shot = events.find(e => e.type === 'shot' && e.targetId === hit.id && e.id === hit.by)
  assert.equal(hit.weapon, weapon)
  assert.equal(shot.weapon, weapon)
  assert.deepEqual(hit.point, { x: shot.tx, y: shot.ty, z: shot.tz })
  assert.ok(Math.abs(hit.impact - Math.atan2(shot.tx - shot.x, shot.tz - shot.z)) < 1e-8)
}

test('pistol feedback separates absorbed damage and caps HP loss at remaining health', () => {
  const { world, p, q } = fight()
  q.hp = 36
  q.armor = 12
  world.input(q.id,{yaw:-Math.PI/2})
  advance(world)
  world.act(p.id, 'equip',2)
  world.input(p.id, { fire: true, aim: true, yaw: Math.PI / 2, pitch: -.3 })
  for (const [ticks, damage, absorbed, hp] of [[1, 26, 8, 10], [8, 10, 4, 0]]) {
    const { events } = advance(world, ticks)
    const hit = events.find(e => e.type === 'hit')
    assert.deepEqual([hit.damage, hit.absorbed, hit.hp], [damage, absorbed, hp])
    assert.deepEqual([hit.part,hit.vestLoss,hit.vestBroken,hit.helmetLoss],['chest',absorbed,!hp,0])
    assert.equal(hit.impact, q.impact)
    assert.equal(hit.guard, false)
    assert.equal(hit.counter, false)
    assert.ok(!('heavy' in hit))
    checkContact(hit, events, 2)
  }
  assert.equal(q.armor, 0)
  assert.equal(q.hp, 0)
})

test('a blocked off-axis blow and its counter report the actual ray direction', () => {
  const { world, p, q } = fight()
  world.input(q.id, { aim: true, yaw: -Math.PI / 2 })
  advance(world)
  world.input(p.id, { fire: true, yaw: Math.PI / 2 - .45 })
  const first = advance(world,4).events
  const guard = first.find(e => e.type === 'hit')
  checkContact(guard, first, 0)
  assert.deepEqual([guard.guard, guard.counter, guard.damage], [true, false, 3])
  assert.notEqual(guard.impact, p.yaw)
  world.input(p.id, {})
  world.input(q.id, { fire: true, yaw: -Math.PI / 2 })
  const next = advance(world,4).events
  const counter = next.find(e => e.type === 'hit')
  checkContact(counter, next, 0)
  assert.deepEqual([counter.guard, counter.counter, counter.damage], [false, true, 32])
})

test('delayed release of a held punch can start a fourth swing, three explicit taps never do',()=>{
  function replay(held){
    const {world,p,q}=fight()
    world.input(q.id,{yaw:-Math.PI/2})
    const down={fire:true,yaw:Math.PI/2}
    const up={fire:false,yaw:Math.PI/2}
    let release=Infinity
    const hits=[]
    for(let tick=0;tick<60;tick++){
      if(held){
        if(tick<release)world.input(p.id,down)
        else if(tick===release)world.input(p.id,up)
      }else if([0,17,34].includes(tick)){
        world.input(p.id,down)
        world.input(p.id,up)
      }
      for(const e of advance(world).events)if(e.type==='hit'&&e.id===q.id){
        hits.push([e.combo,e.hp])
        if(hits.length===3)release=tick+9 // 300 ms from third contact to release
      }
    }
    return hits
  }
  const taps=[[0,84],[1,68],[2,52]]
  assert.deepEqual(replay(true),[...taps,[0,36],[1,20],[2,4]])
  assert.deepEqual(replay(false),taps)
})

test('melee contact and public animation combo share the same zero-based index', () => {
  const { world, p } = fight()
  for (const [ticks, combo, damage] of [[3, 0, 12], [6, 1, 12], [3, 2, 16]]) {
    world.input(p.id, { fire: true, yaw: Math.PI / 2 })
    const { events, players } = advance(world, ticks)
    const hit = events.find(e => e.type === 'hit')
    assert.equal(players.find(a => a.id === p.id).combo, combo)
    assert.deepEqual([hit.combo, hit.damage, hit.heavy], [combo, damage, false])
  }
  world.input(p.id, {})
  advance(world, 27)
  assert.equal(p.combo, 0)
  world.give(p, 1)
  world.input(p.id, { heavy: true, yaw: Math.PI / 2 })
  const { events } = advance(world,6)
  const hit = events.find(e => e.type === 'hit')
  assert.deepEqual([hit.combo, hit.damage, hit.heavy], [0, 45, true])
  checkContact(hit, events, 1)
})

test('a shotgun volley has one hit using the first pellet that reached this actor', () => {
  const { world, p, q } = fight()
  world.give(p, 4)
  world.input(p.id, { fire: true, aim: true, yaw: Math.PI / 2, pitch: -.3 })
  const { events } = advance(world)
  const hits = events.filter(e => e.type === 'hit' && e.id === q.id)
  assert.equal(hits.length, 1)
  assert.deepEqual([hits[0].part,hits[0].damage],['arm',7*12])
  checkContact(hits[0], events, 4)
})

for (const [weapon,heavy] of [[0,false],[0,true],[1,false],[1,true]]) {
  test('strike peak, one swing and one contact ray · '+weapon+' · heavy '+heavy,()=>{
    const {world:w,p,q}=fight()
    if (weapon) w.give(p,weapon)
    const peak=strikePeak(weapon,heavy,0),frames=Math.round(peak*30)
    w.input(p.id,{yaw:Math.PI/2,fire:!heavy,heavy})
    const events=advance(w).events
    w.input(p.id,{})
    const swing=events.find(e=>e.type==='swing')
    assert.ok(swing.strike && shotCue(swing))
    assert.equal(swing.peak,peak)
    assert.equal(p.age,0)
    events.push(...advance(w,frames-1).events)
    assert.equal(q.hp,100)
    assert.ok(!events.some(e=>e.type==='shot'||e.type==='hit'))
    events.push(...advance(w).events)
    assert.ok(q.hp<100 && Math.abs(p.age-peak)<=1/60)
    assert.deepEqual(events.filter(e=>e.strike===swing.strike).map(e=>e.type),['swing','shot','hit'])
    assert.equal(events.map(e=>e.strike===swing.strike&&e.type!=='hit'&&shotCue(e)).filter(Boolean).length,1)
    assert.equal(events.find(e=>e.type==='shot').targetId,q.id)
    assert.ok(!advance(w,25).events.some(e=>e.strike===swing.strike))
  })
}

test('moving, guarding or dodging during wind-up changes the authoritative result, including reversed actor order',()=>{
  for(const first of [true,false])for(const reaction of ['run','dodge','guard','turn','nothing']){
    const w=new World(),players=[w.add('a','甲'),w.add('b','乙')]
    const [p,q]=first?players:players.reverse()
    Object.assign(p,{x:0,z:144})
    Object.assign(q,{x:0,z:145.71,armor:0,protect:0})
    w.input(p.id,{yaw:0,heavy:true})
    advance(w)
    w.input(p.id,{})
    const toward=reaction==='guard'
    w.input(q.id,{z:reaction==='run'?1:0,sprint:true,aim:toward||reaction==='turn',yaw:toward?Math.PI:0})
    if(reaction==='dodge')w.act(q.id,'dodge')
    const {events}=advance(w,5)
    const ray=events.find(e=>e.type==='shot')
    assert.ok(ray)
    const miss=reaction==='run'||reaction==='dodge'
    assert.equal(ray.targetId,miss?undefined:q.id)
    assert.equal(events.filter(e=>e.type==='hit').length,miss?0:1)
    assert.equal(q.hp,miss?100:toward?94:67)
  }
})

test('the store wall stops a close swing. Switching, stun, disconnect or death cancels pending contact',()=>{
  for(const cause of ['wall','switch','stun','disconnect','death','turn']){
    const {world:w,p,q}=fight()
    if(cause==='wall'){
      Object.assign(p,{x:12.4,z:-10.5})
      Object.assign(q,{x:12.4,z:-11.7})
      assert.ok(moveBody(p,0,0,.34)&&moveBody(q,0,0,.34))
    }
    w.input(p.id,{yaw:cause==='wall'?Math.PI:Math.PI/2,fire:true})
    advance(w)
    w.input(p.id,{})
    if(cause==='switch')w.act(p.id,'equip',2)
    if(cause==='death')w.hurt(p,100,q,0)
    if(cause==='stun')w.hurt(p,35,q,0,{weapon:1})
    if(cause==='disconnect')w.restore(w.disconnect(p.id))
    if(cause==='turn')w.input(p.id,{yaw:-Math.PI/2})
    const events=advance(w,6).events
    assert.equal(q.hp,100)
    assert.equal(events.filter(e=>e.type==='shot').length,cause==='wall'?1:0)
    if(cause==='wall')assert.ok(events.find(e=>e.type==='shot').tz>=-11.01)
  }
})

test('the same strike never rewinds at late contact for 0–360 ms simulated round-trip delay',()=>{
  for(const delay of [0,.033,.083,.15,.25,.36])for(const heavy of [false,true]){
    const swing={weapon:0,heavy,start:0,combo:0,strike:'m1'}
    const arrival=delay+Math.round(strikePeak(0,heavy,0)*30)/30
    let last=0
    for(let frame=0;frame<80;frame++){
      const t=frame/120
      if(t>=arrival)Object.assign(swing,{contact:arrival,hold:.055})
      const age=swingAge(swing,t)
      assert.ok(age>=last-1e-8)
      last=age
    }
    assert.ok(last>.26)
  }
})

for (const cause of ['blast', 'car']) test(cause + ' damage cannot inherit a held weapon or shot point', () => {
  const world = new World(), p = world.add('p', '甲')
  if (cause === 'blast') {
    world.give(p, 7)
    world.input(p.id, { fire: true, pitch: -1.3 })
  } else {
    const car = world.vehicles[0], ped = world.npcs.find(n => n.role === 'ped')
    Object.assign(car, { x: ped.x + 2.8, z: ped.z, yaw: -Math.PI / 2 })
    Object.assign(p, { x: car.x, z: car.z + 1.7 })
    world.act(p.id, 'enter')
    settleDoor(world,p)
    car.speed = 12
  }
  const { events } = advance(world, cause === 'blast' ? 47 : 1)
  const hit = events.find(e => e.type === 'hit' && e.by === p.id)
  assert.ok(hit.damage > 0 && Number.isFinite(hit.impact))
  for (const key of ['point', 'weapon', 'heavy']) assert.ok(!(key in hit))
})
