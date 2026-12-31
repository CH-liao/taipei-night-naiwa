import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parkedCraft} from '../public/flight.js'
import {marine,craftSpecs} from '../public/rules.js'
const kinds=Object.keys(craftSpecs).filter(k=>!marine(k))

function dismount(kind,y,x=420,z=-940,deck=null,seat=0){
  const w=new World(),p=w.add('pilot','Test'),v=parkedCraft({kind,x,z,yaw:0},756)
  Object.assign(v,{y,grounded:false})
  w.craft=deck?[v,deck]:[v]
  w.actors=[p];w.vehicles=[];w.npcs=[]
  w.board(p,v,seat,true)
  if(seat)v.seats[0]='driver'
  p._.lock=p.protect=0
  const tick=()=>{w.time+=1/30;w.input(p.id,{});w.playerStep(p,1/30)}
  w.act(p.id,'enter')
  for(let i=0;i<6;i++) tick()
  assert.equal(p.vehicle,v.id,kind)
  w.act(p.id,'enter')
  assert.ok(!p.vehicle&&v.seats[seat]===null,kind)
  return {p,w,land(){
    for(let i=0;i<40;i++){
      tick()
      assert.ok(!p.parachute&&!p.skydive&&!p.canopy,kind)
    }
    assert.ok(!p.airborne&&!w.events.some(e=>e.type==='canopyOpen'),kind)
  }}
}

test('F uses a natural short fall on every aerial mount, retaining high exits',()=>{
  for(const kind of kinds){
    const {p,land}=dismount(kind,2)
    assert.ok(p.airborne&&!p.parachute&&p.y===2,kind)
    land()
    assert.equal(p.y,0,kind)
    assert.equal(p.hp,100,kind)
    const high=dismount(kind,14)
    assert.ok(high.p.parachute&&high.p.airborne,kind)
  }
})
test('five metre boundary respects existing fall damage and passenger rules',()=>{
  const {p,land}=dismount('heli',5,420,-940,null,1)
  land()
  assert.equal(p.hp,87)
  assert.ok(dismount('heli',5.01).p.parachute)
  assert.ok(dismount('heli',50).p.skydive)
})
test('roof edges prefer the short drop and bridges use the deck, not sea level',()=>{
  for(const [x,z,h] of [[1020,-300,76.4],[991,-300,76.4],[-125,432,13.2],[-1530,36,.4]]){
    const {p,land}=dismount('heli',h+2,x,z)
    land()
    assert.equal(p.y,h)
    assert.equal(p.hp,100)
    assert.ok(!p.swimming)
  }
})
test('over the river and beneath the bridge low flyers enter water once',()=>{
  for(const z of [20,432]){
    const {p,w,land}=dismount('heli',4,-125,z)
    land()
    assert.equal(p.hp,100)
    assert.ok(p.swimming)
    assert.equal(w.events.filter(e=>e.type==='splash').length,1)
  }
})
test('H pad is a landing surface for the dismount over both land and ocean',()=>{
  for(const [x,z] of [[420,-940],[-125,20]]){
    const deck=parkedCraft({kind:'skyfort',x,z:z-5,yaw:0},757)
    deck.y=32
    const {p,land}=dismount('heli',37,x,z,deck)
    land()
    assert.equal(p.y,35.09)
  }
})
