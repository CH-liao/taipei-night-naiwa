import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {outfit,colors} from './controls.js'
import {upperStance,armStance,stepStride,lowerStance,barrelLengths,drawClock,clipPosition,heldClip,gunStance,
  thigh,shin,recoveryStance,recoveryLimb} from './stance.js'
import {isThrowable,throwCount,weapons} from './rules.js'
import {isGun,categoryOf} from './arsenal.js'
import {weaponModel} from './weapon-model.js'
import {throwableModel} from './throwables.js'
import {flyoverX,bridgeHeight} from './map.js'
const {smoothstep,lerp,clamp}=T.MathUtils
const {sin,cos,atan2,abs,min,max,PI}=Math
const mats=new Map(),block=new T.BoxGeometry(),round=new T.SphereGeometry(.5,14,10),tube=new T.CylinderGeometry(.47,.51,1,12)
function part(parent,geo,c,x,y,z,w,h,d){
  if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}))
  const m=new T.Mesh(geo,mats.get(c))
  m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m)
  return m
}
function joint(parent,x,y,z){
  const g=new T.Group()
  g.position.set(x,y,z);parent.add(g);return g
}
const black=0x191a2b,steel=0x465266,yellow=0xf7bd31
// Parts fixed to the same joint keep their colours and normals in one shared buffer.
const rigid=new Map(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.78})
function bake(parent,key){
  const parts=parent.children.filter(m=>m.isMesh&&!m.name)
  if(!rigid.has(key)){
    const geos=parts.map(m=>{
      m.updateMatrix()
      const g=m.geometry.clone().applyMatrix4(m.matrix)
      const color=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
      for(let i=0;i<color.count;i++)m.material.color.toArray(color.array,3*i)
      return g.setAttribute('color',color)
    })
    rigid.set(key,mergeGeometries(geos))
  }
  parent.remove(...parts)
  parent.add(new T.Mesh(rigid.get(key),paint))
}

// The shell and vest are decorative overlays on the head and upper spine.
// Each durability band is a single cached mesh, shared across all outfits.
function protection(type,band){
  const key=type+':'+band
  if(!rigid.has(key)){
    const g=new T.Group(),hull=[0,0x394252,0x384c5e,0x345469,0x335f71][band]
    const stripe=[0,0xff6642,0xec9234,0xf3c255,0x84ece9][band]
    if(type==='helmet'){
      part(g,round,hull,0,.088,-.019,.409,.347,.437)
      part(g,round,black,0,.074,-.007,.419,.102,.45)
      part(g,block,hull,0,.089,.182,.316,.047,.091).rotation.x=.135
      part(g,block,stripe,0,.106,-.232,.142,.033,.012)
      for(const side of [-1,1]){
        part(g,round,hull,side*.163,.021,-.039,.104,.189,.23)
        part(g,block,black,side*.207,.037,-.037,.023,.061,.128)
        part(g,block,stripe,side*.221,.037,-.038,.01,.021,.085)
        part(g,block,steel,side*.148,-.064,.02,.018,.136,.027).rotation.x=-.29
        for(let i=band;i<4;i++){
          const scratch=part(g,block,i===1?black:0xb7bfc6,
            (i-2)*.036,.135+(i%2)*.024,side*.192-.019,.085,.012,.017)
          scratch.rotation.set(.39*side,0,.44*i-.28)
        }
      }
    }else{
      part(g,tube,black,0,.059,0,.508,.395,.394)
      part(g,tube,hull,0,-.09,0,.523,.093,.406)
      for(const side of [-1,1]){
        part(g,round,hull,side*.158,.216,-.027,.103,.213,.385)
        part(g,block,hull,0,.082,.178*side,.336,.318,.061)
        part(g,block,black,0,.153,.211*side,.278,.082,.015)
        part(g,block,stripe,0,.156,.22*side,.187,.022,.008)
        for(const x of [-.125,0,.125]){
          part(g,block,steel,x,-.013,.213*side,.112,.128,.067)
          part(g,block,black,x,.034,.248*side,.111,.035,.009)
        }
        for(let i=band;i<4;i++){
          const x=(i%2?1:-1)*(.033+.019*i)
          part(g,round,black,x,.15+i*.007,.22*side,.045,.041,.025)
          part(g,block,0xacafab,x,.155+i*.007,.235*side,.087,.01,.004).rotation.z=1.08*i
          part(g,block,black,x,-.028,.25*side,.071,.012,.006).rotation.z=.84*i
        }
      }
    }
    bake(g,key)
  }
  const mesh=new T.Mesh(rigid.get(key),paint)
  mesh.name=type
  mesh.userData.band=band
  return mesh
}
function fit(parent,part,type,band){
  if((part?.userData.band??0)===band)return part
  if(part)parent.remove(part)
  if(band<=0)return null
  const mesh=protection(type,band)
  parent.add(mesh)
  return mesh
}
export function* warmProtection(){
  for(const type of ['helmet','armor'])for(let band=1;band<=4;band++)
    yield new T.Group().add(protection(type,band))
  for(const k of weapons.keys())if(isGun(k))yield weaponModel(k,true)
}
export function objectModel(index,detachable=false){
  if(index===7||index===8)return throwableModel(index)
  if(typeof index==='number')return weaponModel(index,detachable)
  const g=new T.Group()
  if(index==='helmet'||index==='armor'){
    const item=protection(index,4)
    item.position.y=-.07
    return g.add(item)
  }
  const key=(detachable?'held':'item')+index
  if(rigid.has(key)){
    g.add(new T.Mesh(rigid.get(key),paint))
    return g
  }
  if(typeof index==='string'){
    part(g,block,index==='med'?0xf4765a:0x308891,0,0,0,.35,.24,.21)
    part(g,block,0xffffed,0,0,0,.06,.245,.22)
    part(g,block,0xffffed,0,0,0,.19,.06,.222)
  }
  if(g.children.length)bake(g,key)
  return g
}

export function magazinePose(index,remaining){return clipPosition(index,remaining,weapons[index].reload)}
export function magazine(held){return held.getObjectByName('magazine')}

// Only the two last carried arms travel with the character. Mounts are
// parented to the spine or belt so they cannot drift during a turn.
function carrier(parent,belt){
  const rack=joint(parent,0,0,0),stored=new Map()
  rack.name=belt?'holster':'sling'
  rack.visible=false
  if(belt){
    part(rack,block,black,.025,-.039,.053,.089,.13,.087)
    part(rack,block,steel,.026,-.037,.066,.096,.037,.094)
    part(rack,block,0x917356,-.023,-.038,.066,.012,.019,.019)
  }else{
    part(rack,block,black,0,.219,.06,.062,.595,.031).rotation.z=.52
    part(rack,block,steel,-.065,.328,.041,.07,.046,.015).rotation.z=.52
  }
  bake(rack,rack.name)
  let last,model,started=-Infinity
  return (s,t,previous,allowed)=>{
    const k=belt?s.holster:s.sling
    rack.visible=!!allowed&&k!==s.weapon&&isGun(k)&&belt===(categoryOf(k)===1)
    if(!rack.visible){last=null;return}
    if(k!==last){
      model?.removeFromParent()
      if(!stored.has(k))stored.set(k,objectModel(k))
      model=stored.get(k)
      rack.add(model)
      started=k===previous?t:-Infinity
      last=k
    }
    const settling=1-smoothstep(t-started,0,belt?.12:.22)
    if(belt){
      rack.position.set(-.279-.029*settling,.044+.097*settling,-.032+.024*settling)
      model.rotation.set(PI/2-.38*settling,.02,.07)
    }else{
      const long=barrelLengths[k]>.76
      rack.position.set(.12+.046*settling,-.224-.032*settling,-.229-.051*settling-(k===19?.076:k>=20?.053:.025))
      model.rotation.set(-PI/2+.076*settling,0,(long?.566:.483)+.284*settling,'ZXY')
    }
  }
}

const axis=new T.Vector3(),tilt=new T.Quaternion()
function locomotion(root,body,limbs){
  const g={}
  return (s,dt)=>{
    const pos=root.position,angle=root.rotation.y,off=!!s.vehicle||!s.hp
    stepStride(g,s,pos,angle,dt,true)
    const gait=lowerStance(s,pos,angle,limbs,g)
    body.position.copy(gait.hip)
    body.rotation.set(0,0,0,'YXZ')
    if(off){
      const amount=s.vehicle?0:smoothstep(s.age,0,.52)
      const fall=amount*PI/2,dir=(s.impact??(angle+PI))-angle
      const front=cos(dir)>0
      const yaw=atan2(sin(dir+(front?0:PI)),cos(dir+(front?0:PI)))
      body.position.set(0,s.vehicle?gait.hip.y:.832*cos(fall)+(front?.226:.258)*sin(fall),0)
      body.rotation.set((front?1:-1)*fall,amount*yaw,0,'YXZ')
      if(amount&&abs(pos.x-flyoverX)<5.7&&abs(pos.y-bridgeHeight(pos.z))<.05){
        const slope=atan2(bridgeHeight(pos.z-.75)-bridgeHeight(pos.z+.75),1.5)
        body.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(cos(angle),0,sin(angle)),slope*amount))
      }
    }

    for(const b of limbs){
      const {swing,yaw,roll,bend,pitch,grade}=b
      b.leg.rotation.set(swing,yaw,roll,'YZX')
      b.knee.rotation.x=bend
      b.ankle.rotation.set(off?0:-swing-bend,0,-roll,'XZY')
      b.foot.rotation.set(pitch,0,0)
      if(grade)b.foot.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(cos(angle+yaw),0,sin(angle+yaw)),grade))
    }
    return gait
  }
}

// Sew neighbouring air cells to the same curved profile. The suspension
// lines run from each rib to the harness and share a single line buffer.
let canopy,lines
function parachuteModel(){
  if(!canopy){
    const xyz=[],colors=[],cords=[],color=new T.Color()
    for(let cell=0;cell<9;cell++){
      color.setHex(cell===4?0xffa52d:cell%2?0xffede0:0xd85539)
      const point=(u,v)=>{
        const a=(cell+u-4.5)/4.5
        return [a*2.77,4.86-.98*a*a+.146*sin(u*PI)-.19*v*v,v*(1.07-.19*a*a)]
      }
      for(let j=0;j<4;j++)for(let k=0;k<4;k++){
        for(const [x,z] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
          xyz.push(...point((j+x)/4,(k+z)/2-1))
          colors.push(color.r,color.g,color.b)
        }
      }
      for(const side of [-1,1]){
        const start=point(0,side)
        cords.push(...start,cell<5?-.29:.29,1.48,side*.113)
        if(cell===8)cords.push(...point(1,side),.29,1.48,side*.113)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    canopy=new T.Mesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.8}))
    const ropes=new T.BufferGeometry()
    ropes.setAttribute('position',new T.Float32BufferAttribute(cords,3))
    lines=new T.LineSegments(ropes,new T.LineBasicMaterial({color:0xe2dbc9}))
  }
  const group=new T.Group()
  group.name='parachute'
  group.add(canopy.clone(),lines.clone())
  return group
}

function recoveryPose(s,time,body,upper,head,limbs){
  const pose=recoveryStance(s,time)
  body.position.set(0,pose.y,0)
  body.rotation.x=pose.angle
  upper.position.set(0,.24,0)
  upper.rotation.set(0,0,pose.roll)
  head.rotation.set(pose.swim?-.58*pose.angle:.1,0,0)
  for(const {d,arm,elbow,leg,knee,ankle,foot} of limbs){
    const p=recoveryLimb(pose,d)
    arm.rotation.set(p.raise,p.sweep,p.flare,'YXZ')
    elbow.rotation.x=p.flex
    leg.rotation.set(p.swing,0,p.roll,'YZX')
    knee.rotation.x=p.bend
    ankle.rotation.set(0,0,0)
    foot.rotation.set(p.pitch,0,0)
  }
}

function glove(elbow,d){
  // Curl the fingertips toward the grip. Merge the seam, pads and cuff
  // into the existing hand draw, with the palm as the anatomical pivot.
  const key='glove'+d
  if(!rigid.has(key)){
    const g=new T.Group()
    part(g,round,0x432f32,.162*d,0,-.051,.724,.934,.827)
    part(g,round,0x202331,.31*d,.013,-.069,.511,.704,.665)
    part(g,block,0x97795a,.529*d,0,-.079,.058,.188,.302)
    for(let i=0;i<4;i++){
      const y=.306-i*.207
      part(g,round,0x5d4540,d*.223,y,.225,.478,.241,.372)
      part(g,round,0x252838,-d*.027,y,.314,.586,.212,.213)
      part(g,round,0x3d3336,-d*.268,y,.204,.214,.193,.365)
    }
    part(g,round,0x57403a,-d*.189,.269,-.115,.406,.391,.619).rotation.x=.36
    bake(g,key)
  }
  const hand=new T.Mesh(rigid.get(key),paint)
  hand.position.y=-.288
  elbow.add(hand)
  return hand
}

export function person(p){
  const root=new T.Group(), body=joint(root,0,.85,0), upper=joint(body,0,.24,0)
  body.name='hips'
  const look=outfit(p),gear=Math.floor(look/8)
  const skin=0xca8765,pants=0x303451,trim=Number.parseInt(colors[look%8].slice(1),16)
  // Leave a visible strip of neck between the jaw and collar.
  part(upper,tube,black,0,.028,0,.47,.488,.319)
  part(upper,round,black,0,.202,0,.55,.16,.365)
  part(upper,tube,trim,0,-.18,0,.492,.034,.33)
  part(upper,round,trim,0,.212,-.112,.455,.158,.288)
  part(upper,round,black,0,.221,-.111,.404,.135,.25)
  part(upper,block,0xece7dd,0,.109,-.165,.229,.033,.04).rotation.z=.62
  part(upper,block,trim,.015,.064,-.166,.154,.03,.043).rotation.z=.62
  part(upper,tube,skin,0,.36,0,.154,.22,.148)
  for(const d of [-1,1]){
    part(upper,tube,0x353648,d*.135,.146,.077,.133,.193,.137).rotation.z=d*.33
    part(upper,block,trim,d*.129,.082,.144,.104,.017,.009).rotation.z=-d*.09
    part(upper,block,0x434658,d*.174,-.09,-.108,.019,.118,.039).rotation.z=-d*.38
    part(upper,tube,0x424655,d*.077,.198,.151,.012,.163,.012).rotation.z=-d*.21
  }
  part(upper,block,0x626775,0,.043,.16,.012,.38,.014)
  part(upper,block,steel,0,.139,.173,.023,.044,.016)
  const head=joint(upper,0,.503,.018)
  head.name='head'
  const accessory=gear?new T.Group():null
  if(gear===1){
    part(accessory,round,trim,0,.125,-.014,.374,.194,.383)
    part(accessory,block,trim,0,.11,.202,.303,.027,.165,-.1)
  }else if(gear===2){
    for(const d of [-1,1])part(accessory,round,trim,d*.169,.01,0,.090,.177,.148)
    part(accessory,round,trim,0,.13,-.01,.396,.228,.084)
    part(accessory,block,0x344367,0,.049,.144,.279,.068,.037)
  }

  part(head,round,skin,0,0,0,.306,.383,.316)
  part(head,round,black,0,.084,-.029,.352,.304,.36)
  part(head,round,black,0,-.019,-.083,.317,.314,.246)
  part(head,round,0x191b29,0,-.047,.081,.3,.159,.172)
  part(head,round,skin,0,.023,.153,.04,.061,.045)
  const limbs=[]
  for(const d of [-1,1]){
    part(head,round,black,.066*d,.05,.138,.032,.021,.016)
    part(head,round,0x36241f,.066*d,.075,.136,.069,.014,.013).rotation.z=d*.12
    part(head,round,0xd6ab92,.092*d,.008,.119,.055,.035,.019)
    part(head,round,skin,.145*d,-.016,0,.058,.09,.061)
    const leg=joint(body,d*.117,0,0),knee=joint(leg,0,-thigh,0)
    const ankle=joint(knee,0,-shin,0),foot=joint(ankle,0,0,0)
    const side=d<0?'left':'right'
    knee.name=side+'Knee';foot.name=side+'Foot'
    part(leg,tube,pants,0,-.165,0,.207,.451,.212)
    part(leg,round,0x3b4059,d*.013,-.178,-.005,.214,.329,.208)
    part(leg,tube,0x282e45,0,-.316,0,.221,.055,.217)
    part(knee,round,pants,0,0,0,.2,.206,.2)
    part(knee,tube,pants,0,-.177,0,.161,.363,.174)
    part(foot,round,black,0,0,.063,.19,.176,.32)
    part(foot,round,0x495168,0,.026,-.012,.183,.113,.16)
    for(let i=0;i<3;i++)part(foot,block,0xc4bec2,0,.083-i*.009,.072+i*.029,.102,.011,.012)
    part(foot,block,0xe1e1db,0,-.066,.063,.165,.046,.296).name=side+'Sole'
    const arm=joint(upper,d*.26,.221,0),elbow=joint(arm,0,-.294,0)
    part(arm,round,black,0,0,0,.19,.19,.19)
    part(arm,tube,black,0,-.135,0,.174,.299,.181)
    part(arm,tube,trim,0,-.169,0,.181,.053,.189)
    part(elbow,round,black,0,0,0,.168,.174,.172)
    part(elbow,tube,black,0,-.121,0,.141,.255,.149)
    part(elbow,tube,0x34384a,0,-.216,0,.158,.076,.158)
    const hand=glove(elbow,d)
    bake(foot,'shoe')
    bake(leg,'leg'+d)
    bake(knee,'knee')
    bake(arm,'arm'+trim)
    hand.name=d<0?'leftFist':'rightFist'
    bake(elbow,'elbow')
    arm.rotation.order='YXZ'
    limbs.push({d,leg,knee,ankle,foot,arm,elbow,hand})
  }
  bake(upper,'torso'+trim)
  bake(head,'head')
  const face=head.children[0],hair=face.geometry
  if(accessory&&!rigid.has('style'+look)){
    bake(accessory,'accessory'+look)
    rigid.set('style'+look,mergeGeometries([hair,accessory.children[0].geometry]))
  }
  const style=gear?rigid.get('style'+look):hair
  let helmet,vest
  function equip(s){
    helmet=fit(head,helmet,'helmet',clamp(Math.ceil((s.helmet||0)/12.5),0,4))
    vest=fit(upper,vest,'armor',clamp(Math.ceil((s.armor||0)/25),0,4))
    face.geometry=helmet?hair:style
  }
  equip(p)
  const move=locomotion(root,body,limbs)
  const weaponsInHand=new Map()
  const sling=carrier(upper,false),holster=carrier(body,true)
  const drawState=drawClock()
  let held,index,chute,recoveryAge,recoveryTime
  root.userData.update=(s,t,dt)=>{
    const vehicle=!!s.vehicle,dead=!s.hp,age=s.age
    equip(s)
    const gait=move(s,dt)
    const gun=!vehicle&&!dead&&barrelLengths[s.weapon]
    const draw=drawState(s,t)
    const wall=gun?1-smoothstep(s.muzzleGap??Infinity,.25,gun+.71):0
    const clipPose=gun&&heldClip(s)
    const changing=clipPose?.carry||0
    const throwing=!vehicle&&!dead&&isThrowable(s.weapon)
    const stance=upperStance(s,gait,throwing,changing,p.id)
    const {brace,baton,ready,wind,strike,follow,released,armed}=stance
    upper.position.set(stance.x,stance.y,stance.z)
    upper.rotation.set(stance.rx,stance.ry,stance.rz)
    head.rotation.set(stance.hx,stance.hy,stance.hz)
    const rig=gun&&!brace?gunStance(s,gait,stance,clipPose,draw,wall):null
    const carry=!dead&&!vehicle&&!brace&&!s.parachute&&!s.swimming
    sling(s,t,index,carry)
    holster(s,t,index,carry)
    for(const {d,arm,elbow,hand} of limbs){
      const pose=rig?(d<0?rig.left:rig.right):armStance(s,gait,stance,d,throwing)
      const {raise,flex,sweep,flare,shoulder}=pose
      arm.rotation.set(raise,sweep,flare,'YXZ')
      elbow.rotation.x=flex

      hand.scale.set(.123+.047*ready,.165,.142+.034*ready)
      hand.rotation.set(pose.wrist||0,0,0)
      if(d===-1){
        if(index!==s.weapon){
          held?.removeFromParent()
          index=s.weapon
          if(!weaponsInHand.has(index))weaponsInHand.set(index,objectModel(index,isGun(index)))
          held=weaponsInHand.get(index);held.name='held'
          if(isGun(index))upper.add(held)
          else {elbow.add(held);held.position.set(0,-.288,0)}
          root.userData.barrel=barrelLengths[index]?point=>held.localToWorld(held.userData.tip(point)):null
          root.userData.eject=barrelLengths[index]?point=>held.localToWorld(point.set(-.057,.12,.075)):null
        }
        held.visible=!vehicle&&!dead&&!brace&&(!throwing||(!s.inventory||throwCount(s)>0)&&(!released||age>.364))
        if(throwing){
          held.position.set(-.015,index===23?-.293:index===22?-.313:-.354,.033)
          held.rotation.set(-raise-flex,0,0)
          continue
        }
        if(rig){
          held.position.set(rig.x,rig.y,rig.z)
          held.rotation.set(rig.rx,rig.ry,rig.rz,'XYZ')
          held.userData.animate(s,clipPose,dt||0)
        }else{
          const raiseTip=baton?gait.duck*(.97+Math.max(0,shoulder))*(1-ready):0
          const knife=index===10,bat=index===9
          held.rotation.set(armed?PI/2+(baton&&!knife?.78:0):1.17+.38*strike-.55*wind+.64*follow-raiseTip+.24*draw,
            baton?-(bat?.87:.63)*wind-(knife?.2:.31)*strike+(bat?1.03:.82)*follow:0,
            knife?-.74+.58*strike:0)
        }
      }
      if(rig){
        hand.quaternion.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(held.quaternion)
        hand.rotateX(d<0?.22:clipPose.tilt*clipPose.reach)
        if(d>0)hand.rotateZ(.51*(1-clipPose.reach))
      }
    }
    if(chute)chute.visible=false
    if(!vehicle&&!dead&&(s.parachute||s.swimming)){
      if(s.parachute){
        if(!chute){chute=parachuteModel();root.add(chute)}
        chute.visible=true
        chute.rotation.z=.037*sin(t*2.2)
        chute.scale.setScalar(.64+.36*smoothstep(age,0,.42))
      }
      held.visible=false
      if(age!==recoveryAge){recoveryAge=age;recoveryTime=t}
      recoveryPose(s,(age||0)+t-(recoveryTime??t),body,upper,head,limbs)
      return {step:0,land:0}
    }
    return {step:gait.step,land:gait.land}
  }
  return root
}
