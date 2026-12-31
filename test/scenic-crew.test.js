import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {traceWall} from '../public/rules.js'
import {boatPose,passage,deckHand,sailings} from '../public/river-traffic.js'
import {ridePose} from '../public/rides.js'

test('kiosk staff react, take damage and respawn in their own window',()=>{
  const w=new World(),p=w.add('a','遊客')
  const step=n=>{while(n--)w.step(1/30)}
  const visit=(x,z)=>{Object.assign(p,{x,y:0,z});step(18)}
  visit(-48,-741)
  const staff=w.npcs.filter(n=>n._.stationary&&n.role==='vendor')
  assert.equal(staff.length,18)
  for(const n of staff){
    const {x,z}=n._.home
    const distance=y=>traceWall({x,y,z:z+3},{x:0,y:0,z:-3})
    assert.ok(distance(1.8)>1&&distance(1.8)<2)
    assert.ok(distance(.8)<1&&distance(3.2)<1)
  }
  const worker=staff.find(n=>n.x===-48)
  assert.ok(['wave','chat'].includes(worker.action))
  w.hurt(worker,15,p,0);step(1)
  const report=()=>w.snapshot().npcs.find(n=>n.id===worker.id)
  assert.equal(report().hp,85)
  assert.equal(report().crouch,true)
  w.hurt(worker,120,p,0)
  assert.equal(report().hp,0)
  worker.respawn=.04;step(4)
  assert.equal(report().hp,100)
  assert.equal(worker.y,.78)
  visit(16,-8)
  assert.equal(report(),undefined)
})

test('rides share cabins with visitors and sailors follow their active boat',()=>{
  const w=new World(),p=w.add('b','遊客')
  const step=n=>{while(n--)w.step(1/30)}
  Object.assign(p,{x:100,z:-860});step(17)
  const crowd=w.npcs.filter(n=>n.rideId)
  assert.equal(crowd.length,22)
  const n=crowd.find(a=>a.rideId==='wheel')
  const pose=ridePose(n.rideId,w.time,n.cabin)
  assert.equal(n.y,pose.y)
  Object.assign(p,{attraction:n.rideId,cabin:n.cabin})
  step(1);assert.ok(n._.asleep)
  Object.assign(p,{attraction:null,cabin:null,x:-103,y:0,z:12})
  step(17)
  const pair=w.snapshot().npcs.filter(n=>n.sailing)
  assert.equal(pair.length,2)
  const lane=sailings.find(l=>l.sail&&l.z===0)
  const boat=boatPose(lane,w.time,w.craft)
  for(const [i,a] of pair.entries()){
    const q=deckHand(boat,i)
    assert.ok(Math.hypot(a.x-q.x,a.z-q.z)<.1)
    assert.equal(a.job,'sailor')
  }
})
test('deep traffic never moves surface boats and surface crossings are continuous',()=>{
  for(const lane of sailings){
    const {x,z}=passage(lane,10)
    const v={kind:'sub',hp:930,x:x+.1,z,y:-24}
    const pose=t=>boatPose(lane,t,[v])
    assert.deepEqual(pose(10),boatPose(lane,10,[]))
    v.kind='boat';v.y=-.52
    let prev=pose(8)
    for(let i=1;i<=120;i++){
      const next=pose(8+i/30)
      assert.ok(Math.hypot(next.x-prev.x,next.z-prev.z)<1)
      prev=next
    }
  }
})
