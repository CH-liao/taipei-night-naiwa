// Loopback only. Keep the game clock and the eight WS clients in separate
// processes so input generation, rendering probes and decoding do not count
// toward server CPU. No external service or player profile is used.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import WebSocket from 'ws'
import {multiplayer} from '../network.js'
import {accounts} from '../profiles.js'
import {unpack} from '../public/sync.js'

const round=n=>Math.round(n*100)/100
const pct=(sorted,p)=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]
function distribution(values){
  const sorted=values.sort((a,b)=>a-b)
  assert.ok(sorted.length)
  return {n:sorted.length,p50:round(pct(sorted,.5)),p95:round(pct(sorted,.95)),p99:round(pct(sorted,.99)),max:round(sorted.at(-1))}
}

async function serve(hz){
  const profiles=await accounts({file:':memory:'})
  const server=createServer(),wss=multiplayer(server,profiles,hz===-1?{}:{syncHz:hz||15})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const loop=monitorEventLoopDelay({resolution:10})
  let cpu,start,frames,activity,measuring=false
  const tickCost=[]
  process.on('message',op=>{
    const rooms=new Set(Array.from(wss.clients,ws=>ws.room))
    if(op==='prime'){
      // Measure wall time spent in the server's synchronous step, from the
      // first room through the last broadcast, without production hooks.
      const first=rooms.values().next().value.world
      const step=first.step.bind(first)
      let pending=false
      first.step=dt=>{
        if(measuring&&!pending){
          pending=true
          const before=performance.now()
          queueMicrotask(()=>{tickCost.push(performance.now()-before);pending=false})
        }
        step(dt)
      }
      const counts=[]
      for(const {world} of rooms){
        let n=0
        for(const p of world.players.values()){
          Object.assign(p,{x:(n-3.5)*19,y:0,z:144})
          if(n<2)world.act(p.id,'equip',2+n)
          n++
        }
        counts.push(n)
      }
      process.send({counts})
    }
    if(op==='start'){
      loop.enable()
      frames=Array.from(rooms,r=>r.frame)
      cpu=process.cpuUsage()
      activity=performance.eventLoopUtilization()
      measuring=true
      start=performance.now()
      process.send({start})
    }
    if(op==='stop'){
      measuring=false
      const elapsed=performance.now()-start,usage=process.cpuUsage(cpu)
      const busy=performance.eventLoopUtilization(activity).utilization
      loop.disable()
      process.send({cpuCores:Math.round((usage.user+usage.system)*10/elapsed)/10000,
        activeFraction:Math.round(busy*10000)/10000,tickCostMs:distribution(tickCost),
        loopP95ms:round(loop.percentile(95)/1e6),simHz:Array.from(rooms,(r,i)=>round((r.frame-frames[i])*1000/elapsed)),
        heapMiB:round(process.memoryUsage().heapUsed/1048576),rssMiB:round(process.memoryUsage().rss/1048576)})
    }
  })
  process.send(server.address().port)
}

async function measure(hz,seconds,nRooms){
  const rate=hz===-1?(nRooms>1?15:30):hz||15
  const child=fork(fileURLToPath(import.meta.url),['server',String(hz)],{stdio:['ignore','inherit','inherit','ipc']})
  const peers=[],gaps=[],jitter=[],acks=[],ages=[],ping=[],decode=[]
  let observing=false,frames=0,payload=0,full=0,seq=0,timer,missing=0
  const control=async op=>{child.send(op);return (await once(child,'message'))[0]}
  try{
    const port=(await once(child,'message'))[0]
    async function join(index,code){
      const cookie='tn-player-'+port+'='+(peers.length+1).toString(16).padStart(48,'0')
      const ws=new WebSocket('ws://127.0.0.1:'+port+'/play',{headers:{Cookie:cookie}})
      const p={ws,index,state:{},sent:new Map()}
      peers.push(p)
      ws.on('message',bytes=>{
        const now=performance.now(),wall=Date.now(),m=JSON.parse(bytes)
        if(m.type==='error')assert.fail(m.message)
        if(m.type==='welcome')Object.assign(p,m)
        if(m.type==='pong'&&observing)ping.push(now-m.stamp)
        if(m.type!=='frame')return
        p.hz=m.syncHz??15
        unpack(m,p.state)
        p.ready=true
        if(!observing)return
        decode.push(performance.now()-now)
        frames++
        payload+=bytes.length
        full+=+!!m.full
        ages.push(wall-m.now)
        if(p.last){
          const gap=now-p.last,steps=m.tick-p.tick
          gaps.push(gap)
          jitter.push(Math.abs(gap-1000/rate))
          const expected=rate===30?1:rate===20&&p.tick%3===2?1:2
          if(m.full||steps!==expected||steps!==(m.steps??2))missing++
        }
        p.last=now;p.tick=m.tick
        const ack=p.state.players.get(p.id).ack
        // The first authoritative frame covering this input or a newer one.
        for(const [id,when] of p.sent){
          if(id>ack)break
          acks.push(now-when);p.sent.delete(id)
        }
      })
      await once(ws,'open')
      ws.send(JSON.stringify({type:'join',mode:code?'join':'create',code,name:'test'+index,profile:true,...(hz?{sync:3}:{})}))
      const end=performance.now()+5000
      while(!p.ready&&performance.now()<end)await delay(10)
      assert.ok(p.ready)
      assert.ok(p.profile)
      if(hz!==-1)assert.equal(p.syncHz??15,rate)
      return p
    }
    for(let i=0;i<nRooms;i++){
      const a=await join(0)
      await Promise.all(Array.from({length:7},(_,j)=>join(j+1,a.code)))
    }
    assert.deepEqual((await control('prime')).counts,Array(nRooms).fill(8))
    let next=performance.now()
    timer=setInterval(()=>{
      if(performance.now()<next)return
      next+=1000/30
      seq++
      for(const p of peers){
        const t=performance.now(),i=p.index,a=seq/30+i*.157
        if(observing)p.sent.set(seq,t)
        p.ws.send(JSON.stringify({type:'input',seq,yaw:a,x:Math.sin(a),z:Math.cos(a),
          jump:(seq+i*5)%57===0,sprint:i%2===1,pitch:i<2?.98:Math.cos(a)*.17,
          aim:i<2,fire:i===0?seq%21===0:i===1&&seq%9===0}))
        if(seq%15===0)p.ws.send(JSON.stringify({type:'ping',stamp:t}))
      }
    },8)
    await delay(1500)
    for(const p of peers)assert.equal(p.hz,rate)
    await control('start')
    for(const p of peers)p.base=p.ws._socket.bytesRead
    const from=performance.now(),fromSeq=seq
    observing=true
    await delay(seconds*1000)
    observing=false
    const elapsed=(performance.now()-from)/1000
    const wire=peers.reduce((sum,p)=>sum+p.ws._socket.bytesRead-p.base,0)
    const server=await control('stop')
    assert.equal(missing,0)
    assert.equal(full,0)
    console.log(JSON.stringify({hz:rate,protocol:hz===-1?'auto':hz?'packed':'legacy',rooms:nRooms,peers:peers.length,
      seconds:round(elapsed),inputHz:round((seq-fromSeq)/elapsed),snapshotsHz:round(frames/peers.length/elapsed),frames,missing,
      meanFrameBytes:round(payload/frames),wireKiBpsPerPeer:round(wire/peers.length/elapsed/1024),
      wireKiBpsTotal:round(wire/elapsed/1024),...server,
      gapMs:distribution(gaps),absGapErrorMs:distribution(jitter),inputToAckMs:distribution(acks),
      serverTickToClientMs:distribution(ages),pingMs:distribution(ping),decodeMs:distribution(decode)}))
  }finally{
    clearInterval(timer)
    for(const p of peers)p.ws.terminate()
    child.kill()
    await once(child,'exit')
  }
}

if(process.argv[2]==='server')await serve(Number(process.argv[3]))
else{
  const seconds=Number(process.env.SYNC_SECONDS??10),rooms=Number(process.env.SYNC_ROOMS??1)
  assert.ok(seconds>=4&&seconds<=120&&[1,2].includes(rooms))
  for(const hz of process.argv.length>2?process.argv.slice(2).map(arg=>arg==='auto'?-1:Number(arg)):[0,15,20,30]){
    assert.ok([-1,0,15,20,30].includes(hz),'auto, 0=legacy, or 15/20/30')
    await measure(hz,seconds,rooms)
  }
}
