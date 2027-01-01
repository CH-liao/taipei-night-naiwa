import {coachForm} from './coach-form.js'
import {wreckShell} from './wreck.js'
import * as T from 'three'
import {hingeReach,ringHeight,hardpoints,boreLength,pedestalLift} from './mount-data.js'
import {aimBarrel,chinPod} from './mount-art.js'
import {beamFinish,roadEffects} from './utility-effects.js'
import {pilotPanel} from './fleet-craft-instruments.js'
import {dash,dashHousing} from './utility-display.js'
import {riderTurn} from './utility-riders.js'
import {shiftPull,selectorAngle} from './seat-posture.js'
import {newRoad} from './utility-data.js'
import {cabPanels,cabGeometry,cabRig} from './utility-doors.js'
import {linkage,trailerPose} from './utility-kinematics.js'
import {craftPanes,vehiclePose} from './rules.js'
import {steeringAngle} from './driving.js'
import {sportFinish,sportGlass} from './sport-custom.js'
import {parts,finish,brakingPaint,paintColumn} from './coach.js'
import {runningGeometry,roadWheels,trackGeometry,tracked,buggyShocks} from './utility-running.js'
import {heavy} from './utility-heavy.js'
import {racing} from './utility-racing.js'
import {field} from './utility-field.js'

const {abs,min,max,sin,PI}=Math
import {nightRoad} from './night-road.js'
const makers={falcon:field.military,storm:field.military,tractor:field.military,...nightRoad,...field,...heavy,...racing}
export function buildUtility(kind){
  const s=newRoad[kind],m=parts(),panes=craftPanes(kind),glass=parts(),nodes=[]
  function moving(name,position,parent){
    const data=parts()
    nodes.push({name,position,parent,data})
    return data
  }
  makers[kind]({m,s,panes,kind,moving})
  if(kind==='hovercar')chinPod(kind,m,(name,data,position)=>nodes.push({name,data,position}))
  coachForm(m,kind)
  dashHousing(m,s,kind)
  const panels=s.cab&&cabPanels({m,s,kind,panes})
  for(const pane of panes)glass.panel(0xffffff,pane)
  const movingParts=nodes.map(({name,position,parent,data})=>({name,position,parent,geometry:data.finishMesh()}))
  const model={closedFrame:m.finishMesh(),closedGlass:panes.length?glass.finishMesh():null,panes,movingParts,
    tracks:s.tracks?trackGeometry(s,kind==='tank'):null,tyres:s.noTyres?null:runningGeometry(kind,s),
    trailerTyres:s.trailer?runningGeometry(kind,s):null}
  if(panels)cabGeometry(model,panels)
  return model
}
// Rods telescope between the real moving pin positions, so the barrel
// never separates from the shaft when the bucket curls or the arm folds.
function linkageRig(nodes){
  const a=new T.Vector3(),b=new T.Vector3(),delta=new T.Vector3()
  function ram(shell,rod,base,end){
    delta.subVectors(end,base)
    const length=delta.length()
    shell.position.copy(base)
    shell.rotation.set(-Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),Math.atan2(delta.x,delta.z),0,'YXZ')
    shell.scale.z=length*.54
    rod.position.copy(base).addScaledVector(delta,.517)
    rod.rotation.copy(shell.rotation)
    rod.scale.z=length*.483
  }
  return ()=>{
    const {boom,elbow,bucket}=nodes
    boom.updateMatrix();elbow.updateMatrix();bucket.updateMatrix()
    ram(nodes.ram,nodes.piston,a.set(-.814,1.274,.768),b.set(-.29,-.223,1.377).applyMatrix4(boom.matrix))
    ram(nodes.foldRam,nodes.foldRod,a.set(0,.447,.859).applyMatrix4(boom.matrix),
      b.set(0,0,-.478).applyMatrix4(elbow.matrix).applyMatrix4(boom.matrix))
    ram(nodes.bucketRam,nodes.bucketRod,a.set(.226,-.159,.549).applyMatrix4(elbow.matrix).applyMatrix4(boom.matrix),
      b.set(.232,-.271,-.371).applyMatrix4(bucket.matrix).applyMatrix4(elbow.matrix).applyMatrix4(boom.matrix))
  }
}
const wreck=new T.MeshLambertMaterial({color:0x282532,side:T.DoubleSide})
const spray=new T.MeshBasicMaterial({color:0xa3ecff,transparent:true,opacity:.52,side:T.DoubleSide,depthWrite:false})
spray.forceSinglePass=true
function coachDamage(body,s){
  const paint=paintColumn(1),bare=paintColumn(0),trim=paintColumn(2)
  const source=body.geometry
  let copy,stamp=0
  function release(){body.geometry=source;copy?.dispose();copy=null}
  function update(v){
    const d=v.damage
    const mask=(v.lightsBroken||0)*2**24+Math.round((d?.front||0)*32)+64*Math.round((d?.rear||0)*32)+
      4096*Math.round((d?.left||0)*32)+262144*Math.round((d?.right||0)*32)
    if(stamp===mask)return
    stamp=mask
    if(!stamp){release();return}
    if(!copy)body.geometry=copy=source.clone()
    const {position,uv,color}=copy.attributes,src=source.attributes
    for(let i=0;i<position.count;i++){
      const x=src.position.getX(i),y=src.position.getY(i),z=src.position.getZ(i)
      const side=(x<0?d?.left:d?.right)||0,end=(z<0?d?.rear:d?.front)||0
      const w=side*T.MathUtils.smoothstep(abs(x)/s.w,.3,.51),h=end*T.MathUtils.smoothstep(abs(z)/s.d,.31,.5)
      const a=max(w,h)*(1-T.MathUtils.smoothstep(y,s.belt-.1,s.belt+.14)),j=sin(15*x+7*y+18*z)
      const mirror=abs(x)>s.w*.5&&y>s.belt+.052&&y<s.belt+.686&&!s.bike
      const fold=mirror?w*w:0
      position.setXYZ(i,x*(1-.09*w*a-.139*fold),y+a*.055*j-.102*fold,z-h*a*Math.sign(z)*.172-.125*fold)
      const off=src.uv.array[i*2]>=paintColumn(5)&&abs(z)>s.d*.304&&(v.lightsBroken&((x<0?1:2)<<(z<0?2:0)))
      const scrape=a>.12&&src.uv.array[i*2]===paint&&sin(7*x+59*y+3*z+j)>.982-.37*a
      uv.array[i*2]=off?trim:scrape?bare:src.uv.array[i*2]
      uv.array[i*2+1]=scrape?77:src.uv.array[i*2+1]
      for(let k=i*3;k<i*3+3;k++)color.array[k]=off?9:scrape?71+34*j:src.color.array[k]*(1-a*(.62+.3*j))
    }
    position.needsUpdate=uv.needsUpdate=color.needsUpdate=true
  }
  return {update,release,frame:()=>copy||source}
}

export function makeUtility(kind,variant,model){
  const group=new T.Group(),s=newRoad[kind],nodes={}
  const body=new T.Mesh(model.closedFrame,finish(s.color))
  const hull=wreckShell(body,kind)
  body.name='coachwork'
  group.add(body)
  const cockpit=kind==='hovercar'?pilotPanel(group,kind,s):null
  const damage=coachDamage(body,s),display=dash(group,s,kind)
  const doors=s.cab&&cabRig(group,body,model)
  for(const {name,position,parent,geometry} of model.movingParts){
    const mesh=nodes[name]=new T.Mesh(geometry,name==='stream'?spray:body.material)
    mesh.name=name
    mesh.position.fromArray(position)
    ;(nodes[parent]||group).add(mesh)
  }
  const wheels=model.tyres&&roadWheels(group,model.tyres,s.axles,s.bike)
  const tracks=model.tracks&&tracked(group,model.tracks)
  const springs=kind==='buggy'?buggyShocks(group,wheels.wheels,s.axles):null
  const effects=roadEffects(group,s,kind,nodes,wheels?.wheels)
  const trailerWheels=s.trailer&&roadWheels(nodes.trailer,model.trailerTyres,[-1.047,1.047]
    .flatMap(x=>[-5.007,-5.86,-6.713].map(z=>[x,.478,z,.319])))
  if(trailerWheels)trailerWheels.wheels.name='trailerWheels'
  const trailerState={},pin=s.trailer&&new T.Vector3(),counter=s.trailer&&new T.Quaternion()
  const hydraulics=nodes.bucket&&linkageRig(nodes)
  const selector=nodes.shiftLever||nodes.columnShift||nodes.clutch
  const shift=selector&&shiftPull()
  const colors=[s.color,0xad1731,0x047369,0xfbefe4,0xff963a,0x333f63]
  let lastPaint,rpm=0,glass,clearGlass,lastTint
  group.rotation.order='YXZ'
  let baseBodyMat
  group.userData.update=(v,time,dt,distance=0,seat=-1,serverTime=time)=>{
    const {pitch,lean,slopePitch,slopeLean}=vehiclePose(v.kind?v:{...v,kind})
    group.rotation.x=pitch
    group.rotation.z=lean
    const turn=kind==='hovercar'?0:steeringAngle(kind,v.steer||0,abs(v.speed||0),s.turn)
    wheels?.update(v,dt,turn,pitch,lean,slopePitch,slopeLean,distance)
    tracks?.(v,dt,distance,pitch-slopePitch,lean-slopeLean)
    springs?.()
    const alive=v.hp!==0,kit=v.kit||0
    const paint=alive?sportFinish(finish(colors[(v.style||0)%6]),kit):wreck
    // The shared glass is attached by cars.js after this group's first
    // update. Capture its original material only after attachment.
    if(model.closedGlass&&lastTint!==(kit&128)){
      if(!glass){
        glass=group.getObjectByName('glass')
        if(glass)clearGlass=glass.material
      }
      if(glass){
        glass.material=sportGlass(clearGlass,kit)
        lastTint=kit&128
      }
    }
    if(paint!==lastPaint){
      lastPaint=paint
      for(const mesh of Object.values(nodes))if(mesh.name!=='stream')mesh.material=paint
    }
    damage.update(v)
    const lit=alive&&v.ignition!==false&&!v.sinking
    const level=lit?v.beam??1:0
    const nextBodyMat=beamFinish(lit&&v.braking>.1?brakingPaint(paint):paint,level)
    if(nextBodyMat!==baseBodyMat){
      body.material=baseBodyMat=nextBodyMat
    }
    doors?.update(v,damage.frame(),glass)
    hull.pose(v)
    effects(v,serverTime,dt,distance,lit)
    const open=max(0,min(1,v.deploy??(v.mode?1:0)))
    const powered=alive&&v.ignition!==false
    cockpit?.update(v,time,seat)
    display(v,powered&&distance<14&&(!cockpit||seat!==0))
    if(nodes.steering){
      const ratio=v.seats?.[0]?.startsWith?.('n')?-min(.61,abs(v.speed||0)*.18):.93
      nodes.steering.rotation.set(.361,0,s.tracks?0:max(-1,min(1,v.steer||0))*ratio)
    }
    if(nodes.handlebar)nodes.handlebar.rotation.y=riderTurn(v)
    if(selector){
      const pull=group.userData.gearPull=shift(v,time)
      selector.visible=distance<16
      if(nodes.shiftLever)selector.rotation.x=selectorAngle(pull)
      else if(nodes.columnShift)selector.rotation.z=selectorAngle(pull)
      else{
        selector.rotation.y=.206*abs(pull)
        nodes.shiftPedal.visible=selector.visible
        nodes.shiftPedal.rotation.x=.242*pull
      }
    }
    if(nodes.jetA){
      rpm=(rpm+dt*(v.speed||0)*3)%(2*PI)
      nodes.jetA.rotation.z=rpm;nodes.jetB.rotation.z=-rpm
    }
    if(nodes.magneticRail)nodes.magneticRail.visible=powered
    for(const side of [-1,1])if(nodes['fan'+side])nodes['fan'+side].rotation.z=time*(4+Math.abs(v.speed||0))*side
    if(nodes.turret){
      if(kind==='hovercar')aimBarrel(nodes.turret,v,kind,true)
      else nodes.turret.rotation.y=v.turret||0
      if(kind==='tank')nodes.turret.position.y=ringHeight
    }
    if(nodes.leftBore){
      for(const bore of [nodes.leftBore,nodes.rightBore]){
        bore.rotation.x=-(v.elevation||0)
        bore.scale.z=boreLength(v)/hardpoints.fang[4]
        bore.visible=bore.scale.z>0
      }
    }
    if(nodes.cradle){
      if(kind==='mammoth')nodes.turret.position.y=hardpoints[kind][1]+pedestalLift(v)
      nodes.cradle.rotation.x=-(v.elevation||0)
      nodes.cradle.scale.z=boreLength(v)/hardpoints[kind][4]
      // The launcher optic sits inside the rotating box. Clear only the
      // operator's sight, keeping the chassis, true aim axis and world occlusion.
      nodes.cradle.visible=nodes.cradle.scale.z>0&&!(kind==='salvo'&&v.localOptic)
    }
    if(nodes.slide)nodes.slide.scale.z=hingeReach(kind,v.elevation)/hardpoints[kind][3]
    if(nodes.barrel)aimBarrel(nodes.barrel,v,kind)
    if(nodes.coax)aimBarrel(nodes.coax,v,kind)
    if(nodes.ramp)nodes.ramp.rotation.x=-1.924*open
    if(nodes.vaultA){
      nodes.cash.visible=!!v.load&&open>.01
      nodes.vaultA.rotation.y=open*1.831
      nodes.vaultB.rotation.y=-open*1.831
    }
    if(nodes.trailer){
      const q=v.mode&&v.detached
      nodes.trailer.visible=!v.mode||!!q
      if(q){
        const t=s.trailer.z
        counter.copy(group.quaternion).invert()
        pin.set(q.x-t*Math.sin(q.yaw),q.y,q.z-t*Math.cos(q.yaw))
        nodes.trailer.position.copy(pin.sub(group.position).applyQuaternion(counter))
        nodes.trailer.rotation.set(0,q.yaw,0)
        nodes.trailer.quaternion.premultiply(counter)
      }else{
        nodes.trailer.position.set(0,0,s.trailer.pin)
        const dz=s.trailer.z,groundY=trailerPose(v).y
        const hitch=v.hitch||0
        const projected=(v.y||0)-Math.sin(pitch)*(s.trailer.pin+dz*Math.cos(hitch))
        const tilt=Math.atan2(groundY-projected,-dz)
        nodes.trailer.rotation.set(tilt,hitch,0,'YXZ')
      }
      trailerState.speed=q?0:v.speed
      trailerWheels.update(trailerState,dt,0,pitch,lean,slopePitch,slopeLean,q?0:distance)
    }
    if(nodes.doorFront){
      const entry=v.boarding?.side<0&&v.boarding?.seat===0?v.boarding.phase:0
      const slide=max(0,min(1,(entry-.085)/.22,(.983-entry)/.159))
      nodes.doorFront.position.z=4.501-max(open*1.038,slide*slide*(3-2*slide)*1.33)
      nodes.doorRear.position.z=-.548-open*1.052
    }
    if(nodes.beaconA){
      const signal=powered&&!!(v.siren||v.mode)
      nodes.beaconA.visible=signal&&sin(time*21)>0
      nodes.beaconB.visible=signal&&!nodes.beaconA.visible
    }
    if(nodes.ladder){
      nodes.ladder.rotation.x=-open*.553
      nodes.extension.position.z=open*3.85
      nodes.stream.visible=powered&&open>.12
      nodes.stream.scale.set(1+.1*sin(time*23),1,open)
    }
    if(nodes.medicalDoor){
      nodes.medicalDoor.rotation.y=-open*1.935
      nodes.medicalRight.rotation.y=open*1.935
      nodes.stretcher.position.z=-1.226-open*1.475
    }
    if(nodes.bucket){
      const a=linkage.lift+(v.boom||0),b=linkage.fold+(v.elbow||0)
      nodes.boom.rotation.x=-a
      nodes.elbow.rotation.x=-b
      nodes.bucket.rotation.x=linkage.lift+linkage.fold+(v.bucket||0)
      hydraulics()
      const spin=v.turret||0
      group.rotation.y=(v.yaw||0)+spin
      nodes.undercarriage.rotation.y=-spin
      group.getObjectByName('tracks').rotation.y=-spin
      group.getObjectByName('bogies').rotation.y=-spin
    }
    if(nodes.parachute){
      nodes.parachute.visible=alive&&open>.01
      nodes.parachute.scale.set(open,open,Math.sqrt(open))
      nodes.parachute.rotation.z=.054*sin(time*4.7)
    }
  }
  group.userData.dispose=()=>{
    cockpit?.dispose()
    hull.restore()
    doors?.release()
    damage.release()
    group.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
  }
  group.userData.update({kind,hp:s.hp},0,0,0)
  return group
}
