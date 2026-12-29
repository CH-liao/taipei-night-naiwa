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
function start({init=300,prefs={},network={},hidden=false,reduced=false,blocked=0,
  supported=true,href='https://local.test/?room=371',referrer='',recovery='0',
  navigation='navigate',storage=new Map(),persistent=new Map(),probe={},play}={}){
  const elements={},timers=new Map(),plays=[],events=[]
  let time=init,callback,id=0
  function element(){
    return Object.assign(new EventTarget(),{
      hidden:false,parentElement:{},append(el){el.parentElement=this},
      insertBefore(el){el.parentElement=this},querySelector(){return {innerHTML:options}},
      showModal(){this.open=true},close(){this.open=false},
      remove(){this.removed=true},classList:{add(name){events.push(name)}}
    })
  }
  for(const id of ['bootStatus','bootStage','bootRetry','bootQuality','loginLink','intro','introVideo','introSkip','introSound']){
    elements[id]=element()
  }
  elements.options={content:element()}
  elements.bootRetry.hidden=true
  const home=elements.bootStatus.parentElement=element()
  const window=Object.assign(element(),{matchMedia:()=>({matches:reduced}),__TN_INTRO_METRICS__:probe})
  const document=Object.assign(element(),{referrer,hidden,getElementById:id=>elements[id],
    querySelector:()=>({content:recovery})})
  const location={href,reload(){events.push('reload')}}
  const video=Object.assign(elements.introVideo,{
    dataset:{src:'/intro.hash.mp4'},paused:true,total:0,drops:0,currentTime:0,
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
    assert.equal(elements.bootStatus.parentElement,home)
    assert.equal(probe.reason,reason)
    assert.ok([...timers.values()].every(t=>!t.repeat&&t.at===5000))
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
    ['ultraLow','極致流暢'],['low','流暢'],['mid','標準'],['high','細緻']])
  assert.match(options,/value="mid" selected/)
  assert.match(html,/適合低階電腦。降低場景解析度、裝飾與背景特效，保留玩家和戰鬥提示。/)
})

test('audio policy retries muted on the same element, resumes at the playhead, and exits on readiness',async()=>{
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
  p.released('ready')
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

test('save-data, slow links, reduced motion, unsupported codecs and recovery skip before a request',()=>{
  for(const config of [{network:{saveData:true}},{network:{effectiveType:'3g'}},{network:{downlink:1}},
    {hidden:true},{reduced:true},{supported:false},{navigation:'back_forward'},{init:5200},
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
  introSkip.dispatchEvent(new Event('click'))
  p.released('skip')
  bootQuality.value='low'
  bootQuality.oninput()
  p.intro.quality('high')
  assert.equal(bootQuality.value,'high')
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

test('deadline is relative to navigation, not media startup, including a main thread stall',()=>{
  const p=start({init:3900})
  p.firstFrame()
  for(let i=1;i<=5;i++){
    p.video.total+=5
    p.advance(3900+i*200)
  }
  assert.equal(p.intro.active,true)
  p.advance(5000)
  p.released('deadline')
  assert.equal(p.probe.stoppedMs,5000)
  assert.equal(p.elements.bootRetry.hidden,false)
  const q=start()
  q.stall(5100)
  q.firstFrame()
  q.released('deadline')
  assert.equal(q.probe.firstFrameMs,undefined)
})

test('skips, lost focus, interrupted media and background tabs release the decoder exactly once',()=>{
  for(const [target,event,reason] of [['intro','cancel','skip'],['window','blur','blur'],
    ['window','pagehide','pagehide'],['document','visibilitychange','hidden'],
    ['document','freeze','hidden'],['video','error','decode-error'],['video','stalled','stalled']]){
    const p=start()
    p.firstFrame()
    if(event==='visibilitychange')p.document.hidden=true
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

test('request timeout, frozen presentation and sustained drops stop only the intro',()=>{
  for(const reason of ['startup-timeout','frozen','dropped-frames']){
    const p=start()
    if(reason!=='startup-timeout')p.firstFrame()
    if(reason==='dropped-frames'){
      p.video.total=26;p.video.drops=3
    }
    p.advance(1800)
    p.released(reason)
    assert.ok(!p.elements.bootStatus.removed)
    p.intro.ready()
    assert.ok(p.elements.bootStatus.removed)
  }
})

test('a busy main thread can release decoding before late frame statistics arrive',()=>{
  for(const intervals of [[660],[371,369]]){
    const persistent=new Map(),p=start({persistent})
    p.firstFrame()
    const monitor=[...p.timers.values()].find(t=>t.repeat)
    p.stall(367)
    monitor.fn()
    assert.equal(p.intro.active,true)
    p.stall(200)
    monitor.fn()
    for(const ms of intervals){p.stall(ms);monitor.fn()}
    p.released('busy-main-thread')
    assert.equal(start({persistent}).probe.reason,'cover')
    p.intro.ready()
    assert.equal(p.elements.bootStatus.removed,true)
  }
})

test('muted autoplay rejection falls through to the lobby and late rejection cannot restart media',async()=>{
  const p=start({blocked:2})
  await flush()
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

test('a recent failed decoder uses the cover across tabs without modifying player settings',()=>{
  const persistent=new Map()
  const one=start({persistent})
  one.video.dispatchEvent(new Event('error'))
  assert.deepEqual([...persistent.keys()],['tn-intro-degraded'])
  const two=start({persistent})
  assert.equal(two.probe.reason,'cover')
  assert.equal(two.video.src,undefined)
  assert.equal(two.elements.bootQuality.value,'mid')
  persistent.set('tn-intro-degraded',String(Date.now()-900001))
  assert.equal(start({persistent}).intro.active,true)
  assert.equal(persistent.size,0)
})
