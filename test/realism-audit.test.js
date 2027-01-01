// Standalone acceptance pass. All sessions are local World instances.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {fleetSpecs,moveBody} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'
import {sites} from '../public/exploration.js'
import {campusPOIs} from '../public/campus.js'
import {ground} from '../public/map.js'
import {movePlayer} from '../public/locomotion.js'
import {report,responseStep,patrolTarget} from '../response.js'
import {facilityStrike} from '../east-watch.js'
import {flightLine} from '../public/east-post.js'

import {bridgeY,riverZ} from '../public/world-regions.js'
import {blockedByWall} from '../public/driving.js'
import {roadSpecs as groundFleet} from '../public/rules.js'

test('both bridge crests accept long vehicles but the same steel deck still stops an underpass strike',()=>{
  let checked=0
  for(const z of riverZ)for(const side of [-1,1]){
    const lip=side<0?-264:-72
    for(const [kind,spec] of Object.entries(groundFleet)){
      for(let i=0;i<60;i++){
        const x=lip+side*(6-.12*i)
        const v={kind,x,y:bridgeY(x),z,yaw:-side*Math.PI/2}
        assert.ok(!blockedByWall(v,spec),kind+' '+x+' '+z)
        checked++
      }
    }
    const low={kind:'bus',x:lip-20*side,z,yaw:0,y:10}
    assert.ok(blockedByWall(low,groundFleet.bus))
    assert.ok(!blockedByWall({...low,y:5},groundFleet.bus))
  }
  assert.equal(checked,4*2*39*60)
})

test('86 campus and 72 venue arrivals fit a standing capsule and allow walking',()=>{
  const places=sites.flatMap(s=>s.floors.map(f=>({...s.landing,y:f.y,name:s.id+' '+f.label})))
  assert.equal(places.length,72)
  assert.equal(campusPOIs.length,86)
  for(const {name,x,z,y=ground(x,z)} of [...places,...campusPOIs]){
    const p={hp:100,x,y,z,stamina:100,vy:0}
    assert.ok(moveBody(p,0,0,.32,1.76),name)
    let best=0
    for(let j=0;j<8;j++){
      const a={...p},angle=j*Math.PI/4
      for(let i=0;i<12;i++)movePlayer(a,{x:Math.sin(angle),z:Math.cos(angle)},dt,[],[],{})
      if(Math.abs(a.y-p.y)<.4)best=Math.max(best,Math.hypot(a.x-p.x,a.z-p.z))
    }
    assert.ok(best>.66,name)
  }
})

test('a hit on a player vehicle does not count as a base strike or police incident',()=>{
  const w=new World(),p=w.add('solo','guest')
  const b=flightLine[0],end={x:b.x-24,y:1,z:b.z}
  Object.assign(p,{x:b.x,y:0,z:b.z})
  p._.trespass=true
  const hull=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats.some(Boolean))
  hull.owner='offline-target'
  hull.seats[0]='offline-target'
  const old=hull.hp
  for(let i=0;i<8;i++){
    w.time+=.53
    w.shot(p,5,{x:p.x,y:1,z:p.z},end,hull)
    w.dent(hull,5,p,end,'bullet')
    responseStep(w,p,.53)
  }
  assert.ok(hull.hp<old)
  assert.equal(p.wanted,0)
  assert.equal(p.dispatch,0)
  assert.ok(!p._.reports&&!p._.retaliateUntil&&!p._.facilityHits)
  for(let i=0;i<4;i++){w.time+=.53;facilityStrike(w,p,end)}
  assert.ok(p._.retaliateUntil>w.time)
  assert.equal(p.wanted,0)
})

test('five levels, dispatch, broken sight, loss of air support, cooling and withdrawal',()=>{
  const w=new World(),p=w.add('solo','guest')
  const officer=w.npcs.find(n=>n.role==='cop')
  Object.assign(p,{x:0,y:0,z:144,protect:0})
  Object.assign(officer,{x:0,y:0,z:140,vehicle:null})
  officer._.asleep=false
  w.npcs=[officer]
  w.seesDanger=()=>true
  let i=0
  for(const [index,points] of [4,6,9,13,19].entries()){
    while(i<points)report(w,p,1,{...officer,role:'ped',id:'victim'+i++})
    assert.equal(p.wanted,index+1)
  }
  assert.equal(p.dispatch,0)
  w.time+=2.6;responseStep(w,p,.1)
  assert.ok(p.airWatch&&patrolTarget(w,officer,75).visible)
  w.seesDanger=()=>false
  p.x=5
  assert.equal(patrolTarget(w,officer,75).point.x,0)
  responseStep(w,p,30)
  assert.ok(!p.dispatch&&!p.airWatch&&!patrolTarget(w,officer,75))
  w.npcs=[]
  for(let j=0;j<920;j++)w.step(dt)
  assert.equal(p.wanted,0)
  assert.ok(!p._.guarded)
})

for(const [kind,s] of Object.entries(fleetSpecs))if(!s.facility)
  test('F approach, side damage and normal F dismount · '+kind,()=>{
    const w=new World(),p=w.add('guest','Local')
    const v=w.act(p.id,'callCraft',kind),e=w.events.findLast(a=>a.type==='craftDelivery')
    function transfer(){
      w.act(p.id,'enter')
      for(let i=0;p.transfer&&i<320;i++)w.step(dt)
      assert.ok(!p.transfer)
    }
    Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:Math.atan2(v.x-e.x,v.z-e.z)})
    transfer()
    assert.equal(p.vehicle,v.id)
    const c=Math.cos(v.yaw),b=Math.sin(v.yaw)
    w.dent(v,.21*s.hp,null,{x:v.x-s.w*.49*c,y:v.y+.41,z:v.z+s.w*.49*b},'collision')
    assert.ok(v.damage.left>0)
    // Give the two magnetic bikes time to settle onto their cushions.
    const settle=kind==='maglev'||kind==='lumen'?65:6
    for(let i=0;i<settle;i++){w.input(p.id,{});w.step(dt)}
    transfer()
    assert.ok(!p.vehicle&&!v.seats[0]&&p.hp>0)
  })
