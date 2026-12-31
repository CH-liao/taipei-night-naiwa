import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,PerspectiveCamera,Scene} from 'three'
import {World} from '../sim.js'
import {lockGate} from '../public/abyss.js'
import {prediction} from '../public/motion.js'
import {fieldView} from '../public/field-view.js'
import {followCamera} from '../public/camera.js'

function setup(x,y,z){
  const w=new World(()=>0,()=>.5),p=w.add('qa','qa')
  Object.assign(p,{x,y,z})
  function steps(n,input={}){
    for(let i=0;i<n;i++){
      w.input(p.id,{x:0,z:0,yaw:0,...input})
      w.step(1/30)
    }
  }
  steps(3)
  return {w,p,steps}
}

test('walking back through the lift, escape pod and maintenance entry cannot surface a pedestrian',()=>{
  for(const [x,y] of [[-1530,-19],[-1450,-19],[-1610,-43]]){
    const {p,steps}=setup(x,y,75)
    steps(27,{z:-1,sprint:true})
    steps(65,{z:-1,sprint:true,jump:true})
    assert.ok(p.z>65&&p.z<66)
    assert.ok(!p.swimming&&p.y===y)
    steps(30,{z:1})
    assert.ok(p.z>68&&p.y===y)
  }
})

test('B3 dry walkway stops a sprint or jump at the vessel gate and allows retreat',()=>{
  for(const x of [-1450,-1444,-1457,-1437]){
    const {w,p,steps}=setup(x,-43,133)
    if(x===-1450||x===-1457)w.gateEnd=w.time+12
    steps(7,{z:1,sprint:true})
    steps(60,{z:1,sprint:true,jump:x!==-1444})
    assert.ok(p.z>136&&p.z<lockGate.z-lockGate.d/2)
    assert.equal(p.y,-43)
    assert.ok(!p.swimming)
    steps(30,{z:-1})
    assert.ok(p.z<134&&p.y===-43)
  }
})

for(const kind of ['sub','kraken']){
  function pilot(){
    const s=setup(-1530,-43,94),{p,w,steps}=s
    w.act(p.id,'use')
    steps(245)
    const v=w.craft.find(a=>a.kind===kind&&a.berth)
    w.board(p,v,0,true)
    steps(24)
    assert.equal(p.vehicle,v.id)
    return {...s,v}
  }
  test(kind+' F at berth drains once, leaves on B3 and stays dry',()=>{
    const {w,p,v,steps}=pilot()
    w.act(p.id,'enter')
    const end=v.drain
    assert.ok(Math.abs(end-w.time-3)<1e-6)
    steps(12)
    w.act(p.id,'enter')
    assert.equal(v.drain,end)
    steps(70)
    assert.equal(p.vehicle,v.id)
    steps(20)
    assert.ok(!p.vehicle&&!p.swimming)
    assert.equal(p.y,-43)
    assert.ok(p.z<115)
  })
  test(kind+' can sail through B3, repeated F in the approach cannot send the pilot to the surface',()=>{
    const {w,p,v,steps}=pilot()
    for(let i=0;i<100&&v.z<=lockGate.z;i++)steps(1,{z:1,flight:true})
    steps(65,{brake:true,flight:true})
    assert.ok(v.z>lockGate.z&&v.z<158)
    for(let i=0;i<2;i++){
      w.act(p.id,'enter')
      assert.match(w.events.at(-1).text,/定位線/)
      steps(10)
      assert.equal(p.vehicle,v.id)
      assert.ok(!p.swimming&&p.y< -40)
    }
  })
}

for(const hz of [30,15])test('panoramic lift shares the passenger pose between '+hz+' Hz packets',()=>{
  const {p,w,steps}=setup(-1530,.4,45)
  steps(20)
  w.act(p.id,'use')
  assert.equal(p.transit.type,'lift')
  const camera=new PerspectiveCamera(65,16/9,.035,330),follow=followCamera(camera)
  const scene=new Scene(),draw=fieldView(scene,camera),matrix=new Matrix4()
  const pos={},motion=prediction(pos),state={players:new Map(),craft:new Map(),vehicles:new Map(),npcs:new Map()}
  let snapshot,priorY,priorZ,priorLens
  for(let f=0;f<360;f++){
    const now=1000+f*1000/60
    if(f%2===0)steps(1)
    if(f%(60/hz)===0){
      snapshot=w.snapshot().players[0]
      state.players.set(p.id,snapshot)
      motion.receive(snapshot,state,now,!f,Math.round(w.time*30))
    }
    motion.frame(1/60,{x:0,z:0},snapshot,state,now)
    follow(pos,snapshot,{yaw:0,pitch:-.15,aim:false},state.vehicles,1/60)
    draw(state,w.time,null,state.players,p.id,pos)
    let found=false
    for(const mesh of scene.children){
      if(mesh.geometry.type!=='BoxGeometry')continue
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        const m=matrix.elements
        if(Math.abs(m[0]-3)>.001||Math.abs(m[5]-.18)>.001||Math.abs(m[10]-3)>.001)continue
        found=true
        assert.ok(Math.hypot(m[12]-pos.x,m[13]+.09-pos.y,m[14]-pos.z)<.001)
      }
    }
    assert.ok(found)
    if(f){
      assert.ok(pos.y<=priorY&&pos.z>=priorZ)
      if(pos.y< -1&&pos.y> -5)assert.ok(Math.abs(camera.position.y-priorLens)<.35)
    }
    priorY=pos.y;priorZ=pos.z;priorLens=camera.position.y
  }
  assert.ok(Math.abs(pos.y+19)<.001&&Math.abs(pos.z-75)<.001)
})

test('B2 relay requires a deliberate first crossing and keeps the immediate return available',()=>{
  const {w,p,steps}=setup(-1530,-31,96)
  const use=()=>w.act(p.id,'use')
  use()
  assert.ok(p.relayConfirm>w.time)
  assert.equal(p.y,-31)
  steps(160)
  assert.equal(p.relayConfirm,0)
  use()
  steps(32,{x:1})
  assert.equal(p.relayConfirm,0)
  Object.assign(p,{x:-1530,z:96,walkX:0})
  steps(20)
  use()
  assert.equal(p.y,-31)
  steps(21)
  use()
  assert.equal(p.y,-26)
  steps(21)
  use()
  assert.equal(p.y,-31)
  steps(21)
  use()
  assert.equal(p.y,-26)
})

test('only cut away the closed hatch and its light strips when they hide the local walker',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(),draw=fieldView(scene,camera)
  const p={id:'me',x:-1530,y:-19,z:65.54}
  const state={players:new Map([[p.id,p]]),vehicles:new Map(),craft:new Map(),npcs:new Map()}
  const panels=(z,viewer)=>{
    camera.position.set(p.x,-17,z)
    draw(state,0,null,null,p.id,viewer)
    const m=new Matrix4()
    let count=0
    for(const mesh of scene.children)if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      const [x,y,z]=m.elements.slice(12,15)
      if(Math.abs(x-p.x)<2.6&&Math.abs(y+17)<1&&Math.abs(z-65)<.21)count++
    }
    return count
  }
  assert.equal(panels(63,p),0)
  assert.equal(panels(68,p),6)
  assert.equal(panels(63,{...p,z:62}),6)
})
