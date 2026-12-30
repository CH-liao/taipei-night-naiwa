import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {command} from '../missions.js'
import {WEAPON} from '../public/arsenal.js'
import {arsenal} from '../pvp-bot.js'
import {spawns} from '../public/map.js'
import {drive,resetDrive} from '../public/driving.js'
import {aimFromSight,direction,stations} from '../public/gunnery.js'
import {formationPoint} from '../public/formation.js'
import {interceptDecoy} from '../mirage.js'
import {escortStep} from '../mounted-guns.js'
import {parkedCraft,navigate} from '../public/flight.js'
const dt=1/30
function arena(){
  const w=new World(()=>.25),p=w.add('pilot','試駕')
  Object.assign(p,{x:630,y:0,z:-884,protect:100})
  const room={world:w,host:p.id}
  const spawn=mode=>command(room,p.id,'spawnBot',mode)
  const tick=n=>{for(let i=0;i<n;i++)w.step(dt)}
  return {w,p,room,spawn,tick}
}
test('practice roster is server-only, staggered, capped and yields real seats',()=>{
  const {w,p,room,spawn,tick}=arena()
  spawn('hive');assert.equal(w.bots.size,0)
  for(const mode of ['ground','vehicle','vehicle','vehicle'])spawn(mode)
  tick(7)
  assert.equal(w.bots.size,3)
  assert.equal(new Set([...w.bots.values()].map(b=>b.phase)).size,3)
  const robots=w.snapshot().players.filter(a=>a.bot)
  assert.equal(robots.length,3)
  assert.ok(robots.every(a=>a.name.startsWith('[BOT]')&&!a._))
  command(room,p.id,'transfer',robots[0].id)
  assert.equal(room.host,p.id)
  for(let i=0;i<7;i++)w.add('guest'+i,'試駕')
  assert.equal(w.players.size,8)
  assert.equal(w.bots.size,0)
  spawn('vehicle')
  assert.equal(w.bots.size,0)
  assert.ok(![...w.craft,...w.vehicles].some(v=>v.practice))
})
test('foot duels, error, vehicle counter and return to foot use normal inputs',()=>{
  const {w,p,spawn,tick}=arena()
  spawn('ground')
  const [b]=w.bots.values()
  Object.assign(b.p,{x:p.x,y:0,z:p.z-32})
  b.yaw=Math.PI
  tick(1)
  assert.ok(Math.abs(b.yaw)>3)
  assert.equal(b.p.weapon,WEAPON.RIFLE)
  tick(104)
  assert.ok(!b.car&&w.events.some(e=>e.type==='shot'&&e.id===b.p.id))
  assert.notEqual(b.p.yaw,b.bearing)
  const v=w.loanVehicle('sedan',{x:p.x,y:0,z:p.z,yaw:0})
  w.vehicles.push(v)
  w.board(p,v,0,true)
  tick(7)
  assert.ok(['salvo','tank','mech','railtank'].includes(b.car?.kind))
  w.leave(p,null,true)
  p.protect=100
  tick(103)
  assert.ok(!b.car&&!b.p.vehicle)
})
test('vehicle hunter, clear while dead and empty-room cleanup leave no practice assets',()=>{
  assert.ok(!arsenal.includes('hive')&&!arsenal.includes('spider'))
  for(const quit of [false,true]){
    const {w,p,spawn,tick}=arena()
    spawn('vehicle')
    tick(8)
    const [b]=w.bots.values()
    assert.ok(arsenal.includes(b.car.kind))
    assert.equal(b.p.vehicle,b.car.id)
    assert.equal(b.car.seats[0],b.p.id)
    const count=w.vehicles.length+w.craft.length
    w.projectiles.push({by:b.p.id},{by:p.id})
    if(quit)w.disconnect(p.id)
    else {p.hp=0;w.act(p.id,'clearBots')}
    assert.equal(w.players.size,quit?0:1)
    assert.equal(w.bots.size,0)
    assert.equal(w.vehicles.length+w.craft.length,count-1)
    assert.equal(w.projectiles.at(-1).by,p.id)
    assert.ok(!w.projectiles.some(g=>g.by===b.p.id))
  }
})
test('all eight spawn footprints have open sky, including fallback after a roof is rejected',()=>{
  const w=new World()
  assert.equal(w.openSpawn({},{x:22,y:0,z:8.3}),false)
  for(const [index,s] of spawns.entries()){
    assert.ok(w.openSpawn({},{...s,y:0}),JSON.stringify(s))
    const p=w.add('guest-'+index,'訪客')
    assert.ok(!p.waitingSpawn&&w.openSpawn(p,p))
  }
})
test('Songshan stations wake with visitors and leave the runway clear',()=>{
  const {w,p,tick}=arena()
  const active=()=>w.npcs.filter(n=>n._.district==='airport'&&!n._.asleep)
  Object.assign(p,{x:442,z:-714})
  tick(16)
  assert.ok(active().length>=25)
  assert.ok(active().every(n=>n.z> -770))
  Object.assign(p,{x:0,z:0})
  tick(18)
  assert.equal(active().length,0)
})
test('direct gun bearing converges on the optical centre across all tubes and aircraft',()=>{
  for(const kind of ['salvo','jet','stealth','vtol','mirage']){
    for(let port=0;port<(kind==='salvo'?12:1);port++){
      const v={kind,x:590,y:150,z:-860,yaw:0,turret:-1,elevation:0,port,extension:1}
      const o={x:v.x,y:v.y+4,z:v.z-10}
      const s=aimFromSight(v,o,direction(.78,kind==='salvo'?1.34:.16),[],[])
      assert.equal(v.limited,false)
      assert.ok(v.trackError<1e-6)
      assert.equal(s.designation,s.end)
      const {muzzle:m,dir:d}=s.pose
      const t=(s.end.z-m.z)/d.z
      assert.ok(Math.hypot(m.x+t*d.x-s.end.x,m.y+t*d.y-s.end.y)<.01,kind)
    }
  }
  assert.equal(stations.salvo.gun.reload,3)
  assert.equal(stations.salvo.high,80*Math.PI/180)
  assert.equal(stations.skyfort.gun.radius,15.3)
  assert.equal(stations.skyfort.gun.blast,112.2)
})
test('mirage first hull contact or timeout starts a new ten second timer',()=>{
  for(const hit of [true,false]){
    const {w,p}=arena(),v=w.act(p.id,'callCraft','mirage')
    w.board(p,v,0,true)
    Object.assign(v,{x:630,y:120,z:-884,grounded:false,yaw:0})
    w.act(p.id,'equipment','mode')
    assert.equal(v.wingLeft,30)
    w.time+=hit?4:30
    escortStep(w,v,[v])
    if(hit){
      assert.equal(v.wingWait,0)
      const q=formationPoint(v,0),o={...q,z:q.z-20,y:q.y+1}
      interceptDecoy(w,'other',o,{x:0,y:0,z:1},{end:{...o,z:q.z+20}})
    }
    assert.equal(v.wingLeft,0)
    assert.equal(v.wingWait,10)
    w.time+=9.9;w.act(p.id,'equipment','mode');assert.equal(v.wingLeft,0)
    w.time+=.2;w.act(p.id,'equipment','mode');assert.equal(v.wingLeft,30)
  }
})
test('fighter full-power climb and dive, launch and truck high-speed steering',()=>{
  for(const [kind,max] of Object.entries({jet:30,stealth:32,vtol:24,mirage:42})){
    for(const sign of [1,-1]){
      const v=parkedCraft({kind,x:620,z:-860,y:170,yaw:0},1)
      Object.assign(v,{grounded:false,speed:60})
      for(let j=0;j<36;j++)navigate(v,{flight:true,z:1,jump:sign>0,crouch:sign<0},dt,[],()=>{},()=>true)
      assert.ok(Math.abs(v.vy-sign*max)<.1,kind+' '+v.vy)
    }
  }
  for(const kind of ['salvo','mammoth']){
    const v={kind,x:0,z:0,yaw:0,hp:600}
    resetDrive(v)
    if(kind==='mammoth')v.speed=40
    for(let i=0;i<30;i++)drive(v,{x:kind==='mammoth'?-1:0,z:1},dt)
    if(kind==='salvo')assert.ok(v.speed>13)
    else assert.ok(v.speed>39&&v.speed/v.spin<85)
  }
})

test('normal runway throttle adds one second to 100 km/h and holds each fighter below rotation',()=>{
  for(const [kind,seconds,rotation] of [['jet',2.2,41],['stealth',71/30,40],['mirage',70/30,37],['vtol',64/30,35]]){
    const v=parkedCraft({kind,x:300,z:-940,yaw:Math.PI/2},0)
    let hundred
    for(let tick=1;tick<=120&&v.grounded;tick++){
      navigate(v,{flight:true,jump:true,z:1},dt,[],()=>assert.fail('runway collision'),()=>true)
      if(!hundred&&v.speed>=100/3.6)hundred=tick/30
      if(v.speed<rotation)assert.ok(v.grounded)
    }
    assert.equal(hundred,seconds)
    assert.ok(!v.grounded&&v.speed>=rotation&&v.speed<rotation+1)
  }
})
