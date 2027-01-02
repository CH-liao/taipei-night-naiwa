// Classic same-origin bootstrap. The game module is already preloading.
// Never await media here: the game alone determines application readiness.
;(()=>{
  'use strict'
  if(window.tnIntro)return
  const get=id=>document.getElementById(id)
  const status=get('bootStatus'),stage=get('bootStage'),retry=get('bootRetry')
  const quality=get('bootQuality'),menu=get('menuQuality'),home=status.parentElement
  const now=()=>performance.now()
  // No query switches or telemetry. The local test harness opts in before navigation.
  const probe=window.__TN_INTRO_METRICS__
  const mark=(key,value=now())=>{if(probe)probe[key]=value}
  const loadWarning=5000
  const transitions=[1.8,3.1,4.85,5.56,6.5,8.6]
  let finish,applyQuality,chosen=false,complete=false,resumeGraphics,endPlayback
  const graphicsReady=new Promise(resolve=>{resumeGraphics=resolve})
  const playbackDone=new Promise(resolve=>{endPlayback=resolve})
  mark('initMs')
  quality.innerHTML=menu.innerHTML=get('options').content.querySelector('[data-setting="quality"]').innerHTML
  let initial='mid'
  try{
    const saved=localStorage.getItem('tn-quality')
    if(['ultraLow','low','mid','high'].includes(saved)){initial=saved;chosen=true}
  }catch{}
  quality.value=menu.value=initial
  function rememberQuality(value){
    quality.value=menu.value=value
    try{localStorage.setItem('tn-quality',value)}catch{}
  }
  menu.parentElement.hidden=quality.parentElement.hidden=false
  quality.oninput=menu.oninput=function(){
    rememberQuality(this.value)
    chosen=true
    applyQuality?.(quality.value)
  }
  const recoveryKey='tn-intro-return'
  const skipIntro=get('skipIntro')
  if(skipIntro){
    try{skipIntro.checked=localStorage.getItem('tn-skip-intro')==='1'}catch{}
    skipIntro.onchange=()=>{
      try{localStorage.setItem('tn-skip-intro',skipIntro.checked?'1':'0')}catch{}
    }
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
      document.referrer.startsWith(url.origin+'/auth/')
  }

  const intro=window.tnIntro={
    get active(){return !!finish},
    get playing(){return !!finish&&!get('introVideo').paused},
    graphicsReady,playbackDone,
    // The bundled map is evaluated before the first game frame. Let the
    // browser service video and input even before the WebGL view exists.
    // Back off expensive work while adjacent shots overlap on the media clock.
    get transitioning(){
      if(!finish)return false
      const clip=get('introVideo')
      return !clip.paused&&clip.readyState>=2&&transitions.some(time=>clip.currentTime>=time-.35&&clip.currentTime<time+.14)
    },
    yieldTask(){return new Promise(resolve=>setTimeout(resolve,this.transitioning?16:0))},
    bindQuality(fn){
      applyQuality=fn
      if(chosen)fn(quality.value)
    },
    quality:rememberQuality,
    stage(text){
      if(!complete&&text&&text!==stage.textContent)stage.textContent=text
    },
    stop(reason='skip'){finish?.(reason)},
    pending(text){
      if(complete)return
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
      clearTimeout(slowLoad)
      window.removeEventListener('error',moduleError,true)
      status.remove()
      quality.oninput=retry.onclick=null
    }
  }
  function moduleError(e){
    if(e.target?.tagName==='SCRIPT'&&e.target.type==='module')intro.fail('無法下載遊戲，請檢查連線後重試。')
  }
  // A network timeout can occur before the main module ever runs. Keep
  // this watchdog independent of the optional ten-second clip.
  window.addEventListener('error',moduleError,true)
  let slowLoad=setTimeout(()=>{
    if(!intro.active)intro.pending()
  },Math.max(0,loadWarning-now()))

  function skipMedia(video){
    if(returning())return 'return'
    if(skipIntro?.checked)return 'preference'
    if(probe?.disable)return 'disabled'
    if(!video.canPlayType?.('video/mp4; codecs="avc1.64002A, mp4a.40.2"'))return 'unsupported'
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
    let stopped=false,frameId,monitor,firstFrame=false,started=false,graphicsTimer
    let frozen=false,running=false,requested=false,attempt=0
    const visible=()=>!document.hidden&&!document.prerendering&&!frozen
    const skipButton=get('introSkip'),playButton=get('filmPlay')
    const bar=get('filmProgress'),percent=get('filmPercent')
    let lastProgress=now(),lastTime=0,lastPresented=0,buffered=0,progress=0
    let priming=false,primeUntil=0
    function prime(){
      if(!priming||stopped||!running)return
      // Some browsers cap preload. Never wait indefinitely for a range
      // they only fetch once playback starts.
      if(buffered<2.5&&now()<primeUntil)return
      priming=false
      mark('initialBufferSeconds',buffered)
      start()
    }
    function report(value){
      if(value<=progress)return
      bar.value=progress=value
      percent.textContent=value+'%'
    }
    // Estimate readiness to start, not the fraction of the movie downloaded.
    function loading(){
      if(firstFrame||stopped||!running)return
      const ranges=video.buffered
      const end=ranges?.length?ranges.end(0):0
      if(end>buffered){buffered=end;lastProgress=now()}
      const stage=[5,25,65,88,99][video.readyState||0]
      const estimate=Math.max(stage,Math.min(95,Math.round(10+end*40)))
      if(estimate>progress)lastProgress=now()
      report(priming?Math.min(estimate,Math.round(10+buffered*35)):estimate)
      prime()
    }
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
      resumeGraphics()
      endPlayback()
      mark('reason',reason)
      mark('stoppedMs')
      clearInterval(monitor)
      clearTimeout(graphicsTimer)
      controller.abort()
      if(frameId!=null)video.cancelVideoFrameCallback?.(frameId)
      sample()
      video.muted=true
      video.pause()
      video.removeAttribute('src')
      video.load()
      if(dialog.open)dialog.close()
      if(!complete){
        home.insertBefore(status,home.querySelector('.location'))
        if(now()>=loadWarning){
          intro.stage('正在建立 3D 場景…')
          clearTimeout(slowLoad)
          slowLoad=setTimeout(()=>intro.pending(),loadWarning)
        }
      }
      dialog.remove()
    }
    function stop(reason){return ()=>intro.stop(reason)}
    function presented(){
      if(stopped||firstFrame||!started)return
      firstFrame=true
      report(100)
      playButton.hidden=true
      video.classList.add('playing')
      clearTimeout(graphicsTimer)
      resumeGraphics()
      lastProgress=now()
      mark('firstFrameMs')
    }
    // The MP4's media clock (ended at 10 s), never navigation or game
    // readiness, ends normal playback. A late timer isn't a stalled decoder.
    function check(){
      if(stopped||!running||!visible())return
      loading()
      const q=sample(),frames=q?q.totalVideoFrames-q.droppedVideoFrames:0
      if(frames>lastPresented||video.currentTime>lastTime){
        presented()
        lastProgress=now()
      }
      lastTime=video.currentTime
      lastPresented=frames
      if(now()-lastProgress>(firstFrame?6000:15000))
        intro.stop(firstFrame?'frozen':playButton.hidden?'startup-timeout':'autoplay-blocked')
    }
    async function start(){
      if(stopped||!running||!visible())return
      priming=false
      // pause() rejects a pending play(). Ignore results from earlier attempts.
      const id=++attempt,muted=video.muted
      const current=()=>!stopped&&id===attempt&&running&&visible()
      playButton.hidden=true
      try{await video.play()}
      catch(e){
        if(!current())return
        if(e?.name!=='NotAllowedError')return intro.stop('play-failed')
        if(!muted){
          mark('muteFallback',true)
          setMuted(true)
          return start()
        }
        if(firstFrame)return intro.stop('autoplay-blocked')
        playButton.hidden=false
        lastProgress=now()
      }
    }
    // The page can load in a background tab or a speculative navigation.
    // Wait for both activation and visibility. Keep the same decoder on resume.
    function syncPlayback(){
      if(stopped||running===visible())return
      running=visible()
      if(!running){
        ++attempt
        clearInterval(monitor)
        setMuted(true)
        video.pause()
        return
      }
      try{
        lastProgress=now()
        monitor=setInterval(check,250)
        if(!requested){
          requested=true
          // A slow or stalled first range must never trap the player here.
          skipButton.hidden=false
          dialog.showModal()
          mark('requestedMs',lastProgress)
          video.preload='auto'
          video.src=video.dataset.src
          // Let video present first, without tying the game to a slow download.
          graphicsTimer=setTimeout(resumeGraphics,1000)
          priming=!!video.buffered
          primeUntil=now()+2500
        }
        if(priming)loading()
        else{loading();start()}
      }catch{intro.stop('unavailable')}
    }
    on(audio,'click',()=>{
      if(stopped)return
      setMuted(!video.muted)
      if(video.paused)start()
    })
    on(playButton,'click',start)
    for(const event of ['loadedmetadata','loadeddata','progress','canplay','canplaythrough'])on(video,event,loading)
    on(skipButton,'click',stop('skip'))
    on(dialog,'cancel',e=>{e.preventDefault();intro.stop('skip')})
    on(window,'blur',()=>setMuted(true))
    on(window,'pagehide',stop('pagehide'))
    on(document,'visibilitychange',syncPlayback)
    on(document,'prerenderingchange',syncPlayback)
    on(document,'freeze',()=>{frozen=true;syncPlayback()})
    on(document,'resume',()=>{frozen=false;syncPlayback()})
    on(video,'ended',stop('ended'))
    // 'stalled' can be transient even with a buffered, playing video.
    on(video,'error',stop('decode-error'))
    on(video,'playing',()=>{
      if(stopped||!running)return
      if(!started){started=true;mark('startedMs')}
      if(video.requestVideoFrameCallback)frameId=video.requestVideoFrameCallback(presented)
      else presented()
    })
    dialog.append(status)
    syncPlayback()
  }
  try{playIntro()}catch{
    intro.stop('unavailable')
    get('intro')?.remove()
  }
  if(!intro.active){resumeGraphics();endPlayback()}
})()
