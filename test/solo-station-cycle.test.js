import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {gunOf,stations,hasSecondary,guided} from '../public/gunnery.js'
import {stationStep,mountedInput} from '../mounted-guns.js'
const dt=1/30
for(const kind of Object.keys(stations))for(const coax of hasSecondary(kind)?[false,true]:[false]){
  test('uninterrupted trigger for 120 ticks · '+kind+(coax?' MG':''),()=>{
    const w=new World(()=>.5),p=w.add('p','測試')
    const v=w.act(p.id,'callCraft',kind)
    Object.assign(v,{x:620,y:0,z:-940,yaw:Math.PI/2,coax,extension:1})
    w.board(p,v,0,true)
    w.actors=[p]
    assert.equal(v.seats[0],p.id)
    const gun=gunOf(v)
    assert.equal(gun.interval,0)
    assert.equal(gun.reload,0)
    for(let tick=0;tick<120;tick++){
      w.time+=dt
      const state={fire:true,trigger:tick}
      mountedInput(p,state,{yaw:v.yaw,coax})
      p._.input=state;p._.last=w.time
      w.events=[]
      stationStep(w,v,[v],dt)
      assert.equal(w.events.filter(e=>e.type==='mounted').length,1)
      assert.equal(v.gunWait,0)
      assert.equal(v.reloadSlot,null)
    }
  })
}

test('UFO trades damage and reach for hovering and manual aim',()=>{
  const gun=stations.ufo.gun
  assert.equal(guided('ufo'),false)
  assert.equal(hasSecondary('ufo'),false)
  assert.equal(gun.radius,0)
  assert.ok(gun.damage<stations.heli.gun.damage&&gun.structure<stations.heli.gun.structure)
  for(const distance of [100,145,165]){
    const w=new World(),p=w.add('a','solo'),v=w.act(p.id,'callCraft','ufo')
    Object.assign(v,{x:300,y:0,z:-940,yaw:Math.PI/2,extension:1})
    const u=w.loanVehicle('sedan',{x:300+distance,z:-940,y:0,yaw:0})
    w.npcs=[];w.vehicles=[u];w.craft=[v]
    w.board(p,v,0,true)
    w.input(p.id,{yaw:v.yaw,pitch:0,fire:true})
    w.step(dt)
    const shot=w.events.find(e=>e.type==='mounted')
    assert.ok(shot.pulse)
    assert.equal(shot.targetId===u.id,distance<155)
    assert.ok(Math.hypot(shot.tx-shot.x,shot.ty-shot.y,shot.tz-shot.z)<=155.001)
  }
})
