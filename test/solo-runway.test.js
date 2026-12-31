import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {airport,docks} from '../public/map.js'
import {craftTune,rotationSpeed} from '../public/fleet-craft-physics.js'
import {stepSeconds as dt} from '../public/sync.js'

const home=docks.find(d=>d.rotation)
const acceleration={jet:13.875,stealth:12.75,mirage:13,vtol:14.5}
const planes=['jet','stealth','mirage','vtol','b2']
for(const [index,kind] of planes.entries())test(kind+' · 夜線短跑道實際登機、滑跑及起飛',t=>{
  const world=new World(()=>(index+.5)/planes.length)
  const v=world.runway.plane,p=world.add('p','試飛')
  assert.equal(v.kind,kind)
  assert.equal(craftTune(v).runway,acceleration[kind])
  Object.assign(p,{x:home.x,y:0,z:home.z-(kind==='b2'?9.5:5)})
  world.act(p.id,'enter')
  assert.equal(p.transfer?.id,v.id)
  for(let i=0;i<180&&p.transfer;i++)world.step(dt)
  assert.equal(p.vehicle,v.id)
  const hp=v.hp,end=airport.runway.x+airport.runway.w/2
  let up
  for(let i=0;i<210&&v.x<end;i++){
    world.input(p.id,{flight:true,z:1,jump:true})
    world.step(dt)
    if(!v.grounded&&!up){
      assert.ok(v.speed>=rotationSpeed(v)-.01)
      up=v.x
    }
  }
  assert.equal(v.hp,hp)
  assert.equal(p.vehicle,v.id)
  assert.ok(v.x>=end&&v.y>3&&end-up>25)
  t.diagnostic('離地時剩餘 '+(end-up).toFixed(1)+' m')
})

function setup(){
  const w=new World(()=>0),p=w.add('p','試飛'),v=w.runway.plane
  w.board(p,v,0,true)
  return {w,v,p}
}
test('駛離才計時，45 秒後原機仍可操作，舊機殘骸不會重生第二架',()=>{
  const {w,v,p}=setup()
  const n=w.craft.length
  w.time+=50
  w.step(dt)
  assert.equal(w.runway.plane,v)
  v.x+=20
  w.step(dt)
  const start=w.time
  w.time=start+45-2*dt
  w.step(dt)
  assert.equal(w.craft.length,n)
  w.step(dt)
  const fresh=w.runway.plane
  assert.equal(w.craft.length,n+1)
  assert.equal(new Set(w.craft.map(a=>a.id)).size,n+1)
  assert.equal(p.vehicle,v.id)
  assert.equal(v.seats[0],p.id)
  assert.notEqual(v.kind,fresh.kind)
  assert.deepEqual([fresh.x,fresh.z,fresh.yaw],[home.x,home.z,home.yaw])
  assert.equal(w.snapshot().craft.find(a=>a.id===fresh.id).kind,fresh.kind)
  w.destroyHull(v,null)
  v.respawn=dt
  w.step(dt)
  assert.ok(!w.craft.includes(v))
  w.time+=70
  w.step(dt)
  assert.equal(w.craft.length,n)
  assert.equal(w.runway.plane,fresh)
})
test('人員或原機擋住機位會等候，淨空後補機，棄置的舊機只回收一次',()=>{
  const {w,v,p}=setup()
  v.x+=24
  w.step(dt)
  v.x=home.x
  w.time+=45
  w.step(dt)
  assert.equal(w.runway.plane,v)
  w.leave(p,null,true)
  v.x+=30
  Object.assign(p,{x:home.x,y:0,z:home.z})
  for(let i=0;i<6;i++)w.step(dt)
  assert.equal(w.runway.plane,v)
  p.z-=20
  for(let i=0;i<6;i++)w.step(dt)
  const fresh=w.runway.plane
  assert.notEqual(fresh,v)
  v._.abandoned=71
  w.step(dt)
  assert.ok(!w.craft.includes(v))
  assert.equal(w.runway.plane,fresh)
})
test('停機位未駛離即被毀，舊機清除後換機，不重複生成',()=>{
  const w=new World(()=>.99),v=w.runway.plane,n=w.craft.length
  w.destroyHull(v,null)
  v.respawn=2*dt
  for(let i=0;i<10;i++)w.step(dt)
  assert.notEqual(w.runway.plane.kind,v.kind)
  assert.equal(w.craft.length,n)
  assert.ok(!w.craft.includes(v))
})

test('只登機再離座不會啟動補機或移除停機位上的飛機',()=>{
  const {w,v,p}=setup()
  w.leave(p,null,true)
  assert.equal(p.vehicle,null)
  v._.abandoned=70
  w.step(dt)
  w.time+=80
  w.step(dt)
  assert.ok(w.craft.includes(v))
  assert.equal(w.runway.plane,v)
  assert.equal(v._.abandoned,70)
})
