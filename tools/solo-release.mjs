// Offline one-person event replay. Compare the same key edges at independent
// input, server and display clocks without opening a socket or a profile.
import {World} from '../sim.js'
import {prediction} from '../public/motion.js'
import {followCamera} from '../public/camera.js'
import {ground} from '../public/map.js'
import {PerspectiveCamera,Vector3} from 'three'
import {pathToFileURL} from 'node:url'
const {min,max,cos,sin,hypot,abs}=Math,step=1000/30
const w=new World(()=>0),player=w.add('p','單人')
w.shops=[];w.npcs=[];w.vehicles=[];w.craft=[]
const seed=structuredClone(player)
const places={
  walk:[0,1],sprint:[0,1],left:[-1,0],right:[1,0],diagonal:[-1,1],
  jump:[0,1],tap:[0,1],reverse:[0,1],wall:[0,-1,16,-9],slope:[0,1,-75,-79]
}
export function trial({kind='sprint',hz=60,rtt=110,jitter=0,phase=7,details=false}={}){
  const [x,z,a=192,b=-220]=places[kind]
  const start=400+phase,stop=start+(kind==='tap'?21:kind==='walk'?1015:1089)
  const sign=kind==='reverse'?-1:1,unit=hypot(x,z)
  const p=structuredClone(seed)
  Object.assign(p,{x:a,z:b,y:ground(a,b),yaw:0,ack:0,protect:0,action:'idle'})
  w.time=0;w.players.set(p.id,p);w.actors=[p];w.mobile=[];w.events=[]
  const cmd=t=>{
    const on=t>=start&&t<stop,d=on?(kind==='reverse'&&t>=start+527?-1:1):0
    return {type:'input',x:x*d,z:z*d,sprint:kind==='sprint'||kind==='jump'||kind==='wall',jump:kind==='jump'&&t>=start+520&&t<start+578,yaw:0}
  }
  const frame=1000/hz,slots=[start,stop]
  if(kind==='reverse')slots.push(start+527)
  if(kind==='jump')slots.push(start+520,start+578)
  for(let i=0;i<96;i++)slots.push(i*step+3)
  slots.sort((a,b)=>a-b)
  const from=[],to=[],pos={},m=prediction(pos),camera=new PerspectiveCamera(60,1.6,.035,330)
  const follow=followCamera(camera),view={yaw:0,pitch:-.09,aim:false}
  const state={vehicles:new Map(),craft:new Map(),players:new Map(),npcs:[]}
  let me={...p},tick=0,prior=-1e6,pull=0,overshoot=0,settled=0,drift=0,root,screen,peak,frameAt=0
  const project=()=>new Vector3(a+5,1,b+38).project(camera).x*640
  const log=details?{ticks:[],frames:[],edges:[]}:null
  m.receive(me,state,0,true,0)
  function displacement(r){return sign*((r.x-a)*x+(r.z-b)*z)/unit}
  for(let f=1;f*frame<stop+1600;f++){
    const now=f*frame
    while(slots[0]<=now+1e-7){
      const t=slots.shift(),c=m.send(cmd(t),t)
      const due=max(from.at(-1)?.due??0,t+max(0,rtt/2+jitter*sin(t*.014)))
      from.push({due,c})
      log?.edges.push([t,due,c.seq,c.x,c.z])
    }
    while((tick+1)*step<=now+1e-7){
      const t=++tick*step
      while(from[0]?.due<=t){
        const {c}=from.shift()
        w.input(p.id,c);p.ack=c.seq
      }
      w.time=t/1000;w.playerStep(p,step/1000)
      const due=max(to.at(-1)?.due??0,t+max(0,rtt/2+jitter*cos(t*.021)))
      const next={...p,x:Math.round(p.x*1e3)/1e3,z:Math.round(p.z*1e3)/1e3}
      to.push({due,next,tick})
      log?.ticks.push([t,tick,p.ack,p.x,p.z,p.speed,due,p.walkTime])
    }
    while(to[0]?.due<=now+1e-7){
      const q=to.shift();me=q.next
      state.players.set(p.id,me);m.receive(me,state,q.due,false,q.tick)
    }
    const c=cmd(now)
    const prev=displacement(pos)
    m.frame(1/hz,c,me,state,now)
    const d=displacement(pos)
    if(details||now>=stop){
      follow(pos,me,view,state.vehicles,1/hz,state.craft)
      camera.updateMatrixWorld()
    }
    log?.frames.push([now,me.ack,pos.x,pos.y,pos.z,pos.speed,d-prev,camera.position.x,camera.position.y,camera.position.z,project()])
    if(now>=stop){
      if(now>=stop+68){root??=d;screen??=project()}
      prior=max(prior,d)
      pull=max(pull,prior-d)
      if(screen!=null)drift=max(drift,abs(project()-screen))
      if(root!=null)overshoot=max(overshoot,d-root)
      if(abs(d-prev)>.0005)frameAt=now
      if(!peak&&pull>.005)peak=now
    }
  }
  settled=max(0,frameAt-stop)
  return {kind,hz,rtt,jitter,phase,pull,overshoot,settled,drift,end:displacement(p),error:hypot(p.x-pos.x,p.z-pos.z),log}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const all=[],summary={}
  for(const kind in places){
    const group=[]
    for(const hz of [24,60,120])for(const [rtt,jitter] of [[10,0],[105,0],[132,14],[210,34]])for(const phase of [3,16,29]){
      const v=trial({kind,hz,rtt,jitter,phase,details:hz===60&&phase===16&&rtt===132})
      group.push(v);all.push(v)
    }
    const worst=k=>max(...group.map(r=>r[k]))
    summary[kind]=[worst('pull'),worst('overshoot'),worst('drift'),worst('settled'),worst('error')]
  }
  console.log(JSON.stringify({fields:['pullM','forwardM','screenXpx','settledMs','finalErrorM'],summary,all}))
}
