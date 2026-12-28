// Deterministic single-client replay. No clock, socket, browser or save data.
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const step=1000/30
export async function audit(dir,save){
  const from=file=>import(pathToFileURL(resolve(dir,file)))
  const {World}=await from('sim.js'),{prediction}=await from('public/motion.js')
  const {sendAt,wireNumber}=await from('public/sync.js')
  const traces=[],summaries=[]
  for(const hz of [15,24,30,60,90,120])for(const latency of [0,100,305])for(const burst of [false,true]){
    const w=new World(),p=w.add('runner','單人'),pos={},m=prediction(pos)
    Object.assign(p,{x:192,y:0,z:-220,weapon:3,protect:0})
    w.vehicles=[];w.npcs=[];w.actors=[p];w.craft=[];w.shops=[]
    const state={players:[p],npcs:[],vehicles:[],craft:[],poles:[]}
    const up=[],down=[],cmd=t=>({yaw:0,x:Math.sin(t*.0017),z:Math.cos(t*.0017),sprint:true,
      jump:t>=500&&t<900||t>=1850&&t<2240,fire:t>=570&&t<860})
    const delay=(list,t,k)=>Math.max(t,(list.at(-1)?.at||0)+.01,t+latency*(.5+.21*Math.sin(t/193+k)))
    let inputAt=0,tick=0,now=0,prior=0,me={...p},peak=0,high=0,vy=0,first,ups=0,lands=0,maxStep=0,correction=0,reverse=0
    m.receive(me,state,0,true,0)
    while(now<3600){
      prior=now
      now+=burst&&now>=700&&now<700+1000/hz?142:1000/hz
      const dt=Math.min(.085,(now-prior)/1000)
      while(inputAt<=now+.00001){
        const c=m.send(cmd(inputAt),inputAt)
        up.push({at:delay(up,inputAt,0),c})
        inputAt+=step
      }
      while((tick+1)*step<=now+.00001){
        const t=++tick*step
        while(up[0]?.at<=t+.0001){
          const {c}=up.shift()
          w.input(p.id,c)
          p.ack=c.seq
        }
        w.time=t/1000
        w.playerStep(p,step/1000)
        if(sendAt(tick,15)&&!(burst&&t>535&&t<690)){
          down.push({at:delay(down,t,2),tick,p:JSON.parse(JSON.stringify(w.snapshot().players[0],wireNumber))})
        }
      }
      const was=pos.airborne,y=pos.y,x=pos.x,z=pos.z,velocity=pos.vy
      while(down[0]?.at<=now+.00001){
        const a=down.shift()
        state.players=[me=a.p]
        m.receive(me,state,a.at,false,a.tick)
      }
      m.frame(dt,cmd(now),me,state,now)
      if(pos.airborne&&!was){first??=now-500;ups++}
      if(!pos.airborne&&was)lands++
      const dy=pos.y-y
      if(velocity<-.4&&dy>0)reverse++
      const initial=velocity+9.5/30,riseT=Math.max(0,Math.min(dt,initial/19)),fall=dt-riseT
      const expected=Math.max(0,y+riseT*(initial-9.5*riseT)+fall*(Math.min(0,initial)-12.16*fall))
      const change=was?Math.abs(pos.y-expected):0
      correction=Math.max(correction,change)
      peak=Math.max(peak,Math.abs(dy))
      maxStep=Math.max(maxStep,Math.hypot(pos.x-x,pos.z-z))
      high=Math.max(high,pos.y);vy=Math.max(vy,pos.vy)
      if(save)traces.push([hz,latency,Number(burst),now,pos.x,pos.y,pos.z,pos.vy,Number(pos.airborne),me.ack,me.stamina,me.action,change].join(','))
    }
    summaries.push({hz,latency,burst,ups,lands,first,peak,high,vy,maxStep,correction,reverse})
  }
  if(save){
    mkdirSync('evidence/jump',{recursive:true})
    writeFileSync('evidence/jump/'+save+'.csv','fps,rtt,burst,ms,x,y,z,vy,air,ack,stamina,action,verticalResidual\n'+traces.join('\n')+'\n')
    writeFileSync('evidence/jump/'+save+'.json',JSON.stringify(summaries,null,2)+'\n')
  }
  return summaries
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const runs=await audit(process.argv[2]||'.',process.argv[3]||'after')
  console.log(runs.filter(r=>r.ups!==2||r.lands!==2||r.reverse).length,'unexpected transitions or reversal')
  console.log(runs.sort((a,b)=>b.correction-a.correction).slice(0,2))
}
