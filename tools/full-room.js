// Run only against your own service. Without GAME_URL, all traffic stays on loopback.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer} from '../network.js'
import {unpack,sendAt} from '../public/sync.js'
import {checkStarter} from './starter.js'

const seconds=Number(process.env.ROOM_SECONDS||180)
const legacy=process.env.ROOM_PROTOCOL==='legacy'
const timing=process.argv.includes('--timing')
const measureAck=process.argv.includes('--ack')
assert.ok(Number.isInteger(seconds)&&seconds>=10&&seconds<=600)
const server=process.env.GAME_URL?null:createServer()
if(server){
  multiplayer(server)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
}
const origin=server?'http://127.0.0.1:'+server.address().port:new URL(process.env.GAME_URL).origin
const endpoint=origin.replace(/^http/,'ws')+'/play'
const peers=[],rtts=[],samples=new Map()
let failure,measuring=false,checks=0,start=0,last=0,first=0,hits=0,kills=0
let clerk,partner,drillShots=0,partnerHits=0,walking=false
function send(p,msg){
  if(measureAck&&msg.type==='input'){
    p.pending.push(performance.now())
    msg.seq=++p.seq
  }
  p.ws.send(JSON.stringify(msg))
}
function check(p,m) {
  if(m.online.length!==8)throw Error('Lost seat at '+m.tick)
  const changed=m.syncHz&&m.syncHz!==p.hz
  if(changed)p.hz=m.syncHz
  if(p===peers[0]&&(!p.frames||changed))console.log(JSON.stringify({tick:m.tick,atMs:rounded(performance.now()-start),cadence:p.hz}))
  if(p.tick){
    let expected=p.tick+1
    while(!sendAt(expected,p.hz))expected++
    const gap=m.tick-p.tick
    if(gap!==(m.steps??2)||gap<1||gap>2||!changed&&expected!==m.tick)throw Error('Missing frame at '+m.tick)
  }
  p.frames++
  p.tick=m.tick
  if(!first)first=m.tick
  if(!walking){
    const host=peers[0].id,me=p.state.players.get(host)
    const shot=m.events.find(e=>e.type==='shot'&&e.id===host)
    if(shot&&shot.targetId===clerk){
      const hit=m.events.find(e=>e.type==='hit'&&e.id===clerk&&e.by===host)
      const kill=m.events.find(e=>e.type==='kill'&&e.id===clerk&&e.by===host)
      assert.ok(!p.confirmed&&shot.weapon===2&&hit?.part==='chest'&&hit.hp===0&&kill)
      assert.equal(me.inventory[2].ammo,11)
      assert.equal(me.inventory[2].reserve,720)
      assert.equal(p.state.npcs.get(clerk).hp,0)
      assert.ok(me.wanted>0)
      p.confirmed=m.tick
    }
  }
  if(p===peers[0]){
    last=m.tick
    for(const e of m.events){
      if(e.type==='hit')hits++
      if(e.type==='kill')kills++
      if(!walking&&e.type==='hit'&&e.by===p.id&&e.id===partner){
        partnerHits++
        assert.deepEqual([e.part,e.damage,e.hp],['chest',34,100-34*partnerHits])
      }
    }
  }
  // Match common ticks after all peers have started, including every combat event.
  if(m.tick<first+30||m.tick%30&&!m.events.length)return
  const {npcs,vehicles,players,shops}=p.state
  assert.equal(players.size,8)
  assert.equal(npcs.size,p.count)
  const snapshot=JSON.stringify([
    [...npcs.values()].map(n=>[n.id,n.role,n.variant,n.x,n.y,n.z,n.yaw,n.hp,n.hit,n.action,n.respawn,n.vehicle,n.seat]),
    [...players.values()].map(n=>[n.id,n.x,n.z,n.hp,n.wanted,n.action,n.vehicle,n.seat,n.weapon,n.inventory]),
    [...vehicles.values()], [...shops.values()], [...p.state.craft.values()], [...p.state.poles.values()],
    [...p.state.projectiles.values()], m.events
  ])
  const row=samples.get(m.tick)
  if(!row)samples.set(m.tick,{snapshot,n:1})
  else{
    if(snapshot!==row.snapshot)throw Error('State mismatch at tick '+m.tick)
    if(++row.n===8){samples.delete(m.tick);checks++}
  }
}
async function until(label,done,timeout=15000){
  const end=performance.now()+timeout
  while(!done()){
    if(failure)throw failure
    if(performance.now()>end)throw Error('Timed out on '+label)
    await wait(20)
  }
}
async function join(code){
  const ws=new WebSocket(endpoint,{origin}),p={ws,state:{},bytes:0,tick:0,frames:0,
    rtt:[],sent:[],delivery:[],acks:[],pending:[],seq:0,ack:0}
  peers.push(p)
  ws.on('error',e=>failure=e)
  ws.on('close',()=>failure??=Error('Socket closed'))
  ws.on('message',raw=>{
    try{
      const m=JSON.parse(raw)
      if(m.type==='error')throw Error(m.message)
      if(m.type==='welcome'){p.id=m.id;p.code=m.code;p.hz=m.syncHz??15}
      if(m.type==='pong'){
        const d=performance.now()-m.stamp
        rtts.push(d)
        p.rtt.push(d)
      }
      if(m.type!=='frame')return
      unpack(m,p.state)
      p.online=m.online.length
      p.count??=p.state.npcs.size
      if(measuring){
        if(timing||measureAck){
          const now=performance.now()
          if(p.at){p.delivery.push(now-p.at);p.sent.push(m.now-p.ts)}
          p.at=now;p.ts=m.now
          if(measureAck){
            const ack=p.state.players.get(p.id).ack??0
            assert.ok(ack>=p.ack&&ack<=p.seq)
            while(p.ack<ack){
              p.acks.push(now-p.pending.shift())
              p.ack++
            }
          }
        }
        p.bytes+=raw.length
        check(p,m)
      }
    }catch(e){failure??=e}
  })
  await once(ws,'open')
  send(p,{type:'join',mode:code?'join':'create',code,name:'驗收'+peers.indexOf(p),sync:legacy?undefined:2})
  await until('welcome',()=>p.code)
  return p
}
const rounded=v=>Math.round(v*10)/10
function quantiles(arr){
  assert.ok(arr.length)
  arr.sort((a,b)=>a-b)
  return [.5,.95,.99,1].map(n=>rounded(arr[Math.ceil(arr.length*n)-1]))
}
const stats=()=>{
  const time=(performance.now()-start)/1000
  const ordered=[...rtts].sort((a,b)=>a-b)
  const percentile=q=>rounded(ordered[Math.ceil(ordered.length*q)-1])
  const {heapUsed,rss}=process.memoryUsage()
  return {seconds:rounded(time),online:peers.filter(p=>p.online===8).length,
    sharedSamples:checks,hits,kills,chestConfirmations:peers.filter(p=>p.confirmed).length,partnerHits,
    syncHz:peers[0].hz,framesPerSec:rounded(peers[0].frames/time),
    pingSamples:ordered.length,medianMs:percentile(.5),p95ms:percentile(.95),maxMs:percentile(1),
    meanKiBpsPerPeer:rounded(peers.reduce((sum,p)=>sum+p.bytes,0)/8192/time),
    ...(server?{combinedHeapMiB:rounded(heapUsed/1048576),combinedRssMiB:rounded(rss/1048576)}:{})}
}
try{
  const revision=server?'local':(await (await fetch(origin+'/healthz')).json()).revision
  const host=await join()
  await Promise.all(Array.from({length:7},()=>join(host.code)))
  await until('all seats',()=>peers.every(p=>p.online===8))
  for(const p of peers)checkStarter(p.state.players.get(p.id))
  const players=host.state.players,shooter=players.get(host.id)
  const gap=p=>Math.hypot(p.x-shooter.x,p.z-shooter.z)
  const target=[...players.values()].filter(p=>p!==shooter).sort((a,b)=>gap(a)-gap(b))[0]
  partner=target.id
  clerk=host.state.shops.get('ximen').clerk
  send(host,{type:'act',action:'equip',value:2})
  await until('pistol equipped',()=>peers.every(p=>p.state.players.get(host.id).weapon===2))
  console.log(JSON.stringify({origin,revision,began:new Date().toISOString(),npcs:host.count,seconds,syncHz:host.hz,legacy}))
  start=performance.now();measuring=true
  let step=0,reportAt=30,lastTrigger=-1
  while(performance.now()-start<seconds*1000){
    if(failure)throw failure
    const time=(performance.now()-start)/1000
    // The first round now kills the clerk. Preserve the three-hit stress
    // requirement with two aimed body shots at another test client, after
    // their spawn protection expires. Keep that lane still until confirmed.
    const observing=peers.every(p=>p.confirmed)
    const partnerReady=observing&&!players.get(partner).protect
    const trigger=time>1.2&&time-lastTrigger>.72&&(!drillShots||
      partnerReady&&drillShots<=2&&partnerHits===drillShots-1)
    if(trigger){lastTrigger=time;drillShots++}
    if(!walking&&partnerHits===2&&time-lastTrigger>.28)walking=true
    peers.forEach((p,i)=>{
      const angle=i+time*.86
      if(step%20===0)send(p,{type:'ping',stamp:performance.now()})
      // Keep the firing lane empty until all observers have joined the sample.
      const shoot=i===0&&trigger
      const dest=players.get(partner),src=players.get(host.id)
      const yaw=p.id===partner?Math.atan2(src.x-dest.x,src.z-dest.z):
        partnerReady?Math.atan2(dest.x-src.x,dest.z-src.z):Math.PI
      const pitch=partnerReady?Math.atan2(-.28,Math.hypot(dest.x-src.x,dest.z-src.z)):-.065
      send(p,{type:'input',yaw:walking?angle:yaw,pitch:walking?-.09:pitch,x:walking?Math.sin(angle):0,z:walking?Math.cos(angle):0,
        jump:walking&&(step+7*i)%89===0,aim:shoot,fire:shoot||walking&&(step+11*i)%76===0})
      if(shoot)send(p,{type:'input',yaw,pitch,aim:true,fire:false})
    })
    if(time>=reportAt){console.log(JSON.stringify(stats()));reportAt+=30}
    step++
    await wait(100)
  }
  const stopTick=last
  await until('common final tick',()=>peers.every(p=>p.tick>=stopTick))
  if(failure)throw failure
  assert.ok([...samples.keys()].every(t=>t>stopTick))
  assert.ok(peers.every(p=>p.confirmed&&p.confirmed===host.confirmed)&&drillShots===3&&partnerHits===2&&walking)
  assert.ok(checks>=seconds*.85&&hits>=3&&kills>=1&&rtts.length>=seconds*3)
  if(timing||measureAck)for(const [index,p] of peers.entries()){
    console.log(JSON.stringify({index,count:p.rtt.length,rtt:quantiles(p.rtt),
      serverStep:quantiles(p.sent),receiveStep:quantiles(p.delivery),
      ...(measureAck&&{ackCount:p.ack,ackStep:quantiles(p.acks)})}))
  }
  console.log(JSON.stringify({passed:true,...stats()}))
} finally{
  measuring=false
  for(const p of peers){
    if(p.ws.readyState===WebSocket.OPEN){send(p,{type:'quit'});p.ws.close()}
    else p.ws.terminate()
  }
  server?.close()
}
