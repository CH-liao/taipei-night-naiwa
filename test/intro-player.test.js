import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
const html=read('index.html'),code=read('intro.js')
const options=html.match(/<select data-setting="quality"[^>]*>([\s\S]*?)<\/select>/)[1]
const flush=()=>new Promise(resolve=>setImmediate(resolve))

// Exercise the actual classic script. The fake clock advances relative to
// navigationStart, including time spent downloading scripts before launch.
function start({init=300,prefs={},network={},hidden=false,prerendering=false,reduced=false,blocked=0,
  supported=true,href='https://local.test/?room=371',referrer='',recovery='0',
  navigation='navigate',buffered,storage=new Map(),persistent=new Map(),probe={},play}={}){
  const elements={},timers=new Map(),plays=[],events=[]
  let time=init,callback=null,id=0
  function element(){
    return Object.assign(new EventTarget(),{
      hidden:false,parentElement:{},append(el){el.parentElement=this},
      insertBefore(el){el.parentElement=this},querySelector(){return {innerHTML:options}},
      showModal(){this.open=true},close(){this.open=false},
      remove(){this.removed=true},classList:{add(name){events.push(name)}}
    })
  }
  for(const id of ['bootStatus','bootStage','bootRetry','bootQuality','menuQuality','loginLink','intro','introVideo','introSkip','introSound','filmPlay','filmProgress','filmPercent']){
    elements[id]=element()
  }
  elements.options={content:element()}
  elements.skipIntro=element()
  elements.introSkip.hidden=elements.filmPlay.hidden=elements.bootRetry.hidden=true
  const home=elements.bootStatus.parentElement=element()
  const window=Object.assign(element(),{matchMedia:()=>({matches:reduced}),__TN_INTRO_METRICS__:probe})
  const document=Object.assign(element(),{referrer,hidden,prerendering,getElementById:id=>elements[id],
    querySelector:()=>({content:recovery})})
  const location={href,reload(){events.push('reload')}}
  const video=Object.assign(elements.introVideo,{
    dataset:{src:'/intro.hash.mp4'},buffered,paused:true,total:0,drops:0,currentTime:0,
    canPlayType:()=>supported?'probably':'',
    play(){
      plays.push({muted:this.muted,volume:this.volume,time:this.currentTime})
      if(play)return play(this)
      if(plays.length<=blocked)return Promise.reject(new DOMException('blocked','NotAllowedError'))
      this.paused=false
      return Promise.resolve()
    },
    pause(){this.paused=true;events.push('pause')},
    removeAttribute(key){assert.equal(key,'src');delete this.src;events.push('detach')},
    load(){events.push('release')},
    requestVideoFrameCallback(fn){callback=fn;return 0},
    cancelVideoFrameCallback(id){assert.equal(id,0);callback=null},
    getVideoPlaybackQuality(){return {totalVideoFrames:this.total,droppedVideoFrames:this.drops}}
  })
  function schedule(fn,ms,repeat=0){timers.set(++id,{at:time+ms,fn,repeat});return id}
  const context={URL,AbortController,window,document,location,navigator:{connection:network},
    localStorage:{getItem:key=>key==='tn-options'?JSON.stringify(prefs):persistent.get(key),
      setItem:(key,value)=>persistent.set(key,value),removeItem:key=>persistent.delete(key)},
    sessionStorage:{getItem:key=>storage.get(key),removeItem:key=>storage.delete(key),
      setItem:(key,value)=>storage.set(key,value)},
    performance:{now:()=>time,getEntriesByType:()=>[{type:navigation}]},
    setTimeout:schedule,setInterval:(fn,ms)=>schedule(fn,ms,ms),
    clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id)}
  function advance(target){
    while(true){
      const next=[...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0]
      if(!next||next[1].at>target)break
      const [key,timer]=next
      time=timer.at
      if(timer.repeat)timer.at+=timer.repeat
      else timers.delete(key)
      timer.fn()
    }
    time=target
  }
  runInNewContext(code,context)
  const intro=window.tnIntro
  function firstFrame(){
    video.dispatchEvent(new Event('playing'))
    video.total=1
    callback?.()
  }
  function released(reason){
    assert.equal(intro.active,false)
    assert.equal(video.paused,true)
    assert.equal(video.muted,true)
    assert.equal(video.src,undefined)
    assert.equal(callback,null)
    assert.deepEqual(events.slice(-3),['pause','detach','release'])
    assert.equal(elements.intro.removed,true)
    if(!elements.bootStatus.removed)assert.equal(elements.bootStatus.parentElement,home)
    assert.equal(probe.reason,reason)
    // Only the menu's one-shot load warning may survive decoder cleanup.
    assert.ok(timers.size<=1)
    assert.ok([...timers.values()].every(t=>!t.repeat&&t.at===(probe.stoppedMs>=5000?probe.stoppedMs+5000:5000)))
  }
  return {intro,window,document,elements,plays,events,video,probe,advance,firstFrame,released,
    stall:ms=>{time+=ms},restart:()=>runInNewContext(code,context),timers}
}

test('one native source, preload priority, and four quality choices starting at standard',()=>{
  assert.equal(html.match(/<video\b/g).length,1)
  assert.equal(html.match(/__INTRO_URL__/g).length,1)
  const video=html.match(/<video\b[^>]*>/)[0]
  assert.match(video,/data-src="__INTRO_URL__"/)
  assert.doesNotMatch(video,/\s(?:src=|autoplay|loop)/)
  assert.match(video,/playsinline muted/)
  assert.match(html,/rel="modulepreload" href="\/game.js" fetchpriority="high"/)
  assert.ok(html.indexOf('src="/intro.js"')<html.indexOf('src="/game.js"'))
  assert.match(read('style.css'),/#introVideo\{object-fit:contain/)
  assert.deepEqual([...options.matchAll(/value="(\w+)"[^>]*>([^<]+)/g)].map(m=>m.slice(1)),[
    ['ultraLow','極致流暢'],['low','流暢'],['mid','標準'],['high','極致畫質']])
  assert.match(options,/value="mid" selected/)
  assert.match(html,/適合低階電腦。降低場景解析度、裝飾與背景特效，保留玩家和戰鬥提示。/)
})

test('audio policy retries muted on the same element, resumes at the playhead, and continues after readiness',async()=>{
  const p=start({prefs:{volume:29},blocked:1})
  await flush()
  assert.deepEqual(p.plays.map(a=>a.muted),[false,true])
  assert.equal(p.probe.muteFallback,true)
  assert.equal(p.video.volume,.29)
  p.advance(520)
  p.firstFrame()
  assert.equal(p.probe.firstFrameMs,520)
  p.video.currentTime=.82
  p.video.total=20;p.video.drops=1
  p.elements.introSound.dispatchEvent(new Event('click'))
  assert.equal(p.video.muted,false)
  assert.equal(p.video.currentTime,.82)
  assert.equal(p.plays.length,2)
  p.intro.ready()
  assert.equal(p.intro.active,true)
  p.video.currentTime=5
  p.video.dispatchEvent(new Event('ended'))
  p.released('ended')
  assert.equal(p.timers.size,0)
  assert.equal(p.probe.totalVideoFrames,20)
  assert.equal(p.probe.droppedVideoFrames,1)
  p.restart()
  p.elements.introSound.dispatchEvent(new Event('click'))
  assert.equal(p.plays.length,2)
  assert.equal(p.video.muted,true)
})

test('mute and zero volume are respected, even when storage contains last session quality',()=>{
  for(const prefs of [{mute:true,quality:'high'},{volume:0,quality:'ultraLow'}]){
    const p=start({prefs})
    assert.equal(p.plays[0].muted,true)
    assert.equal(p.elements.bootQuality.value,'mid')
    if(!prefs.volume&&!prefs.mute)assert.equal(p.elements.introSound.disabled,true)
    p.video.dispatchEvent(new Event('ended'))
    p.released('ended')
  }
})

test('hidden redirects and prerender activation wait for both foreground signals and play once',async()=>{
  for(const order of [['visible'],['visible','activate'],['activate','visible'],['activate']]){
    const p=start({hidden:order.includes('visible'),prerendering:order.includes('activate'),
      href:'https://local.test/?guest=1'})
    let graphics=false
    p.intro.graphicsReady.then(()=>{graphics=true})
    let clock=300
    for(const signal of order){
      p.advance(clock+=15000)
      await flush()
      assert.equal(graphics,false)
      assert.equal(p.intro.active,true)
      assert.equal(p.video.src,undefined)
      assert.equal(p.plays.length,0)
      if(signal==='visible')p.document.hidden=false
      else p.document.prerendering=false
      p.document.dispatchEvent(new Event(signal==='visible'?'visibilitychange':'prerenderingchange'))
    }
    for(const name of ['visibilitychange','prerenderingchange','resume'])p.document.dispatchEvent(new Event(name))
    assert.equal(p.plays.length,1)
    assert.equal(p.plays[0].time,0)
    assert.equal(p.probe.requestedMs,clock)
    assert.equal(p.elements.intro.open,true)
    p.firstFrame()
    await flush()
    assert.ok(graphics)
    for(let i=1;i<=10;i++){
      p.video.currentTime=i
      p.advance(clock+i*1000)
      assert.equal(p.intro.active,true)
    }
    p.video.dispatchEvent(new Event('ended'))
    p.released('ended')
    await flush()
    assert.ok(graphics)
    assert.equal(p.probe.stoppedMs-p.probe.requestedMs,10000)
    p.document.dispatchEvent(new Event('visibilitychange'))
    assert.equal(p.plays.length,1)
  }
})

test('freeze and background suspend media and watchdog, then continue at the playhead',()=>{
  const p=start()
  p.firstFrame()
  p.video.currentTime=1.75
  p.advance(2050)
  p.document.hidden=true
  p.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(p.video.paused,true)
  p.document.dispatchEvent(new Event('freeze'))
  p.advance(92050)
  assert.ok(p.intro.active)
  p.document.hidden=false
  p.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(p.plays.length,1)
  p.document.dispatchEvent(new Event('resume'))
  assert.deepEqual(p.plays.map(x=>x.time),[0,1.75])
  assert.ok(p.video.muted)
  p.video.currentTime=5
  p.advance(95300)
  p.video.dispatchEvent(new Event('ended'))
  p.released('ended')
})

test('pending play interrupted by a tab change cannot dismiss the resumed video',async()=>{
  let reject
  const p=start({play:()=>new Promise((_,fail)=>{reject=fail})})
  const stale=reject
  p.document.hidden=true
  p.document.dispatchEvent(new Event('visibilitychange'))
  p.document.hidden=false
  p.document.dispatchEvent(new Event('visibilitychange'))
  stale(new DOMException('paused','AbortError'))
  await flush()
  assert.equal(p.plays.length,2)
  assert.ok(p.intro.active)
  p.firstFrame()
  p.elements.introSkip.dispatchEvent(new Event('click'))
  p.released('skip')
})

test('exiting before activation releases the graphics gate and never starts later',async()=>{
  const p=start({hidden:true})
  p.window.dispatchEvent(new Event('pagehide'))
  p.released('pagehide')
  await p.intro.graphicsReady
  p.document.hidden=false
  p.document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(p.plays.length,0)
})

test('unsupported codecs and recovery skip before a request',()=>{
  for(const config of [{supported:false},
    {referrer:'https://local.test/auth/login?room=371'},{recovery:'1'},
    {href:'https://local.test/?tn-update=b&room=371'},{probe:{disable:true}}]){
    const p=start(config)
    assert.equal(p.intro.active,false)
    assert.equal(p.video.src,undefined)
    assert.equal(p.plays.length,0)
    assert.equal(p.elements.intro.removed,true)
    p.intro.ready()
    assert.equal(p.timers.size,0)
  }
})

test('early quality choice survives skip, stale failures cannot overrule readiness, retry keeps invitation',()=>{
  const storage=new Map(),p=start({storage})
  const {bootQuality,bootStatus,bootRetry,introSkip}=p.elements
  assert.equal(bootQuality.innerHTML,options)
  bootQuality.value='ultraLow'
  bootQuality.oninput()
  const selections=[]
  p.intro.bindQuality(q=>selections.push(q))
  const oldBoot=p.elements.intro
  assert.equal(bootStatus.parentElement,oldBoot)
  p.firstFrame()
  introSkip.dispatchEvent(new Event('click'))
  p.released('skip')
  bootQuality.value='low'
  bootQuality.oninput()
  p.intro.quality('high')
  assert.equal(bootQuality.value,'high')
  assert.equal(p.elements.menuQuality.value,'high')
  assert.deepEqual(selections,['ultraLow','low'])
  p.intro.stage('編譯材質')
  p.intro.pending()
  assert.equal(bootRetry.hidden,false)
  assert.equal(p.elements.bootStage.textContent,'編譯材質')
  bootRetry.onclick()
  assert.equal(p.events.at(-1),'reload')
  const q=start({storage})
  assert.equal(q.probe.reason,'return')
  q.intro.ready()
  q.intro.fail('stale result')
  assert.ok(q.elements.bootStatus.removed)
  assert.equal(start({storage}).intro.active,true)
})

test('revisits, slow starts and a loaded game never shorten media playback',()=>{
  for(const options of [{navigation:'back_forward'},{navigation:'reload'},{network:{effectiveType:'3g'}},{init:5200},{href:'https://local.test/?guest=1'}]){
    const p=start(options)
    p.stall(2300)
    p.firstFrame()
    p.intro.ready()
    p.video.dispatchEvent(new Event('stalled'))
    p.window.dispatchEvent(new Event('blur'))
    assert.ok(p.video.muted)
    for(let i=1;i<=10;i++){
      p.video.currentTime=i
      p.video.total+=24;p.video.drops+=7
      p.advance(p.probe.firstFrameMs+1000*i)
      assert.equal(p.intro.active,true)
    }
    p.video.dispatchEvent(new Event('ended'))
    p.released('ended')
    assert.equal(p.probe.mediaTime,10)
    assert.ok(p.elements.bootStatus.removed)
  }
})

test('skips, page exits and interrupted media release the decoder exactly once',()=>{
  for(const [target,event,reason] of [['intro','cancel','skip'],
    ['window','pagehide','pagehide'],['video','error','decode-error']]){
    const p=start()
    p.firstFrame()
    const node=p.elements[target]??p[target]
    node.dispatchEvent(new Event(event,{cancelable:true}))
    p.released(reason)
    p.document.hidden=false
    p.document.dispatchEvent(new Event('visibilitychange'))
    p.window.dispatchEvent(new Event('pageshow'))
    p.intro.ready()
    assert.equal(p.plays.length,1)
    assert.equal(p.events.filter(v=>v==='release').length,1)
  }
})

test('a genuinely stuck decoder releases the overlay, even after readiness',()=>{
  for(const started of [true,false]){
    const p=start()
    if(started)p.firstFrame()
    p.intro.ready()
    p.advance(started?7100:16100)
    p.released(started?'frozen':'startup-timeout')
  }
})

test('muted autoplay rejection offers a gesture then falls through to the lobby and late rejection cannot restart media',async()=>{
  const p=start({blocked:2})
  await flush()
  assert.equal(p.elements.filmPlay.hidden,false)
  const manual=start({blocked:2})
  await flush()
  manual.elements.filmPlay.dispatchEvent(new Event('click'))
  manual.firstFrame()
  assert.equal(manual.plays.length,3)
  assert.ok(manual.elements.filmPlay.hidden)
  manual.intro.stop()
  p.advance(16100)
  p.released('autoplay-blocked')
  assert.equal(p.plays.length,2)
  let reject
  const q=start({play:()=>new Promise((_,fail)=>{reject=fail})})
  q.intro.stop('skip')
  reject(new DOMException('blocked','NotAllowedError'))
  await flush()
  q.released('skip')
  assert.equal(q.plays.length,1)
  q.advance(10000)
  assert.equal(q.elements.bootRetry.hidden,false)
  q.intro.fail('載入失敗')
  assert.equal(q.elements.bootStage.textContent,'載入失敗')
})

test('decode failure cannot suppress the next visit or change settings',()=>{
  const persistent=new Map([['tn-intro-degraded',String(Date.now())]])
  const p=start({persistent})
  p.video.dispatchEvent(new Event('error'))
  p.released('decode-error')
  assert.equal(start({persistent}).intro.active,true)
  assert.equal(persistent.size,1)
})

test('protect the six live blends, never block on a paused or skipped film',()=>{
  const {intro,video}=start()
  video.readyState=4
  video.paused=false
  for(const t of [1.8,3.1,4.85,5.56,6.5,8.6]){
    video.currentTime=t
    assert.equal(intro.transitioning,true)
    video.currentTime=t+.23
    assert.equal(intro.transitioning,false)
  }
  video.currentTime=3.1
  video.paused=true
  assert.equal(intro.transitioning,false)
  intro.stop('skip')
  assert.equal(intro.transitioning,false)
})

test('the loader survives reduced motion and permits skipping a stalled first range',()=>{
  assert.match(html,/id="introSkip"[^>]*hidden/)
  assert.match(read('style.css'),/filmLoader::before\{[^}]*animation:filmLoad [^}]*infinite/)
  assert.doesNotMatch(read('style.css'),/filmLoader::before\{[^}]*animation:none/)
  const p=start({reduced:true})
  const {filmProgress,filmPercent,introSkip,intro}=p.elements
  assert.equal(p.video.preload,'auto')
  assert.ok(p.video.src)
  assert.equal(p.plays.length,1)
  for(const readyState of [1,2,3,4,2]){
    const previous=filmProgress.value
    p.video.readyState=readyState
    p.video.dispatchEvent(new Event('progress'))
    assert.ok(filmProgress.value>=previous&&filmProgress.value<100)
    assert.equal(filmPercent.textContent,filmProgress.value+'%')
  }
  p.video.dispatchEvent(new Event('playing'))
  assert.equal(introSkip.hidden,false)
  p.firstFrame()
  assert.equal(filmProgress.value,100)
  assert.equal(introSkip.hidden,false)
  introSkip.dispatchEvent(new Event('click'))
  p.released('skip')
  const early=start()
  early.elements.intro.dispatchEvent(new Event('cancel',{cancelable:true}))
  early.released('skip')
})
test('the optional fast return skips all media traffic and is reversible',()=>{
  const persistent=new Map()
  const a=start({persistent})
  a.elements.skipIntro.checked=true
  a.elements.skipIntro.onchange()
  a.intro.stop()
  const b=start({persistent})
  assert.equal(b.probe.reason,'preference')
  assert.equal(b.video.src,undefined)
  b.elements.skipIntro.checked=false
  b.elements.skipIntro.onchange()
  const c=start({persistent})
  assert.ok(c.video.src)
  c.intro.stop()
})

test('a cold graphics build never gates, skips or restarts the film',async()=>{
  const p=start()
  p.intro.stage('正在建立城市與街道…')
  assert.equal(p.plays.length,1)
  let graphics=false
  p.intro.graphicsReady.then(()=>{graphics=true})
  p.advance(2000)
  await flush()
  assert.ok(graphics)
  p.advance(10000)
  p.video.buffered={length:1,end:()=>1}
  p.video.dispatchEvent(new Event('progress'))
  p.advance(19000)
  assert.ok(p.intro.active)
  p.firstFrame()
  for(let i=1;i<=10;i++){
    p.video.currentTime=i
    p.advance(19000+i*1000)
  }
  p.video.dispatchEvent(new Event('ended'))
  p.released('ended')
  p.intro.ready()
  assert.equal(p.plays.length,1)
})

test('the film starts once with a short buffer or after bounded preload, and the GPU waits for release',async()=>{
  for(const short of [true,false]){
    let seconds=.18
    const p=start({buffered:{length:1,end:()=>seconds}})
    let released=false
    p.intro.playbackDone.then(()=>{released=true})
    assert.equal(p.plays.length,0)
    p.advance(1500)
    assert.equal(p.plays.length,0)
    if(short)p.advance(3100)
    else{seconds=2.6;p.video.dispatchEvent(new Event('progress'))}
    assert.equal(p.plays.length,1)
    p.firstFrame()
    await flush()
    assert.equal(released,false)
    p.intro.stop('skip')
    await flush()
    assert.equal(released,true)
    p.released('skip')
  }
})
