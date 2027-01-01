import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {World} from '../sim.js'
import {responseStep} from '../response.js'
import {finishes,roadMoisture} from '../public/contact-material.js'
import {streetProps,hardware,suspension} from '../public/roadside.js'
import {roadConditions,propImpact} from '../public/road-step.js'
import {roadSpecs} from '../public/rules.js'
import {coverHit,rifleTrace} from '../public/shot-path.js'
import {WEAPON} from '../public/arsenal.js'
import {medicalEntrance} from '../public/medical-entrance.js'
import {footSurface} from '../public/powertrain.js'

test('surface envelopes, drying and room finishes',()=>{
  for(const f of Object.values(finishes)){
    assert.ok(f.staticGrip>=f.slide&&f.slide>0&&f.drag>=0&&f.hz>0&&f.mark&&f.dust)
  }
  for(const x of [-305,62,941]){
    assert.equal(roadMoisture(x,0,0),0)
    assert.equal(roadMoisture(x,0,1),1)
  }
  assert.notEqual(roadMoisture(-31,0,.4),roadMoisture(31,0,.4))
  assert.equal(footSurface({x:547,y:0,z:-45},0,true),'tile')
  assert.equal(footSurface({x:595,y:6,z:-1605},0,true),'timber')
})
test('pressure, slip, brake load and travel belong to individual wheels',()=>{
  const spec=roadSpecs.sedan
  const [x,,z]=spec.axles[0]
  const v={kind:'sedan',x:3.16-x,y:0,z:17.2-z,yaw:0,accel:-5,speed:11,spin:.31,pressure:[.43,1,1,1],
    bankRoad:0,spring:0,pitchRoad:0,_:{}}
  roadConditions(v,0)
  const p=v._.patches
  assert.equal(p.length,4)
  for(const name of ['grip','brake','load','speed','slip'])assert.ok(new Set(p.map(a=>a[name])).size>1)
  suspension(v,spec,{...v},3,1/30)
  assert.ok(v._.links[0].offset>0)
  assert.equal(v._.links[1].offset,0)
  assert.ok(hardware(-120,432,13.2)>0)
  assert.equal(hardware(-120,432,0),0)
  assert.equal(hardware(-120,440.95,13.2),0)
})
test('air search takes time to arrive, needs sight and disengages',()=>{
  const w=new World(),p=w.add('solo','solo')
  Object.assign(p,{x:0,y:0,z:144,wanted:4,dispatch:20})
  p._.zone={x:14,y:0,z:144}
  w.seesDanger=()=>false
  const step=()=>{w.time+=1/30;responseStep(w,p,1/30)}
  step()
  assert.ok(p.airWatch.x< -95)
  for(let i=0;i<210;i++)step()
  assert.equal(p._.zone.x,14)
  w.seesDanger=()=>true
  for(let i=0;i<60;i++)step()
  assert.equal(p._.zone.x,0)
  for(let i=0;i<340;i++)step()
  assert.equal(p.airWatch,null)
  assert.equal(p.dispatch,0)
})
test('rifle zero and gravitational drop, uninterrupted cover on every chord',()=>{
  const cast=(o,d,l)=>({end:{x:o.x+d.x*l,y:o.y+d.y*l,z:o.z+d.z*l}})
  const o={x:0,y:2,z:0},d={x:0,y:0,z:1}
  assert.equal(rifleTrace(WEAPON.SNIPER,o,d,130,cast).end.y,2)
  assert.equal(rifleTrace(WEAPON.RIFLE,o,d,178,cast).end.y,2)
  const hit=rifleTrace(WEAPON.SNIPER,o,d,700,cast)
  assert.ok(hit.end.y<1&&hit.end.z===700)
  const blocked=rifleTrace(WEAPON.SNIPER,o,d,700,(a,b,l)=>cast(a,b,a.z===150?12:l))
  assert.ok(Math.abs(Math.hypot(blocked.end.z-150,blocked.end.y-2)-12)<1e-9)
})
test('near street shields clip both directions and cease blocking when knocked over',()=>{
  for(const kind of ['crate','panel']){
    const p=streetProps.find(a=>a.kind===kind),a={x:p.x-.8,y:.6,z:p.z},b={...a,x:p.x+.8}
    assert.equal(coverHit(a,b)?.item,p)
    assert.equal(coverHit(b,a)?.item,p)
    assert.equal(coverHit(a,b,new Map([[p.id,{}]])),undefined)
    assert.equal(coverHit({...a,y:2},{...b,y:2}),undefined)
  }
})
test('automatic triage entrance opens for a resident and closes after departure',()=>{
  const parent=new T.Group(),tick=medicalEntrance(parent),actors=new Map()
  const p={x:547,y:0,z:-24},leaf=parent.children[0].children[1]
  tick(p,actors,actors,1)
  const rest=leaf.position.x
  actors.set(1,p);tick(p,new Map(),actors,.5)
  assert.ok(leaf.position.x>3)
  actors.clear();tick(p,actors,actors,1)
  assert.equal(leaf.position.x,rest)
})

test('equal street impacts slow the lighter vehicle more and deflect objects away from the hit',()=>{
  function strike(kind,x){
    const v={x:0,z:0,speed:8,lateral:0,kind,_:{}}
    const h=propImpact(v,{x,z:1.5,kind:'table',radius:.42},{x:0,z:8},8)
    return {speed:v.speed,...h}
  }
  assert.ok(strike('bike',0).speed<strike('sedan',0).speed)
  assert.ok(strike('sedan',0).speed<strike('bus',0).speed)
  assert.ok(strike('sedan',.73).yaw>0)
  assert.ok(strike('sedan',-.73).yaw<0)
})
