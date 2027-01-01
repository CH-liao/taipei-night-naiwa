import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Group} from 'three'
import {fleetSpecs,traceScene} from '../public/rules.js'
import {articulated} from '../public/ragdoll.js'
import {buildings,walls} from '../public/map.js'
import {impactBays,bay,bays,atBay} from '../public/fracture.js'
import {buildExterior} from '../public/fracture-art.js'
import {coachPlans} from '../public/coach-form.js'
import {warmCar} from '../public/cars.js'
import {World} from '../sim.js'
import {delta,indexFrame,unpack} from '../public/sync.js'

test('68 individual vehicle lofts have distinct real geometry and stay cached',()=>{
  const shapes=new Set(),frames=new Set()
  assert.deepEqual(Object.keys(coachPlans).sort(),Object.keys(fleetSpecs).sort())
  for(const kind in fleetSpecs){
    const [, ...ribs]=coachPlans[kind]
    shapes.add(JSON.stringify(ribs))
    let prev=-Infinity
    for(const [z,i,o,b,t] of ribs){
      assert.ok(z>prev&&i<o&&b<t,kind)
      prev=z
    }
    const frame=warmCar(kind).closedFrame
    assert.equal(frame,warmCar(kind).closedFrame)
    const p=frame.attributes.position
    const [z,x,,y]=ribs[0]
    for(const sign of [-1,1]){
      let present=false
      for(let i=0;i<p.count;i++){
        if(Math.abs(p.getX(i)-sign*x)+Math.abs(p.getY(i)-y)+Math.abs(p.getZ(i)-z)<.00001){present=true;break}
      }
      assert.ok(present,kind+' missing loft')
    }
    frames.add(frame)
  }
  assert.equal(shapes.size,68)
  assert.equal(frames.size,68)
})
for(const frog of [false,true])test((frog?'resident':'player')+' fixed step joints conserve lengths, land and sleep',()=>{
  const root=new Group()
  root.position.set(0,0,144)
  for(const yaw of [0,1.3,-2.4]){
    const sim=articulated(frog,yaw),slow=articulated(frog,yaw)
    for(let i=0;i<180;i++)sim.advance(root,1/60)
    for(let i=0;i<90;i++)slow.advance(root,1/30)
    assert.equal(sim.nodes.length,19)
    for(const [i,j,l] of sim.links)assert.ok(Math.abs(i.x.distanceTo(j.x)-l)<.025)
    for(const [i,p] of sim.nodes.entries()){
      assert.ok(p.x.y>=p.r-.001)
      assert.ok(p.x.distanceTo(slow.nodes[i].x)<.002)
    }
    assert.ok(sim.skull.x.y<.6)
    const before=sim.age
    sim.advance(root,.5)
    assert.equal(sim.age,before)
  }
})
test('facade bays on stepped towers and downtown blocks have stable addresses',()=>{
  let count=0
  for(const w of walls){
    const faces=bays(w)
    if(!faces)continue
    for(const f of faces){
      const b=bay(f,f.rows-1,f.columns-1)
      assert.deepEqual(atBay(b.id),b)
      assert.ok(b.y<w.base+w.h&&f.bottom>=4)
      count++
    }
  }
  assert.ok(count>1000)
})
function block(){
  const w=new World(),f=bays(buildings[0])[1],t=bay(f,0,1)
  const o={x:t.x,y:f.bottom+.65,z:t.z+5},d={x:0,y:0,z:-1}
  const cast=()=>traceScene(null,o,d,10,[],[],[],w.poles).end
  return {w,f,t,o,cast}
}
test('direct fire breaks the facade, blast strips the slab, the city core and neighbouring room survive',()=>{
  const {w,t,cast,o}=block(),other=block()
  const first=cast()
  assert.ok(Math.abs(first.z-t.z-.44)<.001)
  w.shot({id:'solo'},5,o,first,null)
  assert.equal(w.poles.get(t.id)?.stage,1)
  assert.ok(Math.abs(cast().z-t.z)<.001)
  const frame=()=>({poles:w.snapshot().poles}),initial=frame(),decoded={}
  unpack({...initial,full:true},decoded)
  w.blastProps({x:t.x,y:t.y,z:t.z+.58},6,[],1)
  assert.equal(w.poles.get(t.id)?.stage,2)
  assert.ok(w.poles.size>1&&w.poles.size<20)
  assert.equal(other.cast().z,first.z)
  unpack(delta(frame(),indexFrame(initial),2,true),decoded)
  assert.equal(decoded.poles.get(t.id).stage,2)
  assert.equal(cast().z,t.z)
  const before=frame()
  w.time+=86;w.poleStep(.05)
  unpack(delta(frame(),indexFrame(before)),decoded)
  assert.equal(decoded.poles.size,0)
  assert.equal(cast().z,first.z)
})
test('failed supports shear a span; falling pieces are bounded, settle and never replay on join',()=>{
  const {w,f,t,o}=block(),scene=new Scene(),render=buildExterior(scene)
  render(o,w.poles,1/60)
  for(const i of [0,2])impactBays(w,bay(f,0,i),144)
  assert.equal(w.poles.get(t.id).stage,2)
  render(o,w.poles,1/60)
  const debris=scene.getObjectByName('falling-masonry')
  assert.ok(debris.count>0&&debris.count<=144)
  for(let i=0;i<380;i++)render(o,w.poles,1/60)
  assert.equal(debris.count,0)
  render(null,null,0);render(o,w.poles,1/60)
  assert.equal(debris.count,0)
})
