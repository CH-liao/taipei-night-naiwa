import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {groups,delta,unpack,stepSeconds,ticksPerPacket} from '../public/sync.js'
import {cameraLimit,traceCar} from '../public/rules.js'

test('delta packets follow the full simulation including restarted actions and inventory changes',()=>{
  const w=new World(),client={},p=w.add('p','北')
  let previous
  for(let i=0;i<210;i++){
    if(i===2)w.act(p.id,'use')
    if(i===5)w.input(p.id,{yaw:Math.PI,pitch:-.09,fire:true})
    if(i===35)w.act(p.id,'drop')
    for(let j=0;j<ticksPerPacket;j++)w.step(stepSeconds)
    const frame=structuredClone(w.snapshot())
    const packet={...delta(frame,previous),full:!previous}
    unpack(JSON.parse(JSON.stringify(packet)),client)
    previous={}
    for(const k of groups){
      previous[k]=new Map(frame[k].map(a=>[a.id,a]))
      assert.equal(client[k].size,frame[k].length)
      for(const a of frame[k]){
        const b=client[k].get(a.id)
        if(a.age!==undefined)assert.ok(Math.abs(a.age-b.age)<.001)
        assert.equal(JSON.stringify({...a,age:0}),JSON.stringify({...b,age:0}))
      }
    }
  }
})
test('camera stays out of cabins, firearms can pass through glass, roll moves the shot obstruction',()=>{
  const car={x:0,z:0,y:0,id:'v',kind:'sedan',yaw:0}
  const start={x:0,y:1.33,z:5},ray={x:0,y:0,z:-1}
  assert.ok(cameraLimit(start,ray,[car])<3)
  assert.ok(cameraLimit(start,ray,[car],car.id)>3)
  assert.equal(traceCar(start,ray,car),Infinity)
  car.roll=Math.PI
  assert.ok(traceCar(start,ray,car)<3)
})
