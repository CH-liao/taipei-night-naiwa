import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer} from '../network.js'
import {supplyPoints} from '../public/supply-points.js'
import {unpack} from '../public/sync.js'

async function waitFor(check,ms=5000){
  const until=performance.now()+ms
  while(!check()){
    assert.ok(performance.now()<until,'Timed out waiting for local server state')
    await delay(15)
  }
}

test('Loopback guests compete for a medkit and a full medical kit, resync and rejoin on protocols 1 to 3',async t=>{
  const server=createServer(),wss=multiplayer(server,null),clients=[]
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{
    for(const peer of clients)peer.ws.terminate()
    for(const ws of wss.clients)ws.terminate()
    server.close()
  })
  const q=supplyPoints.find(a=>a.type==='patch')
  async function connect(sync,code,resume){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/play')
    const peer={ws,state:{},awards:[],full:0,changes:[]}
    clients.push(peer)
    ws.on('message',data=>{
      const m=JSON.parse(data)
      if(m.type==='welcome')Object.assign(peer,m)
      if(m.type!=='frame')return
      unpack(m,peer.state)
      peer.tick=m.tick
      if(m.full)peer.full++
      for(const e of m.events)if(e.type==='supply')peer.awards.push(e)
      const timer=peer.state.supplyTimers.get(q.id)
      if(timer?.nextAt!==peer.prev)peer.changes.push({tick:m.tick,nextAt:timer?.nextAt})
      peer.prev=timer?.nextAt
    })
    await once(ws,'open')
    ws.send(JSON.stringify({type:'join',mode:code?'join':'create',sync,name:'訪客',code,resume,profile:false}))
    await waitFor(()=>peer.full)
    return peer
  }
  const a=await connect(2),b=await connect(undefined,a.code)
  const socket=p=>[...wss.clients].find(ws=>ws.member?.id===p.id)
  const world=socket(a).room.world
  // Arrange both injured guests inside the same trigger on one server tick.
  // All following ownership decisions, frames and expiry use the live clock.
  for(const [p,side] of [[a,-1],[b,1]]){
    Object.assign(world.players.get(p.id),{x:q.x+side*.52,y:q.y,z:q.z,hp:60})
  }
  await waitFor(()=>[a,b].every(c=>c.awards.length&&c.state.supplyTimers.has(q.id)))
  assert.deepEqual(a.awards,b.awards)
  assert.equal(a.awards.length,1)
  const [award]=a.awards
  assert.equal(award.amount,25)
  assert.equal(award.point,q.id)
  const winner=award.id===a.id?a:b,other=winner===a?b:a
  for(const c of [a,b]){
    assert.equal(c.state.players.get(winner.id).hp,85)
    assert.equal(c.state.players.get(other.id).hp,60)
    assert.deepEqual(Object.keys(c.state.supplyTimers.get(q.id)),['id','nextAt'])
  }
  Object.assign(world.players.get(other.id),{x:18,z:-8.1})
  const full=other.full
  socket(other).ready=false
  await waitFor(()=>other.full>full)
  assert.equal(other.awards.length,1)
  winner.ws.close()
  await waitFor(()=>!world.players.has(winner.id))
  const back=await connect(winner===a?2:undefined,a.code,winner.resume)
  assert.equal(back.id,winner.id)
  assert.equal(back.state.supplyTimers.get(q.id).nextAt,other.state.supplyTimers.get(q.id).nextAt)
  assert.equal(back.awards.length,0)
  await waitFor(()=>[back,other].every(c=>!c.state.supplyTimers.has(q.id)),15000)
  assert.equal(other.changes[1].tick-other.changes[0].tick,240)
  assert.equal(other.awards.length,1)
  assert.equal(back.awards.length,0)
  assert.equal(back.state.players.get(winner.id).hp,85)
  const user=world.players.get(other.id)
  Object.assign(user,{x:q.x+.74,y:q.y,z:q.z})
  await waitFor(()=>back.awards.length&&other.awards.length===2)
  assert.deepEqual(back.awards[0],other.awards[1])
  assert.equal(back.awards[0].id,other.id)
  assert.equal(back.state.players.get(other.id).hp,85)

  // Repeat on a full-resupply site. A v3 compact kit delta, a legacy
  // client and a fresh join must agree without replaying the claim.
  const third=await connect(3,a.code)
  const crate=supplyPoints.find(s=>s.type==='aid'&&s.x>24&&s.y===0)
  for(const [c,side] of [[back,-1],[third,1]]){
    const actor=world.players.get(c.id)
    Object.assign(actor,{x:crate.x+side*.53,y:crate.y,z:crate.z,weapon:0,hp:65})
    actor.inventory[3]={ammo:23,reserve:1770}
    actor.inventory[20]={ammo:0,reserve:7}
  }
  const peers=[other,back,third]
  await waitFor(()=>peers.every(c=>c.state.supplyTimers.has(crate.id)))
  const claims=peers.map(c=>c.awards.filter(e=>e.point===crate.id))
  assert.ok(claims.every(events=>events.length===1))
  const event=claims[0][0]
  assert.equal(event.gains,undefined)
  assert.equal(event.amount,35)
  assert.deepEqual(claims,[[event],[event],[event]])
  const won=event.id===third.id?third:back,lost=won===back?third:back
  function verify(c){
    const players=c.state.players
    assert.equal(players.get(won.id).hp,100)
    assert.equal(players.get(lost.id).hp,65)
    assert.deepEqual(players.get(won.id).inventory[3],{ammo:23,reserve:1770})
    assert.deepEqual(players.get(won.id).inventory[20],{ammo:0,reserve:7})
    assert.deepEqual(players.get(lost.id).inventory[3],{ammo:23,reserve:1770})
    assert.equal(players.get(lost.id).weapon,0)
    assert.deepEqual(c.state.supplyTimers.get(crate.id),other.state.supplyTimers.get(crate.id))
  }
  for(const c of peers)verify(c)
  won.ws.close()
  await waitFor(()=>!world.players.has(won.id))
  const resumed=await connect(3,a.code,won.resume)
  verify(resumed)
  assert.equal(resumed.awards.length,0)
  assert.equal(other.awards.filter(e=>e.point===crate.id).length,1)
})
