import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,resetDrive} from '../public/driving.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {fleetSpecs,roadSpecs,craftSpecs} from '../public/rules.js'
import {flies} from '../public/flight-input.js'
import {water} from '../public/map.js'
// Stock chassis from rest, open water / dry road / level flight. Hold
// position for aircraft to avoid scenery and integrate horizontal travel.
function sprint(kind,boost){
 const road=roadSpecs[kind],wet=craftSpecs[kind]?.marine||kind==='boat',dt=1/60
 const start={kind,x:wet?water[0].x:400,y:road?0:wet?water[0].y:120,z:wet?water[0].z:-920,yaw:0}
 const v=road?{...start,hp:road.hp,surface:'asphalt'}:parkedCraft(start,0)
 if(road)resetDrive(v);else Object.assign(v,{...start,grounded:wet,speed:0,vy:0,ignition:true,rpm:1})
 const input={z:1,x:0,sprint:boost,flight:flies(kind),yaw:0,pitch:0}
 let a,b,c,d=0
 for(let i=1;i<=60*70;i++){
  const last=v.speed
  if(road)drive(v,input,dt)
  else{Object.assign(v,start);navigate(v,input,dt,[],()=>{},()=>true)}
  const speed=v.speed,delta=dt*(last+speed)/2
  if(!a&&speed>=100/3.6)a=dt*(i-(speed-100/3.6)/(speed-last))
  if(!b&&speed>=200/3.6)b=dt*(i-(speed-200/3.6)/(speed-last))
  if(!c&&d+delta>=400)c=dt*(i-1+(400-d)/delta)
  d+=delta
  if(c&&(b||i>1500))break
 }
 return {kind,launch:a,high:b,metres400:c}
}

for(const boost of [false,true])test('stock dragster leads the fleet from rest, boost='+boost,t=>{
  const rows=Object.keys(boost?roadSpecs:fleetSpecs).map(k=>sprint(k,boost))
  for(const metric of ['launch','high','metres400']){
    const ranked=rows.filter(x=>x[metric]).sort((x,y)=>x[metric]-y[metric])
    t.diagnostic([metric,ranked.length,...ranked.slice(0,2).map(x=>x.kind+' '+x[metric].toFixed(3))].join(' '))
    assert.equal(ranked[0].kind,'dragster')
    assert.ok(ranked[0][metric]<ranked[1][metric])
    if(metric==='metres400')assert.equal(ranked.length,rows.length)
  }
})
test('dragster parachute adds sustained drag and retracts after a full stop',()=>{
  const car=mode=>{
    const v={kind:'dragster',x:0,y:0,z:0,yaw:0}
    resetDrive(v)
    return Object.assign(v,{speed:80,mode})
  }
  const open=car(1),closed=car(0)
  for(let i=0;i<60;i++)for(const v of [open,closed])drive(v,{brake:true},1/60)
  assert.ok(open.deploy>.95&&open.speed<closed.speed-8)
  for(let i=0;i<240;i++)drive(open,{brake:true},1/60)
  assert.equal(open.speed,0)
  assert.equal(open.mode,0)
  assert.equal(open.deploy,0)
})
