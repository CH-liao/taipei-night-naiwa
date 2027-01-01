import {testHull} from './facility-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {World} from '../sim.js'
import {stationStep} from '../mounted-guns.js'
import {guided,fighter,stations} from '../public/gunnery.js'
import {craftSpecs} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'
import {projectileTrails} from '../public/projectile-trails.js'
import {detonation} from '../public/detonation.js'
import {throwEffects} from '../public/throwables.js'

test('tank shells sweep near and far hulls, preserving blast, maximum range and naval speed',()=>{
  assert.equal(stations.frigate.gun.speed,94)
  assert.equal(stations.railtank.gun.speed,202)
  for(const distance of [3,94,188,250,500]){
    const w=new World(),p=w.add('a','guest'),v=w.act(p.id,'callCraft','tank'),target=w.vehicles.find(a=>a.kind==='sedan')
    w.craft=[];w.vehicles=[v,target];w.actors=[p];w.npcs=[]
    Object.assign(v,{x:410,y:300,z:-940,yaw:0,extension:1})
    w.board(p,v,0,true)
    w.input(p.id,{fire:true,yaw:0,pitch:0,coax:false})
    stationStep(w,v,[v],dt)
    const g=w.projectiles[0],z=g.z
    Object.assign(target,{x:g.x,y:g.y-.7,z:z+distance,yaw:Math.PI/2,hp:600})
    let tick=1
    while(tick<=82&&w.projectileStep(g,dt))tick++
    assert.ok(g.tankShell&&g.vz===188)
    assert.equal(tick,({3:1,94:15,188:30,250:40,500:79})[distance])
    const boom=w.events.find(e=>e.type==='boom')
    assert.equal(boom.metal,distance<490)
    assert.equal(boom.radius,6.5)
    if(distance<490)assert.equal(target.hp,300)
    else assert.ok(Math.abs(g.z-z-490)<.02)
  }
})

function endpoint(mesh,index,end,p){
  const data=mesh.instanceMatrix.array,j=16*index+(end?4:0)
  assert.ok(Math.hypot(data[j]-p.x,data[j+1]-p.y,data[j+2]-p.z)<.0001)
  if(p.airCannon){
    assert.ok(data[j+3]<-2&&data[j+3]>=-3)
    assert.ok(data[j+11]>=.126&&data[j+11]<.252)
    return
  }
  if(p.voidShot){
    assert.ok(data[j+3]<-4&&data[j+3]>=-5)
    const width=p.voidShot===2?.663:.2754
    assert.ok(data[j+11]>=width-1e-6&&data[j+11]<=width*2)
    return
  }
  if(p.plasma){
    assert.ok(data[j+3]<0&&data[j+3]>=-1)
    assert.ok(data[j+11]>.11&&data[j+11]<.24)
    return
  }
  const alpha=data[j+3]-(p.tankShell?1:p.chain||p.voice==='chain'?2:0)
  assert.ok(alpha>0&&alpha<(p.skyStrike?.25:.15))
  const factor=p.skyStrike?.56/.052:p.gravityOrb?-5:p.tankShell?-10:p.salvoRocket?18:p.vehicleRocket||p.chain||p.voice==='chain'?3:1
  assert.ok(data[j+11]/factor>0&&data[j+11]/factor<.11)
}

test('one guest fires each physical vehicle round and every guided launch mode from its real muzzle',()=>{
  const armed=Object.keys(stations)
  const primary=armed.filter(k=>stations[k].gun.radius||stations[k].gun.airCannon)
  const secondary=[...armed.filter(guided),'b2','spider','fang']
  for(const alternate of [false,true])for(const kind of alternate?secondary:primary){
    const w=new World(),p=w.add('solo','試飛員'),v=testHull(w,p,kind)
    const air=!!craftSpecs[kind],missile=alternate&&guided(kind)
    w.actors=[p];w.npcs=[];w.craft=air?[v]:[];w.vehicles=air?[]:[v]
    Object.assign(v,{x:485,y:air?28:0,z:-833,yaw:Math.PI/2,speed:15,grounded:false})
    w.board(p,v,0,true)
    for(let i=0;i<6;i++){
      w.input(p.id,{fire:i===5,yaw:v.yaw,pitch:.02,coax:alternate,aim:false})
      w.time+=dt
      stationStep(w,v,[v],dt)
      if(guided(kind))w.flightLock(v,p,[v],dt)
    }
    const e=w.events.find(e=>e.type==='mounted'||e.type==='launch'),g=w.projectiles[0]
    assert.equal(g.kind,missile?'bolt':'rocket',kind)
    assert.equal(e.projectile,g.id)
    const fx=projectileTrails(),live=new Map([[g.id,g]])
    fx.event(e)
    for(let i=0;i<(g.airCannon?2:4);i++){
      assert.ok(w.projectileStep(g,dt))
      fx.update(dt,live)
      if(kind==='spider'){
        assert.ok(g.web||g.venom)
        assert.equal(fx.mesh.count,0)
      }else{
        assert.equal(fx.mesh.count,i+1,kind)
        endpoint(fx.mesh,0,false,e)
        endpoint(fx.mesh,i,true,g)
      }
    }
  }
})

test('player rockets and launched grenades leave trails, hand throws and hitscan previews do not',()=>{
  for(const weapon of [20,21]){
    const w=new World(),p=w.add('hero','單人')
    Object.assign(p,{x:485,y:0,z:-833,yaw:Math.PI/2,protect:0})
    w.give(p,weapon)
    w.input(p.id,{fire:true,yaw:p.yaw,pitch:.3,aim:true})
    w.step(dt)
    const launch=w.events.find(e=>e.type==='shot'),g=w.projectiles[0]
    assert.equal(g.weapon,weapon)
    const fx=projectileTrails()
    fx.event(launch)
    fx.update(dt,new Map([[g.id,g]]))
    assert.equal(fx.mesh.count,1)
    endpoint(fx.mesh,0,false,launch)
    endpoint(fx.mesh,0,true,g)
  }
  const fx=projectileTrails()
  const throws=new Map([7,8,22,23].map(weapon=>['g'+weapon,{kind:'throwable',x:0,y:1,z:0,weapon}]))
  for(const [id,g] of throws)fx.event({...g,projectile:id,type:'shot'})
  fx.event({x:2,y:3,z:4,type:'mounted',voice:'mountedMG'})
  fx.event({x:2,y:3,z:4,type:'mounted',projectile:'fake',preview:true})
  fx.event({x:2,y:3,z:8,type:'boom',projectile:'fake'})
  fx.update(dt,throws)
  for(const g of throws.values())g.z=3
  fx.update(dt,throws)
  assert.equal(fx.mesh.visible,false)
})

test('only the rotary trail is six times standard fast-round width at both quality limits',()=>{
  for(const quality of ['ultraLow','high']){
    const fx=projectileTrails({quality})
    for(const chain of [true,false]){
      fx.update(0,null)
      fx.event({type:'mounted',voice:chain?'chain':'autocannon',projectile:'r',x:0,y:2,z:0})
      fx.update(dt,new Map([['r',{kind:'rocket',chain,x:0,y:2,z:5,vz:173,vx:0,vy:0}]]))
      assert.ok(Math.abs(fx.mesh.instanceMatrix.array[15]-.031*(chain?6:1))<.00001)
    }
  }
})

test('tank smoke stays behind the impact, thins and expires in the same batch',()=>{
  for(const quality of ['ultraLow','high']){
    const fx=projectileTrails({quality}),{mesh}=fx
    const g={kind:'rocket',x:0,y:2,z:0,tankShell:true},live=new Map([['g',g]])
    for(let i=0;i<49;i++){g.z=i*188/60;fx.update(1/60,live)}
    fx.event({type:'boom',projectile:'g',x:0,y:2,z:151})
    g.z=160
    fx.update(dt,live)
    assert.equal(mesh.instanceMatrix.array[16*mesh.count-10],151)
    live.clear()
    for(let i=0;i<18;i++)fx.update(dt,live)
    assert.ok(mesh.count>10)
    endpoint(mesh,mesh.count-1,true,{...g,z:151})
    for(let i=0;i<22;i++)fx.update(dt,live)
    assert.equal(mesh.visible,false)
  }
})

test('a bending path retains past coordinates and joins smoothly, expires after impact and clears on exit',()=>{
  const fx=projectileTrails(),{mesh}=fx,buffer=mesh.instanceMatrix
  assert.ok(mesh.isInstancedMesh&&mesh.material.transparent&&mesh.material.forceSinglePass)
  assert.ok(!mesh.material.depthWrite&&mesh.material.depthTest)
  const g={kind:'bolt',x:5,y:10,z:2},live=new Map([['b',g]])
  const points=[{...g},{x:6,y:10,z:3},{x:6.25,y:10.2,z:4},{x:5.7,y:10.6,z:5}]
  for(const pos of points){
    Object.assign(g,pos)
    fx.update(dt,live)
  }
  fx.event({type:'boom',projectile:'b',x:5,y:11,z:6})
  live.clear()
  fx.update(dt,live)
  assert.equal(mesh.count,4)
  assert.deepEqual(buffer.updateRanges,[{start:0,count:64}])
  for(let i=0;i<4;i++){
    endpoint(mesh,i,false,points[i])
    if(i<3){
      endpoint(mesh,i,true,points[i+1])
      assert.deepEqual(buffer.array.slice(i*16+12,i*16+16),buffer.array.slice(i*16+24,i*16+28))
    }
  }
  endpoint(mesh,3,true,{x:5,y:11,z:6})
  const alpha=buffer.array[55]
  fx.update(.1,live)
  assert.ok(buffer.array[55]<alpha)
  fx.update(.32,live)
  assert.ok(!mesh.visible&&!mesh.count)
  const version=buffer.version
  fx.update(dt,live)
  assert.equal(buffer.version,version)
  fx.event({type:'launch',projectile:'b',x:4,y:5,z:6})
  fx.event({type:'burst',projectile:'b',x:4,y:5,z:8})
  fx.update(dt,live)
  assert.equal(mesh.count,1,'close impact in one packet')
  fx.update(dt,null)
  live.set('b',g)
  fx.update(dt,live)
  assert.equal(mesh.count,0,'reused id in a new room')
  g.z++
  fx.update(dt,live)
  assert.equal(mesh.count,1)
  fx.update(1.5,live)
  assert.equal(mesh.count,0,'tab resumed after the smoke expired')
})

test('a single long flight reuses its ring and never renews stale smoke or draws a jump across the map',()=>{
  const fx=projectileTrails(),{mesh}=fx,buffer=mesh.instanceMatrix
  const g={kind:'rocket',x:0,y:1,z:0,weapon:20},live=new Map([['g',g]])
  for(let i=0;i<140;i++){
    g.z+=.4
    fx.update(1/120,live)
    assert.equal(mesh.instanceMatrix,buffer)
    assert.ok(mesh.count<=19)
    if(i)endpoint(mesh,mesh.count-1,true,g)
  }
  assert.ok(buffer.array[2]>30)
  g.x+=500
  fx.update(dt,live)
  assert.equal(mesh.count,0)
  g.x+=1
  fx.update(dt,live,true)
  assert.ok(mesh.count===1&&buffer.array[7]<.1)
  Object.assign(g,{rest:true,field:'gravity'})
  for(let i=0;i<15;i++)fx.update(dt,live)
  assert.equal(mesh.visible,false)
})

test('rocket and missile exhaust keep the glow without superimposing opaque smoke balls',()=>{
  const blank=new Map(),throws=throwEffects(),blasts=detonation(new Group())
  const live=new Map([
    ['r',{kind:'rocket',weapon:20,x:1,y:3,z:9,vx:0,vy:0,vz:42,fuse:2}],
    ['b',{kind:'bolt',x:1,y:3,z:8,yaw:0,pitch:.1}]
  ])
  throws.update(dt,live)
  blasts.update(dt,0,blank,blank,live)
  assert.equal(throws.group.getObjectByName('smoke').count,0)
  assert.equal(blasts.group.getObjectByName('rollingSmoke').count,0)
  assert.equal(throws.group.getObjectByName('throwFlash').count,3)
  assert.equal(blasts.group.getObjectByName('incandescent').count,3)
})
