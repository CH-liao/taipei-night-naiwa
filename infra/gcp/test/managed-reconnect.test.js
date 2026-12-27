import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer} from '../../../network.js'
import {accounts} from '../../../profiles.js'
import {marinas} from '../../../public/map.js'
import {compare,identity,inspect,randomKey} from '../records.js'

async function until(label,check){
  const end=performance.now()+5000
  while(!check()){
    if(performance.now()>end)assert.fail('Timed out waiting for '+label)
    await delay(10)
  }
}

// One synthetic profile. Keep the lease on failed writes, just as a failed
// commit before reaching the store would leave the profile busy.
async function fixture(t){
  const secret=randomKey(),cookie=randomKey().slice(0,48),id=identity(cookie)
  const ledger={stamp:null,value:null,lease:null,attempts:[],failures:0}
  const profiles=await accounts({secret,store:{
    reserve(key,proof){ledger.stamp=proof;return 1},
    validate:(...args)=>compare(secret,...args),
    read(key,lease){
      if(key!==id||ledger.lease)return 0
      ledger.lease=lease
      return [ledger.value,ledger.copy,ledger.stamp]
    },
    write(key,lease,value,stamp,release){
      if(key!==id||ledger.lease!==lease)return 0
      if(value)inspect(secret,key,value)
      if(release&&value){
        ledger.attempts.push(value)
        if(ledger.failures){ledger.failures--;throw Error('Synthetic write failure')}
      }
      if(value)Object.assign(ledger,{value,copy:value,stamp})
      if(release)ledger.lease=null
      return 1
    }
  }})
  await profiles.enroll(id)
  const registration=await profiles.open(id,undefined,{allowNew:false})
  await registration.release()
  const server=createServer(),peers=new Set(),origin='https://game.invalid'
  const sockets=multiplayer(server,profiles,{
    release:"fixture",requireIdentity:true,verifyClient:({req})=>req.headers.origin===origin
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    await sockets.drain()
    for(const ws of peers)ws.terminate()
    await new Promise(resolve=>server.close(resolve))
  })
  const url='ws://127.0.0.1:'+server.address().port+'/play'
  async function join(previous,withCookie=true){
    const ws=new WebSocket(url,{
      origin,headers:{host:'game.invalid',...(withCookie&&{cookie:'__Host-tn-player='+cookie})}
    })
    peers.add(ws)
    const c={ws,send:message=>ws.send(JSON.stringify(message)),messages:[]}
    ws.on('message',raw=>{
      const m=JSON.parse(raw)
      if(m.type==='welcome')Object.assign(c,m)
      if(m.type==='error')c.error=m.message
      if(m.type!=='frame')c.messages.push(m.type)
    })
    await once(ws,'open')
    c.send({type:'join',mode:previous?'join':'create',code:previous?.code,resume:previous?.resume,
      release:"fixture",sync:3,recovery:false,name:'fixture',profile:true,receipt:registration.initialReceipt})
    await until('managed join',()=>c.error||c.messages.includes('receipt'))
    if(!c.error){
      assert.equal(c.profile,true)
      assert.ok(!c.starterGrant)
      c.room=[...sockets.clients].find(s=>s.member?.id===c.id).room
      c.player=c.room.world.players.get(c.id)
    }
    return c
  }
  return {join,ledger,sockets,url}
}

// Fail visibly if the integration loses the pier but still includes summons.
const expanded=existsSync(new URL('../../../summon-system.js',import.meta.url))
const pier=marinas.find(m=>m.z===-740)
async function board(c){
  if(!expanded)return
  assert.ok(pier,'Check the summon fixture against the integrated map')
  Object.assign(c.player,{x:pier.x,y:0,z:pier.z})
  c.send({type:'act',action:'callCraft',value:'boat'})
  const boat=()=>c.room.world.craft.find(v=>v.summoned&&v.owner===c.id)
  await until('boat delivery',boat)
  c.send({type:'act',action:'enter'})
  await until('pilot seat',()=>boat()?.seats[0]===c.id)
  return boat()
}

test('managed handshake rejects another origin, a second tab cannot displace the writer during play',async t=>{
  const {join,ledger,sockets,url}=await fixture(t)
  // Matching the request Host alone must not bypass the configured origin.
  const other=new WebSocket(url,{origin:'https://other.invalid',headers:{host:'other.invalid'}})
  await assert.rejects(once(other,'open'),/Unexpected server response: 401/)
  const c=await join(),lease=ledger.lease
  assert.ok(lease)
  assert.ok((await join()).error)
  assert.ok((await join(c)).error)
  assert.ok(ledger.lease===lease)
  assert.equal(c.room.world.players.size,1)
  sockets.drain()
  await until('active writer drained',()=>!ledger.lease)
  assert.equal(ledger.attempts.length,1)
  assert.equal(c.room.world.players.size,0)
})

test('managed reservation releases seats, resumes once and cleans up on explicit quit',async t=>{
  const {join,ledger}=await fixture(t)
  assert.ok((await join(undefined,false)).error)
  const c=await join(),{world,members}=c.room
  const boat=await board(c)
  c.player.money=41
  c.player.inventory[1]=null
  c.ws.terminate()
  await until('saved reservation',()=>!ledger.lease&&!world.players.has(c.id))
  assert.equal(members.size,1)
  if(boat){
    assert.ok(world.craft.includes(boat))
    assert.ok(boat.seats.every(s=>!s))
  }
  assert.ok((await join(c,false)).error)
  const resumed=await join(c)
  assert.equal(resumed.id,c.id)
  assert.equal(resumed.player.money,41)
  assert.equal(resumed.player.inventory[1],null)
  if(boat)assert.deepEqual(world.craft.filter(v=>v.owner===c.id&&v.summoned),[boat])
  resumed.send({type:'quit'})
  await until('quit acknowledgement',()=>resumed.messages.includes('left'))
  assert.equal(ledger.lease,null)
  assert.equal(ledger.attempts.length,2)
  assert.equal(members.size,0)
  if(boat)assert.ok(!world.craft.includes(boat))
  assert.ok((await join(c)).error)
})

test('managed reservation and unoccupied summon expire at 15 seconds without a second write',async t=>{
  // Only the reservation clock jumps. Keep the simulation interval and WS live.
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const {join,ledger}=await fixture(t)
  const c=await join(),{world,members}=c.room
  const boat=await board(c)
  c.ws.terminate()
  await until('disconnect',()=>!ledger.lease)
  const reservation=members.get(c.resume)
  assert.equal(reservation.expires,now+15000)
  now+=14999
  await delay(80)
  assert.ok(members.has(c.resume))
  if(boat)assert.ok(world.craft.includes(boat))
  now++
  await until('reservation expiry',()=>!members.has(c.resume))
  if(boat)assert.ok(!world.craft.includes(boat))
  assert.ok((await join(c)).error)
  assert.equal(ledger.attempts.length,1)
})

for(const retry of ['quit','disconnect','drain']){
  test('managed save-error retries identical bytes on '+retry+' before releasing the writer',async t=>{
    const {join,ledger,sockets}=await fixture(t)
    const c=await join()
    const boat=await board(c)
    c.player.money=17
    c.player.inventory[1]=null
    ledger.failures=3
    c.send({type:'quit'})
    await until('failed departure',()=>c.messages.includes('save-error'))
    assert.ok(ledger.lease)
    assert.ok(!c.messages.includes('left'))
    assert.equal(c.room.members.size,0)
    if(boat)assert.ok(!c.room.world.craft.includes(boat))
    if(retry==='quit')c.send({type:'quit'})
    else if(retry==='disconnect')c.ws.terminate()
    else sockets.drain()
    await until('writer released',()=>!ledger.lease)
    assert.equal(ledger.attempts.length,4)
    assert.ok(ledger.attempts.every(value=>value===ledger.value))
    if(retry==='quit')await until('successful departure',()=>c.messages.includes('left'))
    if(retry==='drain')return
    const next=await join()
    assert.equal(next.player.money,17)
    assert.equal(next.player.inventory[1],null)
    next.send({type:'quit'})
    await until('second departure',()=>next.messages.includes('left'))
  })
}
