import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {makeCar} from '../public/cars.js'
import {followCamera} from '../public/camera.js'
import {stations,traverse,aimFromSight,direction} from '../public/gunnery.js'
import {craftSpecs,seatPose} from '../public/rules.js'
import {mountedInput} from '../mounted-guns.js'
import assert from 'node:assert/strict'
import test from 'node:test'

for(const kind of Object.keys(stations))test(kind+' • solo gunner centre clears the hull and traverses all four quadrants',t=>{
  const g=makeCar(kind),air=!!craftSpecs[kind]
  const v={id:'test',kind,hp:100,x:485,y:0,z:-833,yaw:0,seats:['pilot'],_:{}}
  const me={id:'pilot',seat:0,hp:100,vehicle:v.id,kind,_:{input:{}}}
  const cars=new Map(),craft=new Map()
  ;(air?craft:cars).set(v.id,v)
  const camera=new PerspectiveCamera(60,1.6,.05,700)
  let clear=0,blocked=0,ghost=0,worst=0
  const failures=[]
  for(const firstPerson of [false,true])for(const aim of [false,true])for(const distance of firstPerson?[1]:[.65,1,1.4])for(const yaw of [0,-.93,Math.PI/2,Math.PI])for(const pitch of [0,-.12,.23]){
    const view={aim,pitch,yaw,settings:{firstPerson,distance}},origin=seatPose(v,0)
    const rig=followCamera(camera)(origin,me,view,cars,1/60,craft)
    camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    if(!firstPerson&&!aim&&yaw===0&&pitch===0&&['mech','spider'].includes(kind)){
      const floor=new Vector3().copy(v).project(camera)
      assert.ok(floor.y>-.96 && floor.y<-.4,kind+' feet in frame at '+distance)
    }
    const ray=new Raycaster()
    ray.setFromCamera({x:0,y:0},camera)
    assert.ok(ray.ray.direction.distanceTo(direction(yaw,pitch))<1e-7)
    const motor={}
    let command
    for(let j=0;j<Math.max(36,Math.ceil(30*Math.PI/stations[kind].rate)+15);j++){
      const target=aimFromSight(v,camera.position,rig.dir,[],[],null),i={}
      me.pitch=pitch
      const delta=target.yaw-yaw
      mountedInput(me,i,{yaw,pitch,aimOffset:[Math.atan2(Math.sin(delta),Math.cos(delta)),target.pitch-pitch]})
      command=i
      traverse(v,i,motor,1/30,[],null)
    }
    if(v.limited){
      const {arc,low,high}=stations[kind]
      assert.ok(Math.abs(v.turret)<=arc&&v.elevation>=low&&v.elevation<=high)
      assert.ok(Math.abs(command.yaw)>arc||command.pitch<low||command.pitch>high,kind+' unexpected limit')
    }
    if(!v.limited)worst=Math.max(worst,v.trackError)
    g.position.copy(v)
    g.userData.update(v,1,1/60,rig.range,firstPerson?0:-1)
    g.updateMatrixWorld(true)
    if(rig.foreground.has(v.id))ghost++
    else if(ray.intersectObject(g.getObjectByName('coachwork')).length){
      blocked++;failures.push([firstPerson,aim,distance,yaw,pitch])
    }else clear++
  }
  t.diagnostic(JSON.stringify({kind,clear,ghost,blocked,worst,examples:failures.slice(0,2)}))
  assert.equal(blocked,0)
  assert.ok(clear>=74)
  assert.ok(worst<.01)
  g.userData.dispose()
})

// Check normal forward shots separately from intentionally limited traverse
// (e.g. a fixed-wing nose gun cannot shoot back through the fuselage).
for(const kind of Object.keys(stations))test(kind+' · clear forward sight matches the simulated impact dot',()=>{
  const air=!!craftSpecs[kind],map=new Map(),empty=new Map()
  const v={kind,id:'v',x:kind==='frigate'?-1250:500,z:kind==='salvo'?-932:-840,y:air?36:0,yaw:0,hp:100,seats:['p'],grounded:!air,_:{}}
  const me={kind,id:'p',hp:100,vehicle:v.id,seat:0,_:{input:{}}}
  map.set(v.id,v)
  for(const firstPerson of [false,true])for(const aim of [false,true]){
    for(const pitch of kind==='falcon'||kind==='seawolf'||kind==='sub'?[-.035,-.06,-.1]:kind==='frigate'?[-.05,-.12,-.22]:kind==='salvo'?[0,-.04]:air?[-.4,-.75,-1.15]:[-.14,-.22]){
      const camera=new PerspectiveCamera(60,1.6,.05,700)
      const yaw=0,view={yaw,pitch,aim,settings:{firstPerson,distance:1}}
      const rig=followCamera(camera)(seatPose(v,0),me,view,air?empty:map,1/30,air?map:empty)
      const close=new PerspectiveCamera(60,1.6,.05,700)
      const zoom=followCamera(close)(seatPose(v,0),me,{...view,magnification:4},air?empty:map,1/30,air?map:empty)
      assert.ok(camera.position.distanceTo(close.position)<1e-9&&rig.dir.distanceTo(zoom.dir)<1e-9)
      const size=fov=>Math.tan(fov*Math.PI/360)
      assert.ok(Math.abs(size(rig.fov)/size(zoom.fov)-4)<1e-9)
      camera.fov=rig.fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const motor={},sight=()=>aimFromSight(v,camera.position,rig.dir,[],[],null)
      me.pitch=pitch
      for(let j=0;j<Math.max(36,Math.ceil(30*Math.PI/stations[kind].rate)+15);j++){
        const goal=sight(),input={}
        mountedInput(me,input,{yaw,pitch,aim,aimOffset:[goal.yaw,goal.pitch-pitch]})
        traverse(v,input,motor,1/30,[],null)
      }
      const hit=sight(),point=new Vector3().copy(hit.impact).project(camera)
      const pixels=Math.hypot(point.x*864,point.y*540)
      assert.ok(!v.limited&&v.extension===1&&pixels<1,JSON.stringify({kind,firstPerson,aim,pitch,pixels}))
    }
  }
})

// Use the actual chase/visor camera and packet validation. A HUD-only change
// cannot pass this check: project the ray traced from the physical muzzle.
for(const kind of ['mech','spider','tank','railtank','apc','military']){
  test(kind+' · steep shots reach the reticle on wide and narrow displays',t=>{
    let worst=0,count=0
    for(const aspect of [.5,1.6])for(const firstPerson of [false,true])for(const aim of [false,true])
    for(const pitch of [-.6,-.8,-1,-1.18])for(const yaw of [0,Math.PI/2,-Math.PI/2,Math.PI])
    for(const coax of kind==='tank'?[false,true]:[false]){
      const v={id:'v',kind,hp:100,x:500,y:0,z:-840,yaw:0,coax,seats:['pilot']}
      const me={id:'pilot',seat:0,hp:100,vehicle:v.id,kind,pitch,_:{input:{}}}
      const camera=new PerspectiveCamera(60,aspect,.05,700)
      const view={yaw,pitch,aim,magnification:4,settings:{firstPerson,distance:1}}
      const rig=followCamera(camera)(seatPose(v,0),me,view,new Map([[v.id,v]]),1/30,new Map())
      camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
      const sight=()=>aimFromSight(v,camera.position,rig.dir,[],[],null)
      const motor={}
      for(let j=0;j<45;j++){
        const target=sight(),i={},d=target.yaw-yaw
        mountedInput(me,i,{yaw,pitch,aim,coax,aimOffset:[Math.atan2(Math.sin(d),Math.cos(d)),target.pitch-pitch]})
        traverse(v,i,motor,1/30,[],null)
      }
      const {impact,end}=sight(),point=new Vector3().copy(impact).project(camera)
      const pixels=Math.hypot(point.x*aspect*540,point.y*540)
      assert.ok(!v.limited&&v.extension===1&&pixels<1&&new Vector3().copy(impact).distanceTo(end)<.02,
        JSON.stringify({kind,aspect,firstPerson,aim,pitch,yaw,coax,pixels}))
      worst=Math.max(worst,pixels);count++
    }
    t.diagnostic(JSON.stringify({kind,count,worst}))
  })
}

test('gunship follows the sight through both pod handoffs including the tail',()=>{
  const v={kind:'gunship',x:500,z:-840,y:130,yaw:0,hp:100,seats:['p'],grounded:false,extension:1}
  const camera={x:v.x,y:v.y+1,z:v.z},motor={}
  for(const angle of [0,90,172,180,-172,-90,-7,0,7,90]){
    const optical=direction(angle*Math.PI/180,-.43)
    const sight=()=>aimFromSight(v,camera,optical,[],[],null)
    for(let i=0;i<42;i++){
      const {yaw,pitch}=sight()
      traverse(v,{yaw,pitch,optical},motor,1/30,[],null)
    }
    const {end,impact,pose}=sight()
    assert.ok(new Vector3().copy(end).distanceTo(impact)<.05,'azimuth '+angle)
    if(Math.abs(optical.x)>.08)assert.ok((pose.pivot.x-v.x)*optical.x>0)
  }
})
