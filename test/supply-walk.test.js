import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {World} from '../sim.js'
import {markSpawnSupply,stepSupplies} from '../supply-system.js'
import {supplyHint} from '../public/supply-feedback.js'
import {supplyView} from '../public/supply-view.js'
import {reserveLimit,weapons} from '../public/arsenal.js'
import {supplyPoints,supplyTypes,pickupRadius} from '../public/supply-points.js'
import {stepSeconds as dt,unpack,delta,indexFrame} from '../public/sync.js'

const claims=w=>w.events.filter(e=>e.type==='supply')
const street=supplyPoints.find(q=>q.x===7.9&&q.z===67&&q.type==='rifle')
const put=(p,q,z=0)=>Object.assign(p,{x:q.x,y:q.y,z:q.z+z})
const run=(w,p,input)=>{w.input(p.id,input);w.step(dt)}
const arrive=(w,p,sprint)=>{
  put(p,street,-2)
  for(let i=0;i<6;i++){
    assert.ok(p.z<street.z-pickupRadius)
    run(w,p,{z:1,sprint})
    if(p.z>=street.z-pickupRadius)return i+1
    assert.ok(!p.supplyHold&&!w.supplyTimers.size)
  }
  assert.fail('did not reach the rifle box')
}

for(const sprint of [false,true])test('Ximen spawn and rifle route collect on the first eligible '+(sprint?'sprint':'walk')+' tick',()=>{
  const w=new World(),p=w.add('p','甲')
  assert.deepEqual([p.x,p.z,p._.lastSupply.id],[16,-8.1,'s0'])
  p.inventory[2].reserve-=3
  run(w,p,{})
  assert.equal(p.inventory[2].reserve,717)
  run(w,p,{x:-1,sprint})
  assert.deepEqual(claims(w).map(e=>e.gains),[[[2,3]]])
  p.inventory[2].reserve--
  run(w,p,{x:-1,sprint})
  assert.equal(p.inventory[2].reserve,719)
  const next=new World(),other=next.add('b','乙')
  other.inventory[5].reserve-=4
  other.weapon=0
  // From rest the 78 ms acceleration ramp costs half that duration at
  // cruise speed. The first eligible sample must already grant the ammo.
  const travel=(2-pickupRadius)/(sprint?9:4.5)+.078/2
  assert.equal(arrive(next,other,sprint),Math.ceil(travel/dt))
  assert.deepEqual(claims(next).map(e=>[e.point,e.gains]),[[street.id,[[5,4]]]])
  assert.equal(other.weapon,0)
  assert.equal(next.supplyTimers.get(street.id).nextAt,next.time+15)
})

test('moving away from a spawn does not grant ammo, stepping back over the edge does',()=>{
  const w=new World(),p=w.add('a','甲')
  p.inventory[2].reserve--
  const start=p.x
  run(w,p,{x:1,sprint:true})
  assert.ok(p.x>start)
  assert.equal(claims(w).length,0)
  run(w,p,{x:-1,sprint:true})
  // Reversing from the first acceleration tick returns exactly to spawn.
  assert.equal(p.x,start)
  assert.equal(claims(w).length,0)
  run(w,p,{x:-1,sprint:true})
  assert.ok(p.x<start)
  assert.equal(claims(w).length,1)
  const fresh=w.add('b','乙')
  put(fresh,street)
  markSpawnSupply(fresh)
  fresh.inventory[5].reserve--
  run(w,fresh,{})
  assert.equal(fresh.inventory[5].reserve,1499)
  run(w,fresh,{z:1})
  assert.equal(fresh.inventory[5].reserve,1500)
})

test('full reserve with four spent rounds waits for a real reload, then refills exactly once',()=>{
  const w=new World(),p=w.add('p','甲')
  p.weapon=5
  p.inventory[5].ammo=21
  arrive(w,p,true)
  assert.deepEqual(p.inventory[5],{ammo:21,reserve:1500})
  const hold=p.supplyHold
  assert.deepEqual(hold,{point:street.id,reason:5})
  assert.match(supplyHint(hold,p,{KeyR:'KeyL'}),/按 L 換彈/)
  assert.equal(w.supplyTimers.size,0)
  assert.equal(claims(w).length,0)
  const first=structuredClone(w.snapshot()),client=unpack({...first,full:true},{})
  w.act(p.id,'reload')
  let frames=0
  while(p.reload>0&&frames++<70){
    run(w,p,{})
    if(p.reload){
      assert.equal(p.supplyHold,hold)
      assert.equal(w.supplyTimers.size,0)
      assert.equal(p.inventory[5].ammo,21)
    }
  }
  assert.equal(frames,Math.ceil(weapons[5].reload/dt-1e-8))
  assert.deepEqual(p.inventory[5],{ammo:25,reserve:1500})
  assert.deepEqual(claims(w).map(e=>e.gains),[[[5,4]]])
  const end=w.snapshot()
  unpack({...delta(end,indexFrame(first),frames,true,undefined,true),steps:frames},client)
  assert.equal(client.players.get(p.id).supplyHold,null)
  assert.equal(client.players.get(p.id).inventory[5].ammo,25)
  assert.equal(client.supplyTimers.get(street.id).nextAt,w.time+15)
  p.inventory[5].reserve--
  w.time+=15
  stepSupplies(w)
  assert.ok(!w.supplyTimers.size&&!claims(w).length)
  assert.equal(p.inventory[5].reserve,1499)
})

test('shell loading continues one shell at a time after the first insert creates room for a single pickup',()=>{
  const w=new World(),q=supplyPoints.find(q=>q.type==='shells'&&q.tag==='street')
  const p=put(w.add('a','甲'),q)
  p.weapon=4
  p.inventory[4].ammo=3
  stepSupplies(w)
  assert.equal(p.supplyHold.reason,4)
  w.act(p.id,'reload')
  const counts=[3]
  for(let i=0;p.reload&&i<80;i++){
    run(w,p,{})
    const n=p.inventory[4].ammo
    if(n!==counts.at(-1))counts.push(n)
    if(n===4)assert.ok(p.reload>0&&p.inventory[4].reserve===reserveLimit(4))
  }
  assert.deepEqual(counts,[3,4,5,6])
  assert.equal(p.inventory[4].reserve,reserveLimit(4)-2)
  assert.deepEqual(claims(w).map(e=>e.gains),[[[4,1]]])
})

test('local unowned fade leaves another player a usable box, then the timer hides all three instances for both',()=>{
  const w=new World(),a=put(w.add('a','甲'),street,-.5),b=w.add('b','乙')
  for(const k of street.targets)a.inventory[k]=null
  stepSupplies(w)
  assert.equal(a.supplyHold.reason,'missing')
  assert.match(supplyHint(a.supplyHold,a),/未持有/)
  assert.equal(w.supplyTimers.size,0)
  const lens={intersectsSphere:({center:c})=>Math.hypot(c.x-street.x,c.z-street.z)<.1}
  const first=supplyView(new Group(),null),second=supplyView(new Group(),null)
  function count(view,me,time){
    view.update(time,street,20,lens,w.supplyTimers,null,me)
    const n=Object.keys(supplyTypes).length
    return [view.batches.slice(0,n).reduce((sum,g)=>sum+g.count,0),...view.batches.slice(n).map(g=>g.count)]
  }
  const all=[1,1,1],none=[0,0,0]
  assert.deepEqual(count(first,a,0),all)
  assert.deepEqual(count(first,a,.2),none)
  assert.deepEqual(count(second,b,.2),all)
  put(b,street,.5)
  b.inventory[5].reserve--
  stepSupplies(w)
  assert.deepEqual(claims(w).map(e=>e.id),[b.id])
  assert.deepEqual(count(first,a,.25),none)
  assert.deepEqual(count(second,b,.25),none)
  put(a,street,-2);put(b,street,2)
  w.time=street.seconds
  stepSupplies(w)
  assert.deepEqual(count(first,a,16),all)
  assert.deepEqual(count(second,b,16),all)
})

test('a full supply only suppresses the matching floor and clears without a cooldown when leaving',()=>{
  const w=new World(),p=w.add('a','甲')
  for(const kind of Object.keys(supplyTypes)){
    const site=supplyPoints.find(q=>q.type===kind)
    put(p,site)
    p.hp=p.armor=100;p.helmet=50
    markSpawnSupply(p)
    put(p,site,2)
    stepSupplies(w)
    put(p,site)
    stepSupplies(w)
    assert.deepEqual(p.supplyHold,{point:site.id,reason:'full'},kind)
    assert.match(supplyHint(p.supplyHold,p),/已滿/)
    p.y=site.y+4
    stepSupplies(w)
    assert.equal(p.supplyHold,null)
    assert.equal(w.supplyTimers.size,0)
  }
  assert.equal(claims(w).length,0)
})
