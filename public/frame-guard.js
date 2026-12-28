// Three owns context reinitialization. Resume through the same RAF chain
// only after its restored handler has run. Never replay an interrupted tick.
export function guardFrames(canvas,draw,{pause,resume,status,log,request=requestAnimationFrame}){
  let lost=false,blocked=false,pending=false,rebind=false,failures=0,next=0,timer
  let restore=false
  function schedule(){
    if(!pending&&!lost&&failures<4){pending=true;request(tick)}
  }
  function suspend(message){
    status(message)
    if(blocked)return
    blocked=true
    try{pause()}catch(e){console.error(e)}
  }
  function tick(ms){
    pending=false
    if(lost)return
    try{
      if(ms<next)return
      if(rebind){resume(ms,restore);rebind=restore=false}
      draw(ms)
      if(lost)return
      failures=0
      if(blocked){blocked=false;log?.mark('draw-resumed');status('')}
    }catch(e){
      if(lost)return
      log?.incidentAt('frame-error')
      console.error(e)
      rebind=true
      next=ms+100*2**failures
      suspend(++failures>=4?'畫面無法恢復。請按 Esc 退出至主選單後重新載入。':'正在恢復遊戲畫面…')
    }finally{schedule()}
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    if(lost)return
    lost=true
    log?.incidentAt('context-lost')
    timer=setTimeout(()=>status('仍在等待顯示裝置。可按 Esc 退出至主選單。'),8000)
    suspend('顯示連線中斷，正在等待瀏覽器恢復…')
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    if(!lost)return
    clearTimeout(timer)
    log?.mark('context-restored')
    lost=false;restore=rebind=true;failures=next=0
    schedule()
  })
  schedule()
  return ()=>{
    if(!lost&&failures>=4){failures=next=0;rebind=true;schedule()}
  }
}
