import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Vector3} from 'three'
import {followCamera,poseTrack} from '../public/camera.js'
import {stations,hasSecondary,stabilizeSight,traverse,aimFromSight} from '../public/gunnery.js'
import {roadSpecs,seatPose} from '../public/rules.js'
import {mountedInput} from '../mounted-guns.js'
import {drive,velocity,resetDrive} from '../public/driving.js'
import {displayDrive} from '../public/driver-prediction.js'

const kinds=Object.keys(stations).filter(kind=>roadSpecs[kind]),dt=1/30
function run(kind,{mag=4,turn=true,firstPerson=false,pitch=-.22,coax=false,aim=false,aspect=1.6,interval=2,follow=false,sprint=true}={}){
  const v={kind,id:'v',hp:100,x:kind==='fang'?610:500,y:0,z:-940,yaw:0,seats:['pilot'],extension:1,coax,_:{}}
  // A 384 m shot across the runway now clips the terminal roof. Keep
  // this unobstructed tracking pass aligned with the runway instead.
  if(kind==='salvo'||kind==='mammoth')v.yaw=Math.PI/2
  resetDrive(v)
  v.speed=roadSpecs[kind].speed
  const me={id:'pilot',seat:0,hp:100,vehicle:v.id,kind,pitch,_:{input:{}}}
  const camera=new PerspectiveCamera(60,aspect,.05,700),cars=new Map(),craft=new Map(),followCam=followCamera(camera),track=poseTrack()
  const view={aim,pitch,yaw:v.yaw,magnification:mag,settings:{firstPerson,distance:1}}
  const motor={}
  let snapshot,server=0,hud=0
  for(let j=0;j<75;j++){
    const x=turn&&j>=30?(j<43?.9:j<65?-.9:.9):0
    drive(v,{x,z:1,sprint},dt)
    const vel=velocity(v,dt)
    v.x+=vel.x*dt
    v.z+=vel.z*dt
    if(follow)view.yaw=v.yaw
    cars.set(v.id,v)
    const rig=followCam(seatPose(v,0),me,view,cars,dt,craft)
    camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const sight=(body,age=0)=>aimFromSight(body,camera.position,rig.dir,[],[],null,age)
    const target=sight(v),input={},d=target.yaw-view.yaw
    mountedInput(me,input,{yaw:view.yaw,pitch,aim,coax,aimOffset:[Math.atan2(Math.sin(d),Math.cos(d)),target.pitch-pitch]})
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
    server=Math.max(server,pixels(sight(v)))
    hud=Math.max(hud,pixels(predicted))
  }
  assert.ok(v.speed>roadSpecs[kind].speed*.45)
  return {server,hud}
}

for(const kind of kinds)test(kind+' · road gun stays on target at speed through steering reversals and 4x zoom',t=>{
  let worst=0
  for(const coax of hasSecondary(kind)?[false,true]:[false]){
    // Forward ports and the rocket pod have mechanical depression stops.
    const limited=['falcon','tractor','storm'].includes(kind)||kind==='fang'||kind==='salvo'||kind==='mammoth'
    for(const view of limited?[{pitch:.08,follow:true},{pitch:.035,follow:true,aim:true},{pitch:.08,turn:false}]:[
      {turn:false},{mag:1},{},{pitch:-.08},{pitch:-.8},{pitch:-.45,aim:true},
      {pitch:-1.18,aim:true,firstPerson:true},{pitch:-1.18,firstPerson:true,follow:true},
      {follow:true,aim:true,pitch:-.35},{aspect:.62,aim:true,pitch:-.65},{interval:1,sprint:false}
    ]){
      const {server,hud}=run(kind,{...view,coax})
      worst=Math.max(worst,server,hud)
      assert.ok(server<12&&hud<12,JSON.stringify({kind,coax,view,server,hud}))
    }
  }
  t.diagnostic(JSON.stringify({kind,worst}))
})

test('a weapon switch never carries the previous tank muzzle into the next prediction',()=>{
  const body={kind:'tank',id:1,seats:['driver'],coax:true,turret:.2,elevation:.1}
  assert.ok(!stabilizeSight(body,{...body,coax:false,turret:0}))
  assert.equal(body.turret,.2)
})
