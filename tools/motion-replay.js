// Offline deterministic trials. Run node tools/motion-replay.js --save.
import {execFileSync} from 'node:child_process'
import {writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {PerspectiveCamera} from 'three'
import {World} from '../sim.js'
import {prediction} from '../public/motion.js'
import {cameraAnchor,poseTrack,followCamera} from '../public/camera.js'
import {displayDrive} from '../public/driver-prediction.js'
import {blockedByWall,carsTouch} from '../public/driving.js'
import {seatPose,vehicleStats} from '../public/rules.js'
import {movePlayer} from '../public/locomotion.js'

const {sin,cos,hypot,max,min,round,PI}=Math
const current={prediction,poseTrack}
const rounded=n=>round(n*1000)/1000
const compact=(key,v)=>typeof v==='number'?rounded(v):v
const mean=row=>row.reduce((total,v)=>total+v,0)/row.length
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
export function drivingStage(scene='run',kind='sedan'){
  const w=new World(),p=w.add('player1','駕駛'),r=w.add('player2','乘客')
  const v=w.vehicles.find(car=>car.kind===kind&&!car.seats[0])
  const wall=scene==='wall'
  Object.assign(v,{x:wall?-74.5:-64,y:0,z:wall?134:144,yaw:wall?PI:PI/2})
  const other=w.vehicles.find(car=>car!==v&&!car.seats[0]&&car.kind==='sedan')
  if(scene==='car')Object.assign(other,{x:-51,y:0,z:144,yaw:PI/2})
  w.vehicles=scene==='car'?[v,other]:[v]
  w.actors=[p,r];w.npcs=[];w.craft=[];w.shops=[]
  w.board(p,v,0,true);w.board(r,v,1,true)
  return {w,p,r,v,other}
}
const driveInput=(t,scene)=>scene==='run'?
  {z:t<2100?1:t>=3900&&t<5400?-1:0,x:t>=800&&t<1550?-.72:0,
    brake:t>=1200&&t<1550||t>=2100&&t<3900||t>=5400}:
  {z:t<1700?1:0,x:0,brake:t>=1700}
function arrival(q,time){return max((q.at(-1)?.at??0)+.001,time)}
const downstream=(t,rtt,jitter)=>rtt/2+jitter*(.65*sin(t/427)+.35*sin(t/61))
const upstream=(t,rtt,jitter)=>rtt/2+jitter*.68*sin(t/711)
const sendTick=(i,hz)=>Math.floor(i*hz/30)>Math.floor((i-1)*hz/30)

// Controls are sent at 30 Hz and on transitions, snapshots carry complete
// positions rounded to millimetres so one dropped packet is independent.
export function driveTrial({scene='run',hz=60,syncHz=15,rtt=100,jitter=20,loss=false,kind='sedan'}={},code=current){
  const {w,p,r,v,other}=drivingStage(scene,kind)
  const state={vehicles:new Map(),players:new Map(),npcs:[],craft:[],poles:new Map()}
  const local=code.prediction({}),track=code.poseTrack(),camera=new PerspectiveCamera(60,16/9,.035,330)
  const follow=followCamera(camera),view={syncHz,yaw:v.yaw,pitch:-.09,aim:false}
  const inputs=[],packets=[],frames=[]
  let tick=0,sent=0,me,prior,misses=0,collisions=0,seatError=0,skipped=0,depth=0
  function pack(){
    const values=w.snapshot()
    return JSON.parse(JSON.stringify({players:values.players,vehicles:values.vehicles},compact))
  }
  function update(packet){
    const {body,at,tick}=packet
    state.vehicles=new Map(body.vehicles.map(o=>[o.id,o]))
    state.players=new Map(body.players.map(o=>[o.id,o]))
    me=state.players.get(p.id)
    local.receive(me,state,at,tick===-12,tick)
    view.received=at;view.tick=tick
  }
  // The driver is already seated and receiving idle snapshots before the
  // first command. Account for those still in transit at t=0.
  const idle=pack()
  update({body:idle,at:-400+rtt/2,tick:-12})
  for(let i=-11;i<=0;i++)if(sendTick(i,syncHz)){
    const t=i*1000/30
    packets.push({body:idle,at:t+downstream(t,rtt,jitter),tick:i})
  }
  for(let f=0;f<=hz*8;f++){
    const now=f*1000/hz
    while(sent*1000/30<=now+1e-7){
      const time=sent++*1000/30
      const cmd=local.send(driveInput(time,scene),time)
      inputs.push({cmd,at:arrival(inputs,time+upstream(time,rtt,jitter))})
    }
    while((tick+1)*1000/30<=now+1e-7){
      const t=++tick*1000/30
      while(inputs[0]?.at<=t+1e-8){
        const {cmd}=inputs.shift()
        w.input(p.id,cmd);p.ack=cmd.seq
      }
      w.time=t/1000
      w.carStep(v,1/30)
      if(sendTick(tick,syncHz)){
        if(loss&&((t>=1200&&t<1340)||(t>=2120&&t<2240))){skipped++;continue}
        packets.push({body:pack(),at:arrival(packets,t+downstream(t,rtt,jitter)),tick})
      }
    }
    while(packets[0]?.at<=now+1e-8)update(packets.shift())
    const input=driveInput(now,scene)
    const forecast=local.frame(f?1/hz:0,input,me,state,now)
    const cars=track(state.vehicles,now/1000,view)
    if(forecast)displayDrive(cars,forecast)
    const body=cars.get(v.id),anchor=cameraAnchor(cars,me,view)
    const rig=follow(anchor,me,view,cars,f?1/hz:0)
    const expected=seatPose(body,0),passenger=cameraAnchor(cars,r,{pos:{}},null)
    seatError=max(seatError,distance(expected,anchor),distance(expected,rig.origin),
      distance(seatPose(body,1),passenger),Math.abs(body.yaw-view.rideYaw))
    const hit=blockedByWall(body,vehicleStats[body.kind])||scene==='car'&&carsTouch(body,cars.get(other.id))
    if(hit){collisions++;depth=max(depth,hit.depth)}
    const step=prior?distance(prior,body):0
    if(now>400&&now<2050&&step<1e-6)misses++
    frames.push({now,x:body.x,z:body.z,speed:body.speed,steer:body.steer,
      yaw:body.yaw,brake:body.braking,slip:body.slip,step,server:distance(body,v)})
    prior=frames.at(-1)
  }
  const onset=(start,predicate)=>frames.find(a=>a.now>=start&&predicate(a))?.now-start
  return {frames,throttle:onset(0,a=>a.speed>.001),steer:onset(800,a=>a.steer>.001),
    hand:onset(1200,a=>a.brake>.01),brake:onset(2100,a=>a.brake>.01),
    reverse:onset(3900,a=>a.speed<-.001),slip:max(...frames.map(a=>a.slip)),
    collisions,depth,skipped,misses,seatError,peak:max(...frames.map(a=>a.step)),
    final:frames.at(-1).server,damage:vehicleStats[v.kind].hp-v.hp}
}

export function walkTrial({hz=60,syncHz=15,rtt=100,jitter=20,loss=false,turn=0,offset=10,jump=false}={},code=current){
  const p={id:'p',hp:100,x:192,y:0,z:-220,speed:0,action:'walk',stamina:100,weapon:0,ack:0}
  const pos={},motion=code.prediction(pos),state={players:[p],npcs:[],vehicles:[],craft:[]}
  let me={...p},cmd={},tick=0,worst=0
  const input=[],packets=[],trace=[],speed=[],steps=[]
  const controls=t=>({x:t<3000?sin(t*.001*turn):0,z:t<3000?cos(t*.001*turn):0,
    sprint:true,jump:jump&&t>=1400&&t<1700})
  let takeoffs=0,landings=0,apex=0,push=false,firstJump
  motion.receive(me,state,0,true,0)
  const events=[...Array.from({length:132},(_,i)=>i*1000/30+offset),0,3000,...(jump?[1400,1700]:[])].sort((a,b)=>a-b)
  for(let f=1;f<=hz*4.3;f++){
    const now=f*1000/hz
    while(events[0]<=now+1e-7){
      const t=events.shift()
      input.push({at:arrival(input,t+upstream(t,rtt,jitter)),cmd:motion.send(controls(t),t)})
    }
    while((tick+1)*1000/30<=now+1e-7){
      const t=++tick*1000/30
      while(input[0]?.at<=t+1e-8){
        const next=input.shift().cmd
        if(next.jump&&!cmd.jump)push=true
        cmd=next
      }
      p.ack=cmd.seq??0;movePlayer(p,cmd,1/30,[],[],{jump:push})
      push=false
      if(sendTick(tick,syncHz)&&!(loss&&(t>=800&&t<970||t>=2920&&t<3060||jump&&t>=1420&&t<1580)))
        packets.push({at:arrival(packets,t+downstream(t,rtt,jitter)),tick,
          p:{...p,x:rounded(p.x),z:rounded(p.z)}})
    }
    while(packets[0]?.at<=now+1e-8){
      const packet=packets.shift()
      me=packet.p;state.players=[me]
      motion.receive(me,state,packet.at,false,packet.tick)
    }
    const tx=pos.x,tz=pos.z,air=pos.airborne
    motion.frame(1/hz,controls(now),me,state,now)
    if(pos.airborne&&!air){takeoffs++;firstJump??=now-1400}
    if(!pos.airborne&&air)landings++
    apex=max(apex,pos.y)
    const advance=hypot(pos.x-tx,pos.z-tz)
    if(now>=850&&now<3000){
      const err=Math.abs(advance*hz-7.5)
      worst=max(err,worst);speed.push(err)
    }
    if(now>=3000)trace.push({x:pos.x,z:pos.z})
    steps.push(advance)
  }
  return {mean:mean(speed),worst,pull:max(...trace.map(pt=>distance(pt,trace[0]))),
    final:distance(p,pos),first:steps[0],takeoffs,landings,apex,firstJump}
}

export function remoteTrial({hz=60,syncHz=15,jitter=0,gap=0}={},code=current){
  const track=code.poseTrack(),v={x:192,y:0,z:-220,speed:15,yaw:0,kind:'sedan',id:'v1',seats:['p1',null],hp:100}
  const view={syncHz},me={id:'p1',seat:0,vehicle:'v1'},cars=new Map([[v.id,v]])
  const q=[],speeds=[]
  for(let i=0;i<=160;i++){
    if(i&&!sendTick(i,syncHz))continue
    const t=i/30,hold=t>=2&&t<2+gap
    const at=max(t+downstream(t*1000,360,jitter)/1000,hold?2+gap+.18:0,(q.at(-1)?.at??0)+.00001)
    q.push({at,tick:i,z:-220+15*t})
  }
  let prior
  for(let f=0;f<hz*5;f++){
    const t=.2+f/hz
    while(q[0]?.at<=t){
      const {z,at,tick}=q.shift();v.z=z
      view.received=at*1000;view.tick=tick
    }
    if(view.received==null)continue
    const anchor=cameraAnchor(track(cars,t,view),me,view)
    if(t>.8&&prior!=null)speeds.push((anchor.z-prior)*hz)
    prior=anchor.z
  }
  return {min:min(...speeds),max:max(...speeds),frozen:speeds.filter(x=>x<.01).length}
}

async function baseline(){
  // Read only the historical movement and camera code, and use the same
  // current simulation, collisions and local clocks for both comparisons.
  const base=new URL('../public/',import.meta.url).href
  async function source(file){
    const src=execFileSync('git',['show','6e6df28c:public/'+file+'.js'],{encoding:'utf8'})
      .replaceAll("from './","from '"+base).replace("from 'three'","from '"+import.meta.resolve('three')+"'")
    return import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
  }
  return {...await source('camera'),...await source('motion')}
}

async function report(){
  const rows=[['build','task','fps','packetsHz','rttMs','jitterMs','gap','metric','value']]
  const builds=[['6e6df28c',await baseline()],['M',current]]
  for(const [build,code] of builds)for(const syncHz of build==='M'?[15,20,30]:[15]){
    for(const hz of [30,60,120])for(const [rtt,jitter,loss] of [[0,0,false],[100,20,false],[305,80,false],[305,80,true]]){
      const settings={hz,syncHz,rtt,jitter,loss}
      function row(task,metric,value,gap=loss?'lost':'none'){
        rows.push([build,task,hz,syncHz,rtt,jitter,gap,metric,round(value*1e6)/1e6])
      }
      for(const turn of [0,1.7]){
        const runs=[1,10,18,30].map(offset=>walkTrial({...settings,turn,offset},code))
        for(const key of ['mean','worst','pull','final','first'])
          row(turn?'running_turn':'sprint',key+'_'+(key==='mean'||key==='worst'?'mps':'m'),mean(runs.map(r=>r[key])))
      }
      const flight=walkTrial({...settings,jump:true},code)
      for(const key of ['takeoffs','landings','apex','firstJump'])row('jump',key,flight[key])
      const run=driveTrial(settings,code)
      for(const key of ['throttle','steer','hand','brake','reverse'])row('driver',key+'_ms',run[key])
      for(const key of ['peak','final','seatError'])row('driver',key+'_m',run[key])
      for(const key of ['misses','collisions','skipped'])row('driver',key,run[key])
      if(rtt===305&&!loss){
        for(const scene of ['wall','car']){
          const r=driveTrial({...settings,scene},code)
          row(scene,'collision_frames',r.collisions)
          row(scene,'max_overlap_m',r.depth)
          row(scene,'final_m',r.final)
          row(scene,'server_damage',r.damage)
        }
        for(const gap of [0,.15,.2]){
          const r=remoteTrial({hz,syncHz,jitter:gap?0:80,gap},code)
          for(const key of ['max','min','frozen'])
            rows.push([build,'remote',hz,syncHz,360,gap?0:80,gap*1000,key,round(r[key]*1e6)/1e6])
        }
      }
    }
  }
  const csv=rows.map(r=>r.join(',')).join('\n')+'\n'
  if(process.argv.includes('--save')){
    const out=new URL('../evidence/review-m/',import.meta.url)
    mkdirSync(out,{recursive:true});writeFileSync(new URL('motion.csv',out),csv)
    console.log(rows.length-1,'samples in evidence/review-m/motion.csv')
  }else process.stdout.write(csv)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await report()
