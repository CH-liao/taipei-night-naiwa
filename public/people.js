import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {outfit,colors} from './controls.js'
import {strikePeak} from './feedback.js'
import {isThrowable,throwCount,weapons} from './rules.js'
import {throwableModel} from './throwables.js'
import {flyoverX,bridgeHeight} from './map.js'
const {smoothstep,lerp,clamp}=T.MathUtils
const {sin,cos,atan2,acos,hypot,sqrt,abs,min,max,PI}=Math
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
const barrelLengths=[0,0,.26,.39,.7,.62,.86]
export function objectModel(index,detachable=false){
  if(isThrowable(index))return throwableModel(index)
  const g=new T.Group()
  const key=(detachable?'held':'item')+index
  if(rigid.has(key)){
    g.add(new T.Mesh(rigid.get(key),paint))
    return g
  }
  if(typeof index==='string'){
    part(g,block,index==='med'?0xf4765a:0x308891,0,0,0,.35,.24,.21)
    part(g,block,0xffffed,0,0,0,.06,.245,.22)
    part(g,block,0xffffed,0,0,0,.19,.06,.222)
  }else if(index===1){
    part(g,tube,steel,0,0,.22,.074,.73,.074).rotation.x=Math.PI/2
    part(g,tube,yellow,0,0,.035,.08,.045,.08).rotation.x=Math.PI/2
  }else if(index){
    const len=barrelLengths[index]
    part(g,block,black,0,-.015,0,.073,.21,.085).rotation.x=.22
    part(g,block,steel,0,.095,len*.27,.086,.104,len*.76)
    part(g,tube,black,0,.096,len*.72,.056,len*.43,.056).rotation.x=Math.PI/2
    part(g,block,yellow,0,.147,.036,.051,.026,.07)
    if(index>2){
      part(g,block,index===4?0x834632:black,0,.07,-.145,.086,.114,.26)
      if(!detachable)part(g,block,black,0,.003,len*.31,.08,.166,.11)
      if(index===6)part(g,tube,black,0,.193,.16,.091,.32,.091).rotation.x=Math.PI/2
    }
  }
  if(g.children.length)bake(g,key)
  return g
}

// Reload is timed against the server's remaining reload interval. The
// detachable box and support hand move together, even for late joiners.
export function magazinePose(index,remaining){
  const time=clamp(1-remaining/weapons[index].reload,0,1)
  const reach=smoothstep(time,0,.17)*(1-smoothstep(time,.8,1))
  const pull=smoothstep(time,.18,.43)*(1-smoothstep(time,.56,.79))
  const pistol=index===2
  return {reach,pull,x:pull*.088,y:(pistol?-.077:-.016)-pull*.226,
    z:(pistol?-.02:barrelLengths[index]*.31)-pull*.046,tilt:(pistol?.22:-.12)+pull*.34}
}
function magazine(held,index){
  const g=joint(held,0,0,0)
  g.name='magazine'
  const h=index===2?.128:.195,w=index===2?.068:.092
  part(g,block,0x282c40,0,0,0,w,h,w*1.12)
  part(g,block,steel,0,-h*.49,0,w+.011,.019,w*1.12+.014)
  part(g,block,yellow,0,h*.4,0,w+.001,.014,w)
  bake(g,'mag'+index)
  return g
}
function gripClip(upper,arm,elbow,clip,weight){
  const at=upper.worldToLocal(clip.localToWorld(axis.set(.032,-.05,0))).sub(arm.position)
  const distance=clamp(at.length(),.02,.5818)
  const bend=acos(clamp((distance*distance-.294**2-.288**2)/(2*.294*.288),-1,1))
  const theta=atan2(hypot(at.x,at.z),-at.y)-atan2(.288*sin(bend),.294+.288*cos(bend))
  arm.rotation.set(lerp(arm.rotation.x,-theta,weight),lerp(arm.rotation.y,atan2(at.x,at.z),weight),arm.rotation.z*(1-weight),'YXZ')
  elbow.rotation.x=lerp(elbow.rotation.x,-bend,weight)
}
const thigh=.384,shin=.358,reach=thigh+shin-.001
const axis=new T.Vector3(),tilt=new T.Quaternion()
const soleZ=new Float64Array(4),soleY=new Float64Array(4)

// Rotate the whole shoe about the world X axis, even when the character
// moves across the viaduct. The contact can be a corner or the ramp crest.
function soleHeight(b,pos,angle,ramp,air){
  const c=cos(b.pitch),s=sin(b.pitch)
  b.foot.rotation.set(b.pitch,0,0)
  const flat=.089*c+.063*s+.148*abs(s)
  if(!ramp)return flat
  const z=pos.z+b.z*cos(angle)-b.x*sin(angle)
  const cy=cos(angle+b.yaw),sy=sin(angle+b.yaw)
  const centre=z+cy*(.063*c-.089*s)
  const radius=.148*abs(cy*c)+.0825*abs(sy)
  const pitch=ramp*atan2(bridgeHeight(centre-radius)-bridgeHeight(centre+radius),2*radius)
  b.foot.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(cy,0,sy),pitch))
  const ct=cos(pitch),st=sin(pitch)
  let height=-Infinity
  for(let i=0;i<4;i++){
    const along=i<2?-.085:.211,lateral=i===0||i===3?-.0825:.0825
    const py=-.089*c-along*s,pz=(along*c-.089*s)*cy-lateral*sy
    soleZ[i]=z+py*st+pz*ct
    soleY[i]=py*ct-pz*st
    height=max(height,bridgeHeight(soleZ[i])-soleY[i])
  }
  // The flat deck ends at ±61 m. A crossing edge can touch before either end.
  const crest=Math.sign(z)*61
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    if((soleZ[i]-crest)*(soleZ[j]-crest)>=0)continue
    const f=(crest-soleZ[i])/(soleZ[j]-soleZ[i])
    height=max(height,bridgeHeight(crest)-lerp(soleY[i],soleY[j],f))
  }
  // Keep the simulated vertical gap during takeoff and final approach.
  return air?lerp(flat,height-bridgeHeight(pos.z),ramp):height-pos.y
}

// Bend each leg in the plane of its toe direction. Counter-rotate the ankle
// so that the lowest corner of the sole, not the ankle pivot, meets the floor.
function plant({leg,knee,ankle,x,y,z,yaw},hip){
  const dx=x-hip.x-leg.position.x,dz=z-hip.z,down=hip.y-y
  const lateral=dx*cos(yaw)-dz*sin(yaw),forward=dz*cos(yaw)+dx*sin(yaw)
  const length=hypot(dx,down,dz)
  const bend=acos(clamp((length*length-thigh*thigh-shin*shin)/(2*thigh*shin),-1,1))
  const swing=-atan2(forward,hypot(lateral,down))-atan2(shin*sin(bend),thigh+shin*cos(bend))
  const roll=atan2(lateral,down)
  leg.rotation.set(swing,yaw,roll,'YZX')
  knee.rotation.x=bend
  ankle.rotation.set(-swing-bend,0,-roll,'XZY')
}

function locomotion(root,body,limbs){
  let x,z,yaw,vx=0,vz=0,turn=0,phase=.16,crouch=0,dodge=0,brake=0
  let airborne=false,vy=0,landTime=1,impact=0,lead=1
  return (s,dt)=>{
    const pos=root.position,angle=root.rotation.y
    const dx=pos.x-(x??pos.x),dz=pos.z-(z??pos.z)
    const da=atan2(sin(angle-(yaw??angle)),cos(angle-(yaw??angle)))
    x=pos.x;z=pos.z;yaw=angle
    const off=!!s.vehicle||!s.hp
    const air=!off&&(s.airborne??(s.action==='jump'))
    const land=airborne&&!air&&!off?max(.1,-vy):0
    if(land){landTime=0;impact=clamp(land/6,.35,1)}
    else landTime+=dt
    if(air&&!airborne)lead=limbs[0].z>limbs[1].z?-1:1
    airborne=air
    vy=air?s.vy??(6.5-s.age*19):0

    // Use rendered displacement in the character's local frame. A turn in
    // place lifts the trailing foot, while changing aim never drives a run.
    const travel=hypot(dx,dz),valid=dt>0&&travel<max(.55,dt*14)
    const rotation=valid&&abs(da)<.65?da:0
    if(off||!valid){
      vx=vz=turn=brake=0
      if(off)crouch=dodge=impact=0
    }else if(!air){
      const k=1-Math.exp(-22*dt),rate=min(1/dt,10/(travel||1e-8))
      brake=lerp(brake,smoothstep(hypot(vx,vz)-travel*rate,.15,4),k)
      if(brake<.001)brake=0
      vx=lerp(vx,dx*rate,k);vz=lerp(vz,dz*rate,k)
      turn=lerp(turn,clamp(rotation/(4*dt),-1,1),k)
    }
    const pace=hypot(vx,vz),run=smoothstep(pace,4.5,7.5)
    const lateral=pace>.04?(vx*cos(angle)-vz*sin(angle))/pace:0
    const forward=pace>.04?(vz*cos(angle)+vx*sin(angle))/pace:0
    const walk=smoothstep(pace,0,2.6)
    const pivot=turn*(1-walk)
    crouch=clamp(crouch+(!off&&s.crouch?1:-1)*dt*7,0,1)
    dodge=clamp(dodge+(!off&&s.action==='dodge'?1:-1)*dt*10,0,1)
    const dive=smoothstep(dodge,0,1)
    const load=max(smoothstep(crouch,0,1),dive)
    const length=lerp(2.06+run,1.37,load)
    const support=.34-.09*run+.08*load
    const before=phase
    if(!off&&!air&&valid)phase=(phase+(min(travel,dt*9)+abs(rotation)*.46*(1-walk))/lerp(length,3.6,dive))%1
    const step=off||air||land||landTime<.08?0:phase<before?1:before<.5&&phase>=.5?-1:0

    // The jump is independent of upper-body actions. Freeze the gait clock,
    // push off through the toes, tuck at the apex, then extend before contact.
    const push=air?1-smoothstep(6.5-vy,0,2.6):0
    const tuck=air?smoothstep(6.5-vy,1,6)*(1-smoothstep(-vy,.4,5.7)):0
    const reachDown=air?smoothstep(-vy,1,5.7):impact*(1-smoothstep(landTime,0,.13))
    const cushion=air?0:impact*smoothstep(landTime,0,.065)*(1-smoothstep(landTime,.065,.255))
    const weight=(air?push:smoothstep(landTime,.025,.17))*(walk+abs(pivot))
    const shift=cos(2*PI*(phase-support*.5))*weight
    const swing=cos(2*PI*phase)*weight
    const strikeDrop=(.021+.008*run)*(1+cos(4*PI*phase))*abs(forward)*weight*(1-load)
    body.position.set(.039*shift+.057*lateral*dive,
      .824-.35*load-(.137-.07*load)*cushion-.042*reachDown-.025*tuck-.017*weight-strikeDrop-
        .028*brake-.06*push+.037*sin(PI*push),
      -.09*load-.037*cushion+.042*forward*brake)
    body.rotation.set(0,0,0,'YXZ')
    if(off){
      const amount=s.vehicle?0:smoothstep(s.age,0,.52)
      const fall=amount*PI/2,dir=(s.impact??(angle+PI))-angle
      const front=cos(dir)>0
      const yaw=atan2(sin(dir+(front?0:PI)),cos(dir+(front?0:PI)))
      body.position.set(0,s.vehicle?.34:.832*cos(fall)+(front?.226:.258)*sin(fall),0)
      body.rotation.set((front?1:-1)*fall,amount*yaw,0,'YXZ')
      if(amount&&abs(pos.x-flyoverX)<5.7&&abs(pos.y-bridgeHeight(pos.z))<.05){
        const slope=atan2(bridgeHeight(pos.z-.75)-bridgeHeight(pos.z+.75),1.5)
        body.quaternion.premultiply(tilt.setFromAxisAngle(axis.set(cos(angle),0,sin(angle)),slope*amount))
      }
    }

    for(const b of limbs){
      const {d,leg,knee,ankle,foot}=b
      if(off){
        leg.rotation.set(s.vehicle?-1.46:0,0,0)
        knee.rotation.x=s.vehicle?1.37:0
        ankle.rotation.set(0,0,0);foot.rotation.set(0,0,0)
        continue
      }
      const cycle=(phase+(d<0?.5:0))%1
      const flight=max(0,(cycle-support)/(1-support))
      const stride=length*(flight?support*.5*-cos(PI*flight):support*.5-cycle)*weight
      const lift=sin(PI*flight)**2*weight
      const front=d===lead
      b.x=d*(.117+.043*load+.147*abs(lateral)*weight)+.41*stride*lateral
      b.z=(forward-d*pivot)*stride+d*.058*load+
        (front?.175:-.217)*tuck+d*.062*reachDown
      b.yaw=d*(.066+.105*load)+lateral*.32*weight-.24*pivot
      const roll=flight?cos(PI*flight):smoothstep(cycle,0,support)*2-1
      b.pitch=.28*forward*roll*weight+.37*push+(front?-.14:.42)*tuck
      b.clearance=lift*(.114+.12*run-.041*load)+(front?.315:.183)*tuck*(1-.46*load)
    }
    if(!off){
      // Limit the double-flight interval of a fast stride. Lower the pelvis
      // when a long step would otherwise require stretching a bone.
      const float=air?0:max(0,min(limbs[0].clearance,limbs[1].clearance)-run*.033)
      const hip=body.position
      let ramp=0
      if(abs(pos.x-flyoverX)<5.7&&bridgeHeight(pos.z-.85)!==bridgeHeight(pos.z+.85)){
        const gap=pos.y-bridgeHeight(pos.z)
        if(abs(gap)<.18)ramp=air?1-smoothstep(abs(gap),.06,.18):1
      }
      for(const b of limbs){
        b.y=.0001+b.clearance-float+soleHeight(b,pos,angle,ramp,air)
        const span=hypot(b.x-hip.x-b.leg.position.x,b.z-hip.z)
        hip.y=min(hip.y,b.y+sqrt(max(0,reach*reach-span*span)))
      }
      for(const b of limbs)plant(b,hip)
    }
    return {step,land,duck:load,run,weight,
      lean:.26*load+forward*(weight*(.082+.091*run)-.135*brake)+.16*tuck+.19*cushion,
      tilt:-.049*shift-lateral*(weight*.125+dive*.23-.12*brake)-pivot*.085,
      twist:.107*forward*swing+.19*pivot,
      arm:forward*swing*(.51+.24*run)+lead*(.39*tuck+.15*push),
      spread:.14*abs(lateral)*weight+.25*tuck+.12*reachDown+.15*dive}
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

function recoveryPose(s,t,body,upper,head,limbs){
  const swim=s.swimming
  const stroke=swim?min(1,s.speed*.42):0
  const beat=t*5.2
  body.position.set(0,swim?1.02+.04*sin(beat):.84,0)
  body.rotation.x=swim?.38+stroke*.61:-.13
  upper.position.set(0,.24,0)
  upper.rotation.set(0,0,swim?.13*sin(beat):.034*sin(t*3))
  head.rotation.set(swim?-.58*body.rotation.x:.1,0,0)
  for(const {d,arm,elbow,leg,knee,ankle,foot} of limbs){
    const phase=beat+(d<0?PI:0)
    arm.rotation.set(swim?-.65+(.43+stroke*1.77)*sin(phase):-2.54,
      swim?.4*cos(phase):.04*d,d*(swim?.83+.37*cos(phase):.49))
    elbow.rotation.x=swim?-.93-.43*sin(phase):-.94
    leg.rotation.set(swim?.47*cos(phase*1.6):-.35+d*.11*sin(t*3),0,d*(swim?.11:.22))
    knee.rotation.x=swim?.46+.36*cos(phase*1.6):.4
    ankle.rotation.set(0,0,0)
    foot.rotation.set(swim?-.29:.13,0,0)
  }
}

export function person(p){
  const root=new T.Group(), body=joint(root,0,.85,0), upper=joint(body,0,.24,0)
  body.name='hips'
  const look=outfit(p),gear=Math.floor(look/8)
  const skin=0xca8765,pants=0x303451,trim=Number.parseInt(colors[look%8].slice(1),16)
  part(upper,tube,black,0,.046,0,.47,.53,.319)
  part(upper,round,black,0,.249,0,.55,.22,.365)
  part(upper,tube,trim,0,-.18,0,.492,.034,.33)
  part(upper,round,trim,0,.28,-.112,.455,.207,.288)
  part(upper,round,black,0,.31,-.111,.404,.196,.25)
  part(upper,block,0xece7dd,0,.109,-.165,.229,.033,.04).rotation.z=.62
  part(upper,block,trim,.015,.064,-.166,.154,.03,.043).rotation.z=.62
  part(upper,tube,skin,0,.36,0,.154,.22,.148)
  const head=joint(upper,0,.503,.018)
  head.name='head'
  if(gear===1){
    part(head,round,trim,0,.125,-.014,.374,.194,.383)
    part(head,block,trim,0,.11,.202,.303,.027,.165,-.1)
  }else if(gear===2){
    for(const d of [-1,1])part(head,round,trim,d*.169,.01,0,.090,.177,.148)
    part(head,round,trim,0,.13,-.01,.396,.228,.084)
    part(head,block,0x344367,0,.049,.144,.279,.068,.037)
  }
  part(head,round,skin,0,0,0,.306,.383,.316)
  part(head,round,black,0,.084,-.029,.352,.304,.36)
  part(head,round,black,0,-.019,-.083,.317,.314,.246)
  part(head,round,0x191b29,0,-.047,.081,.3,.159,.172)
  part(head,round,skin,0,.023,.153,.04,.061,.045)
  const limbs=[]
  for(const d of [-1,1]){
    part(head,round,black,.066*d,.05,.138,.032,.021,.016)
    part(head,round,skin,.145*d,-.016,0,.058,.09,.061)
    const leg=joint(body,d*.117,0,0),knee=joint(leg,0,-thigh,0)
    const ankle=joint(knee,0,-shin,0),foot=joint(ankle,0,0,0)
    const side=d<0?'left':'right'
    knee.name=side+'Knee';foot.name=side+'Foot'
    part(leg,tube,pants,0,-.165,0,.207,.451,.212)
    part(knee,round,pants,0,0,0,.2,.206,.2)
    part(knee,tube,pants,0,-.177,0,.161,.363,.174)
    part(foot,round,black,0,0,.063,.19,.176,.32)
    part(foot,block,0xe1e1db,0,-.066,.063,.165,.046,.296).name=side+'Sole'
    const arm=joint(upper,d*.26,.221,0),elbow=joint(arm,0,-.294,0)
    part(arm,round,black,0,0,0,.19,.19,.19)
    part(arm,tube,black,0,-.135,0,.174,.299,.181)
    part(arm,tube,trim,0,-.169,0,.181,.053,.189)
    part(elbow,round,black,0,0,0,.168,.174,.172)
    part(elbow,tube,black,0,-.121,0,.141,.255,.149)
    const hand=part(elbow,round,skin,0,-.288,0,.123,.165,.142)
    bake(knee,'knee')
    bake(arm,'arm'+trim)
    hand.name=d<0?'leftFist':'rightFist'
    bake(elbow,'elbow')
    arm.rotation.order='YXZ'
    limbs.push({d,leg,knee,ankle,foot,arm,elbow,hand})
  }
  bake(upper,'torso'+trim)
  bake(head,'head'+(gear?look:''))
  const move=locomotion(root,body,limbs)
  const passengerOffset=Array.from(p.id||'',c=>c.charCodeAt(0)).reduce((k,n)=>(k*31+n)%103,0)*.091
  let held,index,chute,clip,drawAt=-Infinity,lastTime=-Infinity
  root.userData.update=(s,t,dt)=>{
    const vehicle=!!s.vehicle,dead=!s.hp,age=s.age
    const gait=move(s,dt)
    // Pull the limbs in while airborne, brace with the forearms, then
    // progressively put weight back on the feet during the recovery.
    const brace=vehicle||dead?0:smoothstep(s.bail||0,0,.2)
    const passenger=vehicle&&s.seat>0
    const alarm=vehicle&&!dead?max(s.action==='scared'?1:0,clamp((s.hit||0)/.36,0,1)):0
    const decel=vehicle?clamp(s.braking||0,0,1)*smoothstep(abs(s.speed||0),.35,4)*(1-alarm):0
    const lookTime=((age||0)+passengerOffset)%9.3
    const free=passenger&&s.kind!=='bike'&&s.kind!=='hoverbike'?(1-alarm)*(1-decel):0
    const glance=free*smoothstep(lookTime,.6,1.5)*(1-smoothstep(lookTime,3.08,4.15))
    const gesture=free*smoothstep(lookTime,5.3,6)*(1-smoothstep(lookTime,7.23,7.85))
    const heavy=s.action==='heavy',baton=s.weapon===1
    const attack=!vehicle&&!dead&&s.weapon<2&&(s.action==='punch'||heavy)&&age<.26
    const side=baton||s.combo!==1?-1:1,finish=s.combo===2
    const peak=strikePeak(s.weapon,heavy,s.combo)
    const load=heavy?.08:baton||finish?.052:.032
    const ready=attack?smoothstep(age,0,load)*(1-smoothstep(age,.18,.26)):0
    const wind=attack?smoothstep(age,0,load)*(1-smoothstep(age,load,peak)):0
    const strike=attack?smoothstep(age,load,peak)*(1-smoothstep(age,peak+.01,.26)):0
    const follow=attack?smoothstep(age,peak,peak+.04)*(1-smoothstep(age,peak+.04,.26)):0
    const twist=heavy?.76:finish?.66:baton?.59:.46
    const turn=-side*(strike*twist-wind*(heavy?.52:baton?.37:.22)+follow*(baton?.32:finish?.24:.095))
    const hit=vehicle||dead?0:(s.hit||0)/.36
    const jolt=hit*Math.sin(hit*2.27),direction=(s.impact||0)-(s.yaw||0)
    const sideways=jolt*Math.sin(direction),forward=jolt*Math.cos(direction)
    const gun=!vehicle&&!dead&&barrelLengths[s.weapon]
    if(index!==undefined&&index!==s.weapon&&t>lastTime)drawAt=t
    lastTime=t
    const draw=gun&&!s.aim&&s.action!=='shoot'?1-smoothstep(t-drawAt,0,.235):0
    const wall=gun?1-smoothstep(s.muzzleGap??Infinity,.25,gun+.71):0
    const clipPose=gun&&magazinePose(s.weapon,s.reload||0)
    const changing=clipPose?.reach||0
    const guarded=(s.blockedHit&&hit>0&&!dead)||s.aim&&s.weapon<2&&!attack&&!vehicle&&!dead
    const throwing=!vehicle&&!dead&&isThrowable(s.weapon)
    const released=throwing&&s.action==='throw'&&age<.46
    const cancel=throwing&&s.action==='cancel'&&age<.28
    const cocked=throwing&&!released&&!cancel&&s.primed
    const charge=cocked?smoothstep(max(age,s.charge*.8||0),0,.21):
      cancel?1-smoothstep(age,0,.28):released?1-smoothstep(age,0,.125):0
    const cast=released?smoothstep(age,0,.116)*(1-smoothstep(age,.169,.46)):0
    const through=released?smoothstep(age,.084,.209)*(1-smoothstep(age,.209,.46)):0
    const armed=!throwing&&!attack&&!brace&&(s.weapon>1||s.aim)
    const recoil=s.action==='shoot'?([0,0,.72,.53,1.32,.86,1.18,.36][s.weapon]||0)*Math.exp(-18*age):0
    upper.position.set(.062*sideways,.24-.046*jolt-(heavy?.055:.021)*wind,
      strike*(heavy?.169:finish?.148:.104)+.059*forward-.045*wind)
    upper.rotation.x=gait.lean*(1-strike*.73)+.27*forward-.17*recoil+
      strike*(heavy?.24:baton?.16:.2)-wind*(heavy?.17:.045)
    upper.rotation.y=turn-.15*sideways+gait.twist*(armed?0:1-ready)
    upper.rotation.z=gait.tilt*(1-ready*.68)-.29*sideways-side*(strike*(heavy?.13:.07)-wind*.09)
    head.rotation.set(dead?0:-(s.pitch||0)*.58-strike*.09+.065*forward,-turn*.71,-sideways*.09-gait.tilt*.43)
    if(vehicle&&!dead){
      const turn=clamp(s.steer||0,-1,1),bike=s.kind==='bike'||s.kind==='hoverbike'
      upper.rotation.z+=turn*(bike?-.17:.096)-alarm*.13*sin(direction)
      upper.rotation.x+=alarm*(passenger?.28:.126)+decel*(passenger?.155:.073)
      upper.position.y-=alarm*.045+decel*.012
      upper.rotation.y+=glance*.117-gesture*.094
      head.rotation.y+=turn*.16+glance*.72-gesture*.43
      head.rotation.x+=alarm*.3+decel*.083+.037*gesture
    }
    if(jolt){
      if(s.hitPart==='head'){
        head.rotation.x+=.45*forward
        head.rotation.z-=.46*sideways
        head.rotation.y+=.29*jolt
      }else if(s.hitPart==='arm')upper.rotation.y+=.47*jolt*(sin(direction)>0?-1:1)
      else if(s.hitPart==='leg'){
        upper.position.y-=.115*jolt
        upper.rotation.x+=.27*jolt
      }
    }
    if(changing)upper.rotation.y-=.18*changing
    if(brace){
      upper.rotation.x+=brace*(s.airborne?.32:.61)
      upper.rotation.z-=brace*(s.airborne?.12:.28)
      head.rotation.x=lerp(head.rotation.x,.24,brace)
    }
    if(throwing){
      const twist=-.441*charge+.517*cast+.144*through
      upper.rotation.y+=twist
      upper.rotation.x+=-.111*charge+.17*cast+.112*through
      upper.rotation.z+=.074*charge-.112*cast
      head.rotation.y-=twist*.78
    }
    for(const {d,arm,elbow,hand} of limbs){
      const active=d===side
      const shoulder=vehicle?-1.12:armed?-(s.aim&&s.weapon>1?1.12:1.25)-(baton?Math.max(-.44,s.pitch):s.pitch)-recoil*.21:gait.arm*d
      const bend=vehicle?-.32:armed?s.aim&&s.weapon>1?-.45:-.53:-.24-.27*gait.weight-.44*gait.run
      let raise=lerp(shoulder,active?(heavy?.26:baton?-.26:-.47):-.84,ready)
      let flex=lerp(bend,active?-1.9:-2.02,ready)-.42*jolt
      let sweep=0,flare=armed?-.22:.092+gait.spread*(1-ready)
      if(active){
        // A precision strike follows the guarded player's reticle. Free
        // combinations retain their original alternating hooks.
        const pitch=attack&&s.aim?clamp((s.pitch||0)+(baton?.39:.47),baton?-.86+.57*gait.duck:-.88,.82):0
        raise=lerp(raise,-1.535-pitch,strike)
        flex=lerp(flex,-.071,strike)
        // Counter-rotate the shoulder to keep the fist on the forward line during torso twist.
        sweep=d*(twist-.315)*strike-d*follow*(baton?.34:finish?.21:.07)
        flare=flare*(1-strike)+wind*(heavy||baton?.38:.17)
      }
      if(throwing){
        const throwingArm=d===-1,pitch=clamp(s.pitch,-.91,.98)
        if(throwingArm){
          const low=-.438+gait.arm*d*.45
          raise=lerp(low,-2.48-pitch*.15,charge)
          raise=lerp(raise,-1.57-pitch*.7,cast)+through*.43
          flex=lerp(-.912,-1.347,charge)+cast*.836-.28*jolt
          flare=.179+.456*charge-.312*through
          sweep=-.231*charge-.268*cast+.239*through
        }else{
          raise=lerp(gait.arm*d,-1.266-pitch*.39,charge)+cast*.464
          flex=lerp(flex,-.512,charge)-cast*.61
          flare=.098+.088*charge+.248*cast
        }
      }
      if(brace){
        raise=lerp(raise,s.airborne?-.78:-1.54,brace)
        flex=lerp(flex,s.airborne?-1.06:-.31,brace)
        flare=lerp(flare,s.airborne?.78:.35,brace)
      }
      if(passenger){
        const elbowRest=d>0?glance:gesture
        raise=lerp(-.43-.21*elbowRest-.32*decel,-1.23,alarm)
        flex=lerp(-.94-(d>0?.48:1.1)*elbowRest,-1.98,alarm)
        flare=lerp(.046+(d>0?.177:-.13)*elbowRest,-.215,alarm)
        sweep=d*-.17*alarm+elbowRest*(d>0?.14:-.27+.073*sin(lookTime*15))
      }
      if(guarded){
        raise=-.65-.1*d-.18*jolt
        flex=-2.18+.22*jolt
        flare=-.29
        sweep=-d*.24
      }
      if(gun){
        raise=lerp(raise,-.644,changing)
        flex=lerp(flex,-1.77,changing)
        if(d<0)sweep=.418*changing
        raise=lerp(raise,.18,draw)
        flex=lerp(flex,-.89,draw)
        raise=lerp(raise,.41,wall)
        flex=lerp(flex,-1.25,wall)
        flare=lerp(flare,-.089,wall)
      }
      if(dead){
        const fall=smoothstep(age,0,.46)
        raise=lerp(raise,.026,fall)
        flex=lerp(flex,-.052,fall)
        flare=lerp(flare,.42+.13*d,fall)
      }
      arm.rotation.set(raise,sweep,d*(flare+.23*jolt),'YXZ')
      elbow.rotation.x=flex
      if(changing&&d>0&&clip)gripClip(upper,arm,elbow,clip,changing)
      hand.scale.set(.123+.047*ready,.165,.142+.034*ready)
      if(d===-1){
        if(index!==s.weapon){
          if(held)elbow.remove(held)
          index=s.weapon;held=objectModel(index,!!barrelLengths[index]);held.name='held';elbow.add(held);held.position.y=-.28
          clip=barrelLengths[index]?magazine(held,index):null
          root.userData.barrel=barrelLengths[index]?point=>held.localToWorld(point.set(0,.096,barrelLengths[index]*.935)):null
          root.userData.eject=clip?point=>held.localToWorld(point.set(-.057,.12,.075)):null
        }
        held.visible=!vehicle&&!dead&&!brace&&(!throwing||(!s.inventory||throwCount(s)>0)&&(!released||age>.364))
        if(throwing){
          held.position.set(-.015,-.354,.033)
          held.rotation.set(-raise-flex,0,0)
          continue
        }
        if(gun){
          clip.position.set(clipPose.x,clipPose.y,clipPose.z)
          clip.rotation.x=clipPose.tilt
          held.rotation.set(lerp(PI/2,-raise-flex+.13,changing)+.15*draw,wall*1.38,-.32*changing,'XYZ')
          continue
        }
        const raiseTip=baton?gait.duck*(.97+Math.max(0,shoulder))*(1-ready):0
        held.rotation.set(armed?Math.PI/2:1.17+.38*strike-.55*wind+.64*follow-raiseTip,
          baton?-.63*wind-.31*strike+.82*follow:0,0)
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
      recoveryPose(s,t,body,upper,head,limbs)
      return {step:0,land:0}
    }
    return {step:gait.step,land:gait.land}
  }
  return root
}
