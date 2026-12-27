import test from 'node:test'
import assert from 'node:assert/strict'
import {replay} from '../tools/ox-contact.js'

test('Niu Lai plants the same pad during moving fire, reloading and aiming',()=>{
  for(const route of ['walk','reverse','left','right','sprint','diagonal','aim','crouch','turn']){
    const r=replay(route)
    assert.ok(r.strikes>=10&&r.pairs>90,route)
    assert.ok(r.p95<(route==='turn'?10:3),route+' drift '+r.p95)
    assert.ok(r.penetration<1e-6&&r.peakLift<.034,route)
    assert.ok(r.grip<1e-6,route)
  }
})

test('the first loaded hoof takes the sprint after stopping and reversing',()=>{
  for(const hz of [15,24,30,60,90,120]){
    const r=replay('brake',hz)
    assert.ok(r.strikes>=12&&r.pairs>=5,hz+' Hz contacts')
    assert.ok(r.p95<16&&r.max<45,hz+' Hz drift '+r.p95+' mm, peak '+r.max)
    assert.ok(r.peakLift<.034&&r.penetration<1e-6,hz+' Hz support height')
  }
})

test('both hoof axes clear the airport, mountain, car park and lower road grades',()=>{
  for(const route of ['airport','hill','parking','underpass'])for(const hz of [15,24,30,60,90,120]){
    const r=replay(route,hz)
    assert.ok(r.strikes>5&&r.pairs>10,route+' '+hz)
    assert.ok(r.penetration<1e-6&&r.peakLift<.034,route+' '+hz)
    assert.ok(r.grip<1e-6,route)
  }
})
