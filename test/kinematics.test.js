import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,PerspectiveCamera,Raycaster,Vector3,ShaderLib} from 'three'
import {person} from '../public/people.js'
import {traceActor} from '../public/rules.js'
import {advanceStride,humanVolumes,lowerStance} from '../public/stance.js'
import {selfView,clearRadius} from '../public/self-view.js'
import {followCamera} from '../public/camera.js'

const dt=1/60
const origin=()=>({hp:100,id:'p1',x:0,y:0,z:127,yaw:Math.PI,pitch:-.09,action:'idle',age:0,weapon:3})
const at=(m,name)=>m.getObjectByName(name).getWorldPosition(new Vector3())

for(const [x,z] of [[0,4.5],[4.5,0],[-4.5,0],[0,-4.5],[3.182,3.182],[5.303,5.303],[0,7.5]])test('sole drift and articulated gun carry '+[x,z],t=>{
  const p={...origin(),yaw:0,action:'walk'},m=person(p),sole=[],twist=[],elbow=[],sliding=[]
  for(const side of ['left','right'])for(const u of [-.0825,.0825])for(const v of [-.085,.211])
    sole.push([m.getObjectByName(side+'Foot'),new Vector3(u,-.089,v)])
  let prev
  for(let i=0;i<240;i++){
    m.position.set(x*i*dt,0,z*i*dt)
    m.userData.update(p,i*dt,dt)
    m.updateMatrixWorld(true)
    const points=sole.map(([b,q])=>q.clone().applyMatrix4(b.matrixWorld))
    if(i>=60){
      const slide=Math.min(...points.map((q,j)=>q.y<.001&&prev[j].y<.001?1000*Math.hypot(q.x-prev[j].x,q.z-prev[j].z):Infinity))
      if(isFinite(slide))sliding.push(slide)
      twist.push(m.getObjectByName('head').parent.rotation.y)
      elbow.push(m.getObjectByName('rightFist').parent.rotation.x)
      assert.ok(at(m,'hips').y>.62)
      const gap=new Box3().setFromObject(m.getObjectByName('held'),true).distanceToPoint(at(m,'rightFist'))
      assert.ok(gap<.025)
    }
    prev=points
  }
  sliding.sort((a,b)=>a-b)
  const median=sliding[sliding.length>>1],p95=sliding[Math.floor(.95*sliding.length)]
  const span=a=>Math.max(...a)-Math.min(...a)
  t.diagnostic(JSON.stringify({median,p95,groundPairs:sliding.length,twist:span(twist),flex:span(elbow)}))
  assert.ok(sliding.length>=65&&median<2&&p95<(z===0?17:60))
  assert.ok(span(twist)>.03&&span(elbow)>.02)
})

test('lateral transfer keeps the sternum on the chest ray for every phase without pulling the hips down',()=>{
  for(const speed of [2.4,4.5,7.5])for(let i=0;i<120;i++){
    const s={...origin(),z:0,yaw:0,pitch:0,action:'walk',weapon:0,
      stride:[100*speed,0,0,0,0,0,260,0,1],gaitPhase:i/120}
    const legs=[{d:-1},{d:1}],{hip}=lowerStance(s,s,0,legs)
    assert.ok(hip.y>.745&&hip.y<.815)
    assert.ok(legs[1].x-legs[0].x>.155)
    for(const offset of [-4,-1,1,4]){
      const eye=new Vector3(offset,1.48,10)
      const dir=new Vector3(-offset,-.26,-10).normalize()
      assert.equal(traceActor(eye,dir,s).part,'chest')
    }
  }
})

test('pelvis and knee reach across strafe angles at walking and sprinting speeds',()=>{
  for(const speed of [2.4,4.5,5.9,7.5])for(let a=0;a<6.28;a+=Math.PI/12)for(let i=0;i<120;i++){
    const p={...origin(),stride:[100*speed*Math.sin(a),100*speed*Math.cos(a),0,0,0,0,260,0,1],gaitPhase:i/120}
    const legs=[{d:-1},{d:1}],{hip}=lowerStance(p,p,p.yaw,legs)
    assert.ok(hip.y>.608&&hip.y<.84,'hip '+hip.y+' at '+[speed,a,i])
    assert.ok(legs[0].x<legs[1].x)
  }
})
for(const weapon of [2,3,4,5,6])test('support grip, posture and replicated arms for '+weapon,()=>{
  const p={...origin(),weapon},m=person(p)
  m.rotation.y=p.yaw
  for(let i=0;i<75;i++){
    p.aim=i>=25&&i<54
    advanceStride(p,1/30)
    m.position.copy(p)
    m.userData.update(JSON.parse(JSON.stringify(p)),i/30,1/30)
    m.updateMatrixWorld(true)
    const hand=at(m,'rightFist'),held=m.getObjectByName('held')
    assert.ok(new Box3().setFromObject(held,true).distanceToPoint(hand)<.01)
    const local=m.worldToLocal(hand.clone())
    const volumes=humanVolumes(p,false)
    assert.ok(volumes.some(a=>a.part==='arm'&&local.distanceTo(a)<.008))
    const palm=held.worldToLocal(hand)
    assert.ok(palm.x>0&&palm.x<.06&&Math.abs(palm.y)<.04)
    if(weapon!==2)assert.ok(palm.z>.085&&palm.z<.19)
  }
})

test('at the reported resolution the centre ray clears the actual meshes during firing and transitions',t=>{
  const ray=new Raycaster(),cars=new Map()
  let frames=0
  for(const site of [{x:0,z:127},{x:17.291,z:-12.893}])
  for(const distance of [.65,.8,1,1.4])for(const action of ['jump','crouch','aim','cancel','stand'])for(const helmet of [0,50]){
    const p={...origin(),...site,helmet,armor:helmet},m=person(p),camera=new PerspectiveCamera(60,1825/1066,.035,330),follow=followCamera(camera)
    const v={settings:{distance,shoulder:-1},yaw:p.yaw,pitch:p.pitch}
    for(let i=-25;i<36;i++){
      const time=Math.max(0,i/60)
      p.aim=v.aim=i>=0&&(action==='aim'||action==='cancel'&&i<5)
      p.crouch=action==='crouch'&&i>=0
      p.airborne=action==='jump'&&i>=0
      p.y=p.airborne?6.5*time-9.5*time*time:0
      p.vy=p.airborne?6.5-19*time:0
      p.action=i>=0&&i<7?'shoot':'idle';p.age=time
      m.position.copy(p);m.rotation.y=p.yaw
      m.userData.update(p,(i+25)*dt,dt)
      m.updateMatrixWorld(true)
      const rig=follow(p,p,v,cars,dt)
      camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      if(i<0)continue
      frames++
      ray.setFromCamera({x:0,y:0},camera)
      const hit=ray.intersectObject(m,true).find(h=>{
        for(let o=h.object;o;o=o.parent)if(!o.visible)return false
        return true
      })
      assert.ok(!hit||rig.hideSelf,[distance,action,helmet,i,hit?.object.name].join(' '))
    }
  }
  assert.equal(frames,2880)
  t.diagnostic(frames+' central rays')
})

test('centre clearance is local, resizes in drawing-buffer pixels and restores shared materials on boarding',()=>{
  const canvas={width:1825,height:1066},apply=selfView(canvas),p=origin(),me=person(p),other=person(p)
  for(const m of [me,other])m.userData.update(p,1,dt)
  const mesh=m=>m.getObjectByName('head').children[0]
  const shared=mesh(other).material
  assert.equal(mesh(me).material,shared)
  apply(me,true)
  const local=mesh(me).material,shader={fragmentShader:ShaderLib.standard.fragmentShader,uniforms:{}}
  local.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/if\(radius<=0.024\) discard/)
  assert.ok(clearRadius*canvas.height>24)
  assert.equal(mesh(other).material,shared)
  assert.equal(local.depthTest,true)
  canvas.width=2880;canvas.height=1620
  apply(me,true)
  assert.equal(mesh(me).material,local)
  assert.equal(shader.uniforms.sightSize.value.y,1620)
  apply(me,false)
  assert.equal(mesh(me).material,shared)
})

test('idle pistol grip clears the sternum, raised hands intercept the same 2m shot',()=>{
  const o=new Vector3(0,1.48,2),d=new Vector3(0,-.28,-2).normalize()
  for(const aim of [false,true]){
    const s={...origin(),z:0,yaw:0,pitch:0,weapon:2,aim}
    const m=person(s)
    for(let i=0;i<30;i++)m.userData.update(s,i*dt,dt)
    m.updateMatrixWorld(true)
    const first=new Raycaster(o,d).intersectObject(m,true).find(hit=>{
      for(let n=hit.object;n;n=n.parent)if(n.name==='held'||!n.visible)return false
      return true
    })
    const hit=traceActor(o,d,s)
    assert.equal(hit.part,aim?'arm':'chest')
    assert.ok(Math.abs(hit.dist-first.distance)<.02)
    // The palm and thumb live below the hand joint on Niu Lai's skinned rig.
    const hand=first.object.parent
    assert.equal(hand===m.getObjectByName('leftFist')||hand===m.getObjectByName('rightFist'),aim)
    if(aim)assert.match(first.object.name,/^ox-(palm-?1|thumb)$/)
  }
})
