// Render controlled scenarios in the local simulation. The intersection is closed to traffic for the drift.
import {World} from '../sim.js'
import {unpack} from '../public/sync.js'
import {track,checkSounds} from './mix.js'
import {sound,ambience} from '../public/sfx.js'

export async function drivingScenes(view,canvas,save,next,text){
  await checkSounds(save)
  const audio=track(9),data=['scene,step,x,z,speed,lateral,slip,roll,broken,poles']
  let frame=0
  for(const scene of ['drift','pole','glass']){
    const world=new World(),p=world.add('p1','測試')
    const glass=scene==='glass',drift=scene==='drift'
    const v=world.vehicles.find(v=>v.kind===(glass?'sedan':'apex'))
    if(drift){
      world.npcs=world.npcs.filter(n=>!n.vehicle)
      world.vehicles=[v]
    }
    if(glass){
      world.act(p.id,'equip',2)
      Object.assign(p,{x:19.92,z:-8.5,yaw:0,pitch:0})
    }else{
      Object.assign(v,{x:drift?-.6:-6.22,z:drift?-46.7:1,yaw:0,speed:drift?19:15})
      world.board(p,v,0,true)
    }
    text.value=scene
    let peak=0,struck=false
    for(let i=0;i<(drift?104:glass?60:78);i++){
      const input=glass?{yaw:0,pitch:0,fire:i===23,aim:true}:drift?
        {z:i<20||i>42?1:0,x:i<17?0:i<39?-1:i<53?1:0,brake:i>=24&&i<35}:
        {z:i<41?0:-1,brake:i>53}
      world.input(p.id,input)
      world.step(1/30)
      const snap=world.snapshot()
      const state=unpack({...snap,full:true},{})
      const photo=glass?{from:[21.26,1.65,-8.29],at:[19.98,1.2,-5.87]}:
        drift?{from:[v.x+4.8,3.06,v.z-4.5],at:[v.x,1,v.z]}:
        {from:[2.75,2.7,13.6],at:[-6.2,1.65,Math.min(17,8+i*.204)]}
      peak=Math.max(peak,v.slip)
      data.push([scene,i,v.x,v.z,v.speed,v.lateral,v.slip,v.roll,v.broken,state.poles.size].join(','))
      await next()
      const t=frame++/30
      ambience(glass?null:v,t,input.brake,0,t)
      for(const e of snap.events){
        if(e.type==='pole'&&e.id===v.id){struck=true;sound('pole',1,t)}
        if(e.type==='glass'||e.type==='shot'){
          view.effect(e,p)
          sound(e.type==='glass'?'glass':'pistol',.64,t)
        }
      }
      view.render(t,1/30,state,p,{pos:p,yaw:p.yaw,pitch:0,photo,audioTime:t})
      // Record every simulation tick once, regardless of encoder speed or rAF throttling.
      const image=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.95))
      await save('d'+String(frame).padStart(3,'0')+'.jpg',image)
      if((glass?[17,25,43]:drift?[26,44,66]:[17,33,65]).includes(i))await save(scene+i+'.jpg',image)
    }
    if(v.roll||(glass?v.broken!==192:drift?peak<.7||v.slip>.2:!struck))throw Error(scene)
    view.render(frame/30,1/30,{},null,{})
  }
  if(frame!==242)throw Error('Missing frames')
  await save('drive.pcm',await audio())
  await save('drive.csv',data.join('\n'))
  text.value='完成甩尾、電桿與車窗驗收'
}
