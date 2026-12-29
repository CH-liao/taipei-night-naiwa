// Classic same-origin bootstrap. The game module is already preloading.
// Never await media here: the game alone determines application readiness.
;(()=>{
  'use strict'
  if(window.tnIntro)return
  const get=id=>document.getElementById(id)
  const status=get('bootStatus'),stage=get('bootStage'),retry=get('bootRetry')
  const quality=get('bootQuality'),home=status.parentElement
  const now=()=>performance.now()
  // No query switches or telemetry. The local test harness opts in before navigation.
  const probe=window.__TN_INTRO_METRICS__
  const mark=(key,value=now())=>{if(probe)probe[key]=value}
  const deadline=5000
  let finish,applyQuality,chosen=false,complete=false
  mark('initMs')
  quality.innerHTML=get('options').content.querySelector('[data-setting="quality"]').innerHTML
  quality.value='mid'
  quality.parentElement.hidden=false
  quality.oninput=()=>{
    chosen=true
    applyQuality?.(quality.value)
  }
  const recoveryKey='tn-intro-return',degradedKey='tn-intro-degraded'
  function degraded(){
    // Short-lived, device-local backoff also survives tab close. Keep a
    // per-tab fallback when persistent storage is blocked.
    for(const name of ['localStorage','sessionStorage']){
      try{
        const storage=name==='localStorage'?localStorage:sessionStorage
        const last=Number(storage.getItem(degradedKey))
        if(last>0&&Date.now()>=last&&Date.now()-last<900000)return true
        if(last)storage.removeItem(degradedKey)
      }catch{}
    }
    return false
  }
  function rememberReturn(){
    try{sessionStorage.setItem(recoveryKey,String(Date.now()))}catch{}
  }
  get('loginLink').addEventListener('click',e=>{
    if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey)rememberReturn()
  })
  retry.onclick=()=>{rememberReturn();location.reload()}
  function returning(){
    let recent=false
    try{
      const time=Number(sessionStorage.getItem(recoveryKey))
      sessionStorage.removeItem(recoveryKey)
      recent=time>0&&Date.now()-time<900000
    }catch{}
    const url=new URL(location.href)
    return recent||url.searchParams.has('tn-update')||
      document.querySelector('meta[name="tn-recovery"]')?.content==='1'||
      document.referrer.startsWith(url.origin+'/auth/')||
      performance.getEntriesByType?.('navigation')[0]?.type==='back_forward'
  }

  const intro=window.tnIntro={
    get active(){return !!finish},
    // The bundled map is evaluated before the first game frame. Let the
    // browser service video and input even before the WebGL view exists.
    // No dependency on a particular video frame or a foreground rAF.
    yieldTask(){return new Promise(resolve=>setTimeout(resolve,0))},
    bindQuality(fn){
      applyQuality=fn
      if(chosen)fn(quality.value)
    },
    quality(value){quality.value=value},
    stage(text){
      if(!complete&&text&&text!==stage.textContent)stage.textContent=text
    },
    stop(reason='skip'){finish?.(reason)},
    pending(text){
      if(complete)return
      intro.stop('pending')
      intro.stage(text)
      retry.hidden=false
    },
    fail(text){
      if(complete)return
      intro.stop('error')
      intro.pending(text||'遊戲載入失敗，請重新載入。')
      clearTimeout(slowLoad)
    },
    ready(){
      if(complete)return
      complete=true
      mark('readyMs')
      intro.stop('ready')
      clearTimeout(slowLoad)
      window.removeEventListener('error',moduleError,true)
      status.remove()
      quality.oninput=retry.onclick=applyQuality=null
    }
  }
  function moduleError(e){
    if(e.target?.tagName==='SCRIPT'&&e.target.type==='module')intro.fail('無法下載遊戲，請檢查連線後重試。')
  }
  // A network timeout can occur before the main module ever runs. Keep
  // this watchdog independent of the optional five-second clip.
  window.addEventListener('error',moduleError,true)
  const slowLoad=setTimeout(()=>{
    intro.stop('deadline')
    intro.pending()
  },Math.max(0,deadline-now()))

  function skipMedia(video){
    if(returning())return 'return'
    if(probe?.disable)return 'disabled'
    // A failed decoder should not cost another download on the next reload.
    if(degraded())return 'cover'
    if(document.hidden)return 'hidden'
    if(now()>=deadline)return 'deadline'
    const network=navigator.connection
    if(network?.saveData)return 'save-data'
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 'reduced-motion'
    if(['slow-2g','2g','3g'].includes(network?.effectiveType)||
      network?.downlink>0&&network.downlink<2||network?.rtt>550)return 'slow-network'
    if(!video.canPlayType?.('video/mp4; codecs="avc1.64001F, mp4a.40.2"'))return 'unsupported'
  }
  function playIntro(){
    const dialog=get('intro'),video=get('introVideo'),audio=get('introSound')
    const skip=skipMedia(video)
    if(skip||!dialog.showModal){
      mark('reason',skip||'unsupported')
      mark('stoppedMs')
      dialog.remove()
      return
    }
    let options
    try{options=JSON.parse(localStorage.getItem('tn-options'))}catch{}
    const savedVolume=Number(options?.volume)
    const volume=Number.isFinite(savedVolume)?Math.max(0,Math.min(100,savedVolume)):40
    video.volume=volume/100
    audio.disabled=!volume
    function setMuted(muted){
      video.muted=muted
      audio.textContent=muted?'開啟音效':'靜音'
      mark('muted',muted)
    }
    setMuted(!!options?.mute||!volume)
    const controller=new AbortController()
    const on=(node,event,fn)=>node.addEventListener(event,fn,{signal:controller.signal})
    let stopped=false,frameId,monitor,firstFrame=false,started=false
    let lastProgress=now(),lastTime=0,lastPresented=0,overloaded=0
    function sample(){
      let q
      try{q=video.getVideoPlaybackQuality?.()}catch{}
      if(q){
        mark('totalVideoFrames',q.totalVideoFrames)
        mark('droppedVideoFrames',q.droppedVideoFrames)
      }
      mark('mediaTime',video.currentTime)
      return q
    }
    finish=reason=>{
      if(stopped)return
      stopped=true
      finish=null
      if(['dropped-frames','busy-main-thread','startup-timeout','frozen','stalled','decode-error'].includes(reason)){
        try{localStorage.setItem(degradedKey,String(Date.now()))}
        catch{try{sessionStorage.setItem(degradedKey,String(Date.now()))}catch{}}
      }
      mark('reason',reason)
      mark('stoppedMs')
      clearInterval(monitor)
      controller.abort()
      if(frameId!=null)video.cancelVideoFrameCallback?.(frameId)
      sample()
      video.muted=true
      video.pause()
      video.removeAttribute('src')
      video.load()
      if(dialog.open)dialog.close()
      home.insertBefore(status,home.querySelector('.location'))
      dialog.remove()
    }
    function stop(reason){return ()=>intro.stop(reason)}
    function expired(){
      if(!stopped&&now()>=deadline)intro.stop('deadline')
      return stopped
    }
    function presented(){
      if(expired()||firstFrame)return
      firstFrame=true
      lastProgress=now()
      mark('firstFrameMs')
    }
    // Browsers may deliver a quality counter late, or not at all. Treat
    // repeated missed scheduling windows as contention during preload.
    let previousCheck=now(),late=0
    function check(){
      if(expired())return
      const time=now(),delay=time-previousCheck
      previousCheck=time
      late=delay>340?late+1:0
      if(delay>650||late>=2)return intro.stop('busy-main-thread')
      const q=sample(),frames=q?q.totalVideoFrames-q.droppedVideoFrames:0
      if(frames>lastPresented||(!q&&video.currentTime>lastTime))lastProgress=now()
      lastTime=video.currentTime
      lastPresented=frames
      if(!firstFrame&&now()-requested>1375)return intro.stop('startup-timeout')
      if(firstFrame&&now()-lastProgress>750)return intro.stop('frozen')
      overloaded=q&&q.droppedVideoFrames>2&&q.droppedVideoFrames>q.totalVideoFrames*.02?overloaded+1:0
      if(overloaded>=2)intro.stop('dropped-frames')
    }
    async function start(){
      try{await video.play()}
      catch(e){
        if(expired())return
        if(video.muted||e?.name!=='NotAllowedError')return intro.stop('play-failed')
        mark('muteFallback',true)
        setMuted(true)
        try{await video.play()}catch{intro.stop('autoplay-blocked')}
      }
    }
    on(audio,'click',()=>{
      if(expired())return
      setMuted(!video.muted)
      if(video.paused)start()
    })
    on(get('introSkip'),'click',stop('skip'))
    on(dialog,'cancel',e=>{e.preventDefault();intro.stop('skip')})
    on(window,'blur',stop('blur'))
    on(window,'pagehide',stop('pagehide'))
    on(document,'visibilitychange',()=>{if(document.hidden)intro.stop('hidden')})
    on(document,'freeze',stop('hidden'))
    on(video,'ended',stop('ended'))
    on(video,'stalled',stop('stalled'))
    on(video,'error',stop('decode-error'))
    on(video,'playing',()=>{
      if(expired())return
      video.classList.add('playing')
      if(!started){started=true;mark('startedMs')}
      if(!video.requestVideoFrameCallback)presented()
    })
    dialog.append(status)
    const requested=now()
    if(expired())return
    mark('requestedMs',requested)
    monitor=setInterval(check,200)
    video.src=video.dataset.src
    frameId=video.requestVideoFrameCallback?.(presented)
    start()
    if(!stopped)dialog.showModal()
  }
  try{playIntro()}catch{
    intro.stop('unavailable')
    get('intro')?.remove()
  }
})()
