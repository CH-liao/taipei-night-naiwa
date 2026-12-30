import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {emergencyExit,specialMovement} from '../recovery.js'
import {delta,unpack,stepSeconds as dt} from '../public/sync.js'
import {craftSpecs,roadSpecs,lockPoint} from '../public/rules.js'
import {fleetControls} from '../public/fleet-craft-physics.js'
import {parkedCraft} from '../public/flight.js'
import {gunOf,stations,magazine,bomb,seeker} from '../public/gunnery.js'
import {armor,spendHeavy} from '../mounted-guns.js'
import {boardingRate,transferPlan,transferPose} from '../public/boarding.js'

const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
function lab(){
  const w=new World(()=>.5),p=w.add('pilot','Test')
  Object.assign(p,{x:550,z:-940,y:0,yaw:0,protect:0,armor:0,hp:100})
  w.npcs=[];w.vehicles=[];w.craft=[];w.actors=[p]
  return {w,p}
}
test('independent racks, global and specialised calibres, hulls and protection',()=>{
  assert.deepEqual(magazine,{interval:1,reload:2,clip:8})
  const data={...roadSpecs,...craftSpecs}
  for(const [kind,hp] of Object.entries({apc:800,skycar:200,jet:280,stealth:250,vtol:270,b2:380,railtank:1150}))
    assert.equal(data[kind].hp,hp,kind)
  assert.equal(armor.tank.blast,.35)
  for(const key of ['stealth','vtol','jet']){
    assert.equal(armor[key].bullet,.75)
    const {interval,damage,structure,burstRadius,splash,speed,spread}=stations[key].gun
    assert.deepEqual([interval,damage,structure,burstRadius,splash,speed,spread],[1/15,22,5.5,3.4,22,220,({jet:.008,stealth:.007,vtol:.009})[key]])
  }
  assert.equal(armor.b2.bullet,.70)
  assert.equal(data.jet.speed,425/3.6)
  for(const [kind,coax,damage] of [['railtank',true,11],['heli',false,11],['gunship',false,30.8],['ufo',false,13],
    ['tank',false,300],['tank',true,11],['apc',false,16],['railtank',false,380],['b2',true,184]])
    assert.equal(gunOf({kind,coax}).damage,damage)
  const {w}=lab(),v=parkedCraft({kind:'hoverbike',x:490,z:-940,yaw:0},77),rocket=stations.hoverbike.gun
  for(let n=0;n<4;n++){w.time=n;assert.ok(spendHeavy(w,v,rocket))}
  assert.equal(v.rounds,0)
  assert.ok(spendHeavy(w,v,seeker))
  assert.equal(v.rounds,7)
  w.time=4.99
  assert.ok(!spendHeavy(w,v,rocket))
  w.time=5
  assert.ok(spendHeavy(w,v,rocket))
  assert.equal(v.rounds,3)
  assert.ok(spendHeavy(w,v,seeker))
  assert.equal(v.rounds,6)
})

test('air brake on airborne stealth is smooth, sustains 38 m/s, recovers to cruise',()=>{
  const v=parkedCraft({kind:'stealth',x:500,z:-940,yaw:0},22)
  Object.assign(v,{y:145,grounded:false,speed:76})
  for(const z of [-1,1]){
    for(let j=0;j<180;j++){
      const before=v.speed
      fleetControls(v,{flight:true,z},dt)
      assert.ok(Math.abs(v.speed-before)<1&&v.speed>=38&&!v.stall)
    }
    near(v.speed,z<0?38:534/3.6)
  }
})
test('live projectile vs tank armour, compression core, blast annulus and sprint escape',()=>{
  const {w,p}=lab()
  for(const dist of [0,5.94,6.1]){
    const v=w.loanVehicle('tank',{x:620,y:0,z:-940,yaw:0})
    w.vehicles=[v]
    const b=lockPoint(v),gun=stations[dist?'ufo2':'mech'].gun
    const shot={id:'q',by:p.id,source:'machine',kind:'rocket',...b,x:b.x-(dist||4),fuse:0,field:!!dist,
      _:{dir:{x:1,y:0,z:0},gun,owner:p}}
    const hp=v.hp
    assert.equal(w.projectileStep(shot,dt),false)
    near(hp-v.hp,dist?106*(dist<=6?.51:.35):42*.63)
  }
  w.vehicles=[]
  const center={...lockPoint(p),x:p.x-1,by:'enemy'}
  w.pullWell(center,null,9,dt)
  near(p.x-center.x,.87)
  for(let n=0;n<60;n++){
    w.input(p.id,{x:1,yaw:Math.PI/2,sprint:true})
    w.step(dt)
    w.pullWell(center,null,9,dt)
  }
  assert.ok(p.x-center.x>9)
})

function dropBomb(w,p,x,y,z,source='b2'){
  const g={id:'bomb'+w.projectiles.length,kind:'rocket',by:p.id,source,bomb:true,x,y,z,vx:0,vy:-15,vz:0,fuse:14,
    _:{owner:p,dir:{},gun:bomb}}
  for(let n=0;n<100;n++){
    if(!w.projectileStep(g,dt))return null
    if(g.kind==='flame'){w.projectiles.push(g);return g}
  }
  assert.fail('no surface encounter')
}
test('bomb on road and roof, pulse bounds, water and oldest-first per aircraft cap',()=>{
  const {w,p}=lab()
  const flame=dropBomb(w,p,620,4,-940)
  assert.equal(flame.fieldRadius,3.8)
  assert.equal(flame.fuse,18)
  Object.assign(p,{x:622,hp:100})
  for(let n=1;n<=540;n++){
    assert.equal(w.projectileStep(flame,dt),n<540)
    if(n<=30)assert.equal(p.hp,100-7*Math.floor(n/15))
    if(n===30)p.x=624
  }
  assert.equal(p.hp,86)
  w.projectiles=[]
  const wall=dropBomb(w,p,10.4,2,-15.5)
  Object.assign(p,{x:11.8,y:0,z:-15.5})
  for(let n=0;n<15;n++)w.projectileStep(wall,dt)
  assert.equal(p.hp,86)
  const roof=dropBomb(w,p,86,26,655)
  near(roof.y,21.845)
  Object.assign(p,{x:86,y:19,z:655})
  for(let n=0;n<15;n++)w.projectileStep(roof,dt)
  assert.equal(p.hp,86)
  assert.equal(dropBomb(w,p,-155,4,80),null)
  assert.ok(w.events.some(e=>e.type==='splash'))
  w.projectiles=[]
  for(let i=0;i<9;i++){
    w.time+=.35
    assert.ok(dropBomb(w,p,620,4,-940))
  }
  assert.ok(dropBomb(w,p,620,4,-940,'second'))
  assert.equal(w.projectiles[0]._.expired,true)
  assert.equal(w.projectiles.filter(a=>!a._.expired).length,9)
})
test('entry and exit timelines have a single shared rate across every seat',()=>{
  assert.equal(boardingRate,1.15)
  let count=0
  for(const [kind,s] of Object.entries({...roadSpecs,...craftSpecs})){
    const v={id:'body',x:0,y:0,z:0,yaw:0,kind}
    for(let seat=0;seat<s.seats;seat++)for(const out of [true,false]){
      const plan=transferPlan(v,seat,{x:s.w/2+.95,y:0,z:0,yaw:0},out,0)
      for(const t of [0,.25,.5,.75,1]){
        const a=transferPose(plan,v,plan.duration*t)
        assert.ok(Number.isFinite(a.x+a.y+a.z),kind+' '+seat)
      }
      if(kind==='jetski')near(plan.duration*boardingRate,3.12)
      count++
    }
  }
  assert.ok(count>=108)
})

for(const [type,brake] of [['manual',true],['automatic',false],['building',false],['low',true]]){
  test(type+' descent, air controls, opening, flare, recovery and two independent decoders',()=>{
    const {w,p}=lab()
    const low=type==='low'
    if(type==='building'){
      Object.assign(p,{y:75,airborne:true,vy:-1})
      specialMovement(w,p,dt)
    }else{
      const v=parkedCraft({kind:'heli',x:560,z:-940,yaw:Math.PI/2},7)
      Object.assign(v,{y:low?25:105,grounded:false,speed:17,vy:-2})
      w.craft=[v]
      w.board(p,v,0,true)
      assert.ok(emergencyExit(w,p,v))
      near(p._.descent.x,17)
      w.craft=[]
    }
    assert.equal(p.skydive,!low)
    const phases=new Set(),peers=[{},{}]
    let previous,flare=0,peak=0,lag=0,open=0
    for(let n=0;n<1800;n++){
      const firstTurn=p.canopy==='glide'&&p.chuteTime<1.35
      w.input(p.id,{glideX:firstTurn?1:0,glideZ:brake?-1:1,jump:type==='manual'&&n===24})
      specialMovement(w,p,dt)
      if(p.canopy==='open'){
        if(!open&&!low)assert.ok(type==='manual'?p.y>70:p.y>18&&p.y<21)
        open++
      }
      phases.add(p.canopy)
      peak=Math.max(peak,-p.vy)
      if(p.parachute)flare=Math.max(flare,p.flare)
      lag=Math.max(lag,Math.abs(p.bankInput-p.pendulum))
      if(n%12===0||!p.canopy||p.chuteTime<dt*1.1){
        const frame=w.snapshot()
        const packet=JSON.stringify({...delta(frame,previous),full:!previous})
        previous=unpack({...frame,full:true},{})
        for(const peer of peers){
          const other=unpack(JSON.parse(packet),peer).players.get(p.id)
          for(const key of ['parachute','skydive','canopy','action','chuteTime','flare','bankInput','pendulum'])
            assert.equal(other[key],p[key],key)
        }
      }
      if(!p.canopy)break
    }
    assert.ok(open>=21&&open<=24)
    if(!low&&type!=='manual')assert.ok(peak>25&&peak<=34)
    assert.ok(flare>.9&&lag>.2)
    assert.deepEqual([...phases],[...low?[]:['dive'],'open','glide',brake?'step':'roll',null])
    assert.equal(p.hp,100)
    assert.equal(p.airborne,false)
  })
}
