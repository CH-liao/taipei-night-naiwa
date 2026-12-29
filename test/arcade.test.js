import test from 'node:test'
import assert from 'node:assert/strict'
import {halls,cabinets} from '../public/arcade.js'
import {moveBody,traceWall} from '../public/rules.js'
import {World} from '../sim.js'
import {newRound,strike,advanceRound,arcadeRecord,settleArcade,playArcade} from '../public/arcade-games.js'

test('Both arcade doorways, currency booths, patrols and all 24 cabinet interaction positions have physical clearance',()=>{
  for(const [i,{x,z,cx,cz}] of halls.entries()){
    for(const dx of [-2,0,2]){
      const p={x:x+dx,z:z+5,y:0}
      for(let j=0;j<90;j++)assert.ok(moveBody(p,0,-.25,.45))
    }
    assert.ok(moveBody({x:cx+14,z:cz+13,y:0},0,0,.45))
    assert.equal(moveBody({x:cx+14,z:cz+10.65,y:0},0,0,.45),false)
    for(const u of [-15,15]){
      for(let j=-4;j<=7;j+=.25)assert.ok(moveBody({x:cx+u,z:cz+j,y:0},0,0,.45))
    }
    for(const v of [-4,7]){
      for(let j=-15;j<=15;j+=.25)assert.ok(moveBody({x:cx+j,z:cz+v,y:0},0,0,.45))
    }
    const machines=cabinets.filter(c=>c.hall===i)
    assert.equal(machines.length,12)
    assert.deepEqual(new Set(machines.map(c=>c.game)),new Set([0,1,2]))
    for(const a of machines){
      assert.ok(moveBody({...a},0,0,.45))
      assert.equal(moveBody({...a},0,-.66,.4),false)
      assert.ok(Math.abs(traceWall({...a,y:1.44},{x:0,y:0,z:-1})-.85)<.01)
    }
  }
})

test('Use and leave every machine in a single-player room without changing inventory or accepting damage while playing',()=>{
  const w=new World(),p=w.add('p','玩家')
  p.protect=0
  const money=p.money,inventory=structuredClone(p.inventory)
  w.act(p.id,'use')
  assert.ok(!p.arcade)
  for(const a of cabinets){
    Object.assign(p,{x:a.x,y:0,z:a.z})
    w.act(p.id,'use')
    assert.equal(p.arcade,a.game+1)
    w.hurt(p,999,null,0)
    assert.equal(p.hp,100)
    w.act(p.id,'leaveArcade')
    assert.ok(!p.arcade)
  }
  assert.equal(p.money,money)
  assert.deepEqual(p.inventory,inventory)
  w.hurt(p,999,null,0)
  assert.equal(p.hp,0)
})

test('Shooting range counts doubled headshots, streak multipliers, misses and the 30 s buzzer',()=>{
  const g=newRound(0,()=>.5)
  for(let i=0;i<5;i++){
    const t=g.targets.at(-1)
    strike(g,t.x,t.y-36)
    assert.ok(t.ready>g.time)
    advanceRound(g,.64)
  }
  assert.equal(g.score,1200)
  assert.equal(g.longest,5)
  strike(g,0,0)
  assert.equal(g.combo,0)
  const b=g.targets.at(-1)
  strike(g,b.x,b.y+14)
  assert.equal(g.score,1300)
  advanceRound(g,26.81)
  assert.equal(g.done,true)
  strike(g,g.targets[0].x,g.targets[0].y-36)
  assert.equal(g.score,1300)
})

test('Reflex input uses either the highlighted physical pad or its assigned key. Streaks shorten the deadline',()=>{
  const g=newRound(1,()=>.5)
  assert.equal(g.tile,4)
  const slow=g.interval
  strike(g,480,309)
  const next=g.tile
  assert.notEqual(next,4)
  strike(g,0,0,next)
  assert.equal(g.combo,2)
  assert.ok(g.interval<slow)
  advanceRound(g,g.interval+.01)
  assert.equal(g.combo,0)
  advanceRound(g,30)
  assert.equal(g.done,true)
})

test('A centred claw can deliver every golden prize. An off-centre one drops under gravity',()=>{
  for(const seed of [0,.45,.99]){
    const g=newRound(2,()=>seed)
    const prize=g.toys.find(t=>t.gold)
    g.claw.goal=prize.x
    advanceRound(g,.23)
    assert.ok(Math.abs(g.claw.angle)>.03)
    advanceRound(g,4)
    strike(g)
    advanceRound(g,7)
    assert.ok(prize.won&&g.golden)
    assert.equal(g.score,5000)
    for(let i=0;i<2;i++){strike(g);advanceRound(g,7)}
    assert.ok(g.done)
  }
  const g=newRound(2,()=>.5)
  const t=g.toys[2]
  g.claw.goal=t.x+26
  advanceRound(g,5)
  strike(g)
  let slipped=false
  for(let i=0;i<900;i++){
    advanceRound(g,1/120)
    if(t.fall==='loose'&&t.vy>0)slipped=true
  }
  assert.ok(slipped)
  assert.equal(g.score,0)
  assert.equal(t.y,434)
})

test('Cabinet credits stay in their own anonymous local record. Aborting and replaying cannot duplicate an award',()=>{
  const data=new Map(),store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
  const g=newRound(2)
  g.score=5000;g.golden=true
  assert.equal(settleArcade(g,store),undefined)
  assert.equal(data.size,0)
  g.done=true
  const first=settleArcade(g,store)
  assert.equal(first.reward,150)
  assert.equal(settleArcade(g,store),first)
  assert.deepEqual(arcadeRecord(store),{coins:150,best:[0,0,5000]})
  const next=newRound(2)
  next.done=true;next.score=750
  settleArcade(next,store)
  assert.deepEqual(arcadeRecord(store),{coins:157,best:[0,0,5000]})
  assert.deepEqual([...data.keys()],['nightline-arcade-v1'])
})

test('Every cabinet releases its frame loop, keyboard capture and DOM on Escape or external cleanup',t=>{
  const root=new EventTarget()
  root.devicePixelRatio=1.5
  const view=new Proxy({},{get:(o,p)=>p==='createLinearGradient'?()=>({addColorStop(){}}):o[p]??(()=>{})})
  let overlay,frame,exits=0
  const element=()=>Object.assign(new EventTarget(),{
    style:{},append(){},remove(){overlay=null},setAttribute(){},focus(){},getContext:()=>view
  })
  const doc={createElement:element,body:{append:o=>overlay=o}}
  const globals={window:root,document:doc,requestAnimationFrame:f=>frame=f,cancelAnimationFrame:()=>{frame=null}}
  for(const [key,value] of Object.entries(globals)){
    const prior=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>prior?Object.defineProperty(globalThis,key,prior):delete globalThis[key])
  }
  function key(code){
    root.dispatchEvent(Object.assign(new Event('keydown'),{code}))
  }
  for(let k=0;k<3;k++){
    const stop=playArcade(k,()=>exits++)
    key('Enter')
    frame(performance.now()+30)
    key('Escape');key('Escape')
    stop()
    assert.equal(exits,k+1)
    assert.ok(!overlay&&!frame)
  }
  playArcade(1,()=>exits++)()
  assert.ok(!overlay&&!frame)
  assert.equal(exits,3)
})
