import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {parkedCraft} from '../public/flight.js'
import {specialMovement} from '../recovery.js'
import {boatPose,sailings,passage} from '../public/river-traffic.js'
import {krakenSight,krakenBore} from '../public/kraken-sight.js'
import {direction,stations,seekerPrompt} from '../public/gunnery.js'
import {guideText} from '../public/research-guide.js'
import {statusAt} from '../public/interaction-status.js'
import {labHint} from '../public/eclipse.js'

function scene(){
  const w=new World(),p=w.add('p','qa')
  const step=(n,input={})=>{while(n--){w.input(p.id,input);w.step(1/30)}}
  const use=()=>w.act(p.id,'use')
  const f=()=>w.act(p.id,'enter')
  return {w,p,step,use,f}
}
test('canopy touches the actual northern edge, fingers and deck before water',()=>{
  const {w,p}=scene()
  for(const [x,z,sea] of [[-1540,18.51],[-1530,16.1],[-1520,33],[-1540,53.45],[-1540,17,true]]){
    Object.assign(p,{x,y:.46,z,parachute:true,vy:-5,hp:100,swimming:false,airborne:true,yaw:Math.PI/2})
    p._.descent=null
    for(let i=0;i<40&&specialMovement(w,p,1/30);i++);
    assert.equal(p.swimming,!!sea)
    if(!sea)assert.equal(p.y,.4)
  }
})
test('ladder approaches the water side of the dock, a blocked landing backs down',()=>{
  for(const blocked of [false,true]){
    const {w,p,use,step}=scene()
    Object.assign(p,{x:-1524,y:-1.7,z:16,swimming:true})
    if(blocked)Object.assign(w.add('other','qa2'),{x:-1530,y:.4,z:17.25})
    use()
    let reached=false
    for(let i=0;i<130&&p.transit;i++){
      const {x,y,z}=p
      step(1)
      reached||=p.climb>0
      assert.ok(Math.hypot(x-p.x,y-p.y,z-p.z)<.32)
      assert.ok(p.y>=.39||p.z<15.52||p.x> -1525)
    }
    assert.ok(reached&&!p.transit)
    assert.equal(p.swimming,blocked)
    if(blocked)assert.ok(p.z<16)
  }
})
test('one F on the platform leaves a sound parked bike, unattended open sea bike splashes and sinks',()=>{
  for(const x of [-1540,-1560]){
    const {w,p,step,f}=scene()
    const v=parkedCraft({kind:'hoverbike',x,z:27,yaw:0},999)
    Object.assign(v,{y:1,grounded:false,ignition:true,rpm:1})
    w.craft.push(v);w.board(p,v,0,true)
    const hp=v.hp
    step(40);f()
    if(x===-1560){step(7);f()}
    step(160)
    assert.ok(!p.vehicle&&!p.parachute)
    if(x===-1540){assert.equal(v.y,.4);assert.equal(p.y,.4);assert.equal(hp,v.hp)}
    else assert.ok(v.y< -3&&p.swimming&&!v.hp)
  }
})
test('drain after reversing still permits reboarding via F',()=>{
  const {w,p,step,f,use}=scene()
  const at=(x,z)=>Object.assign(p,{x,y:-43,z,swimming:false,airborne:false})
  at(-1530,94);step(3);use();step(220);at(-1461,125);step(2);f();step(110)
  const v=w.craft.find(v=>v.id==='cabyss')
  step(32,{z:-1});step(65,{brake:true})
  assert.ok(v.z>120&&v.z<122)
  use();step(100)
  assert.ok(!p.vehicle&&!p.swimming)
  at(-1461,v.z);step(2);f();step(110)
  assert.equal(p.vehicle,v.id)
})
test('liner and small craft slide around the extended arm envelope, even when crossing from a flank',()=>{
  for(const lane of [sailings[29],sailings[30]]){
    let prev
    for(let j=0;j<360;j++){
      const t=j/60,b=passage(lane,t),k=(j-180)*.67
      const v={kind:'kraken',hp:2400,x:b.x+k*Math.cos(b.yaw),z:b.z-k*Math.sin(b.yaw),y:-.52}
      const q=boatPose(lane,t,[v],prev)
      assert.ok(Math.hypot(q.x-v.x,q.z-v.z)>=16.49+4.75*q.size)
      if(prev)assert.ok(Math.hypot(q.x-prev.x,q.z-prev.z)<1.2)
      prev={...q,time:t}
    }
  }
})
test('five Kraken centre captions and gun convergence from both muzzle sides',()=>{
  const v={x:-1500,y:-.52,z:350,yaw:0}
  for(let k=0;k<5;k++)for(const rounds of [1,2]){
    const camera={x:v.x,y:12,z:325},optical=direction(0,.1)
    const s=krakenSight(v,{krakenGun:k,krakenAmmo:rounds},camera,optical,0,.1,[],[],new Map())
    assert.ok(s.caption.length)
    if(k===4)assert.ok(s.caption.includes(seekerPrompt))
    if(k>1)continue
    const {dir,muzzle}=krakenBore(v,k,rounds,s.offset[0],.1+s.offset[1])
    const t=(v.z+200-muzzle.z)/dir.z
    assert.ok(Math.abs(muzzle.x+dir.x*t-v.x)<1.4)
    assert.ok(Math.abs(muzzle.y+dir.y*t-(camera.y+225*Math.tan(.1)))<7)
  }
})
test('void impact deals direct damage and only one delayed collapse',()=>{
  const {w,p}=scene(),a=w.add('a','A')
  w.actors=[p,a];w.npcs=[];w.craft=w.vehicles=[]
  Object.assign(a,{x:420,z:-940,y:0,protect:0,armor:0,helmet:0})
  const gun=stations.voidwalker.gun
  const g={kind:'rocket',by:'p',source:'c1',id:'pulse',weapon:20,voidShot:1,x:415,y:1,z:-940,vx:280,vy:0,vz:0,fuse:1,_:{gun,mount:'voidwalker',dir:{x:1,y:0,z:0},owner:p}}
  assert.ok(w.projectileStep(g,1/30))
  assert.equal(a.hp,78);assert.equal(g.field,'void');assert.equal(g.fieldRadius,7.2)
  for(let i=0;i<13;i++)assert.ok(w.projectileStep(g,1/30))
  assert.equal(a.hp,78);assert.ok(!w.projectileStep(g,1/30));assert.equal(a.hp,68)
})
test('read schedule changes on first success and an existing pass suppresses all three overrides',()=>{
  const {w,p,use,step}=scene()
  Object.assign(p,{x:1572,y:7,z:-1418});step(1);use();step(1)
  const q=w.snapshot().players[0]
  assert.equal(statusAt('card',q,w.time),'card')
  assert.match(labHint(q,w.time),/已讀取/)
  Object.assign(p,{pass:true,nextLab:null})
  for(const [x,y,z] of [[1572,-26,-1418],[1548,-65,-1418],[1548,-65,-1461]]){
    Object.assign(p,{x,y,z});step(22);use()
    assert.ok(!p.nextLab&&!w.labAlarm)
  }
})
test('B4 tube, B1–B3 east rooms and freight rows retain a direction when off course',()=>{
  for(const [x,y,z] of [[1628,-65,-1331],...[-19,-31,-43].map(y=>[-1430.62,y,105]),
    [1612.05,0,-1480],[1644.42,0,-1409.3],[1655.43,0,-1444],[1694,0,-1467]]){
    const msg=guideText({x,y,z,hp:100},0,new Map(),Math.PI,false)
    assert.match(msg,/[↖↑↗→↘↓↙←]/)
  }
})

test('Kraken ink, shock and jet use separate recharge clocks while firing stays manual',()=>{
  const {w,p,step}=scene()
  Object.assign(p,{x:-1530,y:-43,z:94})
  step(3)
  const v=w.craft.find(c=>c.id==='cabyss')
  Object.assign(v,{x:-1650,y:-.52,z:210,grounded:true})
  w.abyssUnlock=w.time;p.clearance=v.generation;w.board(p,v,0,true)
  const op=key=>w.act(p.id,'equipment',key)
  step(30)
  op('mode');op('shock')
  const start=w.time
  assert.equal(v._.shockReady,start+8);assert.equal(v._.inkReady,start+6.6)
  step(1,{nitro:true,z:1});assert.ok(v.boost>3)
  step(191);op('mode');op('shock');assert.ok(!v.ink&&!v.shock&&v.charge<1)
  step(7);op('mode');assert.ok(v.ink)
  step(41);assert.equal(v.charge,1)
  step(1);op('shock');assert.ok(v.shock>w.time)
  step(95)
  op('next')
  step(1,{yaw:.6,pitch:.12,fire:true})
  const g=w.projectiles.find(a=>a.by===p.id)
  assert.ok(g&&g.chain&&Math.abs(g.yaw-.6)<.001&&Math.abs(g.pitch-.12)<.001)
  step(45,{z:1,nitro:true});step(18,{z:1})
  assert.ok(Math.abs(v.speed*3.6-310)<.01)
})
test('the sailing crew does not flip when the centreline meets a Kraken',()=>{
  const lane=sailings[0],q=passage(lane,10)
  const v={kind:'kraken',hp:2400,x:q.x+.1,z:q.z,y:lane.water.y}
  const a=boatPose(lane,299/30,[v]),b=boatPose(lane,10,[v])
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1)
})
