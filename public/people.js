import {fallRig} from './ragdoll.js'
import {parafoil} from './parafoil.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {buildOxHead} from './ox-head.js'
import {oxBody} from './ox-body.js'
import {oxFur} from './ox-coat.js'
import {lowSeat} from './seat-posture.js'
import {boardingMotion,boardingBend} from './boarding-motion.js'
import {outfit,colors} from './controls.js'
import {tumble,upperStance,armStance,stepStride,lowerStance,barrelLengths,drawClock,clipPosition,heldClip,gunStance,
  thigh,shin,recoveryStance,recoveryLimb} from './stance.js'
import {isThrowable,throwCount,weapons} from './rules.js'
import {WEAPON,isGun,categoryOf} from './arsenal.js'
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
const helmetFit=new T.Vector3(1.15,.85,.964)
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
      if(k===WEAPON.GATLING)model.scale.setScalar(.72)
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
      rack.position.set(.12+.046*settling,-.224-.032*settling,-.229-.051*settling-(k===WEAPON.GATLING?.076:k>=WEAPON.ROCKET?.053:.025))
      model.rotation.set(-PI/2+.076*settling,0,(long?.566:.483)+.284*settling,'ZXY')
    }
  }
}

const axis=new T.Vector3(),tilt=new T.Quaternion()
function locomotion(root,body,limbs){
  const g={}
  const neck=body.getObjectByName('head')
  return (s,dt)=>{
    const pos=root.position,angle=root.rotation.y,off=!!s.vehicle||!s.hp
    stepStride(g,s,pos,angle,dt,true)
    const gait=s.transferPose?boardingMotion(s,pos,angle,limbs):lowerStance(s,pos,angle,limbs,g)
    body.position.copy(gait.hip)
    body.rotation.set(0,0,0,'YXZ')
    const roll=tumble(s)
    if(roll){
      body.quaternion.setFromAxisAngle(axis.set(roll.x,0,roll.z),roll.angle)
      body.position.y+=(.64-body.position.y)*roll.k
      body.translateY(-.2*roll.k)
    }
    neck.position.z=.018
    if(off&&!s.transferPose){
      const amount=s.vehicle?0:smoothstep(s.age,0,.52)
      const fall=amount*PI/2,dir=(s.impact??(angle+PI))-angle
      const front=cos(dir)>0
      const yaw=atan2(sin(dir+(front?0:PI)),cos(dir+(front?0:PI)))
      // Settle the chest or back against the road. In a forward fall the
      // neck withdraws as the muzzle reaches the surface before the chest.
      if(front)neck.position.z-=.054*smoothstep(amount,.63,1)
      body.position.set(0,s.vehicle?gait.hip.y:.832*cos(fall)+(front?.243:.201)*sin(fall),0)
      body.rotation.set((front?1:-1)*fall,amount*yaw,0,'YXZ')
      if(amount&&abs(pos.x-flyoverX)<5.7&&abs(pos.y-bridgeHeight(pos.z))<.05){
        const slope=atan2(bridgeHeight(pos.z-.75)-bridgeHeight(pos.z+.75),1.5)
        body.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(cos(angle),0,sin(angle)),slope*amount))
      }
    }

    for(const b of limbs){
      const {swing,yaw,roll,bend,pitch,grade}=b
      b.leg.position.z=b.hipZ
      b.leg.rotation.set(swing,yaw,roll,'YZX')
      b.knee.rotation.set(bend,0,0)
      b.ankle.rotation.set(off?0:-swing-bend,0,-roll,'XZY')
      b.foot.rotation.set(pitch,0,0)
      if(grade){
        const slope=angle+yaw+b.axis
        b.foot.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(cos(slope),0,sin(slope)),grade))
      }
    }
    return gait
  }
}

function recoveryPose(s,time,body,upper,head,limbs){
  const pose=recoveryStance(s,time)
  body.position.set(0,pose.y,0)
  body.rotation.x=pose.angle
  upper.position.set(0,.24,0)
  upper.rotation.set(0,0,pose.roll)
  head.rotation.set(pose.swim?-.58*pose.angle:pose.neck??.1,0,0)
  for(const {d,arm,elbow,leg,knee,ankle,foot} of limbs){
    const p=recoveryLimb(pose,d)
    arm.rotation.set(p.raise,p.sweep,p.flare,'YXZ')
    elbow.rotation.x=p.flex
    leg.position.z=0
    leg.rotation.set(p.swing,0,p.roll,'YZX')
    knee.rotation.x=p.bend
    ankle.rotation.set(0,0,0)
    foot.rotation.set(p.pitch,0,0)
  }
}

// Keep the outfit colour and both unlock-free accessories. The narrow
// identification tag sits below the ear, clear of the moving eyelid.
function insignia(head,gear,trim,look){
  part(head,round,0x6e4532,-.221,-.003,-.012,.049,.07,.047)
  part(head,round,trim,-.231,-.012,-.011,.047,.058,.045)
  part(head,round,0xffdc8c,-.247,.001,-.01,.018,.02,.021)
  if(gear===1){
    part(head,round,trim,0,.146,-.023,.398,.176,.33)
    part(head,round,0x292643,0,.141,.142,.322,.028,.22)
    part(head,round,trim,0,.15,.142,.327,.026,.229)
    part(head,round,0xffde9f,0,.233,-.017,.038,.019,.04)
  }else if(gear===2){
    part(head,round,trim,0,.143,-.058,.429,.17,.068)
    for(const d of [-1,1]){
      part(head,round,black,d*.199,.094,-.067,.027,.16,.057).rotation.z=d*.19
      part(head,round,0x313245,d*.218,-.044,-.05,.093,.152,.148)
      part(head,round,trim,d*.25,-.043,-.05,.047,.127,.124)
      part(head,round,0x344367,d*.264,-.042,-.05,.027,.098,.095)
      part(head,round,trim,d*.276,-.042,-.05,.012,.068,.065)
    }
  }
  bake(head,'ox-style'+look)
  const badge=head.children.at(-1)
  badge.name='ox-insignia'
  return badge
}
export function person(p){
  const root=new T.Group(), body=joint(root,0,.85,0), upper=joint(body,0,.24,0)
  body.name='hips'
  const look=outfit(p),gear=Math.floor(look/8),trim=Number.parseInt(colors[look%8].slice(1),16)
  const head=joint(upper,0,.503,.018)
  head.name='head'
  const animateFace=buildOxHead(head,oxFur())
  const badge=insignia(head,gear,trim,look)
  const expression=head.getObjectByName('ox-coat').morphTargetInfluences
  const limbs=[]
  for(const d of [-1,1]){
    const leg=joint(body,d*.117,0,0),knee=joint(leg,0,-thigh,0)
    const ankle=joint(knee,0,-shin,0),foot=joint(ankle,0,0,0)
    const side=d<0?'left':'right'
    knee.name=side+'Knee';foot.name=side+'Foot'
    const sole=joint(foot,0,-.066,.063)
    sole.name=side+'Sole';sole.scale.set(.165,.046,.296)
    const arm=joint(upper,d*.26,.221,0),elbow=joint(arm,0,-.294,0)
    const hand=joint(elbow,0,-.288,0)
    hand.name=side+'Fist'
    hand.scale.set(.123,.165,.142)
    arm.rotation.order='YXZ'
    limbs.push({d,leg,knee,ankle,foot,arm,elbow,hand})
  }
  const {breathe,dispose}=oxBody(upper,limbs)
  for(const b of limbs)b.thumb=b.hand.getObjectByName('ox-thumb')
  root.userData.dispose=()=>{chute?.dispose();dispose()}
  let helmet,vest
  function equip(s,lifted=0,clear=0){
    helmet=fit(head,helmet,'helmet',clamp(Math.ceil((s.helmet||0)/12.5),0,4))
    vest=fit(upper,vest,'armor',clamp(Math.ceil((s.armor||0)/25),0,4))
    if(vest)vest.scale.set(1.064,1,1.145)
    badge.visible=!helmet||!gear
    // Only the cosmetic assembly tucks in under a low roof. Never scale
    // the head joint: its anchor also defines visor and hit coordinates.
    const fitSeat=s.vehicle&&lowSeat(s.kind)
    const size=lerp(.957,fitSeat?.91:.925,s.transferPose?boardingBend(s.transferPose,s.kind):+!!s.vehicle)
    // Let the cheek move off the stock, and lift the muzzle of the face
    // as the barrel rises. Do not change joint, gun, ray or camera pose.
    const pistol=categoryOf(s.weapon)===1
    const high=clear*smoothstep(s.pitch||0,s.weapon===WEAPON.GRENADE_LAUNCHER?-.52:-.255,pistol?.24:.135)
    const side=(s.weapon===WEAPON.GATLING||s.weapon===WEAPON.ROCKET)?0:high
    const palm=pistol?lifted*side:0
    const offset=pistol?(.031+.009*smoothstep(s.pitch||0,1,1.45))*palm:
      (s.weapon===WEAPON.HEAVY_SNIPER?.024:.015)*side
    for(const m of head.children){
      m.rotation.set(-.095*high-.352*palm,pistol?.135*palm:.265*side,0)
      // Narrow the cheeks without shifting the muzzle. Keep the horn tips
      // under the same roof line and the helmet fitted to the face.
      m.scale.set(size*.96,size*.922,size*.962)
      m.position.set(offset,-.029,-.009-.031*palm)
      if(m===helmet){
        m.position.y+=.03*size
        m.scale.multiply(helmetFit)
      }
    }
  }
  equip(p)
  const fall=fallRig(root,{body,torso:upper,head,arms:limbs})
  const move=locomotion(root,body,limbs)
  const weaponsInHand=new Map()
  const sling=carrier(upper,false),holster=carrier(body,true)
  const drawState=drawClock()
  let held,index,chute,recoveryAge,recoveryTime
  root.userData.update=(s,t,dt,distance,entry,clock,cars)=>{
    const stowing=!!s.transferPose&&s.transferPose.phase<.212&&isGun(s.weapon)
    if(s.transferPose){
      // Authority keeps the seat until the end of an exit, and reserves
      // it during entry. The rig needs both endpoints for the entire trip.
      const {id,kind,seat}=s.transfer
      s={...s,vehicle:id,kind,seat,rideGun:false,action:'drive',aim:false,
        reload:0,airborne:false,rollLeft:0,crouch:false,swimming:false,parachute:false}
      if(stowing)s.stowing=smoothstep(s.transferPose.phase,.01,.126)
    }
    const vehicle=!!s.vehicle,dead=!s.hp,age=s.age
    animateFace(s,t,dt)
    const gait=move(s,dt)
    // Keep the full coat over the thighs until the player has finished
    // reaching into the cabin and starts moving through the opening.
    breathe(s.transferPose?.phase<.414?{...s,vehicle:null}:s,t,gait)
    // The fur and inner ear share the twitch channel. Let them trail a
    // footfall, then settle together without perturbing the head or lens.
    if(!vehicle&&!dead&&!s.swimming&&!s.parachute)
      expression[2]=clamp(expression[2]+.086*gait.shoulderBeat-.22*gait.cushion,-1,1)
    const gun=(!vehicle||!!s.rideGun||stowing)&&!dead&&barrelLengths[s.weapon]
    const draw=drawState(s,t)
    const wall=gun?1-smoothstep(s.muzzleGap??Infinity,.25,gun+.71):0
    const clipPose=gun&&heldClip(s)
    const changing=clipPose?.carry||0
    const throwing=!vehicle&&!dead&&isThrowable(s.weapon)
    const stance=gait.transferBody??upperStance(s,gait,throwing,changing,p.id)
    const {brace,baton,ready,wind,strike,follow,released,armed}=stance
    upper.position.set(stance.x,stance.y,stance.z)
    upper.rotation.set(stance.rx,stance.ry,stance.rz)
    head.rotation.set(stance.hx,stance.hy,stance.hz)
    const rig=gun&&!brace?gunStance(s,gait,stance,clipPose,draw,wall):null
    equip(s,gait.aimBlend,rig?(1-draw)*(1-.52*changing):0)
    const touchdown=s.action==='chuteRoll'||s.action==='chuteStep'
    const carry=!dead&&!vehicle&&!brace&&!s.parachute&&!s.swimming&&!touchdown
    sling(s,t,index,carry)
    holster(s,t,index,carry)
    for(const {d,arm,elbow,hand,thumb,transferArm} of limbs){
      const pose=rig?(d<0?rig.left:rig.right):gait.transferBody?transferArm:armStance(s,gait,stance,d,throwing)
      if(stowing&&rig){
        const free=smoothstep(s.transferPose.phase,.122,.212)
        for(const name of ['raise','flex','sweep','flare'])pose[name]=lerp(pose[name],transferArm[name],free)
      }
      const {raise,flex,sweep,flare,shoulder}=pose
      arm.rotation.set(raise,sweep,flare,'YXZ')
      elbow.rotation.set(flex,0,0)

      hand.scale.set(.123+.047*ready,.165,.142+.034*ready)
      const grasp=pose.grasp||0
      hand.rotation.set(pose.wrist||0,-d*.27*grasp,d*.41*grasp)
      thumb.rotation.x=-.31-.42*grasp
      thumb.position.x=-d*(.33-.128*grasp)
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
        held.visible=(!vehicle||!!s.rideGun||stowing&&s.transferPose.phase<.126)&&!dead&&!brace&&(!throwing||(!s.inventory||throwCount(s)>0)&&(!released||age>.364))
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
    const recovery=!vehicle&&!dead&&(s.parachute||s.swimming||touchdown)
    const canopy=!vehicle&&!dead&&(s.parachute||s.canopy==='step'||s.canopy==='roll')
    if(!canopy)chute?.hide()
    if(recovery||canopy){
      if(age!==recoveryAge){recoveryAge=age;recoveryTime=t}
      const lag=Math.min(.1,t-(recoveryTime??t))
      const elapsed=((canopy?s.chuteTime:null)??age??0)+lag
      if(recovery){
        held.visible=false
        recoveryPose(s.chuteTime!=null?{...s,chuteTime:elapsed}:s,elapsed,body,upper,head,limbs)
      }
      if(canopy){
        chute??=parafoil(root,limbs)
        chute.fly(s,elapsed,dt)
      }
      if(recovery){fall.reset();return {step:0,land:0}}
    }
    fall.update(s,dt,distance,cars)
    return {step:gait.step,land:gait.land}
  }
  return root
}
