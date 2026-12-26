import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { vehicleStats, craftStats, seatPose, carShell, vehiclePose, vehiclePerformance, doorAngle } from './rules.js'
import { parked, bridgeHeight, flyoverX } from './map.js'
import { parts, section, finish, brakingPaint, wheel, glassMaterial, enamel, carbon as trim, chrome as alloy, red, amber, ice } from './coach.js'
import { bodywork } from './bodywork.js'
import { buildCraft, makeCraft } from './craft.js'
export {makeBolt} from './craft.js'

const white=0xe4e9f4
const paint=[0x0db79c,0xff5334,0xffae13,0x646eed,0xeee6da,0xb11b4b,0x4083eb,0xb66de5,0xa9dc28]
const signature={sedan:0x728dbe,suv:0x497568,sport:0xff9821,apex:0x7148f8,gt:0x0aa687,
  rally:0x246dff,nova:0xf4faff,viper:0xff273b,bike:0x58dfd8}
const cache=new Map()
const box=new T.BoxGeometry(),fairing=new RoundedBoxGeometry(1,1,1,1,.15)
const drum=new T.CylinderGeometry(.5,.5,1,16)
const mudguard=new T.TorusGeometry(.248,.037,6,12,Math.PI)
const sides=[-1,1]
const {PI,abs}=Math
const Y=PI/2
const shard=new T.OctahedronGeometry(1)
const shardTint=new T.MeshPhongMaterial({
  color:0x9de4fb,emissive:0x3f769b,specular:0xffffff,shininess:77,
  transparent:true,opacity:.76,depthWrite:false
})

// Retain the single closed-glass draw after damage. Only a broken car gets
// a private glass mesh with compacted indices, leaving the cached model intact.
function updateGlass(model,panes,glass,doors){
  let local,mask=-1,articulated
  const update=(broken,open)=>{
    if(mask===broken&&articulated===open)return
    mask=broken;articulated=open
    for(let i=0;i<doors.length;i++)doors[i].hinge.children[1].visible=!(broken&(1<<(6+i)))
    if(!broken){
      local?.dispose();local=null
      glass.geometry=open?model.windows:model.closedGlass
      glass.visible=true
      return
    }
    local??=model.closedGlass.clone()
    const source=model.closedGlass.index.array
    let start=0,count=0
    for(let i=0;i<(open?6:panes.length);i++){
      const size=panes[i].indices.length
      if(!(broken&(1<<i))){
        local.index.array.set(source.subarray(start,start+size),count)
        count+=size
      }
      start+=size
    }
    local.index.needsUpdate=true
    local.setDrawRange(0,count)
    glass.geometry=local
    glass.visible=count>0
  }
  return {update,dispose:()=>local?.dispose()}
}

// Each real-time break uses points sampled directly on its own pane. Loading
// an existing broken mask never replays the transient fragments.
function shards(group,{panes,hingeX=0,doorEnd=0}){
  const pieces=[],place=new T.Object3D(),direction=new T.Vector3(),inverse=new T.Quaternion()
  let mesh,previous
  function shatter(e){
    const pane=panes[e.pane]
    if(!pane)return
    if(!mesh){
      mesh=new T.InstancedMesh(shard,shardTint,96)
      mesh.name='glassDebris'
      mesh.frustumCulled=false
      mesh.count=0
      group.add(mesh)
    }
    direction.set(e.dx,e.dy,e.dz).applyQuaternion(inverse.copy(group.quaternion).invert())
    const {points,indices}=pane
    const axisX=e.pane===6?-hingeX:hingeX
    const cYaw=Math.cos(e.angle||0),sYaw=Math.sin(e.angle||0)
    const count=e.pane<2?21:e.pane<6?6:14
    for(let i=0;i<count&&pieces.length<mesh.instanceMatrix.count;i++){
      const j=Math.floor((i+.5)*indices.length/(3*count))*3
      const a=points[indices[j]],b=points[indices[j+1]],c=points[indices[j+2]]
      const phase=i*2.39996+e.pane*.79
      const location=k=>a[k]*.24+b[k]*.53+c[k]*.23
      const impulse=1.8+1.1*Math.sin(phase*3)
      const x=location(0)-axisX,z=location(2)-doorEnd
      pieces.push({x:axisX+x*cYaw+z*sYaw,y:location(1),z:doorEnd+z*cYaw-x*sYaw,phase,born:previous,
        vx:direction.x*impulse+Math.sin(phase)*1.62,
        vy:direction.y*impulse+.32+Math.cos(phase*2)*1.73,
        vz:direction.z*impulse+Math.cos(phase)*1.62,
        size:(.027+.032*(i%4)/3)*(e.pane>=2&&e.pane<6?.51:1)})
    }
  }
  function update(time){
    previous=time
    if(!mesh||!pieces.length)return
    let n=0
    for(let i=0;i<pieces.length;i++){
      const p=pieces[i]
      p.born??=time
      const age=Math.max(0,time-p.born)
      const y=p.y+p.vy*age-6.1*age*age
      if(age>.72||y<.017)continue
      const size=p.size*(1-T.MathUtils.smoothstep(age,.41,.72))
      place.position.set(p.x+p.vx*age,y,p.z+p.vz*age)
      place.rotation.set(p.phase+age*17,age*11-p.phase*.7,age*8)
      place.scale.set(size*.67,size*1.45,size*.094)
      place.updateMatrix()
      mesh.setMatrixAt(n,place.matrix)
      pieces[n++]=p
    }
    pieces.length=mesh.count=n
    mesh.visible=!!n
    mesh.instanceMatrix.needsUpdate=true
  }
  return {shatter,update,dispose:()=>mesh?.dispose()}
}

function scooter(){
  const driver=seatPose({x:0,y:0,z:0,yaw:0,kind:'bike'},0)
  const color=enamel,axles=[],body=parts(),{add,stamp,skin,rail}=body
  const smooth=(...args)=>stamp(fairing,...args)
  const oval=f=>Array.from({length:17},(_,i)=>f(Math.cos(PI*i/8),Math.sin(PI*i/8)))
  axles.push([0,.267,.78,.133],[0,.267,-.78,.133])
  add(trim, 0,.22,.045, .46,.12,1.14)
  skin(color,[[-.949,.416,.146,.094],[-.818,.418,.214,.128],[-.61,.348,.251,.128],
    [-.28,.329,.262,.142],[-.056,.331,.232,.094],[.219,.347,.192,.089],[.386,.278,.158,.074]]
    .map(([z,y,w,h])=>oval((a,b)=>[w*a,y+h*b,z])))
  skin(trim,[[-.818,.483,.116],[-.698,.468,.216],[-.395,.451,.227],[.142,.451,.216],[.314,.454,.187],[.419,.423,.076]]
    .map(([z,y,w])=>oval((a,b)=>[w*a,y+.056*b,z])))
  skin(color,[[.164,.461,.132,.064],[.262,.537,.211,.112],[.54,.627,.25,.152],
    [.799,.717,.262,.119],[.902,.727,.217,.096],[.968,.742,.113,.053]]
    .map(([y,z,w,h])=>oval((a,b)=>[w*a,y,z+h*b])))
  smooth(trim, 0,1.008,.762, .44,.19,.255,-.26)
  smooth(color, 0,1.077,.765, .52,.145,.28,-.26)
  stamp(mudguard, color, 0,.267,.78, 1,1,2.54,0,Y)
  stamp(drum,alloy,0,1.048,.894,.278,.081,.278,Y)
  body.stamp(drum,ice,0,1.048,.935,.221,.022,.221,Y)
  for (let j=0;j<3;j++) add(trim,0,.637+.047*j,.796+.012*j,.156-.018*j,.017,.023,.24)
  add(alloy, 0,1.14,driver.z+.5, .69,.052,.055)
  for (const side of sides) {
    add(amber,side*.173,.784,.809,.042,.133,.026,.31)
    rail(alloy,[side*.174,.705,.801],[side*.126,.437,.745],.017,.023)
    rail(trim,[side*.227,.368,-.713],[side*.25,.312,-.13],.053,.087)
    rail(alloy,[side*.249,.393,-.723],[side*.267,.331,-.17],.024,.021)
    rail(alloy,[side*.119,.277,-.781],[side*.121,.495,-.495],.047,.04)
    add(trim, side*.279,1.14,driver.z+.5, .18,.078,.079)
    stamp(drum,alloy,side*.341,1.14,driver.z+.5,.081,.021,.081,0,0,Y)
    add(alloy,side*.114,.46,.743, .051,.45,.06,-.2)
    add(trim,side*.108,.283,-.662, .044,.06,.36)
    add(trim,side*.215,1.211,.8,.026,.22,.028,0,0,-.45*side)
    smooth(color,side*.283,1.313,.8,.15,.084,.062)
    add(alloy,side*.283,1.313,.766,.12,.06,.01)
    add(trim,side*.274,.23,.428,.169,.052,.31)
  }
  stamp(drum,trim,.186,.228,-.61,.108,.568,.108,Y+.134)
  stamp(drum,alloy,.186,.232,-.678,.116,.309,.116,Y+.134)
  stamp(drum,trim,.186,.269,-.903,.088,.032,.088,Y+.134)
  stamp(drum,alloy,-.173,.258,-.672,.147,.393,.145,Y+.084)
  add(trim,0,.443,-.936,.318,.153,.084,.153)
  body.add(red,0,.51,-.949,.35,.074,.028)
  add(white,0,.381,-.98,.237,.14,.04,.22)

  return {closedFrame:body.finishMesh(),axles,doors:[],rim:'bike'}
}

export function warmCar(kind){
  if(!cache.has(kind)){
    const model=craftStats[kind]?buildCraft(kind):kind==='bike'?scooter():bodywork(kind)
    if(model.rim)wheel(model.rim)
    cache.set(kind,model)
  }
  return cache.get(kind)
}

const scorch = new T.MeshLambertMaterial({color:0x2b2531})
const fumes = new T.MeshBasicMaterial({color:0x232134,transparent:true,opacity:.58,depthWrite:false})
const puff = new T.DodecahedronGeometry(.28)
const flash = new T.MeshBasicMaterial({color:0xfff6dd})
const glare = new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending})
const beam = new T.PlaneGeometry(1,1,2,1)
beam.setAttribute('color',new T.Float32BufferAttribute([
  .5,.8,1,0, .5,.8,1,.45, .5,.8,1,0,
  .5,.8,1,0, .5,.8,1,0, .5,.8,1,0
],4))

// Keep the shared intact mesh until the first impact. Doors and the closed
// frame share one private vertex stream so a dent moves with its door.
function coachDamage(model,doors,kind){
  const {w,d,belt}=vehicleStats[kind]
  let local,signature=-1
  const dispose=()=>{
    if(!local)return
    local.closedFrame.dispose()
    local.frame?.dispose()
    for(const [i,door] of doors.entries()){
      door.hinge.children[0].geometry.dispose()
      door.hinge.children[0].geometry=model.doors[i].panel
    }
    local=null
  }
  const update=damage=>{
    const key=damage?Math.round(damage.front*32)+Math.round(damage.rear*32)*64+
      Math.round(damage.left*32)*4096+Math.round(damage.right*32)*262144:0
    if(key===signature)return local??model
    signature=key
    if(!key){dispose();return model}
    if(!local){
      const closedFrame=model.closedFrame.clone()
      local={closedFrame,frame:model.frame&&section(closedFrame,0,model.frame.drawRange.count)}
      for(const [i,door] of doors.entries()){
        const {start,end}=model.doors[i]
        door.hinge.children[0].geometry=section(closedFrame,start,end)
      }
    }
    const src=model.closedFrame.attributes,dst=local.closedFrame.attributes
    const base=src.position.array,rgb=src.color.array,out=dst.position.array,color=dst.color.array
    for(let i=0;i<base.length;i+=3){
      const x=base[i],y=base[i+1],z=base[i+2]
      const a=T.MathUtils.smoothstep(abs(z)/d,.29,.5)*(z>0?damage.front:damage.rear)
      const b=T.MathUtils.smoothstep(abs(x)/w,.33,.5)*(x<0?damage.left:damage.right)
      const h=1-T.MathUtils.smoothstep(y,belt-.11,belt+.04)
      const depth=Math.max(a,b)*h,crease=Math.sin(19*x+12*z+7*y)
      out[i]=x-Math.sign(x)*b*h*(.079+.023*crease)
      out[i+1]=y+depth*(.032+.047*crease)
      out[i+2]=z-Math.sign(z)*a*h*(.156+.038*crease)
      const shade=1-depth*(.61+.24*crease)
      for(let j=i;j<i+3;j++)color[j]=rgb[j]*shade
    }
    dst.position.needsUpdate=dst.color.needsUpdate=true
    return local
  }
  return {update,dispose}
}

export function makeCar(kind, variant=0) {
  const model = warmCar(kind)
  if(craftStats[kind]){
    const group=makeCraft(kind,variant,model)
    if(model.closedGlass){
      const glass=new T.Mesh(model.closedGlass,glassMaterial)
      glass.name='glass'
      group.add(glass)
      const windows=updateGlass(model,model.panes,glass,[])
      const fragments=shards(group,model)
      const {update,dispose}=group.userData
      group.userData.shatter=fragments.shatter
      group.userData.update=(v,time,dt,distance)=>{
        update(v,time,dt,distance)
        windows.update(v.broken||0,false)
        fragments.update(time)
      }
      group.userData.dispose=()=>{windows.dispose();fragments.dispose();dispose()}
    }
    return group
  }
  const group = new T.Group()
  const bike = kind === 'bike'
  const home=parked[variant]
  const showcase=!variant||(home?.kind===kind&&kind!=='bike'&&
    (parked.findIndex(p=>p.kind===kind)===variant||home.x>0&&home.x<41&&abs(home.z)<6))
  const tint = showcase?signature[kind]:paint[Math.abs(variant|0)%paint.length]
  const metal = finish(kind==='patrol'?0x24429d:kind==='taxi'?0xffc214:tint)
  const body = new T.Mesh(model.closedFrame,metal)
  const wheels = new T.InstancedMesh(wheel(model.rim),finish(0xffffff),model.axles.length)
  const mist = new T.Mesh(puff,fumes)
  const wash = new T.Mesh(beam,glare)
  wash.name='headlightPool'
  wash.rotation.x = -Y
  wash.position.set(0,.018,vehicleStats[kind].d/2+1.85)
  wash.scale.set(bike ? 2.1 : 3.7,4.25,1)
  const bar = new T.Mesh(box,flash)
  bar.scale.set(.48,.144,.345)
  const place = new T.Object3D()
  body.name='coachwork';wheels.name='wheels'
  group.add(body,wheels,mist,wash,bar)
  const glass = model.closedGlass && new T.Mesh(model.closedGlass,glassMaterial)
  if (glass) {glass.name='glass';group.add(glass)}
  const doors = model.doors.map(({hingeX,hingeZ,panel,pane},i) => {
    const hinge = new T.Group()
    hinge.name = 'door' + i
    hinge.position.set(hingeX,0,hingeZ)
    hinge.add(new T.Mesh(panel,metal),new T.Mesh(pane,glassMaterial))
    for (const part of hinge.children) part.position.copy(hinge.position).negate()
    group.add(hinge)
    return {hinge, opened:-Infinity}
  })
  const shell=glass&&carShell(kind)
  const deformation=coachDamage(model,doors,kind)
  const windows=glass&&updateGlass(model,shell.panes,glass,doors)
  const fragments=glass&&shards(group,shell)
  if(fragments)group.userData.shatter=fragments.shatter
  const inverse=new T.Quaternion(),grade=new T.Quaternion(),orientation=new T.Euler(0,0,0,'YXZ')
  let heading, spin=0,rearSpin=0,steering=0,lastPitch,lastLean
  group.userData.update = (v,time,dt,distance,enterSeat=-1) => {
    const speed = v.speed || 0
    const ratio = v.hp / vehicleStats[kind].hp
    const {pitch,lean,slopePitch,slopeLean}=vehiclePose(v.kind?v:{...v,kind})
    group.rotation.order='YXZ'
    group.rotation.x=pitch
    group.rotation.z=lean
    const turn = (v.yaw||0) - (heading??v.yaw??0)
    heading = v.yaw
    const rotation=speed*dt/model.axles[0][1]
    spin=(spin+rotation)%(PI*2)
    rearSpin=(rearSpin+rotation*(1-(v.slip||0)*(v.braking||0)))%(PI*2)
    const shape=deformation.update(v.damage)
    const turnRate=v.mod||shape!==model?vehiclePerformance(v.kind?v:{...v,kind}).turn:vehicleStats[kind].turn
    const target=Number.isFinite(v.steer)?v.steer*turnRate*.285/(1+abs(speed)*.038):
      abs(speed)<.5?0:T.MathUtils.clamp(Math.sin(turn)*1.8/(speed*Math.max(dt,.001)),-.45,.45)
    if(speed||steering!==target||pitch!==lastPitch||lean!==lastLean){
      steering = T.MathUtils.damp(steering,target,11,dt)
      if(abs(steering-target)<.0001)steering=target
      // Sprung body motion never drives a wheel through the road. Keep the
      // wheel frame aligned with the road grade while allowing scooter lean.
      const suspended=!v.roll&&(pitch||lean)
      const ramp=suspended&&abs(v.x-flyoverX)<5.7&&abs(v.y-bridgeHeight(v.z))<.18
      // The projected light stays on the road while the sprung body tilts.
      wash.position.set(0,.018,vehicleStats[kind].d/2+1.85)
      wash.rotation.set(-Y,0,0)
      if(suspended){
        inverse.setFromEuler(orientation.set(pitch,0,lean)).invert()
        grade.setFromEuler(orientation.set(slopePitch,0,slopeLean))
        wash.position.applyQuaternion(grade).applyQuaternion(inverse)
        wash.quaternion.premultiply(grade).premultiply(inverse)
        if(bike)grade.setFromEuler(orientation.set(slopePitch,0,lean))
      }
      for(let i=0;i<model.axles.length;i++){
        const [x,y,z,w]=model.axles[i]
        place.position.set(x,y,z)
        place.scale.set(w,y,y)
        place.rotation.set((x<0?-1:1)*(z>0?spin:rearSpin),(x<0?PI:0)+(z>0?steering:0),0,'YXZ')
        if(suspended){
          const p=place.position.applyQuaternion(grade)
          if(bike)p.y+=w*.4*abs(Math.sin(lean-slopeLean))
          if(ramp){
            const worldZ=v.z+p.z*Math.cos(heading)-p.x*Math.sin(heading)
            const projected=bridgeHeight(v.z)+Math.tan(slopePitch)*-Math.cos(heading)*(worldZ-v.z)
            const cross=Math.tan(slopeLean)*-Math.sin(heading)/Math.cos(slopePitch)*(worldZ-v.z)
            p.y+=bridgeHeight(worldZ)-projected-cross
          }
          p.applyQuaternion(inverse)
          place.quaternion.premultiply(grade).premultiply(inverse)
        }
        place.updateMatrix()
        wheels.setMatrixAt(i,place.matrix)
      }
      wheels.instanceMatrix.needsUpdate = true
      lastPitch=pitch;lastLean=lean
    }
    body.material = ratio <= 0 ? scorch : v.braking>.1 ? brakingPaint(metal) : metal
    if (glass) {
      let open = false
      for (const [i,door] of doors.entries()) {
        const remaining=i?v.door1:v.door0
        if(remaining!==undefined){
          if(door.last!==remaining){
            door.last=remaining
            door.opened=time+remaining-.49
          }
        }else{
          // Scripted demonstrations can still provide just an entering seat.
          const occupant=v.seats?.[i]??null
          if(door.occupant!==undefined&&door.occupant!==occupant)door.opened=time
          if(v.seats)door.occupant=occupant
          if(enterSeat===i)door.opened=time-.32
        }
        door.hinge.rotation.y=v.roll||ratio<=0?0:doorAngle(.49-(time-door.opened),i)
        if(door.hinge.rotation.y)open=true
      }
      for (const {hinge} of doors) hinge.visible = open
      body.geometry = open ? shape.frame : shape.closedFrame
      windows.update(v.broken||0,open)
      fragments.update(time)
    }
    if (bike) body.geometry = shape.closedFrame
    wash.visible = ratio > 0 && !v.roll && !!v.seats?.[0] && distance < 42
    bar.visible = ratio > 0 && kind === 'patrol' && !!v.siren
    if (bar.visible) bar.position.set(Math.sin(time*21)>0 ? .36 : -.36,2,-.108)
    mist.visible = ratio < .36 && distance < 52
    if (mist.visible) {
      const t = (time*1.3 + variant*.127)%1
      mist.position.set(.1*Math.sin(time*7), (bike ? .57 : .87) + t*1.44, bike ? -.82 : 1.73)
      mist.scale.setScalar((1+t)*(bike ? .49 : 1))
    }
  }
  group.userData.dispose = () => {deformation.dispose();wheels.dispose();windows?.dispose();fragments?.dispose()}
  group.userData.update({speed:0,hp:vehicleStats[kind].hp},0,0,0)
  return group
}
