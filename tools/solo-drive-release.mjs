// node tools/solo-drive-release.mjs [checkout root]  > release.json
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const load=file=>import(pathToFileURL(resolve(process.argv[2]||'.',file)).href)
const {World}=await load('sim.js')
const {resetDrive}=await load('public/driving.js')
const {driverPrediction}=await load('public/driver-prediction.js')
const {stepSeconds,broadcastHz,sendAt,wireNumber}=await load('public/sync.js')
const tickMs=stepSeconds*1000,release=913,origin=620,eps=1e-6
const conditions={
  units:'milliseconds, metres along +X from runway start, m/s. Time zero is W down.',
  scope:'One World driver in a stock sedan. No NPC, other traffic, socket, storage or renderer. Synthetic ordered delivery. Frame rate is simulated.',
  start:[origin,0,-940],yaw:Math.PI/2,tickMs,broadcastHz,inputHz:30,release,
  actions:{coast:{z:0},holdS:{z:-1},both:{z:0,footBrake:true}},
  delay:{low:{up:[7],down:[7]},jitter:{up:[43,51,40,65,82,44,58],down:[48,37,67,45,86,50,38,62,45]}},
  delayRule:'Repeat one-way delay lists from first input and snapshot. Preserve order, including when a later packet catches up.',
  error:'Shown minus linearly interpolated authority at same wall time. Includes input latency and lead, not a correction impulse.',
  retreat:'Largest peak-to-later-trough and peak-to-end loss after key change until either server or displayed negative speed. Reverse motion separately reported.',
  settled:'First frame remaining within 2 mm of final authority and 0.03 m/s for the rest of the run, at least 200 ms. Null when reversing or unresolved.',
  traceFields:['ms','lastSent','receivedTick','ack','snapshotAt','snapshotX','snapshotSpeed','authorityX','authoritySpeed','shownX','shownSpeed','frameDx','error']
}
const wire=value=>JSON.parse(JSON.stringify(value,wireNumber))
function simulate(action,profile){
  const w=new World(()=>.5),p=w.add('p','solo'),v=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats[0])
  Object.assign(w,{vehicles:[v],npcs:[],shops:[],items:[],craft:[],regionalLife:()=>{},fleetCrew:()=>{}})
  resetDrive(v)
  Object.assign(v,{x:origin,z:-940,y:0,yaw:conditions.yaw})
  w.board(p,v,0)
  const hp=v.hp,until=release+(action==='coast'?16000:2700)
  const {up,down}=conditions.delay[profile]
  const inputs=[],packets=[],ticks=[]
  function send(ms){
    const seq=inputs.length+1,cmd={seq,x:0,...(ms<release?{z:1}:conditions.actions[action])}
    const arrival=Math.max(ms+up[(seq-1)%up.length],inputs.at(-1)?.arrival??0)
    inputs.push({ms,cmd,arrival})
  }
  for(let i=0;i*1000/30<=until;i++){
    const t=i*1000/30
    if(t>release&&inputs.at(-1).ms<release)send(release)
    send(t)
  }
  let next=0
  p.ack=0
  for(let tick=0;tick<=Math.ceil(until/tickMs);tick++){
    const t=tick*tickMs
    while(next<inputs.length&&inputs[next].arrival<=t+eps){
      const {cmd}=inputs[next++]
      w.input(p.id,cmd)
      p.ack=cmd.seq // mirrored from network.js
    }
    if(tick)w.step(stepSeconds)
    if(p.vehicle!==v.id||hp!==v.hp||Math.abs(v.z+940)>.01||w.players.size!==1)
      throw Error('Runway isolation failed at tick '+tick)
    const x=v.x-origin,speed=v.speed
    ticks.push({tick,t,x,speed,ack:p.ack})
    if(tick&&!sendAt(tick,broadcastHz))continue
    const arrival=tick?Math.max(t+down[(packets.length-1)%down.length],packets.at(-1).arrival):0
    const {players,vehicles}=w.snapshot()
    packets.push({arrival,tick,p:wire(players[0]),v:wire(vehicles[0])})
  }
  return {action,profile,inputs,packets,ticks,until}
}
function replay({action,profile,inputs,packets,ticks,until},Hz){
  const motor=driverPrediction(),poles=new Map(),frames=[]
  let a=0,b=0,snap,cmd,last=0
  for(let i=1;i*1000/Hz<=until+eps;i++){
    const ms=i*1000/Hz
    while(true){
      const tx=inputs[a]?.ms??Infinity,rx=packets[b]?.arrival??Infinity
      if(Math.min(tx,rx)>ms+eps)break
      if(rx<=tx){
        snap=packets[b++]
        motor.receive(snap.p,snap.arrival,snap.tick,snap.tick===0,[snap.v],poles)
      }else{
        cmd=inputs[a++].cmd
        motor.send(cmd,tx)
      }
    }
    const v=motor.frame(1/Hz,cmd,snap.p,ms)
    const t=ms/tickMs,j=Math.floor(t),frac=t-j
    const from=ticks[j],to=ticks[j+1]||from
    const x=from.x+(to.x-from.x)*frac,speed=from.speed+(to.speed-from.speed)*frac
    const shown=v.x-origin,dx=shown-last,error=shown-x
    if(!Number.isFinite(error)||!Number.isFinite(v.speed))throw Error('Invalid prediction')
    frames.push({ms,dx,shown,speed,displaySpeed:v.speed,error,
      raw:[ms,cmd.seq,snap.tick,snap.p.ack,snap.arrival,snap.v.x-origin,snap.v.speed,x,speed,shown,v.speed,dx,error]})
    last=shown
  }
  const edge=inputs.find(i=>i.ms===release),seq=edge.cmd.seq
  const applied=ticks.find(s=>s.ack>=seq),ack=packets.find(s=>s.p.ack>=seq)
  const stop=ticks.find(s=>s.tick>=applied.tick&&s.speed<=0)
  const reverse=ticks.find(s=>s.tick>=applied.tick&&s.speed<0)
  const start=frames.findIndex(f=>f.ms>=release),base=frames[start-1]
  let peak=base,drawdown=0,maxBackStep=0,maxLead=0,maxError=0,worst=start,peakAt=base.ms
  let end=base,firstNegative=null,afterStop=0
  for(let i=start;i<frames.length;i++){
    const f=frames[i]
    if(f.displaySpeed<0&&firstNegative===null)firstNegative=f.ms
    if(f.speed<0||firstNegative!==null)continue
    if(f.shown>peak.shown)peak=f
    if(peak.shown-f.shown>drawdown){drawdown=peak.shown-f.shown;worst=i;peakAt=peak.ms}
    maxBackStep=Math.max(maxBackStep,-f.dx)
    maxLead=Math.max(maxLead,f.error)
    maxError=Math.max(maxError,Math.abs(f.error))
    if(stop&&f.ms>=stop.t)afterStop=Math.max(afterStop,f.shown-stop.x)
    end=f
  }
  const final=frames.at(-1)
  let settled=null
  if(stop&&!reverse){
    const idx=frames.findLastIndex(f=>f.ms<stop.t||Math.abs(f.shown-stop.x)>.002||Math.abs(f.displaySpeed)>.03)
    if(frames[idx+1]?.ms<=final.ms-200)settled=frames[idx+1].ms
  }
  const keys=[release,ack.arrival,stop?.t,reverse?.t,peakAt,frames[worst].ms,settled,final.ms].filter(Number.isFinite)
  const trace=frames.filter(f=>keys.some(t=>Math.abs(t-f.ms)<=2*1000/Hz+eps)).map(f=>f.raw)
  return {action,profile,Hz,edge:{seq,sent:release,arrived:edge.arrival,applied,ackAt:ack.arrival},
    stop:stop??null,stopDelay:stop?stop.t-release:null,settled,
    authorityReverse:reverse??null,firstNegative,authorityReverseDistance:reverse?stop.x-ticks.at(-1).x:null,
    preReverse:{through:end.ms,travel:end.shown-base.shown,drawdown,peakAt,troughAt:frames[worst].ms,peakToEnd:peak.shown-end.shown,
      maxBackStep,maxLead,maxError,afterStopOvershoot:stop&&!reverse?afterStop:null},
    finalError:final.error,trace}
}
const runs=[]
for(const action of Object.keys(conditions.actions))for(const profile of Object.keys(conditions.delay)){
  const data=simulate(action,profile)
  for(const Hz of [24,60,120])runs.push(replay(data,Hz))
}
console.log(JSON.stringify({conditions,runs},(_,n)=>typeof n==='number'?Math.round(n*1e6)/1e6:n))
