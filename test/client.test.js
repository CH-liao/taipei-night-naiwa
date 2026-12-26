import test from 'node:test'
import assert from 'node:assert/strict'
import {autoFullscreen,exitScreen} from '../public/fullscreen.js'
import {person} from '../public/people.js'
import {prediction} from '../public/motion.js'
import {shotCue,contactPoint,damageText,impactCue,swingAge} from '../public/feedback.js'
import {World} from '../sim.js'

test('fullscreen is requested in the join gesture only once, including refusal and unsupported pages',async()=>{
  for(const outcome of ['ok','rejected','thrown','missing','disabled','active']){
    let calls=0
    const page={documentElement:{requestFullscreen(){
      calls++
      if(outcome==='thrown')throw Error('unsupported')
      if(outcome==='rejected')return Promise.reject(Error('denied'))
    }},fullscreenEnabled:outcome!=='disabled',fullscreenElement:outcome==='active'?{}:null}
    if(outcome==='missing')delete page.documentElement.requestFullscreen
    const enter=autoFullscreen(page)
    const pending=enter()
    const expected=['ok','rejected','thrown'].includes(outcome)?1:0
    assert.equal(calls,expected)
    await pending
    page.fullscreenElement=null
    await enter()
    assert.equal(calls,expected)
  }
})

test('leaving fullscreen releases pointer lock and tolerates a browser completing Esc first',async()=>{
  const actions=[]
  const page={fullscreenElement:{},pointerLockElement:{},
    exitPointerLock(){actions.push('unlock')},
    exitFullscreen(){actions.push('exit');this.fullscreenElement=null;throw Error('native escape')}
  }
  await exitScreen(page)
  await exitScreen(page)
  assert.deepEqual(actions,['unlock','exit'])
})

test('leg phase advances every rendered frame independent of the packet clock and fades at rest',()=>{
  const body=person({id:'p1'}),leg=body.getObjectByName('leftKnee').parent
  const pose={hp:100,yaw:0,pitch:0,hit:0,action:'walk',weapon:0}
  let last=0
  for(let i=0;i<=180;i++){
    body.position.z=Math.min(i,120)*.075
    pose.age=Math.floor(i/4)/15
    body.userData.update(pose,i/60,1/60)
    const value=leg.rotation.x
    if(i&&i<=120)assert.notEqual(value,last)
    if(i>170)assert.ok(Math.abs(value-last)<.0001)
    last=value
  }
})

test('prediction replays acknowledgments, respects walls and converges on stop and respawn',()=>{
  const w=new World(),p=w.add('p','甲'),pos={},motion=prediction(pos)
  const state={players:w.players,npcs:w.npcs,vehicles:w.vehicles}
  const held={x:0,z:-1,sprint:true},stop={x:0,z:0}
  motion.receive(p,state,0,true)
  for(let i=1;i<=60;i++){
    if(i%2)motion.send({...held},i*1000/60)
    if(i%4===0){
      p.ack=i/2
      p.z=Math.max(-13,p.z-.5)
      motion.receive(p,state,i*1000/60,false)
    }
    motion.frame(1/60,held,p,state,i*1000/60)
    assert.ok(pos.z>=-13.036)
  }
  assert.ok(pos.z<-12.8)
  p.z=-12.8;p.ack=motion.send(stop,1000).seq
  motion.receive(p,state,1100,false)
  const start=pos.z
  motion.frame(1/60,stop,p,state,1100)
  assert.ok(Math.abs(pos.z-start)<.04)
  for(let i=1;i<80;i++)motion.frame(1/60,stop,p,state,1100+i*1000/60)
  assert.ok(Math.abs(pos.z-p.z)<.001)
  p.x=56;p.z=-18;motion.receive(p,state,2500,true)
  assert.equal(pos.x,p.x)
  assert.equal(pos.z,p.z)
})

test('one shotgun cue per trigger, target-specific impacts and distinct gun and melee feedback',()=>{
  const w=new World(),p=w.add('p','甲')
  w.give(p,4)
  w.input(p.id,{yaw:Math.PI,pitch:-.09,aim:true,fire:true})
  w.step(1/30)
  const {events}=w.snapshot(),shots=events.filter(e=>e.type==='shot')
  assert.ok(shots.length>1)
  assert.equal(shots.map(shotCue).filter(Boolean).length,1)
  const hit=events.find(e=>e.type==='hit')
  const point=contactPoint(hit)
  assert.ok(Number.isFinite(point.x+point.y+point.z))
  assert.equal(contactPoint({id:hit.id,by:hit.by}),undefined)
  assert.equal(new Set([2,3,4,5,6].map(weapon=>shotCue({weapon}).kick)).size,5)
  assert.equal(shotCue({weapon:0,heavy:true}).sound,'heavy')
  assert.equal(shotCue({weapon:1}).sound,'baton')
})

test('impact timing holds the fist only on contact, guard and armor show real loss',()=>{
  const swing={start:1,weapon:0,combo:2,heavy:false}
  assert.equal(swingAge(swing,1.17),.13)
  assert.ok(swingAge(swing,1.34)>.26)
  Object.assign(swing,{contact:1.125,hold:.085})
  assert.equal(swingAge(swing,1.13),.13)
  assert.equal(swingAge(swing,1.2),.13)
  assert.ok(swingAge(swing,1.28)>.19)
  const hit={...swing,damage:29,hp:33}
  assert.equal(impactCue(hit),'slam')
  assert.equal(damageText(hit),'三連擊  −29')
  assert.equal(damageText({...hit,guard:true,damage:4}),'格擋  −4')
  assert.equal(damageText({absorbed:17,damage:0}),'護甲 −17')
  assert.equal(damageText({absorbed:13,damage:6}),'護甲 −13  −6')
  assert.deepEqual([{weapon:0},{weapon:1},{weapon:2},{weapon:0,counter:true},{guard:true}]
    .map(e=>impactCue({...e,damage:1})),['thud','crack','hit','slam','guard'])
})
