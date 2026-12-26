// Only imported by the loopback preview bundle in tools/pace.js.
import {garage} from '../public/map.js'

export function stage(w,p){
  if(p.name==='補給驗收'){
    Object.assign(p,{x:31,z:-12.45,yaw:Math.PI})
    w.give(p,2,{ammo:12,reserve:71})
  }
  if(p.name==='維修驗收'){
    const v=w.vehicles.find(v=>v.kind==='apex'&&!v.seats.some(Boolean))
    Object.assign(v,{hp:125,punctures:1,pressure:[.22,1,1,1],broken:1})
    w.board(p,v,0,true)
  }
  if(p.name==='個人車庫')Object.assign(p,{garage:['sport'],completed:2})
  if(p.name==='車行驗收')Object.assign(p,{x:24,z:-75,yaw:Math.PI})
  if(p.name==='展示驗收')Object.assign(p,{x:24,z:garage.door.z-2,yaw:Math.PI})
  if(p.name==='輪盤驗收')for(const k of [1,3,4,5,6,7,8,2])w.give(p,k)
  if(p.name==='倒地驗收'){
    p.protect=0
    setTimeout(()=>w.hurt(p,18,null,0),900)
    setTimeout(()=>w.hurt(p,95,null,0),2200)
  }
  if(p.name.startsWith('試駕')){
    const v=w.craft?.find(v=>'試駕'+v.kind===p.name)
    if(v?.kind==='hoverbike')v.yaw=1.505
    if(v)w.board(p,v,0,true)
  }
}
