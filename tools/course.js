// Compiled only by walk.js. A player starts a private room normally to begin the course.
let begin,prev,finished=false
const segments=['直走','轉向','停止','衝刺','近牆'],records=segments.map(()=>[])
const courseTime=()=>begin==null?-1:(performance.now()-begin)/1000
function course(){
  const t=courseTime(),go=t>=0&&(t<3.65||t>=4.6&&t<8.3)
  const yaw=t>=6?Math.PI+.25:Math.PI/2+(t>=2&&t<3.65?.41*Math.sin((t-2)*Math.PI*2/1.65):0)
  view.yaw=yaw
  return {type:'input',x:go?Math.sin(yaw):0,z:go?Math.cos(yaw):0,yaw,pitch:-.09,sprint:t>=4.6&&t<6}
}
function sample(ms){
  if(finished)return
  begin??=performance.now()+1400
  const t=courseTime(),i=[2,3.65,4.6,6,8.3].findIndex(v=>t<v)
  const {x,z}=view.pos,leg=view.leg.rotation.x
  if(i<0){
    const report=records.map((rows,j)=>{
      const sorted=key=>rows.map(v=>v[key]).sort((a,b)=>a-b)
      const pct=(key,q)=>sorted(key)[Math.min(rows.length-1,Math.floor(rows.length*q))]
      const round=n=>Math.round(n*1000)/1000
      return [segments[j],rows.length,round(pct('dt',.5)),round(pct('dt',.95)),round(pct('dt',1)),
        round(rows.filter(x=>x.hold).length/rows.length),round(pct('jump',.95)),round(pct('speed',.95)),
        round(pct('speed',.05)),round(pct('gap',.95)),round(pct('legStep',.95)),round(pct('ping',.5))].join(',')
    })
    const out=document.createElement('pre')
    out.style.cssText='position:fixed;inset:10%;background:#0b1129;padding:12px;overflow:auto;white-space:pre-wrap'
    out.textContent=['路線,幀數,幀時間中位ms,p95ms,最長ms,腿部停格比例,相鄰幀速度差p95,速度p95,速度p05,與最新快照距離p95米,腿角差p95弧度,RTT中位ms',...report,'終點 '+x.toFixed(2)+', '+z.toFixed(2)].join('\n')
    document.body.append(out)
    finished=true
    return
  }
  if(prev&&t>=0&&ms>prev.ms){
    const dt=ms-prev.ms,speed=Math.hypot(x-prev.x,z-prev.z)*1000/dt
    records[i].push({dt,speed,jump:Math.abs(speed-prev.speed),hold:Math.abs(leg-prev.leg)<1e-6,
      legStep:Math.abs(leg-prev.leg),gap:Math.hypot(x-me.x,z-me.z),ping:room.ping||0})
    prev={x,z,leg,ms,speed}
  }else prev={x,z,leg,ms,speed:0}
}
