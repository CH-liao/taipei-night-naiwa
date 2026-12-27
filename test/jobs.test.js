import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {command,runJobs} from '../missions.js'
import {accounts} from '../profiles.js'
import {contracts,nearbyBays} from '../public/contracts.js'
import {route,navigate,mapPoint,mapBox} from '../public/navigation.js'
import {acoustics} from '../public/sfx.js'
import {vehiclePerformance} from '../public/rules.js'

function setup(){
  const w=new World(),a=w.add('a','甲'),b=w.add('b','乙'),r={world:w,members:new Map(),host:a.id,private:true}
  const act=(p,k,v)=>command(r,p.id,k,v,1000)
  return {w,a,b,r,act}
}
test('crew markers preserve deck height, reject invalid heights and retain old two-field messages',()=>{
  const {a,act}=setup()
  act(a,'squad',true)
  act(a,'pin',{x:24.1,z:-61})
  assert.deepEqual(a.pin,{x:24,z:-61})
  for(const y of [Infinity,NaN,-20,501,'-4.2'])act(a,'pin',{x:720,y,z:-249})
  assert.deepEqual(a.pin,{x:24,z:-61})
  for(const [x,z,y] of [[720,-249,-4.2],[96,-480,-6],[-448,192,8]]){
    act(a,'pin',{x,y,z,delivery:42})
    assert.deepEqual(a.pin,{x,y,z})
    const room={pin:a.pin,tick:0},state={craft:new Map()}
    navigate(room,{x,y:0,z},state)
    assert.ok(!room.nav.unreachable&&room.nav.distance>40)
    assert.equal(room.nav.path.at(-1).y,y)
    room.tick=15
    navigate(room,{x,y,z},state)
    assert.equal(room.nav.distance,0)
  }
  act(a,'pin',null)
  assert.equal(a.pin,null)
})
test('a short hop along the one-way street cannot guide traffic backwards',()=>{
  const a={x:-704,z:55,y:0},b={...a,z:42}
  assert.equal(route(b,a).length,2)
  const path=route(a,b)
  assert.ok(path.length>3)
  assert.ok(path[1].z>a.z)
  assert.equal(path.at(-1).z,b.z)
})
test('all five jobs enforce their travel mode, time, checkpoint order and settle once',()=>{
  for(const [i,spec] of contracts.entries()){
    const {w,a,r,act}=setup()
    act(a,'job',i)
    for(const [j,goal] of spec.steps.entries()){
      const v=goal.mode==='drive'?w.vehicles[0]:w.craft.find(c=>c.kind===(goal.mode==='air'?'heli':'boat'))
      Object.assign(a,{x:goal.x,z:goal.z,vehicle:null,seat:0,y:0,airborne:goal.mode==='walk'})
      runJobs(r,1200)
      assert.equal(a.job.index,j)
      if(goal.mode!=='walk'){
        a.vehicle=v.id;v.y=goal.mode==='air'?33:0
      }else a.airborne=false
      runJobs(r,1500)
    }
    assert.equal(a.job,null)
    const money=1_000_000+spec.reward*(i?1:1.25)
    assert.equal(a.money,money)
    act(a,'reward',99999);runJobs(r,4000)
    assert.equal(a.completed,1)
    assert.equal(a.money,money)
    act(a,'job',i);runJobs(r,500000)
    assert.equal(a.job,null);assert.equal(a.completed,1)
    act(a,'job',i);a.hp=0;runJobs(r,1100)
    assert.equal(a.job,null)
  }
})

test('a full three-stop courier run with walking inputs pays the bonus once',()=>{
  const w=new World(),room={world:w,members:new Map()},p=w.add('q','快遞')
  command(room,p.id,'job',0,1000)
  for(const [x,z] of [[31,-8],[0,-7.75],[0,48],[-24,48],[-25,39.7],[-32,38.3]]){
    for(let i=0;i<600&&Math.hypot(x-p.x,z-p.z)>.4;i++){
      w.input(p.id,{x:x-p.x,z:z-p.z,sprint:true,yaw:Math.atan2(x-p.x,z-p.z)})
      w.step(1/30)
      runJobs(room,1000+1000*w.time)
    }
    assert.ok(Math.hypot(x-p.x,z-p.z)<=.4)
  }
  assert.equal(p.job,null);assert.equal(p.completed,1);assert.equal(p.money,1_000_550)
})
test('co-op protects absent participants and only pays players who completed every stop',()=>{
  const {w,a,b,r,act}=setup()
  for(const p of [a,b]){act(p,'squad',true);act(p,'job',0)}
  act(a,'job',1);act(b,'pin',{x:1e9,z:4});assert.equal(b.pin,null)
  const saved=w.disconnect(b.id);r.members.set('b',{saved})
  const travel=p=>{for(const step of contracts[0].steps){p.x=step.x;p.z=step.z;runJobs(r,3000)}}
  travel(a);assert.equal(a.money,1_000_000)
  assert.ok(w.restore(saved));r.members.delete('b')
  travel(b);runJobs(r,4000)
  assert.equal(a.money,1_000_638);assert.equal(b.money,a.money)
  assert.equal(a.job,null);assert.equal(b.job,null)
  assert.equal(w.events.filter(e=>e.type==='reward').length,2)
})
test('pricing, order, eligibility, cooldown and receipt persistence of tuning and timed runs',async t=>{
  const {a,b,w,act}=setup()
  const buy=()=>act(a,'tune',{kind:'sport',level:1})
  a.money=4000;buy();assert.equal(a.money,4000)
  a.garage=['sport'];buy();assert.equal(a.money,4000)
  a.completed=1
  assert.ok(nearbyBays(a).length>0)
  act(a,'summon','sport')
  const v=w.vehicles.find(v=>v.owner===a.id),speed=vehiclePerformance(v).speed
  buy();buy()
  assert.equal(a.money,2750);assert.equal(v.mod,1)
  assert.ok(vehiclePerformance(v).speed>speed)
  act(a,'summon','sport')
  assert.equal(w.vehicles.find(u=>u.owner===a.id),v)
  act(a,'job',3)
  const db=await accounts({file:':memory:'});t.after(db.close)
  const first=await db.open('a')
  const receipt=await first.save(a,true)
  const loaded=await db.open('a',receipt)
  loaded.restore(b)
  assert.deepEqual(b.mods,{sport:1})
  assert.equal(b.completed,1);assert.equal(b.money,2750)
  assert.deepEqual(b.job,a.job)
})
test('road directions connect central streets to the outer loop and can avoid the primary corridor',()=>{
  const a={x:0,z:0},b={x:288,z:288}
  const primary=route(a,b)
  assert.ok(primary.length>3)
  for(let i=1;i<primary.length;i++)assert.ok(primary[i].x===primary[i-1].x||primary[i].z===primary[i-1].z)
  assert.notDeepEqual(primary,route(a,b,true))
  assert.deepEqual(mapPoint(mapBox(false),.5,.5),{x:0,z:29})
})
test('audio pan follows the listener, dampens across walls and reflects in covered areas',()=>{
  const p={x:0,y:0,z:0}
  const side={x:3,y:0,z:0}
  assert.equal(acoustics(p,0,side).pan,-1)
  assert.equal(acoustics(p,Math.PI,side).pan,1)
  const shop={x:16,y:0,z:-13}
  assert.ok(acoustics(shop,0,{x:22,y:0,z:-13}).room)
  assert.ok(acoustics(shop,0,{x:22,y:0,z:-13}).block)
  assert.ok(!acoustics(shop,0,{x:16,y:0,z:-7}).block)
})
