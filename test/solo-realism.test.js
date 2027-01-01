import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {report,responseStep,patrolTarget} from '../response.js'
import {roadConditions} from '../public/road-step.js'
import {streetProps} from '../public/roadside.js'
import {scenic} from '../public/scenic-roads.js'
import {roadSurface} from '../public/powertrain.js'
import {ground,nearbyWalls} from '../public/map.js'
import {cityTime} from '../public/urban.js'
import {swell} from '../public/swell.js'
import {swingDuration,strikePeak} from '../public/stance.js'
import {fireInterval} from '../public/arsenal.js'
import {recoilBurst} from '../public/feedback.js'
import {sites} from '../public/exploration.js'
import {decor} from '../public/world-regions.js'
import {deckPatches} from '../public/research-decks.js'

function scene(){
  const w=new World(),p=w.add('solo','solo')
  Object.assign(p,{x:0,y:0,z:144,protect:0,yaw:0})
  w.vehicles=[];w.craft=[]
  const cop=w.npcs.find(n=>n.role==='cop'&&!n.job)
  Object.assign(cop,{x:0,y:0,z:141,hp:100,vehicle:null,yaw:0})
  cop._.asleep=false
  w.npcs=[cop]
  return {w,p,cop}
}
test('no player-only damage channel starts a report, even with a patrol looking straight at it',()=>{
  const {w,p}=scene()
  // Detached target fixture, no second guest or network connection.
  const target={...p,_:{},id:'fixture',z:145,helmet:0,armor:0}
  for(const contact of [{weapon:5},{weapon:0},{cause:'vehicle'},{cause:'mounted'},{blast:8}]){
    for(let i=0;i<18;i++){
      target.hp=100
      w.hurt(target,10,p,0,contact)
      assert.ok(target.hp<100)
      w.time+=.12
      responseStep(w,p,.12)
    }
  }
  assert.equal(p.wanted,0)
  assert.equal(p.dispatch,0)
  assert.equal(p._.reports,undefined)
  assert.ok(!p._.guarded)
})
test('isolated minor incidents, visibility, delayed dispatch and last known position',()=>{
  const {w,p,cop}=scene()
  const victim={...cop,role:'ped',id:'civilian'}
  w.seesDanger=()=>false
  report(w,p,5,victim)
  assert.equal(p.wanted,0)
  w.seesDanger=()=>true
  for(let j=0;j<8;j++)report(w,p,1,victim)
  assert.equal(p.wanted,0)
  assert.equal(p._.reports.length,1)
  w.time+=25
  for(let j=0;j<4;j++)report(w,p,1,{...victim,id:'n'+j})
  assert.equal(p.wanted,1)
  assert.equal(p.dispatch,0)
  w.time+=2.6
  responseStep(w,p,.1)
  assert.ok(p.dispatch)
  assert.ok(!patrolTarget(w,cop,75,true))
  assert.equal(patrolTarget(w,cop,75).visible,true)
  w.seesDanger=()=>false
  p.x=6
  assert.equal(patrolTarget(w,cop,75).point.x,0)
  responseStep(w,p,12)
  assert.equal(p.dispatch,0)
  assert.ok(!patrolTarget(w,cop,75))
})
test('outer post stays peaceful even at five stars and entering a secure zone has a grace period',()=>{
  const w=new World(),p=w.add('solo','solo')
  Object.assign(p,{x:1503,y:0,z:-624,wanted:5})
  w.watch()
  w.time+=90;w.watch()
  assert.equal(p._.guarded,false)
  Object.assign(p,{x:1602,z:-888});w.watch()
  w.time+=11.9;w.watch();assert.equal(p._.guarded,false)
  w.time+=.2;w.watch();assert.equal(p._.guarded,true)
  p.x=1490;w.watch();assert.equal(p._.guarded,false)
})
test('every sampled scenic road is paved, wet film drains, pressure loss unbalances grip',()=>{
  for(const road of scenic)for(const {x,z} of road){
    const v={x,z,y:ground(x,z),kind:'sedan'}
    assert.ok(!['grass','gravel','mud','sand'].includes(roadSurface(v,0)))
    assert.ok(!['grass','gravel','mud','sand'].includes(roadSurface(v,1)))
  }
  assert.equal(cityTime(130).rain,0)
  assert.ok(cityTime(130).wetness>cityTime(145).wetness)
  assert.equal(cityTime(173).wetness,0)
  const v={kind:'sedan',x:0,y:0,z:144,yaw:0,_:{}}
  roadConditions(v,0)
  assert.equal(v._.split,0)
  const full=v._.grip
  v.pressure=[0,1,1,1]
  roadConditions(v,0)
  assert.ok(v._.grip<full&&v._.split&&v._.frontBias)
})
test('new street items sit off the carriageway and outside solid walls',()=>{
  for(const p of streetProps.slice(31)){
    assert.equal(ground(p.x,p.z),p.y)
    assert.ok(Math.abs(p.x%48)>6)
    assert.ok(!nearbyWalls(p.x,p.z).some(b=>b.base<1&&b.base+b.h>0&&
      Math.abs(b.x-p.x)<b.w/2+p.radius&&Math.abs(b.z-p.z)<b.d/2+p.radius),p.id)
  }
})
test('all venue floor finishes use finite slabs and keep the mall opening',()=>{
  for(const s of sites)for(const {y} of s.floors){
    const a=decor.find(a=>a.kind==='explore'&&a.id===s.id&&a.y===y)
    assert.ok(a)
    const patches=deckPatches(a)
    assert.ok(patches.length,s.id+' '+y)
    for(const [x,z,w,d] of patches){
      assert.ok(Number.isFinite(x+z+w+d)&&w>0&&d>0)
      if(s.id==='mall'&&y===7)assert.ok(Math.abs(s.x-x)>=w/2||Math.abs(s.z-z)>=d/2)
    }
  }
})
test('swell reverses roll and pitch with heading, preserving heave',()=>{
  const hull={w:2,d:6},v={x:13,z:7,swell:.4,yaw:.71}
  const a=swell(v,hull,.1),b=swell({...v,yaw:v.yaw+Math.PI},hull,.1)
  assert.ok(Math.abs(a.bank+b.bank)+Math.abs(a.pitch+b.pitch)+Math.abs(a.heave-b.heave)<1e-8)
  assert.ok(Math.abs(a.bank)+Math.abs(a.pitch)>.001)
})
test('each melee attack recovers between contact and next swing, bursts reset on pause or swap',()=>{
  for(const k of [0,1,9,10])for(const heavy of [true,false]){
    const t=swingDuration(k,heavy)
    assert.ok(t>strikePeak(k,heavy,2)&&t<fireInterval(k,heavy))
  }
  assert.ok(recoilBurst(2,.05,true)>2)
  assert.equal(recoilBurst(3,.35,true),0)
  assert.equal(recoilBurst(3,.02,false),0)
})
