import { fireInterval } from '../public/arsenal.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import WebSocket from 'ws'
import { World } from '../sim.js'
import { multiplayer } from '../network.js'
import { LatencyProbe, ShotHistory, rewindSeconds, maxRewind } from '../lag.js'
import { sendAt, unpack, stepSeconds as dt, ticksPerPacket } from '../public/sync.js'

test('only current control pong counts, jitter and extreme RTT are bounded',()=>{
  const probe=new LatencyProbe(),token=probe.ping(20)
  assert.equal(probe.pong(Buffer.alloc(5),300),false)
  assert.equal(probe.pong(token,19),false)
  assert.equal(rewindSeconds(probe.rtt),0)
  assert.equal(probe.pong(token,70),true)
  assert.equal(probe.pong(token,600),false)
  for(const ms of [53,810,48,54])assert.equal(probe.pong(probe.ping(1000),1000+ms),true)
  assert.equal(probe.rtt,.053)
  assert.equal(rewindSeconds(55),.25)
  assert.equal(maxRewind,.25)
  assert.equal(rewindSeconds(-1),0)
  assert.equal(rewindSeconds(Infinity),0)
  assert.ok(Math.abs(rewindSeconds(probe.rtt)-.1363333333)<1e-8)
})

function scene(){
  const w=new World(),a=w.add('a','A'),b=w.add('b','B')
  const car=w.vehicles.find(v=>v.kind==='sedan')
  Object.assign(a,{x:0,y:0,z:136,yaw:0,protect:0})
  Object.assign(b,{x:0,y:0,z:146,yaw:Math.PI,protect:0})
  w.actors=[a,b]
  w.vehicles=[];w.craft=[];w.shops=[];w.npcs=[]
  const lag=w.lag=new ShotHistory(),probe={rtt:.2-dt*(ticksPerPacket+.5)}
  lag.join(a,probe,0);lag.join(b,probe,0)
  const record=(change=()=>{})=>{
    for(let i=1;i<=5;i++){
      w.time=i*ticksPerPacket*dt
      change(i)
      lag.record(w.time,w.snapshot())
    }
    w.time=.4
  }
  const shot=(o={x:0,y:1.22,z:136},d={x:0,y:0,z:1})=>lag.prepare(w,a).trace(a,o,d,64)
  return {w,a,b,car,lag,shot,record,probe}
}

for(const hz of [15,20,30])test('shot rewind follows '+hz+' Hz connection timing and keeps the full capped history',()=>{
  const {w,a,b,lag,probe,shot}=scene()
  lag.join(a,probe,0,hz)
  probe.rtt=.1
  const delay=.1+1/hz+dt/2
  for(let tick=1;tick<60;tick++){
    w.time=tick*dt
    b.x=(w.time-2+delay)*8
    if(sendAt(tick,hz))lag.record(w.time,w.snapshot())
  }
  w.time=2
  assert.ok(Math.abs(lag.prepare(w,a).time-(2-delay))<1e-8)
  assert.equal(shot().target,b)
  probe.rtt=2
  assert.ok(Math.abs(lag.prepare(w,a).time-(2-maxRewind))<1e-8)
  assert.ok(lag.frames.length<=Math.ceil(maxRewind*hz)+2)
  lag.join(a,probe,w.time,hz)
  assert.equal(lag.prepare(w,a),undefined)
})

test('interpolated pose is hittable without moving live actors or reviving stale targets',()=>{
  const {w,a,b,lag,shot,record,probe}=scene()
  probe.rtt-=dt
  record(i=>{b.x=(i-3.5)*.62})
  const before={x:b.x,z:b.z,action:b.action,hp:b.hp}
  assert.equal(w.trace(a,{x:0,y:1.22,z:136},{x:0,y:0,z:1},64).target,undefined)
  const hit=shot()
  assert.equal(hit.target,b)
  assert.equal(hit.part,'chest')
  assert.deepEqual({x:b.x,z:b.z,action:b.action,hp:b.hp},before)
  b.hp=0
  assert.equal(shot().target,undefined)
  b.hp=100
  lag.join(b,probe,w.time)
  assert.equal(shot().target,undefined,'reconnect cannot restore an older life')
  w.time+=1
  assert.equal(lag.prepare(w,a),undefined,'no extrapolating through an empty room')
  for(let i=0;i<80;i++)lag.record(w.time+=dt*2,w.snapshot())
  assert.ok(lag.frames.length<=6)
})

test('the yaw seam takes the short arc and keeps the muzzle-facing pose',()=>{
  const {b,record,shot,probe}=scene()
  probe.rtt-=dt
  Object.assign(b,{weapon:2,aim:true,action:'aim'})
  record(i=>{b.yaw=i<=3?Math.PI-.12:-Math.PI+.12})
  assert.equal(shot({x:0,y:1.35,z:136}).part,'neck')
})

test('old stance and doorway exposure control contact, never a live fallback through occlusion',()=>{
  for(const crouch of [true,false]){
    const {b,record,shot}=scene()
    b.crouch=crouch
    record()
    b.crouch=!crouch
    const hit=shot({x:0,y:1.61,z:136})
    assert.equal(hit.target,crouch?undefined:b)
  }
  for(const visible of [true,false]){
    const {a,b,w,record,shot}=scene()
    const x=visible?16:19
    Object.assign(a,{x,z:-8})
    Object.assign(b,{x,z:-12.6})
    record()
    if(visible)b.x=19
    else b.z=-10.2
    const o={x,y:1.2,z:-8},d={x:0,y:0,z:-1}
    assert.equal(w.trace(a,o,d,64).target,visible?undefined:b)
    assert.equal(shot(o,d).target,visible?b:undefined)
    if(!visible)assert.ok(shot(o,d).end.z> -11.25)
  }
})

test('a vehicle hull shields the lane both at the rendered instant and at the current muzzle',()=>{
  for(const covered of [true,false]){
    const {w,car,record,shot}=scene()
    Object.assign(car,{x:covered?0:5,y:0,z:140,yaw:0})
    w.vehicles=[car]
    record()
    car.x=covered?5:0
    const hit=shot({x:.12,y:.74,z:136})
    assert.equal(hit.target,car)
    assert.ok(hit.end.z<141)
  }
})

test('authoritative fire gate excludes empty, interrupted, repeated and postmortem shots',()=>{
  const {w,a,b}=scene()
  a.protect=3
  w.act(a.id,'equip',2)
  const trigger=()=>w.attack(a,{fire:true,aim:true})
  const shots=()=>w.events.filter(e=>e.type==='shot'&&e.first)
  const mag=a.inventory[2]
  for(const [obj,field,v] of [[a,'hp',0],[a,'vehicle','v1'],[a,'bail',1],[a,'reload',.2],
    [a._,'dodge',.3],[a._,'stun',.1],[a._,'cooldown',.1]]){
    const old=obj[field]
    obj[field]=v;trigger();obj[field]=old
    assert.equal(mag.ammo,12)
    assert.equal(shots().length,0)
    assert.equal(a.protect,3)
  }
  mag.ammo=0
  trigger();trigger()
  assert.ok(a.reload>0)
  assert.equal(shots().length,0)
  const reserve=mag.reserve
  for(let i=0;i<42;i++)w.step(dt)
  assert.deepEqual(mag,{ammo:12,reserve:reserve-12})
  trigger();trigger()
  assert.equal(a.protect,0)
  assert.equal(shots().length,1)
  assert.equal(mag.ammo,11)
  for(let i=1;i<Math.ceil(fireInterval(2)/dt);i++){w.step(dt);trigger()}
  assert.equal(shots().length,1)
  w.step(dt);trigger()
  assert.equal(shots().length,2)
  w.input(a.id,{fire:true})
  w.hurt(a,200,b,0)
  w.step(dt)
  assert.equal(a.hp,0)
  assert.equal(shots().length,2)
})

test('seven pellets use one pose sample, one debit and one damage event per target',()=>{
  const {w,lag,a,b,record}=scene()
  b.z=138
  record()
  let calls=0
  const prepare=lag.prepare.bind(lag)
  lag.prepare=(...args)=>{calls++;return prepare(...args)}
  w.act(a.id,'equip',4)
  Object.assign(a,{aim:true,pitch:-.14})
  w.attack(a,{fire:true})
  assert.equal(calls,1)
  assert.equal(a.inventory[4].ammo,5)
  assert.equal(w.events.filter(e=>e.type==='shot').length,7)
  assert.equal(w.events.filter(e=>e.type==='shot'&&e.first).length,1)
  assert.equal(w.events.filter(e=>e.type==='hit'&&e.id===b.id).length,1)
})

test('the 150-step shield stops damage, a valid attack removes it immediately, death restores it on respawn',()=>{
  const {w,a,b}=scene()
  const c=w.add('c','C')
  assert.equal(c.protect,5)
  for(let i=0;i<149;i++)w.step(dt)
  w.hurt(c,100,a,0)
  assert.equal(c.hp,100)
  w.step(dt)
  assert.equal(c.protect,0)
  w.hurt(c,100,b,0)
  assert.equal(c.hp,0)
  for(let i=0;i<125&&!c.hp;i++)w.step(dt)
  assert.equal(c.hp,100)
  assert.equal(c.protect,5)
  w.act(c.id,'equip',2)
  w.input(c.id,{fire:true,aim:true,pitch:1})
  w.step(dt)
  assert.equal(c.inventory[2].ammo,11)
  assert.equal(c.protect,0)
})

async function until(check,label){
  const end=performance.now()+5000
  while(!check()){
    if(performance.now()>end)assert.fail('Timed out waiting for '+label)
    await wait(2)
  }
}

for(const hz of [15,30])test('local WS '+hz+' Hz · two delayed viewpoints of the same runner, jitter, duplicate packets and forged time',async t=>{
  // Local isolated server. Only the fixture can arrange players on the empty
  // runway. All controls, probe challenges and observations travel over WS.
  const server=createServer(),sockets=multiplayer(server,null,{syncHz:hz}),peers=[]
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    for(const c of peers)c.ws.terminate()
    await new Promise(resolve=>server.close(resolve))
  })
  async function join(ms,resume){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/play',{autoPong:false})
    const c={ws,hits:[],shots:[],state:{},send:m=>ws.send(JSON.stringify(m))}
    peers.push(c)
    let i=0
    ws.on('ping',data=>setTimeout(()=>{
      if(ws.readyState===WebSocket.OPEN)ws.pong(data)
    },ms[i++%ms.length]))
    ws.on('message',data=>{
      const msg=JSON.parse(data)
      if(msg.type==='welcome')Object.assign(c,msg)
      if(msg.type!=='frame')return
      c.tick=msg.tick
      unpack(msg,c.state)
      for(const e of msg.events){
        if(e.type==='hit')c.hits.push(e)
        if(e.type==='shot')c.shots.push(e)
      }
    })
    await once(ws,'open')
    c.send({type:'join',mode:peers.length===1?'create':'join',code:peers[0].code,name:'runner',resume,sync:hz===30?2:undefined})
    await until(()=>c.tick,'first frame')
    assert.equal(c.syncHz,hz)
    c.conn=[...sockets.clients].find(s=>s.member?.id===c.id)
    return c
  }
  const a=await join([40,57,34]),b=await join(hz===30?[164,186,148]:[131,153,115]),runner=await join([7])
  const room=a.conn.room,w=room.world
  for(const [c,x,z] of [[a,-1,136],[b,1,136],[runner,-3,146]])
    Object.assign(w.find(c.id),{x,y:0,z,yaw:c===runner?Math.PI:0,protect:0})
  await until(()=>peers.every(c=>c.conn.probe.samples.length>=2),'two measured pongs per client')
  const rtt=c=>c.conn.probe.rtt
  assert.ok(rtt(a)<rtt(b))
  assert.ok(rtt(b)>.1)
  const comparison=[]
  const prepare=w.lag.prepare.bind(w.lag)
  w.lag.prepare=(world,p)=>{
    const saved=prepare(world,p)
    assert.ok(saved)
    return {trace(source,origin,dir,range){
      const live=world.trace(source,origin,dir,range)
      const old=saved.trace(source,origin,dir,range)
      comparison.push({live:live.target?.id===runner.id,old:old.target?.id===runner.id,ms:Math.round((w.time-saved.time)*1000)})
      return old
    }}
  }
  for(const c of [a,b])c.send({type:'act',action:'equip',value:2})
  for(const [i,c] of [a,b].entries()){
    // At 30 Hz the shorter rewind can still clip the live swinging arm
    // while walking. Sprint so the two rays genuinely test distinct poses.
    runner.send({type:'input',yaw:Math.PI,x:1,sprint:hz===30})
    const start=c.tick
    await until(()=>c.tick>=start+6&&c.state.players.get(runner.id).speed>4,'crossing target')
    const source=c.state.players.get(c.id),target=c.state.players.get(runner.id)
    const dx=target.x-source.x,dz=target.z-source.z
    const frame=c.tick
    const cmd={type:'input',seq:1,fire:true,aim:true,yaw:Math.atan2(dx,dz),pitch:Math.atan2(-.26,Math.hypot(dx,dz)),
      stamp:-999999,tick:-1024,rewind:123,damage:900,part:'head',targetId:c.id}
    // Hold the shot by measured RTT plus one interpolation packet. The
    // server simulates at 30 Hz, so release just before that processing tick.
    const ticks=Math.round((rtt(c)+1/hz)/dt+.5)
    await until(()=>room.frame>=frame+ticks-1,'delayed packet')
    c.send(cmd)
    c.send({...cmd,seq:2,fire:false})
    await until(()=>peers.every(v=>v.shots.length===i+1),'a single trigger')
    runner.send({type:'input',yaw:Math.PI})
    assert.equal(comparison[i].live,false)
    assert.equal(comparison[i].old,true)
    assert.equal(peers[0].hits.length,i+1)
    for(const v of peers){
      const h=v.hits.at(-1)
      assert.equal(h.id,runner.id)
      assert.equal(h.by,c.id)
      if(v===peers[0])t.diagnostic(JSON.stringify({index:i,frame,point:1.22,part:h.part,damage:h.damage,pose:target.gaitPhase,y:target.y,stamp:comparison[i]}))
      assert.ok(h.damage>0&&h.damage<=39)
      assert.deepEqual(v.hits,peers[0].hits)
    }
    await wait(370)
    c.send(cmd)
    c.send({...cmd,seq:2})
    c.send({type:'input',seq:3})
    await until(()=>peers.every(v=>v.state.players.get(c.id).ack===3),'newer input acknowledged')
    assert.equal(c.state.players.get(c.id).inventory[2].ammo,11)
    assert.equal(comparison.length,i+1)
  }
  // The Ximen entrance is open at x=17.5 and occluded at x=18.55.
  // Cross the actual doorway in both directions, using the same shot ray.
  w.npcs=[];w.shops=[];w.vehicles=[];w.craft=[]
  const src=w.find(b.id),dst=w.find(runner.id)
  Object.assign(src,{x:17.6,y:0,z:-8.5})
  Object.assign(dst,{x:17.6,y:0,z:-11.8,hp:100,yaw:0,hit:0})
  const visible=()=>{
    const dx=dst.x-src.x,dz=dst.z-src.z,d=Math.hypot(dx,dz,.26)
    return w.trace(src,{x:src.x,y:1.48,z:src.z},{x:dx/d,y:-.26/d,z:dz/d},64).target===dst
  }
  let seq=3
  for(const heading of [1,-1]){
    await wait(450)
    const steps=Math.round(rewindSeconds(rtt(b),1/hz)/dt)
    dst.x=heading>0?src.x:src.x+(steps-1)*.15
    assert.equal(visible(),heading>0)
    const start=room.frame
    await until(()=>b.tick>=start+4,'stationary door sample')
    const frame=b.tick
    runner.send({type:'input',x:heading,yaw:0})
    await until(()=>room.frame>=frame+steps-1,'cross the threshold')
    runner.send({type:'input',yaw:0})
    const input={type:'input',yaw:Math.PI,pitch:Math.atan2(-.26,3.3),aim:true}
    b.send({...input,seq:++seq,fire:true})
    b.send({...input,seq:++seq})
    await until(()=>peers.every(v=>v.state.players.get(b.id).ack===seq),'crossing shot')
    assert.equal(visible(),heading<0)
    assert.equal(comparison.at(-1).old,heading>0)
    assert.equal(comparison.at(-1).live,heading<0)
    for(const v of peers){
      assert.equal(v.hits.length,3)
      assert.equal(v.shots.at(-1).targetId,heading>0?runner.id:undefined)
      assert.deepEqual(v.hits,peers[0].hits)
    }
  }
  t.diagnostic(JSON.stringify({rttMs:[a,b].map(c=>c.conn.probe.samples.map(s=>Math.round(s*1000))),comparison}))
  const ammo=b.state.players.get(b.id).inventory[2].ammo
  b.ws.terminate()
  await until(()=>!a.state.players.has(b.id),'shooter disconnected')
  const resumed=await join([40],b.resume)
  assert.equal(resumed.id,b.id)
  resumed.send({type:'input',seq:seq-1,fire:true})
  resumed.send({type:'input',seq:seq+1,yaw:1})
  await until(()=>a.state.players.get(b.id)?.ack===seq+1,'first new command after reconnect')
  assert.equal(a.state.players.get(b.id).inventory[2].ammo,ammo)
  assert.equal(a.state.players.get(b.id).yaw,1)
})
