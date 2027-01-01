import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {World} from '../sim.js'
import {fleetSpecs,moveBody,contactRange,traceWall} from '../public/rules.js'
import {coachPlans,equipment,coachForm} from '../public/coach-form.js'
import {makeCar} from '../public/cars.js'
import {parts,wheel} from '../public/coach.js'
import {runningGeometry} from '../public/utility-running.js'
import {newRoad} from '../public/utility-data.js'
import {buildings,district} from '../public/map.js'
import {upperVolumes} from '../public/district-volumes.js'
import {identity} from '../public/architecture.js'
import {blocks,decor} from '../public/world-regions.js'
import {frontage} from '../public/frontage.js'
import {sites} from '../public/exploration.js'
import {structureWalls} from '../public/site-layout.js'
import {roomFinish} from '../public/interior-detail.js'
import {fixtures} from '../public/venue-fixtures.js'
import {weapons,isGun,WEAPON} from '../public/arsenal.js'
import {aimSight} from '../public/camera.js'
import {weaponTip} from '../public/stance.js'
import {streetProps,propResponse} from '../public/roadside.js'
import {detonation} from '../public/detonation.js'
import {airflow} from '../public/airflow.js'
const dt=1/30

test('each hull fits its own raised equipment and has a repeatable set of stations',()=>{
  assert.deepEqual(Object.keys(fleetSpecs).sort(),Object.keys(equipment).sort())
  const forms=new Set()
  for(const kind in fleetSpecs){
    const m=parts()
    coachForm(m,kind)
    const a=m.finishMesh().attributes.position.array
    assert.ok(a.every(Number.isFinite),kind)
    forms.add(JSON.stringify([...a]))
    assert.ok(coachPlans[kind].length>=4)
  }
  assert.equal(forms.size,68)
  assert.notEqual(wheel('classic','taxi'),wheel('classic','sedan'))
  const rims=new Set()
  for(const [kind,s] of Object.entries(newRoad))if(!s.noTyres){
    const g=runningGeometry(kind,s)
    assert.equal(g,runningGeometry(kind,s))
    assert.ok(!rims.has(g),kind)
    rims.add(g)
    const p=g.attributes.position
    for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getY(i),p.getZ(i))<1.01,kind)
  }
})

test('lot details vary with address and clear the ground floor',t=>{
  const designs=new Set()
  let lots=0
  for(const b of [...buildings,...blocks]){
    const pieces=[]
    frontage(b,b.style==='glass'?'tower':b.style==='home'?'residential':'brick',(...a)=>pieces.push(a))
    for(const [x,y,w,h,d,c,depth] of pieces){
      assert.ok(Number.isFinite(x+y+w+h+d+c+depth)&&Math.min(w,h,d)>0)
      assert.ok(y-h/2>=(b.base??0)+2.8)
    }
    if(pieces.length){lots++;designs.add(JSON.stringify(pieces))}
  }
  assert.ok(lots>50&&designs.size>.98*lots)
  t.diagnostic(JSON.stringify({lots,designs:designs.size}))
})

test('street-facing details on set-back towers and shop roofs stay on a real wall',t=>{
  const zones=new Map(),noop=()=>{}
  const proxy={solid:noop,box:noop,light:noop,panel:noop,cap:noop,strut:noop,solar:noop,detail:noop,meta:{}}
  let tested=0,tiers=0
  for(const b of [...buildings,...blocks.filter(b=>identity(b))]){
    const {x,z,w,d,h,base=0,style}=b
    if(h<=6)continue
    const front=buildings.includes(b)?(z-48*Math.round(z/48)<0?0:2):identity(b).front
    const nx=[0,1,0,-1][front],nz=[1,0,-1,0][front],r=(nx?w:d)/2
    const sculpt=style==='glass'||style==='cinema'||style==='station'
    const wall={}
    if(sculpt){
      upperVolumes(b,identity(b),Math.min(h,style==='glass'?5.1:3.74),0,proxy,wall)
      assert.ok(wall.score,[style,x,z].join(' '))
      tiers++
    }else Object.assign(wall,{x:x+nx*r,z:z+nz*r,base,h})
    const y=wall.base+Math.min(wall.h*.5,5)
    const o={x:wall.x+nx*.11,y,z:wall.z+nz*.11}
    // The closest solid may be another abutting building at a shared wall.
    assert.ok(traceWall(o,{x:-nx,y:0,z:-nz},0)<.14,[x,z].join(' '))
    const p={x:wall.x-nx*.08,y:y-.35,z:wall.z-nz*.08}
    assert.equal(moveBody(p,0,0,.09,.75),false,[x,z].join(' '))
    const region=district(x,z)
    zones.set(region,1+(zones.get(region)||0))
    tested++
  }
  assert.ok(zones.size>=12&&tiers>400)
  t.diagnostic(JSON.stringify({tested,tiers,regions:Object.fromEntries(zones)}))
})

test('walk connected floor plans, check rendered fixtures against their solid boxes and overhead lights',t=>{
  let count=0
  for(const s of sites)for(const [i,f] of s.floors.entries()){
    const y=f.y,{x,z}=s.landing,label=s.id+' '+f.label
    const a=decor.find(b=>b.kind==='explore'&&b.id===s.id&&b.y===y)
    assert.ok(a&&a.label,label)
    let lights=0,props=0
    const check=(x,y,z,w,h,d)=>assert.ok(Number.isFinite(x+y+z+w+h+d)&&Math.min(w,h,d)>0,label)
    const solid=(x,u,z,w,h,d)=>{
      check(x,u,z,w,h,d)
      assert.ok(structureWalls.some(b=>b.site===s.id&&b.x===x&&b.z===z&&b.w===w&&b.h===h&&b.d===d&&Math.abs(b.base+h/2-u)<1e-5),label)
      props++
    }
    fixtures(s,i,y,solid,solid)
    assert.ok(a.pieces.length||props,label)
    roomFinish(a,s,{box:check,detail:check,light:(...p)=>{check(...p);lights++}},0xffffff)
    // Flood from the actual lift using half-metre swept player-body steps.
    const queue=[[0,0]],seen=new Set([0])
    let span=0
    for(let j=0;j<queue.length&&queue.length<640;j++){
      const [u,v]=queue[j]
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const r=u+dx,q=v+dz,key=r+q*1024
        if(seen.has(key)||Math.abs(x+r*.5-a.x)>s.w/2||Math.abs(z+q*.5-a.z)>s.d/2)continue
        const p={hp:100,x:x+u*.5,y,z:z+v*.5}
        moveBody(p,dx*.5,dz*.5,.32,1.76)
        if(Math.hypot(p.x-x-r*.5,p.z-z-q*.5)>.001)continue
        seen.add(key);queue.push([r,q]);span=Math.max(span,Math.hypot(r,q)*.5)
      }
    }
    assert.ok(span>=3&&queue.length>=40,label+' '+span+' '+queue.length)
    t.diagnostic('floor '+JSON.stringify([label,queue.length,+span.toFixed(2),a.pieces.length,props,lights]))
    count++
  }
  assert.equal(count,72)
})

test('a low speed nudge slides heavy furniture while a direct impact tips it',()=>{
  const w=new World()
  for(const kind of ['barrier','chair','table','crate','panel']){
    const prop=streetProps.find(p=>p.kind===kind)
    for(const speed of [.45,3]){
      const v={id:prop.id,x:prop.x,z:prop.z,y:0,yaw:0,tilt:0,_:{prop,age:0,vx:0,vz:speed,vy:0}}
      w.debris.clear();w.debris.set(prop.id,v)
      for(let i=0;i<50;i++)w.roadsideStep(dt)
      assert.ok(speed<1?v.tilt===0:v.tilt>1.5,kind)
    }
  }
})

test('crushed doors, detached trim and restored hinges agree on both sides',t=>{
  const saloons=['sedan','taxi','patrol','suv','sport','gt','apex','rally','nova','viper']
  const cabins=Object.keys(newRoad).filter(k=>newRoad[k].cab)
  let trim=0,hinges=0
  for(const kind of [...saloons,...cabins,'bike']){
    const s=fleetSpecs[kind],w=new World(),p=w.add('tester','Solo')
    const v=w.act(p.id,'callCraft',kind)
    assert.ok(v,kind)
    Object.assign(v,{x:377,y:0,z:-940,yaw:0})
    Object.assign(p,{x:377,y:0,z:-940,money:500000})
    w.board(p,v,0,true)
    assert.equal(p.vehicle,v.id)
    for(const [seat,x,z] of [[0,-.49,0],[1,.49,0],[0,0,.49],[0,0,-.49]]){
      const key=x<0?'left':x>0?'right':z>0?'front':'rear'
      const swing=x&&kind!=='bike'&&(!s.cab||seat<s.cab.count)
      const cap=swing&&w.doorLimit(v,seat)
      const hit=()=>w.dent(v,.223*s.hp,null,{x:v.x+s.w*x,y:v.y+.45,z:v.z+s.d*z},'collision')
      w.events.length=0
      hit()
      assert.equal(w.events.some(e=>e.type==='trim'),false)
      for(let n=0;n<8&&v.damage[key]<=.86;n++)hit()
      assert.ok(v.damage[key]>.86,kind+' '+key)
      const dropped=w.events.filter(e=>e.type==='trim')
      const detachable=saloons.includes(kind)||kind==='bike'&&!!x
      assert.equal(dropped.length,Number(detachable),kind+' '+key)
      if(detachable){
        assert.equal(dropped[0].mirror,!!x)
        assert.ok(Number.isFinite(dropped[0].vx+dropped[0].vz))
        trim++
      }
      if(swing){
        w.openDoor(v,seat)
        assert.ok(v['limit'+seat]<cap&&v['limit'+seat]>.2,kind+' '+key+' cap '+cap)
        w.openDoor(v,seat,true)
        assert.ok(v['stuck'+seat]>0&&v['limit'+seat]<=.095)
        hinges++
      }
      w.repair(p)
      assert.equal(v.hp,s.hp)
      if(swing){
        w.openDoor(v,seat)
        assert.equal(v['limit'+seat],cap)
        assert.equal(v['stuck'+seat],0)
      }
    }
    assert.ok(w.leave(p,{x:377+s.w/2+1,y:0,z:-940}))
    assert.ok(!v.seats[0]&&!p.vehicle)
  }
  t.diagnostic(JSON.stringify({hinges,trim}))
})

test('the launcher clears its own optic without affecting another view or the chassis',()=>{
  const v={kind:'salvo',x:377,y:0,z:-940,yaw:0,hp:100,speed:0,seats:['p'],elevation:.14}
  const local=makeCar(v.kind),other=makeCar(v.kind)
  try{
    for(const localOptic of [false,true,false]){
      local.userData.update({...v,localOptic},1,dt,3)
      other.userData.update(v,1,dt,3)
      assert.equal(local.getObjectByName('cradle').visible,!localOptic)
      assert.ok(local.getObjectByName('coachwork').visible&&other.getObjectByName('cradle').visible)
    }
  }finally{
    local.userData.dispose()
    other.userData.dispose()
  }
})

test('rotor spray follows the surface and a sliding two-wheeler leaves sparks until rest',()=>{
  const scene=new Group(),fx=detonation(scene),empty=new Map()
  const display=v=>{
    fx.update(dt,.23,new Map([[1,v]]),empty,empty,false)
    return scene.getObjectByName('dust')
  }
  const heli={kind:'heli',hp:300,rpm:1,x:-155,y:2,z:-540,yaw:0,speed:0}
  const spray=display(heli)
  assert.equal(spray.count,12)
  const sea=spray.instanceColor.getZ(0)
  const land=display({...heli,x:377,z:-940})
  assert.equal(land.count,12)
  assert.ok(land.instanceColor.getZ(0)<sea)
  assert.equal(display({...heli,y:16}).count,0)
  assert.equal(display({...heli,rpm:0}).count,0)
  for(const kind of ['bike','superbike','naked','dirtbike','cruiser','motogp']){
    const v={kind,x:377,y:0,z:-940,yaw:0,hp:100,speed:7,lateral:4,roll:1.18}
    display(v)
    const sparks=scene.getObjectByName('incandescent')
    assert.ok(sparks.count>0,kind)
    display({...v,speed:0,lateral:0})
    assert.equal(sparks.count,0,kind)
  }
})

test('a row of road cones transfers momentum and comes to rest without tunnelling',()=>{
  const w=new World(),prop=streetProps.find(p=>p.kind==='cone'&&p.x===16)
  w.debris.set(prop.id,{id:prop.id,x:prop.x,z:prop.z,y:0,tilt:0,yaw:0,_:{prop,age:0,vx:8,vz:0,vy:2.6}})
  for(let j=0;j<155;j++){
    w.roadsideStep(dt)
    for(const a of w.debris.values()){
      assert.ok(a.y>=0&&a.y<1.4&&a.x>=15.8&&a.x<25)
      assert.ok(Math.hypot(a._.vx,a._.vz)<=propResponse[a._.prop.kind].max)
      assert.ok(moveBody({...a},0,0,.15,.22))
    }
  }
  assert.ok(w.debris.size>=2)
  assert.ok([...w.debris.values()].every(a=>Math.hypot(a._.vx,a._.vz)<.04))
})

test('airflow moves smoke volume, fire and water plumes have separate light and height',()=>{
  const w=new World(),g={x:0,y:2,z:0,kind:'smoke',fuse:4}
  for(let i=0;i<30;i++){
    const z=g.z,x=g.x,wind=airflow(x,g.y,z,w.time,w.weather?.rain)
    assert.ok(w.projectileStep(g,dt))
    assert.ok(Math.abs(g.x-x-wind.x*dt)<1e-6&&Math.abs(g.z-z-wind.z*dt)<1e-6)
    w.time+=dt
  }
  const scene=new Group(),fx=detonation(scene),items=new Map()
  const light=scene.children.find(c=>c.isPointLight)
  const run=()=>fx.update(dt,0,items,items,items,false)
  assert.equal(fx.emit({x:0,y:.5,z:0,radius:6}),false);run()
  assert.ok(light.intensity>0)
  assert.equal(fx.emit({x:-151,y:-1,z:0,radius:6}),true)
  for(let i=0;i<21;i++)run()
  const dust=scene.getObjectByName('dust')
  let high=0
  for(let j=0;j<dust.count;j++){
    const a=dust.instanceMatrix.array,k=j*16
    high=Math.max(high,a[k+13]+Math.abs(a[k+5]))
  }
  assert.ok(high>4&&light.intensity===0)
})

test('detour around a wreck, merge and resume following the lane after a stopped queue',()=>{
  const w=new World(),driver=w.npcs.find(n=>n.role==='driver')
  const car=w.vehicles.find(v=>v.id===driver.vehicle)
  w.npcs=w.npcs.filter(n=>n.vehicle===car.id)
  w.shops=[]
  const obstacle=w.vehicles[0],leader=w.add('solo','driver'),z=car.z
  Object.assign(obstacle,{x:car.x+9,z,yaw:car.yaw})
  w.board(leader,obstacle,0)
  obstacle._.reason='signal'
  for(let i=0;i<104;i++)w.step(dt)
  assert.equal(car._.reason,'queue')
  assert.equal(car.speed,0)
  w.leave(leader);Object.assign(leader,{x:-35,z:0})
  Object.assign(obstacle,{hp:0,respawn:16})
  let detour=false,off=0,rejoined=false
  for(let i=0;i<1020;i++){
    w.step(dt)
    if(car._.detour)detour=true
    if(detour)off=Math.max(off,Math.abs(car.z-z))
    if(detour&&car.x>obstacle.x+3&&!car._.detour&&Math.abs(car.z-z)<1.25&&car.speed>1){rejoined=true;break}
  }
  assert.ok(rejoined&&off>1.5,'detour '+detour+' lateral '+off+' return '+rejoined)
  assert.equal(car.hp,fleetSpecs[car.kind].hp)
})

test('each gun projects its reticle from both perspectives and cannot fire through a wall',t=>{
  const w=new World(),p=w.add('solo','sight'),camera=new PerspectiveCamera(65,1.6,.03,500)
  const state={players:new Map([[p.id,p]]),vehicles:new Map(),craft:new Map(),npcs:new Map(),poles:new Map(),debris:new Map()}
  let count=0,near=0
  for(let weapon=0;weapon<weapons.length;weapon++)if(isGun(weapon)){
    for(const z of [-48,-37.98]){
      Object.assign(p,{x:16.5,y:0,z,weapon,pitch:0,yaw:0,aim:true})
      const origin=new Vector3(p.x,1.55,z),dir=new Vector3(0,0,1)
      const tip=weaponTip(p)
      assert.ok(tip&&Number.isFinite(tip.x+tip.y+tip.z))
      const limit=traceWall(origin,dir)
      for(const shoulder of [0,.41]){
        camera.position.copy(origin)
        if(shoulder)camera.position.add(new Vector3(shoulder,.24,-2.8))
        camera.lookAt(origin.clone().addScaledVector(dir,Math.min(20,limit)))
        camera.updateMatrixWorld(true)
        const result=aimSight(camera,{origin,dir,yaw:0,pitch:0,aim:true},p,state)
        const hit=new Vector3().copy(result.end)
        assert.ok(Number.isFinite(result.point.x+result.point.y)&&hit.z<=z+limit+.005,weapons[weapon].name)
        assert.ok(result.blocked||Math.hypot(result.point.x*1.6,result.point.y)<=.014)
        if(z>-40){assert.ok(limit<1&&hit.distanceTo(origin)<1.2);near++}
        count++
      }
    }
  }
  assert.ok(count>20&&near===count/2)
  t.diagnostic('aim '+count+' near '+near)
})

test('melee distinguishes solid stops from free recovery without extending the contact range',()=>{
  const w=new World(),p=w.add('solo','strike')
  w.step(dt)
  const v=w.vehicles[0]
  for(const [z,car,stop] of [[-48,false,undefined],[-37.98,false,'stone'],[-48,true,'metal']]){
    Object.assign(p,{x:16.5,y:0,z,yaw:0,pitch:car?-.63:0,weapon:WEAPON.BAT,aim:true})
    if(car)Object.assign(v,{x:16.5,z:z+1.6,y:0,yaw:Math.PI/2})
    w.swingContact(p,{weapon:p.weapon,heavy:false,combo:1,yaw:0,aim:true,strike:4})
    const e=w.events.findLast(a=>a.type==='shot')
    assert.equal(e.stop,stop)
    assert.ok(Math.hypot(e.x-e.tx,e.y-e.ty,e.z-e.tz)<=contactRange(p.weapon)+.001)
  }
})

test('six motorcycles separate the rider and slide to rest after a hard oblique strike',()=>{
  let count=0
  for(const [kind,s] of Object.entries(fleetSpecs)){
    if(!['bike','superbike','naked','dirtbike','cruiser','motogp'].includes(kind))continue
    const w=new World(),p=w.add('solo','rider'),v=w.act(p.id,'callCraft',kind)
    Object.assign(v,{x:377,z:-940,y:0,yaw:0})
    w.board(p,v,0,true)
    p.protect=0;w.step(dt)
    Object.assign(v,{speed:21,lateral:10})
    w.crash(v,null,{nx:0,nz:-1,building:true},p)
    assert.ok(!p.vehicle&&p.bail>0&&!v.seats[0]&&v.hp<s.hp,kind)
    for(let i=0;i<75;i++)w.step(dt)
    assert.ok(p.hp>0&&v.roll>1.3&&Math.hypot(v.speed,v.lateral)<.01,kind)
    const d=Math.hypot(v.x-377,v.z+940)
    assert.ok(d>2&&d<9,kind)
    count++
  }
  assert.equal(count,6)
})
