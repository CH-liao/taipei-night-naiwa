import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {World} from '../sim.js'
import {weapons,traceWall} from '../public/rules.js'
import {bridgeHeight,flyoverX} from '../public/map.js'
import {person,magazinePose} from '../public/people.js'
import {drawTime} from '../public/stance.js'
import {makeFrog} from '../public/frog.js'
import {frogPose,torsoPoint} from '../public/shape.js'
import {ejectsShell,nearMiss,scarNormal,shellStep} from '../public/feedback.js'

const state={id:'p1',hp:100,speed:0,weapon:0,yaw:0,pitch:0,age:1,action:'idle'}
const at=(model,name)=>model.getObjectByName(name).getWorldPosition(new Vector3())
const pose=(m,s,t=0)=>{
  m.userData.update({...state,...s},t,0)
  m.updateMatrixWorld(true)
}

for(let weapon=2;weapon<=6;weapon++)test('gun '+weapon+' · magazine, hand, chamber, wall and switch',()=>{
  const m=person(state),duration=weapons[weapon].reload/(weapon===4?6:1)
  const tip=()=>m.userData.barrel(new Vector3())
  pose(m,{weapon})
  const raised=tip(),home=at(m,'magazine')
  assert.ok(raised.z>.58&&m.userData.eject(new Vector3()).distanceTo(raised)<.9)
  for(const t of [.2,.33,.5,.68,.79]){
    const reload=duration*(1-t)
    pose(m,{weapon,reload})
    const clip=m.getObjectByName('magazine')
    assert.equal(clip.position.y,magazinePose(weapon,reload).y)
    assert.ok(at(m,'rightFist').distanceTo(at(m,'magazine'))<.078)
    if(t===.5)assert.ok(clip.position.y<magazinePose(weapon,0).y-.21)
  }
  pose(m,{weapon})
  assert.ok(home.distanceTo(at(m,'magazine'))<1e-6)
  pose(m,{weapon,muzzleGap:.3})
  assert.ok(tip().z<.31&&tip().y<raised.y-.42)
  pose(m,{weapon:0},1)
  pose(m,{weapon},1.1)
  assert.ok(tip().y<raised.y-.32)
  pose(m,{weapon},1.1+drawTime[weapon]+1e-4)
  assert.ok(tip().distanceTo(raised)<1e-6)
})

test('a single shotgun shell, one click per empty trigger, one bounce sound per casing',()=>{
  const w=new World(),p=w.add('p','a')
  w.vehicles=[];w.craft=[];w.npcs=[]
  Object.assign(p,{x:2,z:120})
  w.give(p,4,{ammo:1,reserve:0})
  for(const fire of [...Array(50).fill(true),false,true,true]){
    w.input('p',{fire})
    w.step(1/30)
  }
  assert.ok(w.events.filter(e=>e.type==='shot').length>1)
  assert.equal(w.events.filter(ejectsShell).length,1)
  assert.equal(w.events.filter(e=>e.type==='empty').length,2)
  for(const [x,z,y] of [[2,120,0],[16,-13.65,.8],[flyoverX,71,bridgeHeight(71)]]){
    const shell={position:{x,z,y:y+1.33},velocity:{x:0,y:1.84,z:0},life:2.4,bounces:0}
    let sounds=0
    for(let i=0;i<144;i++)if(shellStep(shell,1/60))sounds++
    assert.ok(shell.rest&&shell.bounces>=2)
    assert.equal(sounds,1)
    assert.ok(Math.abs(shell.position.y-y-.012)<.001)
  }
})

test('pass-by is limited to a real segment and scars follow the struck face',()=>{
  const shot={type:'shot',id:'a',weapon:6,x:0,y:1.45,z:-83,tx:0,ty:1.45,tz:35}
  const listener={id:'b',x:.25,y:0,z:0}
  assert.ok(nearMiss(shot,listener).level>.55)
  for(const e of [{tz:-.1},{z:1},{first:false},{weapon:1},{weapon:7},{targetId:'b'},{id:'b'}])
    assert.equal(nearMiss({...shot,...e},listener),undefined)
  const o={x:-31.5,y:1,z:-73.3},dz=traceWall(o,{x:0,y:0,z:1})
  assert.deepEqual(scarNormal({...o,tx:o.x,ty:1,tz:o.z+dz},'stone'),[0,0,-1])
  assert.deepEqual(scarNormal(shot,'road'),[0,1,0])
  assert.deepEqual(scarNormal(shot,'metal'),[0,0,-1])
})

test('hit region, guard and frightened passenger poses remain distinct',()=>{
  for(const impact of [0,Math.PI/2]){
    const m=person(state),p={hit:.24,impact}
    const a=[],b=[]
    for(const hitPart of ['head','arm','body','leg']){
      const hit={...p,hitPart}
      pose(m,hit)
      a.push([...m.getObjectByName('head').matrixWorld.elements,...at(m,'leftFist').toArray()].join())
      b.push(JSON.stringify(frogPose(hit).sides))
      if(hitPart==='head')assert.notEqual(frogPose(hit).turn,frogPose(p).turn)
    }
    assert.equal(new Set(a).size,4)
    assert.equal(new Set(b).size,3) // head has its own transform
  }
  const m=person(state),seat={seat:1,vehicle:'v1',kind:'sedan',action:'drive'}
  pose(m,{aim:true})
  assert.ok(at(m,'rightFist').y>1.32)
  pose(m,seat)
  const hand=at(m,'leftFist'),head=at(m,'head')
  pose(m,{...seat,steer:1})
  assert.ok(head.distanceTo(at(m,'head'))>.035)
  for(const shock of [{action:'scared'},{hit:.36}]){
    pose(m,{...seat,...shock})
    assert.ok(at(m,'leftFist').y>hand.y+.23)
    const p=frogPose({...seat,...shock,steer:1})
    assert.ok(p.surprise===1&&p.tilt>.06&&p.sides[0].palm[1]>1.1)
    const driver=frogPose({...seat,...shock,steer:1,seat:0})
    assert.ok(new Vector3(...torsoPoint(driver,driver.sides[0].palm)).distanceTo(new Vector3(-.18,.71,.45))<1e-5)
  }
})

for(const frog of [false,true])test((frog?'frog':'human')+' · impact determines fall direction along both ramp slopes',()=>{
  const model=frog?makeFrog('clerk'):person(state),point=new Vector3()
  for(const z of [-78,78])for(const impact of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    model.position.set(flyoverX,bridgeHeight(z),z)
    model.rotation.y=.47
    pose(model,{hp:0,action:'dead',impact,yaw:.47})
    model.children[0].skeleton?.update()
    const node=model.getObjectByName('head')
    const offset=node.localToWorld(new Vector3(0,frog?1.33:0,0)).sub(model.position)
    assert.ok(offset.x*Math.sin(impact)+offset.z*Math.cos(impact)>.69)
    let clearance=Infinity
    model.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.localToWorld(mesh.getVertexPosition(i,point))
        clearance=Math.min(clearance,point.y-bridgeHeight(point.z))
      }
    })
    assert.ok(clearance>-.006&&clearance<.017,String(clearance))
  }
})

test('blast moves exposed actors and cones, never a protected or occluded target',()=>{
  const w=new World(),a=w.add('p','a'),b=w.add('q','b')
  w.actors=[a,b];w.vehicles=[];w.craft=[];w.npcs=[]
  Object.assign(a,{x:10,z:-.9,protect:0})
  Object.assign(b,{x:10,z:2,protect:1})
  const explode=(x,z)=>w.projectileStep({kind:'throwable',x,y:.09,z,weapon:8,id:'g',rest:true,fuse:.001},1/30)
  explode(10,4.9)
  assert.ok(a.z<-.9&&a.hp<100&&a.hp>0)
  assert.equal(b.z,2)
  assert.ok(w.snapshot().debris.some(prop=>prop.id==='r0'&&!prop._))
  Object.assign(a,{x:-31.5,z:-68.8,hp:100})
  explode(-31.5,-71.7)
  assert.ok(a.z===-68.8&&a.hp===100)
})
