// Loopback-only attribution. A GPU fence is polled without blocking the JS thread.
const args=new URL(location.href).searchParams
const skipAudio=args.has('quiet'),skipScreen=args.has('window'),menuOnly=args.has('menu'),native=args.has('native')
const trial=args.get('run')||1
const channels=['start','fullscreenRequest','audio','fullscreenchange','resize','full','hud','longtask','animation','timer','gpu','commit','visibilitychange']
const timeline=[],pending=[],now=()=>performance.now(),fixed=n=>n.toFixed(2)
let warmed=0,origin,finished=false,previous=0,gl,lastTimer=now()
nick.value='效能驗收';nick.oninput()
function mark(name,at=now(),duration=0,a=0,b=0,c=0){
  if(origin&&!finished)timeline.push([channels.indexOf(name)+1,fixed(at),fixed(duration),fixed(a),fixed(b),fixed(c),0,0])
}
for(const name of ['fullscreenchange','visibilitychange','resize'])window.addEventListener(name,()=>mark(name,now(),0,+!!document.fullscreenElement,innerWidth,innerHeight))
for(const type of ['longtask','long-animation-frame'])if(PerformanceObserver.supportedEntryTypes.includes(type)){
  new PerformanceObserver(list=>{
    for(const e of list.getEntries())if(e.startTime>=origin)mark(type==='longtask'?'longtask':'animation',e.startTime,e.duration,
      e.blockingDuration||0,e.renderStart||0,e.scripts?.reduce((s,x)=>s+x.duration,0)||0)
  }).observe({type})
}
function markJoin(){
  origin=lastTimer=now()
  mark('start',origin,0,+skipAudio,+skipScreen,+menuOnly)
  gl=canvas.getContext('webgl2')
  const timer=setInterval(()=>{
    const t=now()
    if(t-lastTimer>20)mark('timer',lastTimer,t-lastTimer)
    lastTimer=t
    while(pending.length&&gl.getSyncParameter(pending[0].sync,gl.SYNC_STATUS)===gl.SIGNALED){
      const {sync,start}=pending.shift()
      gl.deleteSync(sync)
      if(t-start>22)mark('gpu',start,t-start)
    }
    if(t-origin>2500){
      clearInterval(timer)
      complete()
    }
  },6)
}
function traceFrame(ms,begin){
  const end=now(),gap=ms-previous
  previous=ms
  if(!origin&&++warmed===96)error.textContent='已預熱'
  if(!origin||finished)return
  if(me&&view.joinedAt)mark('commit',end)
  timeline.push([0,fixed(ms),fixed(gap),fixed(begin-ms),fixed(end-begin),+!!me,view.calls,view.faces])
  if(pending.length<10)pending.push({start:end,sync:gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)})
}
async function complete(){
  finished=true
  for(const {sync} of pending)gl.deleteSync(sync)
  const csv='phase,time,ms,a,b,c,calls,faces\n'+timeline.map(r=>r.join(',')).join('\n')
  const ok=(await fetch('/run'+trial,{method:'POST',body:csv})).ok
  const out=document.createElement('pre')
  out.style.cssText='position:fixed;inset:5%;background:#091326;color:white;padding:16px;z-index:999;white-space:pre-wrap'
  out.textContent=(ok&&!document.hidden&&!!me!==menuOnly?'完成':'驗收失敗 '+ok+' '+document.hidden)+' '+trial+'　'+(document.fullscreenElement?'全螢幕':'視窗')+'\n'+
    timeline.filter(([id,,d])=>id?true:d>25).slice(0,25).map(([id,t,d,x,y,z])=>[channels[id-1]||'gap',Math.round(t-origin),d,x,y,z].join(' ')).join('\n')
  document.body.append(out)
}
