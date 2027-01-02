import {medicalEntrance} from './medical-entrance.js'
import {buildExterior} from './fracture-art.js'
import {swingDuration} from './stance.js'
import {krakenSight} from './kraken-sight.js'
import {isPressVan} from './beiping.js'
import {campaignReady} from './sign-sheet.js'
import {pressVan} from './press-van.js'
import {prepareDecks} from './research-decks.js'
import {decor as deckSites} from './world-regions.js'
import {fieldAim} from './inversion.js'
import {fieldView} from './field-view.js'
import {portalView,portalCaption,launchTransition} from './portal-view.js'
import {runningLights} from './running-lights.js'
import {parkCrowd} from './park-crowd.js'
import {ridePose} from './rides.js'
import {uploadInstances} from './render-buffers.js'
import {visibleContact} from './impact-surface.js'
import {nets,webWrap,payload} from './special-projectiles.js'
import {detonation} from './detonation.js'
import {driverPose,doorRemaining} from './boarding.js'
import {tractorBeams} from './tractor-beam.js'
import {projectileTrails,sizeProjectile,forceLayers} from './projectile-trails.js'
import {reloadDial} from './load-ring.js'
import {waterEffects} from './water-effects.js'
import {WEAPON,isSniper,isGun,isMelee,isLauncher,baseOf,smokeBetween,dispersion,insertedRound,reloadDuration,scopedRifle,scopePower} from './arsenal.js'
import {prepareRadar} from './atlas.js'
import {prepareAirliner} from './airliner-art.js'
import {thermalLens} from './thermal.js'
import {projectileModel} from './weapon-model.js'
import {crewTitles} from './fleet-crew.js'
import {buildFleetTarget} from './fleet-targets.js'
import {faceTravel} from './stance.js'
import {selfView} from './self-view.js'
import {sailCloth} from './harbor-life.js'
import {prepareSectors} from './world-sectors.js'
import {foodSteam} from './city-services.js'
import { supplyView } from './supply-view.js'
import * as T from 'three'
import {firstPersonKit,steeringHands} from './first-person.js'
import {playerTags} from './player-tags.js'
import {rearMirror} from './mirror.js'
import {glideNear,actorRange,loadControl,ultraRatio,qualityName,effectLevel} from './quality.js'
import {assembleCity} from './city.js'
import {buildRoadside} from './props.js'
import {warmSportEffects} from './sport-wear.js'
import {warmUtilityEffects} from './utility-effects.js'
import {makeCar,makeBolt,glassEffect,signalEffect} from './cars.js'
import {makeFrog,frogCostume} from './frog.js'
import {outfit,handle} from './controls.js'
import {warmOxBody} from './ox-body.js'
import {warmOxHead} from './ox-head.js'
import {prepareNap} from './ox-coat.js'
import {isTitan} from './titans.js'
import {voidDistortion} from './void-distortion.js'
import {fieldEffects} from './gravity-field.js'
import {coupleAngle} from './utility-kinematics.js'
import {displayedBore,bomb,magazine,missileMode,fighter,gunOf,isGunner,aimFromSight,stabilizeSight} from './gunnery.js'
import {person,objectModel,warmProtection} from './people.js'
import {previewGuide,throwEffects} from './throwables.js'
import {sound,spatial,footstep} from './sfx.js'
import {impactImpulse,impactOffset} from './impact-feedback.js'
import {shotCue,reaction,swingAge,recoilMotion,recoilBurst,recoilSide,recoilRise,blastPunch} from './feedback.js'
import {ejectsShell,nearMiss,scarNormal,shellStep} from './feedback.js'
import {tracks} from './tracks.js'
import {seatPose,spiderOrigin,vehiclePose,traceWall,roadSpecs as vehicleStats,craftSpecs as craftStats,lockPoint,rollLift,isThrowable,weapons} from './rules.js'
import {deckPose} from './fleet-craft-deck.js'
import {ground,flyoverX,bridgeHeight,parked,water} from './map.js'
import {supportHeight} from './locomotion.js'
import {cameraAnchor,poseTrack,followCamera,aimSight,boardingPlayers} from './camera.js'
import {easePhase} from './boarding-motion.js'
import {displayDrive,visiblePosts} from './driver-prediction.js'
import {combatDistance,riderEye,eyeHeight} from './rules.js'

const {sin,cos,PI,abs,min,max,hypot}=Math
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const texture=document.createElement('canvas')
texture.width=texture.height=64
const pen=texture.getContext('2d'),fade=pen.createRadialGradient(32,32,1,32,32,32)
fade.addColorStop(0,'#ffffffff');fade.addColorStop(.54,'#ffffffbf');fade.addColorStop(1,'#ffffff00')
pen.fillStyle=fade;pen.fillRect(0,0,64,64)
const soft=new T.CanvasTexture(texture),plane=new T.PlaneGeometry()
const materials=[0x10091e,0xffd43b].map((color,i)=>new T.MeshBasicMaterial({color,map:soft,transparent:true,depthWrite:false,opacity:i?.76:.67}))
// A broad underbody penumbra and four contact patches share one texture and draw.
const underbody=document.createElement('canvas')
underbody.width=128;underbody.height=256
const pavement=underbody.getContext('2d')
pavement.filter='blur(11px)'
pavement.fillRect(18,24,92,208)
pavement.filter='blur(3px)'
for(const x of [20,108])for(const y of [57,199])pavement.fillRect(x-6,y-13,12,26)
const chassis=new T.MeshBasicMaterial({color:0x060419,map:new T.CanvasTexture(underbody),transparent:true,depthWrite:false,opacity:.86})
function shadow(width,depth,item){
  const obj=new T.Mesh(plane,width>2?chassis:materials[+item])
  obj.rotation.x=-PI/2
  obj.scale.set(width,depth,1)
  return obj
}
const roles={vendor:'奶蛙攤販',ped:'奶蛙路人',clerk:'便利店員',dealer:'軍需店員',cop:'巡警',swat:'特勤',driver:'駕駛',rider:'騎士',passenger:'乘客'}
const localTitles={director:'研究主管',sonar:'監測員',analyst:'實驗技師',guardPool:'救生員',
  host:'接待員',security:'警衛',conductor:'站務員',guard:'駐衛隊員',campaigner:'競選志工',student:'學生',researcher:'研究員',attendant:'場館工作人員'}
export const label=a=>a?.name?handle(a):localTitles[a?.uniform??a?.job]||crewTitles[a?.uniform??a?.job]||(a?.garageShop?'車行店員':roles[a?.role])||'奶蛙'
const lerpAngle=(a,b,k)=>a+Math.atan2(sin(b-a),cos(b-a))*k

function* lobby(){
  const cast=[]
  function add(role,x,z,yaw,action,variant=cast.length){
    const model=makeFrog(role,variant)
    const actor={x,y:0,z,yaw,action,hp:100,age:0,variant,role,speed:0}
    model.position.set(x,0,z);model.rotation.y=yaw
    model.add(shadow(1.35,1,false));model.children.at(-1).position.y=.026
    cast.push({model,actor})
  }
  add('ped',10.59,-7.92,-.26,'chin')
  add('ped',12.33,-9.07,-.61,'belly')
  yield
  add('clerk',16,-14.5,0,'trade')
  add('cop',8,-12,PI,'walk')
  add('ped',-8,-12,1,'walk')
  const sequences=[['chin','tilt','wave','belly','laugh','idle'],['belly','laugh','point','cheeks','tilt','wave']]
  const group=new T.Group()
  for(const {model} of cast)group.add(model)
  yield
  const car=makeCar('sedan',2)
  yield
  const driver=makeFrog('driver',3)
  group.add(car,driver)
  group.userData.update=(t,dt)=>{
    for(let i=0;i<cast.length;i++){
      const {actor:a,model:m}=cast[i]
      a.age=t
      if(i<2){
        const interval=i===0?3.9:3.2
        a.action=sequences[i][Math.floor(t/interval)%6]
        a.age=t%interval
        a.look=sin(t+i*3)*.2
      }else if(i>2){
        m.position.z=-18+sin(t*.15+i)*9
        m.rotation.y=cos(t*.15+i)>0?0:PI
      }
      m.userData.update(a,t,dt,4)
    }
    const v={kind:'sedan',x:3,z:6-(t*6)%54,yaw:PI,y:0,hp:280,speed:6,seats:['driver']}
    car.position.set(v.x,0,v.z);car.rotation.y=PI
    car.userData.update(v,t,dt,9)
    const pos=seatPose(v,0)
    driver.position.copy(pos);driver.rotation.y=PI
    driver.userData.update({action:'drive',age:t,vehicle:'car',kind:'sedan',seat:0},t,dt,9)
  }
  return group
}

export function createView(canvas,options){
  const steps=assembleView(canvas,options)
  if(!globalThis.tnIntro){
    let step
    do{step=steps.next()}while(!step.done)
    return step.value
  }
  return (async()=>{
    // Keep downloads, world data and menu bindings concurrent with playback.
    // Even a sliced shader build can stall the compositor for a full frame.
    // Media failure, skipping and normal completion all release this gate.
    if(globalThis.tnIntro.active)await globalThis.tnIntro.playbackDone
    await campaignReady
    await new Promise(resolve=>setTimeout(resolve,0))
    // Yield to input, media and paint between CPU construction batches.
    while(true){
      if(globalThis.tnIntro.transitioning){await globalThis.tnIntro.yieldTask();continue}
      const deadline=performance.now()+(globalThis.tnIntro.playing?1.7:5)
      do{
        const step=steps.next()
        if(step.done)return step.value
      }while(performance.now()<deadline)
      // scheduler.yield continuations may repeatedly outrank media events.
      // Put a real task boundary here for the browser's decoder and input.
      await new Promise(resolve=>setTimeout(resolve,0))
    }
  })()
}

function* assembleView(canvas,options){
  yield
  const control=loadControl()
  let pressure=0,economy=false,effects=effectLevel(options.quality)
  const coatReady=prepareNap()
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const gl=renderer.getContext()
  const metrics={gpu:-1,heap:-1}
  // The local benchmark owns its own timer query. In normal play sample
  // at most twice per second, never wait for the GPU or stack queries.
  const timer=()=>options.recordSize?null:gl.getExtension('EXT_disjoint_timer_query_webgl2')
  let ext=timer(),probe=null,nextProbe=0
  function beginProbe(t){
    if(!ext||t<nextProbe)return false
    nextProbe=t+.5
    if(probe){
      const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT)
      if(!disjoint&&!gl.getQueryParameter(probe,gl.QUERY_RESULT_AVAILABLE))return false
      metrics.gpu=disjoint?-1:gl.getQueryParameter(probe,gl.QUERY_RESULT)/1e6
      gl.deleteQuery(probe)
    }
    probe=gl.createQuery()
    if(!probe)return false
    gl.beginQuery(ext.TIME_ELAPSED_EXT,probe)
    return true
  }
  let lastHeap=0,dirty=true,previousDpr=0
  let cssWidth,cssHeight
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.035,330)
  yield
  const animateCity=yield* assembleCity(scene,renderer)
  yield
  globalThis.tnIntro?.stage('正在準備角色和載具…')
  const menu=yield* lobby()
  const world=new T.Group()
  yield
  // Submit the two CPU-backed atlases before the GPU-backed canvases.
  // Reversing this order can block a video frame behind the GPU queue.
  for(const name of ['city-labels','street-frontages']){
    const map=scene.getObjectByName(name)?.material.map
    if(map)renderer.initTexture(map)
    yield
  }
  const surfaces=new Set()
  scene.traverseVisible(o=>{
    const map=o.material?.map
    if(map?.isCanvasTexture&&(map.name.startsWith('airfield-')||o.name==='night-sky'))surfaces.add(map)
  })
  for(const map of surfaces){
    renderer.initTexture(map)
    yield
  }
  // Queue shader compilation while sector labels and facades are built.
  const cityPrograms=renderer.compileAsync(scene,camera).then(()=>null,error=>({error}))
  yield
  const lobbyPrograms=renderer.compileAsync(menu,camera,scene).then(()=>null,error=>({error}))
  yield
  const waterFx=waterEffects(world)
  const boardings=new Map()
  const hands=firstPersonKit(),drivingHands=steeringHands(),mirror=rearMirror(options)
  world.add(drivingHands.root)
  renderer.info.autoReset=false
  let overlay=false,confirmedFlash
  yield
  const updateBays=buildExterior(scene)
  const roadFurniture=buildRoadside(scene),fleetTarget=buildFleetTarget(scene)
  scene.add(world,menu)
  // Terrain is static scenery, not a room actor. Putting it under the
  // hidden gameplay group defers every GPU upload to the first playable
  // frame even when the sector builder has already finished in the lobby.
  yield
  const sectors=yield* prepareSectors(scene)
  let vanModel
  sectors.setQuality?.(options.quality,0)
  yield
  scene.add(sectors.boards)
  const steam=foodSteam(scene)
  const allowSight=selfView(canvas),excuse=document.querySelector('#excuse')
  const lobbyDoors=medicalEntrance(world)
  let observer,rotorAt=0
  let lastJoint=-1
  const rubber=tracks(world,soft)
  yield
  const supplyModels=supplyView(world,soft)
  yield
  const voidFx=voidDistortion()
  const fields=fieldEffects(world)
  const webs=nets(world)
  const zone=new T.Mesh(new T.RingGeometry(bomb.radius-.22,bomb.radius,96),
    new T.MeshBasicMaterial({color:0xffcb45,side:T.DoubleSide,depthWrite:false}))
  zone.rotation.x=-PI/2
  const hitch=new T.Group(),paint=new T.MeshBasicMaterial({color:0xffae39,side:T.DoubleSide,depthWrite:false})
  const strip=(x,z,w,h)=>{
    const line=new T.Mesh(new T.PlaneGeometry(w,h),paint)
    line.rotation.x=-PI/2
    line.position.set(x,0,z)
    hitch.add(line)
  }
  for(const sign of [-1,1]){
    strip(sign*.81,0,.08,1.7)
    strip(0,sign*.81,1.7,.08)
    strip(sign*.81,5,.07,8.35)
  }
  strip(0,4,.045,8)
  zone.visible=hitch.visible=false
  world.add(zone,hitch)
  function hitchGuide(car){
    const q=car?.kind==='semi'&&car.mode&&car.detached
    hitch.visible=!!q&&Math.hypot(q.x-car.x,q.z-car.z)<25
    if(!hitch.visible)return
    const z=vehicleStats.semi.trailer.z
    hitch.position.set(q.x-z*sin(q.yaw),q.y+.075,q.z-z*cos(q.yaw))
    hitch.rotation.y=q.yaw
    paint.color.setHex(coupleAngle(car)==null?0xffae39:0x50ff92)
  }
  const blasts=detonation(world,scene)
  const guide=previewGuide(),ordnance=throwEffects()
  const towFx=tractorBeams()
  world.add(towFx.group)
  const trails=projectileTrails(options)
  ordnance.group.add(trails.mesh)
  world.add(guide.group,ordnance.group)
  const effectParents=new Map([guide.group,ordnance.group,blasts.group].flatMap(group=>group.children.map(m=>[m,group])))
  let primed=null
  const parkGuests=parkCrowd(world)
  const updateNames=playerTags(document.querySelector('#hud'))
  const sightScratch={bore:vec(),point:vec(),cross:vec()}
  const models=new Map(),sparks=[],free=[],bodies=[],actors=[],seatRotation={}
  const heatSources=[]
  const renderHeat=thermalLens()
  const projection=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Sphere()
  // Build and upload small batches in the lobby, including a join on the first paint.
  const spare=new Map()
  const residents=new Map()
  // Geometry is shared. Retain only clean vehicle rigs for first use:
  // a driven hull owns glass fragments, recoil and other persistent state.
  const fleetStandby=new Map()
  const rounds=new Map()
  function acquireRound(key){
    const ready=rounds.get(key)?.pop()
    if(ready)return ready
    if(key==='bolt')return makeBolt()
    if(key==='plasma')return plasmaModel()
    if(key==='web'||key==='venom'||key==='bomb')return payload(key==='web',key==='venom')
    return key>=WEAPON.ROCKET?projectileModel(key):objectModel(key)
  }
  function roundType(a){
    return a.plasma?'plasma':a.kind==='bolt'?'bolt':a.web?'web':a.venom?'venom':a.bomb?'bomb':a.weapon??WEAPON.STUN
  }
  function recycleRound(key,m){
    let pool=rounds.get(key)
    if(!pool)rounds.set(key,pool=[])
    if(pool.length>=(key==='bolt'||key===WEAPON.ROCKET?32:6))return false
    m.rotation.set(0,0,0)
    m.visible=true
    if(key===WEAPON.ROCKET)sizeProjectile(m,{})
    pool.push(m)
    return true
  }
  function* prepare(){
    yield coatReady
    yield sectors.prepare?.(renderer,camera,scene)
    // Compile the actual van, including both sides of its position-only
    // panes. A plane with normals uses a different program. The factory
    // retains the geometry and materials for the vehicle in the world.
    vanModel??=pressVan(sectors)
    const crossings=new T.Group(),sheet=new T.PlaneGeometry()
    crossings.add(new T.Mesh(sheet,sailCloth),vanModel())
    crossings.userData.previewOnly=true
    crossings.userData.dispose=()=>sheet.dispose()
    yield renderer.compileAsync(crossings,camera,scene)
    yield crossings
    yield* prepareDecks(renderer,camera,scene,deckSites)
    yield* animateCity.exhibits()
    prepareRadar(document.getElementById('mini'))
    yield
    yield* warmOxHead()
    yield* warmOxBody()
    for(let i=0;i<4;i++){
      const m=person({id:'p'+i})
      spare.set(i,m)
      yield m
    }
    const preview=person({id:'preview'})
    allowSight(preview,true)
    preview.userData.previewOnly=true
    yield preview
    globalThis.tnIntro?.stage('正在編譯光影與戰鬥特效…')
    steam.prime()
    yield renderer.compileAsync(animateCity.crateWalls,camera,scene)
    const river=yield* animateCity.prepare()
    yield renderer.compileAsync(river,camera,scene)
    for(const mesh of waterFx.prepare())if(mesh)yield renderer.compileAsync(mesh,camera,scene)
    yield renderer.compileAsync(fields.prepare(),camera,scene)
    const effects=new T.Group()
    warmSportEffects(effects)
    warmUtilityEffects(effects)
    for(const mesh of effects.children)mesh.setColorAt(0,new T.Color())
    effects.add(signalEffect(),glassEffect(),payload(true,false),payload(false,true),payload(false,false),webWrap())
    yield renderer.compileAsync(effects,camera,scene)
    allowSight(effects,true)
    yield renderer.compileAsync(effects,camera,scene)
    allowSight(effects,false)
    for(const mesh of effects.children)if(mesh.isInstancedMesh)mesh.dispose()
    yield mirror.prepare(renderer,scene)
    const commuter=makeFrog('ped')
    yield renderHeat.prepare(renderer,scene,camera,[spare.get(0),commuter,beams])
    hands.update({id:'preview',weapon:2,action:'idle',hp:100},0,1/60,camera.aspect)
    yield renderer.compileAsync(hands.scene,hands.camera)
    yield renderer.compileAsync(drivingHands.root,camera,scene)
    // The rear lens has its own colour-space and multisample shader
    // variants. Warm real car paint, glass, rim instances, crew and hands
    // in *both* passes before entering a first-person driving scene.
    // Submit the exact instance buffers and material variants used by the first shot.
    for(const m of [beams,halos,waves,blastCores,brass,scar,...effectParents.keys()])yield m
    // Upload one example of each shader/geometry and reserve a full salvo.
    for(const key of ['bolt',WEAPON.ROCKET,WEAPON.GRENADE_LAUNCHER,WEAPON.SMOKE,WEAPON.MOLOTOV,'plasma']){
      const m=acquireRound(key)
      yield renderer.compileAsync(m,camera,scene)
      yield m
      recycleRound(key,m)
    }
    for(let i=1;i<16;i++){
      recycleRound('bolt',makeBolt())
      recycleRound(WEAPON.ROCKET,projectileModel(WEAPON.ROCKET))
      yield
    }
    yield* supplyModels.batches
    globalThis.tnIntro?.stage('正在載入常用車輛和武器…')
    for(const kind of ['sedan','apex','driver','taxi','patrol','tank','boat','jet','mirage','stealth','vtol','b2','heli','gunship','hoverbike','salvo','ufo','hive']){
      yield
      const m=kind==='driver'?makeFrog('driver'):makeCar(kind)
      if(kind==='jet'){
        m.userData.update({kind,hp:140,yaw:0,x:0,y:80,z:0,speed:35,rpm:1,bank:0,pitch:0,gear:0,vy:0},0,0,0,0)
      }
      yield renderer.compileAsync(m,camera,scene)
      allowSight(m,true)
      yield renderer.compileAsync(m,camera,scene)
      allowSight(m,false)
      if(kind==='driver')m.userData.dispose()
      else{
        if(craftStats[kind]||kind==='tank'||kind==='salvo')fleetStandby.set(kind,m)
        else m.userData.previewOnly=true
        yield m
      }
    }
    yield* prepareAirliner()
    // Warm actual joints, skin weights and bone textures. Each rig is lent
    // to one NPC at a time. Visual phase always comes from the current NPC.
    for(const [role,variant,count,job] of [['vendor',0,1],['ped',36,2],['ped',12,1],['ped',0,4],['driver',0,2],['dealer',0,1],['cop',0,1]]){
      const pool=[]
      residents.set(frogCostume(role,variant,job),pool)
      for(let i=0;i<count;i++){
        const m=role==='ped'&&variant===0&&!i?commuter:makeFrog(role,variant,job)
        m.userData.update({role,variant,action:'idle',hp:100},0,0,i%2?24:1)
        pool.push(m)
        yield m
      }
    }
    // Warm both the optic and the actual distant rifle model, including
    // scope materials not shared by the starter pistol.
    for(const weapon of [6,17,18]){
      const m=person({id:'optic'})
      m.userData.update({weapon,aim:true,age:0,action:'idle',hp:100,yaw:0,pitch:0,speed:0,hit:0},0,0,20)
      m.userData.previewOnly=true
      yield m
    }
    yield* warmProtection()
    for(const id of [WEAPON.BATON,WEAPON.PISTOL,WEAPON.RIFLE,WEAPON.SNIPER,'ammo','med'])yield objectModel(id)
    // Parked models must never be primed a second time after a room starts.
    for(const [i,v] of parked.entries()){
      if(v.kind!=='apex'&&hypot(v.x-10,v.z+8)>36)continue
      const m=makeCar(v.kind,i)
      spare.set('v'+i,m)
      yield m
    }
  }
  const queue=prepare()
  const uploads=[],compiles=[]
  let prepared=false,prime=0,finish,lastPaint=0
  let rejectAssets,failed,settling=false
  const ready=new Promise((resolve,reject)=>{finish=resolve;rejectAssets=reject})
  function fail(error){
    failed=error
    rejectAssets(error)
    finish=null
  }
  compiles.push(cityPrograms.then(result=>{if(result)fail(result.error)}))
  compiles.push(lobbyPrograms.then(result=>{if(result)fail(result.error)}))
  function warm(){
    // A pickup badge and an entire car used to each consume a quarter
    // of a lobby frame. Batch the small meshes, but yield on the CPU
    // budget as well as the upload limit. All passes still run.
    // While connecting, complete a little more preparation between draws.
    // Keep actual uploads in the normal render pass, including the mirror.
    const deadline=performance.now()+(globalThis.tnIntro?.playing?2:eager?5:4)
    do{
      const {value,done}=queue.next()
      if(done){prepared=true;globalThis.tnIntro?.stage('正在試繪街景與檢查遮擋…');break}
      if(value?.isGroup||value?.isInstancedMesh)uploads.push(value)
      if(value?.then){
        compiles.push(value.catch(fail))
        if(globalThis.tnIntro?.playing)break
      }
    }while(uploads.length<(globalThis.tnIntro?.playing?5:eager?19:12)&&performance.now()<deadline)
  }
  let eager=false
  function waitForAssets(){
    eager=true
    return ready
  }
  const track={craft:poseTrack(),projectiles:poseTrack(),vehicles:poseTrack(),players:poseTrack(),npcs:poseTrack()}
  const waypoint=document.querySelector('#beacon')
  const remoteRig={foreground:new Set(),fov:55,range:0,firstPerson:false}
  const follow=followCamera(camera),reticle=document.querySelector('#reticle')
  const updateDial=reloadDial(document.getElementById('reloadDial'))
  const obstruction=document.querySelector('#obstruction'),strikeDot=document.querySelector('#strikeDot')
  const lastRound=new T.Vector3()
  let impactUntil=0
  const bracket=document.querySelector('#lockOn'),mark=vec()
  const pulseHit=document.querySelector('#pulseHit')
  const target=document.querySelector('#target'),stats=document.querySelector('#stats')
  let frames=0,stamp,kick=0,start=performance.now()/1000,firstFrame
  const frameTimes=[]
  function positionMarker(el,x,y){
    const left=Math.round(x*1000),top=Math.round(y*1000)
    if(el.mapLeft!==left){el.mapLeft=left;el.style.left=left/1000+'%'}
    if(el.mapTop!==top){el.mapTop=top;el.style.top=top/1000+'%'}
  }
  function markClass(el,key,value){
    if(el.classList.contains(key)!==!!value)el.classList.toggle(key,!!value)
  }
  function resize(){dirty=true}
  function syncSize(){
    if(!dirty&&previousDpr===devicePixelRatio)return
    const [w,h]=options.recordSize??[innerWidth,innerHeight]
    const factor={ultraLow:ultraRatio(w,h,pressure),low:.69,mid:1,high:1.5}[qualityName(options.quality)]
    if(!(w>0&&h>0))return
    const ratio=options.recordSize?1:min(devicePixelRatio,factor)
    if(renderer.getPixelRatio()!==ratio||canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))
      renderer.setDrawingBufferSize(w,h,ratio)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    // HUD coordinates follow the fixed viewport, not the recording buffer.
    // Measure before frame-by-frame HUD writes can trigger layout.
    cssWidth=canvas.clientWidth
    cssHeight=canvas.clientHeight
    dirty=false;previousDpr=devicePixelRatio
  }
  syncSize()
  window.addEventListener('resize',resize)
  document.addEventListener('fullscreenchange',resize)
  function recover(restored){
    renderer.resetState()
    renderer.setRenderTarget(null)
    renderer.autoClear=true
    if(restored){
      ext=timer();probe=null;metrics.gpu=-1
      mirror.reset()
      renderer.shadowMap.needsUpdate=true
      renderer.info.autoReset=false
    }
    resize();syncSize()
    renderer.setViewport(0,0,canvas.width/renderer.getPixelRatio(),canvas.height/renderer.getPixelRatio())
  }
  function make(a,key){
    const vehicle=key==='vehicles'||key==='craft',item=key==='items'
    const slot=key==='players'?outfit(a):a.id
    const round=key==='projectiles'?roundType(a):null
    let m=spare.get(slot)
    if(m)spare.delete(slot)
    else if(vehicle&&isPressVan(a.id)){
      vanModel??=pressVan(sectors)
      m=vanModel()
    }else if(vehicle){
      m=fleetStandby.get(a.kind)??makeCar(a.kind,Number(a.id.slice(1)))
      fleetStandby.delete(a.kind)
    }else if(item)m=objectModel(a.weapon??a.supply)
    else if(round!=null)m=acquireRound(round)
    else if(a.role)m=residents.get(frogCostume(a.role,a.variant,a.uniform??a.job))?.pop()??makeFrog(a.role,a.variant,a.uniform??a.job)
    else m=person(a)
    if(a.role)m.userData.resetPose?.()
    if(key==='projectiles'&&(a.skyStrike||a.vehicleRocket||a.gravityOrb||a.tankShell))sizeProjectile(m,a)
    m.position.copy(a);m.rotation.y=a.yaw||0
    const v=vehicle&&(vehicleStats[a.kind]??craftStats[a.kind])
    const shade=shadow(v?v.w*1.45:1.3,v?v.d*1.22:1,item)
    if(key==='craft'){
      shade.material=materials[0]
      shade.scale.set(v.w*1.12,v.d*1.047,1)
    }
    world.add(m,shade)
    const entry={m,shade,key,round,pose:{},costume:a.role&&frogCostume(a.role,a.variant,a.uniform??a.job)}
    models.set(a.id,entry)
    return entry
  }
  function releaseModel(id,{m,shade,key,costume,round}){
    allowSight(m,false)
    if(m.userData.wrap)m.userData.wrap.visible=false
    world.remove(m,shade)
    models.delete(id)
    if(round!=null&&recycleRound(round,m))return
    if(key==='npcs'&&costume){
      let pool=residents.get(costume)
      if(!pool)residents.set(costume,pool=[])
      if(pool.length<(economy?3:12)){pool.push(m);return}
    }
    m.userData.dispose?.()
  }
  function prune(state){
    for(const [id,entry] of models)if(!state?.[entry.key].has(id))releaseModel(id,entry)
  }
  function updateShadow(entry,a){
    const {m,shade,key}=entry
    if(!shade.visible)return
    if(economy&&key==='items'&&m.position.distanceToSquared(camera.position)>24*24){shade.visible=false;return}
    const {x,y,z}=m.position
    const cached=abs(x-entry.sx)<.02&&abs(y-entry.sy)<.02&&abs(z-entry.sz)<.02&&!(key==='players'&&y>entry.floor+.02)
    const floor=cached?entry.floor:key==='players'?supportHeight(m.position):
      a.kind==='boat'||craftStats[a.kind]?.marine?water[0].y:ground(x,z,y)
    if(key==='craft'&&(a.y-floor>12||a.kind==='sub'&&a.y<floor-.1)){shade.visible=false;return}
    if(!cached){
      const ramp=abs(x-flyoverX)<5.7&&abs(floor-bridgeHeight(z))<.01
      entry.tilt=ramp?Math.atan(bridgeHeight(z-.5)-bridgeHeight(z+.5)):
        Math.atan(ground(x,z-.5,floor)-ground(x,z+.5,floor))
      entry.bank=Math.atan(ground(x-.5,z,floor)-ground(x+.5,z,floor))
      entry.sx=x;entry.sy=y;entry.sz=z;entry.floor=floor
      shade.rotation.set(entry.tilt-PI/2,entry.bank,m.rotation.y,'XYZ')
    }else if(shade.rotation.z!==m.rotation.y)shade.rotation.z=m.rotation.y
    shade.position.set(x,floor+.027,z)
  }
  // Two bounded batches service the whole room. Scars on moving panels are
  // stored in chassis space, so they move with the vehicle after the shot.
  const holePool=Array.from({length:72},()=>({pos:vec(),normal:vec()}))
  const shellPool=Array.from({length:48},()=>({position:vec(),velocity:vec()}))
  const inverse=new T.Quaternion()
  const holes=[],shells=[],stampFx=new T.Object3D(),up=vec(0,0,1),ink=new T.Color()
  const brass=new T.InstancedMesh(new T.CylinderGeometry(.011,.012,.048,7),new T.MeshStandardMaterial({
    roughness:.34,metalness:.35}),48)
  const scar=new T.InstancedMesh(new T.CircleGeometry(1,10),new T.MeshBasicMaterial({
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),144)
  for(const b of [brass,scar]){
    b.frustumCulled=false
    b.count=0
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    b.setColorAt(0,ink)
    b.instanceColor.setUsage(T.DynamicDrawUsage)
    world.add(b)
  }
  let soundTime,localSlot,reloadLeft=0,reloadReserve=0,lastWhiz=-Infinity
  function markSurface(e,material){
    if(e.targetId&&!models.get(e.targetId)?.m.parent)return
    const host=e.targetId&&models.get(e.targetId).m
    const mark=holePool.pop()??holes.shift(),{pos,normal}=mark
    pos.set(e.tx,e.ty,e.tz);normal.set(...scarNormal(e,material))
    if(host){
      host.worldToLocal(pos)
      normal.applyQuaternion(inverse.copy(host.quaternion).invert())
    }
    mark.host=host;mark.post=e.post;mark.kind=material;mark.slot=-1;mark.life=10
    mark.size=isSniper(e.weapon)?.086:baseOf(e.weapon)===4?.037:.055
    holes.push(mark)
  }
  function eject(e,shooter){
    const shell=shellPool.pop()??shells.shift(),{position,velocity}=shell
    if(!shooter?.visible||!shooter.userData.eject?.(position)||position.distanceToSquared(e)>5)
      position.copy(e).addScaledVector(bore,.58)
    if(!shooter?.visible&&options.firstPerson){
      position.x-=.143*cos(Math.atan2(bore.x,bore.z))
      position.z+=.143*sin(Math.atan2(bore.x,bore.z))
      position.y-=.095
    }
    const angle=Math.atan2(bore.x,bore.z),speed=1.46+.17*(shells.length%4)
    velocity.set(-cos(angle)*speed,1.46+.14*(shells.length%3),sin(angle)*speed).addScaledVector(bore,-.3)
    shell.life=2.4;shell.bounces=0;shell.rest=false;shell.slug=baseOf(e.weapon)===4
    shells.push(shell)
  }
  function debris(dt,me,view,state){
    const stamp=stampFx
    if(!me){
      while(shells.length)shellPool.push(shells.pop())
      while(holes.length){const h=holes.pop();h.host=null;holePool.push(h)}
      localSlot=undefined;reloadLeft=0
    }
    brass.count=scar.count=0
    for(let i=shells.length-1;i>=0;i--){
      const s=shells[i]
      if(shellStep(s,dt))spatial(s.slug?'shell':'brass',.74,me,view.yaw,s.position,view.audioTime)
      if(s.life<=0){shellPool.push(s);shells.splice(i,1);continue}
      stamp.position.copy(s.position)
      stamp.rotation.set(s.rest?PI/2:32*s.life,s.velocity.x,s.rest?0:19*s.life)
      stamp.scale.setScalar(s.slug?1.42:1)
      stamp.updateMatrix()
      brass.setMatrixAt(brass.count,stamp.matrix)
      brass.setColorAt(brass.count++,ink.setHex(s.slug?0xd34832:0xffc451))
    }
    const origin=stamp.position
    let changed=false
    for(let i=holes.length-1;i>=0;i--){
      const h=holes[i]
      if((h.life-=dt)<=0||h.host&&!h.host.parent||h.post&&state.poles?.has(h.post)){
        h.host=null;holePool.push(h);holes.splice(i,1);continue
      }
      if(!h.host&&h.slot===scar.count&&h.life>=1/3){scar.count+=2;continue}
      changed=true
      h.slot=scar.count
      origin.copy(h.pos)
      bore.copy(h.normal)
      if(h.host){
        origin.applyQuaternion(h.host.quaternion).add(h.host.position)
        bore.applyQuaternion(h.host.quaternion)
      }
      stamp.quaternion.setFromUnitVectors(up,bore)
      for(let j=0;j<2;j++){
        origin.addScaledVector(bore,j?.0015:.003)
        stamp.scale.setScalar(h.size*min(1,h.life*3)*(j?.63:1))
        stamp.updateMatrix()
        scar.setMatrixAt(scar.count,stamp.matrix)
        scar.setColorAt(scar.count++,ink.setHex(j?0x161520:h.kind==='metal'?0xabbdc9:h.kind==='road'?0x67646d:0xad9688))
      }
    }
    for(const b of [brass,scar]){
      b.visible=b.count>0
      if(b.visible&&(b!==scar||changed))uploadInstances(b)
    }
  }
  const spray=new T.Color(0x87dbff),chip=new T.Color(0xc38a58)
  const flash=new T.Color(0xffbe45),flare=new T.Color(0xfff3bf),shield=new T.Color(0x63dfff)
  const sphere=new T.SphereGeometry(1,10,8)
  const blastPool=Array.from({length:12},()=>new T.Object3D())
  const beam=new T.BoxGeometry(),light=new T.MeshBasicMaterial()
  function batch(size,geometry=beam,material=light){
    const mesh=new T.InstancedMesh(geometry,material,size)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,flash)
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false;mesh.count=0
    world.add(mesh)
    return mesh
  }
  const launchVeil=document.getElementById('launchVeil'),launchBlend=launchTransition()
  function launchFrame(v,clock,t,dt){
    if(!launchVeil)return
    const k=launchBlend(v,clock,t,dt)
    if(!k&&launchVeil.hidden)return
    launchVeil.hidden=!k
    launchVeil.style.opacity=k
    launchVeil.style.transform='scale('+(options.steady?1:1+.38*k)+')'
  }
  const markers=runningLights(batch),portals=portalView(scene,camera,renderer),experimentalFields=fieldView(scene,camera)
  let beams=batch(256),blastCores=batch(32,sphere)
  // One depth-tested additive batch for all pulse envelopes. Nested radii
  // carry a blue fringe and a brighter cyan sheath around a white-hot core.
  const glowTube=new T.CylinderGeometry(.5,.5,1,12,1,true).rotateX(PI/2)
  const glowLight=new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,toneMapped:false,fog:false})
  const molten=new T.Color(0xff561a)
  const hot=new T.Color(0xdfffff),aqua=new T.Color(0x00caff),azure=new T.Color(0x004bf9)
  const tint=new T.Color()
  const halos=batch(192,glowTube,glowLight)
  const waveLight=glowLight.clone()
  waveLight.side=T.DoubleSide
  waveLight.forceSinglePass=true
  const waves=batch(40,new T.RingGeometry(.84,1,40),waveLight)
  const impactPoint=vec(),scatter=vec()
  function pulseContact(e,line){
    const heat=e.heat/100
    impactPoint.copy(end).lerp(muzzle,min(1,.21/max(.001,line.scale.z)))
    const spot=streak(impactPoint,.096,heat>.25?molten:aqua)
    spot.glow=true
    spot.mesh.scale.set(.32+.65*heat,.32+.65*heat,.18)
    spot.mesh.quaternion.copy(line.quaternion)
    // Even the first cold round gives a visible contact. Limit expanding
    // ripples and radial sprays per shooter during continuous 30 Hz fire.
    const source=models.get(e.source),now=performance.now()
    if(source){
      if(source.lastHull===e.targetId&&now<source.nextWave&&!(e.heat===100&&source.warming))return
      source.lastHull=e.targetId
      source.warming=e.heat<100
      source.nextWave=now+138
    }
    const ring=streak(impactPoint,.31,heat>.68?molten:aqua)
    ring.wave=true
    ring.mesh.quaternion.copy(line.quaternion)
    ring.radius=min(2.4,1.04+line.scale.z*.009)+.35*heat
    for(let j=0;j<6;j++){
      const a=e.seq*.51+j*PI/3
      const spark=streak(impactPoint,.17+.03*(j%3),j%2?flare:heat>.35?molten:hot)
      spark.moving=true
      spark.mesh.scale.set(.04,.04,.18)
      spark.v.set(cos(a),sin(a),-.35-.13*(j%3)).applyQuaternion(line.quaternion).multiplyScalar(4+heat*3)
      spark.mesh.lookAt(scatter.copy(impactPoint).add(spark.v))
    }
  }
  for(let i=0;i<128;i++)free.push({mesh:new T.Object3D(),v:vec()})
  const end=vec(),muzzle=vec(),bore=vec(),heard=new Map()
  const dust=new T.Color(0xd5c5ab),grit=new T.Color(0x878597)
  let recoilWeapon=0,recoilAge=1,burst=0
  function kickWeapon(weapon,rounds=1){
    burst=recoilBurst(burst,recoilAge,weapon===recoilWeapon,rounds)
    recoilWeapon=weapon
    recoilAge=0
  }
  // Only secondary debris and exhaust use the decoration allowance.
  // Essential tracers, impacts and warnings never consume this budget.
  let debrisLeft=20
  function cosmetics(count){
    if(!effects)return count
    const fraction=effects===1?.75:effects===2?.45:pressure?.16:.25
    const n=min(debrisLeft,Math.ceil(count*fraction))
    debrisLeft-=n
    return n
  }
  function streak(e,life,color){
    const s=free.pop()??{mesh:new T.Object3D(),v:vec()}
    s.anchor=null;s.forceLife=0;s.glow=s.wave=false;s.life=life;s.color=color;s.moving=false;s.fresh=true
    s.mesh.position.copy(e)
    sparks.push(s)
    return s
  }
  let punch=0,impactKick=null
  const violetCore=new T.Color(0xbfa6ff),violetEdge=new T.Color(0x881cff)
  const plasmaCore=new T.MeshBasicMaterial({color:0xe7ffff,toneMapped:false})
  const plasmaShell=new T.MeshBasicMaterial({color:aqua,transparent:true,opacity:.48,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  function plasmaModel(){
    const group=new T.Group(),core=new T.Mesh(sphere,plasmaCore),halo=new T.Mesh(sphere,plasmaShell)
    core.scale.set(.26,.26,.57)
    group.add(core,halo)
    group.userData.update=(g,t)=>{
      const r=.47+.06*sin(t*35)
      halo.scale.set(r,r,r*1.75)
    }
    return group
  }
  function plasmaFlash(){
    const flash=streak(muzzle,.12,aqua)
    flash.glow=true
    flash.mesh.lookAt(end)
    flash.mesh.scale.set(1.64,1.64,1.9)
    flash.mesh.position.lerp(end,.65)
    const core=streak(muzzle,.07,hot)
    core.mesh.lookAt(end)
    core.mesh.scale.set(.45,.45,1.8)
    core.mesh.position.lerp(end,.9)
  }
  function plasmaImpact(e){
    // Reuse the existing expanding pulse rings. One faces the observer,
    // the second spreads over the surface even in a shallow fly-by.
    for(const color of [aqua,azure]){
      const ring=streak(e,.31,color)
      ring.wave=true
      ring.radius=e.radius
      if(color===aqua)ring.mesh.lookAt(camera.position)
      else ring.mesh.rotation.set(-PI/2,0,0)
    }
  }
  function forceLight(e){
    const length=muzzle.distanceTo(end)
    for(const [width,life] of forceLayers){
      const color=width<1?hot:width===1?violetCore:violetEdge
      // The confirmed discharge is fixed in world space, including its afterglow.
      const beam=streak(muzzle,life,color)
      beam.forceLife=life
      beam.glow=width>.5
      beam.mesh.lookAt(end)
      beam.mesh.scale.set(e.width*width,e.width*width,length)
      beam.mesh.position.lerp(end,.5)
    }
    if(!e.contact)return
    for(let i=0,n=cosmetics(42);i<n;i++){
      const flake=streak(e.contact,.42+.37*(i%7)/6,i%6?grit:violetCore)
      flake.moving=true
      flake.mesh.position.x+=1.4*sin(2.4*i)
      flake.mesh.position.z+=1.4*cos(2.4*i)
      flake.mesh.scale.setScalar(.048+.028*(i%4))
      flake.v.set(sin(2.4*i)*2,1+i%8*.49,cos(2.4*i)*2)
    }
  }
  function muzzleBurst(weapon){
    const size=weapon===WEAPON.SILENCED_PISTOL?.042:weapon===WEAPON.ROCKET?.27:baseOf(weapon)===4?.19:baseOf(weapon)===3?.09:.13
    for(let i=0;i<4;i++){
      const m=streak(muzzle,.045,i?flash:flare).mesh
      m.lookAt(end)
      m.rotateZ(i*1.04)
      m.scale.set(i?size*.27:size,i?size*1.65:size,size*(i?.7:2.4))
    }
  }
  function localMuzzle(pos,local,me){
    if(isSniper(local.weapon)&&local.aim)return
    const {yaw,pitch}=local
    bore.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
    end.copy(pos);end.y+=eyeHeight(pos)
    const gun=models.get(me.id)?.m
    const gap=traceWall(end,bore,.045)
    if(!gun?.visible||!gun.userData.barrel?.(muzzle)||muzzle.distanceToSquared(end)>5)
      muzzle.copy(end).addScaledVector(bore,.62)
    if(gap*gap<muzzle.distanceToSquared(end))muzzle.copy(end).addScaledVector(bore,gap*.35)
    end.copy(muzzle).add(bore)
    muzzleBurst(local.weapon)
  }
  function effect(e,me,material,previewed=false){
    const origin=e.type==='mounted'?e.source:e.type==='launch'?e.id:null
    const visual=origin&&displayedBore(models.get(origin)?.pose,e)
    if(e.projectile)trails.event(e,visual)
    if(e.type==='launch')return
    if(e.type==='splash')return waterFx.splash(e)
    const dist=hypot(me.x-e.x,me.z-e.z)
    if(e.type==='shot'){
      if(e.id===me.id&&e.first&&isGun(e.weapon)&&!isLauncher(e.weapon)){
        lastRound.set(e.tx,e.ty,e.tz)
        impactUntil=performance.now()+190
      }
      const miss=nearMiss(e,me),now=soundTime??performance.now()/1000
      if(miss&&now-lastWhiz>.085){
        spatial('whiz',miss.level,me,me.yaw,miss,soundTime)
        lastWhiz=now
      }
      if(isMelee(e.weapon)&&!e.targetId&&e.strike&&dist<8)
        spatial('miss',1-dist/8,me,me.yaw,e,soundTime)
    }
    if(e.type==='glass'){
      // The visible model already passed frustum and magnified range checks.
      const shell=models.get(e.id)?.m
      if(shell?.parent&&shell.visible)shell.userData.shatter?.(e,effects>=2)
      return
    }
    if(e.type==='boom'&&e.voidShot){
      voidFx.hit(e)
      return
    }
    if(!e.forceBeam&&!(e.airCannon&&dist<530)&&!(e.skyStrike&&dist<550)&&!(e.salvoRocket&&e.type==='boom'&&dist<425)&&dist>(e.shotDown||e.forceWreck?300:e.plasma?205:e.pulse?160:65)&&e.type!=='impact'&&!(material&&hypot(me.x-e.tx,me.z-e.tz)<23))return
    if(e.type==='trim')return blasts.trim(e)
    if(e.type==='boom'&&e.weapon!==WEAPON.STUN){
      if(e.plasma)plasmaImpact(e)
      if(blasts.emit(e))waterFx.splash({...e,speed:19})
    }
    if((isThrowable(e.weapon)||isLauncher(e.weapon))&&(e.type==='bounce'||e.type==='boom')){
      ordnance.emit(e)
      if(e.source&&e.metal)effect({...e,type:'crash',speed:11},me)
      if(e.type==='boom'&&!options.steady&&dist<8){
        bore.set(me.x-e.x,me.y+1-e.y,me.z-e.z)
        const distance=bore.length()
        if(distance<8&&traceWall(e,bore.normalize())>=distance)punch=max(punch,blastPunch(distance,me))
      }
      return
    }
    if(e.type==='web'||e.type==='venom'){webs.cast(e);return}
    if(e.type==='airImpact'){
      end.copy(e)
      for(let i=0,n=cosmetics(9);i<n;i++){
        const spark=streak(end,.21+i*.013,i%3?aqua:hot)
        spark.moving=true
        spark.mesh.scale.setScalar(.342)
        spark.v.set(cos(i*2.4)*12,5+i*2,sin(i*2.4)*12)
      }
      blasts.emit({...e,micro:true,metal:!!e.targetId})
      return
    }
    if(e.type==='mounted'){
      if(e.voice==='tractor')return towFx.fire(e)
      if(e.voice==='bombDrop')return
      muzzle.copy(visual?.muzzle??e)
      end.set(e.tx,e.ty,e.tz)
      if(e.forceBeam){forceLight(e);return}
      if(e.plasma){if(!previewed)plasmaFlash();return}
      if(!previewed){
        const heavy=e.voice==='cannon'
        muzzleBurst(heavy?20:5)
        for(let i=0,n=cosmetics(heavy?9:2);i<n;i++){
          const puff=streak(muzzle,.09+i*.024,dust)
          puff.moving=true
          puff.v.set(cos(i*2.4),.4+abs(sin(i)),sin(i*2.4)).multiplyScalar(1+i*.18)
          puff.mesh.scale.setScalar(heavy?.08:.024)
        }
      }
      if(e.preview||e.projectile)return
      if(e.burst)blasts.emit({x:e.tx,y:e.ty,z:e.tz,radius:e.burst,material,metal:!!e.targetId,micro:true,airCannon:e.airCannon})
      // Confirm the actual authoritative endpoint once, even on a local preview.
      const length=muzzle.distanceTo(end)
      const ray=streak(muzzle,e.pulse?.067:.05,e.pulse?hot:flash),line=ray.mesh
      if(!e.escort&&e.source)ray.anchor=e
      const width=e.pulse?.118:e.voice==='mountedMG'||e.voice==='chain'?.043:.035
      line.scale.set(width,width,length)
      line.lookAt(end)
      line.position.lerp(end,.5)
      if(e.pulse){
        if(e.heat!=null)pulseContact(e,line)
        for(const color of [aqua,azure]){
          const halo=streak(muzzle,.096,color)
          halo.anchor=ray.anchor
          halo.glow=true
          const size=color===aqua?.24:.52
          halo.mesh.scale.set(size,size,length)
          halo.mesh.position.copy(line.position)
          halo.mesh.quaternion.copy(line.quaternion)
        }
      }
      if(material&&material!=='water')markSurface(e,material)
      if(material)effect({type:'crash',speed:5,x:e.tx,y:e.ty,z:e.tz},me)
      return
    }
    if(e.type==='crash'){
      const vehicle=me.vehicle
      if(vehicle&&!options.steady&&(vehicle===e.id||vehicle===e.other))
        impactKick=impactImpulse(impactKick,e,vehicle,models.get(vehicle)?.pose,performance.now())
      const count=cosmetics(min(18,Math.ceil(e.speed)+3))
      for(let i=0;i<count;i++){
        const s=streak(e,.12+.012*i,e.kind==='crate'?chip:i%2?flash:flare)
        s.moving=true
        s.v.set(cos(i*2.4),.6+sin(i*4),sin(i*2.4)).multiplyScalar(1.25+count*.13)
        s.mesh.lookAt(end.copy(e).add(s.v))
        s.mesh.scale.set(.014,.014,.12)
      }
      return
    }
    if(e.type==='impact'){
      if(!e.melee&&Number.isFinite(e.impact)&&dist<28){
        const model=models.get(e.targetId)?.m
        const hit=visibleContact(model,e,bore.set(sin(e.impact),0,cos(e.impact)))
        if(hit!==e)e={...e,x:hit.x,y:hit.y,z:hit.z}
      }
      const point=vec(e.x,e.y,e.z).project(camera)
      if(e.melee&&e.local&&!options.steady)punch=e.guarded?.42:e.strong||e.down?1.65:1
      for(let i=0;i<(e.down||e.strong?12:7);i++){
        const s=streak(e,e.down||e.strong?.23:.15,i%2?e.guarded?shield:flash:flare)
        const angle=i*2.4
        s.moving=true
        s.v.set(cos(angle),sin(angle)+.26,sin(i*3.7)).normalize().multiplyScalar(e.strong?3.4:2.3)
        s.mesh.lookAt(end.copy(e).add(s.v))
        s.mesh.scale.set(e.melee?.031:.018,.018,.105)
      }
      if(abs(point.z)<1)return point
      return
    }
    if(!previewed&&e.type==='shot'&&e.id===me.id&&shotCue(e)?.kick)kickWeapon(e.weapon)
    if(e.type==='shot'&&(isMelee(e.weapon)||isThrowable(e.weapon)))return
    if(e.type==='boom'){
      const mesh=blastPool.pop()??new T.Object3D()
      mesh.position.copy(e)
      sparks.push({mesh,life:.3,blast:true})
    }else{
      end.set(e.tx,e.ty,e.tz)
      const shooter=models.get(e.id)?.m
      bore.copy(end).sub(e).normalize()
      if(!previewed&&ejectsShell(e)&&dist<24)eject(e,shooter)
      if(material&&material!=='water')markSurface(e,material)
      if(!shooter?.visible||!shooter.userData.barrel?.(muzzle)||muzzle.distanceToSquared(e)>5)
        muzzle.copy(e).addScaledVector(bore,.62)
      // Don't let a long barrel draw a tracer backwards through nearby cover.
      if(end.distanceToSquared(e)<muzzle.distanceToSquared(e))muzzle.copy(e).lerp(end,.35)
      const {mesh}=streak(muzzle,.048,isSniper(e.weapon)?flare:flash)
      const tracer=e.weapon===WEAPON.GATLING?.023:.014
      mesh.scale.set(tracer,tracer,mesh.position.distanceTo(end))
      mesh.lookAt(end)
      mesh.position.lerp(end,.5)
      if(e.weapon===WEAPON.ROCKET&&dist<55){
        for(let i=0,n=cosmetics(9);i<n;i++){
          const s=streak(e,.16+i*.009,i<3?flash:dust)
          s.moving=true
          s.v.copy(bore).multiplyScalar(-3-i*.44)
          s.v.y+=sin(i*4)*.93
          s.v.x+=cos(i*4)*.86
          s.mesh.scale.setScalar(.057)
        }
      }
      if(!previewed&&e.first!==false&&!(e.id===me.id&&isSniper(me.weapon)&&me.aim)){
        if(e.id===me.id&&options.firstPerson)confirmedFlash=e
        else muzzleBurst(e.weapon)
      }
      if(material){
        const metal=material==='metal',wet=material==='water',wood=material==='wood'
        for(let i=0;i<(e.first===false?2:metal?9:6);i++){
          const s=streak(end,metal?.15:.23,metal?(i%2?flash:flare):wet?spray:wood?chip:material==='road'?grit:dust)
          s.moving=true
          s.v.set(Math.cos(i*2.4),.25+abs(sin(i)),sin(i*2.4)).addScaledVector(bore,-.86).multiplyScalar(metal?3.3:1.55)
          s.mesh.lookAt(muzzle.copy(end).add(s.v))
          s.mesh.scale.setScalar(metal?.013:wet?.024:wood?.018:.045)
        }
      }
    }
  }
  function render(t,dt,state,me,view){
    if(gl.isContextLost())throw Error('WebGL unavailable')
    let fieldPreview,fieldPlayers
    const pilotShip=me&&state.craft.get(me.vehicle)
    const gatePreview=portals.aim(pilotShip,state,view)
    const gateMode=pilotShip?.kind==='voidwalker'&&view.gateMode
    if(reticle)markClass(reticle,'gate',!!gateMode)
    const visualPosts=visiblePosts(state?.poles,view.predictedCar,t*1000)
    const scope=scopedRifle(me,view),thermal=scope&&view.thermal
    heatSources.length=0
    const lastLevel=pressure
    effects=effectLevel(options.quality)
    economy=effects===3
    pressure=control.sample(t*1000,options.quality,view.aim||scope||view.magnification>1,
      document.hidden?null:!!me,innerHeight>=768&&innerWidth>=1344)
    if((lastLevel===2)!==(pressure===2))resize()
    debrisLeft=effects===1?48:effects===2?24:pressure?8:14
    syncSize()
    sectors.setQuality?.(options.quality,pressure)
    metrics.pressure=pressure
    fleetTarget(me,t)
    updateDial(me,view,t,me?.vehicle&&(state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle)))
    soundTime=view.audioTime
    renderer.info.reset()
    let exterior
    overlay=false
    drivingHands.root.visible=false
    mirror.update(null,false)
    let rear
    if(me){
      if(view.draw&&t-view.draw.start>.85)view.draw=null
      if(me.hp&&localSlot!==undefined&&localSlot!==me.weapon){
        if(view.draw?.id!==me.weapon)sound('switch',.59,view.audioTime)
        view.draw=null
      }
      const reserve=me.inventory?.[me.weapon]?.reserve||0
      if(me.hp&&me.weapon===localSlot&&insertedRound(me.weapon,reloadLeft,me.reload,reserve<reloadReserve))
        sound('magIn',.78,view.audioTime)
      localSlot=me.weapon
      reloadLeft=me.reload
      reloadReserve=reserve
    }
    menu.visible=!me;world.visible=!!me
    markers.start(me?view.tick/30||0:0)
    if(!me){launchFrame();steam.hide();updateNames();parkGuests()}
    if(!me){
      // Behind the opaque movie, spread uploads across more frames. Stop
      // drawing once both trial passes finish, but never gate a room frame.
      if(firstFrame&&globalThis.tnIntro?.active&&
         (globalThis.tnIntro.transitioning||globalThis.tnIntro.playing&&t-lastPaint<.031||settling))return
      waterFx.reset()
      if(firstFrame)sectors.update(camera,null)
      if(!prepared&&!failed&&firstFrame){
        try{warm()}catch(error){fail(error)}
      }
      // Compiling and sector work continue under the video. Skip only
      // a redundant lobby paint, never a real upload or either trial pass.
      if(globalThis.tnIntro?.playing&&firstFrame&&prime===0&&!prepared&&
         !uploads.length&&t-lastPaint<.1)return
      if(camera.fov!==55||camera.near!==.035){camera.near=.035;camera.fov=55;camera.updateProjectionMatrix()}
      kick=punch=0;impactKick=null;recoilAge=1
      primed=null
      guide.group.visible=false
      voidFx.update(dt,null)
      fields(t,null)
      ordnance.update(dt,null,options.steady)
      towFx.update(t,dt,null)
      trails.update(dt,null)
      webs.step(dt,false)
      blasts.update(dt,t)
      follow()
      view.rideYaw=undefined
      for(const reset of Object.values(track))reset()
      menu.userData.update(t-start,dt)
      const wide=min(1,camera.aspect/1.45)
      camera.position.set(10+.12*sin(t*.25),1.16,-4.85+(1-wide)*1.55)
      camera.lookAt(9.14+(1-wide)*1.29,1.59,-11)
      if(models.size){prune();heard.clear();rubber()}
    }else{
      const {yaw,aim}=view
      const watch=me.airWatch
      if(watch){
        if(!observer){
          observer=makeCar('heli')
          observer.name='Police observation'
          world.add(observer)
          observer.position.copy(watch)
        }
        observer.visible=true
        if(observer.position.distanceToSquared(watch)>144)observer.position.copy(watch)
        else observer.position.lerp(watch,1-Math.exp(-dt*16))
        observer.rotation.y=watch.yaw
        observer.userData.update({...watch,kind:'heli',hp:craftStats.heli.hp,rpm:1,speed:18,gear:0,bank:.08,pitch:.035,vy:0},t,dt,64,-1)
        if(t>=rotorAt){spatial('rotor',.54,me,me.yaw,watch,view.audioTime);rotorAt=t+.14}
      }else if(observer)observer.visible=false
      const seated=!!me.vehicle
      const cars=track.vehicles(state.vehicles,t,view)
      if(cars!==state.vehicles&&me.seat===0&&me.vehicle===view.predictedCar?.id)displayDrive(cars,view.predictedCar)
      towFx.update(t,dt,cars,camera.position)
      rubber(cars,t,effects>=2)
      const craft=track.craft(state.craft,t,view)
      if(craft!==state.craft&&me.seat===0&&me.vehicle===view.predictedCar?.id)displayDrive(craft,view.predictedCar)
      const mount=craft.get(me.vehicle)
      const station=mount??cars.get(me.vehicle)
      const stabilized=isGunner(station,me)&&stabilizeSight(station,(mount?state.craft:state.vehicles).get(me.vehicle))
      // Extrapolate only the deterministic park clock. Passenger, camera and
      // moving cabin all use this sample, even between network snapshots.
      const parkTime=(view.tick??0)/30+(view.received?max(0,min(.11,t-view.received/1000)):0)
      launchFrame(mount,parkTime,t,dt)
      const cabinPose=me.attraction&&ridePose(me.attraction,parkTime,me.cabin)
      const pos=cabinPose??cameraAnchor(cars,me,view,craft,parkTime)
      const transfer=me.transfer&&pos.phase!=null?pos:null
      const mountId=transfer?me.transfer.id:me.vehicle
      const projectiles=track.projectiles(state.projectiles,t,view)
      const linked=me.hp&&!transfer&&mount?.linkPilot===me.id
      const remote=linked&&mount.linkRocket&&projectiles.get(mount.linkRocket)
      webs.step(dt,true)
      voidFx.update(dt,projectiles)
      fields(t,projectiles)
      ordnance.update(dt,projectiles,options.steady)
      // A hidden tab may have missed the entire life of a trail.
      trails.update(view.frameMs==null?dt:view.frameMs/1000,projectiles,options.steady)
      blasts.update(dt,t,cars,craft,projectiles,options.steady,effects>=2,Number.isFinite(view.tick)?view.tick/30:t)
      let preview
      const ready=me.primed&&me.hp&&!seated&&isThrowable(me.weapon)?me.weapon:null
      if(ready!==primed){
        if(ready!==null)sound('unpin',.86,view.audioTime)
        else if(me.action==='cancel')sound('cancelThrow',.76,view.audioTime)
        primed=ready
      }
      const lens=mount?.kind==='jetpack'?{...view,yaw:yaw+(view.kickX||0),pitch:view.pitch+(view.kickY||0)}:view
      const rig=remote?remoteRig:follow(pos,me,lens,cars,dt,craft,state.poles)
      if(remote){
        const n=.65/Math.max(1,hypot(remote.vx,remote.vy,remote.vz))
        camera.position.set(remote.x+remote.vx*n,remote.y+remote.vy*n,remote.z+remote.vz*n)
        camera.lookAt(remote.x+remote.vx,remote.y+remote.vy,remote.z+remote.vz)
      }
      zone.visible=!!rig.impact
      if(zone.visible)zone.position.set(rig.impact.x,rig.impact.y+.09,rig.impact.z)
      hitchGuide(!me.seat&&cars.get(me.vehicle))
      waterFx.update(t,camera.position,state,me,pos,effects>=2)
      const {foreground}=rig
      exterior=!view.photo&&rig.exterior
      allowSight.coverage(seated?rig.dockReveal?1-.68*rig.dockReveal:exterior?min(1,.12+1.23*exterior.ratio):1:
        min(1,max(.16,(rig.range-.24)/.74)))
      const localCar=cars.get(mountId),localCraft=craft.get(mountId)
      const atWheel=!linked&&rig.firstPerson&&!foreground.has(mountId)&&me.hp&&!view.photo&&
        (transfer?me.transfer.seat===0&&transfer.phase>.41:me.seat===0)
      const cabin=mirror.update(localCar,atWheel)
      const grips=localCar?.kind==='bike'||vehicleStats[localCar?.kind]?.bike||
        localCraft?.kind==='skycar'||localCraft?.kind==='hovercar'||localCraft?.kind==='catamaran'||localCraft?.kind==='hoverbike'||
        (localCraft?.kind==='maglev'||localCraft?.kind==='lumen')||localCraft?.kind==='jetski'
      if(!me.rideGun&&(cabin||atWheel&&grips)){
        if(cabin)rear=mirror.frustum
        drivingHands.root.visible=true
        drivingHands.update(localCar||localCraft,t)
      }
      let fov=rig.fov
      const localFlash=view.flash&&me.hp&&(!seated||me.rideGun)&&me.weapon===view.flash.weapon&&!view.flash.cancelled?view.flash:null
      view.flash=null
      if(localFlash){
        kickWeapon(localFlash.weapon,localFlash.casings||1)
        if(!isLauncher(localFlash.weapon)){
          const {yaw:y,pitch:p}=localFlash
          bore.set(sin(y)*cos(p),sin(p),cos(y)*cos(p))
          end.copy(pos);end.y+=eyeHeight(me)
          // A single displayed flash can represent two rounds at 30 fps.
          const casing={...localFlash,x:end.x,y:end.y,z:end.z}
          for(let i=0;i<(localFlash.casings||1);i++)eject(casing,models.get(me.id)?.m)
        }
      }
      recoilAge+=dt
      kick=me.hp&&(!seated||me.rideGun)&&me.weapon===recoilWeapon?recoilMotion(me.weapon,recoilAge,aim):0
      const jolt=station&&!mount&&!station.lift&&abs(station.speed)>5?station.spring||0:0
      if(abs(jolt)>.003&&t-lastJoint>.23){
        sound('tread',min(.42,.07+abs(jolt)*4),view.audioTime)
        lastJoint=t
      }
      if(!options.steady&&!remote){
        if(!aim&&!view.photo&&station&&!stabilized){
          const push=max(-1,min(1,(station.accel||0)*.06))
          camera.rotateX(push*.009)
          camera.rotateZ(max(-.013,min(.013,(station.spin||0)*(station.speed||0)*.0006)))
          fov+=min(3.5,max(0,abs(station.speed||0)-16)*.084)
        }else if(!station&&!aim&&rig.firstPerson&&!view.photo&&!me.swimming&&me.hp){
          const pace=min(1,abs(me.speed||0)/4)
          camera.position.y+=.003*sin(t*2.26)+pace*.009*sin(4*Math.PI*(me.gaitPhase||0))
        }
        if(jolt&&!view.photo&&!aim)camera.position.y+=max(-.019,min(.019,jolt*.26))
        if(kick&&burst){
          const support=me.crouch?.54:aim?.76:1
          camera.rotateY(kick*recoilSide(me.weapon,burst)*support)
          kick*=1+recoilRise(me.weapon,burst)*support
        }
        camera.rotateX(kick)
        if(impactKick&&!view.photo){
          const shift=impactOffset(impactKick,me.vehicle,performance.now(),rig.firstPerson,aim)
          if(!shift)impactKick=null
          else camera.position.add(shift)
        }
        if(punch>.001){
          fov-=punch*1.55
        }
      }
      // At altitude a 35 mm near plane quantizes street markings and roofs
      // into the same depth samples. Use the unobstructed chase arm as
      // headroom, keeping cockpit and compressed views close to the lens.
      const near=mount&&!rig.firstPerson&&!view.photo?Math.max(.035,Math.min(1.8,
        (mount.y-6)*.023,(rig.range-2)*.16)):me.parachute&&!rig.firstPerson&&!view.photo?
        glideNear(pos.y-ground(pos.x,pos.z,pos.y),rig.range):.035
      if(camera.fov!==fov||camera.near!==near){
        camera.near=near;camera.fov=fov;camera.updateProjectionMatrix()
      }
      if(view.photo){
        camera.position.set(...view.photo.from)
        camera.lookAt(...view.photo.at)
      }
      sectors.update(camera,remote||mount||cars.get(me.vehicle),view.tick,visualPosts,scope?weapons[me.weapon].range:0,parkTime,rear,me.attraction==='wheel'&&pos.y>3,me.lab,me,state.craft)
      sectors.services(view.tick,cars,craft)
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
      if(waypoint){
        const pin=view.pin
        if(pin)mark.set(pin.x,(pin.y??ground(pin.x,pin.z))+(pin.mode==='air'?24:2.45),pin.z).project(camera)
        const visible=!!(pin&&me.hp&&!aim&&abs(mark.x)<.94&&abs(mark.y)<.9&&mark.z<1&&mark.z>0)
        if(waypoint.hidden===visible)waypoint.hidden=!visible
        if(visible){
          positionMarker(waypoint,(1+mark.x)*50,(1-mark.y)*50)
        }
      }
      if(bracket){
        const seeker=mount?.kind==='kraken'&&me.krakenGun===3
        const id=seeker?me.krakenLock:mount?.target
        const progress=seeker?1:mount?.lock
        const subject=id&&(cars.get(id)??craft.get(id))
        if(subject)mark.copy(lockPoint(subject)).project(camera)
        const visible=!!(me.hp&&!view.rear&&!view.photo&&(seeker||missileMode(mount?.kind,mount?.coax))&&subject&&abs(mark.x)<1&&abs(mark.y)<1&&abs(mark.z)<1)
        if(bracket.hidden===visible)bracket.hidden=!visible
        if(visible){
          positionMarker(bracket,(1+mark.x)*50,(1-mark.y)*50)
          if(bracket.lockValue!==progress){
            bracket.lockValue=progress
            bracket.style.setProperty('--lock',progress*360+'deg')
          }
          markClass(bracket,'fixed',progress>=1)
        }
      }
      const players=boardingPlayers(track.players(state.players,t,view),cars,craft,parkTime,me,pos)
      fieldPlayers=players
      boardings.clear()
      for(const p of players.values())if(p.transferPose){
        const {id,seat,side,style}=p.transfer
        if(!seat||!boardings.has(id))boardings.set(id,{seat,side,style,phase:p.transferPose.phase})
      }
      const npcs=track.npcs(state.npcs,t,view)
      lobbyDoors(camera.position,players,npcs,dt)
      if(excuse){
        let speaking=false
        if(!view.photo)for(const a of npcs.values()){
          if(!a.jostle||!a.hp||a.vehicle||Math.hypot(a.x-me.x,a.z-me.z)>4)continue
          mark.set(a.x,a.y+1.95,a.z).project(camera)
          if(mark.z>1||mark.z< -1||abs(mark.x)>.91||abs(mark.y)>.91)continue
          positionMarker(excuse,50+mark.x*50,50-mark.y*50)
          const word=a.variant%2?'欸！':'借過啦'
          if(excuse.textContent!==word)excuse.textContent=word
          speaking=true
          break
        }
        if(excuse.hidden===speaking)excuse.hidden=!speaking
      }
      parkGuests(me,players,state,camera,view,parkTime,dt)
      updateNames(camera,view.photo?null:me,players,cars,craft,projectiles,view.online,cssWidth,cssHeight)
      view.zero=null
      let showBlock=false,showHit=false
      const plate=performance.now()<view.plate?.until?view.plate:null
      const confirmed=plate?.heat!=null&&station?.kind==='ufo'&&isGunner(station,me)&&!view.rear
      if(pulseHit){
        if(pulseHit.hidden===confirmed)pulseHit.hidden=!confirmed
        if(confirmed&&pulseHit.textContent!==plate.text){
          pulseHit.textContent=plate.text
          pulseHit.style.setProperty('--heat',(plate.broken?100:plate.heat)+'%')
          pulseHit.style.setProperty('--ion',plate.broken?'#ff7766':plate.heat>=70?'#ffbd66':'#74faff')
        }
      }
      view.mountSight=null
      if(reticle)markClass(reticle,'sniper',!linked&&!seated&&isSniper(me.weapon))
      if(reticle&&linked){
        guide.group.visible=false
        reticle.style.visibility=''
        positionMarker(reticle,50,50)
        markClass(reticle,'scoped',false)
        markClass(reticle,'aimed',true)
        const readout=remote?'遙控導彈　高度 '+Math.round(remote.y)+' m　連線 '+Math.ceil(remote.fuse)+' 秒':
          '艦載電腦　'+(mount.deckWait>0?'冷卻 '+Math.ceil(mount.deckWait)+' 秒':'發射就緒')
        if(target.textContent!==readout)target.textContent=readout
      }else if(reticle&&transfer){
        reticle.style.visibility='hidden'
        guide.group.visible=false
        if(target.textContent)target.textContent=''
      }else if(reticle&&mount?.kind==='kraken'&&me.hp&&!view.rear&&!view.photo){
        guide.group.visible=false
        bodies.length=actors.length=0
        for(const group of [cars,craft])for(const v of group.values())if(v.id!==mount.id)bodies.push(v)
        for(const group of [players,npcs])for(const a of group.values())if(a.vehicle!==mount.id)actors.push(a)
        const sight=krakenSight(mount,me,camera.position,rig.dir,yaw,view.pitch,bodies,actors,state.poles)
        view.mountSight={offset:sight.offset,id:mount.id,yaw,pitch:view.pitch}
        positionMarker(reticle,50,50)
        reticle.style.visibility=''
        markClass(reticle,'scoped',false)
        markClass(reticle,'aimed',aim)
        if(reticle.dataset.radius!=='8'){
          reticle.style.setProperty('--focus','8px')
          reticle.dataset.radius='8'
        }
        if(target.textContent!==sight.caption)target.textContent=sight.caption
        if(sight.hit){
          mark.copy(sight.hit).project(camera)
          const dot=sight.blocked?obstruction:strikeDot
          if(dot&&abs(mark.z)<=1&&abs(mark.x)<1&&abs(mark.y)<1){
            showBlock=sight.blocked;showHit=!showBlock
            positionMarker(dot,50+mark.x*50,50-mark.y*50)
          }
        }
      }else if(reticle&&mount?.kind==='invert'&&me.hp&&!view.rear&&!view.photo){
        guide.group.visible=false
        const sight=fieldAim(mount,yaw,view.pitch,state.poles)
        const ready=sight.valid&&!mount.fieldWait
        if(ready)fieldPreview=sight.end
        mark.copy(sight.end).project(camera)
        const onScreen=sight.valid&&abs(mark.z)<1&&abs(mark.x)<1&&abs(mark.y)<1
        positionMarker(reticle,onScreen?50+mark.x*50:50,onScreen?50-mark.y*50:50)
        reticle.style.visibility=''
        markClass(reticle,'scoped',false)
        markClass(reticle,'aimed',ready)
        reticle.style.setProperty('--focus','8px')
        reticle.dataset.radius='8'
        const caption=sight.valid?'反重力場　'+Math.round(sight.distance)+' m'+(ready?'　半徑 17.5 m':'　冷卻中'):'請瞄準 180 m 內地面'
        if(target.textContent!==caption)target.textContent=caption
      }else if(reticle&&isGunner(station,me)&&!view.rear){
        guide.group.visible=false
        bodies.length=0
        for(const group of [cars,craft])for(const v of group.values())if(v.id!==station.id)bodies.push(v)
        actors.length=0
        for(const group of [players,npcs])for(const a of group.values())if(a.vehicle!==station.id)actors.push(a)
        const sight=aimFromSight(station,camera.position,rig.dir,bodies,actors,state.poles,stabilized?t-view.received/1000:0)
        const delta=sight.yaw-yaw,offset=[Math.atan2(sin(delta),cos(delta)),sight.pitch-view.pitch]
        if(sight.inward)offset.push(true)
        const clear=station.extension===1
        view.mountSight={offset,id:station.id,pose:sight.pose,ready:clear,yaw,pitch:view.pitch}
        positionMarker(reticle,50,50)
        if(reticle.style.visibility)reticle.style.visibility=''
        markClass(reticle,'scoped',false)
        markClass(reticle,'aimed',aim)
        if(reticle.dataset.radius!=='8'){
          reticle.dataset.radius='8'
          reticle.style.setProperty('--focus','8px')
        }
        const gun=gunOf(station)
        const status=rig.impact&&!gun.bomb?'切換機腹航彈中':gun.bomb?(station.grounded||station.y-ground(station.x,station.z,station.y)<3?'離地 3 公尺解鎖':'向下投放'):!clear?'砲口受阻':station.limited?'角度受限':station.trackError>.018?'追蹤中':sight.obstructed?'彈道受阻':'已對準'
        const hit=plate&&plate.heat==null?'　'+plate.text:''
        const missile=missileMode(station.kind,station.coax)
        const heavy=missile||gun.interval&&!gun.unlimited
        const capacity=gun.clip??magazine.clip
        const count=station.rounds??capacity
        const wait=heavy&&station.gunWait>0?(gun.capacitor?'冷卻 ':count?'間隔 ':'裝填 ')+station.gunWait.toFixed(1)+' 秒':status
        const caption=gateMode?portalCaption(pilotShip,gatePreview,parkTime):(view.magnification>1?+view.magnification.toFixed(1)+'×　':'')+(missile&&!fighter(station.kind)?station.kind==='skycar'?'輕型導彈':'追蹤飛彈':gun.name)+' '+(gun.capacitor?'':heavy?gun.venom?count+' / '+gun.clip:count+'/'+capacity:'∞')+'　'+wait+hit
        if(target.textContent!==caption)target.textContent=caption
        const blocked=!clear||sight.obstructed||gun.salvoRocket&&station.limited
        const dot=blocked?obstruction:strikeDot
        if(dot){
          mark.copy(clear?sight.designation:sight.pose.muzzle).project(camera)
          // A distant beam may end beyond the camera's far plane.
          const inSight=abs(mark.z)<1||(gun.forceBeam||gun.salvoRocket||gun.airCannon)&&mark.z>=1&&mark.z<1+2*camera.near/(camera.far-camera.near)
          if(!gateMode&&!rig.impact&&!gun.bomb&&inSight&&abs(mark.x)<=1&&abs(mark.y)<=1){
            if(!blocked)showHit=true
            else showBlock=true
            positionMarker(dot,(1+mark.x)*50,(1-mark.y)*50)
          }
        }
      }else if(reticle&&(!seated||me.rideGun&&!view.rear)&&me.hp){
        const sightRig=me.rideGun?{...rig,origin:new T.Vector3(pos.x,pos.y+riderEye,pos.z)}:rig
        const line=aimSight(camera,sightRig,players.get(me.id)??me,{players,npcs,vehicles:cars,craft,poles:state.poles,debris:state.debris},sightScratch)
        const {target:aimed,point,cross,blocked}=line
        if(isGun(me.weapon)||isMelee(me.weapon)&&aim)view.zero={weapon:me.weapon,yaw,pitch:view.pitch,dx:line.dx,dy:line.dy}
        preview=guide.update(me,state,view,pos,t)
        const visible=(!preview||me.weapon===WEAPON.GRENADE_LAUNCHER)&&abs(cross.z)<1&&abs(cross.x)<1&&abs(cross.y)<1
        if(reticle.style.visibility!==(visible?'':'hidden'))reticle.style.visibility=visible?'':'hidden'
        if(visible){
          positionMarker(reticle,50,50)
          if(obstruction&&blocked&&abs(point.z)<1&&abs(point.x)<1&&abs(point.y)<1){
            showBlock=true
            positionMarker(obstruction,(1+point.x)*50,(1-point.y)*50)
          }
          if(strikeDot&&performance.now()<impactUntil){
            const actual=mark.copy(lastRound).project(camera)
            showHit=abs(actual.z)<=1&&abs(actual.x)<=1&&abs(actual.y)<=1
            if(showHit)positionMarker(strikeDot,(1+actual.x)*50,(1-actual.y)*50)
          }
        }
        const zoom=scope
        const spread=dispersion(me,me.weapon,aim,baseOf(me.weapon)===4)
        const footprint=spread*cssHeight/(4*Math.tan(camera.fov*PI/360))
        const radius=Math.round(max(footprint,aim?5+kick*100:9+kick*210))
        if(reticle.dataset.radius!==String(radius)){
          reticle.dataset.radius=radius
          reticle.style.setProperty('--focus',radius+'px')
        }
        markClass(reticle,'scoped',zoom)
        markClass(reticle,'aimed',aim)
        const caption=(blocked?(aim&&!rig.firstPerson?'槍線受阻 · Z 換肩　':'槍線受阻　'):'')+(aimed&&me.weapon!==WEAPON.GRENADE_LAUNCHER&&!smokeBetween(projectiles.values(),camera.position,line.end??aimed)?label(aimed)+'  '+aimed.hp+' HP':'')
        if(target.textContent!==caption)target.textContent=caption
      }
      else guide.group.visible=false
      if(obstruction&&obstruction.hidden===showBlock)obstruction.hidden=!showBlock
      if(strikeDot&&strikeDot.hidden===showHit)strikeDot.hidden=!showHit
      punch*=Math.exp(-21*dt)
      const smooth=1-Math.exp(-19*dt)
      const elapsed=view.received?max(0,min(.11,t-view.received/1000)):0
      const combatLimit=combatDistance(me,pos,camera.position,options.quality,aim,mount)
      const opticalLimit=view.magnification>1?min(camera.far,135*view.magnification):0
      steam.update(camera.position,t,state.npcs,view.tick,combatLimit)
      supplyModels.update(t,camera.position,combatLimit,frustum,state.supplyTimers,rear,view.photo?null:me,options.keys)
      for(const key of ['vehicles','craft','npcs','players','items','projectiles']){
        const group=key==='vehicles'?cars:key==='craft'?craft:key==='projectiles'?projectiles:key==='players'?players:key==='npcs'?npcs:state[key]
        for(const a of group.values()){
          if(a.site)continue
          if(a.kind==='smoke'||a.kind==='flame'){
            const old=models.get(a.id)
            if(old)old.m.visible=false
            continue
          }
          if(a.role&&heard.get(a.id)!==a.action){
            if(heard.has(a.id)&&reaction[a.action]){
              const d=hypot(a.x-camera.position.x,a.z-camera.position.z)
              if(d<10&&reaction[a.action]!=='scared')spatial(reaction[a.action],.75-d*.068,me,view.yaw,a,view.audioTime)
            }
            heard.set(a.id,a.action)
          }
          if(a.airCannon)continue // the pooled luminous trail is the projectile
          const self=a.id===me.id,item=key==='items'
          const dx=a.x-camera.position.x,dz=a.z-camera.position.z,d2=dx*dx+dz*dz
          const entry=models.get(a.id)
          if(a.ashed&&!a.hp){
            if(entry?.m.parent)world.remove(entry.m,entry.shade)
            continue
          }
          bounds.center.copy(a);bounds.center.y+=1
          bounds.radius=key==='craft'?max(7,craftStats[a.kind].radius):
            key==='vehicles'?(a.kind==='semi'&&!a.mode?10:max(5,vehicleStats[a.kind].radius)):a.vehicle?4:2.5
          if(a.escorts?.length)bounds.radius+=150
          const occupied=a.seats?.some(id=>id&&players.has(id))
          const baseLimit=actorRange(key,a,occupied,combatLimit,camera.far)
          const limit=item||key==='projectiles'?baseLimit:max(baseLimit,opticalLimit)
          let hiddenActor=d2>limit*limit||!frustum.intersectsSphere(bounds)&&!(cabin&&mirror.frustum.intersectsSphere(bounds))
          if(hiddenActor&&a.detached){
            bounds.center.copy(a.detached)
            hiddenActor=bounds.center.distanceTo(camera.position)>limit||!frustum.intersectsSphere(bounds)&&!(cabin&&mirror.frustum.intersectsSphere(bounds))
          }
          const aboard=exterior&&(a.id===me.vehicle||a.vehicle===me.vehicle)
          if(!self&&!aboard&&hiddenActor){
            // Return hidden skeletons after a grace period. A passing resident
            // must not keep an uploaded bone texture for the lifetime of the room.
            if(entry&&key==='npcs'&&!a.webbed&&!a.transfer&&
              (d2>max(145,limit+45)**2||t-entry.lastSeen>2.5)){
              releaseModel(a.id,entry)
              continue
            }
            if(entry?.m.userData.localSight)allowSight(entry.m,false)
            if(entry?.m.parent)world.remove(entry.m,entry.shade)
            continue
          }
          const dist=Math.sqrt(d2),record=entry??make(a,key),{m,shade}=record
          record.lastSeen=t
          if(!m.parent){world.add(m,shade);m.position.copy(a)}
          const hiddenMount=!view.photo&&rig.concealed&&(a.id===rig.concealed||a.vehicle===rig.concealed)
          m.visible=!hiddenMount&&!(key==='projectiles'&&a.field)&&!(self&&rig.hideSelf&&!view.photo)
          if(thermal&&!self&&a.hp&&m.visible&&(key==='players'||key==='npcs')&&
            !smokeBetween(projectiles.values(),camera.position,a))heatSources.push(m)
          const frame=a.transferPose
          const pulled=a.dragged&&cars.get(a.dragged.id)
          const drag=pulled&&driverPose(a.dragged,pulled,parkTime)
          shade.visible=drag?drag.pull>.58:frame?frame.phase<.46:!a.vehicle&&!a.attraction&&!a.rideId&&!a.sailing&&key!=='projectiles'
          let goal=self?pos:spiderOrigin(a),angle=self&&!seated?yaw:a.yaw||0
          if(frame){
            angle=frame.yaw
            if(self&&view.pos)view.pos.bodyYaw=angle
          }else if(key==='players'&&!seated&&!a.vehicle&&!a.attraction&&self){
            pos.bodyYaw=faceTravel({...a,yaw,bodyYaw:pos.bodyYaw,walkX:pos.walkX,walkZ:pos.walkZ,aim:aim||!!view.gun||!!view.swing,rollLeft:pos.rollLeft},dt)
            angle=pos.bodyYaw
          }else if(key==='players'&&!a.vehicle)angle=a.bodyYaw??angle
          const rideId=frame?a.transfer.id:drag?a.dragged.id:a.vehicle
          const ride=rideId&&(cars.get(rideId)??craft.get(rideId))
          if(ride){
            goal=frame??drag??(self?pos:seatPose(ride,a.seat))
            angle=goal.yaw
            const {pitch,lean}=vehiclePose(ride,seatRotation)
            const tilt=frame?.seatMix??drag?.seatMix??1
            m.rotation.set(pitch*tilt,angle,lean*tilt,'YXZ')
          }else if(key==='npcs'||key==='players'){
            m.rotation.x=m.rotation.z=0
          }
          if(a.attraction||a.rideId){
            goal=self?cabinPose:ridePose(a.attraction||a.rideId,parkTime,a.cabin)
            angle=goal.yaw
            m.rotation.set(-goal.pitch,angle,goal.roll,'YXZ')
          }
          const blend=a.attraction||a.rideId||a.sailing||self||track[key]||m.position.distanceToSquared(goal)>20?1:smooth
          m.position.lerp(goal,blend)
          if(key==='craft'&&a.kind==='boat')m.position.y+=a.heave||0
          m.rotation.y=lerpAngle(m.rotation.y,angle,blend)
          if(key==='craft'||a.kind==='bolt'||a.web||a.bomb||a.plasma)m.rotation.set(-(a.pitch||0),angle,a.bank||0,'YXZ')
          if(key==='vehicles'){
            m.rotation.order='YXZ';m.rotation.z=a.roll||0
            if(a.roll)m.position.y=a.y+rollLift(a)
          }
          updateShadow(record,a)
          if(item){
            m.position.y=a.y+.38+.09*sin(t*2.2+a.z)
            m.rotation.y=t*1.25
          }
          if(m.visible||self){
            // Each entity owns its scratch pose. Sparse snapshots can drop any field.
            const cabin=(key==='vehicles'||key==='craft')&&isTitan(a.kind)
            let pose=record.pose
            for(const k in pose)if(!Object.hasOwn(a,k))delete pose[k]
            for(const k in a)pose[k]=a[k]
            if(a.kind==='salvo'&&a.id===mountId&&rig.firstPerson&&!transfer&&!view.photo&&!view.rear&&isGunner(a,me))
              pose.localOptic=true
            if((key==='vehicles'||key==='craft')&&boardings.has(a.id)){
              const move=pose.boarding=boardings.get(a.id)
              const hinge=(move.side>0?1:0)+(move.seat>=2?2:0)
              if(move.style==='door'||vehicleStats[a.kind]?.cab)pose['door'+hinge]=doorRemaining(move.phase,a.kind)
            }
            if(drag)Object.assign(pose,{dragPose:drag,x:drag.x,y:drag.y,z:drag.z,yaw:drag.yaw})
            if((key==='players'||key==='npcs')&&!a.vehicle&&!a.swimming&&!a.attraction&&!a.rideId&&a.hp&&a.y>-.5)
              pose.footLift=sectors.footLift
            if(a.action&&(elapsed||a.sampleAge!=null)){
              pose.age=self?a.age+elapsed:a.sampleAge??a.age+elapsed
              pose.hit=max(0,a.hit-elapsed)
            }
            // The maintenance line controls position. Use the swimming rig below
            // the surface without turning on free-swim physics or rescue.
            if(key==='players'&&a.y<-.5&&(a.transit?.type==='dive'||a.transit?.type==='tube')){
              pose.swimming=true
              pose.age=max(0,parkTime-(a.transit.start??0))
            }
            if(key==='players'&&a.reload)Object.assign(pose,{reload:max(0,a.reload-elapsed)})
            if(self&&!seated&&a.hp&&view.draw&&view.draw.id!==a.weapon)Object.assign(pose,{stowing:max(0,min(1,(t-view.draw.start)/.11))})
            if(self&&!seated&&view.reloadCue?.weapon===a.weapon&&!a.reload){
              const remain=reloadDuration(a.weapon,me.inventory?.[a.weapon])-(t-view.reloadCue.start)
              if(remain>0)Object.assign(pose,{reload:remain,action:'reload'})
            }
            if(self&&!seated&&view.motor&&a.weapon===WEAPON.GATLING&&!a.overheat)
              Object.assign(pose,{spin:max(a.spin||0,min(1,(t-view.motor)/.45))})
            if(ride)Object.assign(pose,{speed:ride.speed,braking:ride.braking,steer:max(-1,min(1,ride.steer??(ride.spin||0)/2.7)),
              seatLoad:ride.dive==null?undefined:ride.dive*21,
              gearPull:a.seat===0?models.get(ride.id)?.m.userData.gearPull||0:0})
            const deck=ride&&deckPose(ride,a.seat)
            if(deck){
              Object.assign(pose,{vehicle:null,weapon:0,speed:deck?.[5]||0,action:deck?.[5]?'walk':'idle',aim:false})
            }
            if(self&&!seated)Object.assign(pose,{yaw:angle,aim,pitch:view.pitch,crouch:pos.crouch??a.crouch,airborne:pos.airborne??a.airborne,vy:pos.vy??a.vy})
            if(self&&a.rideGun)Object.assign(pose,{yaw:angle,gunYaw:yaw,aim,pitch:view.pitch})
            if(self&&(!seated||a.rideGun)&&a.hp&&view.gun&&view.gun.weapon===a.weapon&&!view.gun.cancelled){
              const age=max(0,t-view.gun.start)
              // A delayed snapshot must not restart an already played arm kick.
              if(a.action==='shoot'||age<.26&&!a.reload&&!a.hit&&a.action!=='dodge')Object.assign(pose,{action:'shoot',age})
            }
            const swing=self&&view.swing
            if(swing&&a.hp&&!seated&&swing.weapon===a.weapon){
              const age=swingAge(swing,t)
              if(isThrowable(a.weapon)){
                if(age<.46&&!a.hit&&a.action!=='cancel')Object.assign(pose,{action:'throw',primed:false,age})
                else view.swing=null
              }else if(age<(isMelee(swing.weapon)?swingDuration(swing.weapon,swing.heavy):.32)&&(!a.hit||isMelee(swing.weapon))&&!(swing.confirmed&&a.age<.08&&age>.18&&a.action==='shoot')){
                if(a.action==='shoot')swing.confirmed=true
                Object.assign(pose,{stop:swing.stop,action:isGun(a.weapon)?'shoot':swing.heavy?'heavy':'punch',age,combo:swing.combo})
              }else view.swing=null
            }
            if(cabin)pose.cabin=a.id===mountId&&rig.firstPerson&&!view.photo&&(!transfer||transfer.phase>.4)
            const entering=key==='vehicles'?a.seats.findIndex(id=>(state.npcs.get(id)??state.players.get(id))?.action==='enter'):
              key==='craft'&&a.id===mountId&&rig.firstPerson?me.transfer?.seat??me.seat:-1
            if(key==='players'&&!frame&&!a.vehicle&&a.hp&&(isGun(a.weapon)||pose.crouch)&&(self||dist<22)){
              const y=pose.yaw,p=pose.pitch||0
              end.copy(m.position);end.y+=eyeHeight(pose)
              bore.set(sin(y)*cos(p),sin(p),cos(y)*cos(p))
              Object.assign(pose,{muzzleGap:traceWall(end,bore,.045)})
            }
            if(self&&rig.firstPerson&&!frame&&a.hp&&!a.attraction&&(!seated||a.rideGun)&&!view.photo&&!a.parachute&&!pose.swimming){
              overlay=!(isSniper(a.weapon)&&aim&&!a.reload)
              if(overlay)hands.update({...pose,inventory:me.inventory,reload:pose.reload||0},t,dt,camera.aspect,localFlash??confirmedFlash)
            }
            if(key==='players'&&!a.vehicle&&!frame){
              pose.yaw=angle
              if(self)pose.rollLeft=pos.rollLeft||0
              if(self&&pose.rollLeft)Object.assign(pose,{action:'dodge',rollYaw:pos.rollYaw,reload:0})
              if(!self&&view.gestures)pose=view.gestures.pose(pose,t)
            }
            // Position, yaw and seat transforms have already been applied.
            // Only idle unarmed extras can reuse a distant skeletal pose.
            const idle=economy&&key==='npcs'&&!a.vehicle&&!frame&&!drag&&!a.weapon&&a.hp>0&&
              !a.hit&&!a.aim&&a.action==='idle'&&dist>42&&!aim&&!thermal&&!cabin&&!rear
            const animate=!idle||!record.wasIdle||t>=record.nextPose
            record.wasIdle=idle
            if(animate)record.nextPose=t+(pressure?.14:.09)
            const contact=animate&&m.userData.update?.(pose,t,dt,dist,entering,(key==='vehicles'||key==='craft')&&Number.isFinite(view.tick)?view.tick/30:t,cars)
            if((key==='vehicles'||key==='craft')&&!(a.id===mountId&&rig.firstPerson)&&!foreground.has(a.id))markers.add(a,m,dist)
            if(self&&frame&&rig.firstPerson&&!view.photo){
              if(frame.phase<.126&&isGun(a.weapon)){
                overlay=true
                hands.update({...pose,vehicle:null,aim:false,stowing:easePhase(frame.phase,.01,.126)},t,dt,camera.aspect)
              }else{
                const driver=frame.pullTarget&&ride?driverPose(a.transfer,ride,parkTime):null
                drivingHands.board(m,frame,camera,driver)
              }
            }
            if(self&&!seated&&a.hp&&!pose.airborne){
              if(contact?.land)sound('land',min(1,contact.land/5),view.audioTime)
              else if(contact?.step)footstep(a,(view.tick||0)/30,pose.crouch?.5:1,view.audioTime)
            }
            if(a.webbed&&a.hp&&!a.vehicle){
              if(!m.userData.wrap){m.userData.wrap=webWrap();m.add(m.userData.wrap)}
              m.userData.wrap.visible=true
              m.userData.wrap.scale.y=a.crouch?.66:1
            }else if(m.userData.wrap)m.userData.wrap.visible=false
            // A single reversible pass avoids stacking ghost and sight materials.
            const local=self&&!!a.hp&&!rig.hideSelf&&!a.parachute&&!pose.swimming
            const obstructs=foreground.has(a.id)||foreground.has(a.vehicle)
            allowSight(m,!view.photo&&m.visible&&(local&&!seated&&!transfer||obstructs),self||!!mountId&&(a.id===mountId||a.vehicle===mountId))
          }
        }
      }
      confirmedFlash=null
      if(localFlash&&!rig.firstPerson)localMuzzle(pos,localFlash,me)
      prune(state)
    }
    markers.finish()
    debris(dt,me,view,state)
    if(sparks.length>beams.instanceMatrix.count){
      world.remove(beams);beams.dispose()
      beams=batch(sparks.length*2)
    }
    beams.count=halos.count=waves.count=blastCores.count=0
    for(let i=sparks.length-1;i>=0;i--){
      const s=sparks[i]
      if(!me||!s.fresh&&(s.life-=dt)<0){
        if(s.blast){if(blastPool.length<20)blastPool.push(s.mesh)}
        else free.push(s)
        sparks.splice(i,1)
        continue
      }
      s.fresh=false
      if(s.anchor){
        // Keep the confirmed impact fixed while the local predicted hull
        // continues to move through the short persistence of the pulse.
        const a=s.anchor,source=models.get(a.source)?.pose
        const pose=displayedBore(source,a)
        if(pose){
          muzzle.copy(pose.muzzle)
          end.set(a.tx,a.ty,a.tz)
          s.mesh.position.copy(muzzle)
          s.mesh.lookAt(end)
          s.mesh.scale.z=muzzle.distanceTo(end)
          s.mesh.position.lerp(end,.5)
        }
      }
      if(s.blast){
        if(blastCores.count===blastCores.instanceMatrix.count){
          const old=blastCores
          blastCores=batch(old.count*2,sphere)
          blastCores.instanceMatrix.array.set(old.instanceMatrix.array)
          blastCores.instanceColor.array.set(old.instanceColor.array)
          blastCores.count=old.count
          world.remove(old);old.dispose()
        }
        s.mesh.scale.setScalar(2*sin(s.life/.3*PI))
        s.mesh.updateMatrix()
        blastCores.setMatrixAt(blastCores.count,s.mesh.matrix)
        blastCores.setColorAt(blastCores.count++,flash)
        continue
      }
      if(s.wave){
        if(waves.count<waves.instanceMatrix.count){
          const fade=s.life/.31
          s.mesh.scale.setScalar(.22+s.radius*(1-fade*fade))
          s.mesh.updateMatrix()
          waves.setMatrixAt(waves.count,s.mesh.matrix)
          waves.setColorAt(waves.count++,tint.copy(s.color).multiplyScalar(fade*1.7))
        }
        continue
      }
      if(s.moving){
        s.mesh.position.addScaledVector(s.v,dt);s.v.y-=5*dt
        s.mesh.scale.z=max(.005,s.life*.7)
      }
      s.mesh.updateMatrix()
      if(s.glow){
        if(halos.count<halos.instanceMatrix.count){
          halos.setMatrixAt(halos.count,s.mesh.matrix)
          const gain=(s.color===molten?.92:s.color===aqua?.68:.19)*(s.forceLife?Math.min(1,s.life/.35)*2:s.life/.096)
          halos.setColorAt(halos.count++,tint.copy(s.color).multiplyScalar(gain))
        }
        continue
      }
      beams.setMatrixAt(beams.count,s.mesh.matrix)
      beams.setColorAt(beams.count++,s.color)
    }
    blastCores.visible=blastCores.count>0
    if(blastCores.visible)uploadInstances(blastCores)
    waves.visible=waves.count>0
    if(waves.visible)uploadInstances(waves)
    halos.visible=halos.count>0
    if(halos.visible)uploadInstances(halos)
    beams.visible=beams.count>0
    if(beams.visible){
      uploadInstances(beams)
    }
    let lens
    // Pre-draw the travel view with the same two frusta as gameplay.
    // Only warming the lobby view misses the city sectors behind the car.
    if(!me&&prepared&&prime===0){
      const slot=parked.findIndex(v=>v.kind==='apex')
      if(slot>=0){
        const v={...parked[slot],y:0,hp:1,speed:0}
        lens=camera.clone()
        lens.position.copy(seatPose(v,0));lens.position.y+=1.06
        lens.rotation.set(-.09,v.yaw+PI,0,'YXZ')
        mirror.update(v,true)
        animateCity(t,lens,undefined,0,mirror.frustum)
        const grip=drivingHands.root.clone()
        grip.visible=true
        const samples=[grip,spare.get(0),spare.get('v'+slot),shadow(3,5,false)]
        for(const m of samples){
          if(!m||uploads.includes(m))continue
          uploads.push(m)
        }
      }
    }
    // Upload upcoming assets below the city during the existing lobby pass.
    // Compiling shaders alone leaves vertex buffers and textures cold on first use.
    const measuring=beginProbe(t)
    try{
    for(const upload of uploads){
      if(upload.isInstancedMesh){upload.visible=true;upload.count=1}
      upload.position.set(0,-120,0)
      upload.traverse(m=>{if(m.isMesh)m.frustumCulled=false})
      menu.add(upload)
    }
    if(lens){
      mirror.capture(renderer,scene)
      renderer.render(scene,lens)
      mirror.draw(renderer)
      mirror.update(null,false)
    }
    animateCity(t,camera,me?(visualPosts===state.poles?state:{...state,poles:visualPosts}):undefined,me&&Number.isFinite(view.tick)?view.tick/30:0,rear,me?frustum:undefined,effects+pressure)
    roadFurniture(me?state.debris:null)
    updateBays(me?camera.position:null,state?.poles,dt)
    if(!me&&prepared&&prime<2){
      if(prime===1){hands.render(renderer);renderHeat.prime?.()}
      prime++
    }
    mirror.capture(renderer,scene)
    const density=scene.fog.density
    if(scope)scene.fog.density=density/(3*Math.sqrt(scopePower(view)))
    else if(me?.attraction==='wheel'){
      const height=min(1,max(0,(me.y-3)/28))
      scene.fog.density=density/(1+height*5)
    }
    else if(me&&view.magnification>1)scene.fog.density=density/Math.sqrt(view.magnification)
    // Keep the complete shader and geometry warm-up. The opaque movie
    // covers the lobby, so intermediate uploads need no full-screen shading.
    const covered=!me&&firstFrame&&globalThis.tnIntro?.active&&!prepared
    if(covered){renderer.setScissor(0,0,2,2);renderer.setScissorTest(true)}
    const priorFov=camera.fov
    experimentalFields(state,(view.tick??0)/30,fieldPreview,fieldPlayers,me?.id,view.pos)
    portals.draw(state,me,(view.tick??0)/30,gatePreview,options.steady)
    try{renderer.render(scene,camera)}finally{
      if(camera.fov!==priorFov){camera.fov=priorFov;camera.updateProjectionMatrix()}
      if(covered)renderer.setScissorTest(false)
      scene.fog.density=density
    }
    if(me)voidFx.draw(renderer,camera,t,options.steady)
    if(thermal)renderHeat(renderer,scene,camera,heatSources)
    if(overlay)hands.render(renderer)
    mirror.draw(renderer)
    }finally{
    if(measuring&&!gl.isContextLost())gl.endQuery(ext.TIME_ELAPSED_EXT)
    for(const upload of uploads){
      if(upload.isInstancedMesh){
        upload.position.set(0,0,0);upload.visible=false;upload.count=0
        const host=effectParents.get(upload)??world
        host.add(upload)
        continue
      }
      menu.remove(upload)
      if(upload.userData.previewOnly)upload.userData.dispose()
      upload.traverse(m=>{if(m.isMesh)m.frustumCulled=true})
    }
    uploads.length=0
    }
    metrics.pending=sectors.pending;metrics.build=sectors.buildMs
    metrics.calls=renderer.info.render.calls;metrics.triangles=renderer.info.render.triangles
    metrics.geometries=renderer.info.memory.geometries;metrics.textures=renderer.info.memory.textures
    metrics.programs=renderer.info.programs.length
    if(t-lastHeap>=1){metrics.heap=(performance.memory?.usedJSHeapSize??-1048576)/1048576;lastHeap=t}
    if(prepared&&prime===2&&!settling&&!failed&&sectors.coverReady!==false){
      settling=true
      Promise.all(compiles.splice(0)).then(finish,fail)
    }
    lastPaint=t
    firstFrame??=Math.round(performance.now())
    if(stats.hidden===!!options.stats)stats.hidden=!options.stats
    if(stamp==null){stamp=t;return}
    frames++
    if(options.stats)frameTimes.push(view.frameMs??dt*1000)
    if(t-stamp>=1){
      const {calls,triangles}=renderer.info.render
      if(options.stats){
        frameTimes.sort((a,b)=>a-b)
        const heap=performance.memory?.usedJSHeapSize
        stats.textContent=Math.round(frames/(t-stamp))+' FPS · p95 '+frameTimes[Math.floor(frameTimes.length*.95)].toFixed(1)+' ms · 最長 '+frameTimes.at(-1).toFixed(1)+' ms\n'+
          calls+' calls · '+triangles+' triangles\n'+renderer.info.memory.geometries+' geometries · '+renderer.info.memory.textures+' textures'+
          (heap?'\nJS heap ≈ '+(heap/1048576).toFixed(1)+' MiB':'')+
          '\n首頁首幀 '+firstFrame+' ms'+(me&&view.joinMs?' · 進房 '+view.joinMs+' ms':'')+
          '\n'+(document.fullscreenElement?'全螢幕':'視窗模式')
      }
      frameTimes.length=0
      frames=0;stamp=t
    }
  }
  return {render,resize,effect,waitForAssets,recover,metrics,ready}
}
