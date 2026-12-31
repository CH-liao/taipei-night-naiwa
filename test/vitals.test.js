import test from 'node:test'
import assert from 'node:assert/strict'
import {Euler,Vector3,PerspectiveCamera,Raycaster} from 'three'
import {followCamera,sight} from '../public/camera.js'
import {makeFrog} from '../public/frog.js'
import {World} from '../sim.js'
import {person} from '../public/people.js'
import {frogBuild,frogPose,frogTorsoRegion,torsoPoint} from '../public/shape.js'
import {damageText,deathNote,strikePeak} from '../public/feedback.js'
import {eyeHeight,traceActor,seatSide,seatPose,vehiclePose,weapons} from '../public/rules.js'
import {unpack,stepSeconds as dt} from '../public/sync.js'

const {PI,atan2,hypot}=Math
const uniforms={office:12,runner:24,tea:36,courier:48}
const jobs=['ped','clerk','dealer','driver','rider','passenger','cop','swat','vendor',...Object.keys(uniforms)]
function stage(job,weapon,distance=1.34){
  const w=new World(undefined,()=>.8),p=w.add('p1','甲'),style=uniforms[job]
  const q=job?w.npcs.find(n=>style?n.variant>=style&&n.variant<style+12&&n.role==='ped':n.role===job):w.add('p2','乙')
  w.vehicles=[];w.craft=[];w.shops=[];w.npcs=job?[q]:[];w.actors=[p,q]
  // The raw damage cases need an unarmoured target regardless of spawn equipment.
  if(!job)Object.assign(q,{armor:0,helmet:0})
  Object.assign(q,{x:-74,y:0,z:139+distance,yaw:PI,vehicle:null,seat:-1,kind:null,action:'idle',age:1.5,protect:0})
  Object.assign(p,{x:-74,y:0,z:139,yaw:0,aim:true})
  w.act(p.id,'equip',weapon)
  assert.equal(p.weapon,weapon)
  return {w,p,q}
}

// Keep the rig stationary so that every profession is tested on the exact
// same ray. Use the room's input, trigger, strike clock and scene collision.
function strike({w,p,q},height,x=0,aim=true){
  const d=q.z-p.z
  w.input(p.id,{fire:true,aim,yaw:atan2(x,d),pitch:atan2(q.y+height-eyeHeight(p),hypot(d,x))})
  p.aim=aim
  w.attack(p,p._.input)
  if(p.weapon<2){
    assert.ok(!w.events.some(e=>e.type==='hit'))
    w.time=p._.swing.at
    w.resolveSwing(p,dt)
  }
  return w.events.find(e=>e.type==='hit'&&e.id===q.id)
}

for(const job of jobs)test(job+' · aimed head and chest hits respect the SMG headshot exception',()=>{
  for(let weapon=0;weapon<=6;weapon++)for(const [part,height] of [['head',1.34],['chest',1]]){
    const setup=stage(job,weapon),{w,p,q}=setup,before=q.hp
    const hit=strike(setup,height)
    assert.equal(hit?.part,part,job+' '+weapon)
    if(weapon===3&&part==='head'){
      assert.equal(hit.damage,38)
      assert.equal(q.hp,before-38)
      assert.ok(!w.events.some(e=>e.type==='kill'))
      continue
    }
    assert.equal(hit.damage,before)
    assert.equal(q.hitPart,part)
    assert.equal(q.hp,0)
    assert.ok(p.wanted>0)
    const frame=w.snapshot(),packet=JSON.stringify({...frame,full:true})
    const kill=frame.events.filter(e=>e.type==='kill')
    assert.equal(kill.length,1)
    assert.equal(kill[0].part,part)
    const label=part==='head'?'頭部':'上胸'
    assert.ok(damageText(hit).includes(label)&&deathNote(kill[0],'目標').includes(label))
    for(const peer of [{},{}]){
      unpack(JSON.parse(packet),peer)
      const n=peer.npcs.get(q.id)
      assert.deepEqual([n.hp,n.hitPart,n.action,n.respawn],[0,part,'dead',10])
    }
  }
})

test('real moving seats clear after an aimed punch, baton swing or shot through the exposed side',()=>{
  for(const [role,seat] of [['driver',0],['passenger',1],['rider',0],['cop',0],['swat',0],['swat',1]])
    for(const weapon of [0,1,2])for(const [part,height] of [['chest',.81],['head',1.05]]){
      const w=new World(undefined,()=>.8),p=w.add('p1','甲')
      const n=w.npcs.find(a=>a.role===role&&a.vehicle&&a.seat===seat)
      const v=w.vehicles.find(a=>a.id===n.vehicle)
      w.vehicles=[v];w.craft=[];w.npcs=w.npcs.filter(a=>a.vehicle===v.id);w.shops=[]
      const yaw=n.yaw+seatSide(v.kind,seat)*PI/2,d=weapon===2?3.2:1.24
      Object.assign(p,{x:n.x+Math.sin(yaw)*d,y:0,z:n.z+Math.cos(yaw)*d})
      w.act(p.id,'equip',weapon)
      w.input(p.id,{fire:true,aim:true,yaw:yaw+PI,pitch:atan2(n.y+height-1.48,d)})
      for(let i=0;i<5;i++)w.step(dt)
      const frame=w.snapshot(),kill=frame.events.find(e=>e.type==='kill'&&e.id===n.id)
      assert.equal(kill?.part,part)
      assert.equal(kill.by,p.id)
      assert.equal(v.broken,v.kind==='bike'?0:1<<(7-seat))
      for(const peer of [{},{}]){
        unpack(JSON.parse(JSON.stringify({...frame,full:true})),peer)
        const victim=peer.npcs.get(n.id),vehicle=peer.vehicles.get(v.id)
        assert.deepEqual([victim.hp,victim.vehicle,victim.action,vehicle.seats[seat]],[0,null,'dead',null])
        assert.equal(vehicle.broken,v.broken)
      }
    }
})

test('the chest boundary moves with the build, crouch, seated forward lean, turn and flinch',()=>{
  for (const variant of [0,1,2,28,49])for(const action of ['idle','chair','cheeks','register','cover','hurt','drive']){
    const s={variant,role:'ped',hp:100,action,age:.23,seat:1,steer:1,brace:1,hit:action==='hurt'?.25:0,impact:1.1}
    if(action==='drive')s.vehicle='v1'
    const p=frogPose(s),[w,h]=frogBuild(s)??[1,1]
    for(const [y,part] of [[.965,'body'],[.967,'chest']])for(const side of [-1,1]){
      const [x,u,z]=torsoPoint(p,[.173*side,y,.263])
      assert.equal(frogTorsoRegion(s,p,x*w,u*h,z*w),part)
    }
  }
  // Shoot from the side through the actual tilted frame of the occupied seat.
  for (const seat of [0,1])for(const spin of [-1,1]){
    const v={kind:'sedan',x:10,y:0,z:0,yaw:.52,speed:12,accel:-11,spin}
    const n={...seatPose(v,seat),hp:100,role:seat?'passenger':'driver',kind:v.kind,
      vehicle:'v1',seat,action:'drive',age:.91}
    const {pitch,lean}=vehiclePose(v)
    const world=p=>p.applyEuler(new Euler(pitch,v.yaw,lean,'YXZ'))
    const dir=world(new Vector3(seat?1:-1,0,0))
    for(const [height,part] of [[.42,'body'],[.81,'chest'],[1.07,'head']]){
      const origin=world(new Vector3(0,height,.03)).add(n).addScaledVector(dir,-3)
      assert.equal(traceActor(origin,dir,n,v).part,part)
    }
  }
})

test('ordinary belly, leg and arm hits preserve previous gun and melee damage',()=>{
  for(const weapon of [0,1,2,3,5])for(const [part,y,x] of [['body',.61,0],['leg',.05,.16],['arm',.85,.39]]){
    const setup=stage('ped',weapon), hit=strike(setup,y,x)
    assert.equal(hit?.part,part)
    const damage=Math.ceil(weapons[weapon].damage*(weapon<2||part==='body'?1:.8))
    assert.equal(hit.damage,damage)
    assert.equal(setup.q.hp,100-damage)
    assert.equal(setup.q.action,'hurt')
  }
})

test('pellet seven can be the only vital hit; it owns the point and one death',t=>{
  for(const [sample,part] of [[.5,'body'],[.8,'chest'],[.99,'head']]){
    const setup=stage('swat',4,9.5),{w,q}=setup
    let draw=0
    // Only change the seventh pitch draw. Exercise the actual spread, map,
    // part intersection and per-target accumulation, without stubbing a hit.
    const random=t.mock.method(Math,'random',()=>++draw===14?sample:.5)
    const hit=strike(setup,.84)
    random.mock.restore()
    const shots=w.events.filter(e=>e.type==='shot')
    assert.deepEqual(shots.map(e=>e.part),[...Array(6).fill('body'),part])
    assert.equal(w.events.filter(e=>e.type==='hit').length,1)
    const down=part!=='body',contact=shots[down?6:0]
    assert.equal(w.events.filter(e=>e.type==='kill').length,+down)
    assert.equal(hit.part,part)
    assert.deepEqual(hit.point,{x:contact.tx,y:contact.ty,z:contact.tz})
    assert.equal(q.hp,down?0:52)
  }
})

test('PvP uses independent damage values before armour, protection and frontal block',()=>{
  const raw=[[32,16,12],[65,34,25],[85,34,25],[38,24,17],null,[108,36,27],[150,90,70]]
  for(const weapon of [0,1,2,3,5,6])for(const [part,y,x,index] of [['chest',1.18,0,1],['head',1.6,0,0],['arm',1.08,.33,2]]){
    const setup=stage(null,weapon)
    const hit=strike(setup,y,x)
    assert.equal(hit?.part,part,weapon+' '+part)
    assert.equal(hit.damage,Math.min(100,raw[weapon][index]))
  }
  const armour=stage(null,2), block=stage(null,0)
  armour.q.armor=50
  const hit=strike(armour,1.6)
  assert.deepEqual([hit.damage,hit.absorbed,armour.q.hp,armour.q.armor],[85,0,15,50])
  const helmet=stage(null,2)
  Object.assign(helmet.q,{helmet:50,armor:100})
  const protectedHead=strike(helmet,1.6)
  assert.deepEqual([protectedHead.damage,protectedHead.absorbed,helmet.q.hp,helmet.q.helmet,helmet.q.armor],
    [68,17,32,33,100])
  block.q.weapon=0;block.q.aim=true
  const guard=strike(block,1.6)
  assert.deepEqual([guard.part,guard.guard,guard.damage,'stamina' in block.q],['head',true,6,false])
  for(const role of [null,'ped'])for(const weapon of [0,1,2,4]){
    const setup=stage(role,weapon)
    setup.q.protect=1
    assert.equal(strike(setup,role?1.32:1.6),undefined)
    assert.equal(setup.q.hp,100)
  }
})

test('a mixed PvP volley applies head and torso mitigation only to the corresponding pellets',t=>{
  const setup=stage(null,4,9.5)
  setup.q.armor=60
  setup.q.helmet=50
  let draw=0
  t.mock.method(Math,'random',()=>++draw===14?.8:.5)
  const hit=strike(setup,1.24)
  assert.deepEqual(setup.w.events.filter(e=>e.type==='shot').map(e=>e.part),[...Array(6).fill('chest'),'head'])
  assert.deepEqual([hit.damage,hit.absorbed,hit.part,setup.q.hp,setup.q.armor,setup.q.helmet],[63,20,'head',37,43,47])
  assert.equal(setup.w.events.filter(e=>e.type==='hit').length,1)
})

test('a natural three-hit combo still connects; precision does not snap to off-axis targets',()=>{
  const {w,p,q}=stage('ped',0)
  q._.wait=5
  for(let i=0;i<28;i++){
    // Stop at the third contact, before the faster cooldown starts a new combo.
    if(w.events.filter(e=>e.type==='hit'&&e.id===q.id).length>=3)break
    w.input(p.id,{fire:true,yaw:0})
    w.step(dt)
  }
  const hits=w.events.filter(e=>e.type==='hit'&&e.id===q.id)
  assert.deepEqual(hits.map(e=>[e.combo,e.damage]),[[0,19],[1,19],[2,29]])
  assert.equal(q.hp,33)
  for (const weapon of [0,1]){
    const skip=stage('ped',weapon)
    assert.equal(strike(skip,1.3,1.25),undefined)
    const wall=stage('ped',weapon)
    Object.assign(wall.p,{x:-31.5,z:-70.7})
    Object.assign(wall.q,{x:-31.5,z:-69.4})
    assert.equal(strike(wall,1.3),undefined)
    assert.equal(wall.w.events.find(e=>e.type==='shot').tz,-70)
  }
})

test('precision animation raises the contact point without driving the crouched baton into the floor',()=>{
  for(const weapon of [0,1])for(const heavy of [false,true])for(const crouch of [false,true]){
    const m=person({id:'p1'}),ys=[]
    for(const pitch of [-1.45,-.48,.12]){
      const s={weapon,age:strikePeak(weapon,heavy,0),action:heavy?'heavy':'punch',hp:100,yaw:0,pitch,aim:true,crouch}
      m.userData.update(s,s.age,1/60)
      m.updateMatrixWorld(true)
      const p=weapon?m.getObjectByName('held').localToWorld(new Vector3(0,0,.585)):
        m.getObjectByName('leftFist').getWorldPosition(new Vector3())
      ys.push(p.y)
    }
    assert.ok(ys[0]>.04&&ys[2]>ys[1]+.18)
  }
})

test('blast and vehicle damage do not acquire weapon multipliers from the owner',()=>{
  for(const job of ['swat',null])for(const contact of [{blast:8},{cause:'bolt'},{cause:'crash'},{cause:'vehicle'}]){
    const {w,p,q}=stage(job,6),before=q.hp
    w.hurt(q,35,p,0,contact)
    assert.equal(q.hp,before-35)
    assert.equal(w.events.find(e=>e.type==='hit').part,undefined)
  }
})

test('front, rear and side rays follow the rendered head through punch, hit, duck and riding poses',()=>{
  for (const pose of [
    {action:'idle'}, {action:'crouch',crouch:true}, {action:'dodge',age:.12},
    {action:'punch',age:.105}, {action:'punch',age:.115,combo:1}, {action:'heavy',age:.155},
    {action:'heavy',age:.16,crouch:true,weapon:1}, {action:'shoot',weapon:4,age:.01},
    {action:'hurt',hit:.26,impact:PI/2,hitPart:'arm'}, {action:'hurt',hit:.26,impact:PI,hitPart:'leg'},
    {action:'hurt',hit:.27,impact:0,hitPart:'head'}, {action:'drive',vehicle:'v',seat:0,steer:.8},
    {action:'scared',vehicle:'v',seat:1,hit:.36,steer:-1}
  ]) {
    const s={id:'p2',hp:100,x:0,y:0,z:0,yaw:0,pitch:0,age:.3,weapon:0,...pose}
    const m=person(s)
    for(let i=0;i<16;i++)m.userData.update(s,i/60,1/60)
    m.updateMatrixWorld(true)
    const centre=m.getObjectByName('head').getWorldPosition(new Vector3())
    for(const dir of [new Vector3(1,0,0),new Vector3(-1,0,0),new Vector3(0,0,1),new Vector3(0,0,-1)]){
      const origin=centre.clone().addScaledVector(dir,-3)
      const hit=traceActor(origin,dir,s)
      assert.equal(hit.part,'head',JSON.stringify(pose))
      assert.ok(Math.abs(hit.dist-2.82)<.068,JSON.stringify(pose))
    }
  }
})

test('runway crossfire: projected target and first real mesh contact agree with the room',()=>{
  for(const [key,ticks] of [['punch',4],['punch',5],['heavy',5],['heavy',6],['chest',0],['arm',0]]){
    const frog=!ticks,{w,p,q}=stage(frog?'ped':null,2)
    Object.assign(q,{x:-70,z:139,yaw:0,age:.23})
    if(frog)q.variant=0
    const m=frog?makeFrog('ped',0):person(q)
    if(ticks)w.input(q.id,{fire:key==='punch',heavy:key==='heavy',yaw:0})
    for(let i=0;i<ticks;i++)w.step(dt)
    m.position.copy(q)
    m.userData.update(q,w.time,0,1)
    m.updateMatrixWorld(true)
    m.children[0].skeleton?.update()
    const centre=frog?new Vector3(q.x,.995,q.z+(key==='arm'?.03:-.02)):
      m.getObjectByName('head').getWorldPosition(new Vector3())
    const origin=new Vector3(p.x,p.y+eyeHeight(p),p.z),d=centre.sub(origin).normalize()
    const ray=new Raycaster(origin,d),first=ray.intersectObject(m,true)[0]
    if(frog){
      const mesh=first.object,i=first.face.a
      const joint=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)]
      assert.equal(joint.name,key==='arm'?'arm-1':'torso')
    }else assert.equal(first.object.parent.name,'head')
    const view={yaw:atan2(d.x,d.z),pitch:Math.asin(d.y),aim:true}
    const state=unpack({...w.snapshot(),full:true},{}),me=state.players.get(p.id)
    const camera=new PerspectiveCamera(63,16/9,.035,330)
    const rig=followCamera(camera)(me,me,view,state.vehicles,dt,state.craft)
    camera.fov=rig.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const preview=sight(camera,rig,me,state)
    assert.equal(preview.target?.id,q.id)
    assert.equal(preview.part,frog?key:'head')
    w.input(p.id,{...view,fire:true})
    w.step(dt)
    assert.equal(w.events.find(e=>e.id===p.id&&e.type==='shot')?.part,preview.part)
    assert.equal(q.hp,frog?key==='arm'?72:0:15)
    m.userData.dispose?.()
  }
})
