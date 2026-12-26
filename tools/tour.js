// Offline inspection of real render assets. Park each model on the same stretch of road.
import {drivingScenes} from './drive.js'
import {flightScenes} from './flight-film.js'
import {throwScenes} from './throw-film.js'
import {World} from '../sim.js'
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
async function run(){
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
