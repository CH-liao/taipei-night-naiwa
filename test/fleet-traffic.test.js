import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer} from '../network.js'
import {World} from '../sim.js'
import {garage} from '../public/map.js'
import {fleetPrices,fleetSpecs} from '../public/rules.js'
import {parkedCraft} from '../public/flight.js'
import {carsTouch} from '../public/driving.js'
import {unpack,indexFrame,delta,wireNumber,stepSeconds as dt} from '../public/sync.js'

async function until(label,ready){
  const deadline=performance.now()+7000
  while(!ready()){
    assert.ok(performance.now()<deadline,'Timeout while waiting for '+label)
    await delay(15)
  }
}
// Only guest sessions on loopback. No profile store or account credentials.
async function localRoom(t){
  const server=createServer(),wss=multiplayer(server),active=new Set()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    for(const c of active)c.ws.terminate()
    for(const ws of wss.clients)ws.terminate()
    await new Promise(resolve=>server.close(resolve))
  })
  let code
  async function connect(name,sync,resume){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/play')
    const send=m=>ws.send(JSON.stringify(m))
    const c={ws,state:{},events:[],act:(action,value,order)=>send({type:'act',action,value,order}),
      input:(seq,input={})=>send({type:'input',seq,...input})}
    active.add(c)
    ws.on('close',()=>active.delete(c))
    ws.on('message',packet=>{
      const m=JSON.parse(packet)
      if(m.type==='welcome')Object.assign(c,m)
      if(m.type==='frame'){
        unpack(m,c.state)
        c.events.push(...m.events)
      }
    })
    await once(ws,'open')
    send({type:'join',mode:code?'join':'create',name,sync,code,resume,profile:false})
    await until('welcome for '+name,()=>c.state.players?.has(c.id))
    code=c.code
    return c
  }
  const host=await connect('甲',2)
  return {host,connect,w:[...wss.clients][0].room.world,active}
}

test('Four loopback guests order simultaneously, contest a seat, lose the owner and restore private authority',async t=>{
  const {host:a,connect,w,active}=await localRoom(t)
  const peers=[a,...await Promise.all([connect('乙'),connect('丙',2),connect('丁')])]
  await until('four views',()=>peers.every(c=>c.state.players.size===4))
  const kind='armored'
  for(const c of peers){
    Object.assign(w.players.get(c.id),{x:garage.x,z:garage.z+2,y:0})
    c.act('order',kind,1)
    c.act('order',kind,1)
  }
  await until('four orders',()=>peers.every(c=>c.events.filter(e=>e.type==='delivery').length===4))
  const vans=w.vehicles.filter(v=>v.kind===kind&&v.owner)
  for(const c of peers){
    assert.equal(c.profile,false)
    const p=w.players.get(c.id)
    assert.deepEqual(p.garage,[kind])
    assert.equal(p.money,1e6-fleetPrices[kind])
    assert.equal(vans.filter(v=>v.owner===p.id).length,1)
    for(const v of vans){
      assert.equal(c.state.vehicles.get(v.id).owner,v.owner)
      assert.ok(!vans.some(other=>v!==other&&carsTouch(v,other)))
    }
  }
  // Stage a clear doorway. All requests and acknowledgements travel over WS.
  const v=vans.find(u=>u.owner===a.id),guests=peers.slice(1)
  Object.assign(v,{x:448,y:0,z:-852,yaw:0})
  peers.forEach((c,i)=>Object.assign(w.players.get(c.id),{x:v.x+(i?-2:2),z:v.z+(i-1)*.8,y:0}))
  const seen=c=>c.state.vehicles.get(v.id)
  a.act('enter')
  await until('owner in driver seat',()=>v.seats[0]===a.id)
  for(const c of guests)c.act('enter','passenger')
  await until('one passenger replicated',()=>v.seats[1]&&peers.every(c=>seen(c)?.seats[1]===v.seats[1]))
  const rider=peers.find(c=>c.id===v.seats[1])
  assert.equal(peers.filter(c=>w.players.get(c.id).vehicle===v.id).length,2)
  for(const c of guests){
    c.act('equipment','mode')
    c.input(1,{x:1,z:1,mode:1,speed:1000,fire:true})
    c.input(2)
  }
  const ack=seq=>guests.every(c=>c.state.players.get(c.id).ack===seq)
  await until('passenger inputs',()=>ack(2))
  assert.ok(!v.mode&&!v.load&&!v.speed)
  a.act('equipment','mode')
  await until('commanded door replicated',()=>peers.every(c=>seen(c).deploy>.72))
  for(const c of peers){
    assert.equal(seen(c).load,1)
    assert.deepEqual(seen(c).seats,[a.id,rider.id])
    assert.equal(seen(c)._,undefined)
  }
  a.ws.terminate()
  await until('private van retained',()=>active.size===3&&guests.every(c=>!c.state.players.has(a.id)&&!seen(c).seats[0]))
  for(const c of guests){
    c.act('takeOver')
    if(c!==rider)c.act('enter','steal')
    c.act('equipment','mode')
    c.input(3)
  }
  await until('remaining players acknowledged',()=>ack(3))
  assert.deepEqual(v.seats,[null,rider.id])
  assert.equal(v.load,1)
  const back=await connect('甲',2,a.resume)
  assert.equal(back.id,a.id)
  assert.deepEqual(seen(back).seats,[null,rider.id])
  assert.equal(back.state.players.get(a.id).money,1e6-fleetPrices[kind])
  await until('restored owner free to board',()=>!w.players.get(a.id)._.lock)
  Object.assign(w.players.get(a.id),{x:v.x+2,y:0,z:v.z})
  back.act('enter')
  await until('owner reboards',()=>v.seats[0]===a.id)
  back.act('equipment','mode')
  await until('door closes for everyone',()=>[back,...guests].every(c=>{
    const u=seen(c)
    return u.seats[0]===a.id&&u.seats[1]===rider.id&&u.deploy===0
  }))
  assert.equal(v.load,1)
})

const east=Math.PI/2
function road(w,id,kind,x,z,yaw,speed){
  const p=w.add(id,id)
  const v=w.placeCar(p,kind,[{x,z,yaw}])
  assert.ok(v,kind+' must fit at the starting line')
  w.board(p,v,0)
  v.speed=speed
  return v
}
function aircraft(w,id,kind,x,y,z,yaw,speed){
  const p=w.add(id,id)
  const v=parkedCraft({kind,x,y,z,yaw},26)
  w.craft.push(v)
  w.board(p,v,0)
  Object.assign(v,{speed,grounded:false,rpm:1})
  return v
}
function wire(packet){return JSON.parse(JSON.stringify(packet,wireNumber))}
// Drive three independent delta consumers, then a late subscriber with
// no baseline. Both protocols must reconstruct the same authority.
function raceViewers(w,vehicles,craft){
  const states=[{},{},{}],events=[]
  let before
  function publish(late=false){
    // The network broadcaster snapshots mutable seat and pressure arrays
    // before indexing the next baseline. Keep the same isolation here.
    const snapshot=w.snapshot()
    for(const v of [...snapshot.vehicles,...snapshot.craft]){
      v.seats=[...v.seats]
      if(v.pressure)v.pressure=[...v.pressure]
    }
    events.push(...snapshot.events)
    if(late)states.push({})
    states.forEach((s,i)=>{
      const packet=s.players?delta(snapshot,before,1,i%2===0):{...snapshot,full:true}
      unpack(wire({...packet,steps:1}),s)
      for(const [group,list] of [['vehicles',vehicles],['craft',craft]])for(const actual of list){
        const observed=s[group].get(actual.id)
        assert.ok(observed,actual.kind)
        assert.equal(observed._,undefined)
        assert.deepEqual(observed.seats,actual.seats)
        for(const k of ['x','y','z','yaw','hp','speed','mode','load','water','cooldown','deploy','turret']){
          if(actual[k]!=null)assert.equal(observed[k],wire(actual[k]),actual.kind+' '+k+' viewer '+i)
        }
      }
    })
    before=indexFrame(snapshot)
  }
  return {publish,events,states}
}

test('Three racers and an overflying jet share a high-speed head-on impact with a late viewer',()=>{
  const w=new World()
  const a=road(w,'A','f1',380,-852,east,49)
  const b=road(w,'B','gt1',512,-852,-east,48)
  const c=road(w,'C','dragster',362,-834,east,52)
  const d=aircraft(w,'D','stealth',380,18,-852,east,48)
  const {events,publish,states}=raceViewers(w,[a,b,c],[d])
  let fast=0
  publish()
  for(let i=0;i<56;i++){
    for(const p of w.players.values())w.input(p.id,{z:1,sprint:true})
    w.step(dt)
    if([a,b,c,d].every(v=>v.speed>42))fast++
    publish(i===37)
  }
  assert.equal(states.length,4)
  assert.ok(fast>=30)
  assert.ok(events.some(e=>e.type==='crash'&&e.speed>84&&
    (e.id===a.id&&e.other===b.id||e.id===b.id&&e.other===a.id)))
  // Death immediately restores the driver's own summon. Check the actual
  // impact on both sides before that repair can mask the collision.
  assert.ok(a.hp<fleetSpecs.f1.hp)
  assert.ok(b.hp<fleetSpecs.gt1.hp||(!w.players.get('B').hp&&b.hp===fleetSpecs.gt1.hp))
  assert.equal(c.hp,fleetSpecs.dragster.hp)
  assert.equal(d.hp,fleetSpecs.stealth.hp)
  assert.ok(d.x>460&&c.x>460&&d.y>12)
})

test('Authority resolves an aircraft against a truck, a tank shot and a charged hose in the same four-player world',()=>{
  const w=new World()
  const tank=road(w,'A','tank',410,-874,east,0)
  const fire=road(w,'B','firetruck',432,-874,east,0)
  const truck=road(w,'C','bus',460,-834,east,0)
  const heli=aircraft(w,'D','heli',421.62,1.16,-834,east,22)
  const {events,publish,states}=raceViewers(w,[tank,fire,truck],[heli])
  publish()
  w.act('B','equipment','mode')
  w.act('B','equipment','+turret')
  w.act('D','equipment','mode')
  for(let i=0;i<57;i++){
    if(i===36||i===42)w.act('A','equipment','mode')
    w.input('A',{fire:i===36,yaw:east,pitch:0,speed:900,mode:0,water:999,load:1})
    w.input('B',{mode:0,fire:true,cooldown:0})
    w.input('C',{brake:true})
    w.input('D',{z:1})
    w.step(dt)
    if(i===36){
      const emitted=(type,v)=>w.events.some(e=>e.type===type&&e.id===v.id)
      assert.ok(emitted('splash',fire)&&w.events.some(e=>e.type==='mounted'&&e.source===tank.id))
    }
    publish(i===47)
  }
  assert.equal(states.length,4)
  assert.ok(events.some(e=>e.type==='crash'&&e.id===heli.id&&e.other===truck.id))
  assert.ok(heli.hp<fleetSpecs.heli.hp&&truck.hp<fleetSpecs.bus.hp)
  assert.equal(events.filter(e=>e.type==='boom'&&e.source===tank.id).length,1)
  assert.equal(fire.hp,fleetSpecs.firetruck.hp-300)
  assert.ok(events.some(e=>e.type==='splash'&&e.id===fire.id))
  assert.ok(fire.water>0&&fire.water<1&&fire.siren)
  assert.ok(!fire.turret&&!heli.mode&&!tank.speed&&!tank.load)
  assert.ok(Math.abs(tank.gunWait-(2.2-20*dt))<1e-8)
})

test('Three simultaneous public-car entries choose one driver. A fourth guest joins during acceleration',async t=>{
  const {host,connect,w}=await localRoom(t)
  const peers=[host,...await Promise.all([connect('乙',2),connect('丙')])]
  const v=w.vehicles.find(u=>u.kind==='sport'&&!u.owner&&!u.seats.some(Boolean))
  assert.ok(v)
  Object.assign(v,{x:382,y:0,z:-852,yaw:east})
  for(const [i,c] of peers.entries()){
    Object.assign(w.players.get(c.id),{x:v.x+(i===2?1:0),z:v.z+(i===1?2:-2),y:0})
    c.input(1)
    c.act('enter',i===1?'passenger':undefined)
  }
  const seats=c=>c.state.vehicles.get(v.id).seats
  await until('all three requests',()=>peers.every(c=>c.state.players.get(c.id).ack===1&&seats(c).every(Boolean)))
  const driver=peers.find(c=>c.id===v.seats[0])
  const rider=peers.find(c=>c.id===v.seats[1])
  assert.ok(driver&&rider&&driver!==rider)
  assert.equal(peers.filter(c=>w.players.get(c.id).vehicle===v.id).length,2)
  for(const c of peers)assert.deepEqual(seats(c),v.seats)
  rider.input(2,{z:-1,x:1,brake:true,fire:true,owner:rider.id,seat:0})
  driver.input(3,{z:1,sprint:true})
  driver.input(2,{z:-1,x:-1,brake:true})
  await until('motion',()=>v.speed>2)
  const late=await connect('丁',2)
  assert.equal(late.state.players.size,4)
  assert.deepEqual(seats(late),[driver.id,rider.id])
  assert.equal(late.state.players.get(driver.id).ack,3)
  assert.equal(late.state.players.get(rider.id).seat,1)
  assert.ok(late.state.vehicles.get(v.id).x>382)
  assert.ok(Math.abs(v.yaw-east)<.003)
  assert.equal(v.owner,undefined)
})
