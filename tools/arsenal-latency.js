// Offline, deterministic logical clocks. No network, GPU, audio device or
// artificial sleeps. A cue means gunPreview produced a launch request, not
// that the display or the speaker has presented a frame.
import { pathToFileURL } from 'node:url'
import { PerspectiveCamera } from 'three'
import { World } from '../sim.js'
import { ShotHistory, LatencyProbe } from '../lag.js'
import { aimSight, followCamera, poseTrack } from '../public/camera.js'
import { prediction } from '../public/motion.js'
import { isGun, weapons, WEAPON } from '../public/arsenal.js'
import { gunPreview } from '../public/gun-preview.js'
import { shotCue } from '../public/feedback.js'
import { sendAt, unpack, stepSeconds as dt } from '../public/sync.js'

const tickMs=dt*1000,round=v=>Math.round(v*100)/100,pressMs=600
function probe(ms,jitter){
  const link=new LatencyProbe()
  for(const [i,d] of [0,-.4,1,-.1,3].entries()){
    const start=i*1000
    link.pong(link.ping(start),start+ms+jitter*d)
  }
  return link
}
function lane(ms,peer,hz,jitter=0,door=false){
  const w=new World(),a=w.add('a','甲'),b=w.add('b','乙')
  // Remove unrelated moving objects. Retain real Ximen shop geometry.
  w.vehicles=[];w.craft=[];w.npcs=[];w.shops=[]
  w.actors=[a,b]
  // Compare bare hit zones independently of the current starter armour.
  for(const p of [a,b])p.armor=p.helmet=0
  Object.assign(a,{x:door?17.6:0,y:0,z:door?-8.5:136,yaw:door?Math.PI:0,protect:0})
  Object.assign(b,{x:door?17.6:0,y:0,z:door?-11.8:146,yaw:door?0:Math.PI,protect:0})
  const history=w.lag=new ShotHistory()
  history.join(a,probe(ms,jitter),0,hz)
  history.join(b,probe(peer,jitter),0,hz)
  return {w,a,b,history}
}
const noisy=[0,-.7,.3,1,-.4,-1,.4]
const downlink=(ms,jitter,tick)=>Math.max(0,ms/2+jitter*noisy[tick%noisy.length])
// A and B have independent symmetric links. B's movement reaches the
// server over B's uplink. Only A's observations and uplink should govern
// A's shot. Drive the same interpolation, motion prediction and reticle
// intersection used by the game, then send angles, never a simulated hit.
export function aimingTrial({mode,ms,peer=ms,hz=30,fps=60,jitter=0,late=0}){
  const door=['closing','opening','covered'].includes(mode),moving=mode==='strafe'
  const {w,a,b,history}=lane(ms,peer,hz,jitter,door)
  w.act(a.id,'equip',2)
  if(mode==='opening')b.x=18.6
  if(!door)b.x=-3
  function runner(received){
    if(received<0)return {}
    if(door){
      const start=mode==='covered'?80:510
      return {x:received>=start?(mode==='opening'?-1:1):0,sprint:true}
    }
    return {x:mode==='reverse'&&received>=380?-1:1,sprint:true,
      jump:mode==='jump'&&received>=350,crouch:mode==='crouch'&&received>=355}
  }
  const camera=new PerspectiveCamera(44,16/9,.05,200),follow=followCamera(camera)
  const track=poseTrack(),pos={},model=prediction(pos),gun=gunPreview()
  const queue=[],packets=[],controls={x:moving?-1:0,z:0,aim:true,yaw:a.yaw}
  const state={}
  let sync,me,screen,tick=0,lastArrival=-1
  function receive(command){
    a.ack=command.seq
    w.input(a.id,command)
  }
  function step(){
    const now=++tick*tickMs
    w.input(b.id,runner(now-peer/2))
    while(queue[0]?.time<=now+.0001)receive(queue.shift().cmd)
    w.step(dt)
  }
  function record(){
    const raw=w.snapshot()
    // No reference to a live inventory may reach either the client or lag.js.
    const frame={...raw,players:structuredClone(raw.players)}
    history.record(w.time,frame)
    const received=Math.max(lastArrival+.01,tick*tickMs+downlink(ms,jitter,tick))
    lastArrival=received
    packets.push({frame,info:{tick,received,syncHz:hz,ping:ms}})
  }
  record()
  for(let i=0;i<=pressMs*fps/1000;i++){
    const now=i*1000/fps
    while((tick+1)*tickMs<=now+.0001){
      const start=tick*tickMs,cmd=model.send({...controls},start)
      queue.push({cmd,time:start+ms/2})
      step()
      if(sendAt(tick,hz))record()
    }
    while(packets[0]?.info.received<=now+.0001){
      const {frame,info}=packets.shift()
      unpack({...frame,full:true},state)
      me=state.players.get(a.id)
      model.receive(me,state,info.received,!sync,info.tick)
      sync=info
    }
    if(!sync)continue
    model.frame(1/fps,controls,me,state,now)
    screen=track(state.players,now/1000,sync)
  }
  const replica=screen.get(b.id)
  const dx=replica.x-pos.x,dz=replica.z-pos.z
  const dy=replica.y+(replica.crouch?.84:1.18)-pos.y-1.48
  const yaw=Math.atan2(dx,dz),pitch=Math.atan2(dy,Math.hypot(dx,dz))
  const rig=follow(pos,me,{yaw,pitch,aim:true,settings:{firstPerson:true}},state.vehicles,1/fps,state.craft)
  camera.updateMatrixWorld()
  const line=aimSight(camera,rig,screen.get(a.id),{...state,players:screen})
  const cmd=model.send({...controls,yaw,pitch,zero:[line.dx,line.dy],fire:true,
    // Untrusted extras must not choose a victim, damage, region or rewind.
    targetId:a.id,damage:999,part:'head',rewind:100,stamp:-1e9},pressMs)
  gun.command(cmd)
  const cue=gun.preview(me,pressMs)
  const receivedMs=pressMs+ms/2+jitter*.65+late
  while((tick+1)*tickMs<receivedMs-.0001){
    step()
    if(sendAt(tick,hz))record()
  }
  while(queue.length)receive(queue.shift().cmd)
  receive(cmd)
  // The immediate flick/release reaches the same tick as the original click.
  const release={...controls,fire:false,seq:cmd.seq+1,yaw:yaw+1.2,pitch:-.44}
  receive(release)
  gun.command(release)
  const prepare=history.prepare.bind(history)
  let rewindMs=0,live=false,rayCount=0
  history.prepare=(world,source)=>{
    const historyRay=prepare(world,source)
    if(!historyRay)return
    rewindMs=round((w.time-historyRay.time)*1000)
    return {trace(...args){
      rayCount++
      live=world.trace(...args).target===b
      return historyRay.trace(...args)
    }}
  }
  step()
  const processed=tick*tickMs
  const shooterOffset=round(Math.hypot(pos.x-a.x,pos.z-a.z))
  const targetOffset=round(Math.hypot(replica.x-b.x,replica.y-b.y))
  while(!sendAt(tick,hz))step()
  const result=w.snapshot()
  const shot=result.events.find(e=>e.type==='shot'&&e.first)
  const hits=result.events.filter(e=>e.type==='hit'&&e.id===b.id)
  // Logical arrival of the report on the configured links. This excludes
  // wall-clock CPU, network transport, rendering and scan-out overhead.
  const ack=tick*tickMs+downlink(ms,jitter,tick)
  const accepted=!!(shot&&gun.accept(shot)&&gun.confirm(shot,ack))
  const duplicate=shot&&gun.accept(shot)
  gun.reconcile(result.players.find(p=>p.id===a.id))
  return {mode,ms,peer,hz,fps,jitter,late,queueMs:round(processed-receivedMs),
    processedMs:round(processed-pressMs),reportMs:round(ack-pressMs),peerMs:round(tick*tickMs+peer/2-pressMs),
    rewindMs,live,screen:line.target?.id===b.id,
    screenPart:line.part??null,predicted:!!cue,accepted,duplicate,rayCount,hits:hits.length,part:hits[0]?.part??null,
    debit:12-a.inventory[2].ammo,damage:100-b.hp,pending:gun.reserved(2),shooterOffset,targetOffset}
}

// Independent launch and impact clocks. GunPreview only requests local
// feedback for firearms. Grenades follow World.projectileStep, not hitscan.
export function firstRound(k){
  const {w,a,b,history}=lane(120,20,30)
  w.act(a.id,'equip',k)
  for(let i=0;i<10;i++){w.step(dt);history.record(w.time,w.snapshot())}
  const stock=()=>a.inventory[k].ammo+a.inventory[k].reserve
  const gun=gunPreview(),initial=stock()
  const cmd={fire:true,aim:true,seq:1,yaw:0,pitch:k===WEAPON.GRENADE?-.81:-.026,zero:[0,0]}
  const sim=structuredClone(w.snapshot().players[0])
  gun.command(cmd)
  let cue,spin=false
  for(let frame=0;frame<=30;frame++){
    cue=gun.preview(sim,frame*1000/60)
    if(k===WEAPON.GATLING&&gun.startSpin())spin=true
    if(cue)break
  }
  const prepare=history.prepare.bind(history)
  let traces=0,report,launch,impact,blast,hitCount=0,pellets=0
  history.prepare=(...args)=>{traces++;return prepare(...args)}
  w.input(a.id,cmd)
  for(let tick=1;tick<=75;tick++){
    w.step(dt)
    const s=w.snapshot()
    history.record(w.time,s)
    for(const e of s.events){
      if(e.type==='shot'&&e.id===a.id){
        pellets++
        if(e.first){report=e;launch=tick}
      }
      if(e.type==='hit'&&e.id===b.id){
        hitCount++
        impact??=tick
      }
      if(e.type==='boom')blast=tick
    }
    if(report)w.input(a.id,{fire:false,aim:true,seq:2})
    if(impact)break
  }
  return {k,weapon:weapons[k].name,spin,cueMs:cue?round(cue.start*1000):null,
    cueSound:cue?shotCue(cue).sound:null,launch,blast,impact,hitCount,traces,pellets,
    debit:initial-stock(),confirmed:!!(cue&&report&&gun.confirm(report,launch*tickMs))}
}

// Same client input instant, different uplinks. A non-lethal exchange
// should debit each magazine just once and leave both players in the game.
export function exchange(ms,peer){
  const {w,a,b,history}=lane(ms,peer,30)
  for(const p of [a,b])w.act(p.id,'equip',2)
  for(let i=0;i<12;i++){w.step(dt);history.record(w.time,w.snapshot())}
  const rounds=[],damage=[]
  for(let i=1;i<=6;i++){
    for(const [p,delay] of [[a,ms],[b,peer]]){
      if(i!==Math.ceil(delay/2/tickMs))continue
      const input={aim:true,yaw:p.yaw,pitch:-.026,zero:[0,0]}
      w.input(p.id,{...input,seq:1,fire:true})
      w.input(p.id,{...input,seq:2,fire:false})
    }
    w.step(dt)
    const state=w.snapshot()
    history.record(w.time,state)
    for(const e of state.events){
      if(e.type==='shot')rounds.push([e.id,i])
      if(e.type==='hit')damage.push([e.id,e.damage])
    }
  }
  return {ms,peer,rounds,damage,debits:[a,b].map(p=>12-p.inventory[2].ammo)}
}

export function measure(){
  const rows=[]
  for(const ms of [20,40,85,120,150,200]){
    for(const mode of ['run','reverse','jump','crouch','strafe','closing','opening','covered']){
      rows.push(aimingTrial({mode,ms}))
      rows.push(aimingTrial({mode,ms,jitter:12}))
      rows.push(aimingTrial({mode,ms,jitter:12,hz:15,fps:15}))
    }
  }
  for(const [ms,peer] of [[20,150],[150,20]]){
    for(const mode of ['strafe','reverse','closing','opening','covered']){
      rows.push(aimingTrial({mode,ms,peer}))
    }
    rows.push(aimingTrial({mode:'closing',ms,peer,late:380}))
  }
  const rounds=weapons.flatMap((w,k)=>isGun(k)||k===WEAPON.GRENADE?[firstRound(k)]:[])
  const tally=set=>({count:set.length,onTarget:set.filter(r=>r.screen).length,
    confirmed:set.filter(r=>r.hits).length,mismatches:set.filter(r=>r.screen!==!!r.hits).length,
    differentPartOnHit:set.filter(r=>r.hits&&r.part!==r.screenPart).length,
    liveMismatches:set.filter(r=>r.screen!==r.live).length,maxRewindMs:Math.max(...set.map(r=>r.rewindMs))})
  const summary={normal:tally(rows.filter(r=>!r.jitter&&!r.late&&r.ms===r.peer)),
    jitter:tally(rows.filter(r=>r.jitter&&r.fps===60)),jitterLowFps:tally(rows.filter(r=>r.jitter&&r.fps===15)),
    asymmetric:tally(rows.filter(r=>r.ms!==r.peer&&!r.late)),late:tally(rows.filter(r=>r.late))}
  const exchanges=[exchange(20,20),exchange(20,150),exchange(150,20)]
  return {summary,rounds,exchanges,rows}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(measure(),null,2))
