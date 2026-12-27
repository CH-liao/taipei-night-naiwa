import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../sim.js'
import {booths,marketOpen,onDuty,boothAt} from '../public/market-sites.js'
import {cityTime} from '../public/urban.js'
import {sheltered,rainCovers} from '../public/weather.js'
import {traceActor,traceWall,useTarget,moveBody} from '../public/rules.js'

const tick=(w,k=1)=>{for(let j=0;j<k;j++)w.step(1/30)}
const room=()=>{
  const w=new World(()=>0),p=w.add('solo','試吃')
  w.time=86.5
  Object.assign(p,{x:-516,y:0,z:-440})
  tick(w)
  return {w,p}
}
const sample=booths.find(b=>b.id==='nStall-523_-440')
test('22:53 細雨 · 12 條街 24 排 · 逐攤服務、亮燈同步、櫃檯擋彈與棚下遮雨',t=>{
  const {w,p}=room(),ids=new Set()
  assert.deepEqual([cityTime(w.time).label,cityTime(w.time).weather],['22:53','細雨'])
  for(const b of booths){
    ids.add(b.id)
    const {owner,customer,z,front}=b
    Object.assign(p,customer,{hp:40,money:110,airborne:false})
    w.time=86.5
    // Enter each counter from a fresh sector wake boundary.
    w.regionalLife()
    // Use normal forward simulation for the room clock and serialise its real NPCs.
    tick(w)
    const n=w.find(b.id)
    assert.ok(n&&onDuty(b,n)&&!n._.asleep,b.id)
    assert.equal(n._.worksite.people[0],n)
    assert.equal(n.umbrella,undefined)
    assert.ok(Math.sin(n.yaw)*front>.99)
    assert.equal(boothAt(p),b)
    assert.ok(sheltered({...owner,y:1.5}))
    assert.ok(rainCovers(owner).some(r=>r.style==='stall'&&r.x===b.x&&r.z===b.z))
    const dir={x:-front,z:0,y:0},head={...customer,y:1.315}
    const hit=traceActor(head,dir,n)
    assert.ok(hit.dist<traceWall(head,dir),b.id)
    assert.equal(hit.part,'head')
    assert.ok(traceWall({...head,y:.45},dir)<1)
    assert.ok(!moveBody({x:b.counter.x,z,y:0},0,0,.34,1.8))
    const state={npcs:new Map(w.snapshot().npcs.map(a=>[a.id,a])),items:[],shops:new Map()}
    const target=useTarget(p,state)
    assert.ok(target.serving&&target.booth===b)
    p._.nextMeal=0
    w.act(p.id,'buy',b.id);w.act(p.id,'buy',b.id)
    assert.deepEqual([p.hp,p.money],[70,110-b.price])
  }
  assert.equal(ids.size,168)
  assert.equal(new Set(booths.map(b=>b.x+':'+Math.floor(b.z/96))).size,24)
  assert.equal(w.npcs.filter(n=>n._.worksite).length,168)
  assert.equal(new Set(w.npcs.map(n=>n.id)).size,w.npcs.length)
  t.diagnostic(JSON.stringify({rain:'22:53',counters:ids.size,orders:ids.size}))
})
test('當班、離崗、白天休息、受驚回來、免費試吃及交易邊界',()=>{
  const {w,p}=room(),b=sample,n=w.find(b.id)
  assert.deepEqual([1,2,15,16].map(marketOpen),[true,false,false,true])
  Object.assign(p,b.customer,{money:210,hp:100})
  w.act(p.id,'taste',b.id)
  assert.equal(p.money,210)
  tick(w,71)
  p.hp=20
  w.act(p.id,'buy','nStall-523_-432')
  for(const at of [{y:2.9},{x:b.x},{z:b.z+2.8},{y:.76},{x:b.x-2.88}]){
    Object.assign(p,b.customer,at)
    w.act(p.id,'buy',b.id)
  }
  Object.assign(p,b.customer)
  w.hurt(n,12,p,0,{cause:'shot'})
  tick(w,40)
  assert.equal(n.hp,88)
  assert.ok(!onDuty(b,n))
  w.act(p.id,'buy',b.id)
  tick(w,190)
  assert.ok(onDuty(b,n))
  w.time=480;tick(w)
  assert.equal(n.intent,'closed')
  w.act(p.id,'buy',b.id)
  assert.deepEqual([p.money,p.hp],[210,20])
  w.time=601;tick(w)
  assert.ok(onDuty(b,n))
  p.money=1
  w.act(p.id,'buy',b.id)
  assert.equal(p.hp,20)
  p.money=210
  w.act(p.id,'buy',b.id)
  assert.deepEqual([p.money,p.hp],[210-b.price,50])
  Object.assign(p,{x:0,z:40});tick(w,15)
  assert.ok(n._.asleep&&!w.snapshot().npcs.some(s=>s.id===n.id))
  Object.assign(p,b.customer);tick(w,15)
  assert.ok(n.hp===88&&w.find(b.id)===n&&onDuty(b,n))
})
test('單人持手槍跨檯射擊、死亡、工作點被占時延後復活及安全返崗',()=>{
  const {w,p}=room(),b=sample,n=w.find(b.id)
  Object.assign(p,b.customer,{yaw:-Math.PI/2,protect:0})
  w.act(p.id,'equip',2)
  w.input(p.id,{yaw:-Math.PI/2,pitch:-.09,fire:true,aim:true})
  tick(w)
  assert.equal(n.hp,0)
  assert.equal(n.action,'dead')
  assert.ok(!onDuty(b,n))
  assert.equal(p.inventory[2].ammo,11)
  Object.assign(p,b.owner)
  w.input(p.id,{fire:false,yaw:0})
  tick(w,305)
  assert.equal(n.hp,0)
  Object.assign(p,b.customer)
  tick(w,46)
  assert.ok(onDuty(b,n))
  assert.equal(n.hp,100)
  assert.equal(w.npcs.filter(a=>a.id===b.id).length,1)
})
