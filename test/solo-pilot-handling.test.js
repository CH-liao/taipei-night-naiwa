import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {World} from '../sim.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {carsTouch,blockedByWall,resetDrive,drive} from '../public/driving.js'
import {fleetSpecs,roadSpecs} from '../public/rules.js'
import {callModels} from '../public/summon-ui.js'
import {makeCar} from '../public/cars.js'
import {detonation} from '../public/detonation.js'
import {freshOptions,glideNear} from '../public/quality.js'
import {readFileSync} from 'node:fs'
import {mitigate} from '../public/balance.js'
const dt=1/30
const discs=['ufo','ufo2','hive']
const rotors=['heli','gunship','tandem']
const fresh=kind=>Object.assign(parkedCraft({kind,x:440,z:-860,y:180,yaw:.82},1),{grounded:false,rpm:1})
const step=(v,i,n=20)=>{
  for(let j=0;j<n;j++)navigate(v,{flight:true,...i},dt,[],()=>assert.fail('impact'),()=>true)
}
for(const kind of [...discs,...rotors])test(kind+' · climb and descend vertically without rocking or creeping',()=>{
  const v=fresh(kind)
  step(v,{jump:true,moveYaw:1.4})
  assert.ok(v.y>181&&v.vy>0)
  assert.equal(v.pitch,0)
  step(v,{crouch:true,moveYaw:-2},60)
  assert.ok(v.y<180&&v.vy<0)
  assert.deepEqual([v.x,v.z,v.pitch,v.bank],[440,-860,0,0])
})
for(const kind of discs)test(kind+' · lateral, diagonal and reverse input track live mouse azimuth, independently of firing angle',()=>{
  const w=new World(),p=w.add('p','pilot'),v=w.act('p','callCraft',kind)
  w.board(p,v,0,true)
  for(const angle of [0,1.5,Math.PI,-2.7])for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1],[1,1]]){
    w.input('p',{flight:true,moveYaw:angle,yaw:-.42,x,z,fire:true})
    const a=fresh(kind)
    step(a,p._.input)
    const dx=a.x-440,dz=a.z+860,d=Math.hypot(dx,dz)
    const projection=dx*(Math.sin(angle)*z-Math.cos(angle)*x)+dz*(Math.cos(angle)*z+Math.sin(angle)*x)
    assert.ok(d>1&&Math.abs(projection/d/Math.hypot(x,z)-1)<1e-7)
    assert.ok(Math.abs(a.yaw-.82)<1e-12)
  }
  const a=fresh(kind)
  step(a,{moveYaw:0,z:1},10)
  step(a,{moveYaw:Math.PI/2,z:1},30)
  assert.ok(a.x>444&&a.z>-860)
})
test('carrier clears old square corners at all headings, blocks the actual rim and can reverse off a wall',()=>{
  const v={...fresh('hive'),x:-74.5,z:136.6,y:0}
  for(let i=0;i<16;i++){
    v.yaw=i*Math.PI/8
    assert.ok(!blockedByWall(v,fleetSpecs.hive))
    const clipped={...v,z:136.4}
    assert.ok(blockedByWall(clipped,fleetSpecs.hive))
    assert.ok(!blockedByWall(clipped,fleetSpecs.hive,{...v,z:136.3}))
    const b={kind:'sedan',yaw:0,x:v.x+13,z:v.z+13,y:2}
    assert.ok(!carsTouch(v,b)&&!carsTouch(b,v))
    b.z=v.z
    assert.ok(carsTouch(v,b)&&carsTouch(b,v))
  }
})
test('all road motorcycles can initiate a slide, brake and settle with no reverse lurch',()=>{
  const bikes=Object.keys(roadSpecs).filter(k=>k==='bike'||roadSpecs[k].bike)
  assert.equal(bikes.length,6)
  for(const kind of bikes){
    const v={kind,yaw:0}
    resetDrive(v)
    for(let n=0;n<45;n++)drive(v,{z:1},dt)
    assert.ok(v.speed>8,kind)
    for(let n=0;n<9;n++)drive(v,{x:1,z:1},dt)
    assert.ok(v.yaw<-.015,kind)
    for(let n=0;n<6;n++)drive(v,{x:1,brake:true},dt)
    assert.ok(Math.abs(v.lateral)>.05,kind)
    for(let n=0;n<90;n++)drive(v,{brake:true},dt)
    assert.ok(Math.hypot(v.speed,v.lateral)<.05,kind)
  }
})
test('gunship full speed blades advance without quarter-turn strobing at common frame rates',()=>{
  const m=makeCar('gunship'),v=fresh('gunship'),rotor=m.getObjectByName('mainRotor')
  try{
    v.speed=fleetSpecs.gunship.speed
    for(const fps of [24,30,40,60,90,120]){
      const prev=rotor.rotation.y
      m.userData.update(v,1,1/fps,15,-1)
      const angle=(rotor.rotation.y-prev+Math.PI*2)%(Math.PI*2)
      assert.ok(angle*fps>43.2&&Math.abs(Math.sin(2*angle))>.1)
      assert.equal(m.getObjectByName('rotorExposure').visible,true)
    }
  }finally{m.userData.dispose()}
})
test('salvo flash and sparks survive the economy budget and expire without affecting ordinary explosions',()=>{
  const scene=new Scene(),world=new Group(),fx=detonation(world,scene),flash=world.getObjectByName('salvoFlash')
  for(const salvoRocket of [false,true]){
    fx.emit({x:400,y:5,z:-861,radius:8.4,salvoRocket})
    fx.update(.1,0,new Map(),new Map(),new Map(),false,true)
    assert.equal(flash.count,salvoRocket?11:0)
    for(let i=0;i<8;i++)fx.update(.1,i,new Map(),new Map(),new Map())
    assert.equal(flash.count,0)
  }
})
test('depth precision improves smoothly at altitude and retains near clearance at touchdown',()=>{
  assert.equal(glideNear(180,1),.035)
  assert.equal(glideNear(2,7.3),.035)
  assert.ok(glideNear(180,7.3)>.8)
  for(let h=2;h<250;h++)assert.ok(Math.abs(glideNear(h,7.3)-glideNear(h-1,7.3))<.025)
})
test('vest and helmet absorb only torso and head damage respectively',()=>{
  const kit={armor:100,helmet:50}
  assert.equal(mitigate(kit,100,0,100).damage,75)
  assert.equal(mitigate(kit,100,100,0).damage,80)
  assert.equal(mitigate(kit,100,0,0).damage,100)
})
test('stats are visit-only and both catalogue counts reflect live data',()=>{
  const old={stats:true,sensitivity:4}
  assert.deepEqual(freshOptions(old),{sensitivity:4})
  assert.equal(old.stats,true)
  const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
  const page=source('public/index.html'),n=Object.keys(fleetSpecs).length
  assert.match(page,new RegExp('data-vehicle-count>'+n+'<'))
  assert.match(page,new RegExp('data-summon-count>'+callModels.length+'<'))
  assert.equal(new Set(callModels).size,n)
  assert.match(source('README.md'),new RegExp(n+' 款載具清單'))
  assert.match(source('README.md'),new RegExp(n+' 款載具圖鑑'))
  assert.doesNotMatch(source('public/hud.js'),/招喚/)
})
