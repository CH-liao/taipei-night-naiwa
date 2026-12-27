import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector2,Vector3} from 'three'
import {person} from '../public/people.js'
import {firstPersonKit} from '../public/first-person.js'
import {weapons} from '../public/arsenal.js'
import {movePlayer} from '../public/locomotion.js'
import {advanceStride,heldClip,humanVolumes,supportPoint} from '../public/stance.js'

const dt=1/60
const point=(m,n)=>m.getObjectByName(n).getWorldPosition(new Vector3())
const visible=h=>{
  for(let o=h.object;o;o=o.parent)if(!o.visible)return false
  return true
}
function take(weapon,sequence){
  const s={id:'solo',hp:100,helmet:50,weapon,age:1,action:'walk',x:0,y:0,z:123,pitch:0,yaw:0}
  const model=person(s),kit=firstPersonKit(),ray=new Raycaster(),axis=new Vector2()
  const stats={weapon,sequence,frames:0,foot:0,knee:0,hip:0,hand:0,barrel:0,near:0,grip:0,hitError:0,centre:0,steps:0}
  const ground={min:Infinity,max:-Infinity,strike:0},planted=[],last={}
  let prev,lastStep=-Infinity
  const count=sequence==='feed'?Math.ceil(weapons[weapon].reload/dt)+41:228
  for(let i=0;i<count;i++){
    const feed=sequence==='feed',reversing=sequence==='reverse',jump=sequence==='jump'
    const vx=reversing?(i<44?7.5:i<82?-7.5:i<107?0:i<146?-4.5:i<178?4.5:0):0
    const vz=reversing?(i<178?0:-7.5):feed?4.5:i<100?7.5:i<140?0:3.25
    s.x+=vx*dt;s.z+=vz*dt;s.speed=Math.hypot(vx,vz)
    s.aim=!feed&&!reversing&&i>=125
    s.crouch=jump&&(i>=77&&i<111||i>=139&&i<204)
    const air=(i-34)*dt
    s.airborne=jump&&i>=34&&i<75
    s.y=s.airborne?6.5*air-9.5*air*air:0
    s.vy=s.airborne?6.5-19*air:0
    const fire=!feed&&i>=30&&i<202
    const interval=Math.ceil(weapons[weapon].rate/dt-1e-8)
    s.reload=feed&&i>=20?Math.max(0,weapons[weapon].reload-(i-20)*dt):0
    s.action=s.reload?'reload':fire?'shoot':'walk'
    s.age=s.reload?(i-20)*dt:fire?(i-30)%interval*dt:i*dt
    advanceStride(s,dt)
    model.position.copy(s)
    const contact=model.userData.update(s,i*dt,dt)
    model.updateMatrixWorld(true)
    if(sequence==='burst'){
      let low=Infinity,slide=Infinity
      for(const side of ['left','right']){
        const foot=model.getObjectByName(side+'Foot')
        const sole=new Box3().setFromObject(model.getObjectByName(side+'Sole'),true).min.y
        low=Math.min(low,sole)
        if(contact.step&&side===(contact.step<0?'left':'right'))ground.strike=Math.max(ground.strike,sole)
        // Check the same heel/toe point in the world on successive frames.
        const points=[-.085,.211].map(z=>new Vector3(0,-.089,z).applyMatrix4(foot.matrixWorld))
        if(i>=12&&s.speed)for(let j=0;j<points.length;j++){
          const a=points[j],b=last[side][j]
          if(a.y<.001&&b.y<.001)slide=Math.min(slide,Math.hypot(a.x-b.x,a.z-b.z))
        }
        last[side]=points
      }
      ground.min=Math.min(ground.min,low)
      ground.max=Math.max(ground.max,low)
      if(Number.isFinite(slide))planted.push(slide)
    }
    const fp=kit.update(s,i*dt,dt,weapon===21?.58:16/9)
    kit.scene.updateMatrixWorld(true)
    ray.setFromCamera(axis,kit.camera)
    if(ray.intersectObjects(kit.scene.children,true).some(visible))stats.centre++
    const held=model.getObjectByName('held'),grip=supportPoint(heldClip(s))
    const target=new Vector3(grip.x,grip.y,grip.z)
    stats.grip=Math.max(stats.grip,
      held.worldToLocal(point(model,'leftFist')).length(),
      held.worldToLocal(point(model,'rightFist')).distanceTo(target),
      fp.tool.worldToLocal(fp.left.hand.position.clone()).distanceTo(target))
    const parts=humanVolumes(s,false)
    const at=name=>model.worldToLocal(point(model,name))
    const now={hip:at('hips'),barrel:model.worldToLocal(model.userData.barrel(new Vector3())),near:fp.tool.position.clone()}
    for(const side of ['left','right'])for(const [name,region,key] of [['Fist','arm','hand'],['Knee','shin','knee'],['Foot','foot','foot']]){
      const p=at(side+name)
      now[key+side]=p
      const error=Math.min(...parts.filter(a=>a.part===region).map(a=>p.distanceTo(a)))
      stats.hitError=Math.max(stats.hitError,error)
    }
    if(contact.step){
      stats.steps++
      assert.ok(!s.airborne&&i-lastStep>3)
      lastStep=i
    }
    if(i>=12){
      for(const [name,v] of Object.entries(now)){
        const key=name.replace(/left|right/,'')
        const movement=v.distanceTo(prev[name])
        if(sequence==='burst'&&key==='foot'&&movement>stats.foot)ground.peakFrame=i
        stats[key]=Math.max(stats[key],movement)
      }
      stats.frames++
    }
    prev=now
  }
  if(sequence==='burst'){
    planted.sort((a,b)=>a-b)
    stats.ground={...ground,pairs:planted.length,p50:planted[planted.length>>1],p95:planted[Math.floor(.95*planted.length)],worst:planted.at(-1)}
  }
  return stats
}

for(const [k,sequence] of [[3,'reverse'],[5,'burst'],[3,'jump'],[4,'feed'],[21,'feed']]){
  test('solo pose · '+sequence+' '+k,t=>{
    const report=take(k,sequence)
    t.diagnostic(JSON.stringify(report))
    assert.equal(report.centre,0)
    assert.ok(report.steps>3)
    assert.ok(report.grip<.0001)
    assert.ok(report.hitError<.028)
    assert.ok(report.barrel<.19&&report.hand<.13&&report.near<.048)
    assert.ok(report.foot<.185&&report.knee<.25)
    if(sequence==='feed')assert.ok(report.barrel<.065)
    if(sequence==='burst'){
      assert.ok(report.foot<.14)
      const g=report.ground
      assert.ok(g.min>=0&&g.max<.034&&g.strike<.001)
      assert.ok(g.pairs>=118&&g.p50<.001&&g.p95<.038&&g.worst<.08)
    }
  })
}

test('partial feed keeps a single working pose when shooting, jumping and landing interrupt the action clock',()=>{
  for(const weapon of [4,21]){
    const s={hp:100,weapon,x:0,y:0,z:135,pitch:0,yaw:0}
    const full=weapons[weapon].reload*4/6
    let peak=0,previous=0,insertions=0,phase=0
    for(let tick=0;tick<=Math.ceil(full*60);tick++){
      s.action=tick<9?'shoot':tick<14?'reload':tick<50?'jump':'reload'
      s.age=tick<9?(tick+5)*dt:tick<14?(tick-9)*dt:tick<50?(tick-14)*dt:(tick-50)*dt
      s.airborne=s.action==='jump'
      s.reload=Math.max(0,full-tick*dt)
      advanceStride(s,dt)
      const clip=heldClip(s)
      peak=Math.max(peak,Math.abs(clip.carry-previous))
      previous=clip.carry
      if(s.reload>.14&&full-s.reload>.141)assert.equal(clip.carry,1)
      if(phase<.5&&clip.time>=.5)insertions++
      phase=clip.time
    }
    assert.equal(insertions,4)
    assert.equal(previous,0)
    assert.ok(peak<.19)
    assert.equal(s.stride.length,11)
  }
})

test('local movement at 30 Hz maintains visible contacts through ADS, crouch, jump and an abrupt stop',()=>{
  const s={id:'local',hp:100,weapon:3,x:0,y:0,z:139,yaw:0,pitch:0,stamina:100,action:'idle',age:1}
  const m=person(s)
  let landings=0,steps=0,phaseAtTakeoff
  for(let i=0;i<132;i++){
    const input={x:i<67?1:i<96?-1:0,z:0,sprint:i<18,aim:i>=18&&i<88,crouch:i>=53&&i<81,fire:i<75}
    movePlayer(s,input,1/30,[s],[],{jump:i===26})
    s.action=input.fire?'shoot':s.speed?'walk':'idle'
    s.age=input.fire?(i%3)/30:i/30
    advanceStride(s,1/30)
    m.position.copy(s)
    const contact=m.userData.update(s,i/30,1/30)
    if(s.airborne){
      phaseAtTakeoff??=s.gaitPhase
      assert.equal(s.gaitPhase,phaseAtTakeoff)
      assert.equal(contact.step,0)
    }
    if(contact.land)landings++
    if(contact.step)steps++
    if(i>=96)assert.equal(contact.step,0)
    m.updateMatrixWorld(true)
    const parts=humanVolumes(s,false)
    for(const side of ['left','right'])for(const [key,part] of [['Fist','arm'],['Knee','shin'],['Foot','foot']]){
      const pos=m.worldToLocal(point(m,side+key))
      assert.ok(parts.some(h=>h.part===part&&pos.distanceTo(h)<.027),[i,side,key].join(' '))
    }
  }
  assert.equal(landings,1)
  assert.ok(steps>5)
})
