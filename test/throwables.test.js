import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { weapons, throwCount, throwOffer, throwPreview, isThrowable, nearestPickup, vehicleStats } from '../public/rules.js'
import { delta, unpack, stepSeconds as dt } from '../public/sync.js'

function range(k, x = 0, z = 120) {
  const w = new World(), p = w.add('p','甲')
  w.npcs = []; w.shops = []; w.vehicles = []; w.craft = []
  Object.assign(p,{x,z,yaw:0})
  p.inventory[k]=null
  w.give(p,k)
  return {w,p}
}
function tick(w,n,input={}) {
  for(let i=0;i<n;i++){
    w.input('p',input)
    w.step(dt)
  }
}

test('only ammunition and designated throwable packs can replenish a stack', () => {
  const w = new World(), p = w.add('p','甲')
  p.money=1200
  p.inventory[7]=p.inventory[8]=null
  assert.equal(throwCount(null),0)
  assert.equal(throwCount(p,8),0)
  assert.deepEqual(weapons.map((_,i)=>i).filter(isThrowable),[7,8,22,23])
  for(const k of [7,8]){
    for(const bad of [k,''+k,[k],{weapon:k,count:30},9,-1]) w.act('p','buy',bad)
    assert.equal(throwCount(p,k),0)
    assert.equal(p.money,1200)
  }
  Object.assign(p,{x:31,z:-12.5})
  p.money=359
  w.act('p','buy',8)
  assert.equal(throwCount(p,8),0)
  assert.equal(p.money,359)
})

for (const k of [7,8]) {
  test(k+' · shop prices, ammunition, partial packs and the 30-unit limit',()=>{
    const w=new World(),p=w.add('p','甲')
    Object.assign(p,{x:31,z:-12.5,money:5000})
    p.inventory[k]=null
    for(let i=0;i<9;i++)w.act('p','buy',k)
    assert.equal(throwCount(p),27)
    assert.equal(p.money,5000-9*weapons[k].price)
    for(let i=0;i<2;i++)w.act('p','buy','ammo')
    assert.equal(throwCount(p),29)
    const last=weapons[k].price/3
    assert.deepEqual(throwOffer(p,k),{count:1,price:last})
    p.money=last
    w.act('p','buy',k)
    assert.equal(p.money,0)
    assert.equal(throwCount(p),30)
    assert.deepEqual(p.inventory[k],{ammo:1,reserve:29})
    p.money=700
    w.act('p','buy',k)
    w.act('p','buy','ammo')
    assert.equal(p.money,700)
    assert.equal(throwCount(p),30)
  })

  test(k+' · partial map pickup, single transfer on drop, remainder and delayed refill',()=>{
    const w=new World(),p=w.add('p','甲'),q=w.add('q','乙')
    const item=w.items.find(item=>item.weapon===k)
    assert.equal(item.count,3)
    p.inventory[k]=q.inventory[k]=null
    w.give(p,k,{ammo:1,reserve:28})
    for (const a of [p,q])Object.assign(a,{x:item.x,z:item.z})
    w.act('p','use')
    assert.equal(throwCount(p),30)
    assert.equal(item.count,2)
    assert.ok(!nearestPickup(p,[item]))
    w.act('q','use')
    assert.equal(throwCount(q),2)
    assert.ok(!w.items.includes(item))
    w.act('p','drop')
    w.act('p','drop')
    const drops=w.items.filter(i=>i.weapon===k && i._.expires)
    assert.equal(drops.length,1)
    assert.equal(drops[0].count,30)
    assert.equal(throwCount(p,k),0)
    w.act('q','use')
    assert.equal(throwCount(q),30)
    assert.equal(drops[0].count,2)
    w.act('p','use')
    assert.equal(throwCount(p,k),2)
    assert.ok(!w.items.includes(drops[0]))
    w.npcs=[];w.shops=[];w.vehicles=[]
    tick(w,599)
    assert.ok(!w.items.some(i=>i._.seed===item._.seed))
    tick(w,2)
    const restored=w.items.filter(i=>i._.seed===item._.seed)
    assert.equal(restored.length,1)
    assert.equal(restored[0].count,3)
  })

  test(k+' · right-button preparation, cancellation, queued click suppression and airborne release',()=>{
    const {w,p}=range(k)
    tick(w,12,{aim:true})
    assert.equal(p.action,'prime')
    assert.ok(p.primed&&Math.abs(p.charge-.5)<1e-6)
    tick(w,1)
    assert.deepEqual([p.action,p.primed,p.charge],['cancel',false,0])
    tick(w,26,{aim:true})
    assert.equal(p.charge,1)
    w.input('p',{aim:true,fire:true})
    w.act('p','cancel')
    tick(w,32,{aim:true,fire:true})
    assert.equal(throwCount(p),3)
    assert.equal(w.projectiles.length,0)
    tick(w,1)
    tick(w,3,{jump:true})
    tick(w,1,{jump:true,fire:true})
    assert.ok(p.airborne&&p.vy>0)
    assert.equal(p.action,'throw')
    assert.equal(w.projectiles.length,1)
    assert.ok(w.projectiles[0].y>1.5)
    tick(w,90,{fire:true})
    assert.equal(throwCount(p),2)
    assert.deepEqual(p.inventory[k],{ammo:1,reserve:1})
    assert.equal(w.events.filter(e=>e.type==='shot').length,1)
    assert.equal(w.events.filter(e=>e.type==='boom').length,1)
  })

  test(k+' · predicted samples and bounce events match server flight, warehouse wall blocks blast',()=>{
    const {w,p}=range(k,-31.5,-73.3)
    const q=w.add('q','乙')
    Object.assign(q,{x:-31.5,z:-68.8,protect:0})
    tick(w,12,{aim:true,pitch:-.3})
    const preview=throwPreview(p,w)
    assert.ok(preview.bounces.length>=1)
    assert.ok(preview.points.every(point=>point.z<=-70.09))
    assert.ok(preview.end.z<preview.bounces[0].z)
    let id
    for(let i=1;i<=Math.round(weapons[k].fuse/dt);i++){
      tick(w,1,i===1?{aim:true,fire:true}:{})
      const g=w.projectiles[0]
      if(i===1)id=g.id
      if(g){
        const expected=preview.points[i]??preview.end
        assert.deepEqual([g.x,g.y,g.z],[expected.x,expected.y,expected.z])
      }
    }
    assert.equal(w.projectiles.length,0)
    const hits=w.events.filter(e=>e.type==='bounce')
    assert.equal(hits.length,preview.bounces.length)
    assert.equal(hits[0].material,'stone')
    const end=w.events.find(e=>e.type==='boom')
    assert.deepEqual([end.x,end.y,end.z],[preview.end.x,preview.end.y,preview.end.z])
    assert.ok([end,...hits].every(e=>e.weapon===k&&e.projectile===id&&e.id===p.id))
    assert.ok(Math.hypot(q.x-end.x,q.y+.93-end.y,q.z-end.z)<end.radius)
    assert.ok(p.hp<100)
    assert.equal(q.hp,100)
    assert.equal(q.hit,0)
  })

  test(k+' · two clients receive a single moving projectile, NPC and player deaths and vehicle damage',()=>{
    const {w,p}=range(k),q=w.add('q','乙')
    const city=new World(),frog=city.npcs.find(n=>n.role==='ped'),car=city.vehicles[0]
    Object.assign(frog,{x:2,z:156})
    frog._.wait=20
    Object.assign(q,{x:-2,z:156,protect:0})
    Object.assign(car,{x:0,z:158,yaw:Math.PI/2})
    w.npcs.push(frog); w.vehicles.push(car)
    const peers=[{},{}],events=[]
    let previous
    function receive(){
      const frame=structuredClone(w.snapshot())
      const wire=JSON.stringify({...delta(frame,previous),full:!previous})
      previous=unpack({full:true,...frame},{})
      for(const peer of peers){
        unpack(JSON.parse(wire),peer)
        assert.deepEqual([...peer.projectiles.values()],frame.projectiles)
        assert.equal(peer.npcs.get(frog.id).hp,frog.hp)
        assert.equal(peer.players.get(q.id).hp,q.hp)
        assert.equal(peer.vehicles.get(car.id).hp,car.hp)
        assert.equal(throwCount(peer.players.get(p.id)),throwCount(p))
      }
      events.push(...frame.events)
    }
    receive()
    for(let i=0;i<62;i+=2){tick(w,2,{fire:true});receive()}
    assert.equal(events.filter(e=>e.type==='boom').length,1)
    assert.equal(events.filter(e=>e.type==='kill'&&e.by===p.id).length,2)
    assert.deepEqual([q.hp,frog.hp],[0,0])
    assert.equal(car.hp,vehicleStats.sedan.hp-weapons[k].damage)
    assert.ok(p.wanted>0&&!p.dispatch)
    assert.equal(p._.rounds.length,0)
  })
}

test('death keeps remaining stock until revival, disconnect cancels preparation but committed throws still explode once',()=>{
  const {w,p}=range(8)
  tick(w,24,{aim:true})
  const saved=w.disconnect(p.id)
  assert.equal(saved.primed,false)
  assert.equal(throwCount(saved),3)
  w.restore(saved)
  tick(w,1)
  tick(w,1,{fire:true})
  assert.equal(throwCount(p),2)
  assert.equal(w.projectiles.length,1)
  const after=w.disconnect(p.id)
  assert.equal(w.projectiles.length,1)
  assert.equal(throwCount(after),2)
  w.restore(after)
  tick(w,70)
  assert.equal(w.events.filter(e=>e.type==='boom').length,1)
  tick(w,1,{fire:true})
  w.hurt(p,200,null,0)
  assert.equal(p.hp,0)
  const drops=w.items.filter(i=>i.weapon===8&&i._.expires)
  assert.equal(drops.length,0)
  tick(w,125)
  assert.equal(p.hp,100)
  assert.equal(throwCount(p,8),weapons[8].max)
  assert.equal(w.events.filter(e=>e.type==='boom').length,2)
})

for(const weapon of [7,8])for(const restore of [false,true])test(weapon+' committed throw finishes with credit '+(restore?'after reconnect':'without the owner'),()=>{
  const {w,p}=range(weapon), q=w.add('q','乙')
  Object.assign(q,{x:2,z:156,protect:0})
  tick(w,1,{fire:true})
  const id=w.projectiles[0].id
  const saved=w.disconnect(p.id)
  const visible=w.snapshot().projectiles[0]
  assert.equal(visible.by,p.id)
  assert.equal(visible.id,id)
  assert.equal(visible._,undefined)
  assert.equal(throwCount(saved),2)
  tick(w,5)
  if(restore)w.restore(saved)
  tick(w,66)
  assert.equal(w.projectiles.length,0)
  assert.equal(q.hp,0)
  assert.equal(w.events.filter(e=>e.type==='boom'&&e.projectile===id&&e.id===p.id).length,1)
  assert.ok(w.events.some(e=>e.type==='bounce'&&e.projectile===id))
  for(const type of ['hit','kill'])assert.equal(w.events.filter(e=>e.type===type&&e.id===q.id&&e.by===p.id).length,1)
  if(!restore)w.restore(saved)
  assert.ok(p.wanted>0)
  assert.equal(throwCount(p),2)
  assert.equal(w.players.get(p.id),p)
})

test('a moving throwable rebounds from vehicle panels or a standing player before ground contact',()=>{
  for(const material of ['metal','body']){
    const {w,p}=range(8)
    if(material==='metal'){
      const v=new World().vehicles[0]
      Object.assign(v,{x:0,z:146,yaw:Math.PI/2})
      w.vehicles.push(v)
    }else Object.assign(w.add('q','乙'),{x:0,z:145,protect:0})
    const preview=throwPreview(p,w)
    tick(w,22,{fire:true})
    const first=w.events.find(e=>e.type==='bounce')
    assert.equal(first.material,material)
    assert.equal(first.z,preview.bounces[0].z)
    assert.ok(first.y>.5&&w.projectiles[0].fuse>0)
  }
})

test('one short click preserves aim between ticks and can hit a rider above the scooter',()=>{
  const {w,p}=range(8)
  const q=w.add('q','乙'),v=new World().vehicles.find(v=>v.kind==='bike')
  Object.assign(v,{x:0,z:128.5,yaw:0})
  w.vehicles.push(v)
  w.board(q,v,0)
  w.input(p.id,{fire:true,yaw:0,pitch:0})
  w.input(p.id,{fire:false,yaw:Math.PI,pitch:-1})
  w.step(dt)
  assert.ok(w.projectiles[0].vz>15)
  tick(w,21)
  const bounce=w.events.find(e=>e.type==='bounce')
  assert.equal(bounce.material,'body')
  assert.ok(bounce.y>vehicleStats.bike.belt)
  assert.equal(throwCount(p),2)
})

test('a sedan absorbs a blast in front of a player within the damage radius',()=>{
  const {w}=range(8),q=w.add('q','乙'),v=new World().vehicles[0]
  Object.assign(q,{x:0,z:160.4,protect:0})
  Object.assign(v,{x:0,z:158,yaw:Math.PI/2})
  w.vehicles.push(v)
  tick(w,61,{fire:true})
  const boom=w.events.find(e=>e.type==='boom')
  assert.ok(Math.hypot(q.z-boom.z,q.y+.93-boom.y)<boom.radius)
  assert.ok(v.hp<vehicleStats.sedan.hp)
  assert.equal(q.hp,100)
})

test('switching slots, getting hurt or boarding cancels without a debit or stale launch',()=>{
  for(const reason of ['equip','hit','enter']){
    const {w,p}=range(8)
    tick(w,12,{aim:true})
    w.input(p.id,{fire:true,aim:true})
    if(reason==='equip')w.act(p.id,'equip',0)
    if(reason==='hit'){
      p.protect=0
      w.hurt(p,10,null,0)
    }
    if(reason==='enter'){
      const v=new World().vehicles[0]
      Object.assign(v,{x:2,z:120,yaw:0})
      w.vehicles.push(v)
      w.act(p.id,'enter')
      settleDoor(w,p)
      assert.equal(p.vehicle,v.id)
    }
    tick(w,3)
    assert.equal(throwCount(p,8),3)
    assert.ok(!p.primed&&!p.charge)
    assert.equal(w.projectiles.length,0)
    assert.ok(!w.events.some(e=>e.type==='shot'))
  }
})

test('hand grenade can go straight up by keyboard or mouse, with identical sky arc and fuse',async()=>{
  const {lookControl}=await import('../public/look.js')
  const {WEAPON}=await import('../public/arsenal.js')
  for(const charged of [false,true]){
    const {w,p}=range(WEAPON.GRENADE)
    const view={yaw:0,pitch:0,aim:charged},look=lookControl(view,{sensitivity:4,horizontal:1,vertical:1,hip:1,ads:1})
    if(charged)for(let n=0;n<90;n++)look.frame(p,null,null,k=>k==='ArrowUp',n*33,dt)
    else for(let n=0;n<120;n++)look.mouse({movementX:0,movementY:-50,timeStamp:n*33},true,p,n*33)
    assert.ok(view.pitch>1.33)
    tick(w,36,{aim:charged,pitch:view.pitch})
    const preview=throwPreview(p,w,view)
    assert.ok(preview.points.every(q=>q.x===p.x&&q.z===p.z))
    assert.ok(Math.max(...preview.points.map(q=>q.y))>(charged?15:9))
    for(let i=1;i<=60;i++){
      tick(w,1,{aim:charged,fire:i===1,pitch:view.pitch})
      const g=w.projectiles[0]
      if(i<60)assert.deepEqual([g.x,g.y,g.z],[p.x,preview.points[i].y,p.z])
      else assert.ok(!g&&w.events.some(e=>e.type==='boom'))
    }
  }
})
