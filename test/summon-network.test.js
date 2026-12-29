import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import { multiplayer } from '../network.js'
import { marinas } from '../public/map.js'
import { unpack } from '../public/sync.js'

async function until(reason, check) {
  const deadline=performance.now()+5000
  while (!check()) {
    assert.ok(performance.now()<deadline,'No '+reason)
    await delay(12)
  }
}

test('two loopback guests see the same reserved boat, passenger takeover and final release',async t=>{
  const server=createServer(), wss=multiplayer(server), peers=[]
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{
    for(const c of peers) c.ws.terminate()
    for(const socket of wss.clients) socket.terminate()
    server.close()
  })
  const connect=async (sync,code,resume)=>{
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/play')
    const c={ws,state:{},deliveries:[],send:msg=>ws.send(JSON.stringify(msg))}
    peers.push(c)
    ws.on('message',data=>{
      const m=JSON.parse(data)
      if (m.type==='welcome') Object.assign(c,m)
      if (m.type==='frame') {
        unpack(m,c.state)
        c.deliveries.push(...m.events.filter(e=>e.type==='craftDelivery'))
      }
    })
    await once(ws,'open')
    c.send({type:'join',mode:code?'join':'create',code,sync,resume,profile:false,name:'訪客'})
    await until('guest',()=>c.state.players?.has(c.id))
    return c
  }
  const a=await connect(2),b=await connect(undefined,a.code)
  const world=[...wss.clients][0].room.world
  // At the boarding marker itself, the shore-side player is clear of the
  // boat's stern, bow and gunwale. Do not redirect them to a distant pier.
  const parkedCount=world.craft.length
  assert.ok(parkedCount>0)
  const pier=marinas.find(m=>m.z===-740)
  Object.assign(world.players.get(a.id),{x:pier.x,y:0,z:pier.z})
  for (const value of [{kind:'boat',x:0,z:0,hp:999},'boat','boat','jet'])
    a.send({type:'act',action:'callCraft',value})
  await until('delivery',()=>a.deliveries.length && b.deliveries.length)
  assert.deepEqual(a.deliveries,b.deliveries)
  assert.equal(a.deliveries.length,1)
  const [{vehicle,kind,name}]=a.deliveries
  assert.equal(kind,'boat')
  assert.equal(name,'淡水河 · 東岸')
  assert.ok(Math.abs(a.deliveries[0].z-pier.z)<12)
  const seats=peer=>peer.state.craft.get(vehicle)?.seats
  for (const peer of [a,b]) {
    assert.equal(peer.state.craft.size,parkedCount+1)
    assert.equal(peer.state.craft.get(vehicle).owner,a.id)
    assert.equal(peer.state.craft.get(vehicle)._,undefined)
  }
  a.send({type:'act',action:'enter'})
  await until('driver',()=>seats(b)[0]===a.id)
  Object.assign(world.players.get(b.id),{x:pier.x,y:0,z:pier.z})
  b.send({type:'act',action:'enter'})
  await until('passenger',()=>seats(a)[1]===b.id)
  a.ws.terminate()
  await until('seat cleared',()=>!b.state.players.has(a.id)&&!seats(b)[0])
  await until('seat transfer lock expiry',()=>!world.players.get(b.id)._.lock)
  b.send({type:'act',action:'takeOver'})
  await until('transfer',()=>seats(b)[0]===b.id)
  const resumed=await connect(2,a.code,a.resume)
  assert.equal(resumed.id,a.id)
  assert.deepEqual(seats(resumed),[b.id,null])
  resumed.send({type:'act',action:'callCraft',value:'heli'})
  resumed.send({type:'quit'})
  await until('owner exits',()=>!b.state.players.has(a.id))
  assert.equal(b.state.craft.size,parkedCount+1)
  assert.deepEqual(seats(b),[b.id,null])
  await until('takeover lock expiry',()=>!world.players.get(b.id)._.lock)
  b.send({type:'act',action:'enter'})
  await until('orphan cleanup',()=>b.state.craft.size===parkedCount)
  assert.ok(!b.state.craft.has(vehicle))
  assert.equal(b.state.players.get(b.id).vehicle,null)
})
