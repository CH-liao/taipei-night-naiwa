import test from 'node:test'
import assert from 'node:assert/strict'
import {autoFullscreen,exitScreen} from '../public/fullscreen.js'
import {person} from '../public/people.js'
import {prediction} from '../public/motion.js'
import {shotCue,contactPoint,damageText,impactCue,swingAge,combatHistory,confirmation,killDetails,hitBearing} from '../public/feedback.js'
import {World} from '../sim.js'

test('confirmed contacts deduplicate by server sequence, preserve distinct pellets on other victims and reset per room',()=>{
  const history=combatHistory()
  const hit={type:'hit',seq:42,weapon:4,id:'p2',damage:75,hp:0,part:'head'}
  const kill={...hit,type:'kill',seq:43}
  const stream=[hit,kill,{...hit},{...kill},{...hit,seq:44,id:'p3'}]
  assert.deepEqual(stream.filter(e=>history.accept(e)).map(e=>e.seq),[42,43,44])
  assert.ok(history.accept({type:'shot',seq:42}))
  history.clear()
  assert.ok(history.accept(hit))
  for(const [changes,mark,cue] of [
    [{hp:70,part:'chest'},'normal','hit'],[{hp:10,part:'arm',guard:true},'shield','guard'],
    [{hp:10,helmetLoss:17},'shield','helmetHit'],[{hp:12,vestBroken:true,vestLoss:1,part:'chest'},'shield','shatter'],
    [{hp:7,helmetBroken:true,helmetLoss:4},'shield','helmetBreak'],[{hp:9,part:'chest',vestLoss:8},'shield','plate'],
    [{hp:15},'head','headHit'],[{part:'belly'},'fatal','down'],[{},'fatal','headDown'],
    [{helmetBroken:true,helmetLoss:17},'fatal','shatterHead']
  ]){
    const c=confirmation({...hit,...changes})
    assert.deepEqual([c.mark,c.sound],[mark,cue])
  }
  const both={helmetBroken:true,vestBroken:true,helmetLoss:3,vestLoss:5,part:'head',damage:12}
  assert.equal(damageText(both),'頭部  頭盔 −3  背心 −5  −12')
  assert.match(confirmation(both).broken,/頭盔.*背心/)
  assert.deepEqual([0,1,2,3,6].map(streak=>killDetails({streak}).streak),['','','雙殺','三殺','6 連殺'])
})

test('incoming arcs track a turn and reverse correctly in rear view',()=>{
  assert.equal(hitBearing(0,Math.PI),0)
  assert.equal(hitBearing(0,Math.PI/2),Math.PI/2)
  assert.equal(hitBearing(-Math.PI/2,Math.PI/2),0)
  assert.equal(hitBearing(0,Math.PI/2,true),-Math.PI/2)
})

test('low health pulse is paced by confirmed frames, never bursts after a pause or persists after recovery',()=>{
  const {heartbeat}=combatHistory()
  assert.equal(heartbeat(26,0),false)
  assert.equal(heartbeat(25,0),true)
  assert.equal(heartbeat(25,800),false)
  assert.equal(heartbeat(25,900),true)
  assert.equal(heartbeat(10,19000),true)
  assert.equal(heartbeat(10,19010),false)
  assert.equal(heartbeat(0,20000),false)
  assert.equal(heartbeat(100,22000),false)
})

test('confirmed cues produce distinct finite Web Audio envelopes on the combat bus and respect mute',async()=>{
  const {sound,startAudio,volume}=await import('../public/sfx.js?confirmation-test')
  const nodes=[],gains=[]
  const param=()=>({value:0,setValueAtTime(n){this.value=n},exponentialRampToValueAtTime(n){assert.ok(n>0)},cancelScheduledValues(){}})
  const node=()=>({connect(dst){this.dest=dst;return dst},gain:param(),frequency:param(),start(t){this.t=t;nodes.push(this)},stop(t){this.end=t}})
  const context={currentTime:5,sampleRate:16000,destination:{},createGain(){const b=node();gains.push(b);return b},
    createBuffer:()=>({getChannelData:()=>new Float32Array(16000)}),createBufferSource:node,createOscillator:node,createBiquadFilter:node}
  startAudio({volume:50},context)
  const fingerprints=new Set()
  for(const name of ['heartbeat','hit','plate','helmetHit','helmetBreak','shatter','headHit','headDown','down','shatterDown','shatterHead','whiz']){
    nodes.length=0
    sound(name)
    assert.ok(nodes.length&&nodes.every(n=>n.t>=5&&n.end>n.t&&n.end<=5.6),name)
    for(const node of nodes){
      let sink=node
      for(let i=0;i<4&&sink!==gains[1];i++)sink=sink.dest
      assert.equal(sink,gains[1])
    }
    const fingerprint=JSON.stringify(nodes.map(n=>[n.t,n.end,n.frequency.value]))
    assert.ok(!fingerprints.has(fingerprint),name)
    fingerprints.add(fingerprint)
  }
  volume({volume:50,mute:true,combat:0})
  assert.equal(gains[0].gain.value,0)
  nodes.length=0
  sound('heartbeat');sound('shatter')
  assert.equal(nodes.length,0)
})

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
  assert.ok(swingAge(swing,1.34)>.13+.14)
  Object.assign(swing,{contact:1.125,hold:.085})
  assert.equal(swingAge(swing,1.13),.13)
  assert.equal(swingAge(swing,1.2),.13)
  assert.ok(swingAge(swing,1.28)>.13+.06)
  const hit={...swing,damage:29,hp:33}
  assert.equal(impactCue(hit),'slam')
  assert.equal(damageText(hit),'三連擊  −29')
  assert.equal(damageText({...hit,guard:true,damage:4}),'格擋  −4')
  assert.equal(damageText({absorbed:17,damage:0}),'護甲 −17')
  assert.equal(damageText({absorbed:13,damage:6}),'護甲 −13  −6')
  assert.deepEqual([{weapon:0},{weapon:1},{weapon:2},{weapon:0,counter:true},{guard:true}]
    .map(e=>impactCue({...e,damage:1})),['thud','crack','hit','slam','guard'])
})

test('same shaft lift change resets predicted camera support immediately',()=>{
  const w=new World(),p=w.add('p','甲'),pos={},motion=prediction(pos)
  const state={players:w.players,npcs:w.npcs,vehicles:w.vehicles}
  Object.assign(p,{x:1560,z:-1407,y:0,airborne:false})
  motion.receive(p,state,0,true)
  for(const y of [7,14,-8,-16,-26,-65,0]){
    p.y=y
    motion.receive(p,state,100,false)
    assert.equal(pos.y,y)
  }
})
