import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {ground} from '../public/map.js'
import {decor} from '../public/world-regions.js'
import {roadJump} from '../public/roadside.js'
import {blockedByWall,resetDrive} from '../public/driving.js'
import {terrainHit,roadSpecs} from '../public/rules.js'
import {stuntLanes,stuntLabels,stuntSurface,jumpGravity} from '../public/stunts.js'
import {drawStunts} from '../public/stunts-art.js'

test('stunt track rendering, tyre height and shot contact share the same curved profiles',()=>{
  const signs=new Set()
  const finite=(...values)=>assert.ok(values.every(v=>typeof v==='boolean'||Number.isFinite(v)))
  const kit={trackBox:finite,light:finite,moving:finite,
    panel(x,y,z,w,h,label,yaw){finite(x,y,z,w,h,yaw);signs.add(label)},
    quad(x,z,w,d,at,c){
      for(const i of [-1,1])for(const j of [-1,1]){
        const a=x+w*i/2,b=z+d*j/2
        finite(x,z,w,d,at(a,b),c)
        assert.ok(Math.abs(at(a,b)-ground(a,b))<.04)
      }
    }}
  for(const o of decor)if(o.kind==='stunts')drawStunts(o,kit)
  assert.deepEqual(signs,new Set(stuntLabels))
  for(const {z,dir} of stuntLanes){
    let last=0
    for(let x=1;x<174;x+=.25){
      const y=ground(x,z)
      assert.equal(y,stuntSurface(x,z))
      assert.ok(Math.abs(y-last)<.06)
      assert.ok(!blockedByWall({x,y,z,yaw:dir*Math.PI/2,kind:'apex'},roadSpecs.apex))
      if(x%3===0)assert.ok(Math.abs(terrainHit({x,y:8,z},{x:0,y:-1,z:0},9)-(8-y))<.001)
      last=y
    }
  }
})

test('landing distance is measured between the lip and touchdown, independent of tick rate',()=>{
  for(const {lip,dir,z,height,run} of stuntLanes.filter(l=>l.lip!=null)){
    for(const hz of [30,60,120]){
      const dt=1/hz,speed=32
      const v={x:lip-dir*1.87,z,speed,kind:'apex',_:{}}
      v.y=ground(v.x,z)
      let launches=0
      for(let i=0;i<hz*2;i++){
        const old={x:v.x,z,y:v.y}
        v.x+=dir*dt*speed
        v.y=ground(v.x,z)
        const flying=v.lift>0
        roadJump(v,old,{},dt)
        if(!flying&&v.lift>0)launches++
        assert.ok(v.y>=ground(v.x,z)-1e-8)
      }
      const up=Math.min(6.8,2*height/run*speed)
      const flight=(up+Math.sqrt(up**2+2*jumpGravity*height))/jumpGravity
      assert.equal(launches,1)
      assert.ok(Math.abs(v._.stuntDistance-speed*flight)<.035)
      assert.equal(v.lift,0)
      assert.ok(v._.bounce<0)
    }
  }
})

test('server cars, buggies and superbikes clear both jumps once and follow all five waves',()=>{
  for(const {z,dir,lip} of stuntLanes)for(const kind of ['apex','buggy','superbike']){
    const w=new World(),driver=w.add('solo','solo')
    const car=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats[0])
    w.vehicles=[car];w.craft=[];w.npcs=[];w.actors=[driver]
    resetDrive(car)
    const hp=roadSpecs[kind].hp
    Object.assign(car,{kind,hp,x:dir===1?3:171,y:0,z,yaw:dir*Math.PI/2,seats:[null],speed:28})
    w.board(driver,car,0,true)
    let launches=0,bounce=0,peak=0
    for(let i=0;i<190;i++){
      const flying=car.lift>0
      w.input(driver.id,{z:1,sprint:true})
      w.carStep(car,1/30)
      if(!flying&&car.lift>0)launches++
      peak=Math.max(peak,car.lift||0)
      bounce=Math.max(bounce,-car._.bounce||0)
      if((car.x-87)*dir>81)break
    }
    assert.ok((car.x-87)*dir>81,kind)
    assert.ok(!car.lift)
    assert.equal(car.hp,hp)
    assert.equal(launches,lip==null?0:1)
    if(lip!=null)assert.ok(peak>2&&bounce>0)
  }
})
