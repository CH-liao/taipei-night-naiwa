import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../sim.js'
import {itineraries} from '../street-life.js'
import {ground} from '../public/map.js'
import {crossesRoad} from '../public/world-regions.js'
import {moveBody,traceActor} from '../public/rules.js'
import {makeFrog} from '../public/frog.js'
import {frogParts} from '../public/shape.js'

const dt=1/30
function visit(x,z,time=0){
  // This commuter carries a bag and umbrella. The egg variant has no arms.
  const w=new World(()=>0,()=>.5),p=w.add('p','旅人')
  Object.assign(p,{x,z,y:ground(x,z)})
  w.time=time
  w.step(dt)
  const people=w.npcs.filter(n=>n._.trip?.site.route.uniform&&Math.hypot(x-n.x,z-n.z)<30)
  return {w,p,people}
}
function track(x,z,time,work,seconds){
  const {w,people}=visit(x,z,time)
  const crew=people.filter(n=>n._.trip.site.route.work===work)
  assert.ok(crew.length,work)
  const events=new Set()
  for(let i=0;i<seconds*30;i++){
    for(const a of crew){
      events.add(a.intent+(a.carry?'/'+a.carry:'')+(a.umbrella?'/rain':''))
      assert.ok(moveBody(a,0,0,.46,1.55),[x,z,a.x,a.z,a.id])
      if(work!=='arcade')assert.ok(!crossesRoad(a.x,a.z,.46),a.id)
      else assert.equal(a.y,0)
    }
    w.step(dt)
  }
  return events
}

test('街廓 · 保留原路線，偏遠候車處、港區、住宅、河岸和山頂可遇見實體奶蛙',t=>{
  assert.equal(itineraries.slice(0,85).filter(r=>!r.uniform).length,85)
  const rounds=itineraries.filter(r=>r.uniform)
  assert.ok(rounds.length>=63)
  const total=rounds.reduce((n,r)=>n+r.count,0)
  let seen=0
  for(const [x,z,work] of [[-508,-336,'kitchen'],[940,923,'view'],[-792,-726,'porch'],
    [351,721,'porch'],[-227,754,'dock'],[721,270,'round'],[-247,227,'picnic'],
    [-448,119,'arcade'],[76,-484,'bus'],[-885,-78,'dispatch']]){
    const {people}=visit(x,z)
    const group=people.filter(n=>n._.trip.site.route.work===work)
    assert.ok(group.length,work+' '+x)
    for(const n of group){
      assert.equal(n.role,'ped')
      assert.ok(n.hp>0)
      const head=frogParts(n).find(b=>b.part==='head')
      const dir={x:Math.sin(n.yaw),z:Math.cos(n.yaw),y:0}
      const o={x:n.x+head.x*dir.z+(head.z+2)*dir.x,z:n.z-head.x*dir.x+(head.z+2)*dir.z,y:n.y+head.y}
      assert.equal(traceActor(o,{x:-dir.x,y:0,z:-dir.z},n).part,'head')
      seen++
    }
  }
  t.diagnostic(JSON.stringify({routes:itineraries.length,added:rounds.length,slots:total,seen}))
})

test('街廓 · 夜市備料送桌、日間清點，南港與碼頭先巡檢再分班搬運',()=>{
  const night=track(-508,-336,0,'kitchen',22)
  for(const event of ['pack','pickup/bag','transport/bag','deliver/bag','serve','depart'])assert.ok(night.has(event),event)
  const day=track(-508,-336,360,'kitchen',4)
  assert.ok(day.has('prep')&&day.has('count')&&!day.has('pickup/bag'))
  for(const [x,z,work] of [[721,270,'round'],[-227,754,'dock']]){
    const events=track(x,z,0,work,18)
    for(const event of ['inspect','load','transport/bag','unload'])assert.ok(events.has(event),event)
  }
})

test('街廓 · 候車走出雨棚才撐傘，高架下避雨，河畔晨運和晚間小憩',()=>{
  const bus=track(76,-484,57,'bus',12)
  assert.ok(bus.has('shelter/bag')&&bus.has('transport/bag/rain'))
  const bridge=track(-448,119,57,'arcade',5)
  assert.ok(bridge.has('shelter')&&![...bridge].some(i=>i.endsWith('/rain')))
  assert.ok(track(-247,227,360,'picnic',6).has('jog'))
  assert.ok(track(-247,227,0,'picnic',4).has('drink/drink'))
  const homes=track(351,721,0,'porch',8)
  assert.ok(homes.has('chat')&&homes.has('depart'))
})

test('街廓 · 長路靠近末端預先載入，移動至遠區當幀喚醒，暫停的勤務繼續',()=>{
  const {w,p}=visit(43,-644)
  assert.ok(w.npcs.some(n=>n._.trip?.site.route.work==='commute'&&n.z< -535))
  const moveTo=(x,z)=>{Object.assign(p,{x,z,y:ground(x,z)});w.step(dt)}
  moveTo(-508,-336)
  const seller=w.npcs.find(n=>n._.trip?.site.route.work==='kitchen'&&Math.hypot(n.x-p.x,n.z-p.z)<23)
  assert.equal(seller.intent,'pack')
  const {id,x,z}=seller
  moveTo(940,923)
  assert.ok(seller._.asleep)
  for(let i=0;i<100;i++)w.step(dt)
  moveTo(-508,-336)
  assert.ok(!seller._.asleep)
  assert.equal(seller.intent,'pack')
  assert.deepEqual([seller.x,seller.z],[x,z])
  assert.equal(w.npcs.filter(a=>a.id===id).length,1)
  w.hurt(seller,10,p,0,{cause:'shot'})
  assert.ok(seller.hp<100&&seller._.fear)
  w.hurt(seller,200,p,0,{cause:'shot'})
  assert.equal(seller.action,'dead')
  for(let i=0;i<345;i++)w.step(dt)
  assert.ok(seller.hp>0&&seller.id===id&&seller._.trip.site.route.work==='kitchen')
})

test('街廓 · 喝飲料時吸管到嘴邊，眺望時手掌抬升且仍有實體命中區',()=>{
  const model=makeFrog('ped',24,'hiker')
  for(const action of ['sip','survey'])for(const age of [0,1]){
    const s={role:'ped',variant:24,job:'hiker',action,age,carry:action==='sip'?'drink':null,hp:100}
    model.userData.resetPose()
    model.userData.update(s,age,dt,2)
    model.updateMatrixWorld(true)
    const pos=name=>model.getObjectByName(name).getWorldPosition(new Vector3())
    const hand=pos(action==='sip'?'hand1':'hand-1')
    assert.ok(frogParts(s).some(b=>b.part==='arm'&&hand.distanceTo(b)<.05))
    if(action==='sip'){
      const straw=model.getObjectByName('drink').localToWorld(new Vector3(.014,.224,.072))
      const gap=straw.distanceTo(pos('lip'))
      assert.ok(age?gap<.02:gap>.28)
    }else assert.ok(age?hand.y>1.38:hand.y<.8)
  }
  model.userData.dispose()
})
