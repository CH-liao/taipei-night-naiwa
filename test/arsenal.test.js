import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3,PerspectiveCamera} from 'three'
import {sector,choice} from '../public/wheel.js'
import {recoilMotion,surface} from '../public/feedback.js'
import {poseTrack,followCamera} from '../public/camera.js'
import {World} from '../sim.js'
import {person} from '../public/people.js'
import {traceScene,craftSpecs as craftStats,seatPose} from '../public/rules.js'

test('eight clockwise sectors, centre cancellation, locked slots and dead or seated players',()=>{
  for(let i=0;i<8;i++)for(const offset of [-.36,0,.36]){
    const a=i*Math.PI/4+offset
    assert.equal(sector(102*Math.sin(a),-102*Math.cos(a),140),i)
  }
  const me={hp:100,inventory:[{},null,{}],weapon:2}
  assert.equal(sector(5,2,100),-1)
  assert.equal(choice(me,0),0)
  for(const i of [-1,1,2,3,4,5,6,7,8])assert.equal(choice(me,i),null)
  assert.equal(choice({...me,hp:0},0),null)
  assert.equal(choice({...me,vehicle:'v3'},0),null)
  assert.equal(choice(null,0),null)
})

test('projected centre, round and muzzle align to the aimed direction, recoil always recovers',()=>{
  const w=new World(),p=w.add('p1','甲')
  w.act(p.id,'equip',2)
  w.input(p.id,{aim:true,fire:true,yaw:Math.PI,pitch:-.09})
  w.step(1/30)
  const shot=w.events.find(e=>e.type==='shot')
  assert.ok(Math.abs(shot.tx-shot.x)<1e-6)
  assert.ok(Math.abs((shot.ty-shot.y)/(shot.z-shot.tz)-Math.tan(-.09))<1e-6)
  assert.equal(shot.targetId,w.shops[0].clerk)
  const m=person(p)
  const strengths=new Set()
  for(let i=2;i<=6;i++){
    m.userData.update({...p,weapon:i,aim:true,yaw:0,action:'aim',pitch:0},0,.016)
    const tip=m.userData.barrel(new Vector3())
    assert.ok(tip.z>.56&&tip.y>1.12&&tip.y<1.73)
    strengths.add(recoilMotion(i,.05,false))
    assert.ok(recoilMotion(i,.05,true)<recoilMotion(i,.05,false))
    assert.equal(recoilMotion(i,1,false),0)
  }
  assert.equal(strengths.size,5)
})

test('road stops a downward shot and surface cues exclude missed and living targets',()=>{
  const {end}=traceScene({},{x:0,y:1.42,z:0},{x:0,y:-.8,z:.6},64,[],[])
  assert.ok(Math.abs(end.y)<1e-6)
  const cars=new Map([['v1',{}]])
  const event={type:'shot',weapon:2,x:0,y:1.42,z:0,tx:end.x,ty:end.y,tz:end.z}
  assert.equal(surface(event,cars,64),'road')
  assert.equal(surface({...event,ty:2},cars,64),'stone')
  assert.equal(surface({...event,targetId:'v1'},cars,64),'metal')
  assert.equal(surface({...event,targetId:'p2'},cars,64),undefined)
  assert.equal(surface({...event,tz:64},cars,64),undefined)
})

test('thrown grenades stay visible when a player joins mid-flight without yaw data',()=>{
  const track=poseTrack(),items=new Map([['g1',{x:1,y:2,z:3}]])
  for(const tick of [0,2,4]){
    items.get('g1').z+=1
    const p=track(items,tick/30,{tick,received:1000*tick/30}).get('g1')
    assert.ok([p.yaw,p.x,p.y,p.z].every(Number.isFinite))
  }
})

test('wide craft fit the narrow chase view including the tail at takeoff',()=>{
  const w=new World()
  for(const v of w.craft.filter(v=>v.kind!=='hoverbike')){
    const camera=new PerspectiveCamera(72,587/669,.035,330),{w:width,d}=craftStats[v.kind]
    const follow=followCamera(camera)
    Object.assign(v,{x:0,z:0,y:30,yaw:0})
    follow(seatPose(v,0),{vehicle:v.id,kind:v.kind,seat:0},{pitch:-.28,yaw:0},new Map(),1/60,new Map([[v.id,v]]))
    camera.updateMatrixWorld()
    for(const sign of [-1,1]){
      const tail=new Vector3(sign*width/2,v.y,v.z-d/2).project(camera)
      assert.ok(Math.abs(tail.x)<.94&&Math.abs(tail.y)<.86,v.kind)
    }
  }
})

test('persistent weapon clocks and final hull loss use a single source for all 60 hulls',async()=>{
  const {WEAPON,weapons}=await import('../public/arsenal.js')
  const {fleetSpecs}=await import('../public/rules.js')
  const {vehicleArmor,absorption}=await import('../vehicle-armor.js')
  assert.deepEqual(Object.values(WEAPON),weapons.map((_,k)=>k))
  const gun=weapons[WEAPON.GATLING],rpg=weapons[WEAPON.ROCKET]
  assert.deepEqual([gun.rate,gun.reload,rpg.rate,rpg.reload],[1/36,49/15,16/15,32/15])
  const kinds=Object.keys(fleetSpecs)
  assert.equal(kinds.length,60)
  assert.deepEqual(Object.keys(vehicleArmor).sort(),kinds.sort())
  for(const kind of kinds)for(const key of Object.keys(vehicleArmor.tank))
    assert.ok(Number.isFinite(vehicleArmor[kind][key]),kind+' '+key)
  const tank={kind:'tank'}
  assert.equal(absorption(tank,'bullet'),.21)
  assert.ok(Math.abs(gun.damage*absorption(tank,'gatling')-7.1415)<1e-9)
  assert.equal(rpg.damage*absorption(tank,'rocket'),178.5)
  assert.equal(Math.ceil(fleetSpecs.tank.hp/(rpg.damage*absorption(tank,'rocket'))),Math.ceil(fleetSpecs.tank.hp/178.5))
})
