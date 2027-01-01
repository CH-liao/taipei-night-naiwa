import {roadFinish,paintU,paintV} from './coach.js'
import {coachForm} from './coach-form.js'
import {equipAccess} from './boarding-hatches.js'
import {wreckShell} from './wreck.js'
import * as T from 'three'
import { steeringAngle } from './driving.js'
import {validKit} from './sport-package.js'
import { roadSpecs as vehicleStats, craftSpecs as craftStats, seatPose, carShell, vehiclePose, vehiclePerformance, doorAngle } from './rules.js'
import { parked, bridgeHeight, flyoverX, ground } from './map.js'
import { wheelHeight, tyreRadius } from './roadside.js'
import { parts, paintColumn, section, finish, brakingPaint, wheel, glassMaterial, enamel, carbon as trim, chrome as alloy, red, amber, ice } from './coach.js'
import { bodywork } from './bodywork.js'
import { buildCraft, makeCraft } from './craft.js'
import { newRoad } from './utility-data.js'
import { buildUtility, makeUtility } from './utility-models.js'
import { racers } from './racing-data.js'
import { buildPrototype } from './sport-prototypes.js'
import { instruments } from './sport-instruments.js'
import { impactFinish, engineEffects } from './sport-wear.js'
import { sportPalette, sportColours, sportFinish, sportGlass, touringTrim, trimDamage } from './sport-custom.js'
export {makeBolt} from './craft.js'

const white=0xc9ced9
const paint=[0x0db79c,0xff5334,0xffae13,0x646eed,0xeee6da,0xb11b4b,0x4083eb,0xb66de5,0xa9dc28]
const signature={sedan:0x728dbe,suv:0x183826,sport:0xd85406,apex:0x6418b9,gt:0x003d33,
  rally:0x0f36ae,nova:0xf5f7ff,viper:0xa40b1b,bike:0x66b9b1,gt1:0x171823,f1:0xe5122d}
const cache=new Map()
let stealthTint,sportTint,hiveTint
function canopyMaterial(kind){
  if(kind==='hive'){
    if(!hiveTint){
      hiveTint=glassMaterial.clone()
      hiveTint.color.setHex(0x452576)
      hiveTint.opacity=.58
    }
    return hiveTint
  }
  if(kind==='fang'||vehicleStats[kind]?.performance&&kind!=='rally'&&!newRoad[kind]){
    if(!sportTint){
      sportTint=glassMaterial.clone()
      sportTint.color.setHex(0x172339)
      sportTint.opacity=.565
      sportTint.reflectivity=.51
      sportTint.forceSinglePass=true
    }
    return sportTint
  }
  if(kind!=='stealth'&&kind!=='mirage')return glassMaterial
  if(!stealthTint){
    stealthTint=glassMaterial.clone()
    stealthTint.color.setHex(0x9d5126)
    stealthTint.opacity=.53
    stealthTint.forceSinglePass=true
  }
  return stealthTint
}
const box=new T.BoxGeometry()
const drum=new T.CylinderGeometry(.5,.5,1,16)
const mudguard=new T.TorusGeometry(.248,.037,6,12,Math.PI)
const sides=[-1,1]
const {PI,abs,cos,sin}=Math
const Y=PI/2
const shard=new T.TetrahedronGeometry(1)
const shardTint=new T.MeshPhongMaterial({
  color:0xbcefff,emissive:0x5188a9,specular:0xffffff,shininess:92,
  transparent:true,opacity:.81,depthWrite:false
})

// Retain the single closed-glass draw after damage. Only a broken car gets
// a private glass mesh with compacted indices, leaving the cached model intact.
function updateGlass(model,panes,glass,doors){
  let local,mask=-1,articulated
  const update=(broken,open,rear=false)=>{
    const state=rear?2:open?1:0
    if(mask===broken&&articulated===state)return
    mask=broken;articulated=state
    for(const door of doors)door.hinge.children[1].visible=!(broken&(1<<door.paneIndex))
    if(rear)broken|=(1<<2)|(1<<4)
    if(!broken){
      local?.dispose();local=null
      glass.geometry=open?model.windows:model.closedGlass
      glass.visible=true
      return
    }
    local??=model.closedGlass.clone()
    const source=model.closedGlass.index.array
    let start=0,count=0
    for(let i=0;i<(open?Math.min(6,panes.length):panes.length);i++){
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
function shards(group,{panes,hingeX=0,doorStart=0,doorEnd=0,cabPanels}){
  const pieces=[],place=new T.Object3D(),point=new T.Vector3()
  let mesh,previous,vehicle
  function shatter(e,economy=false){
    const pane=panes[e.pane]
    if(!pane)return
    if(!mesh){
      mesh=new T.InstancedMesh(shard,shardTint,96)
      mesh.name='glassDebris'
      mesh.frustumCulled=false
      mesh.matrixAutoUpdate=false
      mesh.count=0
      group.add(mesh)
    }
    const {points,indices,box}=pane
    const cab=cabPanels?.[e.pane-1]
    const axisX=cab?.x??(e.pane===6||e.pane===2?-hingeX:hingeX)
    const axisZ=cab?.z??(e.pane===2||e.pane===4?doorStart:doorEnd)
    const cYaw=Math.cos(e.angle||0),sYaw=Math.sin(e.angle||0)
    const span=Math.hypot(box.w,box.d,box.h)
    const count=economy?8:Math.min(32,10+Math.round(7*span))
    const at=Number.isFinite(e.x+e.y+e.z)
    const floor=Math.min(group.position.y,ground(group.position.x,group.position.z,group.position.y))
    const yaw=vehicle?.yaw||0,speed=vehicle?.speed||0,side=vehicle?.lateral||0
    const vx=speed*sin(yaw)+side*cos(yaw),vz=speed*cos(yaw)-side*sin(yaw),vy=vehicle?.vy||0
    for(let i=0;i<count&&pieces.length<mesh.instanceMatrix.count;i++){
      const j=Math.floor((i+.5)*indices.length/(3*count))*3
      const a=points[indices[j]],b=points[indices[j+1]],c=points[indices[j+2]]
      const phase=i*2.39996+e.pane*.79
      const u=.32+.25*sin(phase),v=.21+.17*cos(phase*2)
      const location=k=>a[k]*u+b[k]*v+c[k]*(1-u-v)
      const impulse=1.7+1.4*sin(phase*3)
      const x=location(0)-axisX,z=location(2)-axisZ
      point.set(axisX+x*cYaw+z*sYaw,location(1),axisZ+z*cYaw-x*sYaw)
        .applyQuaternion(group.quaternion).add(group.position)
      // A tight burst at the impact and larger pieces from across the pane.
      if(at&&i%3===0&&point.distanceToSquared(e)<span*span)point.lerp(e,.93)
      pieces.push({x:point.x,y:point.y,z:point.z,phase,born:previous,floor,
        dx:e.dx*impulse+sin(phase)*1.76,dy:e.dy*impulse+.49+cos(phase*2)*1.84,
        dz:e.dz*impulse+cos(phase)*1.76,vx,vy,vz,
        size:(.028+.038*(i%4)/3)*Math.min(1,.36+.51*span)})
    }
  }
  function update(time,car){
    previous=time
    vehicle=car
    if(!mesh||!pieces.length)return
    // Keep a single draw per damaged car, but let fragments fall independently
    // after a turn or roll. Air drag rapidly bleeds off the inherited velocity.
    mesh.matrix.compose(group.position,group.quaternion,group.scale).invert()
    mesh.matrixWorldNeedsUpdate=true
    let n=0
    for(let i=0;i<pieces.length;i++){
      const p=pieces[i]
      p.born??=time
      const age=Math.max(0,time-p.born)
      const drift=.19*(1-Math.exp(-age/.19))
      const y=p.y+p.vy*drift+p.dy*age-4.905*age*age
      if(age>.72||y<p.floor+.017)continue
      const size=p.size*(1-T.MathUtils.smoothstep(age,.41,.72))
      place.position.set(p.x+p.vx*drift+p.dx*age,y,p.z+p.vz*drift+p.dz*age)
      place.rotation.set(p.phase+age*17,age*11-p.phase*.7,age*8)
      place.scale.set(size*(.73+.22*cos(p.phase)),size*1.5,size*.065)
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
  const color=enamel,axles=[],body=parts(),{add,stamp,skin,rail}=body,mirrors=[]
  const oval=f=>Array.from({length:17},(_,i)=>f(Math.cos(PI*i/8),Math.sin(PI*i/8)))
  axles.push([0,.267,.78,.133],[0,.267,-.78,.133])
  add(trim, 0,.22,.045, .46,.12,1.14)
  skin(white,[[-.949,.463,.146,.124],[-.818,.518,.214,.154],[-.61,.507,.251,.194],
    [-.28,.481,.262,.188],[-.056,.463,.232,.191],[.219,.475,.192,.176],[.386,.422,.158,.169]]
    .map(([z,y,w,h])=>oval((a,b)=>[w*a,y+h*b,z])))
  const seat=[[-.836,.668,.106],[-.734,.693,.214],[-.578,.684,.233],[-.392,.674,.226],
    [-.188,.659,.22],[.137,.655,.207],[.314,.657,.179],[.433,.61,.08]]
  skin(trim,seat.map(([z,y,w])=>oval((a,b)=>[w*a,y+.097*b,z])))
  skin(white,[[.164,.461,.132,.064],[.262,.537,.211,.112],[.54,.627,.25,.152],
    [.799,.717,.262,.119],[.902,.727,.217,.096],[.968,.742,.113,.053]]
    .map(([y,z,w,h])=>oval((a,b)=>[w*a,y,z+h*b])))
  const nacelle=([y,w,h,z])=>oval((a,b)=>[w*a,y+b*h*.25,z+b*h])
  skin(trim,[[.914,.154,.095,.747],[.957,.214,.123,.753],[1.022,.256,.154,.769]].map(nacelle))
  skin(white,[[1.022,.256,.154,.769],[1.073,.263,.165,.761],[1.114,.223,.14,.742],[1.125,.173,.124,.724]].map(nacelle))
  skin(alloy,[[1.019,.258,.156,.769],[1.033,.259,.158,.767]].map(nacelle))
  stamp(drum,alloy,0,.905,.825,.053,.012,.079,Y-.45)
  stamp(drum,trim,0,.905,.831,.031,.014,.049,Y-.45)
  stamp(mudguard, color, 0,.267,.78, 1,1,2.54,0,Y)
  // Wide inset shield lamp on the fairing, not on the handlebar.
  const visor=(w,d)=>[[-.156,.052],[-.137,-.04],[-.114,-.056],[.114,-.056],[.137,-.04],[.156,.052],[-.156,.052]]
    .map(([x,y])=>[x*w,.733+y*w,.839+.196*y+d])
  skin(alloy,[visor(1.219,-.057),visor(1.108,.014),visor(1,.018)])
  skin(trim,[visor(1,.018),visor(.858,.021)])
  skin(ice,[visor(.858,.022),visor(.721,.027)])
  body.face(trim,visor(.72,.021).slice(0,-1))
  for(const s of sides)stamp(drum,ice,.056*s,.736,.867,.048,.017,.048,Y)
  stamp(drum,trim,0,1.151,.759,.293,.122,.197,-.713)
  stamp(drum,alloy,0,1.199,.718,.276,.014,.178,-.713)
  stamp(drum,0x1c363d,0,1.207,.709,.252,.013,.158,-.713)
  for(let i=0;i<6;i++)add(0x485168,0,.252,.186+i*.04,.39,.014,.018)
  add(alloy, 0,1.14,driver.z+.5, .69,.052,.055)
  for (const side of sides) {
    rail(alloy,[side*.135,.76,.861],[side*.221,.806,.79],.018,.014)
    rail(amber,[side*.157,.776,.846],[side*.217,.804,.793],.008,.013)
    skin(trim,[[.22,.42,.139],[.255,.373,.221],[.271,.29,.246],[.273,.17,.239],[.266,-.038,.227]]
      .map(([x,z,y])=>[[side*x,y+.038,z],[side*(x+.009),y+.011,z],[side*(x-.069),y-.034,z]]))
    skin(color,[[-.894,.354,.179],[-.62,.32,.245],[-.218,.24,.26],[.204,.195,.243],[.439,.215,.174]]
      .map(([z,y,u])=>[[side*u,y+.052,z],[side*(u+.009),y,z],[side*(u-.01),y-.069,z],[side*(u-.097),y-.097,z]]))
    skin(0x657188,seat.map(([z,y,w])=>[[side*(w+.001),y,z],[side*(w+.001),y+.008,z]]))
    rail(alloy,[side*.211,.561,-.648],[side*.184,.744,-.831],.028)
    rail(alloy,[side*.184,.744,-.831],[side*.108,.728,-.961],.027)
    const spring=Array.from({length:89},(_,i)=>{
      const k=i/88,a=k*PI*14
      const x=side*(.158+.038*cos(a)),z=-.78+.221*k+.024*sin(a),h=.282+.202*k-.023*sin(a)
      return [[x,h+.008,z],[x+.009,h,z],[x,h-.008,z],[x-.009,h,z],[x,h+.008,z]]
    })
    skin(alloy,spring)
    stamp(drum,0x535f6d,side*.063,.267,.78,.252,.021,.252,0,0,Y)
    for(let i=0;i<12;i++)add(trim,side*.075,.267+.1*cos(i*PI/6),.78+.1*sin(i*PI/6),.004,.013,.013)
    add(0xe3ac37,side*.076,.306,.681,.055,.084,.042,-.11)
    rail(alloy,[side*.174,.705,.801],[side*.126,.437,.745],.017,.023)
    rail(trim,[side*.227,.368,-.713],[side*.25,.312,-.13],.053,.087)
    rail(alloy,[side*.249,.393,-.723],[side*.267,.331,-.17],.024,.021)
    rail(alloy,[side*.119,.277,-.781],[side*.121,.495,-.495],.047,.04)
    add(trim, side*.279,1.14,driver.z+.5, .18,.078,.079)
    stamp(drum,alloy,side*.341,1.14,driver.z+.5,.081,.021,.081,0,0,Y)
    add(alloy,side*.114,.46,.743, .051,.45,.06,-.2)
    add(trim,side*.108,.283,-.662, .044,.06,.36)
    const start=body.count()
    add(trim,side*.251,1.235,.8,.018,.247,.021,0,0,-.65*side)
    stamp(drum,alloy,side*.334,1.329,.8,.153,.043,.145,Y)
    const lens=body.count()
    stamp(drum,0x8796a4,side*.334,1.329,.775,.136,.014,.128,Y)
    mirrors.push({side,start,lens,end:body.count(),pivot:[side*.176,1.137,.8]})
    add(trim,side*.267,.31,.511,.173,.055,.325)
    rail(color,[side*.255,.186,.315],[side*.272,.294,.564],.081,.052)
    for(let j=0;j<5;j++)add(0x516376,side*.283,.34,.403+j*.048,.113,.008,.018)
  }
  rail(alloy,[-.108,.728,-.961],[.108,.728,-.961],.031)
  stamp(drum,trim,.186,.228,-.61,.108,.568,.108,Y+.134)
  stamp(drum,alloy,.186,.232,-.678,.116,.309,.116,Y+.134)
  stamp(drum,trim,.186,.269,-.903,.088,.032,.088,Y+.134)
  stamp(drum,alloy,-.173,.258,-.672,.147,.393,.145,Y+.084)
  add(trim,0,.443,-.936,.318,.153,.084,.153)
  body.add(red,0,.51,-.949,.35,.074,.028)
  add(white,0,.381,-.98,.237,.14,.04,.22)

  coachForm(body,"bike")
  return {closedFrame:body.finishMesh(true),axles,doors:[],rim:'bike',mirrors}
}

import {isTitan,buildTitan,makeTitan} from './titans.js'
// Only cached stock parts share topology. Broken panes and deformed panels
// use private clones, so their draw ranges and writable indices stay independent.
const topology=new Map()
function shareIndex(g){
  const index=g?.index
  if(!index)return
  const a=index.array,key=a.BYTES_PER_ELEMENT+':'+a.length
  let group=topology.get(key)
  if(!group)topology.set(key,group=[])
  for(const original of group){
    if(original===index)return
    const b=original.array
    let i=0
    while(i<a.length&&a[i]===b[i])i++
    if(i===a.length){g.setIndex(original);return}
  }
  group.push(index)
}
export function signalEffect(){
  const lamp=new T.InstancedMesh(box,ledMaterial,1)
  lamp.setColorAt(0,new T.Color())
  return lamp
}
export function glassEffect(){
  return new T.InstancedMesh(shard,shardTint,1)
}
export function warmCar(kind){
  if(!cache.has(kind)){
    const model=isTitan(kind)?buildTitan(kind):newRoad[kind]?buildUtility(kind):craftStats[kind]?buildCraft(kind):
      racers[kind]?buildPrototype(kind):kind==='bike'?scooter():bodywork(kind)
    if(model.rim)shareIndex(wheel(model.rim,kind))
    if(model.closedGlass){
      const original=model.closedGlass.index
      shareIndex(model.closedGlass)
      const shared=model.closedGlass.index
      if(shared!==original){
        if(model.windows?.index===original)model.windows.setIndex(shared)
        for(const door of model.doors??[])if(door.pane?.index===original)door.pane.setIndex(shared)
      }
    }
    for(const piece of model.moving??[])shareIndex(piece.geometry)
    cache.set(kind,model)
  }
  return cache.get(kind)
}

const scorch = new T.MeshLambertMaterial({color:0x2b2531})
const fumes = new T.MeshBasicMaterial({color:0x292737,transparent:true,vertexColors:true,
  depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
// Crossed, feathered wisps share one draw and one immutable buffer. Keep
// the first wisp at the damage site as the rest of the plume expands.
const puff = (() => {
  const geo=new T.BufferGeometry(),positions=[],rgba=[],indices=[]
  for(const [x,y,z,r,alpha] of [[0,.04,0,.19,.63],[.062,.23,-.049,.265,.54],
    [-.085,.47,-.072,.318,.48],[.126,.636,.024,.263,.3],[-.037,.823,.124,.368,.22]]){
    for(let k=0;k<3;k++){
      const a=y+k*PI/3,base=positions.length/3
      positions.push(x,y,z)
      rgba.push(255,255,255,Math.round(alpha*255))
      for(let j=0;j<10;j++){
        const b=2*PI*j/10,h=r*cos(b)
        positions.push(x+h*cos(a),y+r*sin(b),z+h*sin(a))
        rgba.push(255,255,255,0)
        indices.push(base,base+j+1,base+(j+1)%10+1)
      }
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Uint8BufferAttribute(rgba,4,true))
  geo.setIndex(indices)
  return geo
})()
const flash = new T.MeshBasicMaterial({color:0xfff6dd})
const glare = new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending})
const farGlare=glare.clone()
farGlare.color.setRGB(1.35,1.52,1.9)
const beam = new T.PlaneGeometry(1,1,12,6)
const lightColours=[]
for(let row=0;row<=6;row++)for(let column=0;column<=12;column++){
  const depth=row/6,spread=(column-6)/(1.85+4.15*depth)
  const band=Math.max(0,1-spread*spread)
  const strength=band*band*(1-depth)**1.2*(row===0?.12:.57)
  lightColours.push(.58,.76,1,strength)
}
beam.setAttribute('color',new T.Float32BufferAttribute(lightColours,4))

// Keep the emissive palette shared per paint. Turning the headlamps off
// doesn't disable brake lamps or tint other cars using the same material.
const unlit=new WeakMap()
function dimLamps(source){
  if(!unlit.has(source)){
    const clone=source.clone(),map=source.emissiveMap.clone()
    const image=source.emissiveMap.image,data=image.data.slice()
    for(let i=5;i<=7;i++)data.fill(0,i*4,i*4+3)
    map.source=new T.TextureSource({...image,data})
    map.needsUpdate=true
    clone.emissiveMap=map
    unlit.set(source,clone)
  }
  return unlit.get(source)
}
const ledMaterial=new T.MeshBasicMaterial({toneMapped:false})
const amberLight=new T.Color(0xffb120),reverseLight=new T.Color(0xf3fcff)
const brakeLight=new T.Color(0xff1828),sparkLight=new T.Color(0xffde8b)

function accessories(group,kind,shell){
  const bike=kind==='bike',depth=vehicleStats[kind].d/2
  const fy=bike?.784:shell.prototype?.281:shell.at(shell.nose).h-.078
  const ry=bike?.51:shell.prototype?kind==='gt1'?.511:.316:shell.at(shell.back).h-.156
  const fx=bike?.173:shell.prototype?.751:shell.at(shell.nose).u*.836
  const rx=bike?.133:shell.prototype?kind==='gt1'?.692:.067:shell.at(shell.back).u*.79
  const pose=new T.Object3D()
  let lamps,count=0
  function emit(x,y,z,w,h,d,color,t=0){
    if(!lamps){
      lamps=new T.InstancedMesh(box,ledMaterial,24)
      lamps.name='vehicleSignals'
      lamps.frustumCulled=false
      group.add(lamps)
    }
    pose.position.set(x,y,z)
    pose.rotation.set(t,0,t*.7)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    lamps.setMatrixAt(count,pose.matrix)
    lamps.setColorAt(count++,color)
  }
  function update(v,time,distance){
    count=0
    const power=v.ignition!==false
    if(v.hp>0&&!v.sinking&&distance<86){
      const phase=time%.78<.39
      for(const side of sides){
        const bit=side<0?1:2,signal=phase&&(v.blink&bit)
        if(signal&&!(v.lightsBroken&bit))
          emit(fx*side,fy,bike?.836:depth-.002,bike?.048:.154,bike?.125:.048,.026,amberLight)
        if(v.lightsBroken&(bit<<2))continue
        const z=bike?-.975:-depth-.007
        if(signal)emit(rx*side,ry+.026,z,bike?.076:.178,.073,.027,amberLight)
        if(power&&v.speed<-.25)emit(rx*.575*side,ry-.064,z,bike?.059:.14,.046,.027,reverseLight)
        if(power&&v.braking>.1)emit(rx*.73*side,ry+.016,z,bike?.1:.226,.069,.036,brakeLight)
      }
      if(v.service>0&&distance<36){
        const center=bike?-.51:depth-.49
        for(let i=0;i<15;i++){
          const age=(i*.614+1.25-v.service)%.43,a=i*2.4
          emit((bike?.19:.55)*Math.sin(v.service*4)+Math.sin(a)*age,
            fy+.21+age*(1.93+.75*Math.cos(a*7))-age*age*6.6,
            center+Math.cos(a)*age,.012,.079-.128*age,.012,i%2?amberLight:sparkLight,a+.6*age)
        }
      }
    }
    if(lamps){
      lamps.visible=count>0
      lamps.count=count
      if(count)lamps.instanceMatrix.needsUpdate=lamps.instanceColor.needsUpdate=true
    }
  }
  return {update,dispose:()=>lamps?.dispose()}
}

// Keep the shared intact mesh until the first impact. Doors and the closed
// frame share one private vertex stream so a dent moves with its door.
function coachDamage(group,model,doors,kind,shell){
  const {w,d,belt}=vehicleStats[kind]
  const wear=impactFinish(group,model,doors,kind)
  let local,signature=-1,colours=0
  const dispose=()=>{
    if(!local)return
    wear.dispose()
    local.closedFrame.dispose()
    local.frame?.dispose()
    local.rearFrame?.dispose()
    for(const [i,door] of doors.entries()){
      door.hinge.children[0].geometry.dispose()
      door.hinge.children[0].geometry=door.data.panel
    }
    local=null
  }
  const update=(damage={},lights=0,palette=0)=>{
    const key=lights*16777216+(Math.round(damage.front*32)||0)+(Math.round(damage.rear*32)||0)*64+
      (Math.round(damage.left*32)||0)*4096+(Math.round(damage.right*32)||0)*262144
    if(key===signature&&palette===colours)return local??model
    signature=key;colours=palette
    if(!key&&!palette){dispose();return model}
    if(!local){
      const closedFrame=model.closedFrame.clone()
      const uv=closedFrame.attributes.uv
      if(uv.itemSize===1)closedFrame.setAttribute('uv',new T.BufferAttribute(new Uint8Array(uv.count*2),2,true))
      local={closedFrame,frame:model.frame&&section(closedFrame,0,model.frame.drawRange.count)}
      if(model.rearFrame)local.rearFrame=section(closedFrame,0,model.rearFrame.drawRange.count)
      for(const [i,door] of doors.entries()){
        const {start,end}=door.data
        door.hinge.children[0].geometry=section(closedFrame,start,end)
      }
    }
    const src=model.closedFrame.attributes,dst=local.closedFrame.attributes
    const base=src.position.array,rgb=src.color.array,out=dst.position.array,color=dst.color.array
    for(let i=0;i<base.length;i+=3){
      const x=base[i],y=base[i+1],z=base[i+2]
      const a=T.MathUtils.smoothstep(abs(z)/d,.29,.5)*((z>0?damage.front:damage.rear)||0)
      const b=T.MathUtils.smoothstep(abs(x)/w,.33,.5)*((x<0?damage.left:damage.right)||0)
      const h=1-T.MathUtils.smoothstep(y,belt-.11,belt+.04)
      const depth=Math.max(a,b)*h,crease=Math.sin(19*x+12*z+7*y)
      out[i]=x-Math.sign(x)*b*h*(.079+.023*crease+.092*b*b)
      out[i+1]=y+depth*(.032+.047*crease+.073*a*a)
      out[i+2]=z-Math.sign(z)*a*h*(.156+.038*crease+.175*a*a)
      if(a>.58&&y<belt-.08){
        // A torn lower valance sags at the outer fasteners while the
        // leading edge of the bonnet buckles upwards.
        const fold=(a-.58)*2.3
        if(y<.39)out[i+1]-=Math.min(.135,Math.max(0,y-.054))*fold*(.62+.38*Math.sin(4*x))
        else if(z>0)out[i+1]+=.13*fold*T.MathUtils.smoothstep(y,.4,belt)
      }
      if(kind!=='bike'&&kind!=='f1'&&kind!=='gt1'&&(z>0?damage.front:damage.rear)>.86&&y<.44&&abs(z)>.442*d){
        // Pull the exposed bumper skin back to the torn mounting rail.
        out[i+2]=Math.sign(z)*(.377*d+.018*crease)
        out[i+1]=.37+.019*crease
      }
      const uv=i/3*2,slot=paintU(src.uv,i/3)
      const broken=slot>=paintColumn(5) && abs(z)>.3*d && (lights & ((x<0?1:2)<<(z<0?2:0)))
      dst.uv.array[uv]=broken?paintColumn(2):slot
      dst.uv.array[uv+1]=paintV(src.uv,i/3)
      const shade=1-depth*(.61+.24*crease)
      // Keep the original paint slot on all corners of a dent. Primer
      // is exposed only in the score ribbons cut through this surface.
      for(let j=i;j<i+3;j++)color[j]=broken?9:rgb[j]*shade
    }
    if(palette)sportColours(model.closedFrame,local.closedFrame,palette,shell,vehicleStats[kind])
    wear.update(dst,damage)
    dst.position.needsUpdate=dst.color.needsUpdate=dst.uv.needsUpdate=true
    return local
  }
  return {update,pose:wear.pose,dispose}
}

export function makeCar(kind, variant=0) {
  const model = warmCar(kind)
  if(isTitan(kind)||craftStats[kind]||newRoad[kind]){
    const group=isTitan(kind)?makeTitan(kind,model):newRoad[kind]?makeUtility(kind,variant,model):makeCraft(kind,variant,model)
    if(model.closedGlass){
      const glass=new T.Mesh(model.closedGlass,canopyMaterial(kind))
      glass.name='glass'
      group.add(glass)
      const windows=updateGlass(model,model.panes,glass,[])
      const fragments=shards(group,model)
      const {update,dispose}=group.userData
      group.userData.shatter=fragments.shatter
      group.userData.update=(v,time,dt,distance,seat,serverTime)=>{
        update(v,time,dt,distance,seat,serverTime)
        if(isTitan(kind))glass.material=sportGlass(canopyMaterial(kind),v.kit)
        windows.update((v.broken||0)|(group.userData.openPanes||0),false)
        fragments.update(time,v)
      }
      group.userData.dispose=()=>{windows.dispose();fragments.dispose();dispose()}
    }
    return equipAccess(group,kind)
  }
  const group = new T.Group()
  const bike = kind === 'bike'
  const home=parked[variant]
  const showcase=!variant||(home?.kind===kind&&kind!=='bike'&&
    (parked.findIndex(p=>p.kind===kind)===variant||home.x>0&&home.x<41&&abs(home.z)<6))
  const tint = kind==='patrol'?0x102348:kind==='taxi'?0xf2a608:
    showcase||vehicleStats[kind].performance||bike||kind==='suv'?signature[kind]:paint[Math.abs(variant|0)%paint.length]
  let metal = roadFinish(tint)
  const body = new T.Mesh(model.closedFrame,metal)
  const wheels = new T.InstancedMesh(wheel(model.rim,kind),roadFinish(0xffffff),model.axles.length)
  const mist = new T.Mesh(puff,fumes)
  mist.name='engineSmoke'
  const wash = new T.Mesh(beam,glare)
  wash.name='headlightPool'
  wash.rotation.x = -Y
  wash.position.set(0,.018,vehicleStats[kind].d/2+1.85)
  wash.scale.set(bike ? 2.1 : 3.7,4.25,1)
  const bar = new T.Mesh(box,flash)
  bar.scale.set(.476,.081,.337)
  const place = new T.Object3D()
  const wreck=wreckShell(body,kind)
  body.name='coachwork';wheels.name='wheels'
  group.add(body,wheels,mist,wash,bar)
  const glass = model.closedGlass && new T.Mesh(model.closedGlass,canopyMaterial(kind))
  if (glass) {glass.name='glass';group.add(glass)}
  const doors = model.doors.concat(model.rearDoors||[]).map((data,i) => {
    const {hingeX,hingeZ,panel,pane,paneIndex=6+i}=data
    const hinge = new T.Group()
    hinge.name = 'door' + i
    hinge.position.set(hingeX,0,hingeZ)
    hinge.add(new T.Mesh(panel,metal),new T.Mesh(pane,glass.material))
    for (const part of hinge.children) part.position.copy(hinge.position).negate()
    group.add(hinge)
    return {hinge,data,paneIndex,opened:-Infinity}
  })
  const shell=model.prototype?model:glass&&carShell(kind)
  const kitAvailable=vehicleStats[kind].performance&&!model.prototype
  let style=0,kit=0,palette=0,wing,trimPanel
  function dress(code,next){
    if(style===code&&kit===next)return
    style=code
    const coat=[tint,0xae1636,0x047369,0xfbefe4,0xff963a,0x333f63][code%6]
    metal=sportFinish(roadFinish(coat),next)
    palette=sportPalette(next,coat)
    if(glass)glass.material=sportGlass(canopyMaterial(kind),next)
    for(const {hinge} of doors){
      hinge.children[0].material=metal
      hinge.children[1].material=glass.material
    }
    if((kit^next)&96){
      if(trimPanel){group.remove(trimPanel);trimPanel.geometry.dispose();trimPanel=null}
      if(next&96){
        trimPanel=new T.Mesh(touringTrim(shell,next),metal)
        trimPanel.name='touringTrim'
        group.add(trimPanel)
      }
    }
    kit=next
    wheels.geometry=wheel([model.rim,'mesh','turbine','rally'][Math.floor(code/6)%4],kind)
    if(code>=24&&!wing&&!model.prototype){
      const {w,d}=vehicleStats[kind],z=-d*.424,y=kind==='rally'?1.24:1.08
      const spoiler=parts()
      spoiler.add(trim,0,y,z,w*.86,.045,.25,-.1)
      for(const side of [-1,1]){
        spoiler.add(trim,side*w*.23,y-.24,z+.03,.036,.47,.099,-.22)
        spoiler.add(enamel,side*w*.43,y,z,.03,.16,.285)
      }
      wing=new T.Mesh(spoiler.finishMesh(),metal)
      wing.name='touringWing'
      group.add(wing)
    }
    if(wing){wing.visible=code>=24;wing.material=metal}
  }
  const cockpit=instruments(group,kind,model,shell)
  const signals=accessories(group,kind,shell)
  const deformation=coachDamage(group,model,doors,kind,shell)
  const thermal=engineEffects(group,model,kind,shell,wheels)
  const windows=glass&&updateGlass(model,shell.panes,glass,doors)
  const fragments=glass&&shards(group,shell)
  if(fragments)group.userData.shatter=fragments.shatter
  const inverse=new T.Quaternion(),grade=new T.Quaternion(),orientation=new T.Euler(0,0,0,'YXZ')
  let heading, steering=0,lastPitch,lastLean,lastSpring=0,lastPressure=0,lastLight
  const spin=new Float64Array(model.axles.length)
  let baseBodyMat
  group.userData.update = (v,time,dt,distance,enterSeat=-1,serverTime=time) => {
    dress(v.style||0,kitAvailable?v.kit&511:v.kit&&validKit(v.kit,kind)?v.kit&131:0)
    const speed = v.speed || 0
    const ratio = v.hp / vehicleStats[kind].hp
    const {pitch,lean,slopePitch,slopeLean}=vehiclePose(v.kind?v:{...v,kind})
    group.rotation.order='YXZ'
    group.rotation.x=pitch
    group.rotation.z=lean
    const turn = (v.yaw||0) - (heading??v.yaw??0)
    heading = v.yaw
    const shape=deformation.update(v.damage,v.lightsBroken,palette)
    const turnRate=v.mod||shape!==model?vehiclePerformance(v.kind?v:{...v,kind}).turn:vehicleStats[kind].turn
    const target=Number.isFinite(v.steer)?steeringAngle(kind,v.steer,speed,turnRate):
      abs(speed)<.5?0:T.MathUtils.clamp(Math.sin(turn)*1.8/(speed*Math.max(dt,.001)),-.45,.45)
    const spring=v.spring||0,pressure=v.punctures?v.pressure.reduce((a,b)=>a+b,0):0
    const light=v.ignition===false||v.sinking?0:v.beam??1
    const mask=v.lightsBroken&3,lightKey=light*4+mask
    if(speed||steering!==target||pitch!==lastPitch||lean!==lastLean||spring!==lastSpring||pressure!==lastPressure||lastLight!==lightKey){
      steering = T.MathUtils.damp(steering,target,11,dt)
      if(abs(steering-target)<.0001)steering=target
      // Sprung body motion never drives a wheel through the road. Keep the
      // wheel frame aligned with the road grade while allowing scooter lean.
      const suspended=!v.roll&&!v.sinking&&(pitch||lean||spring)
      const ramp=suspended&&abs(v.x-flyoverX)<5.7&&abs(v.y-bridgeHeight(v.z))<.18
      // The projected light stays on the road while the sprung body tilts.
      const reach=light===2?13.8:6.4,offset=mask===1?.61:mask===2?-.61:0
      wash.position.set(offset,.018-spring,vehicleStats[kind].d/2+reach*.5-.16)
      wash.scale.set((bike?2.45:mask?3.3:5.54)*(light===2?1.17:1),reach,1)
      wash.material=light===2?farGlare:glare
      lastLight=lightKey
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
        const radius=tyreRadius(v,i,y)
        const lift=!v.roll&&!v.sinking?
          wheelHeight(v.x+Math.cos(heading)*x+Math.sin(heading)*z,v.z-Math.sin(heading)*x+Math.cos(heading)*z,v.y):0
        place.position.set(x,radius+lift-spring,z)
        place.scale.set(w*(1+.58*(1-radius/y)),radius,radius)
        const omega=v.wheelRates?.[i]??v._?.patches?.[i]?.omega??(speed-(v.spin||0)*x)/radius*(z>0?1:1-(v.slip||0)*(v.braking||0))
        spin[i]=(spin[i]+omega*dt)%(PI*2)
        place.rotation.set((x<0?-1:1)*spin[i],(x<0?PI:0)+(z>0?steering:0),0,'YXZ')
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
      lastPitch=pitch;lastLean=lean;lastSpring=spring;lastPressure=pressure
    }
    const finish=v.braking>.1&&v.ignition!==false?brakingPaint(metal):metal
    const nextBodyMat=ratio <= 0 ? scorch : light?finish:dimLamps(finish)
    if(nextBodyMat!==baseBodyMat){
      body.material=baseBodyMat=nextBodyMat
      if(trimPanel)trimPanel.material=baseBodyMat
    }
    if(trimPanel){
      trimDamage(trimPanel.geometry,v.damage,vehicleStats[kind])
      trimPanel.visible=ratio>0&&distance<72
    }
    if (glass) {
      let open = !!v.destroyed&&doors.length>0,rear=false
      for (const [i,door] of doors.entries()) {
        const remaining=v['door'+i]
        // The simulation can hold the same open angle for several seconds.
        // Extrapolating a legacy 490 ms clip would close it through the player.
        if(remaining===undefined){
          // Scripted demonstrations can still provide just an entering seat.
          const occupant=v.seats?.[i^1]??null
          if(door.occupant!==undefined&&door.occupant!==occupant)door.opened=time
          if(v.seats)door.occupant=occupant
          if(enterSeat===(i^1))door.opened=time-.32
        }
        door.hinge.rotation.y=v.roll||ratio<=0?0:doorAngle(remaining??(.49-(time-door.opened)),i,v)
        if(door.hinge.rotation.y){open=true;if(i>1)rear=true}
      }
      for(let i=0;i<doors.length;i++)doors[i].hinge.visible=!v.destroyed&&(i<2?open:rear)
      body.geometry = rear ? shape.rearFrame : open ? shape.frame : shape.closedFrame
      windows.update(v.broken||0,open,rear)
      fragments.update(time,v)
    }
    if (!glass) body.geometry = shape.closedFrame
    if(shape!==model)deformation.pose(distance)
    thermal.update(v,serverTime,dt,distance)
    cockpit?.update(v,serverTime,dt,distance,baseBodyMat)
    signals.update(v,serverTime,distance)
    wreck.pose(v)
    wash.visible = ratio > 0 && !v.roll && !!light && mask!==3 && !!v.seats?.[0] && distance < 42
    bar.visible = ratio > 0 && kind === 'patrol' && !!v.siren
    if (bar.visible) bar.position.set(Math.sin(time*21)>0 ? .36 : -.36,vehicleStats[kind].roof+.122,-.108)
    const engine=v.damage?.front||0
    mist.visible = !v.destroyed && !v.sinking && (ratio < .36 || engine>.43) && distance < 52
    if (mist.visible) {
      const t=time*3+variant*.127,size=(bike?.57:1)*(.93+.48*engine)
      mist.position.set(.058*sin(t),bike?.46:kind==='f1'?.416:.698,bike?-.82:1.73)
      mist.scale.set(size,size*(1.14+.12*sin(t*1.37)),size)
      mist.rotation.set(-Math.min(.83,abs(speed)*.043),t*.37,.093*cos(t),'XYZ')
    }
  }
  group.userData.dispose = () => {wreck.restore();cockpit?.dispose();signals.dispose();thermal.dispose();wing?.geometry.dispose();trimPanel?.geometry.dispose();deformation.dispose();wheels.dispose();windows?.dispose();fragments?.dispose()}
  group.userData.update({speed:0,hp:vehicleStats[kind].hp},0,0,0)
  return equipAccess(group,kind)
}
