// Private room only. Keep the playing tab in front. Measure raw animation timestamps.
const crowd=new URL(location.href).searchParams.has('crowd'),count=crowd?7:4
const peers=[],records=[],names=['入房','加入','走跑','跳躍','射擊','混合']
let prev,epoch,shots=0,done=false,joined=0,wasAir=false,jumps=0,picked=false,hidden=false
const phase=()=>!epoch?0:Math.min(5,Math.floor((performance.now()-epoch)/2500))
function course(){
  const i=phase(),u=(performance.now()-epoch)%2500
  const go=i===2||i===5
  return {type:'input',x:go?(u<625||u>=1875?-1:1):0,z:0,yaw:Math.PI,pitch:-.09,
    jump:(i===3||i===5)&&u%1050<180,fire:i>=4,sprint:i===2&&u<1250}
}
nick.value='幀時間測試';nick.oninput()
function sample(ms,cpu){
  const dt=ms-prev
  prev=ms
  if(done||!me)return
  epoch??=performance.now()
  hidden||=document.hidden
  const i=phase()
  while(i>=1&&peers.length<count){
    const s=new WebSocket('ws://'+location.host+'/play'),name='測試'+peers.length
    s.onopen=()=>s.send(JSON.stringify({type:'join',name,mode:'join',code:room.code}))
    peers.push(s)
    if(!crowd)break
  }
  if(crowd&&i>=2&&ms-(sample.sent??0)>55){
    sample.sent=ms
    const frame=Math.floor((ms-epoch)/150)
    peers.forEach((s,k)=>{
      if(s.readyState===1)s.send(JSON.stringify({type:'input',x:Math.sin(k+frame*.21),z:Math.cos(k+frame*.21),
        sprint:true,jump:frame%9===k,fire:i>=4,yaw:frame*.21}))
    })
  }
  if(!picked&&i===1){
    if(me.inventory[2])act('equip',2)
    else act('use') // historic --before starts beside the pistol
    picked=true
  }
  if(i===5&&me.inventory[2]?.ammo===0&&!me.reload)act('reload')
  if(me.airborne&&!wasAir)jumps++
  wasAir=me.airborne
  joined=Math.max(joined,state.players.size)
  if(dt>0)records.push([i,ms.toFixed(2),dt.toFixed(2),cpu.toFixed(2),view.calls,view.faces,state.players.size,jumps,shots,me.x.toFixed(2),me.y.toFixed(2)])
  if(performance.now()-epoch>=15000){
    done=true
    for(const s of peers)s.close()
    const csv='phase,time,dt,cpu,calls,faces,players,jumps,shots,x,y\n'+records.map(r=>r.join(',')).join('\n')
    const run=new URL(location.href).searchParams.get('run')||1
    fetch('/run'+run,{method:'POST',body:csv}).then(r=>{
      const out=document.createElement('pre')
      out.style.cssText='position:fixed;inset:10%;background:#0b1129;color:white;padding:12px;overflow:auto;white-space:pre-wrap;z-index:1000'
      out.textContent=[(r.ok&&!hidden&&joined===count+1&&shots>=8&&jumps>=2?'驗收完成':'驗收失敗')+' 人數 '+joined+' 跳 '+jumps+' 槍 '+shots+' 背景 '+hidden,
        '區段 幀 p95 峰值 >25ms CPU95 CPU峰值 calls 三角形',...names.map((name,i)=>{
          const a=records.filter(r=>r[0]===i)
          const pct=(k,q=1)=>a.map(r=>+r[k]).sort((a,b)=>a-b)[Math.ceil(q*a.length)-1]
          return [name,a.length,pct(2,.95),pct(2),a.filter(r=>r[2]>25).length,pct(3,.95),pct(3),pct(4,.5),pct(5,.5)].join(' ')
        })].join('\n')
      document.body.append(out)
    })
  }
}
