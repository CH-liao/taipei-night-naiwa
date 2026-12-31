import {person} from '../public/people.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {cameraAnchor,followCamera} from '../public/camera.js'
import {fleetSpecs,rayBox} from '../public/rules.js'
import {shops,nearbyWalls,marinas,quaySignX,riversideTrees} from '../public/map.js'
import {PerspectiveCamera,Vector3} from 'three'
import {lookControl} from '../public/look.js'

test('shop canopies and projecting blades block the lens while the entrance stays open',()=>{
  for(const s of shops){
    if(s.type==='garage')continue
    const signs=nearbyWalls(s.x,s.z+4,8).filter(b=>b.shopSign&&Math.abs(b.x-s.x)<5)
    const hit=(dx,y)=>Math.min(...signs.map(b=>rayBox({x:s.x+dx,y,z:s.z+6},{x:0,y:0,z:-1},b)))
    assert.equal(signs.length,2,s.id)
    assert.ok(Math.abs(hit(0,3.2)-1.69)<1e-6,s.id)
    assert.ok(Math.abs(hit(s.type==='food'?-4.6:4.6,4.8)-1.25)<1e-6,s.id)
    assert.equal(hit(0,1.7),Infinity,s.id)
  }
})

// Start at the marker the user actually gets, facing the delivery. This
// catches roadside signs, the riverbank and roofs away from the origin.
test('chase lens clears street fixtures, the canal and cockpit at each of 60 delivery points',t=>{
  const peaks={},quay={}
  // With traffic at the first berth the delivery moves downstream. Test
  // the free berth as well, next to the hanging sign and the trees.
  for(const dock of [false,true])for(const kind of dock?['yacht','boat','catamaran','sub']:Object.keys(fleetSpecs).filter(k=>!fleetSpecs[k].facility)){
    const w=new World(),p=w.add('solo','local')
    if(dock){w.vehicles=[];w.craft=[];w.npcs=[]}
    const v=w.act(p.id,'callCraft',kind),e=w.events.findLast(e=>e.type==='craftDelivery')
    Object.assign(p,{x:e.x,z:e.z,y:e.y,yaw:Math.atan2(v.x-e.x,v.z-e.z)})
    const fleet=new Map(w.vehicles.map(a=>[a.id,a])),craft=new Map(w.craft.map(a=>[a.id,a]))
    const outside={...p}
    w.act(p.id,'enter')
    const plan=p.transfer
    assert.equal(plan?.id,v.id,kind)
    const record=dock?quay:peaks
    record[kind]=[]
    const entering={...p}
    for(let i=0;i<301&&p.transfer;i++)w.step(1/30)
    assert.equal(p.vehicle,v.id,kind)
    const driver={...p}
    w.act(p.id,'enter')
    assert.ok(p.transfer?.out,kind)
    for(const exit of [false,true])for(const hz of [60,120]){
      const cam=new PerspectiveCamera(60,16/9,.035,330)
      const view={yaw:exit?v.yaw:outside.yaw,pitch:-.09,settings:{firstPerson:false},pos:exit?driver:outside}
      const follow=followCamera(cam),look=lookControl(view,view.settings)
      let previous,peak=0
      function step(actor,time){
        const q=cameraAnchor(fleet,actor,view,craft,time)
        const rig=follow(q,actor,view,fleet,1/hz,craft,w.poles)
        cam.updateMatrixWorld()
        if(q.phase>.28&&q.phase<.6){
          const head=new Vector3(q.x,q.y+1.42,q.z).project(cam)
          assert.ok(Math.max(Math.abs(head.x),Math.abs(head.y))<.95,kind+' outside frame at '+time)
          assert.equal(rig.concealed,null)
          assert.equal(rig.foreground.has(v.id),false)
          if(q.phase>.44&&['tandem','gunship','heli','excavator','bus','b2'].includes(kind)){
            const local=cam.position.clone().sub(q).applyAxisAngle(new Vector3(0,1,0),-v.yaw)
            // The wall beside the bus stop permits about 98 cm of lateral clearance.
            assert.ok(local.x*q.side>(kind==='bus'?.85:1),kind+' moved behind cabin '+time)
            assert.ok(Math.abs(local.z)<1.6*Math.abs(local.x),kind+' along cabin '+time)
          }
        }
        if(exit&&kind==='vtol'&&q.phase===0){
          // Looking aft from the nose keeps the inlet behind the pilot.
          assert.ok(cam.position.x>q.x+2.5&&cam.position.z<q.z-1.3,'duct between pilot and camera')
        }
        if(dock&&q.phase>.23&&q.phase<.69){
          const eye=new Vector3(q.x,q.y+1.32,q.z)
          const ray=cam.position.clone().sub(eye),distance=ray.length()
          ray.normalize()
          for(const b of nearbyWalls(eye.x,eye.z,distance+1))if(b.shopSign||b.x===quaySignX)
            assert.ok(rayBox(eye,ray,b,.04)>distance,'pier sign obscures '+kind)
        }
        if(previous){
          const delta=previous.distanceTo(cam.position)
          assert.ok(delta<43.38/hz,kind+' jump '+delta+' at '+time+' '+hz+'Hz')
          peak=Math.max(peak,delta)
        }
        previous=cam.position.clone()
      }
      const leg=exit?p.transfer:plan
      if(exit)look.board(13000,driver,v)
      step(exit?driver:outside,leg.start-.01)
      const n=Math.ceil(leg.duration*hz)
      for(let i=0;i<=n;i++)step(exit?p:entering,leg.start+leg.duration*i/n)
      if(exit)view.pos=leg.foot
      else look.board(12000,driver,v)
      step(exit?{...outside,...leg.foot}:driver,leg.start+leg.duration+.02)
      record[kind].push(+peak.toFixed(4))
    }
  }
  assert.equal(Object.keys(peaks).length,66)
  assert.equal(Object.keys(quay).length,4)
  assert.ok(quaySignX>-104)
  for(const row of riversideTrees.values())for(const b of row)
    assert.ok(Math.abs(b.x-quaySignX)>3||marinas.slice(0,4).every(m=>Math.abs(b.z-m.z)>5))
  t.diagnostic(JSON.stringify({peaks,quay}))
})

test('portrait West Gate view keeps the helmet, hands and feet in frame at the saddle',t=>{
  let count=0,maxHead=0,maxBody=0
  for(const kind of ['bike','superbike','naked','motogp','dirtbike','cruiser','maglev','hoverbike','jetski']){
    const w=new World(),p=w.add('solo','local')
    w.vehicles=[];w.npcs=[];w.craft=[]
    const v=w.act(p.id,'callCraft',kind),e=w.events.findLast(a=>a.type==='craftDelivery')
    Object.assign(p,{x:e.x,z:e.z,y:e.y,yaw:Math.atan2(v.x-e.x,v.z-e.z)})
    const model=person(p),cam=new PerspectiveCamera(60,527/669,.035,330),follow=followCamera(cam)
    const joints=['head','leftFist','rightFist','leftSole','rightSole'].map(n=>model.getObjectByName(n))
    const view={yaw:p.yaw,pitch:-.09,settings:{firstPerson:false},pos:{...p}}
    const fleet=new Map(w.vehicles.map(a=>[a.id,a])),craft=new Map(w.craft.map(a=>[a.id,a]))
    const look=lookControl(view,view.settings),dt=1/60,point=new Vector3()
    function step(time){
      const q=cameraAnchor(fleet,p,view,craft,time)
      const rig=follow(q,p,view,fleet,dt,craft,w.poles)
      if(q.phase==null||q.phase<.23||q.phase>.83)return
      assert.ok(!rig.hideSelf&&!rig.foreground.has(v.id))
      cam.fov=rig.fov;cam.updateProjectionMatrix();cam.updateMatrixWorld()
      model.position.copy(q)
      model.rotation.y=q.yaw
      model.userData.update({...p,...q,transferPose:q},time,dt)
      model.updateMatrixWorld()
      for(const j of joints){
        j.getWorldPosition(point).project(cam)
        const bound=Math.max(Math.abs(point.x),Math.abs(point.y))
        assert.ok(point.z<1&&point.z>-1&&bound<.96,[kind,j.name,time,bound].join(' '))
        if(j===joints[0])maxHead=Math.max(maxHead,bound)
        maxBody=Math.max(maxBody,bound)
        count++
      }
    }
    step(0)
    for(const out of [false,true]){
      w.act(p.id,'enter')
      const plan=p.transfer
      assert.equal(!!plan?.out,out)
      const frames=Math.ceil(plan.duration/dt)
      for(let i=0;i<=frames;i++)step(plan.start+plan.duration*i/frames)
      for(let i=0;i<400&&p.transfer;i++)w.step(1/30)
      assert.equal(!!p.vehicle,!out)
      if(!out)look.board(12000,p,v)
      view.pos={...p}
      step(w.time)
    }
    model.userData.dispose()
  }
  t.diagnostic(JSON.stringify({count,maxHead,maxBody}))
})
