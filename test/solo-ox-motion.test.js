import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Raycaster,Quaternion} from 'three'
import {person} from '../public/people.js'
import {outfit} from '../public/controls.js'
import {weapons,isGun,isThrowable} from '../public/arsenal.js'
import {advanceStride,drawTime,heldClip,humanVolumes,strikePeak,supportPoint} from '../public/stance.js'
import {traceActor,seatPose} from '../public/rules.js'

// Only scene objects and the game's own state transitions. No canvas,
// renderer, server, network or profile storage is needed for these checks.
const dt=1/60
const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const mm=value=>Math.round(value*1e6)/1e3
const node=(m,name)=>{
  const part=m.getObjectByName(name)
  assert.ok(part,'missing '+name)
  return part
}
const at=(m,name)=>node(m,name).getWorldPosition(vec())
const angles=m=>m.getWorldQuaternion(new Quaternion())
const report=(t,data)=>t.diagnostic(JSON.stringify(data))
function actor(look=0,id='p1'){
  const s={id,look,x:11,y:0,z:127,yaw:.19,pitch:0,weapon:0,age:0,hp:100,speed:0,
    loaded:true,action:'idle',hit:0,armor:0,helmet:0,sling:5,holster:2}
  return {s,m:person(s),time:0}
}
function frame(r,change={}){
  const {m,s}=r
  Object.assign(s,change)
  advanceStride(s,dt)
  m.position.copy(s)
  m.rotation.y=s.yaw
  m.userData.update({...s},r.time,dt)
  m.updateMatrixWorld(true)
  r.time+=dt
  return node(m,'held')
}

test('牛來 · 一個角色依次切換全部裝備，出裝、操作、收納都保留原掛點',t=>{
  const r=actor(21),{s,m}=r
  const spine=node(m,'head').parent,hips=node(m,'hips')
  assert.equal(node(m,'holster').parent,hips)
  assert.equal(node(m,'sling').parent,spine)
  frame(r,{weapon:23})
  const rows=[]
  let frames=0,maxSupport=0,maxPrimary=0,maxHand=0
  for(const k of weapons.keys()){
    const gun=isGun(k),throwing=isThrowable(k),n=Math.ceil(drawTime[k]/dt)+4
    const poses=new Set()
    let peak=0,released=false,initial
    for(let i=0;i<n+25;i++){
      const using=i>=n,age=using?(i-n)*dt:i*dt
      const action=!using?'idle':gun?'shoot':throwing?(age<.18?'prime':'throw'):'punch'
      const tool=frame(r,{weapon:k,action,age:action==='throw'?age-.18:age,
        aim:gun&&using,primed:action==='prime',charge:action==='prime'?.7:0})
      frames++
      poses.add(action)
      assert.equal(tool.parent,gun?spine:node(m,'leftFist').parent)
      assert.equal(node(m,'sling').visible,k!==s.sling)
      assert.equal(node(m,'holster').visible,k!==s.holster)
      if(i===0)assert.equal(s.stride[9],Math.round(drawTime[k]*1000))
      if(i===n-1)assert.equal(s.stride[9],0)
      const hand=at(m,'leftFist')
      if(!initial)initial=hand.clone()
      peak=Math.max(peak,hand.distanceTo(initial))
      assert.ok(tool.matrixWorld.elements.every(Number.isFinite))
      if(gun){
        const grip=supportPoint(heldClip(s))
        maxPrimary=Math.max(maxPrimary,tool.worldToLocal(hand).length())
        maxSupport=Math.max(maxSupport,tool.worldToLocal(at(m,'rightFist')).distanceTo(grip))
        const muzzle=m.userData.barrel(vec())
        assert.ok(muzzle.distanceTo(tool.localToWorld(tool.userData.tip(vec())))<1e-7)
        assert.ok(m.userData.eject(vec()).distanceTo(muzzle)>.02)
      }else{
        const gap=tool.getWorldPosition(vec()).distanceTo(hand)
        maxHand=Math.max(maxHand,gap)
        assert.ok(gap<(throwing?.084:1e-5),k+' hand '+gap)
        assert.equal(m.userData.barrel,null)
        assert.equal(m.userData.eject,null)
      }
      if(!tool.visible){assert.equal(action,'throw');released=true}
    }
    assert.equal(released,throwing)
    assert.ok(peak>.01,k+' has no motion')
    assert.ok(frame(r,{action:'idle',age:1,aim:false,primed:false}).visible)
    rows.push({weapon:k,drawMs:drawTime[k]*1000,travelMm:mm(peak),poses:[...poses]})
  }
  report(t,{weapons:rows.length,frames,gunPrimaryMm:mm(maxPrimary),gunSupportMm:mm(maxSupport),
    thrownOrMeleeOffsetMm:mm(maxHand),travelMm:rows.map(r=>r.travelMm)})
  assert.equal(rows.length,24)
  assert.ok(maxSupport<1e-4&&maxPrimary<1e-4)
})

test('牛來 · 外觀偏好、姿勢及護具分開保存，單機同時展示多位角色',t=>{
  const avatars=Array.from({length:24},(_,i)=>actor(i,'p'+(i+1)))
  const heads=new Set(),arms=new Set(),expressions=new Set(),styles=new Set()
  for(const [i,r] of avatars.entries()){
    assert.equal(outfit(r.s),i)
    const tool=frame(r,{weapon:i,helmet:i%2?50:0,armor:i%3?100:0,yaw:i*.23})
    heads.add(node(r.m,'head'))
    arms.add(tool)
    expressions.add(node(r.m,'ox-face').morphTargetInfluences)
    const badge=node(r.m,'ox-insignia').geometry.attributes.color
    const colors=new Set()
    for(let j=0;j<badge.count;j++)colors.add([badge.getX(j),badge.getY(j),badge.getZ(j)].join(','))
    styles.add([badge.count,...colors].join('/'))
  }
  assert.equal(heads.size,24)
  assert.equal(arms.size,24)
  assert.equal(expressions.size,24)
  assert.equal(styles.size,24)
  const faces=avatars.map(({m})=>[...node(m,'ox-face').morphTargetInfluences])
  const saved=avatars.map(({m})=>['head','hips','leftFist','rightFoot','held']
    .map(key=>node(m,key).matrixWorld.clone()))
  for(const [i,r] of avatars.entries()){
    const {m}=r
    m.updateMatrixWorld(true)
    for(const [j,key] of ['head','hips','leftFist','rightFoot','held'].entries())
      assert.ok(node(m,key).matrixWorld.equals(saved[i][j]),key+' leaked from a different actor')
    assert.equal(!!m.getObjectByName('helmet'),!!(i%2))
    assert.equal(!!m.getObjectByName('armor'),!!(i%3))
    const face=node(m,'ox-face')
    assert.deepEqual(face.morphTargetInfluences,faces[i])
    const before=angles(node(m,'head'))
    frame(r,{hp:100,action:'hurt',hit:.28,hitPart:'head',impact:i*.13,age:.08,helmet:0,armor:0})
    assert.ok(before.angleTo(angles(node(m,'head')))>.01)
    const pain=face.morphTargetDictionary.expression
    assert.ok(face.morphTargetInfluences[pain]>faces[i][pain])
    assert.ok(!m.getObjectByName('helmet')&&!m.getObjectByName('armor'))
  }
  report(t,{offlineObjects:avatars.length,headJoints:heads.size,heldObjects:arms.size,
    facialRigs:expressions.size,insigniaVariants:styles.size})
})

test('牛來 · 同步臉皮與毛皮的眨眼、視線、耳朵和呼吸，倒地之後恢復',t=>{
  const r=actor(0),face=node(r.m,'ox-face'),coat=node(r.m,'ox-coat')
  const weight=name=>face.morphTargetInfluences[face.morphTargetDictionary[name]]
  const ranges={blink:[],glance:[],twitch:[],breath:[]}
  for(let i=0;i<300;i++){
    frame(r,{age:i*dt})
    assert.deepEqual(face.morphTargetInfluences,coat.morphTargetInfluences)
    for(const name of Object.keys(ranges))ranges[name].push(weight(name))
  }
  const span={}
  for(const [key,values] of Object.entries(ranges)){
    const range=Math.max(...values)-Math.min(...values)
    assert.ok(range>.5,key+' range '+range)
    span[key]=Math.round(range*1000)/1000
  }
  frame(r,{hp:0,age:.8,action:'dead'})
  assert.equal(weight('blink'),1)
  assert.equal(weight('twitch'),0)
  assert.equal(weight('breath'),0)
  for(let i=0;i<30;i++)frame(r,{hp:100,age:i*dt,action:'idle'})
  assert.ok(weight('expression')<.01)
  report(t,{expressionFrames:331,span})
})

test('牛來 · 同一骨架由持槍、受擊、落水、開傘、座位、倒地到重新站立',t=>{
  const r=actor(14),{m,s}=r
  const head=node(m,'head'),base=frame(r,{weapon:6,helmet:50,armor:100})
  const poses=[
    {action:'hurt',hit:.23,hitPart:'belly',impact:2.4},
    {action:'swim',swimming:true,speed:2.6},{action:'swim',swimming:true,climb:.65},
    {action:'jump',parachute:true,airborne:true,vy:-4},
    {action:'drive',vehicle:'v',seat:0,kind:'sedan',speed:11,steer:.43},
    {action:'drive',vehicle:'v',seat:1,kind:'apex',speed:17,braking:.7},
    {action:'drive',vehicle:'v',seat:0,kind:'heli',speed:8},
    {action:'dead',hp:0,impact:1.37},{action:'idle'}
  ]
  let count=0
  for(const pose of poses){
    const stowed=!!(pose.vehicle||pose.swimming||pose.parachute||pose.hp===0)
    Object.assign(s,{hp:100,vehicle:null,seat:-1,kind:null,swimming:false,parachute:false,
      climb:0,airborne:false,vy:0,steer:0,braking:0,hit:0,speed:0},pose)
    for(let i=0;i<=33;i++){
      const tool=frame(r,{age:i*dt})
      assert.equal(head,node(m,'head'))
      assert.equal(tool,base)
      assert.equal(tool.visible,!stowed)
      for(const key of ['holster','sling'])assert.equal(node(m,key).visible,!stowed)
      assert.equal(!!m.getObjectByName('parachute')?.visible,!!s.parachute)
      m.traverseVisible(part=>assert.ok(part.matrixWorld.elements.every(Number.isFinite)))
      count++
    }
    if(!s.hp)assert.equal(traceActor(at(m,'head'),vec(0,0,1),s).part,null)
  }
  assert.ok(at(m,'head').y>1.48)
  report(t,{states:poses.map(p=>p.kind??p.action),frames:count})
})

// Compare a ray into the actual triangle surface with the server's FIRST
// body intersection. Never aim at a replacement mesh or infer a parent's
// meaning from its child order. Geometric cosmetics are retained. Guns,
// inventory, parachute and optional equipment are not part of the body.
const equipment=new Set(['sling','holster','held','armor','helmet','parachute'])
function surfaces(m){
  const zones=new Map([[node(m,'head'),'head']])
  for(const side of ['left','right']){
    const fist=node(m,side+'Fist'),knee=node(m,side+'Knee')
    zones.set(fist.parent.parent,'arm')
    zones.set(knee.parent,'thigh')
    zones.set(knee,'shin')
    zones.set(node(m,side+'Foot'),'foot')
  }
  const meshes=new Map()
  m.traverseVisible(o=>{
    if(!o.isMesh)return
    let zone
    for(let u=o;u;u=u.parent){
      if(equipment.has(u.name))return
      zone??=zones.get(u)
    }
    if(o.isSkinnedMesh&&zone==='thigh'){
      // The whole leg is continuous. Interpolate the actual skin weights
      // where the ray intersected the deformed triangle, across the knee.
      const {skinIndex,skinWeight}=o.geometry.attributes
      const shins=o.skeleton.bones.map(b=>zones.get(b)==='shin')
      meshes.set(o,({face,barycoord})=>{
        let weight=0
        for(const [v,w] of [[face.a,barycoord.x],[face.b,barycoord.y],[face.c,barycoord.z]])
          for(let i=0;i<skinWeight.itemSize;i++)
            if(shins[skinIndex.getComponent(v,i)])weight+=w*skinWeight.getComponent(v,i)
        return weight>.5?'shin':'thigh'
      })
    }else meshes.set(o,zone??'torso')
  })
  return meshes
}

function recordPose(r,pose){
  const {m,s}=r
  const v=pose.kind?{kind:pose.kind,x:11,y:0,z:127,yaw:1.12,speed:13,hp:100,seats:[],id:'v'}:null
  Object.assign(s,{yaw:-.82,age:.5,muzzleGap:50},pose)
  if(v)Object.assign(s,seatPose(v,s.seat),{vehicle:v.id})
  const age=s.age
  for(let i=0;i<=20;i++){
    if(s.action==='walk')s.x+=.098
    frame(r,{age:Math.max(0,age+(i-20)*dt)})
  }
  const body=surfaces(m),all=[...body.keys()]
  const volumes=humanVolumes(s,!s.vehicle&&isThrowable(s.weapon),weapons[s.weapon].reload)
  const joints=[]
  for(const side of ['left','right'])for(const [tag,part] of [['Fist','arm'],['Foot','foot'],['Knee','shin']]){
    const p=m.worldToLocal(at(m,side+tag))
    joints.push(Math.min(...volumes.filter(v=>v.part===part).map(v=>p.distanceTo(v))))
  }
  const centre=m.worldToLocal(node(m,'head').localToWorld(vec(0,.015,0)))
  joints.push(centre.distanceTo(volumes.find(v=>v.part==='head')))
  const rows=[]
  function cast(zone,target,axis,tag=zone){
    const outward=axis.normalize(),origin=target.clone().addScaledVector(outward,2.6)
    const dir=outward.negate()
    const visible=new Raycaster(origin,dir,0,4).intersectObjects(all,false)[0]
    assert.ok(visible,'missing skin '+tag+' '+s.action)
    const hit=traceActor(origin,dir,s,v)
    const surface=body.get(visible.object)
    const mesh=typeof surface==='function'?surface(visible):surface
    const intended=['chest','belly','neck'].includes(zone)?'torso':zone
    rows.push({tag,zone,mesh,hit:hit.part,occluded:mesh!==intended,
      delta:hit.dist-visible.distance,stance:pose.kind??pose.action})
  }
  const head=node(m,'head'),upper=head.parent,coat=node(m,'ox-coat')
  const front=vec(0,0,1).applyQuaternion(angles(upper))
  const cheek=vec(1,0,0).applyQuaternion(angles(head))
  for(const sign of [-1,1]){
    cast('head',head.localToWorld(vec(0,0,0)),cheek.clone().multiplyScalar(sign),'earLine')
    cast('head',coat.localToWorld(vec(0,-.009,.047)),cheek.clone().multiplyScalar(sign),'cheek')
    cast('head',head.localToWorld(vec(0,.015,0)),front.clone().multiplyScalar(sign))
    for(const [part,h] of [['neck',.304],['chest',.123],['belly',-.092]])
      cast(part,upper.localToWorld(vec(0,h,0)),front.clone().multiplyScalar(sign))
    const side=sign===1?'right':'left',out=vec(sign,0,0).applyQuaternion(m.quaternion)
    const knee=node(m,side+'Knee'),foot=node(m,side+'Foot')
    const elbow=node(m,side+'Fist').parent
    cast('arm',elbow.getWorldPosition(vec()).lerp(elbow.parent.getWorldPosition(vec()),.5),out.clone())
    cast('thigh',knee.getWorldPosition(vec()).lerp(knee.parent.getWorldPosition(vec()),.5),out.clone())
    cast('shin',knee.getWorldPosition(vec()).lerp(foot.getWorldPosition(vec()),.54),out.clone())
    cast('foot',foot.localToWorld(vec(0,0,.073)),out.clone())
  }
  cast('head',coat.localToWorld(vec(0,-.058,0)),vec(0,0,1).applyQuaternion(angles(coat)),'bridge')
  return {rows,joints}
}
const poses=[
  {action:'idle'},{action:'walk',speed:5.88},{action:'idle',crouch:true},
  {action:'jump',airborne:true,vy:3.4},{action:'punch',age:strikePeak(0,false,0)},
  {action:'heavy',weapon:1,age:strikePeak(1,true,0)},
  {action:'aim',weapon:5,aim:true,pitch:-.22},{action:'shoot',weapon:6,aim:true,age:.052},
  {action:'reload',weapon:3,reload:.62},{action:'prime',weapon:8,primed:true,charge:.84},
  {action:'hurt',hit:.27,hitPart:'head',impact:2.8},{action:'swim',swimming:true,speed:2.3},
  {action:'jump',airborne:true,parachute:true,vy:-4},
  {action:'drive',seat:0,kind:'apex',steer:.51},{action:'drive',seat:1,kind:'sedan',age:2.1},
  {action:'drive',seat:0,kind:'heli'}
]

test('牛來 · 實際模型表面和權威射線首交點，頭部裝飾與軀幹四肢分開統計',t=>{
  const rays=[],joints=[]
  for(const [i,pose] of poses.entries()){
    const sample=recordPose(actor(i%8),pose)
    rays.push(...sample.rows)
    joints.push(...sample.joints)
  }
  const stats={}
  for(const tag of new Set(rays.map(r=>r.tag))){
    const all=rays.filter(r=>r.tag===tag)
    const hits=all.filter(r=>!r.occluded&&r.hit===r.zone)
    const errors=hits.map(r=>Math.abs(r.delta)).sort((a,b)=>a-b)
    const worst=hits.find(r=>Math.abs(r.delta)===errors.at(-1))
    stats[tag]={rays:all.length,covered:all.filter(r=>r.occluded).length,agree:hits.length,worst:worst?.stance,
      p95Mm:mm(errors[Math.ceil(errors.length*.95)-1]),maxMm:mm(errors.at(-1))}
  }
  const peak=Math.max(...joints)
  const different=rays.filter(r=>!r.occluded&&r.hit!==r.zone)
    .map(({tag,stance,hit,delta})=>({tag,stance,hit,deltaMm:mm(delta)}))
  report(t,{poses:poses.length,rays:rays.length,maxJointMm:mm(peak),stats,different})
  assert.ok(peak<.027)
  // At the neck seam the pitched spine can put the upper chest in front of
  // the neck ellipsoid, including the old avatar's low seat and swim poses.
  for(const d of different)assert.ok(d.tag==='neck'&&d.hit==='chest'&&['apex','swim'].includes(d.stance),
    'unexpected first contact '+JSON.stringify(d))
  for(const [tag,row] of Object.entries(stats)){
    if(tag==='neck'||tag==='earLine')continue // cosmetic overlap changes with tilt and animation
    assert.ok(row.agree>=row.rays*.875,tag+' coverage')
    const limit=({bridge:110,head:130,cheek:75,chest:60,belly:72})[tag]??35
    assert.ok(row.maxMm<=limit,tag+' surface gap '+row.maxMm+' mm')
  }
})

test('牛來 · 實測鼻尖與命中表面的縱深差，左右耳與牛角外端不增加受擊範圍',t=>{
  const r=actor(0),{m,s}=r
  frame(r)
  const head=node(m,'head'),inverse=new Matrix4().copy(head.matrixWorld).invert()
  const tip=vec(),p=vec()
  let side=0,top=0
  for(const name of ['ox-face','ox-coat']){
    const mesh=node(head,name),local=inverse.clone().multiply(mesh.matrixWorld)
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,p).applyMatrix4(local)
      if(p.z>tip.z)tip.copy(p)
      side=Math.max(Math.abs(p.x),side)
      top=Math.max(p.y,top)
    }
  }
  // Aim perpendicular to the visible head. The nose protrusion relative to
  // the old avatar's frontmost vertex is NOT the server gap at nose height.
  const all=[...surfaces(m).keys()]
  const dir=vec(0,0,-1).applyQuaternion(angles(head))
  function cast({x,y}){
    const origin=head.localToWorld(vec(x,y,2))
    const visible=new Raycaster(origin,dir,0,4).intersectObjects(all,false)[0]
    assert.ok(visible,'no visible surface at '+x+','+y)
    assert.ok(['ox-face','ox-coat'].includes(visible.object.name))
    const server=traceActor(origin,dir,s)
    return {visibleMm:mm(2-visible.distance),hit:server.part,
      gapMm:server.part?mm(server.dist-visible.distance):null}
  }
  const local=(name,x,y)=>head.worldToLocal(node(head,name).localToWorld(vec(x,y)))
  const nose=cast(tip)
  const ears=[-1,1].map(sign=>cast(local('ox-coat',sign*.315,.062)))
  const horns=[-1,1].map(sign=>cast(local('ox-face',sign*.252,.254)))
  report(t,{noseTipMm:mm(tip.z),noseHeightMm:mm(tip.y),earSpanMm:mm(side*2),hornTopMm:mm(top),nose,ears,horns})
  assert.equal(nose.hit,'head')
  assert.ok(Math.abs(nose.visibleMm-mm(tip.z))<1)
  assert.ok(nose.gapMm>0&&nose.gapMm<225)
  for(const outer of [...ears,...horns])assert.equal(outer.hit,null)
})

test('outdoor spring seats fold both knees below the water and return to standing',()=>{
  const r=actor(),{m}=r
  const water=36.12
  frame(r,{x:-866.92,y:36,z:-1694.31})
  const standing=at(m,'head').y
  for(let j=1;j<=36;j++)frame(r,{soak:j/36,crouch:true})
  for(const side of ['left','right']){
    assert.ok(at(m,side+'Knee').y<water)
    assert.ok(at(m,side+'Sole').y<water-.25)
    assert.ok(node(m,side+'Knee').rotation.x>1.4)
  }
  assert.ok(at(m,'head').y>water+.2&&at(m,'head').y<standing-.6)
  for(let j=21;j>=0;j--)frame(r,{soak:j/22,crouch:false})
  assert.ok(Math.abs(at(m,'head').y-standing)<.05)
})
