import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3,PerspectiveCamera} from 'three'
import {World} from '../sim.js'
import {water} from '../public/map.js'
import {projectPlayer} from '../public/player-tags.js'
import {parkedCraft,navigate,touchdown} from '../public/flight.js'
import {rotationSpeed} from '../public/fleet-craft-physics.js'
import {aimFromSight,direction,gunPose,gunOf,stations,traverse,displayedBore,fighter} from '../public/gunnery.js'
import {stationStep} from '../mounted-guns.js'
import {makeCar} from '../public/cars.js'
import {projectileTrails} from '../public/projectile-trails.js'

const dt=1/30
// Published runway acceleration, with the 15% shorter takeoff roll.
const ticksTo200={jet:103,mirage:109,stealth:112,vtol:98}
const speeds={jet:197.064,mirage:197.064,stealth:197.064,vtol:197.064,hoverbike:104.4448,hovercar:52.778,skycar:97.222}
for(const [kind,speed] of Object.entries(speeds))for(const mode of ['human','vehicle','ground']){
  test(kind+' · automatic seeker, '+mode+' opponent and manual reload',()=>{
    const w=new World(),pilot=w.add('p','pilot')
    if(mode!=='human')w.act(pilot.id,'spawnBot',mode)
    const other=mode==='human'?w.add('q','rival'):[...w.bots.values()][0].p
    if(mode!=='human')assert.equal(other.bot,mode)
    const spawn=(kind,z,i)=>Object.assign(parkedCraft({kind,x:400,y:110,z,yaw:0},i),{grounded:false,extension:1,rpm:1})
    const v=spawn(kind,-940,1),target=spawn('heli',-878,2)
    w.craft=[v,target];w.npcs=[];w.vehicles=[];w.actors=[pilot,other]
    w.board(pilot,v,0,true)
    const step=(coax,fire=false,aim=false)=>{
      w.time+=dt
      w.input('p',{yaw:0,pitch:0,coax,fire,aim})
      stationStep(w,v,w.craft,dt)
      w.flightLock(v,pilot,w.craft,dt)
    }
    for(let i=0;i<5;i++)step(true)
    assert.equal(v.target,null)
    w.board(other,target,0,true)
    other.role='driver'
    step(true)
    assert.equal(v.target,null)
    delete other.role
    step(false,false,true)
    assert.equal(v.target,null)
    const ticks=fighter(kind)?2:3
    for(let i=1;i<=ticks;i++){
      step(true)
      assert.equal(v.target,target.id)
      assert.equal(v.lock===1,i===ticks)
    }
    step(true,true)
    const missile=w.projectiles[0]
    assert.equal(missile.target,target.id)
    assert.equal(missile._.missile.speed,speed)
    const {x,y,z}=missile
    assert.equal(w.boltStep(missile,dt),true)
    const distance=Math.hypot(missile.x-x,missile.y-y,missile.z-z)
    assert.ok(Math.abs(distance-speed*dt)<1e-8)
    assert.equal(missile.target,target.id)
    assert.equal(v.rounds,7)
    step(false)
    assert.equal(v.target,null)
    w.act('p','reload')
    assert.equal(v.rounds,7)
    step(true)
    w.act('p','reload')
    assert.deepEqual([v.rounds,v.gunWait,v.gunSpan],[0,3,3])
    for(let i=0;i<89;i++)step(true)
    assert.equal(v.rounds,0)
    step(true)
    assert.equal(v.rounds,8)
    other.vehicle=null
    assert.equal(w.canLock(pilot,target),false)
    target.seats[0]=null
    step(true)
    assert.equal(v.target,null)
    w.boltStep(missile,dt)
    assert.equal(missile.target,null)
  })
}

for(const [kind,ticks] of Object.entries(ticksTo200))test(kind+' · rollout, flare, air cannon trajectory and field of fire',()=>{
  const v=parkedCraft({kind,x:400,y:0,z:-940,yaw:Math.PI/2},1)
  let time
  for(let i=1;i<240&&v.grounded;i++){
    navigate(v,{flight:true,z:1,jump:true},dt,[],()=>assert.fail('impact'),()=>true)
    if(v.speed*3.6>=200&&!time)time=i*dt
  }
  assert.equal(time,ticks*dt)
  assert.ok(!v.grounded&&rotationSpeed(v)*3.6>=200)
  Object.assign(v,{speed:93,gear:1,pitch:0,bank:0,lateral:0,yaw:0,y:250,extension:1})
  assert.equal(touchdown(v,2).damage,0)
  assert.equal(touchdown(v,28).landing,'crash')
  assert.equal(gunOf(v).speed,396)
  for(const angle of [-55,-45,0,45,55]){
    const optical=direction(angle*Math.PI/180,0)
    const camera={x:v.x-10*optical.x,y:v.y+2,z:v.z-10*optical.z}
    const s=aimFromSight(v,camera,optical,[],[],null)
    const actual=new Vector3().copy(s.impact).sub(camera).normalize()
    assert.ok(actual.angleTo(new Vector3().copy(optical))<.004,kind+' at '+angle)
  }
  assert.ok(traverse(v,{yaw:Math.PI,pitch:0},{},dt,[]).dir.z>0)
})

test('swimming head is visible from water level and above, retaining death rules',()=>{
  const empty=new Map(),me={id:'p',hp:100}
  const swimmer={id:'q',hp:100,swimming:true,x:water[0].x,z:-700,y:water[0].y-1.18}
  for(const y of [1,240]){
    const c=new PerspectiveCamera(55,1,.035,330)
    c.position.set(swimmer.x,y,swimmer.z-22)
    c.lookAt(swimmer.x,water[0].y+.58,swimmer.z)
    c.updateMatrixWorld()
    const project=p=>projectPlayer(c,me,p,empty,empty,empty)
    assert.ok(project(swimmer))
    assert.ok(!project({...swimmer,hp:0}))
  }
})

test('rendered port follows motion without splicing a stale sample backwards through the hull',()=>{
  const v={kind:'salvo',x:6,y:0,z:0,hp:100,yaw:0,port:5,turret:Math.PI/2}
  const old=gunPose({...v,x:4,port:3})
  const e={type:'mounted',port:3,...old.muzzle,tx:old.muzzle.x+1,ty:old.muzzle.y,tz:old.muzzle.z,projectile:'s',salvoRocket:true}
  const pose=displayedBore(v,e)
  assert.deepEqual(pose.muzzle,gunPose({...v,port:3}).muzzle)
  const fx=projectileTrails(),live=new Map([['s',{...old.muzzle,kind:'rocket',salvoRocket:true}]])
  fx.event(e,pose);fx.update(.01,live)
  assert.equal(fx.mesh.count,0)
  live.get('s').x+=7
  fx.update(.01,live)
  assert.equal(fx.mesh.count,1)
  assert.ok(Math.abs(fx.mesh.instanceMatrix.array[0]-pose.muzzle.x)<.0001)
  assert.equal(e.x,old.muzzle.x)
})

test('side and diagonal fire leaves all mounted platforms without re-entering the exterior mesh',()=>{
  for(const [kind,{arc,low,high}] of Object.entries(stations)){
    const model=makeCar(kind),shell=model.getObjectByName('coachwork')
    const v={kind,hp:100,x:0,y:0,z:0,yaw:0}
    for(let i=-12;i<=12;i++)for(const pitch of [low,low/2,0,high/2,high]){
      const yaw=i*arc/12
      Object.assign(v,{turret:yaw,elevation:pitch,port:i>0?1:0})
      if(kind==='frigate')traverse(v,{yaw,pitch},{},dt,[])
      model.userData.update(v,0,dt,4)
      model.updateMatrixWorld(true)
      const {muzzle,dir}=gunPose(v)
      const ray=new Raycaster(new Vector3().copy(muzzle),new Vector3().copy(dir),0,20)
      assert.equal(ray.intersectObject(shell).length,0,kind+' '+i+' '+pitch)
    }
    model.userData.dispose()
  }
})
