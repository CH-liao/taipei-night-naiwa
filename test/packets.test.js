import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer,SnapshotPressure,quickRoom} from '../network.js'
import {World} from '../sim.js'
import {delta,groups,indexFrame,sendAt,stepSeconds,unpack,wireNumber} from '../public/sync.js'

const wire=x=>JSON.parse(JSON.stringify(x,wireNumber))
for(const hz of [15,20,30])test('packed '+hz+' Hz snapshots round-trip full entities, exact deltas and removals',()=>{
  const w=new World(),a=w.add('one','甲'),b=w.add('two','乙')
  const packed={},classic={}
  let previous,last=0,count=0,tuples=0
  for(let tick=1;tick<=120;tick++){
    if(tick===3)w.act(a.id,'equip',2)
    if(tick===37)w.act(a.id,'drop')
    if(tick===52)w.act(a.id,'equip',8)
    if(tick===78)w.remove(b.id)
    if(tick===93)w.add('three','丙')
    a.ack=tick
    w.input(a.id,{yaw:tick/19,pitch:.23,x:Math.sin(tick/22),z:Math.cos(tick/22),fire:tick===7||tick===55,jump:tick===15})
    w.step(stepSeconds)
    if(!sendAt(tick,hz))continue
    const state=structuredClone(w.snapshot()),steps=tick-last,current=indexFrame(state)
    const frame=packed=>wire({...delta(state,previous,steps,packed,current),full:!previous,steps})
    const packet=frame(true)
    unpack(packet,packed)
    unpack(frame(false),classic)
    for(const group of groups){
      tuples+=(packet[group]??[]).filter(Array.isArray).length
      assert.equal(packed[group].size,state[group].length)
      assert.deepEqual(packed[group],classic[group])
      for(const row of state[group]){
        const received=packed[group].get(row.id)
        if(row.age!==undefined)assert.ok(Math.abs(row.age-received.age)<=.00051)
        for(const k of ['x','y','z','yaw'])if(Number.isFinite(row[k]))
          assert.ok(Math.abs(received[k]-row[k])<=.00051)
      }
    }
    assert.equal(packed.players.get(a.id).ack,tick)
    assert.deepEqual(packed.players.get(a.id).inventory,wire(a.inventory))
    previous=current;last=tick;count++
  }
  assert.equal(count,4*hz)
  assert.ok(tuples>count*15)
})

test('A car tuning kit and inventory delta coexist on spawn, modification, late join and full resync',()=>{
  const player=(ammo,x=0)=>({id:'p1',age:0,x,inventory:[null,{ammo,reserve:720}]})
  const car=(kit,x=0)=>({id:'g4',kind:'apex',kit,x})
  for(const mode of [1,2,3]){
    const state={},initial={players:[player(12)],vehicles:[car(0)]}
    unpack({...initial,full:true},state)
    let prior=indexFrame(initial)
    for(const [kit,ammo,x] of [[256,11,0],[768,10,2],[0,9,4],[128,8,4]]){
      const frame={players:[player(ammo,x)],vehicles:[car(kit,x)]}
      const index=indexFrame(frame),packet=delta(frame,prior,1,mode>=2,index,mode===3)
      unpack(JSON.parse(JSON.stringify(packet)),state)
      const late=unpack(JSON.parse(JSON.stringify({...frame,full:true})),{})
      for(const replica of [state,late]){
        assert.deepEqual(replica.vehicles.get('g4'),car(kit,x))
        assert.deepEqual(replica.players.get('p1').inventory,player(ammo).inventory)
      }
      prior=index
    }
    unpack({vehicles:[car(128)],full:true},state)
    assert.deepEqual(state.vehicles.get('g4'),car(128))
  }
})

test('repeating submillimetre moves never accumulate drift across numeric and opaque ids',()=>{
  const client={}
  let previous
  for(let i=0;i<500;i++){
    const row={x:-.0005+i*.00013,z:i%2?-.0001:-.0018,age:i%5===2?0:i/30,action:'idle',stride:[i,7]}
    const frame={npcs:['n0','n007','n8','not-a-number'].map(id=>({id,...row}))}
    unpack(wire({...delta(frame,previous,1,true),steps:1}),client)
    previous=indexFrame(frame)
    for(const entity of frame.npcs){
      const got=client.npcs.get(entity.id)
      assert.deepEqual({...got,age:0},{...wire(entity),age:0})
      assert.ok(Math.abs(got.age-entity.age)<.00051)
    }
  }
})

async function until(ok){
  const end=Date.now()+4000
  while(!ok()&&Date.now()<end)await delay(10)
  assert.ok(ok())
}

async function fixture(t,syncHz,pressure){
  const server=createServer(),wss=multiplayer(server,null,{syncHz,pressure}),peers=[]
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{
    for(const peer of peers)peer.ws.terminate()
    for(const s of wss.clients)s.terminate()
    server.close()
  })
  const connect=async(sync,code,resume,mode)=>{
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/play')
    const peer={ws,seen:[],hits:[],state:{},frames:[],full:0,compact:0,kits:0}
    peers.push(peer)
    ws.on('message',(data,binary)=>{
      assert.equal(binary,false,'all browser messages are UTF-8 text frames')
      const m=JSON.parse(data)
      if(m.type==='welcome')Object.assign(peer,m)
      if(m.type!=='frame')return
      if(!m.online)peer.compact++
      if(m.full)peer.full++
      if(m.players?.some(row=>(Array.isArray(row)?row.at(-1):row)?.kit))peer.kits++
      unpack(m,peer.state)
      const player=peer.state.players.get(peer.id)
      peer.frames.push({tick:m.tick,steps:m.steps,hz:m.syncHz,online:m.online,locked:m.locked,host:m.host,ammo:player.inventory[2].ammo})
      for(const e of m.events){
        if(e.type==='marker')peer.seen.push(e.value)
        if(e.type==='hit')peer.hits.push(e)
      }
    })
    await once(ws,'open')
    ws.send(JSON.stringify({type:'join',mode:mode??(code?'join':'create'),name:'user',code,sync,resume}))
    await until(()=>peer.frames.length>0)
    return peer
  }
  const socket=peer=>Array.from(wss.clients).find(s=>s.member?.id===peer.id)
  return {connect,socket,peers}
}

test('v3 ammo debit patches round-trip 24 items, same-tick changes, withdrawals and full refreshes without altering prior snapshots',()=>{
  const w=new World(),p=w.add('runner','p')
  const state={},snapshot=structuredClone(w.snapshot()),before=indexFrame(snapshot)
  unpack(wire({...snapshot,steps:1,full:true}),state)
  const original=state.players.get(p.id).inventory
  p.inventory[19].ammo--
  p.x+=.52
  p.spin=.74
  const next=structuredClone(w.snapshot()),current=indexFrame(next)
  const packet=wire(delta(next,before,1,true,current,true))
  const v2=wire(delta(next,before,1,true,current,false))
  assert.ok(JSON.stringify(packet.players).length<JSON.stringify(v2.players).length/4)
  assert.deepEqual(packet.players[0].at(-1).kit,[19,299,6000])
  unpack(packet,state)
  assert.equal(original[19].ammo,300)
  assert.deepEqual(state.players.get(p.id).inventory,p.inventory)
  p.inventory[23]=null
  p.inventory[20]={ammo:0,reserve:0}
  p.inventory[15].reserve=944
  const last=delta(w.snapshot(),current,1,true,null,true)
  assert.deepEqual(last.players[0].kit,[15,30,944,20,0,0,23,null,null])
  unpack(wire(last),state)
  assert.deepEqual(state.players.get(p.id).inventory,p.inventory)
  unpack(wire({...snapshot,steps:1,full:true}),state)
  assert.deepEqual(state.players.get(p.id).inventory,original)
})

test('mixed v1/v2/v3 reload and observe the same weapon selection, heat and holster; v3 regains sparse patches on v2 departure',async t=>{
  const {connect,socket}=await fixture(t,30)
  const a=await connect(3),b=await connect(3,a.code),classic=await connect(undefined,a.code)
  const p=socket(a).room.world.find(a.id)
  const players=[a,b,classic]
  const actor=peer=>peer.state.players.get(a.id)
  const waitAll=ok=>until(()=>players.every(peer=>ok(actor(peer))))
  assert.deepEqual(players.map(c=>c.sync),[3,3,1])
  Object.assign(p,{x:0,y:0,z:137,yaw:0})
  for(const k of [12,16,19])a.ws.send(JSON.stringify({type:'act',action:'equip',value:k}))
  a.ws.send(JSON.stringify({type:'input',seq:1,yaw:0,pitch:1,fire:true}))
  await waitAll(v=>v.inventory[19].ammo<300&&v.spin>0&&v.heat>0)
  a.ws.send(JSON.stringify({type:'input',seq:2,yaw:0,pitch:1}))
  await waitAll(v=>v.ack===2)
  for(const peer of players){
    const v=actor(peer)
    assert.equal(v.loaded,true)
    assert.equal(v.weapon,19)
    assert.deepEqual(v.slots,[0,12,3,4,16,6,19,8])
    assert.equal(v.holster,12)
    assert.equal(v.sling,16)
    assert.equal(v.inventory[19].ammo,p.inventory[19].ammo)
    assert.equal(peer.kits>0,peer!==classic)
  }
  const v2=await connect(2,a.code)
  players.push(v2)
  const prev=a.kits
  p.inventory[20]=null
  await waitAll(v=>v.inventory[20]===null)
  assert.equal(a.kits,prev)
  assert.equal(v2.kits,0)
  players.pop()
  v2.ws.close()
  await until(()=>a.state.players.size===3)
  p.inventory[20]={ammo:1,reserve:4}
  await waitAll(v=>v.inventory[20]?.reserve===4)
  assert.ok(a.kits>prev)
  assert.equal(classic.kits,0)
})

for(const hz of [15,20,30])test('mixed '+hz+' Hz and classic peers see each event once across joins, refresh and resume',async t=>{
  const {connect,socket,peers}=await fixture(t,hz)
  const modern=await connect(2)
  const old=await connect(undefined,modern.code)
  assert.equal(modern.syncHz,hz)
  assert.equal(old.syncHz,15)
  const room=socket(modern).room
  const {world}=room
  assert.equal(world.lag.connections.get(world.players.get(modern.id)).interval,1/hz)
  assert.equal(world.lag.connections.get(world.players.get(old.id)).interval,1/15)
  let seq=0
  const step=world.step.bind(world)
  world.step=dt=>{
    step(dt)
    if(seq<12)world.events.push({type:'marker',value:++seq})
  }
  room.locked=true
  world.players.get(modern.id).inventory[2].ammo=7
  await until(()=>peers.every(p=>p.seen.length>=12))
  for(const peer of peers){
    assert.deepEqual(peer.seen,Array.from({length:12},(_,i)=>i+1))
    assert.equal(peer.frames.at(-1).locked,true)
    assert.equal(peer.frames.at(-1).host,modern.id)
    assert.deepEqual(peer.frames.at(-1).online,[modern.id,old.id])
    assert.equal(peer.state.players.get(modern.id).inventory[2].ammo,7)
    for(let i=1;i<peer.frames.length;i++){
      const {tick,steps}=peer.frames[i]
      const before=peer.frames[i-1].tick
      assert.equal(tick-before,steps??2)
      assert.ok(sendAt(tick,peer.syncHz))
      assert.equal(tick-before,sendAt(before+1,peer.syncHz)?1:2)
    }
  }
  assert.ok(modern.compact)
  assert.equal(old.compact,0)
  socket(modern).ready=false
  await until(()=>modern.full===2)
  assert.deepEqual(modern.frames.at(-1).online,[modern.id,old.id])
  modern.ws.close()
  await until(()=>old.frames.at(-1).online.length===1)
  assert.equal(old.frames.at(-1).host,old.id)
  const resumed=await connect(2,modern.code,modern.resume)
  assert.equal(resumed.id,modern.id)
  assert.equal(resumed.full,1)
  assert.equal(resumed.frames[0].host,old.id)
  assert.equal(resumed.frames[0].locked,true)
  assert.deepEqual(resumed.frames[0].online,[modern.id,old.id])
  assert.equal(resumed.frames[0].ammo,7)
  assert.equal(resumed.seen.length,0)
  await until(()=>old.frames.at(-1).online.length===2)
})

test('single minor timer spikes do not cut cadence, repeated debt extends the quiet window',()=>{
  const s=new SnapshotPressure()
  assert.equal(s.observe(1000,60),false)
  assert.equal(s.observe(1100,80),false)
  assert.equal(s.observe(3700,97),false)
  assert.equal(s.observe(6200,70),true)
  assert.equal(s.until,21200)
  assert.equal(s.observe(6250,73),true)
  assert.equal(s.until,21250)
  assert.equal(s.observe(11000,170),true)
  assert.equal(s.until,26000)
})

test('a busy single world preserves every step and event on both clients and restores its cadence',async t=>{
  const pressure=new SnapshotPressure()
  let hold=false
  pressure.observe=function(now){
    if(!hold)return false
    hold=false
    return SnapshotPressure.prototype.observe.call(this,now,190)
  }
  const {connect,socket}=await fixture(t,undefined,pressure)
  const a=await connect(2),b=await connect(2,a.code)
  const w=socket(a).room.world,step=w.step.bind(w)
  const conn=w.lag.connections.get(w.find(a.id))
  let n=0
  w.step=dt=>{step(dt);w.events.push({type:'marker',value:++n})}
  await until(()=>a.seen.length>4)
  hold=true
  await until(()=>b.frames.at(-1).hz===15)
  assert.equal(conn.interval,1/15)
  const c=await connect(2,a.code)
  assert.equal(c.syncHz,15)
  await delay(14500)
  assert.equal(conn.interval,1/15)
  await until(()=>[a,b,c].every(p=>p.frames.at(-1).hz===30))
  assert.ok(Date.now()>=pressure.until)
  assert.equal(conn.interval,1/30)
  for(const p of [a,b,c]){
    assert.equal(p.full,1)
    assert.deepEqual(p.seen,Array.from({length:p.seen.length},(_,i)=>p.seen[0]+i))
    for(let i=1;i<p.frames.length;i++){
      const {tick,steps}=p.frames[i]
      assert.ok(steps===1||steps===2)
      assert.equal(tick-p.frames[i-1].tick,steps)
    }
  }
})

test('fixed test rates remain fixed with two active rooms',async t=>{
  const {connect}=await fixture(t,20)
  const a=await connect(2),b=await connect(2)
  await until(()=>b.frames.length>=3)
  for(const peer of [a,b])assert.ok(peer.frames.every(f=>f.hz===20))
})

test('two healthy rooms retain full snapshots, three halve snapshots only, with a quiet period and uninterrupted firefight and replay history',async t=>{
  const {connect,socket}=await fixture(t)
  const a=await connect(2),b=await connect(2,a.code),legacy=await connect(undefined,a.code)
  const peers=[a,b,legacy],room=socket(a).room,w=room.world
  const actor=w.find(a.id),target=w.find(b.id),connection=w.lag.connections.get(actor)
  const joined=connection.time
  Object.assign(actor,{x:0,y:0,z:136,yaw:0,protect:0})
  Object.assign(target,{x:0,y:0,z:146,yaw:Math.PI,protect:0,armor:0})
  const step=w.step.bind(w)
  let n=0
  w.step=dt=>{step(dt);w.events.push({type:'marker',value:++n})}
  function checkRate(hz){
    assert.equal(socket(a).stream.hz,hz)
    assert.equal(socket(legacy).stream.hz,15)
    assert.equal(connection.interval,1/hz)
    assert.equal(connection.time,joined)
    assert.equal(w.lag.connections.get(actor),connection)
    assert.equal(w.lag.connections.get(target).interval,1/hz)
    assert.equal(w.lag.connections.get(w.find(legacy.id)).interval,1/15)
  }
  const trigger=async number=>{
    const cmd={type:'input',yaw:0,pitch:Math.atan2(-.26,10),aim:true}
    a.ws.send(JSON.stringify({...cmd,seq:number*2-1,fire:true}))
    a.ws.send(JSON.stringify({...cmd,seq:number*2}))
    await until(()=>peers.every(p=>p.hits.length>=number))
    for(const p of peers){
      assert.equal(p.hits.length,number)
      assert.equal(p.hits.at(-1).id,b.id)
      assert.equal(p.hits.at(-1).by,a.id)
      assert.equal(p.hits.at(-1).part,'chest')
      assert.deepEqual(p.hits,a.hits)
      assert.equal(p.state.players.get(a.id).inventory[2].ammo,12-number)
    }
  }
  checkRate(30)
  a.ws.send(JSON.stringify({type:'act',action:'equip',value:2}))
  await until(()=>n>=8)
  await trigger(1)
  const other=await connect(2)
  assert.equal(other.syncHz,30)
  checkRate(30)
  const second=await connect(2)
  assert.equal(second.syncHz,15)
  await until(()=>a.frames.at(-1).hz===15&&n>24)
  checkRate(15)
  await trigger(2)
  const seat=socket(second).room
  second.ws.close()
  await until(()=>!seat.host)
  await delay(800)
  checkRate(15)
  const resumed=await connect(2,second.code,second.resume)
  assert.equal(resumed.syncHz,15)
  assert.equal(resumed.id,second.id)
  resumed.ws.close()
  await until(()=>!seat.host)
  const release=seat.emptySince
  await delay(4400)
  checkRate(15)
  await until(()=>a.frames.at(-1).hz===30)
  assert.ok(Date.now()-release>=5000)
  checkRate(30)
  await trigger(3)
  for(const p of peers){
    assert.equal(p.full,1)
    assert.deepEqual(p.seen,Array.from({length:p.seen.length},(_,i)=>i+1))
    assert.ok(p.seen.length>160)
    for(let i=1;i<p.frames.length;i++){
      const f=p.frames[i],before=p.frames[i-1].tick
      const hz=f.hz??15
      assert.equal(f.tick-before,f.steps??2)
      assert.equal(f.tick-before,sendAt(before+1,hz)?1:2)
    }
    assert.equal(p.state.players.get(b.id).hp,0)
  }
})

test('quick joins fill eight live seats before creating a second public room',async t=>{
  const {connect,socket}=await fixture(t)
  const peers=[]
  for(let i=0;i<9;i++)peers.push(await connect(3,undefined,undefined,'quick'))
  assert.ok(peers.slice(0,8).every(p=>p.code===peers[0].code))
  assert.notEqual(peers[8].code,peers[0].code)
  assert.equal(socket(peers[0]).room.members.size,8)
  assert.equal(socket(peers[8]).room.members.size,1)
})

test('quick prefers real players and reserves pending and disconnected seats',()=>{
  function room(online,reserved=0,pending=0){
    const members=new Map()
    for(let i=0;i<online+reserved;i++)members.set(i,{ws:i<online})
    return {members,pending}
  }
  const full=room(6,1,1),empty=room(0,6),quiet=room(1,5),busy=room(4)
  const rooms=[full,empty,quiet,{...room(7),private:true},{...room(7),locked:true},busy]
  assert.equal(quickRoom(rooms),busy)
  busy.locked=true
  assert.equal(quickRoom(rooms),quiet)
  assert.equal(quickRoom([full]),undefined)
})
