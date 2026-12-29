import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {World} from '../sim.js'
import {cameraAnchor,followCamera} from '../public/camera.js'
import {transferPlan,doorRemaining} from '../public/boarding.js'
import {makeCar} from '../public/cars.js'

// Start with the real rental and its marker. Reflect the marker across
// the chassis centreline to exercise the opposite hand on the cockpit.
function run(kind,mirror,hz){
  const world=new World(),player=world.add('solo','local')
  const v=world.act(player.id,'callCraft',kind)
  const marker=world.events.findLast(e=>e.type==='craftDelivery')
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  const offset=(marker.x-v.x)*c-(marker.z-v.z)*s
  const x=marker.x-(mirror?2*offset*c:0),z=marker.z+(mirror?2*offset*s:0)
  Object.assign(player,{x,y:marker.y,z,yaw:Math.atan2(v.x-x,v.z-z)})
  const outside={...player}
  if(mirror)player.transfer=transferPlan(v,0,outside,false,0)
  else world.act(player.id,'enter')
  const plan=player.transfer
  assert.equal(plan?.id,v.id)
  assert.equal(plan.seat,0)
  assert.equal(plan.side,Math.sign(offset)*(mirror?-1:1))
  const fleet=new Map(world.vehicles.map(a=>[a.id,a])),craft=new Map(world.craft.map(a=>[a.id,a]))
  const view={yaw:outside.yaw,pitch:-.09,settings:{firstPerson:true},pos:outside}
  const camera=new PerspectiveCamera(60,16/9,.035,330),follow=followCamera(camera)
  const car=makeCar(kind,3),rim=car.getObjectByName('steeringRim')
  const ray=new Raycaster(),prior=new Vector3(),forward=new Vector3(),meshes=[]
  const racing=kind==='f1'||kind==='gt1',end=racing?1.4:.9
  const collect=o=>{if(o.isMesh&&(racing||!o.material.transparent))meshes.push(o)}
  const count=Math.round(plan.duration*hz),dt=1/hz
  let samples=0,peak=0,nearest=Infinity
  try{
    if(racing)assert.ok(rim)
    for(let i=-1;i<=count;i++){
      const time=plan.start+i*dt,left=(plan.duration-i*dt)*rate
      const actor=i<0?outside:player
      const q=cameraAnchor(fleet,actor,view,craft,time)
      const rig=follow(q,actor,view,fleet,dt,craft,world.poles)
      camera.getWorldDirection(forward)
      const note=kind+' '+plan.side+' '+hz+' Hz at '+left+' s remaining'
      if(i>=0){
        const turn=prior.angleTo(forward)
        peak=Math.max(peak,turn)
        assert.ok(turn<(racing?2.4:3.5)*dt*rate,note+' abrupt camera turn '+turn)
      }
      prior.copy(forward)
      if(left>1.7+1e-6||left<end-1e-6)continue
      assert.ok(rig.firstPerson&&!rig.foreground.has(v.id)&&!rig.concealed,note)
      const door=plan.side>0?1:0
      v['door'+door]=doorRemaining(q.phase,kind)
      v['limit'+door]=1.31
      v.boarding={phase:q.phase,seat:0,side:plan.side,style:plan.style}
      car.position.copy(v)
      car.rotation.y=v.yaw
      car.userData.update(v,time,dt,3)
      car.updateMatrixWorld(true)
      meshes.length=0
      car.traverseVisible(collect)
      // The first visible surface must be the wheel, not a projected
      // wheel centre behind the bucket seat, cockpit lip or windscreen.
      ray.set(camera.position,forward)
      ray.near=camera.near
      ray.far=2
      const hit=ray.intersectObjects(meshes,false)[0]
      if(racing)assert.ok(hit?.object===rim,note+' looking at '+hit?.object.name)
      else if(hit&&hit.distance<.65)assert.ok(hit.object.name==='steering'&&hit.distance>.6,note+' too close to '+hit.object.name)
      if(hit)nearest=Math.min(nearest,hit.distance)
      samples++
    }
    assert.equal(samples,Math.floor((plan.duration-end/rate)*hz+1e-6)-Math.ceil((plan.duration-1.7/rate)*hz-1e-6)+1)
    if(racing)assert.ok(nearest>1,kind+' lens too close to rim')
    return {side:plan.side,hz,samples,peak,nearest}
  }finally{car.userData.dispose()}
}

for(const kind of ['f1','gt1','skycar','hovercar'])test(kind+' · first person clears the seat and instrument cover while crossing either cockpit lip',t=>{
  for(const hz of [60,120])for(const mirror of [false,true])t.diagnostic(JSON.stringify(run(kind,mirror,hz)))
})
