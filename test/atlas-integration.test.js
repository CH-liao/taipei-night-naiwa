import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { unpack } from '../public/sync.js'
import { guideDelivery, finishDelivery, guideLoss, finishLoss, setDestination } from '../public/navigation.js'
import { trackDrops, lossNote, missingHint } from '../public/recovery.js'
import { keyHint, migrateKeys } from '../public/controls.js'
import { useTarget } from '../public/rules.js'
import { supplyPoints } from '../public/supply-points.js'
import { supplyView } from '../public/supply-view.js'
import { Group } from 'three'

// Node has no raster canvas. Only the coordinate/state helpers are tested here.
globalThis.Path2D=class {rect(){}}
const {atlasDirectory,framePlayers,radarEdge,magnify,mapLocation,atlasPoints}=await import('../public/atlas.js')
delete globalThis.Path2D
const snapshot=w=>unpack({...w.snapshot(),full:true},{})
test('losing an expiring item under a delivery restores the original waypoint at the correct height',()=>{
  const base={x:720,y:-4.2,z:-249,name:'停車場'},room={tick:30,pin:base}
  const item={id:'one',lostBy:'a',weapon:5,x:720,y:0,z:-249,expiresTick:1830}
  const state={items:new Map([[item.id,item]])},me={id:'a',death:{dropTick:30}}
  trackDrops(room,me,state,()=>{},false)
  const labels=[missingHint(5,room.drops),lossNote(room,me)]
  for(const label of labels){
    assert.match(label,/P 定位/)
    assert.match(keyHint(migrateKeys({KeyM:'KeyO'},1),label),/O 定位/)
  }
  guideLoss(room,item,'步槍')
  assert.equal(room.pin.y,0)
  guideDelivery(room,{x:0,y:4,z:30,name:'碼頭',vehicle:'c8'})
  guideDelivery(room,{x:0,y:6,z:40,name:'機場',vehicle:'c9'})
  const notices=[]
  room.tick=1830
  trackDrops(room,me,state,s=>notices.push(s),false)
  assert.equal(room.pin.delivery,'c9')
  assert.deepEqual(notices,['步槍 已過期'])
  finishDelivery(room)
  assert.equal(room.pin,base)
  assert.equal(room.nav,null)
  guideLoss(room,item,'步槍')
  finishLoss(room)
  assert.equal(room.pin,base)
  setDestination(room,null)
  assert.equal(room.pin,null)
})
test('atlas hover point remains fixed through zoom',()=>{
  const v={x:130,z:15,size:2120}
  const start=mapLocation(v,.3,.55)
  for(const f of [.77,.8,1.35,.65]){
    magnify(v,.3,.55,f)
    const pos=mapLocation(v,.3,.55)
    assert.ok(Math.hypot(start.x-pos.x,start.z-pos.z)<1e-8)
  }
})
test('a non-pickable pistol cannot block shelf sales and a basement cannot access the counter',()=>{
  const w=new World(),p=w.add('p','客人'),shop=w.shops[0]
  Object.assign(p,{x:19,z:-17,hp:58,y:0})
  const pistol=w.items.find(i=>i.weapon===2)
  Object.assign(pistol,{x:p.x,y:0,z:p.z})
  const r=useTarget(p,snapshot(w))
  assert.ok(r.shelf&&r.open&&!r.item)
  w.act(p.id,'rob')
  assert.ok(!shop.robber)
  p.y=-4.2
  const f=useTarget(p,snapshot(w))
  assert.ok(!f.shelf&&!f.open&&!w.atShop(p,shop,true))
})
test('E takes the baton and the separate automatic site heals without refilling a holstered pistol just once',()=>{
  const w=new World(),p=w.add('p','訪客'),q=supplyPoints.find(q=>q.type==='aid'&&q.y===0&&Math.abs(q.x)>22)
  Object.assign(p,{x:q.x,y:q.y,z:q.z,weapon:2})
  p.hp=60;p.inventory[2].reserve=719
  p.inventory[1]=null
  const baton=w.items.find(i=>i.weapon===1)
  Object.assign(baton,{x:q.x,y:q.y,z:q.z})
  assert.equal(useTarget(p,snapshot(w)).item.id,baton.id)
  w.act(p.id,'use')
  assert.ok(p.inventory[1])
  assert.equal(w.supplyTimers.size,0)
  assert.equal(useTarget(p,snapshot(w)).item,undefined)
  w.act(p.id,'use');w.act(p.id,'use')
  assert.equal(p.inventory[2].reserve,719)
  w.step(1/30);w.step(1/30)
  assert.equal(p.weapon,1)
  assert.equal(w.events.filter(e=>e.type==='supply').length,1)
  assert.equal(p.hp,100);assert.equal(p.inventory[2].reserve,719)
  assert.equal(useTarget(p,snapshot(w)).item,undefined)
})
test('an item in the rear lens appears once, then leaves the batch when the mirror closes',()=>{
  const room=supplyView(new Group(),null),p=supplyPoints[0]
  const no={intersectsSphere:()=>false},yes={intersectsSphere:()=>true}
  const size=()=>room.batches.reduce((a,b)=>a+b.count,0)
  room.update(1,p,16,no,null,yes)
  const rear=size()
  assert.ok(rear>=3)
  room.update(2,p,16,yes,null,yes)
  assert.equal(size(),rear)
  room.update(3,p,16,no,null)
  assert.equal(size(),0)
})

test('atlas points use valid world locations, layer filters and no NPC positions',()=>{
  const w=new World(),p=w.add('map','地圖')
  const car=w.act(p.id,'callCraft','sedan')
  const state=snapshot(w),me=state.players.get(p.id)
  const points=atlasPoints(state,me,{tick:0},280)
  assert.ok(points.every(q=>q.name&&q.use&&Number.isFinite(q.x+q.z)))
  for(const icon of ['☆','■','⚙','H','✈','⚓','P','A8','▣'])assert.ok(!points.some(q=>q.icon===icon),icon)
  assert.ok(!points.some(q=>q.id===car.id))
  const far=atlasPoints(state,me,{tick:0},3200)
  for(const name of ['海軍港區','夜線空軍基地','信義商圈'])assert.ok(far.some(q=>q.icon===name))
  assert.ok(points.every(q=>!w.npcs.some(a=>a.id===q.id)))
  const layers={places:false,jobs:false,shops:false,goods:false,cars:false,travel:false,craft:false}
  assert.deepEqual(atlasPoints(state,me,{layers,tick:0},280),[])
})

test('P reopens on a frame that includes even distant aircraft but ignores offline positions',()=>{
  const room={atlas:{x:100,z:0,size:140},online:['p','q']}
  const q={id:'q',x:-700,z:900}
  const state={players:new Map([['p',{id:'p',x:100,z:0}],['q',q],['away',{id:'away',x:-1990,z:0}]])}
  assert.deepEqual(framePlayers(room,state),{x:0,z:0,size:4240})
  q.x=2500
  assert.deepEqual(framePlayers(room,state),{x:0,z:0,size:5200})
})
test('radar arrows preserve player bearing on all edges of the offset viewport',()=>{
  const cy=142
  assert.equal(radarEdge(0,0,320,222,cy),null)
  assert.equal(radarEdge(30,-75,320,222,cy),null)
  for(const dx of [-1000,0,1000])for(const dy of [-1000,0,1000]){
    if(!dx&&!dy)continue
    const {x,y,angle}=radarEdge(dx,dy,320,222,cy)
    assert.ok(x>=16&&x<=304&&y>=16&&y<=206)
    assert.equal(Math.min(x,320-x,y,222-y),16)
    assert.ok(Math.abs((x-160)*dy-(y-cy)*dx)<1e-6)
    assert.equal(angle,Math.atan2(dy,dx))
  }
})

test('map directory reveals ABYSS only after discovery and has unique entrances',()=>{
 const hidden=atlasDirectory({}),found=atlasDirectory({abyss:true})
 assert.ok(!hidden.some(p=>p.name.includes('ABYSS')))
 for(const s of ['ABYSS-07','深淵計畫']){
   const entries=found.filter(p=>p.name.includes(s))
   assert.deepEqual(entries.map(({x,z})=>[x,z]),[[-1530,15]])
 }
 assert.equal(new Set(found.map(q=>[q.name,q.x,q.z,q.y??0].join('|'))).size,found.length)
})
