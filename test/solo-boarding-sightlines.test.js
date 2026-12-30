import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {World} from '../sim.js'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {cameraAnchor,followCamera} from '../public/camera.js'
import {airport} from '../public/map.js'
import {transferPlan} from '../public/boarding.js'
import {accessAt} from '../public/boarding-access.js'
import {fleetSpecs,craftSpecs,seatPose} from '../public/rules.js'
import {lookControl} from '../public/look.js'

// Use the same marker and server-selected departure path as a solo player.
// The carrier and both wings include a walk before reaching their hatch.
function delivery(kind,vacant=false){
  const w=new World(),p=w.add('solo','local')
  if(vacant){w.vehicles=[];w.craft=[];w.npcs=[]}
  const v=w.act(p.id,'callCraft',kind),e=w.events.findLast(e=>e.type==='craftDelivery')
  Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:Math.atan2(v.x-e.x,v.z-e.z)})
  const foot={...p}
  w.act(p.id,'enter')
  assert.equal(p.transfer?.id,v.id)
  const entering={...p}
  for(let i=0;i<301&&p.transfer;i++)w.step(1/30)
  assert.equal(p.vehicle,v.id)
  const driver={...p}
  w.act(p.id,'enter')
  assert.ok(p.transfer?.out)
  return {w,v,foot,driver,entering,leaving:{...p},vacant}
}

// Mirror the driver's path at the centre of the unobstructed runway.
// Face down its long axis so the chase arm clears the terminal.
function runway(site,side){
  const {v:source}=site
  const v={...source,x:airport.runway.x,y:0,z:airport.runway.z,yaw:Math.PI/2}
  const {outer,landing}=accessAt(v.kind,0,side,0)
  const spot={x:v.x+landing,y:0,z:v.z-side*Math.max(outer+.91,fleetSpecs[v.kind].w*.5+.76),
    yaw:v.yaw-side*Math.PI/2}
  const foot={...site.foot,...spot},seat=seatPose(v,0)
  const driver={...site.driver,...seat}
  const entering={...site.entering,...spot,transfer:transferPlan(v,0,foot,false,0)}
  const leaving={...site.leaving,...seat,transfer:transferPlan(v,0,foot,true,0)}
  for(const p of [entering,leaving])assert.equal(p.transfer.side,side)
  const craft=craftSpecs[v.kind]?[v]:[]
  return {w:{vehicles:craft.length?[]:[v],craft,poles:new Set()},v,foot,driver,entering,leaving,side}
}

// Measure each support on the running surface independently of the ankle.
// The buggy plants on the road. The stairs have discrete fixed treads,
// while the two powered lifts translate with their traction decks.
function foothold(frame,model){
  const {access:a,phase,side}=frame
  if(!a||phase<.215||phase>(a.low?.425:a.climb?.51:.565))return
  if(a.low)return new Vector3(side*(a.low.stand+.057),.035,a.landing).applyMatrix4(model.matrixWorld)
  if(a.climb){
    const rung=a.climb.steps[Math.round(a.climb.u)]
    return new Vector3(rung.x,rung.y+.035,rung.z).applyMatrix4(model.matrixWorld)
  }
  return new Vector3(0,.035,0).applyMatrix4(model.getObjectByName('boardingLift').matrixWorld)
}

function scan(site,out,aspect,offset){
  const {w,v,foot,driver,entering,leaving}=site
  const me=out?leaving:entering,plan=me.transfer
  const fleet=new Map(w.vehicles.map(a=>[a.id,a])),craft=new Map(w.craft.map(a=>[a.id,a]))
  const lens=new PerspectiveCamera(60,aspect,.035,330),follow=followCamera(lens)
  const view={yaw:out?v.yaw:foot.yaw,pitch:-.09,settings:{firstPerson:false},pos:out?driver:foot}
  if(out)lookControl(view,view.settings).board(13000,driver,v)
  view.yaw+=offset
  if(offset<0)view.pitch=-.37
  const body=person(me),model=makeCar(v.kind,3)
  model.position.copy(v)
  model.rotation.set(-(v.pitch||0),v.yaw,v.bank||0,'YXZ')
  const head=body.getObjectByName('head')
  const probes=[head,head.parent,...['leftFist','rightFist','leftFoot','rightFoot'].map(n=>body.getObjectByName(n))]
  const ray=new Raycaster(),mesh=[],hits=[],loc=new Vector3()
  const n=Math.ceil(plan.duration*103),dt=plan.duration/n
  const rotor=model.getObjectByName('mainRotor')
  const rotorStart=rotor?.rotation.y
  let rotated=false,treads=0
  const stat=()=>({samples:0,blocked:0,core:0,all:0,feet:0,hands:0,step:0})
  const counts={lead:stat(),walk:stat(),main:stat(),release:stat()}
  const occluders=new Map()
  const step=(actor,t)=>{
    const pos=cameraAnchor(fleet,actor,view,craft,t)
    const rig=follow(pos,actor,view,fleet,dt,craft,w.poles)
    if(pos.phase<=.63){
      assert.equal(rig.hideSelf,false)
      assert.equal(rig.concealed,null)
      assert.ok(!rig.foreground.has(v.id))
    }
    lens.fov=rig.fov
    lens.updateProjectionMatrix()
    lens.updateMatrixWorld()
    return pos
  }
  try{
    step(view.pos,plan.start-dt)
    for(let i=0;i<=n;i++){
      const time=plan.start+i*dt,q=step(me,time),phase=q.phase
      model.userData.update({...v,rpm:rotor ? .92 : v.rpm,boarding:q},time,dt,3)
      if(rotor&&Math.abs(rotor.rotation.y-rotorStart)>.5)rotated=true
      body.position.copy(q)
      body.rotation.y=q.yaw
      body.userData.update({...me,...q,transferPose:q},time,dt)
      // Animate at 103 Hz. Sample at 26 Hz and double the rate for the
      // rotor. Stop after the last tread and the turn into the opening,
      // before the camera withdraws behind the cockpit and tail.
      if(i%(['gunship','stealth'].includes(v.kind)?2:4)||phase>(v.kind==='gunship'?.797:.7))continue
      const stage=q.approaching?'lead':phase<.17?'walk':phase<=.63?'main':'release'
      const summary=counts[stage]
      body.updateMatrixWorld(true)
      model.updateMatrixWorld(true)
      mesh.length=0
      model.traverseVisible(o=>{
        if(!o.isMesh||!o.material.visible||o.material.opacity<.85||o.name==='rotorWash')return
        if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
        mesh.push(o)
      })
      assert.ok(mesh.length>0)
      const points=probes.map((node,j)=>new Vector3(0,j===1?.135:0,0).applyMatrix4(node.matrixWorld))
      const contact=foothold(q,model)
      if(contact){points.push(contact);treads++}
      summary.samples++
      const covered=points.map((point,j)=>{
        loc.copy(point).project(lens)
        assert.ok(Number.isFinite(loc.x+loc.y+loc.z))
        const off=Math.max(Math.abs(loc.x),Math.abs(loc.y),Math.abs(loc.z))>1
        ray.ray.origin.copy(lens.position)
        ray.ray.direction.subVectors(point,lens.position)
        ray.near=lens.near
        // Stop at the silhouette so grabbing a handrail or standing on a tread is legal.
        ray.far=ray.ray.direction.length()-(j<2?.18:j<6?.105:.07)
        ray.ray.direction.normalize()
        hits.length=0
        ray.intersectObjects(mesh,false,hits)
        if(!off&&!hits.length)return false
        const obj=hits[0]?.object,key=stage+':'+(off?'screen':obj.name||obj.parent.name)
        const rec=occluders.get(key)??{count:0,first:Infinity,last:0,core:0}
        const value=q.approaching?time-plan.start:phase
        rec.first=Math.min(rec.first,value)
        rec.last=Math.max(rec.last,value)
        rec.count++
        if(j<2)rec.core++
        occluders.set(key,rec)
        summary.blocked++
        return true
      })
      summary.core+=+(covered[0]&&covered[1])
      summary.all+=+covered.slice(0,6).every(Boolean)
      summary.hands+=+(covered[2]&&covered[3])
      summary.feet+=+(covered[4]&&covered[5])
      summary.step+=+!!covered[6]
    }
  }finally{body.userData.dispose();model.userData.dispose?.()}
  assert.ok(treads>=8)
  if(v.kind==='gunship')assert.ok(rotated,'main rotor never moved')
  // Counts: frames / blocked rays / both head and chest / all six
  // joints / both feet / both fists / support point. After each mesh:
  // rays (head or chest) and first-last phase, or elapsed seconds on foot.
  const blockers=[...occluders].sort((a,b)=>b[1].count-a[1].count).map(([name,r])=>
    name+'='+r.count+'('+r.core+')@'+r.first.toFixed(3)+'-'+r.last.toFixed(3)).join(' ')
  console.log(v.kind,out?'out':'in',site.side?'runway'+site.side:site.vacant?'vacant':offset,...Object.entries(counts).filter(([,s])=>s.samples).map(([k,s])=>k+'='+Object.values(s).join('/')),blockers)
  return {counts,occluders}
}

for(const kind of ['b2','stealth','gunship','skyfort','ufo2','buggy','mech','skycar','spider','ufo']){
  test(kind+' driver sight lines at delivery and on both sides of the runway',()=>{
    const site=delivery(kind)
    const failures=[]
    const cases=[[site,16/9,0],[delivery(kind,true),640/570,0],[site,9/16,-.72],[site,9/16,.68],[runway(site,-1),16/9,0],[runway(site,1),16/9,0]]
    for(const out of [false,true])for(const [scene,aspect,angle] of cases){
      const {counts,occluders}=scan(scene,out,aspect,angle)
      const {lead,walk,main,release}=counts
      assert.ok(main.samples>15&&walk.samples&&release.samples)
      // A narrow rail may cover one wrist for a moment. The climber's
      // face, trunk, at least one hand and foot and each foothold stay visible.
      // Limit transient individual limb clips to one ray per six samples.
      const label=(out?'out ':'in ')+(scene.side?'runway'+scene.side:scene.vacant?'vacant':angle)
      if(main.hands||main.feet||main.step||main.blocked>main.samples*.16)failures.push(label+' climb')
      if(release.hands||release.feet)failures.push(label+' turn')
      for(const [name,hit] of occluders){
        if(hit.core||name.endsWith('Rotor'))failures.push(label+' '+name)
      }
      if(lead.samples&&lead.feet)failures.push(label+' long approach')
    }
    assert.deepEqual(failures,[])
  })
}
