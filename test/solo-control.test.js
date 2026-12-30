import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../sim.js'
import {movePlayer} from '../public/locomotion.js'
import {gestures} from '../public/gestures.js'
import {prediction} from '../public/motion.js'
import {craftSpecs} from '../public/rules.js'
import {craftBlocked} from '../public/flight.js'
import {poseTrack} from '../public/camera.js'
import {tumble,faceTravel} from '../public/stance.js'
const dt=1/30
test('UFO and helicopter hold the last safe flight pose at a facade during a late snapshot',()=>{
  for(const [kind,z] of [['ufo2',40.1],['heli',37+craftSpecs.heli.rotorRadius+.2]]){
    const v={id:'local',kind,x:31.5,y:6,z:z+.6,yaw:Math.PI,speed:18,hp:100,seats:['pilot']}
    const track=poseTrack(),bodies=new Map([[v.id,v]])
    track(bodies,0,{tick:0,received:0,syncHz:30})
    v.z=z
    assert.ok(!craftBlocked(v,[])&&craftBlocked({...v,z:z-.6},[]))
    if(kind==='heli')assert.ok(craftBlocked({...v,z:39.9},[]),'blade clears later than the skids')
    const frame=t=>track(bodies,t,{tick:1,received:1000*dt,syncHz:30}).get(v.id)
    frame(dt);frame(dt*2)
    const predicted=frame(dt*3)
    assert.equal(predicted.z,z)
    assert.equal(v.z,z)
    assert.ok(!craftBlocked(predicted,[]))
  }
})
const stage=()=>{
  const w=new World(),p=w.add('p','測試')
  w.vehicles=[];w.npcs=[];w.craft=[]
  Object.assign(p,{x:192,z:-220,y:0,yaw:0})
  return {w,p}
}

test('short jump cuts once, preselected crouch applies on touchdown, late ledge jump consumes grace',()=>{
  function jump(release){
    const {p}=stage()
    let high=0
    for(let i=0;i<28;i++){
      movePlayer(p,{jump:i<release,crouch:i>=3},dt,[],[],{jump:i===0})
      high=Math.max(high,p.y)
    }
    assert.ok(!p.airborne&&p.crouch)
    return high
  }
  assert.ok(jump(1)<.7&&jump(14)>1.2)
  for(const n of [2,5]){
    const {p}=stage()
    p.y=1.1
    for(let i=0;i<n;i++)movePlayer(p,{},dt,[],[])
    movePlayer(p,{jump:true},dt,[],[],{jump:true})
    assert.equal(p.vy>0,n===2)
    const vy=p.vy
    movePlayer(p,{jump:true},dt,[],[],{jump:true})
    assert.ok(p.vy<vy)
  }
})
test('immediate local dodge and a single ordered roll interrupt reload, last queued equip survives',()=>{
  const {p,w}=stage()
  w.give(p,2);p.inventory[2].ammo--
  w.act(p.id,'reload')
  const pos={},m=prediction(pos),input={x:1,z:0,yaw:0}
  m.receive(p,w,0,true)
  m.roll(input,p,0)
  m.frame(1/60,input,p,w,1000/60)
  assert.ok(pos.x>p.x+.15)
  w.input(p.id,input);w.act(p.id,'dodge')
  assert.equal(p.reload,0)
  assert.deepEqual(w.events.filter(e=>e.seq).map(e=>e.type),['reload','dodge'])
  for(let i=0;i<7;i++)w.step(dt)
  w.act(p.id,'equip',1);w.act(p.id,'equip',3)
  assert.equal(p.weapon,2)
  for(let i=0;i<6;i++)w.step(dt)
  assert.equal(p.weapon,3)
  assert.equal(p.inventory[2].ammo,11)
})
test('coalesced melee events survive duplicates and clear on death',()=>{
  const a=gestures(),p={id:'p',hp:100,weapon:0}
  for(const seq of [1,1,2])a.accept({type:'swing',seq,id:p.id,weapon:0,combo:seq},1)
  assert.equal(a.pose(p,1).combo,1)
  assert.equal(a.pose(p,1.259).combo,1)
  assert.equal(a.pose(p,1.26).combo,2)
  a.pose({...p,hp:0},1.27)
  assert.equal(a.pose(p,1.28),p)
})
test('render pitch interpolates across action transitions, free motion and aim have separate headings',()=>{
  const track=poseTrack(),v={id:'p',yaw:0,pitch:-.3,x:1,y:0,z:0,hp:100,action:'idle',age:0}
  const actors=new Map([[v.id,v]])
  track(actors,0,{tick:0,received:0,syncHz:30})
  v.action='shoot';v.pitch=.3
  track(actors,dt,{tick:1,received:1000*dt,syncHz:30})
  const y=track(actors,dt*1.5,{tick:1,received:1000*dt,syncHz:30}).get(v.id).pitch
  assert.ok(y>-.3&&y<.3)
  assert.ok(faceTravel({...v,action:'walk',walkX:4},dt)>0)
  assert.equal(faceTravel({...v,walkX:4},dt),0)
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const roll=tumble({...v,rollYaw:yaw,rollLeft:.17})
    assert.ok(Math.abs(roll.angle-Math.PI)<1e-6&&Math.abs(roll.x*Math.cos(yaw)-roll.z*Math.sin(yaw)-1)<1e-6)
  }
})
test('umbrella personal space expands and a sprint causes a brief reaction',()=>{
  const w=new World(),p=w.add('p','測試')
  const pair=w.npcs.filter(a=>a.role==='ped'&&!a.vehicle&&!a._.trip).slice(0,2)
  for(let i=0;i<2;i++)Object.assign(pair[i],{x:192+1.2*i,z:-220,y:0,hp:100,action:'idle',umbrella:false,_:{}})
  w.actors=pair;w.mobile=[]
  const [a,b]=pair
  w.spacePedestrian(a,dt)
  assert.equal(a.x,192)
  a.umbrella=b.umbrella=true
  for(let i=0;i<30;i++){
    w.time+=dt
    for(const n of pair)w.spacePedestrian(n,dt)
  }
  assert.ok(b.x-a.x>1.86)
  Object.assign(p,{x:a.x-.9,z:a.z,y:0,walkX:7,walkZ:0,speed:7})
  w.time+=dt;w.actors=[a,p]
  w.spacePedestrian(a,dt)
  assert.ok(a.jostle>0)
})
test('M selector has no redundant instructions or reserved empty row',()=>{
  const menu=readFileSync('public/summon-ui.js','utf8')
  assert.doesNotMatch(menu,/選擇分類查看載具|免費借用不會替換私人車|選擇載具查看取車點/)
  assert.match(readFileSync('public/style.css','utf8'),/#fleetHelp:empty\s*\{display:none/)
})
