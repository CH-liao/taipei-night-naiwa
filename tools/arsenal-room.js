// Short, local-only WS exercise. This script has no remote mode or persistent player data.
import {strict as assert} from 'node:assert'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import WebSocket from 'ws'
import {multiplayer} from '../network.js'
import {unpack} from '../public/sync.js'
import {weapons} from '../public/arsenal.js'
import {checkStarter} from './starter.js'

const round=n=>Math.round(n*1000)/1000
const summary=arr=>{
  if(!arr.length)return null
  const a=arr.slice().sort((x,y)=>x-y),at=r=>round(a[Math.ceil(r*a.length)-1])
  return {n:a.length,med:at(.5),p95:at(.95),p99:at(.99),max:at(1)}
}
export async function exercise(kind,n){
  assert.ok(['rotary','rocket','mixed'].includes(kind)&&[1,2,4,8].includes(n))
  const server=createServer(),wss=multiplayer(server),peers=[],samples=new Map()
  const instant=[],confirmation=[],steps=[],packets=[],incoming=[],queue=[],echo=[],cadence=new Set(),timings=new Map()
  let first=Infinity,last=Infinity,checks=0,shotChecks=0,missing=0,timer,failed
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='127.0.0.1:'+server.address().port
  async function wait(fn){
    const until=performance.now()+12000
    while(!fn()){
      if(failed)throw failed
      assert.ok(performance.now()<until,'deadline for '+kind)
      await sleep(7)
    }
  }
  const send=(c,m)=>c.ws.send(JSON.stringify(m))
  try{
    for(let i=0;i<n;i++){
      const ws=new WebSocket('ws://'+url+'/play',{origin:'http://'+url})
      const c={ws,state:{},seq:0,bytes:0,events:[],seen:new Set()}
      peers.push(c)
      ws.on('error',e=>{failed=e})
      ws.on('message',raw=>{
        const m=JSON.parse(raw)
        if(m.type==='welcome')Object.assign(c,m)
        if(m.type==='error')failed=Error(m.message)
        if(m.type!=='frame')return
        unpack(m,c.state)
        c.tick=m.tick
        if(m.tick<first||m.tick>last)return
        cadence.add(m.syncHz)
        c.bytes+=raw.length
        const now=performance.now()
        if(c.at)packets.push(now-c.at)
        c.at=now
        if(c.prev&&m.tick-c.prev!==m.steps)missing++
        c.prev=m.tick
        const combat=m.events.filter(e=>['shot','hit','kill','swing','boom','smoke','overheat','flame'].includes(e.type))
        c.events.push(...combat)
        for(const e of combat){
          if(e.seq==null)continue
          const tag=e.type+':'+e.seq
          assert.ok(!c.seen.has(tag),'duplicate '+tag)
          c.seen.add(tag)
          if(e.type==='hit'&&e.by===peers[0].id&&e.id===peers[1]?.id&&!c.firstHit){
            c.firstHit=true
            confirmation.push(now-timings.get(e.by).click)
          }
          if(e.type==='shot'&&e.first&&timings.has(e.id)){
            const t=timings.get(e.id)
            if(!t.viewers.has(i)){
              t.viewers.add(i)
              echo.push(now-t.click)
              if(e.weapon!==19)instant.push(now-t.click)
            }
          }
        }
        const snapshot=JSON.stringify([[...c.state.players.values()].map(p=>[p.id,p.hp,p.weapon,p.inventory,p.death,p.overheat,p.spin,p.heat,p.action,p.seat,p.vehicle]),
          [...c.state.projectiles.values()],combat])
        let row=samples.get(m.tick)
        if(!row)samples.set(m.tick,row={snapshot,count:0})
        assert.equal(row.snapshot,snapshot,'disagreement at tick '+m.tick)
        if(++row.count===n){
          samples.delete(m.tick);checks++
          if(combat.length)shotChecks++
        }
      })
      await once(ws,'open')
      send(c,{type:'join',name:'夜線',mode:i?'join':'create',code:peers[0].code,sync:3})
      await wait(()=>c.id&&c.state.players?.has(c.id))
      checkStarter(c.state.players.get(c.id))
    }
    await wait(()=>peers.every(c=>c.state.players.size===n))
    const room=[...wss.clients][0].room,w=room.world
    // Stage only the starting positions. Equipment, inputs and acknowledgements
    // travel through normal WS events. This hook never exists in the live server.
    const kit=kind==='mixed'?[11,14,19,13,9,8,22,23]:Array(n).fill(kind==='rocket'?20:19)
    for(const [i,c] of peers.entries()){
      const p=w.players.get(c.id)
      Object.assign(p,{x:-65+i*8,y:0,z:140,yaw:0,protect:0})
      send(c,{type:'act',action:'equip',value:kit[i]})
    }
    await wait(()=>peers.every((c,i)=>c.state.players.get(c.id)?.weapon===kit[i]))
    const staged=room.frame
    await wait(()=>room.frame>=staged+10) // displace spawn poses in bounded lag history
    const step=w.step.bind(w),input=w.input.bind(w)
    w.input=(id,msg)=>{
      const t=timings.get(id)
      if(t&&msg.fire&&!t.received){t.received=performance.now();incoming.push(t.received-t.click)}
      input(id,msg)
    }
    w.step=dt=>{
      const t=performance.now()
      for(const a of timings.values())if(a.received&&!a.started){a.started=true;queue.push(t-a.received)}
      step(dt);steps.push(performance.now()-t)
    }
    const start=performance.now(),cpu=process.cpuUsage(),heap=process.memoryUsage().heapUsed
    first=room.frame+1
    last=room.frame+(kind==='rotary'?175:kind==='rocket'?36:102)
    function press(){
      for(const [i,c] of peers.entries()){
        if(!c.seq)timings.set(c.id,{click:performance.now(),viewers:new Set()})
        const shot=kind==='mixed'&&i===0
        const fire=kind==='rotary'||kind==='mixed'&&i<4||c.seq===0
        const pitch=kind==='rocket'?-.16:kind==='mixed'&&i>=5?-.29:shot?-.026:.43
        send(c,{type:'input',aim:true,fire,seq:++c.seq,pitch,yaw:shot?Math.PI/2:0})
      }
    }
    press()
    timer=setInterval(press,80)
    await wait(()=>peers.every(c=>c.tick>=last))
    clearInterval(timer)
    const elapsed=performance.now()-start,usage=process.cpuUsage(cpu)
    const events=peers[0].events,shots=events.filter(e=>e.type==='shot'&&e.first)
    const hits=events.filter(e=>e.type==='hit'),kills=events.filter(e=>e.type==='kill')
    const blasts=events.filter(e=>e.type==='boom'&&e.projectile)
    assert.equal(missing,0)
    assert.equal(samples.size,0)
    assert.ok(checks>10)
    assert.equal(incoming.length,n)
    if(kind==='rotary'){
      assert.equal(events.filter(e=>e.type==='overheat').length,n)
      assert.equal(shots.length,90*n)
      for(const c of peers){
        assert.equal(shots.filter(e=>e.id===c.id).length,90)
        assert.equal(c.state.players.get(c.id).inventory[19].ammo,210)
      }
    }
    if(kind==='rocket'){
      assert.equal(shots.length,n)
      assert.equal(blasts.length,n)
      assert.equal(new Set(blasts.map(e=>e.projectile)).size,n)
    }
    if(kind==='mixed'){
      assert.ok(hits.find(e=>e.by===peers[0].id&&e.id===peers[1].id),JSON.stringify(shots.filter(e=>e.id===peers[0].id).slice(0,2)))
      assert.equal(confirmation.length,n)
      assert.equal(kills.filter(e=>e.id===peers[1].id||e.victim?.id===peers[1].id).length,1,JSON.stringify(kills[0]))
      if(n===8){
        assert.ok(events.some(e=>e.type==='swing'))
        assert.ok(events.some(e=>e.type==='smoke'))
        assert.ok(events.some(e=>e.type==='flame'))
        assert.ok(blasts.length>0)
      }
    }
    return {kind,n,kit:kit.slice(0,n).map(k=>weapons[k].name),checks,shotChecks,missing,shots:shots.length,hits:hits.length,
      kills:kills.length,blasts:blasts.length,elapsedMs:round(elapsed),syncHz:[...cadence],stepMs:summary(steps),packetMs:summary(packets),
      processCPU:round((usage.user+usage.system)/1000/elapsed),heapDelta:process.memoryUsage().heapUsed-heap,
      meanKiBps:round(peers.reduce((s,c)=>s+c.bytes,0)*1000/(1024*elapsed*n)),
      loopbackSendMs:summary(incoming),queueMs:summary(queue),noSpinUpMs:summary(instant),firstHitMs:summary(confirmation),firstTriggerToShotReceiptMs:summary(echo)}
  }finally{
    clearInterval(timer)
    for(const c of peers)c.ws.terminate()
    for(const c of wss.clients)c.terminate()
    await new Promise(resolve=>server.close(resolve))
  }
}
if(process.argv[1]?.endsWith('arsenal-room.js')){
  for(const [kind,n] of [['rotary',1],['mixed',4],['rotary',8],['rocket',8],['mixed',8]]){
    console.log(JSON.stringify(await exercise(kind,n)))
  }
}
