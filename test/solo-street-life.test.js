import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {itineraries} from '../street-life.js'
import {moveBody,traceWall} from '../public/rules.js'
import {crossesRoad,regionRoads} from '../public/world-regions.js'
import {ground} from '../public/map.js'
import {cityTime} from '../public/urban.js'
import {frogParts} from '../public/shape.js'
import {makeFrog} from '../public/frog.js'

const dt=1/30
function at(x,z,time=0){
  // Compare the same commuters in both weather windows. Eggs have no hands for umbrellas.
  const w=new World(()=>0,()=>.5),p=w.add('p','旅客')
  Object.assign(p,{x,z,y:ground(x,z)})
  w.time=time
  w.step(dt)
  const people=w.npcs.filter(a=>a._.trip&&Math.hypot(x-a.x,z-a.z)<55)
  return {p,w,people}
}
const tick=(w,frames)=>{for(let i=0;i<frames;i++)w.step(dt)}

test('街頭 · 所有勤務路線逐段檢查牆、樹、路燈與車道',t=>{
  let samples=0
  for(const {tag,path} of itineraries)for(const [i,a] of path.entries()){
    const b=path[(i+1)%path.length],n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.25)
    for(let j=0;j<=n;j++){
      const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n,y=ground(x,z)
      assert.ok(moveBody({x,y,z},0,0,.48,1.55),[tag,x,z].join())
      if(tag==='express'&&x>=-444&&x<=-442){
        assert.equal(y,0)
        assert.equal(traceWall({x,y:1.1,z},{x:0,y:1,z:0}),5.99)
        assert.ok(regionRoads.every(a=>a.type==='express'||x<a.x1-a.w/2-.48||x>a.x2+a.w/2+.48||
          z<a.z1-a.w/2-.48||z>a.z2+a.w/2+.48))
      }else assert.ok(!crossesRoad(x,z,.48),[tag,x,z].join())
      samples++
    }
  }
  t.diagnostic(JSON.stringify({routes:itineraries.length,samples}))
})

test('街頭 · 士林鏡頭前可見三處攤位、排隊依序交易、錯峰離隊和休市',()=>{
  const {p,w,people}=at(-512,-447)
  const seen=people.filter(a=>a.z>p.z&&Math.abs(a.x-p.x)<(a.z-p.z)*1.4&&
    traceWall({...p,y:1.54},{x:a.x-p.x,y:-.44,z:a.z-p.z})>=1)
  assert.ok(seen.filter(a=>a.role==='vendor').length>=3)
  assert.ok(seen.filter(a=>a.intent==='queue').length>=6)
  const vendors=seen.filter(a=>a.role==='vendor')
  const times=[]
  for(let i=0;i<400;i++){
    w.step(dt)
    for(const [j,s] of vendors.entries()){
      const buyers=s._.trip.site.people.slice(1)
      if(!times[j]&&buyers[0].carry)times[j]=w.time
      if(buyers[1].carry)assert.ok(buyers[0]._.trip.lap>0)
      assert.ok(buyers.every(a=>!a.carry||a.carry==='bag'||a.carry==='drink'))
    }
  }
  assert.equal(new Set(times).size,vendors.length)
  for(const n of vendors)assert.ok(n._.trip.site.people.slice(1).every(a=>a._.trip.lap>=1))
  const day=at(-512,-447,360)
  assert.ok(day.people.filter(a=>a.role==='vendor').every(a=>a.intent==='closed'))
  assert.ok(day.people.every(n=>!n.carry))
})

test('街頭 · 站前聊天會合、通勤穿過候車大廳，雨天撐傘及尖峰加快',()=>{
  const {w,people}=at(43,-485)
  assert.ok(people.some(n=>n.intent==='chat'))
  const walkers=people.filter(n=>n._.trip.site.route.work==='commute')
  assert.ok(walkers.some(n=>n.z> -508))
  tick(w,420)
  assert.ok(walkers.some(n=>n.z< -509&&n.x>39&&n.x<47))
  function pace(time){
    const {w,people}=at(43,-485,time)
    tick(w,55)
    const n=people.find(a=>a.form!=='egg'&&a._.trip.site.route.work==='commute')
    return {speed:n.speed,umbrella:n.umbrella}
  }
  assert.ok(cityTime(360).rush>.9)
  assert.ok(pace(360).speed>pace(0).speed)
  assert.ok(pace(57).umbrella)
})

test('街頭 · 貨運交班手提箱、河畔慢跑與休息、地區休眠與喚醒',()=>{
  for(const [x,z] of [[720,288],[-217,746]]){
    const {w,people}=at(x,z)
    tick(w,137)
    const load=people.find(n=>n.intent==='haul'&&n.carry==='bag')
    assert.ok(load&&load.speed>0)
    const model=makeFrog(load.role,load.variant,load.job)
    for(const d of [2,90]){
      model.userData.update(load,1,dt,d)
      assert.ok(frogParts(load).some(b=>b.part==='head'))
    }
    model.userData.dispose()
    assert.ok(people.some(n=>n.intent==='shift'))
  }
  const {w,p,people}=at(-245,216)
  assert.ok(people.some(n=>n.intent==='stretch'))
  tick(w,52)
  assert.ok(people.some(n=>n.action==='jog'&&n.speed>2))
  Object.assign(p,{x:0,z:0})
  tick(w,18)
  assert.ok(people.every(n=>n._.asleep))
  const positions=people.map(n=>[n.x,n.z])
  tick(w,16)
  assert.deepEqual(people.map(n=>[n.x,n.z]),positions)
  Object.assign(p,{x:-245,z:216})
  tick(w,18)
  assert.ok(people.every(a=>!a._.asleep))
  assert.equal(new Set(w.npcs.map(n=>n.id)).size,w.npcs.length)
})

test('街頭 · 攤主受傷避難、顧客不再領貨、死亡後回到同一職業',()=>{
  const {w,p,people}=at(-512,-447)
  const n=people.find(a=>a.role==='vendor')
  const {id,x,z}=n
  w.hurt(n,12,p,0,{cause:'shot'})
  assert.ok(n.hp>0&&n.hp<100)
  tick(w,52)
  assert.ok(n._.fear>0&&Math.hypot(n.x-x,n.z-z)>.25)
  assert.ok(n._.trip.site.people.every(a=>!a.carry))
  w.hurt(n,200,p,0,{cause:'shot'})
  assert.equal(n.hp,0)
  assert.equal(n.action,'dead')
  tick(w,340)
  assert.ok(n.hp>0&&n.id===id&&n.role==='vendor')
  assert.ok(w.snapshot().npcs.some(a=>a.id===id&&a.hp===n.hp&&!a._))
})

test('背街 · 南港和商港雙人面交、卸貨與接班均由實體奶蛙完成',()=>{
  for(const [x,z] of [[710,255],[-240,745]]){
    const {w,people}=at(x,z,57)
    const workers=people.filter(a=>a._.trip.site.route.work==='relay')
    assert.equal(workers.length,2)
    const events=new Set()
    for(let i=0;i<500;i++){
      w.step(dt)
      for(const a of workers){
        if(a.intent==='handoff')assert.ok(Math.hypot(workers[0].x-workers[1].x,workers[0].z-workers[1].z)<2.23)
        events.add(a.intent)
      }
    }
    for(const stage of ['load','haul','handoff','unload'])assert.ok(events.has(stage),stage)
    assert.ok(workers.every(a=>a._.trip.lap>=1))
  }
})

test('背街 · 旅客行李、山區鄰居聊天、河岸晨跑及分時休閒',()=>{
  const has=(x,z,t,work,act)=>{
    const {people,w}=at(x,z,t)
    tick(w,56)
    return people.some(n=>n._.trip.site.route.work===work&&n.intent===act)
  }
  assert.ok(has(940,923,0,'neighbours','chat'))
  assert.ok(has(351,721,0,'neighbours','chat'))
  assert.ok(has(-245,222,360,'riverside','jog'))
  assert.ok(has(-245,222,0,'riverside','riverside'))
  const {people}=at(323,-682,57)
  assert.ok(people.some(n=>n.intent==='shelter'&&n.carry==='bag'&&!n.umbrella))
  const beneath=at(-448,239,57).people.filter(n=>n._.trip.site.route.work==='shelter')
  assert.ok(beneath.length&&beneath.every(n=>n.intent==='shelter'&&!n.umbrella))
  assert.ok(at(415,-708,57).people.some(n=>n.carry==='bag'&&n.umbrella))
})
