import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {stations,guided,fighter} from '../public/gunnery.js'
import {roadSpecs,traceScene,moveBody} from '../public/rules.js'
import {drive,resetDrive,velocity,blockedByWall} from '../public/driving.js'
import {signalPosts} from '../public/map.js'
import {person} from '../public/people.js'
import {Vector3} from 'three'
const dt=1/30

for(const kind of Object.keys(stations).filter(guided))test(kind+' straight launch without a lock, no late acquisition or double fire',()=>{
  const w=new World(),p=w.add('p','pilot'),v=w.act(p.id,'callCraft',kind)
  Object.assign(v,{x:500,y:130,z:-830,yaw:0,grounded:false,extension:1,rpm:1})
  w.board(p,v,0,true)
  w.actors=[p];w.craft=[v];w.vehicles=[];w.npcs=[];w.events=[]
  for(let i=0;i<8;i++){
    w.time+=dt
    w.input(p.id,{yaw:0,pitch:0,aim:!fighter(kind),coax:fighter(kind),fire:true})
    w.flightLock(v,p,[v],dt)
  }
  const g=w.projectiles[0]
  assert.equal(w.projectiles.length,1)
  assert.equal(g.target,null)
  assert.equal(v.rounds,7)
  assert.equal(w.events.filter(e=>e.type==='launch').length,1)
  const v0={...g._.dir}
  for(let i=0;i<10;i++)assert.equal(w.boltStep(g,dt),true)
  assert.deepEqual(g._.dir,v0)
})

test('Xinyi signal yields to speed, not parking contact. A fall stays in one world and clears rays',()=>{
  const w=new World(),p=w.add('p','pilot')
  const v=w.act(p.id,'callCraft','sport')
  w.board(p,v,0,true)
  const pole=signalPosts.find(a=>a.x===54.85&&a.z===6.85)
  w.actors=[p];w.vehicles=[v];w.craft=[];w.npcs=[]
  const s=roadSpecs.sport
  for(const speed of [1,19]){
    resetDrive(v)
    Object.assign(v,{x:pole.x,y:0,z:pole.z-s.d/2-.08,yaw:0,speed})
    for(let i=0;i<14;i++){
      w.time+=dt;w.input(p.id,{z:0});w.carStep(v,dt)
    }
    assert.equal(w.poles.has(pole.id),speed>1)
  }
  assert.equal(w.events.filter(e=>e.type==='pole'&&e.pole===pole.id).length,1)
  w.poleStep(4)
  const a={x:pole.x,y:0,z:pole.z,yaw:0,kind:'sport'}
  assert.ok(blockedByWall(a,s))
  assert.equal(blockedByWall(a,s,null,undefined,w.poles),null)
  const ray=poles=>traceScene(p,{...a,z:a.z-1,y:1},{x:0,y:0,z:1},2,[],[],[],poles).end.z
  assert.ok(ray(new Map())<a.z&&ray(w.poles)>a.z+.9)
  assert.ok(moveBody(a,0,0,.2,1.75,w.poles))
  w.vehicles=[];w.actors=[];w.poleStep(31)
  assert.equal(w.poles.size,0)
})

const baseline={sport:8.01,apex:8.46,gt:7.43,rally:7.55,nova:6.99,viper:11.56,f1:10.81,gt1:9.25,dragster:1.18}
for(const [kind,before] of Object.entries(baseline))test(kind+' sustained high speed turns and release at 30,60,120 Hz',()=>{
  for(const hz of [30,60,120])for(const side of [-1,1]){
    const v={kind,mod:0,kit:0,hp:500,yaw:0}
    resetDrive(v);v.speed=40
    let x=0
    for(let i=0;i<hz;i++){
      drive(v,{x:-side,z:1,sprint:true},1/hz)
      x+=velocity(v).x/hz
    }
    assert.ok(x*side>before*1.2&&v.speed>30&&Math.abs(v.yaw)<1.2)
    for(let i=0;i<hz;i++)drive(v,{},1/hz)
    assert.ok(Math.abs(v.spin)<.04&&Math.abs(v.lateral)<.2)
  }
})

test('canopy opens progressively, banks into a glide and reefs on approach. Risers anchor at the shoulders and separate brake lines reach the hands',()=>{
  const p={id:'p',age:0,x:385,z:-940,y:20,weapon:0,hp:100,action:'parachute',parachute:true,speed:6.9,yaw:0}
  const m=person(p)
  function frame(age,y){
    Object.assign(p,{age,y});m.position.set(p.x,y,p.z)
    m.userData.update(p,age,dt)
    m.updateMatrixWorld()
    const wing=m.getObjectByName('ram-air')
    wing.geometry.computeBoundingBox()
    const cords=m.getObjectByName('risers').geometry.attributes.position
    if(wing.visible)for(const [side,i] of [['left',0],['right',2]]){
      const hand=m.getObjectByName(side+'Fist').getWorldPosition(new Vector3())
      const controls=m.getObjectByName('brake-lines').geometry.attributes.position
      const end=m.localToWorld(new Vector3().fromBufferAttribute(controls,i))
      const shoulder=m.localToWorld(new Vector3().fromBufferAttribute(cords,i))
      const arm=m.getObjectByName(side+'Fist').parent.parent.getWorldPosition(new Vector3())
      assert.ok(shoulder.distanceTo(arm)<.1)
      assert.ok(end.distanceTo(hand)<1e-5)
    }
    return wing.geometry.boundingBox.getSize(new Vector3()).x
  }
  const packed=frame(.02,20),partial=frame(.27,19),open=frame(.69,18)
  assert.ok(packed<partial&&partial<open&&open>5)
  for(let i=0;i<15;i++){p.x+=.21;frame(.7+i*dt,15)}
  assert.ok(m.getObjectByName('ram-air').rotation.z<-.14)
  assert.ok(frame(4,.28)<open*.3)
  m.userData.dispose()
})
