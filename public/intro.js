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
  const loadWarning=5000
  let finish,applyQuality,chosen=false,complete=false,resumeGraphics
  const graphicsReady=new Promise(resolve=>{resumeGraphics=resolve})
  mark('initMs')
  quality.innerHTML=get('options').content.querySelector('[data-setting="quality"]').innerHTML
  quality.value='mid'
  quality.parentElement.hidden=false
  quality.oninput=()=>{
    chosen=true
    applyQuality?.(quality.value)
  }
  const recoveryKey='tn-intro-return'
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
    graphicsReady,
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
    if(!intro.active)intro.pending()
  },Math.max(0,loadWarning-now()))

  function skipMedia(video){
    if(returning())return 'return'
    if(probe?.disable)return 'disabled'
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
    let frozen=false,running=false,requested=false,attempt=0
    const visible=()=>!document.hidden&&!document.prerendering&&!frozen
    let lastProgress=now(),lastTime=0,lastPresented=0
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
      if(!complete){
        home.insertBefore(status,home.querySelector('.location'))
        if(now()>=loadWarning)intro.pending()
      }
      dialog.remove()
    }
    function stop(reason){return ()=>intro.stop(reason)}
    function presented(){
      if(stopped||firstFrame)return
      firstFrame=true
      lastProgress=now()
      mark('firstFrameMs')
    }
    // The MP4's media clock (ended at 5 s), never navigation or game
    // readiness, ends normal playback. A late timer isn't a stalled decoder.
    function check(){
      if(stopped||!running||!visible())return
      const q=sample(),frames=q?q.totalVideoFrames-q.droppedVideoFrames:0
      if(frames>lastPresented||video.currentTime>lastTime){
        presented()
        lastProgress=now()
      }
      lastTime=video.currentTime
      lastPresented=frames
      if(now()-lastProgress>6000)intro.stop(firstFrame?'frozen':'startup-timeout')
    }
    async function start(){
      if(stopped||!running||!visible())return
      // pause() rejects a pending play(). Ignore results from earlier attempts.
      const id=++attempt,muted=video.muted
      const current=()=>!stopped&&id===attempt&&running&&visible()
      try{await video.play()}
      catch(e){
        if(!current())return
        if(muted||e?.name!=='NotAllowedError')return intro.stop('play-failed')
        mark('muteFallback',true)
        setMuted(true)
        try{await video.play()}catch{if(current())intro.stop('autoplay-blocked')}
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
          dialog.showModal()
          mark('requestedMs',lastProgress)
          video.src=video.dataset.src
          frameId=video.requestVideoFrameCallback?.(presented)
        }
        start()
      }catch{intro.stop('unavailable')}
    }
    on(audio,'click',()=>{
      if(stopped)return
      setMuted(!video.muted)
      if(video.paused)start()
    })
    on(get('introSkip'),'click',stop('skip'))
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
      video.classList.add('playing')
      if(!started){started=true;mark('startedMs')}
      if(!video.requestVideoFrameCallback)presented()
    })
    dialog.append(status)
    syncPlayback()
  }
  try{playIntro()}catch{
    intro.stop('unavailable')
    get('intro')?.remove()
  }
  if(!intro.active)resumeGraphics()
})()
