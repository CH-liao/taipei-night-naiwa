import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,resetDrive} from '../public/driving.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {roadSpecs,craftSpecs} from '../public/rules.js'
import {water} from '../public/map.js'
import {driverPrediction} from '../public/driver-prediction.js'
import {World} from '../sim.js'

const push={z:1,sprint:true},cruise={z:1}
const dt=1/60
const land=(kind)=>{const v={kind,x:-448,y:0,z:-767,yaw:0};resetDrive(v);return v}
const sky=(kind)=>{
  const wet=craftSpecs[kind].marine||kind==='boat'
  const v=parkedCraft({kind,yaw:0,x:wet?water[0].x:320,y:wet?water[0].y:190,z:-700},0)
  v.grounded=wet
  return v
}
const fly=(v,i,d)=>navigate(v,i,d,[],()=>assert.fail('unexpected collision'),()=>true)

for(const [fleet,step,fresh] of [[roadSpecs,drive,land],[craftSpecs,fly,sky]]){
  for(const kind of Object.keys(fleet))test(kind+' • extra forward thrust starts in the first frame, brake and reverse stay independent',()=>{
    const a=fresh(kind),b=fresh(kind)
    for(let j=0;j<30;j++){step(a,cruise,dt);step(b,cruise,dt)}
    const initial=a.speed
    step(a,push,dt);step(b,cruise,dt)
    assert.ok(a.speed>b.speed&&b.speed>=initial,kind+' '+[initial,a.speed,b.speed])
    const separate=structuredClone(a)
    step(a,push,2*dt)
    step(separate,push,dt);step(separate,push,dt)
    assert.ok(Math.abs(a.speed-separate.speed)<.001)
    for(let j=0;j<45;j++)step(a,push,dt)
    const boosted=a.speed
    step(a,cruise,dt)
    assert.ok(Math.abs(a.speed-boosted)<1,'release has bounded speed change')
    // The same Space input is climb on aircraft and surface braking on
    // cars, boats and the maglev. A submarine uses it to surface.
    const hop=['buggy','military','dirtbike','mammoth'].includes(kind)
    const brakes=step===drive&&!hop||kind==='maglev'||kind==='boat'||(fleet[kind].marine&&kind!=='sub')
    for(const i of [{z:0},{z:-1},{z:1,brake:true,jump:true}]){
      const normal=structuredClone(b),held=structuredClone(b)
      step(normal,i,dt);step(held,{...i,sprint:true},dt)
      if(i.jump&&!brakes){
        assert.ok(held.speed>normal.speed,'climb or launch with forward boost')
        if(hop)assert.ok(normal.braking&&!held.braking)
        else assert.ok(held.vy>=normal.vy-.001)
      }else assert.ok(Math.abs(normal.speed-held.speed)<1e-7,'no extra thrust when braking or reversing')
    }
  })
}

test('road overdrive releases progressively even at the limiter, with no negative input or instant cut',()=>{
  for(const kind of ['apex','f1','sedan','tank','bike']){
    const v=land(kind),limit=roadSpecs[kind].speed
    v.speed=limit
    for(let i=0;i<180;i++)drive(v,push,dt)
    assert.ok(v.speed>limit&&v.speed<=limit*1.07)
    const high=v.speed
    drive(v,cruise,dt)
    assert.ok(v.speed<high&&v.speed>high-.061)
    for(let i=0;i<200;i++)drive(v,cruise,dt)
    assert.ok(v.speed<=limit+.001)
  }
})

test('server and driver predict the same shift edge at 30/60/120 Hz without a new packet',()=>{
  for(const hz of [30,60,120]){
    const w=new World(),p=w.add('p','駕駛')
    const v=w.vehicles.find(u=>u.kind==='apex'&&!u.seats[0])
    Object.assign(v,land('apex'))
    w.vehicles=[v];w.npcs=[];w.craft=[]
    w.board(p,v,0)
    for(let i=0;i<15;i++){w.input(p.id,cruise);w.step(1/30)}
    const local=driverPrediction()
    local.receive(p,0,w.tick,true,[v])
    const base=structuredClone({...v,_:null})
    drive(base,cruise,1/hz)
    const first=local.frame(1/hz,push,p,1000/hz)
    assert.ok(first.speed>base.speed)
    for(let i=1;i<hz/30;i++)local.frame(1/hz,push,p,(i+1)*1000/hz)
    w.input(p.id,push);w.step(1/30)
    assert.ok(Math.abs(first.speed-v.speed)<.002)
  }
})
