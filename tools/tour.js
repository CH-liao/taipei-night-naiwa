// Offline inspection of real render assets. Park each model on the same stretch of road.
import {drivingScenes} from './drive.js'
import {flightScenes} from './flight-film.js'
import {throwScenes} from './throw-film.js'
import {World} from '../sim.js'
import {startAudio,spatial} from '../public/sfx.js'
import {venues} from '../public/map.js'
import {createView} from '../public/view.js'
import {vehicleStats} from '../public/rules.js'
import {unpack} from '../public/sync.js'
const canvas=document.querySelector('canvas'),text=document.querySelector('output')
if(location.search==='?flight'){
  const lock=document.createElement('span')
  lock.id='lockOn'
  lock.hidden=true
  document.body.append(lock)
}
const view=createView(canvas,{quality:'mid',steady:true,recordSize:[1440,810]})
const world=new World(),p=world.add('p1','試駕')
const state=unpack({...world.snapshot(),full:true},{})
const places={
  hall:[[24,2.2,-63.7],[24,1.34,-76.8]],shopfront:[[25,2.4,-50.8],[24,2.3,-68]],
  inspect:[[21,1.45,-70.5],[16,.81,-73.5]],
  runway:[[32,9,131],[-54,4,146]],pier:[[-102,2.8,-2],[-112,1,-10]],
  ximen:[[8.6,3.1,-2.5],[20,2.7,-12.7]],market:[[19.5,2.06,1.45],[24.3,3.5,12.3]],
  shop:[[14,1.56,-11.68],[16.55,1.14,-15.6]],arms:[[33.4,1.65,-11.7],[30.6,1.16,-15.2]],
  wharf:[[-40,1.84,46],[-20,2.65,35]],west:[[-45,1.7,3],[-48,4,-33]],
  xinyi:[[62,1.72,-12],[58,5.9,-31]],avenue:[[45,1.65,4],[48,4,-17]],
  bridge:[[-75,7.4,29],[-78,8,-27]],river:[[-105.2,2.03,2.6],[-129,5.6,-22]],
  skyline:[[0,9,-38],[4,29,-116]],tea:[[-39.1,1.66,-64.6],[-30.5,1.86,-64.5]]
}
const video=new URL(location.href).searchParams.has('video')
async function save(name,blob){
  const r=await fetch('/'+name,{method:'POST',headers:{'x-capture':document.querySelector('script').dataset.key},body:blob})
  if(!r.ok)throw Error(name)
}
const next=()=>new Promise(r=>requestAnimationFrame(r))
async function take(name,from,at){
  const photo={from,at}
  view.render(performance.now()/1000,1/60,state,p,{pos:p,yaw:p.yaw,pitch:-.09,photo})
  await save(name+'.jpg',await new Promise(r=>canvas.toBlob(r,'image/jpeg',.95)))
  text.value=name
  await next()
}
async function districtWalk(){
  const listener={x:0,y:0,z:0}
  const levels=['muted,left,right,covered']
  for(const mute of [false,true]){
    const ctx=new OfflineAudioContext(2,48000*3,48000)
    startAudio({mute,volume:65},ctx)
    spatial('pistol',1,listener,0,{x:3,y:0,z:0},0)
    spatial('pistol',1,listener,0,{x:-3,y:0,z:0},1)
    spatial('pistol',1,{x:16,y:0,z:-13},0,{x:22,y:0,z:-13},2)
    const rendered=await ctx.startRendering()
    for(let i=0;i<2;i++){
      const data=rendered.getChannelData(i)
      const rms=[0,1,2].map(k=>Math.sqrt(data.subarray(k*48000,(k+1)*48000).reduce((sum,v)=>sum+v*v,0)/48000))
      if(mute?rms.some(Boolean):rms[i]<rms[1-i]*2||rms[2]>rms[i]*.6)throw Error('stereo mix '+i)
      levels.push([+mute,...rms].join(','))
    }
  }
  await save('stereo.csv',levels.join('\n'))
  const shots=[
    ['canopy',[24,1.95,11.8],[24,2,18],7],['shelter',[-9.1,1.8,-20],[-10,1.94,-24],14],
    ['signal',[6.85,1.9,0],[6.85,2.8,10],18.2],['balcony',[24,1.85,-4.2],[24,3.5,10],54],
    ['cross',[4,2.4,3],[-1,2,-12],2],['market',[23.5,1.35,6.3],[25.5,1.03,10.2],5],
    ['street',[12,2.1,-2.3],[30,2.4,-10.6],12],['rain',[46,2.1,6],[48,5.2,-21],62],
    ['light',[-100,4,220],[-117,3,278],320],['wide',[210,20,51],[190,5,-115],428],
    ...venues.map(v=>[v.id,[v.x+3,2.2,v.z+5],[v.x-2,1.5,v.z-2],450])
  ]
  const rows=['name,time,traffic,people']
  for(const [name,from,at,clock] of shots){
    for(let i=0;i<15;i++)world.step(1/30)
    const snap=world.snapshot()
    unpack({...snap,full:true},state)
    for(let f=0;f<3;f++){
      view.render(performance.now()/1000,1/60,state,p,{pos:p,yaw:p.yaw,pitch:0,tick:clock*30,photo:{from,at}})
      if(f<2)await next()
    }
    rows.push([name,clock,state.vehicles.size,state.npcs.size].join(','))
    const jpg=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.95))
    if(jpg.size<19000)throw Error('Empty render '+name)
    await save(name+'.jpg',jpg);await next()
  }
  await save('scenes.csv',rows.join('\n'))
  text.value='完成 '+shots.length+' 個城市視角與雙聲道測試'
}
async function run(){
  if(location.search==='?city')return districtWalk()
  if(location.search==='?drive')return drivingScenes(view,canvas,save,next,text)
  if(location.search==='?flight')return flightScenes(view,canvas,save,next,text)
  if(location.search==='?throw')return throwScenes(view,canvas,save,next,text)
  for(const [name,[from,at]] of Object.entries(places))await take(name,from,at)
  for(const v of state.craft.values()){
    const offset={heli:[6.7,2.95,6.1],boat:[5.52,2.65,4.69],jet:[7.5,3.6,-6.7],hoverbike:[2.8,1.72,2.3]}[v.kind]
    const at=[v.x,v.y+(v.kind==='heli'?1.39:v.kind==='hoverbike'?.61:1.08),v.z]
    const front=v.kind==='boat'?[v.x-5.9,v.y+2.42,v.z+4.7]:offset.map((d,i)=>[v.x,v.y,v.z][i]+d)
    await take(v.kind,front,at)
    await take(v.kind+'-rear',[v.x-offset[0],v.y+offset[1],v.z-offset[2]],at)
  }
  const cars=[...state.vehicles.values()]
  state.vehicles.clear()
  for(const [id,n] of state.npcs)if(n.vehicle)state.npcs.delete(id)
  const chunks=[]
  const movie=video&&new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm',videoBitsPerSecond:7000000})
  if(movie)movie.ondataavailable=e=>chunks.push(e.data)
  for(const filming of video?[false,true]:[false])for(const kind of Object.keys(vehicleStats)){
    if(filming&&!vehicleStats[kind].performance)continue
    const v=cars.find(v=>v.kind===kind)??{id:'v100',kind}
    Object.assign(v,{x:1.5,z:-17,y:0,yaw:0,seats:[null,null],speed:0,roll:0,hp:vehicleStats[kind].hp})
    state.vehicles.clear()
    state.vehicles.set(v.id,v)
    const at=[v.x,kind==='suv'?.89:.74,v.z]
    if(!filming){
      await take(kind,[v.x+3.25,1.36,v.z+3.54],at)
      await take(kind+'-rear',[v.x-3.15,1.29,v.z-3.5],at)
    }else{
      const start=await next()
      for(let ms=start;ms-start<2400;ms=await next()){
        const a=.64+(ms-start)*.00086
        const from=[v.x+4.7*Math.sin(a),1.16+.54*Math.sin(a),v.z+4.7*Math.cos(a)]
        view.render(ms/1000,1/60,state,p,{pos:p,yaw:0,pitch:0,photo:{from,at}})
        if(movie.state==='inactive')movie.start()
      }
    }
  }
  if(movie){
    const stop=new Promise(r=>movie.onstop=r)
    movie.stop();await stop
    await save('tour.webm',new Blob(chunks,{type:'video/webm'}))
  }
  text.value='完成 '+Object.keys(places).length+' 處場景與 '+Object.keys(vehicleStats).length+' 款車與 '+state.craft.size+' 款水空載具'
}
run().catch(e=>{text.value='驗收失敗 '+e;console.error(e)})
