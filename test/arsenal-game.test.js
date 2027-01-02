import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {weapons,isGun,isMelee,smokeBetween,dispersion,groups} from '../public/arsenal.js'
import {stepSeconds as dt} from '../public/sync.js'
import {throwPreview,throwCount,traceWall} from '../public/rules.js'
import {gunPreview} from '../public/gun-preview.js'
import {shotCue,surface,recoilMotion} from '../public/feedback.js'

function stage(k=19,d=12){
  const w=new World(),p=w.add('a','夜跑'),q=w.add('b','夜跑')
  w.npcs=[];w.vehicles=[];w.craft=[];w.shops=[];w.items=[]
  for(const [a,x] of [[p,-58],[q,-58+d]])Object.assign(a,{x,y:0,z:139,yaw:Math.PI/2,protect:0})
  w.actors=[p,q]
  const equip=id=>w.act(p.id,'equip',id)
  equip(k)
  const step=(n=1,opts={})=>{
    for(let i=0;i<n;i++){w.input('a',{aim:true,yaw:Math.PI/2,pitch:0,...opts});w.step(dt)}
  }
  return {w,p,q,equip,step,shots:()=>w.events.filter(e=>e.type==='shot'&&e.first)}
}

test('100 category switches, active sling, drop, death and return leave unrelated slots unchanged',()=>{
  const {w,p,equip}=stage(0)
  for(let i=0;i<100;i++){
    const k=(i*7)%24
    equip(k)
    assert.equal(p.weapon,k)
    assert.equal(p.slots[weapons[k].category],k)
    assert.ok(p.sling!==k&&p.holster!==k)
  }
  equip(10);equip(11);equip(16);equip(18)
  assert.deepEqual([p.holster,p.sling],[11,16])
  w.act('a','drop')
  assert.equal(p.slots[0],10)
  assert.equal(p.inventory[18],null)
  assert.equal(p.weapon,0)
  assert.ok(!w.events.some(e=>e.type==='shot'))
  assert.deepEqual(groups.flat().sort((a,b)=>a-b),weapons.map((_,i)=>i))
})

test('rotary uses the fractional 30 Hz remainder, reaches 36/s, gains 25% heat per 90 rounds and cools while stowed',()=>{
  const {w,p,step,shots,equip}=stage()
  p.protect=5
  p.heat=.75
  const held={fire:true,pitch:.38}
  step(13,held)
  assert.ok(p.spin>.9&&p.spin<1)
  assert.equal(shots().length,0)
  for(let i=1;i<=2;i++){
    step(30,held)
    assert.equal(shots().length,i*36)
    assert.equal(p.inventory[19].ammo,300-i*36)
  }
  step(15,held)
  assert.equal(shots().length,90)
  assert.equal(p.protect,0)
  assert.ok(p.overheat)
  assert.equal(w.events.filter(e=>e.type==='overheat').length,1)
  equip(2);equip(19)
  step(30,held)
  assert.equal(shots().length,90)
  assert.ok(p.overheat&&p.heat>.7)
  equip(0);step(70)
  assert.ok(!p.overheat&&p.heat<.25)
  equip(19);step(14,held)
  assert.equal(shots().length,91)
  assert.equal(p.dispatch,0)
})

test('rotary mobility and dispersion respond to real locomotion',()=>{
  const {p,step,equip}=stage()
  // Measure settled walking speed after the acceleration ramp.
  step(4,{x:1,aim:false})
  assert.ok(Math.abs(p.speed-3.15)<1e-6)
  step(4,{x:1,fire:true,aim:false})
  assert.ok(Math.abs(p.speed-1.8)<1e-6)
  equip(0);step(4,{x:1,aim:false})
  assert.equal(p.speed,4.5)
  for(let k=2;k<20;k++)if(isGun(k)){
    const idle=dispersion({},k,false)
    if(groups[5].includes(k)){
      assert.equal(idle,0)
      assert.equal(dispersion(p,k,false),0)
      assert.equal(dispersion({airborne:true},k,false),0)
    }else{
      assert.ok(dispersion(p,k,false)>idle)
      assert.ok(dispersion({crouch:true},k,false)<idle)
    }
    assert.equal(dispersion(p,k,true),0)
    assert.ok(recoilMotion(k,.04,false)>0)
  }
})

test('client rotary warmup, reservations and server confirmations cannot replay audio or consume local rounds',()=>{
  for(const fps of [15,24,60,120]){
    const {p}=stage(),gun=gunPreview()
    let seq=0,count=0,motors=0
    for(let i=0;i<fps*2;i++){
      const t=i*1000/fps
      gun.command({seq:++seq,fire:true})
      const cue=gun.preview(p,t)
      if(gun.startSpin())motors++
      if(!cue)continue
      assert.ok(t>=450)
      count++
      const ev={type:'shot',seq:count,weapon:19,trigger:1}
      assert.ok(gun.accept(ev)&&gun.confirm(ev,t+100))
      assert.ok(!gun.accept(ev))
      assert.equal(gun.reserved(19),0)
      assert.ok(shotCue(ev).kick>0)
    }
    assert.equal(motors,1)
    assert.equal(p.inventory[19].ammo,300)
    assert.ok(count>=Math.floor(1.45*Math.min(36,fps))&&count<=56)
  }
})

test('rocket sweeps an actual target, direct replaces blast, survives disconnect and does not reroll',()=>{
  const {w,p,q,step,shots}=stage(20)
  q.hp=350
  step(1,{fire:true})
  assert.equal(shots().length,1)
  assert.equal(p.inventory[20].ammo,0)
  assert.equal(p.reload,3.2/1.5)
  assert.equal(q.hp,350)
  w.disconnect(p.id)
  step(13)
  assert.equal(w.projectiles.length,0)
  assert.equal(q.hp,100)
  assert.equal(w.events.filter(e=>e.type==='hit'&&e.id===q.id&&e.blast===20).length,1)
  assert.equal(w.events.filter(e=>e.type==='boom'&&e.weapon===20).length,1)
})

test('rocket breech requires full reload, even after a quick weapon change',()=>{
  const {w,p,step,shots,equip}=stage(20)
  step(1,{fire:true,pitch:.4})
  equip(2);equip(20)
  assert.equal(p.reload,0)
  assert.equal(p.inventory[20].ammo,0)
  w.act('a','reload')
  step(63,{fire:true,pitch:.4})
  assert.equal(shots().length,1)
  assert.equal(p.inventory[20].reserve,12)
  step(1,{fire:true,pitch:.4})
  assert.equal(shots().length,2)
  assert.equal(p.inventory[20].reserve,11)
})

test('rocket splash hurts its user, respects spawn shield and cannot cross a solid facade',()=>{
  const {w,p,q,step}=stage(20,2.3)
  q.protect=5
  step(1,{fire:true});step(6)
  assert.ok(p.hp<100)
  assert.equal(q.hp,100)
  const {w:b,p:shooter,q:victim}=stage(20)
  const at={x:16,y:1.1,z:-16}
  const dir={x:0,y:0,z:-1}
  const limit=traceWall(at,dir)
  assert.ok(limit>0&&limit<6)
  Object.assign(victim,{x:16,y:0,z:at.z-limit-.8})
  const g={...at,id:'b',kind:'rocket',by:'a',weapon:20,fuse:2,_:{owner:shooter,dir}}
  for(let i=0;i<8&&b.projectileStep(g,dt);i++){}
  assert.equal(victim.hp,100)
  assert.equal(b.events.filter(e=>e.type==='boom').length,1)
})

test('launcher guide and sweep agree through ground bounces, with a single delayed detonation',()=>{
  const {w,p,step}=stage(21,62)
  const preview=throwPreview(p,w,{weapon:21,pitch:-.25,yaw:Math.PI/2})
  assert.ok(preview.bounces.length)
  step(1,{fire:true,pitch:-.25});step(50)
  assert.equal(w.projectiles.length,1)
  step(6)
  const blasts=w.events.filter(e=>e.type==='boom')
  assert.equal(blasts.length,1)
  assert.ok(Math.hypot(blasts[0].x-preview.end.x,blasts[0].z-preview.end.z)<.02)
  assert.equal(p.inventory[21].ammo,5)
})

test('smoke screens sights and lock but is not bulletproof, wears off after nine seconds',()=>{
  const {w,p,q,step}=stage(22,36)
  step(1,{fire:true,pitch:-.21});step(39)
  const g=w.projectiles[0]
  assert.equal(g.kind,'smoke')
  Object.assign(q,{x:g.x+5,z:g.z})
  step(22)
  const car={...q,id:'target',seats:[q.id]}
  q.vehicle=car.id
  assert.equal(w.canLock(p,car),false)
  q.vehicle=null
  assert.ok(smokeBetween(w.projectiles,p,q))
  assert.equal(w.trace(p,{x:p.x,y:1.4,z:p.z},{x:1,y:0,z:0},50).target,q)
  assert.equal(throwCount(p,22),29)
  step(252)
  q.vehicle=car.id
  assert.ok(w.canLock(p,car)&&!w.projectiles.length)
  q.vehicle=null
  assert.equal(w.canLock(p,q),false)
  assert.equal(q.hp,100)
  assert.equal(w.events.filter(e=>e.type==='smoke').length,1)
})

test('bottle ignites on contact, damage ticks stop after escape and do not count as shots',()=>{
  const {w,p,q,step}=stage(23,7)
  step(1,{fire:true,pitch:-.24});step(14)
  const g=w.projectiles[0]
  assert.equal(g.kind,'flame')
  const hp=q.hp
  assert.ok(hp>0&&hp<100)
  step(16)
  assert.ok(q.hp<hp)
  q.x+=12
  const final=q.hp
  step(155)
  assert.equal(q.hp,final)
  assert.equal(w.projectiles.length,0)
  assert.equal(w.events.filter(e=>e.type==='flame').length,1)
  const throws=w.events.filter(e=>e.type==='shot'&&e.id===p.id)
  assert.equal(throws.length,1)
  assert.equal(throws[0].weapon,23)
  assert.ok(throws[0].projectile)
  assert.equal(throws[0].seq,undefined)
})

test('all four melee weapons have contact-only feedback, water and timber have distinct surface cues',()=>{
  for(const k of [0,1,9,10]){
    const {q,step}=stage(k,1.29)
    assert.ok(isMelee(k))
    step(1,{fire:true,aim:false})
    assert.equal(q.hp,100)
    step(6,{aim:false})
    assert.ok(q.hp<100)
    assert.equal(shotCue({type:'shot',weapon:k,strike:'s'}),null)
  }
  const e={type:'shot',weapon:15,x:25,y:1,z:-10,tx:24,ty:.44,tz:-10.42}
  assert.equal(surface(e,new Map(),90),'wood')
  assert.equal(surface({...e,tx:-155,ty:-.52,tz:0},new Map(),300),'water')
})
