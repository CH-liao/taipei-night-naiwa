// Deterministic, unloaded test bench. Distances in metres. No server, terrain or profile.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {performance} from 'node:perf_hooks'
import {writeFileSync} from 'node:fs'
const dir=process.argv[2]||'.', file=process.argv[3]
const local=path=>pathToFileURL(resolve(dir,'public',path)).href
const rules=await import(local('rules.js'))
const {drive,resetDrive}=await import(local('driving.js'))
const {makeCar}=await import(local('cars.js'))
const stats=rules.roadSpecs??rules.vehicleStats
const round=n=>Math.round(n*1000)/1000
const h=1/120
function trial(kind){
 const s=stats[kind],v={kind,yaw:0,hp:s.hp,x:0,y:0,z:0,seats:['test'],ignition:true}
 resetDrive(v)
 const times=[null,null,null],targets=[50,100,200]
 let top=0
 for(let i=1;i<=3600;i++){
   drive(v,{z:1},h)
   const k=v.speed*3.6
   top=Math.max(top,k)
   for(let j=0;j<3;j++)if(k>=targets[j]&&times[j]==null)times[j]=round(i*h)
 }
 function stop(surface){
   resetDrive(v);v.surface=surface;v.speed=100/3.6;let d=0
   for(let i=0;i<1800&&v.speed>0;i++){
     const old=v.speed;drive(v,{z:-1},h)
     d+=h*(old+Math.max(0,v.speed))/2
   }
   return top>=100&&v.speed<=.01?round(d):null
 }
 const dry=stop('asphalt'),wet=stop('wet')
 resetDrive(v);v.yaw=0;v.speed=Math.min(18,top/3.6);v.surface='asphalt'
 let maxSlip=0
 for(let i=0;i<240;i++){drive(v,{z:.55,x:i<72?-.8:i<126?.65:0,brake:i<35},h);maxSlip=Math.max(maxSlip,v.slip)}
 return {kind,t50:times[0],t100:times[1],t200:times[2],kmh:round(top),dry,wet,maxSlip:round(maxSlip),exitYaw:round(v.yaw)}
}
function model(kind){
 const t=performance.now(),group=makeCar(kind,0),buildMs=performance.now()-t
 const s=stats[kind]??(rules.craftSpecs??rules.craftStats)[kind]
 const v={kind,x:0,y:0,z:0,hp:s.hp,yaw:0,speed:10,steer:.4,spin:0,seats:[],grounded:true}
 for(let i=0;i<60;i++)group.userData.update(v,i/60,1/60,4)
 let triangles=0,meshes=0
 group.traverseVisible(m=>{if(!m.isMesh)return
 const g=m.geometry
 triangles+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)*(m.count??1)/3;meshes++})
 group.userData.dispose?.()
 return {kind,buildMs:round(buildMs),triangles:Math.round(triangles),meshes}
}
const runs=Array.from({length:3},()=>{
 const t=performance.now(),handling=Object.keys(stats).map(trial),ms=round(performance.now()-t)
 const models=Object.keys({...stats,...(rules.craftSpecs??rules.craftStats)}).map(model)
 return {ms,handling,models}
})
console.table(runs[0].handling)
if(file)writeFileSync(file,JSON.stringify({node:process.version,runs},null,2)+'\n')
