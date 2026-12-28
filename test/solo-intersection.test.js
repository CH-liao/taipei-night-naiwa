import test from 'node:test'
import assert from 'node:assert/strict'
import {drive,resetDrive,velocity,impact} from '../public/driving.js'
import {roadSpecs} from '../public/rules.js'
import {roadSweep,roadSample} from '../public/road-step.js'

const dt=1/30
for(const [kind,s] of Object.entries(roadSpecs))test('powered right and left turns, wall contact and continuous driving · '+kind,()=>{
  const car=()=>{
    const v={x:0,y:0,z:0,yaw:0,kind,hp:s.hp,surface:'asphalt'}
    resetDrive(v)
    v.speed=Math.min(40/3.6,s.speed)
    return v
  }
  for(const x of [-1,1]){
    const v=car()
    for(let i=0;i<180&&-x*v.yaw<Math.PI/2;i++){
      drive(v,{x,z:1},dt)
      assert.ok(v.speed>1)
    }
    assert.ok(-x*v.yaw>=Math.PI/2)
  }
  for(const scrape of [true,false]){
    const v=car()
    v.lateral=scrape?2:0
    const hit=impact(v,null,scrape?{nx:-1,nz:0}:{nx:0,nz:-1})
    assert.equal(hit.face,scrape?'scrape':'front')
    assert.deepEqual([v.x,v.z],[0,0])
    if(scrape)assert.ok(v.speed>0&&v.lateral<0)
    else assert.ok(v.speed<0)
    for(let i=0;i<60;i++){
      const old={...v}
      drive(v,{z:1},dt)
      const vel=velocity(v),sweep=roadSweep(v,old,dt)
      for(let j=0;j<sweep.steps;j++){
        const q=roadSample(v,old,sweep,j,dt,vel)
        assert.ok(Math.hypot(v.x-q.x,v.z-q.z)<=.321)
      }
    }
    assert.ok(v.z>0)
  }
})
