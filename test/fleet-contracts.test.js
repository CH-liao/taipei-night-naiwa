import test from 'node:test'
import assert from 'node:assert/strict'
import {fleetContracts,acceptsFleetStop} from '../public/fleet-contracts.js'
import {roadSpecs,craftSpecs} from '../public/rules.js'
import {roadJump} from '../public/roadside.js'
import {roadSurface} from '../public/powertrain.js'
import {blockedByWall,drive,resetDrive,velocity} from '../public/driving.js'
import {craftBlocked,parkedCraft,navigate} from '../public/flight.js'
import {ground} from '../public/map.js'
import {trailerPose} from '../public/utility-kinematics.js'
import {World} from '../sim.js'
import * as T from 'three'
import {command,runJobs} from '../missions.js'
import {allContracts} from '../public/contracts.js'
import {buildFleetTarget} from '../public/fleet-targets.js'
import {operate,serviceTick} from '../fleet-operations.js'

function rig(kind){
  const w=new World(),p=w.add('local','Pilot'),s=roadSpecs[kind]||craftSpecs[kind]
  const v={id:'test',kind,x:0,y:0,z:0,yaw:0,roll:0,expired:false,hp:s.hp,seats:Array(s.seats).fill(null),_:{}}
  resetDrive(v)
  w.vehicles=roadSpecs[kind]?[v]:[]
  w.craft=craftSpecs[kind]?[v]:[]
  w.actors=[p,...w.npcs]
  w.board(p,v,0,true)
  p.job={index:0}
  return {w,p,v}
}
const equipment=(v,f)=>{
  if(f.tool==='hose')v.z-=9
  if(f.tool==='scoop'||f.tool==='lift'||f.tool==='swing'){
    v.x=18.303;v.z=2.382;v.y=0;v.speed=0
    v.boom=f.tool==='scoop'?0:.42
    v.turret=f.tool==='swing'?1.54:0
  }
}
test('Fleet route centrelines, including the loaded trailer, clear world geometry',()=>{
  for(const {name,steps} of fleetContracts){
    for(const kind of steps[0].fleet.kinds){
      for(let i=0;i<steps.length;i++){
        const a=steps[i],b=steps[i+1]??a,dx=b.x-a.x,dz=b.z-a.z
        const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)))
        for(let j=0;j<count;j++){
          const v={kind,x:a.x+dx*j/count,z:a.z+dz*j/count,y:a.y+(b.y-a.y)*j/count,yaw:Math.atan2(dx,dz)}
          if(a.mode==='drive'){
            if(kind==='excavator'){v.yaw=0;equipment(v,a.fleet)}
            v.y=ground(v.x,v.z,a.y)
            const s=roadSpecs[kind]
            assert.ok(!blockedByWall(v,s),name+' '+kind+' '+i+' '+j)
            if(s.trailer)assert.ok(!blockedByWall(trailerPose(v),{...s,...s.trailer}),name+' trailer '+i)
          }else assert.ok(!craftBlocked(v,[]),name+' '+kind+' '+i+' '+j)
        }
      }
    }
  }
})

test('Only the live driver can reach a gate. Speed, depth, drift, load and ring height are authoritative',()=>{
  assert.equal(fleetContracts.length,16)
  for(const {name,steps} of fleetContracts){
    const {w,p,v}=rig(steps[0].fleet.kinds[0])
    const room={world:w,members:new Map()},money=p.money,spec=allContracts.find(s=>s.steps===steps)
    p.job=null
    command(room,p.id,'job',allContracts.indexOf(spec),1000)
    assert.ok(p.job,name)
    for(const g of steps){
      const f=g.fleet
      w.time+=1
      Object.assign(v,{x:g.x,y:g.y,z:g.z,yaw:f.tool==='ring'?Math.PI/2:0,speed:f.max!=null?0:f.min??8,
        lateral:0,spin:0,slip:0,lift:0,grounded:g.mode==='drive'||!!f.land,mode:f.mode??0,deploy:f.mode??0,load:f.load||0,water:.9})
      equipment(v,f)
      for(const invalid of [{seats:['other']},{hp:0},{x:1029},{roll:1},{kind:'invalid'}, {expired:true}]){
        const saved={...v}
        Object.assign(v,invalid)
        assert.equal(acceptsFleetStop(w,p,g),false,name)
        Object.assign(v,saved)
      }
      assert.equal(acceptsFleetStop(w,{...p,seat:1},g),false,name)
      if(f.min)assert.equal(acceptsFleetStop(w,p,{...g,fleet:{...f,min:v.speed+1}}),false)
      if(f.tool==='deliver'){
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.detached={...trailerPose(v),z:110}
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.detached=trailerPose(v)
      }
      if(['sealed','deliver','carry'].includes(f.tool)){
        v.id=p.vehicle='swap'
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.id=p.vehicle='test'
      }
      if(f.load!=null){
        v.load=1-f.load
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.load=f.load
      }
      if(f.tool==='ring'){
        v.y+=26
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.y=g.y
      }
      if(f.tool==='drift'){
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.lateral=2;v.slip=.6
      }
      if(f.tool==='jump'){
        assert.equal(acceptsFleetStop(w,p,g),false)
        v.lift=.18
      }
      if(['scoop','lift','swing'].includes(f.tool)){
        assert.equal(acceptsFleetStop(w,p,g),false)
        if(f.tool==='swing'){
          for(let i=1;i<=11;i++){
            v.turret=.14*i
            serviceTick(w,v,1/30)
          }
        }else if(f.tool==='lift'){
          for(let i=1;i<=3;i++){
            v.boom=.14*i
            serviceTick(w,v,1/30)
          }
        }else serviceTick(w,v,1/30)
      }
      if(f.tool==='hose'){
        for(let i=0;i<64;i++){
          w.time+=1/30
          serviceTick(w,v,1/30)
          if(i<60)assert.equal(acceptsFleetStop(w,p,g),false)
          else acceptsFleetStop(w,p,g)
        }
        assert.ok(v.water<.9)
      }
      if(['pickup','drop','door'].includes(f.tool)){
        v.mode=0
        operate(w,p,'mode')
        assert.equal(v.mode,1,'real door interlock '+name)
      }
      assert.equal(acceptsFleetStop(w,p,g),true,name+' '+g.name)
      if(f.tool==='pickup')assert.ok(w.find(p.job.fare)?.vehicle===v.id)
      if(f.tool==='drop')assert.ok(!w.find(p.job.fare).vehicle)
      assert.equal(p.job.index,steps.indexOf(g))
      runJobs(room,1000+w.time*1000)
    }
    assert.equal(p.job,null,name)
    runJobs(room,15000)
    assert.equal(p.money-money,spec.reward)
    assert.equal(p.completed,1)
  }
})

test('The actual boom and turntable can lift a street cone and reach the swing marker',()=>{
  const {w,p,v}=rig('excavator'),steps=fleetContracts.find(s=>s.steps[0].fleet.kinds[0]==='excavator').steps
  const room={world:w,members:new Map()}
  p.job=null
  command(room,p.id,'job',allContracts.findIndex(a=>a.steps===steps),1000)
  equipment(v,steps[0].fleet)
  operate(w,p,'mode')
  serviceTick(w,v,1/30)
  assert.ok(w.debris.size)
  runJobs(room,1000)
  assert.equal(p.job.index,1)
  w.time+=.4
  for(let i=0;i<3;i++){w.time+=.12;operate(w,p,'+boom')}
  runJobs(room,1000+w.time*1000)
  assert.equal(p.job.index,2)
  for(let i=0;i<11;i++){w.time+=.12;operate(w,p,'+turret')}
  assert.ok(acceptsFleetStop(w,p,steps[2]))
  const cone=w.debris.get(p.job.cone)
  w.debris.delete(p.job.cone)
  assert.equal(acceptsFleetStop(w,p,steps[2]),false)
  w.debris.set(p.job.cone,cone)
  runJobs(room,1000+w.time*1000)
  assert.equal(p.job,null)
  assert.equal(p.completed,1)
})
test('Route overlays follow the active step and release all geometry on exit',()=>{
  const scene=new T.Scene(),update=buildFleetTarget(scene)
  const root=scene.getObjectByName('fleetTarget')
  for(const [kind,spec] of allContracts.entries())for(const [index,g] of spec.steps.entries()){
    update({hp:100,job:{kind,index}},index)
    assert.equal(root.visible,!!g.fleet)
    if(g.fleet){
      assert.equal(root.position.x,g.x)
      assert.equal(root.position.z,g.z)
      const fire=root.children.find(m=>m.isInstancedMesh)
      assert.equal(fire.visible,g.fleet.tool==='hose')
      if(fire.visible)assert.ok(fire.instanceMatrix.array.every(Number.isFinite))
    }
  }
  update(null,12)
  assert.ok(!root.visible)
  let freed=0
  for(const m of root.children)m.geometry.addEventListener('dispose',()=>freed++)
  update.dispose()
  assert.equal(freed,root.children.length)
  assert.equal(scene.children.length,0)
})

test('A continuous launch, full-speed pass, chute deployment and stop cover the high deck in sequence',()=>{
  const {w,p,v}=rig('dragster'),spec=fleetContracts.find(s=>s.steps[0].fleet.kinds[0]==='dragster')
  const room={world:w,members:new Map()}
  p.job=null
  command(room,p.id,'job',allContracts.indexOf(spec),1000)
  Object.assign(v,{x:-448,z:-578,y:8})
  const h=1/30
  for(let i=0;i<1400&&p.job;i++){
    runJobs(room,1000+w.time*1000)
    if(!p.job)break
    if(p.job.index===4&&!v.mode)operate(w,p,'mode')
    const z=p.job.index===5?(v.z>555?-1:.3):1
    drive(v,{z},h)
    v.z+=v.speed*h
    v.y=ground(v.x,v.z,v.y)
    assert.equal(v.y,8)
    assert.ok(!blockedByWall(v,roadSpecs.dragster))
    w.time+=h
  }
  assert.equal(p.job,null)
  assert.equal(p.completed,1)
  assert.ok(w.time<spec.seconds)
})

for(const [kind,x,y,z,yaw] of [
  ['heli',310,0,-852,Math.PI/2],
  ['sub',-156,-.52,-65,0],
  ['boat',-147,-.52,-238,0],
  ['tandem',340,0,-714,Math.PI/2]
])test('Continuous navigation through the '+kind+' commission with live physics',()=>{
  const {w,p,v}=rig(kind),spec=fleetContracts.find(s=>s.steps[0].fleet.kinds.includes(kind)&&
    (kind!=='tandem'||s.steps[0].fleet.land))
  const room={world:w,members:new Map()}
  Object.assign(v,parkedCraft({kind,x,y,z,yaw},0),{id:v.id,seats:v.seats})
  p.job=null
  command(room,p.id,'job',allContracts.indexOf(spec),1000)
  const h=1/30
  for(let i=0;i<3600&&p.job;i++){
    const g=spec.steps[p.job.index]
    const gap=Math.hypot(g.x-v.x,g.z-v.z)
    const target=Math.atan2(g.x-v.x,g.z-v.z)
    const error=Math.atan2(Math.sin(target-v.yaw),Math.cos(target-v.yaw))
    const turn=Math.min(1,Math.max(-1,-error*1.28+v.spin*.23))
    let input
    if(kind==='heli')input={z:v.rpm<1||v.y>43?1:0,jump:v.y<g.y-2.2,crouch:v.y>g.y+2.2}
    if(kind==='sub')input={z:.8,jump:v.y<g.y-1.2,crouch:v.y>g.y+1.2}
    if(kind==='boat')input={x:turn,z:.67}
    if(kind==='tandem'){
      const landed=g.fleet.land
      const alt=landed&&gap>14?25:g.y
      if(landed&&gap<14&&v.grounded&&!v.speed&&v.load!==g.fleet.load)operate(w,p,'mode')
      const halt=landed&&gap<11+v.speed*v.speed/6||Math.abs(error)>1.08
      input={x:gap>8?turn:0,z:halt?0:.54,jump:v.y<alt-1.7,crouch:landed&&gap<14?v.y>1.8||v.vy>-.9:v.y>alt+1.7}
    }
    runJobs(room,1000+w.time*1000)
    if(!p.job)break
    navigate(v,input,h,[],(speed,body,touch)=>{
      assert.ok(touch&&touch.damage===0,kind+' impact at '+[v.x,v.y,v.z]+' speed '+speed)
    },()=>true)
    w.time+=h
  }
  assert.equal(p.job,null,kind+' step '+p.job?.index+' at '+[v.x,v.y,v.z,v.speed,v.vy])
  assert.equal(p.completed,1)
  assert.ok(w.time<spec.seconds)
})

function roadStep(v,input,h){
  const prev={x:v.x,y:v.y,z:v.z}
  v.surface=roadSurface(v,0)
  drive(v,input,h)
  const s=velocity(v)
  v.x+=s.x*h
  v.z+=s.z*h
  v.y=ground(v.x,v.z,prev.y)
  roadJump(v,prev,input,h)
  assert.ok(!blockedByWall(v,roadSpecs[v.kind]),v.kind+' collision '+[v.x,v.y,v.z])
}
test('Every permitted off-road vehicle can launch over the flag and recover on grass',()=>{
  const spec=fleetContracts.find(s=>s.steps.some(q=>q.fleet.tool==='jump'))
  const h=1/30
  for(const kind of spec.steps[0].fleet.kinds){
    const {w,p,v}=rig(kind),room={world:w,members:new Map()}
    p.job=null
    command(room,p.id,'job',allContracts.indexOf(spec),1000)
    Object.assign(v,{x:-291,z:30,y:0})
    const surfaces=new Set()
    for(let i=0;i<900&&p.job;i++){
      runJobs(room,1000+w.time*1000)
      if(!p.job)break
      const hop=v.z>142&&v.z<152
      roadStep(v,{z:v.speed>20?0:1,sprint:hop,jump:hop,brake:hop},h)
      surfaces.add(v.surface)
      w.time+=h
    }
    assert.ok(surfaces.has('grass'))
    assert.equal(p.job,null,kind+' '+[v.x,v.z,v.speed])
    assert.equal(p.completed,1)
    assert.equal(v.lift,0)
  }
})
test('Both drift gates admit real steering and handbrake inputs on every eligible car',()=>{
  const spec=fleetContracts.find(s=>s.steps.some(q=>q.fleet.tool==='drift')),h=1/30
  for(const kind of spec.steps[0].fleet.kinds)for(const g of spec.steps.filter(q=>q.fleet.tool==='drift')){
    const {w,p,v}=rig(kind)
    const east=g.z===-192
    Object.assign(v,{x:g.x-(east?27:0),z:g.z-(east?0:27),yaw:east?Math.PI/2:0,speed:16})
    let drifted=false
    for(let i=0;i<58&&!drifted;i++){
      const brake=Math.hypot(v.x-g.x,v.z-g.z)<13
      roadStep(v,{brake,x:brake?1:0,z:brake?0:.18},h)
      drifted=acceptsFleetStop(w,p,g)
      w.time+=h
    }
    assert.ok(drifted,kind+' '+g.name)
  }
})

const limit=(a,l,r)=>Math.max(l,Math.min(a,r))
for(const [kind,yaw] of [
  ['sport',0],['f1',0],['taxi',Math.PI],['ambulance',Math.PI],
  ['semi',Math.PI],['bus',0],['firetruck',0],['rally',Math.PI/2],['armored',Math.PI/2]
])test('Continuous driving through the '+kind+' route with active equipment and world solids',()=>{
  const {w,p,v}=rig(kind)
  const spec=fleetContracts.find(s=>s.steps[0].fleet.kinds[0]===kind)
  const room={world:w,members:new Map()}
  const h=1/30
  p.job=null
  command(room,p.id,'job',allContracts.indexOf(spec),1000)
  Object.assign(v,{x:spec.steps[0].x,z:spec.steps[0].z,yaw,mode:0,load:kind==='semi'?1:0,water:1})
  for(let i=0;i<4200&&p.job;i++){
    const {index}=p.job
    const g=spec.steps[index],f=g.fleet
    const stop=f.max!=null,extinguish=f.tool==='hose'
    const distance=Math.hypot(v.x-g.x,v.z-g.z)-(extinguish?9:0)
    if(stop&&distance<2&&Math.abs(v.speed)<.55&&v.mode!==f.mode)operate(w,p,'mode')
    if(!stop&&v.mode||extinguish&&v.mode&&distance>5)operate(w,p,'mode')
    serviceTick(w,v,h)
    runJobs(room,1000+w.time*1000)
    if(!p.job)break
    const parked=stop&&distance<1.6||!stop&&v.mode
    // Aim along the current street. The look-ahead point prevents a
    // premature corner cut when a checkpoint is at a wide intersection.
    const a=spec.steps[Math.max(0,index-1)]
    const dx=g.x-a.x,dz=g.z-a.z
    const len=Math.hypot(dx,dz)
    const along=len?limit(((v.x-a.x)*dx+(v.z-a.z)*dz)/len+8,0,len):0
    let target=Math.atan2(a.x+dx*along/(len||1)-v.x,a.z+dz*along/(len||1)-v.z)
    if(kind==='ambulance'&&index===1)target=Math.PI
    if(kind==='bus'&&index===1)target=distance<10?Math.PI/2:0
    if(kind==='bus'&&index===2&&distance<11)target=0
    const err=Math.atan2(Math.sin(target-v.yaw),Math.cos(target-v.yaw))
    const drift=f.tool==='drift'&&distance<9
    const turn=drift?1:limit(-2.77*err+v.spin*.29,-1,1)
    const cruise=kind==='bus'?4.3:kind==='ambulance'&&v.x<30?4.6:f.tool==='drift'?20:8.7
    const speed=stop?Math.min(cruise,Math.sqrt(5*Math.max(0,distance-1.2))):cruise
    const z=parked?0:limit((speed-v.speed)*.62+.069,-1,1)
    roadStep(v,{x:parked||distance<1.6?0:turn,z:drift?0:z,brake:parked||drift},h)
    if(kind==='semi'&&!v.mode){
      const s=roadSpecs.semi
      assert.ok(!blockedByWall(trailerPose(v),{...s,...s.trailer}))
    }
    w.time+=h
  }
  assert.equal(p.job,null,kind+' step '+p.job?.index+' at '+[v.x,v.z,v.speed,v.yaw,v.mode])
  assert.equal(p.completed,1)
  assert.ok(w.time<spec.seconds)
})
