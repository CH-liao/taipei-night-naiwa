import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Group} from 'three'
import {chaseDisplay,followCamera} from '../public/camera.js'
import {roadSpecs,craftSpecs,seatPose,traceScene,moveBody} from '../public/rules.js'
import {solids} from '../public/world-regions.js'
import {breakawayPost} from '../public/map.js'
import {drive,resetDrive,blockedByWall} from '../public/driving.js'
import {World} from '../sim.js'

const dt=1/30
test('local exterior projects below the sight through compression, steep pitches, zoom and reverse',t=>{
  let count=0,lowest=0,highest=-1
  const specs={...roadSpecs,...craftSpecs}
  for(const [kind,s] of Object.entries(specs)){
    const v={id:'test',kind,hp:s.hp,x:31.5,y:0,z:40,yaw:0,seats:['pilot'],_:{}}
    const me={id:'pilot',seat:0,hp:100,vehicle:v.id,kind,_:{input:{}}}
    const cars=new Map(),craft=new Map()
    ;(craftSpecs[kind]?craft:cars).set(v.id,v)
    const display=chaseDisplay(),model=new Group(),crew=new Group()
    for(const [aspect,fov,distance] of [[1918/1198,60,1],[16/9,50,.65],[.68,85,1.4]]){
      const camera=new PerspectiveCamera(60,aspect,.035,700)
      const follow=followCamera(camera)
      for(const z of [40,54])for(const pitch of [-1.12,-.09,0,.44,1.08])for(const yaw of [0,1.12,Math.PI])for(const aim of [false,true]){
        v.z=z
        const seat=seatPose(v,0)
        model.position.copy(v);crew.position.copy(seat)
        const rig=follow(seat,me,{yaw,pitch,aim,settings:{distance,fov}},cars,dt,craft)
        assert.ok(!rig.firstPerson&&!rig.concealed)
        camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
        assert.ok(camera.getWorldDirection(new Vector3()).distanceTo(rig.dir)<1e-6)
        if(rig.exterior){
          display.fit(model,rig.exterior);display.fit(crew,rig.exterior)
          assert.ok(Math.abs(crew.position.distanceTo(model.position)-model.scale.x*new Vector3().copy(v).distanceTo(seat))<1e-5)
        }
        const c=model.position.clone()
        c.y+=s.height*.5*model.scale.y
        c.project(camera)
        lowest=Math.min(lowest,c.y);highest=Math.max(highest,c.y)
        assert.ok(Math.abs(c.x)<.2&&c.y<-.18&&c.y>-.99&&Math.abs(c.z)<1,kind+' '+[pitch,yaw,c.x,c.y,c.z])
        display.restore()
        assert.ok(model.position.distanceTo(v)===0&&model.scale.x===1&&crew.position.distanceTo(seat)===0)
        count++
      }
    }
  }
  t.diagnostic(JSON.stringify({models:Object.keys(specs).length,count,lowest,highest}))
})

test('racing handbrake initiates and holds controlled slides on both sides',()=>{
  for(const kind of ['sport','apex','gt','rally','nova','viper','f1','gt1','dragster'])
    for(const hz of [30,60,120])for(const side of [-1,1])for(const speed of [22,40])for(const surface of ['wet','dry']){
      const v={kind,mod:0,kit:0,hp:500,yaw:0,surface}
      resetDrive(v);v.speed=speed
      const angle=()=>Math.atan2(-side*v.lateral,v.speed)*180/Math.PI
      for(let i=0;i<hz*.8;i++){
        drive(v,{x:-side,z:1,brake:true},1/hz)
        if(i+1===hz*.2)assert.ok(angle()>7,kind+' initiation '+angle())
        assert.ok(angle()<52&&v.speed>0,kind+' hold '+angle())
      }
      for(let i=0;i<hz;i++)drive(v,{z:1},1/hz)
      assert.ok(Math.abs(angle())<4&&Math.abs(v.spin)<.1,kind+' recover '+angle())
    }
})

test('road impacts count once, reset on paid repair and take the normal respawn path',()=>{
  const kind='sport',w=new World(),p=w.add('a','solo'),v=w.act(p.id,'callCraft',kind)
  const approach={x:31.5,y:0,z:37+roadSpecs[kind].d*.5+.17,yaw:Math.PI,speed:31,spin:0,lateral:0}
  Object.assign(v,approach); w.board(p,v,0,true);w.actors=[p];w.events=[]
  function strike(){
    Object.assign(v,approach)
    w.step(dt)
  }
  strike()
  assert.ok(v.warningSmoke&&p.hp&&!v.destroyed)
  resetDrive(v)
  const money=p.money
  w.repair(p)
  assert.ok(!v.warningSmoke&&p.money<money)
  w.time+=1
  strike()
  assert.ok(v.warningSmoke&&p.hp&&!v.destroyed)
  w.time+=1
  strike()
  assert.ok(v.destroyed&&p.hp)
  for(let i=0;i<75;i++)w.step(dt)
  assert.ok(!p.hp&&!p.vehicle)
  for(let i=0;i<125;i++)w.step(dt)
  assert.ok(p.hp&&!p._.wreckUntil)
})

test('district lamps share one breakaway id per position, tracked vehicles push through at walking speed',()=>{
  const lamps=solids.filter(b=>b.style==='streetPole')
  for(const b of lamps){
    const post=breakawayPost(b.post)
    assert.deepEqual([post.x,post.y,post.z,post.id],[b.x,b.base,b.z,b.signal])
  }
  const pole=lamps.find(b=>b.post==='district-lamp-368')
  for(const kind of ['tank','railtank','sport']){
    const w=new World(),p=w.add('a','solo'),v=w.act(p.id,'callCraft',kind)
    Object.assign(v,{x:pole.x,y:0,z:pole.z-roadSpecs[kind].d/2-.09,speed:.83,yaw:0})
    w.board(p,v,0,true)
    const tracked=kind!=='sport'
    for(let i=0;i<10;i++)w.step(dt)
    assert.equal(w.poles.has(pole.post),tracked)
    if(!tracked)continue
    for(let i=0;i<60;i++){w.input(p.id,{z:1});w.step(dt)}
    assert.ok(v.z>pole.z+4)
    assert.equal(w.events.filter(e=>e.type==='pole'&&e.pole===pole.post).length,1)
    const at={x:pole.x,y:0,z:pole.z,kind,yaw:0}
    assert.ok(!blockedByWall(at,roadSpecs[kind],null,undefined,w.poles))
    assert.ok(moveBody(at,0,0,.2,1.75,w.poles))
    const ray=posts=>traceScene(p,{...at,z:pole.z-1,y:1},{x:0,y:0,z:1},2,[],[],[],posts).end.z
    assert.ok(ray(new Map())<pole.z&&ray(w.poles)>pole.z+.9)
    w.poleStep(31)
    assert.ok(!w.poles.has(pole.post))
    assert.ok(blockedByWall(at,roadSpecs[kind],null,undefined,w.poles))
  }
})
