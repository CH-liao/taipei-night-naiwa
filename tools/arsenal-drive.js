// node tools/arsenal-drive.js --players=4 [--source=node_modules/.cache/nightline-o-944aca48/source]
// One 7.5 s guest drive per process, entirely on 127.0.0.1. No external
// endpoint, save backend, child process or rendering context is used.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import WebSocket from 'ws'

const option=name=>process.argv.slice(2).find(s=>s.startsWith('--'+name+'='))?.slice(name.length+3)
const count=Number(option('players')??1)
assert.ok(count===1||count===4,'--players=1 or --players=4')
const root=resolve(option('source')??fileURLToPath(new URL('..',import.meta.url)))
const load=path=>import(pathToFileURL(resolve(root,path)).href)
const protocol=existsSync(resolve(root,'public/arsenal.js'))?3:2
const {multiplayer}=await load('network.js')
const {stepSeconds,unpack,wireNumber}=await load('public/sync.js')
const {prediction}=await load('public/motion.js')
const {driverPrediction}=await load('public/driver-prediction.js')
const {seatPose}=await load('public/rules.js')
assert.equal(stepSeconds,1/30)

// Parallel lanes on the same runway. Timings are 30 Hz simulation steps,
// not frame counts at the observer. A late command is measured, never
// injected, held artificially on the server, or corrected by teleporting.
const route=[
  [31,0,1],[36,-1,1],[43,1,1],[54,0,1],[61,1,1,true],[72,-1,1],
  [87,0,1],[144,0,-1],[156,-1,1],[181,0,1],[225,0,0,true]
]
const ticks=route.at(-1)[0]
function control(i){
  const [,x,z,brake=false]=route.find(([end])=>i<end)
  return {x,z,brake}
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const round=n=>Number(n.toFixed(4))
function stats(samples){
  assert.ok(samples.length)
  samples.sort((a,b)=>a-b)
  assert.ok(samples.every(Number.isFinite))
  const pct=f=>round(samples[Math.ceil(f*samples.length)-1])
  return {n:samples.length,mean:round(samples.reduce((a,b)=>a+b,0)/samples.length),
    p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1)}
}

async function drive(){
  const server=createServer(),sockets=multiplayer(server)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const {address,port}=server.address()
  assert.equal(address,'127.0.0.1')
  const peers=[],truth=new Map(),began=performance.now()
  const samples={sendToServerMs:[],serverQueueMs:[],sendToStepEndMs:[],stepMs:[],stepEndToFrameMs:[],
    sendToAckMs:[],frameIntervalMs:[],decodeMs:[],predictionReceiveMs:[],predictionMs:[],predictionGapM:[],correctionM:[],seatGapM:[]}
  let first=Infinity,fault,bytes=0,inputs=0,late=0,missed=0,applied=0
  async function until(done,op){
    while(!done()){
      if(fault)throw fault
      if(performance.now()-began>17500)throw Error('Drive timeout: '+op)
      await wait(8)
    }
    if(fault)throw fault
  }
  const signature=(player,vehicle)=>JSON.stringify(peers.map(peer=>{
    const a=player(peer),v=vehicle(peer)
    assert.equal(a.vehicle,v.id)
    assert.equal(a.seat,0)
    assert.equal(v.seats[0],a.id)
    const seat=seatPose(v,0)
    const error=Math.hypot(a.x-seat.x,a.y-seat.y,a.z-seat.z)
    assert.ok(error<.004,'driver separated from seat: '+error)
    samples.seatGapM.push(error)
    return [v.id,v.seats,v.x,v.y,v.z,v.yaw,v.speed,v.steer,v.braking,v.slip,v.hp,
      a.id,a.vehicle,a.seat,a.x,a.y,a.z,a.yaw,a.speed,a.ack]
  }),wireNumber)

  // Run the unmodified predictor on a 60 Hz sampling clock between actual
  // snapshot arrivals. A second fresh predictor advances the same car one
  // step with no new target. Their horizontal difference isolates the
  // reconciliation displacement from ordinary travel and steering.
  function advance(u,now){
    const dt=1/60
    for(;u.nextFrame<=now;u.nextFrame+=1000*dt){
      const me=u.state.players.get(u.id),previous=u.predicted
      if(previous){
        u.nearby[0]=previous
        u.free.receive(me,u.nextFrame-1000*dt,u.tick,true,u.nearby,u.state.poles)
      }
      const t=performance.now()
      u.predicted=u.motion.frame(dt,u.cmd,me,u.state,u.nextFrame)
      samples.predictionMs.push(performance.now()-t)
      assert.equal(u.predicted?.id,u.car.id)
      if(previous){
        const free=u.free.frame(dt,u.cmd,me,u.nextFrame)
        samples.correctionM.push(distance(free,u.predicted))
      }
    }
  }
  function frame(u,m,arrived,size,parseMs){
    if(m.tick<first-1){unpack(m,u.state);return}
    if(u.finished)return
    const i=m.tick-first
    if(u.tick!=null){
      assert.ok(!m.full,'unrequested reset')
      assert.equal(m.tick-u.tick,m.steps,'snapshot skipped')
      advance(u,arrived)
    }
    const begin=performance.now()
    unpack(m,u.state)
    samples.decodeMs.push(parseMs+performance.now()-begin)
    const me=u.state.players.get(u.id)
    u.nearby=[null,...u.state.vehicles.values(),...u.state.craft.values()]
    if(u.predicted)samples.predictionGapM.push(distance(u.predicted,u.state.vehicles.get(me.vehicle)))
    const received=performance.now()
    u.motion.receive(me,u.state,arrived,u.tick==null,m.tick)
    samples.predictionReceiveMs.push(performance.now()-received)
    if(u.tick==null){
      u.nextFrame=arrived+1000/60
      u.started=arrived
    }
    if(i>=0&&i<ticks){
      const step=truth.get(m.tick)
      assert.ok(step,'missing authoritative tick '+m.tick)
      const data=signature(p=>u.state.players.get(p.id),p=>u.state.vehicles.get(p.car.id))
      assert.equal(data,step.data,'server and peer disagree at tick '+m.tick)
      assert.ok(!step.seen.has(u.id),'duplicate frame')
      step.seen.add(u.id)
      samples.frameIntervalMs.push(arrived-u.arrived)
      samples.stepEndToFrameMs.push(arrived-step.end)
      bytes+=size
      u.frames++
      u.hz.add(m.syncHz)
    }
    for(const [seq,cmd] of u.pending){
      if(seq>me.ack)break
      samples.sendToAckMs.push(arrived-cmd.sent)
      u.pending.delete(seq)
    }
    u.tick=m.tick
    u.arrived=arrived
    if(i>=ticks-1){
      u.finished=true
      return
    }
    const sent=performance.now()
    u.cmd=control(i+1)
    const packet=u.motion.send({type:'input',...u.cmd},sent)
    u.pending.set(packet.seq,{sent,index:i+1})
    inputs++
    u.ws.send(JSON.stringify(packet))
  }
  async function connect(code){
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/play')
    const u={ws,state:{},motion:prediction({}),free:driverPrediction(),pending:new Map(),frames:0,hz:new Set()}
    peers.push(u)
    ws.on('error',e=>{fault??=e})
    ws.on('message',raw=>{
      if(fault)return
      try{
        const at=performance.now(),m=JSON.parse(raw)
        if(m.type==='error')throw Error(m.message)
        if(m.type==='welcome'){u.id=m.id;u.code=m.code}
        if(m.type==='frame')frame(u,m,at,raw.length,performance.now()-at)
      }catch(error){fault=error}
    })
    await once(ws,'open')
    ws.send(JSON.stringify({type:'join',sync:protocol,name:'試駕'+peers.length,mode:code?'join':'create',code,profile:false}))
    await until(()=>u.state.players?.has(u.id),'join')
    return u
  }

  try{
    const lead=await connect()
    await Promise.all(Array.from({length:count-1},()=>connect(lead.code)))
    const room=Array.from(sockets.clients).find(s=>s.member?.id===lead.id).room
    const world=room.world
    const fleet=world.vehicles.filter(v=>v.kind==='sport'&&!v.seats.some(Boolean))
    assert.ok(fleet.length>=count)
    for(const [i,u] of peers.entries()){
      const car=u.car=fleet[i],p=u.actor=world.players.get(u.id)
      const start={x:-61,y:0,z:138+4*i,yaw:Math.PI/2}
      Object.assign(car,start)
      Object.assign(p,{...start,z:start.z-1.65})
      u.hp=car.hp
      u.path=[]
      u.ws.send(JSON.stringify({type:'act',action:'enter'}))
    }
    await until(()=>peers.every(u=>peers.every(v=>u.state.players.get(v.id)?.vehicle===v.car.id)),'boarding')
    const step=world.step.bind(world),input=world.input.bind(world)
    const index=new Map(peers.map(u=>[u.id,u]))
    world.input=(id,cmd)=>{
      const entry=index.get(id).pending.get(cmd.seq)
      if(entry){
        entry.rx=performance.now()
        samples.sendToServerMs.push(entry.rx-entry.sent)
      }
      input(id,cmd)
    }
    // An even warm-up frame also exists when the default pressure guard
    // switches down to 15 Hz. Report any resulting changes to the route.
    first=room.frame+5-room.frame%2
    world.step=dt=>{
      const before=performance.now()
      step(dt)
      const end=performance.now()
      const tick=room.frame+1,i=tick-first
      if(i<0||i>=ticks)return
      samples.stepMs.push(end-before)
      for(const u of peers){
        const sent=u.pending.get(u.actor.ack)
        if(sent&&sent.rx&&!sent.applied){
          sent.applied=true
          applied++
          if(sent.index!==i)late++
          samples.serverQueueMs.push(before-sent.rx)
          samples.sendToStepEndMs.push(end-sent.sent)
        }
        const c=u.actor._.input,expected=control(i)
        if(c.x!==expected.x||c.z!==expected.z||!!c.brake!==expected.brake)missed++
        const v=u.car
        u.path.push([v.x,v.z,v.speed,v.steer,v.slip,v.braking])
      }
      try{
        truth.set(tick,{end,data:signature(u=>u.actor,u=>u.car),seen:new Set()})
      }catch(error){fault=error}
    }
    await until(()=>peers.every(u=>u.finished),'finish')
    const seconds=(lead.arrived-lead.started)/1000
    const shared=Array.from(truth.values()).filter(s=>s.seen.size===count).length
    assert.ok(shared>ticks*.45&&peers.every(u=>u.frames===shared))
    const drivers=peers.map(u=>{
      const path=u.path,peak=k=>Math.max(...path.map(v=>v[k])),low=k=>Math.min(...path.map(v=>v[k]))
      assert.equal(path.length,ticks)
      assert.equal(u.car.hp,u.hp)
      assert.equal(u.pending.size,0,'missing input acknowledgement')
      assert.ok(peak(2)>32&&low(2)<-1&&peak(3)>.25&&low(3)<-.25&&peak(4)>.35)
      assert.ok(Math.abs(u.car.speed)<.1)
      return {car:u.car.id,frames:u.frames,syncHz:[...u.hz],peakKmh:round(peak(2)*3.6),reverseKmh:round(low(2)*3.6),
        steer:[round(low(3)),round(peak(3))],peakSlip:round(peak(4)),brakingTicks:path.filter(v=>v[5]>.5).length,
        final:[round(u.car.x),round(u.car.z),round(u.car.speed)],checkpoints:route.map(([n])=>path[n-1].map(round))}
    })
    return {protocol,players:count,seconds:round(seconds),simHz:round(ticks/seconds),frameHz:round(shared/seconds),
      sharedTicks:shared,verifiedSeatAndVehiclePairs:shared*count*count,inputs,applied,late,controlMismatchTicks:missed,
      matchesPlannedInput:missed===0,coalescedInputs:inputs-applied,
      downstreamFrameKiBpsPerPeer:round(bytes/count/seconds/1024),drivers,
      ...Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,stats(v)]))}
  }finally{
    for(const u of peers)u.ws.terminate()
    for(const ws of sockets.clients)ws.terminate()
    await new Promise(resolve=>server.close(resolve))
  }
}
console.log(JSON.stringify(await drive()))
