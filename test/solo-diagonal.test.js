import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,resetDrive,velocity} from '../public/driving.js'
import {roadSweep,roadSample,roadConditions} from '../public/road-step.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {flightKeys,flies} from '../public/flight-input.js'
import {roadSpecs,craftSpecs,marine} from '../public/rules.js'
import {newCraft} from '../public/fleet-craft-data.js'

// Start on unobstructed pavement, open water or at flying height. Project
// actual displacement onto the driver's initial right and forward axes.
function travel(kind,x,z,hz,yaw,air,strafe=false){
  const road=roadSpecs[kind],water=marine(kind)
  const start={kind,x:water?-155.75:456,z:water?-648:-860,y:water?-.52:air?80:0,yaw}
  const v=road?{...start,hp:road.hp,seats:['driver']}:parkedCraft(start,0)
  if(road)resetDrive(v)
  else if(air)v.grounded=false
  const held=k=>k==='KeyW'?z>0:k==='KeyS'?z<0:strafe&&(k==='ControlLeft'||k==='ShiftLeft')
  const input={x,z,...flightKeys(kind,held)},dt=1/hz
  for(let i=0;i<.6*hz;i++){
    if(road){
      const old={x:v.x,y:v.y,z:v.z,yaw:v.yaw,hitch:v.hitch}
      roadConditions(v,0)
      drive(v,input,dt)
      const sweep=roadSweep(v,old,dt)
      for(let i=0;i<sweep.steps;i++)roadSample(v,old,sweep,i,dt,velocity(v))
    }else navigate(v,input,dt,[],()=>assert.fail(kind+' hit an obstacle'),()=>true)
  }
  const dx=v.x-start.x,dz=v.z-start.z
  return {right:dz*Math.sin(yaw)-dx*Math.cos(yaw),forward:dx*Math.sin(yaw)+dz*Math.cos(yaw),yaw:v.yaw}
}

for(const kind of [...Object.keys(roadSpecs),...Object.keys(craftSpecs)]){
  const air=flies(kind)&&kind!=='jet'&&!newCraft[kind]?.runway
  test(kind+' · W/S with A/D follows the selected side, including reverse',()=>{
    for(const flying of kind==='skycar'?[true,false]:[air]){
      for(const x of [-1,1])for(const z of [-1,1])for(const yaw of [0,.73,-1.5]){
        for(const hz of [30,60,120]){
          const {right,forward}=travel(kind,x,z,hz,yaw,flying)
          assert.ok(right*x>0&&forward*z>0,JSON.stringify({kind,x,z,hz,yaw,right,forward}))
        }
      }
    }
  })
  if(roadSpecs[kind]?.tracks)test(kind+' · A/D alone pivots without moving',()=>{
    for(const x of [-1,1]){
      const v=travel(kind,x,0,30,0,false)
      assert.ok(v.yaw*x<0)
      assert.equal(Math.hypot(v.right,v.forward),0)
    }
  })
}

test('strafe remains independent of reverse steering',()=>{
  for(const kind of ['heli','ufo','ufo2','skyfort','hovercar','hoverbike','tandem','gunship','jetpack']){
    for(const x of [-1,1]){
      const v=travel(kind,x,-1,30,0,true,true)
      assert.ok(v.right*x>0&&v.forward<0&&v.yaw===0,kind)
    }
  }
})
