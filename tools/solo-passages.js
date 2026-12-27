// One driver, no reset inside each passage. Running just the player's
// authoritative car step isolates static height changes from traffic.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const moduleAt=file=>import(pathToFileURL(resolve(process.argv[2]||'.',file)))
const {World}=await moduleAt('sim.js')
const {ground}=await moduleAt('public/map.js')
const {roadSpecs}=await moduleAt('public/rules.js')
const {stepSeconds:dt}=await moduleAt('public/sync.js')
const {blockedByWall}=await moduleAt('public/driving.js')
const passages=[
  ['viaduct',-75,-99,0,198,14],
  ['bridge',-348,432,Math.PI/2,356,27],
  ['tunnel',96,-382,Math.PI,196,19],
  ['basement',720,-198,0,44,-4],
  ['express',-448,-767,0,1532,55],
  ['narrow',-74.8,66,Math.PI,129,9]
]
const {sin,cos,min,max,abs,hypot}=Math
function run(kind,[name,x,z,yaw,length,speed]){
  const w=new World(),p=w.add('local','試車'),v=w.act(p.id,'callCraft',kind)
  w.vehicles=[v];w.craft=[];w.actors=[p];w.npcs=[]
  const y=ground(x,z,100)
  Object.assign(v,{x,y,z,yaw,speed:0,lateral:0,park:false})
  w.board(p,v,0,true)
  let advanced=0,bottom=y,top=y,roll=false,impact=0,step=0,overlap=0,stuck=0,peak=0
  const limit=min(1.75*length/min(abs(speed),roadSpecs[kind].speed)+10,200)
  for(let t=0;t<limit&&advanced<length;t+=dt){
    const old={x:v.x,y:v.y,z:v.z}
    const pedal=abs(v.speed)<abs(speed)?Math.sign(speed):0
    w.input(p.id,{yaw,z:pedal,sprint:name==='express'})
    w.events.length=0
    w.time+=dt
    w.carStep(v,dt)
    advanced=((v.x-x)*sin(yaw)+(v.z-z)*cos(yaw))*Math.sign(speed)
    bottom=min(bottom,v.y);top=max(top,v.y)
    peak=max(peak,abs(v.speed))
    if(v.roll)roll=true
    if(w.events.some(e=>e.type==='crash'))impact++
    if(blockedByWall(v,roadSpecs[kind]))overlap++
    step=max(step,hypot(old.x-v.x,old.y-v.y,old.z-v.z))
    stuck=abs(v.speed)<.25?stuck+1:0
    if(stuck>30||v.sinking||roll||p.vehicle!==v.id)break
  }
  return {kind,name,completed:advanced>=length,advanced,bottom,top,roll,impact,overlap,step,peak,end:[v.x,v.y,v.z]}
}
const result=Object.keys(roadSpecs).flatMap(k=>passages.map(r=>run(k,r)))
console.log(JSON.stringify(result,(_,x)=>typeof x==='number'?+x.toFixed(4):x,2))
