import test from 'node:test'
import assert from 'node:assert/strict'
import {supportHeight} from '../public/locomotion.js'
import {carTop,traceCar,traceGlass,seatPose,traceActor,cameraCar} from '../public/rules.js'
import {paneHits} from '../mounted-guns.js'
import {World} from '../sim.js'
import {isPressVan} from '../public/beiping.js'

test('Beiping · two frog-driven vans cruise opposing lanes, deferring occupied spawns',()=>{
  const w=new World(),p=w.add('p','solo')
  const step=n=>{for(let i=0;i<n;i++)w.step(1/30)}
  const vans=s=>s.vehicles.filter(v=>isPressVan(v.id)).sort((a,b)=>a.id.localeCompare(b.id))
  Object.assign(p,{x:170.4,y:0,z:-485.65})
  step(5)
  assert.deepEqual(vans(w).map(v=>v.id),['vPress2'])
  Object.assign(p,{x:146,z:-489})
  step(25)
  const start=vans(w.snapshot())
  assert.deepEqual(start.map(v=>v.id),['vPress1','vPress2'])
  step(150)
  const s=w.snapshot(),moving=vans(s)
  assert.equal(moving.length,2)
  assert.ok(moving[0].x<start[0].x-20&&moving[1].x>start[1].x+20)
  assert.ok(moving[1].z-moving[0].z>8)
  for(const v of moving){
    const driver=s.npcs.find(n=>n.id===v.seats[0])
    assert.equal(driver.job,'pressDriver')
    assert.equal(driver.vehicle,v.id)
    assert.ok(!driver.form||driver.form==='pink'||driver.form==='frog')
  }
})

test('Beiping · front and side panes protect the crew once, posters block fire and the chase camera',()=>{
  const ordinary={id:'vArmored',kind:'armored',x:0,y:0,z:0,yaw:0,hp:805,seats:['n',null],broken:0}
  for(const id of ['vPress1','vPress2']){
    const v={...ordinary,id},w={events:[]}
    const n={...seatPose(v,0),vehicle:id,kind:v.kind,role:'driver',hp:100,seat:0,yaw:0}
    for(const [x,y,z,pane] of [[6,1.7,n.z,2],[-6,1.9,n.z,1],[n.x,1.9,6,0]]){
      const o={x,y,z},d=pane?{x:-Math.sign(x),y:0,z:0}:{x:0,y:0,z:-1}
      const {dist}=traceActor(o,d,n,v)
      assert.ok(dist<traceCar(o,d,v))
      const end={x:x+d.x*dist,y,z:z+d.z*dist}
      assert.equal(paneHits(w,o,end,[v],{target:n}),.5)
      assert.equal(w.events.at(-1).pane,pane)
      assert.equal(paneHits(w,o,end,[v],{target:n}),1)
    }
    assert.equal(w.events.length,3)
    assert.equal(v.broken,7)
    v.broken=0
    for(const [y,z] of [[1.95,.69],[3.15,-.86],[3.89,-.86]]){
      const o={x:6,y,z},d={x:-1,y:0,z:0}
      assert.ok(traceCar(o,d,v)<6)
      assert.ok(cameraCar(o,d,v)<6)
      assert.deepEqual(traceGlass(o,{x:0,y,z},[v]),[])
    }
  }
  const o={x:6,y:1.95,z:.69}
  assert.equal(traceGlass(o,{...o,x:0},[ordinary]).length,1)
  assert.equal(traceCar(o,{x:-1,y:0,z:0},ordinary),Infinity)
})

test('parked press van landing uses the horn crown, printed box and cab at every heading',()=>{
  for(const id of ['vPress1','vPress2','vArmored'])for(let i=0;i<16;i++){
    const yaw=i*Math.PI/8,s=Math.sin(yaw),c=Math.cos(yaw)
    const v={id,kind:'armored',x:420,y:0,z:-940,yaw,hp:120,speed:0}
    const vehicles=new Map([[id,v]])
    for(const [u,t,h] of [[0,-.86,4.35],[0,-1.836,4.35],[0,.116,4.35],[.78,-.86,3.59],[0,2.21,2.37]]){
      const p={x:v.x+u*c+t*s,z:v.z-u*s+t*c,y:6,airborne:true,vy:-8}
      const actual=p.y-traceCar(p,{x:0,y:-1,z:0},v)
      if(isPressVan(id))assert.ok(Math.abs(actual-h)<1e-6)
      assert.ok(Math.abs(carTop(v,p.x,p.z)-actual)<1e-6,id+' top '+t)
      assert.ok(Math.abs(supportHeight(p,p.y,null,vehicles)-actual)<1e-6,id+' feet '+t)
    }
  }
})
