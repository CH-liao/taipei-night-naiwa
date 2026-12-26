// Browser benchmark only. The real city and renderer receive deterministic 15 Hz seat snapshots.
import {createView} from '../public/view.js'
import {groups} from '../public/sync.js'
import {seatPose} from '../public/rules.js'
const scene=createView(document.querySelector('#world'),{quality:'mid',steady:true})
const state=Object.fromEntries(groups.map(k=>[k,new Map()]))
const car={id:'v0',kind:'sedan',hp:280,x:0,y:0,z:35,yaw:Math.PI,speed:15,seats:['p1','p2']}
state.vehicles.set(car.id,car)
const people=car.seats.map((id,seat)=>({id,seat,vehicle:car.id,kind:car.kind,hp:100,weapon:0,action:'drive',pitch:0,hit:0,age:0,name:id}))
for(const p of people)state.players.set(p.id,p)
document.querySelector('#menu').hidden=true
const out=document.createElement('pre')
out.style.cssText='position:fixed;left:3%;top:3%;background:#0b1129;padding:12px;white-space:pre-wrap'
document.body.append(out)
let seat=0,start,last,previous
const rows=[[],[],[],[]]
const view={pitch:-.09,yaw:Math.PI,record(cam,body){
  if(previous&&phase>.55&&phase<4&&dt>0){
    const dx=cam.x-previous.cx,dz=cam.z-previous.cz
    rows[seat*2+Number(phase>=2.6)].push({dt:dt*1000,step:Math.hypot(dx,dz),
      mismatch:Math.hypot(dx-body.x+previous.bx,dz-body.z+previous.bz)})
  }
  previous={cx:cam.x,cz:cam.z,bx:body.x,bz:body.z}
}}
let phase,dt
function frame(ms){
  start??=ms
  phase=(ms-start)/1000
  dt=(ms-(last??ms))/1000
  last=ms
  const tick=2*Math.floor(phase*15)
  if(view.tick!==tick){
    const t=tick/30,turn=Math.max(0,t-2.6)
    Object.assign(car,{x:3*turn*turn,z:35-15*t,yaw:Math.PI-Math.atan(.4*turn)})
    for(const p of people)Object.assign(p,seatPose(car,p.seat),{age:t})
    Object.assign(view,{pos:people[seat],received:ms,tick})
  }
  scene.render(ms/1000,dt,state,people[seat],view)
  if(phase<4)return requestAnimationFrame(frame)
  if(!seat){seat=1;start=previous=undefined;return requestAnimationFrame(frame)}
  const pct=(data,k)=>data.map(r=>r[k]).sort((a,b)=>a-b)[Math.floor(data.length*.95)].toFixed(4)
  out.textContent=['座位,路段,幀數,幀時間p95ms,鏡頭停止幀,單幀位移p95m,鏡頭與座位位移差p95m',...rows.map((r,i)=>
    [i<2?'駕駛':'乘客',i%2?'轉彎':'直行',r.length,pct(r,'dt'),r.filter(x=>x.step<.00001).length,pct(r,'step'),pct(r,'mismatch')].join(','))].join('\n')
}
requestAnimationFrame(frame)
