import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Vector3} from 'three'
import {followCamera,poseTrack} from '../public/camera.js'
import {gunPose,stabilizeSight,traverse,aimFromSight} from '../public/gunnery.js'
import {craftSpecs,seatPose} from '../public/rules.js'
import {mountedInput} from '../mounted-guns.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {flies} from '../public/flight-input.js'
import {displayDrive} from '../public/driver-prediction.js'

const kinds=Object.keys(craftSpecs).filter(k=>flies(k)&&k!=='invert'),dt=1/30
function run(kind,{mag=4,turn=true,firstPerson=false,pitch=-.52,alt=70,aim=false,aspect=1.6,interval=2,follow=false,climb=false,sprint=false}={}){
  const v=parkedCraft({kind,x:kind==='mirage'?-1300:1300,y:alt,z:-700,yaw:0},700)
  Object.assign(v,{grounded:false,speed:craftSpecs[kind].speed,extension:1,rpm:1,mode:1,deploy:1})
  v.seats[0]='pilot'
  const me={id:'pilot',seat:0,hp:100,vehicle:v.id,kind,pitch,_:{input:{}}}
  const camera=new PerspectiveCamera(60,aspect,.05,700),cars=new Map(),craft=new Map(),followCam=followCamera(camera),track=poseTrack()
  const view={aim,pitch,yaw:0,magnification:mag,settings:{firstPerson,distance:1}}
  const motor={}
  let snapshot,server=0,hud=0,blocked=0,clear=0,openServer=0,openHud=0
  for(let j=0;j<75;j++){
    const x=turn&&j>=30?(j<43?.6:j<65?-.6:.6):0
    navigate(v,{z:1,x,jump:climb&&j>28&&j<50,flight:true,sprint},dt,[],()=>{},()=>true)
    if(follow)view.yaw=v.yaw
    craft.set(v.id,v)
    const rig=followCam(seatPose(v,0),me,view,cars,dt,craft)
    camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const sight=(body,age=0)=>aimFromSight(body,camera.position,rig.dir,[],[],null,age)
    const target=sight(v),input={},d=target.yaw-view.yaw
    mountedInput(me,input,{yaw:view.yaw,pitch,aim,aimOffset:[Math.atan2(Math.sin(d),Math.cos(d)),target.pitch-pitch]})
    traverse(v,input,motor,dt,[])

    // Server runs at 30 Hz. Interpolate remote poses, then apply local
    // driving prediction exactly as the renderer does between packets.
    if(j%interval===0)snapshot=Object.freeze({...v})
    const tick=j-j%interval,objects=new Map([[v.id,snapshot]])
    const visual=track(objects,j*dt,{tick,received:tick*dt*1000,syncHz:30/interval})
    displayDrive(visual,v)
    const shown=visual.get(v.id)
    assert.ok(stabilizeSight(shown,snapshot))
    const predicted=sight(shown,(j-tick)*dt)
    if(j<30)continue // allow initial gun traverse
    const pixels=({impact})=>{
      const point=new Vector3().copy(impact).project(camera)
      return Math.hypot(point.x*aspect*540,point.y*540)
    }
    assert.ok(!v.limited&&v.extension===1&&shown.extension===1)
    const actual=sight(v)
    assert.equal(predicted.obstructed,actual.obstructed)
    if(actual.obstructed){
      blocked++
      assert.ok(new Vector3().copy(predicted.impact).distanceTo(actual.impact)<.01)
    }
    if(!actual.obstructed){
      clear++
      openServer=Math.max(openServer,pixels(actual))
      openHud=Math.max(openHud,pixels(predicted))
    }
    server=Math.max(server,pixels(actual))
    hud=Math.max(hud,pixels(predicted))
  }
  return {server,hud,blocked,clear,openServer,openHud}
}

for(const kind of kinds)test(kind+' · high-speed flight keeps the projected bore near the optical centre',()=>{
  for(const options of [
    {turn:false},{mag:1},{},{pitch:0,sprint:true,alt:170},{pitch:-.8,firstPerson:true},
    {pitch:-1.18,climb:true},{pitch:-1.18,climb:true,firstPerson:true,aim:true},
    {follow:true,sprint:true},{aspect:.62},{interval:1,aim:true,pitch:-.8}
  ]){
    const {openServer:server,openHud:hud,clear}=run(kind,options)
    assert.ok(clear>=44,JSON.stringify({kind,options,clear}))
    assert.ok(server<12&&hud<12,JSON.stringify({kind,options,server,hud}))
  }
})

test('voidwalker · fast yaw displays the intervening facade on the precise obstructed frame',()=>{
  const {server,hud,blocked}=run('voidwalker',{follow:true,sprint:true})
  assert.equal(blocked,1)
  assert.ok(server>12&&Math.abs(server-hud)<.1)
})

for(const kind of ['jet','skycar','hoverbike'])test(kind+' · turning under the roofline marks intervening cover at the actual impact',()=>{
  const {server,hud,blocked}=run(kind,{pitch:0,sprint:true})
  assert.ok(blocked>0&&server>12&&Math.abs(server-hud)<.1)
})

test('do not project a stale seat, a replay object or a blocked barrel into a clear shot',()=>{
  const source=Object.freeze({kind:'gunship',id:1,seats:['pilot','gunner'],x:1300,y:70,z:-700,
    yaw:0,turret:.12,elevation:0,extension:0})
  const body={...source,yaw:.04,extension:1}
  assert.ok(!stabilizeSight(source,source))
  assert.ok(!stabilizeSight({...body,seats:['pilot']},source))
  assert.ok(stabilizeSight(body,source))
  assert.ok(Math.abs(body.turret-.08)<1e-8)
  const before=gunPose(body)
  const sight=aimFromSight(body,{x:1300,y:70,z:-710},{x:0,y:0,z:1},[],[],null,dt)
  assert.deepEqual(sight.pose,before)
  assert.equal(body.extension,0)
})
