// Recreate the approach to the guardrail next to the flyover from the
// measured taxi pose. Use the same 30 Hz server and rounded packets when
// comparing client builds. No player profile, socket or wall clock required.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {drivingStage} from './motion-replay.js'
import {driverPrediction} from '../public/driver-prediction.js'
import {blockedByWall,velocity} from '../public/driving.js'
import {vehicleStats} from '../public/rules.js'
import {sendAt,wireNumber} from '../public/sync.js'

const {sin,hypot,max,round,ceil}=Math
const control=t=>({z:t<.9?.7:t<2?-.7:0,x:.18*sin(14.1+t),brake:t>=2})
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const quantile=(values,f)=>values.sort((a,b)=>a-b)[ceil(values.length*f)-1]

export function railTrial({hz=60,syncHz=30,delay=0,loss=false}={},make=driverPrediction){
  const {w,v,p}=drivingStage('run','taxi')
  Object.assign(v,{x:-64.346,y:0,z:69.345,yaw:-.698,speed:10.831,steer:-.18,spin:-.181,lateral:-.168,hp:290,power:7.65})
  const forecast=make(),pending=[],errors=[]
  const sample=()=>JSON.parse(JSON.stringify(w.snapshot().vehicles[0],wireNumber))
  const packet=sample(),me={id:p.id,vehicle:v.id,seat:0,hp:100,ack:0}
  forecast.receive(me,0,0,true,[packet],new Map())
  let current={...packet},peakStep=0,peakResidual=0,worstReverse=0,contacts=0,swaps=0,skipped=0
  let tick=0
  for(let f=1;f<=hz*4;f++){
    const time=f/hz
    while((tick+1)/30<=time+1e-7){
      const input=control(tick/30)
      forecast.send({...input,seq:tick+1},tick*1000/30)
      w.input(p.id,input)
      w.time=++tick/30
      w.carStep(v,1/30)
      if(!sendAt(tick,syncHz))continue
      if(loss&&((tick>=9&&tick<=11)||(tick>=27&&tick<=29))){skipped++;continue}
      pending.push({tick,at:tick/30+delay,body:sample()})
    }
    while(pending[0]?.at<=time+1e-7){
      const msg=pending.shift()
      me.ack=msg.tick
      errors.push(distance(current,msg.body))
      forecast.receive(me,msg.at*1000,msg.tick,false,[msg.body],new Map())
    }
    const prior={...current},a=velocity(prior)
    const next=forecast.frame(1/hz,control(time-1/hz),me,time*1000)
    if(next!==current&&f>1)swaps++
    current=next
    const b=velocity(next),x=next.x-prior.x,z=next.z-prior.z
    peakStep=max(peakStep,hypot(x,z))
    peakResidual=max(peakResidual,hypot(x-(a.x+b.x)/2/hz,z-(a.z+b.z)/2/hz))
    if(Math.abs(prior.speed)>.5)worstReverse=max(worstReverse,-(x*a.x+z*a.z)/hypot(a.x,a.z))
    if(blockedByWall(next,vehicleStats.taxi))contacts++
  }
  return {hz,syncHz,delay,skipped,damage:290-v.hp,peakGap:max(...errors),p95:quantile(errors,.95),
    over1m:errors.filter(d=>d>1).length,peakStep,peakResidual,worstReverse,swaps,contacts,final:distance(current,v)}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const implementations=[['current',driverPrediction]]
  if(process.argv[2]){
    const old=await import(pathToFileURL(resolve(process.argv[2],'public/driver-prediction.js')))
    implementations.unshift(['reference',old.driverPrediction])
  }
  for(const [version,make] of implementations)for(const syncHz of [15,20,30])for(const hz of [30,60,120]){
    for(const loss of [false,true]){
      const data=railTrial({syncHz,hz,loss,delay:loss?.1:0},make)
      console.log(JSON.stringify({version,...data},(_,v)=>typeof v==='number'?round(v*1e5)/1e5:v))
    }
  }
}
