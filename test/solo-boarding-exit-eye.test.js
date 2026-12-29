import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {cameraAnchor,followCamera} from '../public/camera.js'
import {transferPlan,doorRemaining} from '../public/boarding.js'
import {makeCar} from '../public/cars.js'
import {craftSpecs,roadSpecs,seatPose} from '../public/rules.js'
import {World} from '../sim.js'
import {lookControl} from '../public/look.js'

const dt=1/60
function scene(kind,side,turret,yaw,elevation,seat=0,along=0){
  if(side===0){
    // Keep the real departure walk. A short, perpendicular test path
    // misses the turn from the closed hatch to the runway.
    const w=new World(),p=w.add('solo','local')
    w.vehicles=[];w.craft=[];w.npcs=[]
    const v=w.act(p.id,'callCraft',kind)
    const e=w.events.findLast(e=>e.type==='craftDelivery')
    Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:Math.atan2(v.x-e.x,v.z-e.z)})
    w.act(p.id,'enter')
    for(let i=0;i<300&&p.transfer;i++)w.step(dt*2)
    assert.equal(p.vehicle,v.id)
    const driver={...p}
    w.act(p.id,'enter')
    assert.ok(p.transfer?.out)
    return observe(v,driver,p.transfer,v.yaw)
  }
  const spec=roadSpecs[kind]??craftSpecs[kind],x=side*(spec.w/2+1.25)
  const v={id:'v',kind,x:0,y:0,z:144,yaw,hp:100,speed:0,mode:false,deploy:0,grounded:true,
    turret,elevation,seats:['p']}
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const foot={x:c*x+s*along,y:0,z:v.z-s*x+c*along,yaw:yaw+side*Math.PI/2}
  const plan=transferPlan(v,seat,foot,true,0)
  const actor={id:'p',hp:100,weapon:6,...seatPose(v,seat),vehicle:v.id,seat,kind}
  return observe(v,actor,plan,yaw+.38)
}

function observe(v,actor,plan,initialYaw){
  const fleet=new Map(),craft=new Map(),cars=craftSpecs[v.kind]?craft:fleet
  cars.set(v.id,v)
  const camera=new PerspectiveCamera(60,16/9,.035,330),follow=followCamera(camera)
  const view={yaw:initialYaw,pitch:-.09,settings:{firstPerson:true},pos:actor}
  lookControl(view,view.settings).board(-250,actor,v)
  function step(time){
    const q=cameraAnchor(fleet,actor,view,craft,time+plan.start)
    const rig=follow(q,actor,view,fleet,dt,craft)
    return {q,rig}
  }
  step(-dt)
  actor.transfer=plan
  return {camera,plan,step,view,v}
}

// Test the visible model rather than the driving collider. The windscreen
// transmits sight, but the lens itself must never cross even clear glass.
function trace(kind,side,turret,yaw,elevation,seat=0,along=0){
  const {camera,plan,step,v}=scene(kind,side,turret,yaw,elevation,seat,along)
  side=plan.side
  yaw=v.yaw
  const model=makeCar(kind,3),frames=Math.ceil(plan.duration/dt)
  const ray=new Raycaster(),last=camera.position.clone(),prior=camera.getWorldDirection(new Vector3())
  const forward=new Vector3(),meshes=[],opaque=[]
  const collect=o=>{
    if(!o.isMesh)return
    meshes.push(o)
    if(!o.material.transparent)opaque.push(o)
  }
  let peak=0,turn=0,rays=0,pillarFrames=0
  const pillar=kind==='bizjet'||kind==='heli'||kind==='tandem'
  try{
    for(let i=0;i<=frames;i++){
      const time=plan.duration*i/frames
      const {q,rig}=step(time),{phase}=q
      const label=[kind,seat,side,turret,elevation,phase].join(' ')
      assert.ok(rig.firstPerson&&!rig.foreground.has(v.id)&&!rig.concealed,label)
      const door=side>0?1:0
      v['door'+door]=doorRemaining(phase,kind)
      v['limit'+door]=1.31
      v.boarding={phase,seat,side,style:plan.style}
      model.position.copy(v)
      model.rotation.y=yaw
      model.userData.update(v,time,dt,3)
      model.updateMatrixWorld(true)
      meshes.length=opaque.length=0
      model.traverseVisible(collect)
      assert.ok(opaque.length>0,label)
      camera.getWorldDirection(forward)
      const distance=camera.position.distanceTo(last)
      peak=Math.max(peak,distance)
      turn=Math.max(turn,prior.angleTo(forward))
      assert.ok(peak<.18*rate&&turn<.075*rate,label+' jump '+peak+' / '+turn)
      if(distance>1e-8){
        ray.ray.origin.copy(last)
        ray.ray.direction.subVectors(camera.position,last).normalize()
        ray.near=0
        ray.far=distance
        const hit=ray.intersectObjects(meshes,false)[0]
        assert.ok(!hit,label+' lens crossed '+hit?.object.name)
      }
      last.copy(camera.position)
      prior.copy(forward)
      // Nine rays cover the centre and both axes of the forward cone.
      // At steep depression the existing turret is visible through the
      // optic. It still has to stay outside the same 77 cm near field.
      ray.near=camera.near
      ray.ray.origin.copy(camera.position)
      for(const x of [-.145,0,.145])for(const y of [-.115,0,.115]){
        ray.ray.direction.set(x,y,-1).normalize().applyQuaternion(camera.quaternion)
        ray.far=x||y||elevation<-.3?.77:1.5
        const hit=ray.intersectObjects(opaque,false)[0]
        // The pilot turns past the narrow windshield post while still
        // seated, well before reaching the steps. Count that crossing
        // separately from an obstruction in the open doorway.
        if(hit&&pillar&&!x&&!y&&phase>.90&&hit.object.name==='coachwork'&&hit.distance>1.15) pillarFrames++
        else assert.ok(!hit,label+' occluded by '+hit?.object.name+' at '+hit?.distance)
        rays++
      }
      if(phase>.285&&phase<.4){
        assert.ok(side*(forward.x*Math.cos(yaw)-forward.z*Math.sin(yaw))>.8,label+' looking inward')
        assert.ok(forward.y<-.21,label+' missing landing')
      }
    }
    assert.ok(pillarFrames<=2,kind+' prolonged windshield obstruction '+pillarFrames)
    return {peak,turn,rays,pillarFrames}
  }finally{
    model.userData.dispose()
  }
}
for(const kind of ['bizjet','tandem','heli','vtol','railtank','hovercar']){
  test(kind+' · the pilot looks to the landing as the hatch shuts',t=>{
    for(const side of [0,-1,1])t.diagnostic(JSON.stringify({kind,side,...trace(kind,side,0,.38,0)}))
  })
}
for(const kind of ['mech','skyfort','skycar'])test(kind+' · exit sight clears the model on either side',t=>{
  let peak=0,turn=0,rays=0
  function check(...args){
    const r=trace(kind,...args)
    peak=Math.max(peak,r.peak)
    turn=Math.max(turn,r.turn)
    rays+=r.rays
  }
  for(const side of [-1,1]){
    check(side,0,.38,0)
    check(side,-side*1.72,side*2.94,-.106)
    if(kind==='skycar')check(side,.25,-.68,0,1)
  }
  if(kind==='skyfort'){
    check(1,-1.35,.38,-.5)
    check(1,-1.17,.38,-.106,0,3.71)
  }
  t.diagnostic(JSON.stringify({rays,peak,turn}))
})

test('carrier · retract a steeply depressed optic before a long opposite-side exit',()=>{
  const {camera,step,plan}=scene('skyfort',-1,1.17,.38,-.64,0,1.33)
  assert.ok(plan.lead)
  const last=camera.position.clone(),count=Math.ceil(plan.duration/dt)
  let peak=0
  for(let i=0;i<=count;i++){
    step(plan.duration*i/count)
    peak=Math.max(peak,camera.position.distanceTo(last))
    last.copy(camera.position)
  }
  assert.ok(peak<.18,'carrier lens moved '+peak+' m')
})

test('first-person exit tracking yields to each manual axis and to follow off',()=>{
  for(const kind of ['mech','skyfort','skycar','bizjet','tandem','heli','vtol','railtank','hovercar','f1','gt1'])for(const axis of ['yaw','pitch','off']){
    const {view,plan,step}=scene(kind,1,0,.38,0)
    if(axis==='off')view.settings.follow='off'
    step(0)
    if(axis!=='off')view[axis]+=.21
    const {yaw,pitch}=view
    for(let i=1;i<=100;i++)step(plan.duration*i/100)
    if(axis!=='pitch')assert.equal(view.yaw,yaw)
    if(axis!=='yaw')assert.equal(view.pitch,pitch)
  }
})
