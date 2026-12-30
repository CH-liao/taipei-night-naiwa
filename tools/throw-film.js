// Two local rehearsal takes from the public spawn. Only the observer position
// and camera are staged. Input, inventory, rebounds and damage use the live World.
import {World} from '../sim.js'
import {throwCount,throwPreview,weapons} from '../public/rules.js'
import {unpack,stepSeconds as dt} from '../public/sync.js'
import {shotCue,ordnanceCue} from '../public/feedback.js'
import {sound} from '../public/sfx.js'
import {track,checkSounds} from './mix.js'

const frames=180,types=[7,8]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
function camera(i,g,k){
  const sign=k===7?1:-1
  if(i<52)return {from:[14.08,1.53,-7.18-i*.017],at:[16,1.19,-8.015]}
  if(i<97)return {from:[16-sign*1.41,1.896,-10.42],at:[16,1.633,-5.47]}
  if(i<110)return {from:[g.x-2.11,g.y+.99,g.z-2.36],at:[g.x+.15,g.y-.16,g.z+.42]}
  return {from:[12.45+.009*(i-110),2.14-.005*(i-110),5.41],at:[16.3,.764,k===7?8.8:5.3]}
}

export function* throwFrames(){
  let frame=0
  for(const k of types){
    const w=new World(),p=w.add('p1','投擲測試'),q=w.add('p2','試驗目標')
    Object.assign(q,{x:17.25,z:k===7?8.8:5.3,protect:0})
    w.act(p.id,'equip',k)
    const initial=throwCount(p)
    if(p.weapon!==k||initial!==30)throw Error('Missing starter throwable '+k)
    let prediction,canceled=false,maxError=0
    const history=[]
    for(let i=0;i<frames;i++){
      const input={yaw:0,pitch:-.7,aim:i>=7&&i<36||i>=52&&i<=89,fire:i===89}
      w.input(p.id,input)
      w.step(dt)
      const snap=w.snapshot(),state=unpack({...snap,full:true},{})
      const events=snap.events.filter(e=>e.id===p.id||e.by===p.id)
      history.push(...events)
      const g=snap.projectiles.find(a=>a.by===p.id&&a.weapon===k)
      if(p.action==='cancel'&&throwCount(p)===initial)canceled=true
      if(i===88)prediction=throwPreview(p,state,input)
      const blast=events.find(e=>e.type==='boom')
      const expected=prediction?.points[Math.min(i-88,prediction.points.length-1)]
      if(g||blast)maxError=Math.max(maxError,distance(g??blast,expected))
      yield {i,k,frame:++frame,t:(frame-1)*dt,p,q,state,input,events,g,prediction,maxError,
        photo:camera(i,g,k)}
    }
    if(!canceled||throwCount(p)!==initial-1||maxError>1e-4||q.hp!==0)throw Error('Invalid throw '+k+' '+maxError)
    for(const type of ['shot','boom','hit','kill']){
      if(history.filter(e=>e.type===type).length!==1)throw Error('Missing '+type+' '+k)
    }
    if(!history.some(e=>e.type==='bounce'))throw Error('Missing bounce '+k)
  }
}

export async function throwScenes(view,canvas,save,next,text){
  text.value='檢查投擲與靜音'
  await checkSounds((name,value)=>save('throw-'+name,value),true)
  const audio=track(frames*types.length*dt)
  const data=['frame,weapon,tick,time,action,primed,charge,count,x,y,z,fuse,bounces,endX,endY,endZ,maxError,hp,events,damage']
  for(const f of throwFrames()){
    const {i,k,frame,t,p,q,state,input,events,g,prediction,maxError,photo}=f
    text.value=weapons[k].name+' '+(i+1)+' / '+frames
    await next()
    for(const e of events){
      if(e.type==='shot'||e.type==='bounce'||e.type==='boom'){
        view.effect(e,p)
        const cue=e.type==='shot'?shotCue(e).sound:ordnanceCue(e)
        const gain=Math.max(0,1-distance(p,e)/42)
        sound(cue,gain*(e.type==='bounce'?.57:1),t)
      }
    }
    view.render(t,dt,state,p,{...input,pos:p,photo,audioTime:t})
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95))
    if(!image)throw Error('Missing image '+frame)
    await save('t'+String(frame).padStart(3,'0')+'.jpg',image)
    const hit=events.find(e=>e.type==='hit'&&e.id===q.id),end=prediction?.end
    const point=g??events.find(e=>e.type==='boom')
    data.push([frame,k,i,t,p.action,p.primed,p.charge,throwCount(p),point?.x,point?.y,point?.z,g?.fuse,
      g?.bounces,end?.x,end?.y,end?.z,maxError,q.hp,events.map(e=>e.type).join('|'),hit?.damage].join(','))
    if(i===frames-1)view.render(t+dt,dt,{},null,{})
  }
  await save('throw.pcm',await audio())
  await save('throw.csv',data.join('\n'))
  text.value='完成震爆球及手榴彈預覽、取消、投擲、反彈與命中，共 '+(data.length-1)+' 幀'
}
