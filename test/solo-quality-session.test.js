import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,createContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import * as rules from '../public/rules.js'
import * as map from '../public/map.js'
import * as supply from '../public/supply-points.js'
import * as regions from '../public/world-regions.js'
import {qualityName,ultraRatio} from '../public/quality.js'
import {World} from '../sim.js'

const root=new URL('../public/',import.meta.url)
const source=name=>readFileSync(new URL(name,root),'utf8')
const html=source('index.html'),intro=new Script(source('intro.js'))
const options=html.match(/<template id="options">([\s\S]*?)<\/template>/)[1]
const quality=options.match(/<select data-setting="quality"[^>]*>([\s\S]*?)<\/select>/)[1]
const pause=html.match(/<template id="pauseMenu">([\s\S]*?)<\/template>/)[1]
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const noop=()=>{}
// The media barrier runs as ESM in the real browser. This synchronous
// harness already runs intro.js above the game and has no video playback.
const modules={
  './intro-barrier.js':{},
  './supply-points.js':supply,'./rules.js':rules,'./map.js':map,'./world-regions.js':regions,
  './atlas.js':{drawMap:noop},'./sfx.js':{startAudio:noop,sound:noop,ambience:noop,environment:noop,volume:noop}
}
const game=new Script(buildSync({
  absWorkingDir:fileURLToPath(root),entryPoints:['game.js'],external:[...Object.keys(modules),'./view.js'],
  bundle:true,write:false,format:'cjs'
}).outputFiles[0].text,{filename:'game.bundle.js'})

// Exercise the original view's resize callback and deferred drawing-buffer
// calculation, replacing only the browser and GPU interfaces.
const view=source('view.js')
const sizing=view.slice(view.indexOf('function resize()'),view.indexOf("window.addEventListener('resize',resize)"))
const dimensions=new Script('(()=>{let dirty=true,previousDpr=0,pressure=0,cssWidth,cssHeight;'+
  sizing+';return {resize,syncSize}})()',{filename:'view-sizing.js'})
const sizes={ultraLow:[1056,594],low:[1324,745],mid:[1920,1080],high:[2880,1620]}

async function visit(data,mode,bootChoice,pending=false){
  const window=new EventTarget(),document=new EventTarget(),nodes=new Map(),timers=new Map()
  const sent=[],sockets=[],seen=[],uploads=[]
  let now=1000,raf,inputs=[],socket,live,finishAssets
  const ready=pending?new Promise(resolve=>finishAssets=resolve):Promise.resolve()
  function element(){
    return Object.assign(new EventTarget(),{
      style:{setProperty:noop},dataset:{},classList:{toggle:noop},children:[],ownerDocument:document,
      firstChild:{getBoundingClientRect:()=>({width:400})},lastChild:{},parentElement:{append:noop},
      focus:noop,prepend:noop,replaceChildren:noop,remove:noop,getAnimations:()=>[],setAttribute:noop,
      append(child){this.children.push(child)},showModal(){this.open=true},
      close(){this.open=false;this.dispatchEvent(new Event('close'))},
      querySelector:element,querySelectorAll:()=>[]
    })
  }
  function $(key){
    if(!nodes.has(key))nodes.set(key,element())
    return nodes.get(key)
  }
  const gear=element(),canvas=$('world'),content=$('content')
  $('options').innerHTML=options
  $('options').content={querySelector:()=>({innerHTML:quality})}
  $('pauseMenu').innerHTML=pause
  for(const id of ['loadout','summonWheel'])$(id).querySelectorAll=()=>Array.from({length:8},element)
  Object.assign(document,{fullscreenEnabled:false,hidden:false,referrer:'',createElement:element,
    getElementById:id=>['garage','map','rob'].includes(id)?null:$(id),
    querySelector:q=>q==='#loginLink'?$('loginLink'):null,
    querySelectorAll:q=>q.endsWith('.settings')?[gear]:[]})
  // Recreate fresh form controls from the shipped template on every open.
  Object.defineProperty(content,'innerHTML',{set(markup){
    for(const m of markup.matchAll(/\bid="([^"]+)"/g))nodes.set(m[1],element())
    inputs=Array.from(markup.matchAll(/<(?:select|input)\b[^>]*data-setting="([^"]+)"[^>]*>/g),m=>
      Object.assign(element(),{dataset:{setting:m[1]},type:m[0].match(/type="([^"]+)"/)?.[1]}))
  }})
  content.querySelectorAll=q=>q==='[data-setting]'?inputs:[]

  function createView(canvas,options){
    live=options
    let ratio=0
    const renderer={getPixelRatio:()=>ratio,setDrawingBufferSize(w,h,r){
      ratio=r;canvas.width=Math.floor(w*r);canvas.height=Math.floor(h*r)
      uploads.push([canvas.width,canvas.height])
    }}
    const {resize,syncSize}=dimensions.runInNewContext({renderer,canvas,options,qualityName,ultraRatio,
      min:Math.min,devicePixelRatio:1.5,innerWidth:1920,innerHeight:1080,camera:{updateProjectionMatrix:noop}})
    return Promise.resolve({ready,waitForAssets:()=>ready,metrics:{},resize,
      render(t,dt,state,me,view){
        assert.equal(view.settings,options)
        syncSize()
        seen.push({value:options.quality,size:[canvas.width,canvas.height],hp:me?.hp})
      }})
  }
  class Socket{
    static OPEN=1
    constructor(){this.readyState=1;sockets.push(this);socket=this}
    send(raw){sent.push(JSON.parse(raw))}
    close(){this.readyState=3;this.onclose()}
    receive(packet){return this.onmessage({data:JSON.stringify(packet)})}
  }
  const storage={getItem:key=>data.get(key)??null,setItem:(key,v)=>data.set(key,v)}
  const ctx=createContext({window,document,URL,WebSocket:Socket,AbortSignal,
    location:new URL('https://local.invalid/'+(mode==='profile'?'':'?guest=1')),
    performance:{now:()=>now},navigator:{connection:{saveData:true}},
    localStorage:storage,sessionStorage:{getItem:noop,removeItem:noop},
    innerWidth:1920,innerHeight:1080,requestAnimationFrame:fn=>raf=fn,
    setInterval:noop,setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout:fn=>timers.delete(fn),
    console:{error(e){throw e}},require:id=>id==='./view.js'?{createView}:modules[id],
    fetch:async url=>{
      // Simulate an older identity response with an obsolete quality field.
      const responses={'/healthz':{ok:true},'/auth/visit':{enabled:true,signedIn:mode==='login',preferences:{quality:'high'}},
        '/auth/ticket':mode==='login'?{ticket:'mock-ticket'}:{}}
      assert.ok(Object.hasOwn(responses,url))
      return {ok:true,json:async()=>responses[url]}
    }})
  intro.runInContext(ctx)
  ctx.tnIntro=window.tnIntro
  assert.equal($('bootQuality').value,Object.hasOwn(sizes,data.get('tn-quality'))?data.get('tn-quality'):'mid')
  if(bootChoice){$('bootQuality').value=bootChoice;$('bootQuality').oninput()}
  game.runInContext(ctx)
  await flush()
  function render(value,hp){
    const before=seen.length
    raf(now+=16)
    assert.equal(seen.length,before+1)
    assert.deepEqual(seen.at(-1),{value,size:sizes[value],hp})
    assert.ok(!Object.hasOwn(JSON.parse(data.get('tn-options')),'quality'))
  }
  function input(key,value){
    const el=inputs.find(e=>e.dataset.setting===key)
    const field=el.type==='checkbox'?'checked':'value'
    if(value!==undefined){el[field]=value;el.oninput()}
    return el[field]
  }
  function key(code){
    for(const type of ['keydown','keyup'])document.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code,key:code}))
  }
  const world=new World(),player=world.add('p1','測試')
  let tick=0
  function snapshot(hp,full=false){
    player.hp=hp
    socket.receive({type:'frame',tick:++tick,full,players:world.snapshot().players,events:[],online:[player.id]})
  }
  async function enter(retry=false){
    if(retry){
      socket.close()
      const reconnect=[...timers].find(([,ms])=>ms===900)
      assert.ok(reconnect)
      reconnect[0]()
    }else{
      $('name').value='測試'
      $('quick').onclick()
    }
    await flush()
    await socket.onopen()
    const join=sent.at(-1)
    assert.equal(join.type,'join')
    assert.equal(join.profile,mode==='profile')
    assert.equal(join.siteTicket,mode==='login'?'mock-ticket':undefined)
    assert.equal(join.receipt,mode==='profile'?'saved-profile':undefined)
    assert.equal(join.resume,retry?'same-room':undefined)
    assert.equal('quality' in join,false)
    socket.receive({type:'welcome',id:player.id,code:'007',resume:'same-room',profile:join.profile})
    snapshot(100,true)
  }
  async function leave(){
    key('Escape')
    await $('saveExit').onclick()
    assert.equal(sent.at(-1).type,'quit')
    await socket.receive({type:'left'})
    assert.equal($('menu').hidden,false)
  }
  return {$,gear,input,enter,leave,snapshot,key,render,sockets,uploads,live,finishAssets}
}

test('the shipped quality selector lists four modes with Standard selected',()=>{
  assert.deepEqual(Array.from(quality.matchAll(/value="(\w+)"[^>]*>([^<]+)/g),m=>[m[1],m[2]]),
    [['ultraLow','極致流暢'],['low','流暢'],['mid','標準'],['high','極致畫質']])
  assert.match(quality,/value="mid" selected/)
})

for(const [mode,old] of [['guest','high'],['login','low'],['profile','ultraLow']]){
  test(mode+' · manual quality survives respawn and reconnect, is remembered on leave and reload',async()=>{
    const prefs={quality:old,stats:true,volume:29,sensitivity:7,ui:1.1,contrast:true,keys:{KeyY:'BracketLeft'},keyVersion:4}
    const backup=JSON.stringify({rev:17,receipt:'saved-profile'})
    const data=new Map([['tn-options',JSON.stringify(prefs)],['tn-save','untouched'],['tn-save-v2',backup]])
    const page=await visit(data,mode)
    const {$,gear,input,key,render}=page
    assert.deepEqual(page.uploads,[sizes.mid])
    render('mid')
    if(mode==='login')assert.equal($('loginLink').textContent,'帳號與登出')
    gear.onclick()
    assert.equal(input('quality'),'mid')
    assert.equal(input('volume'),29)
    assert.equal(input('stats'),false)
    input('volume','47')
    input('quality','ultraLow')
    $('back').onclick()
    render('ultraLow')
    await page.enter()
    render('ultraLow',100)
    key('BracketLeft')
    assert.equal(page.live.firstPerson,true)
    render('ultraLow',100)
    key('Escape')
    assert.equal($('panel').open,true)
    $('pauseSettings').onclick()
    assert.equal(input('quality'),'ultraLow')
    input('stats',true)
    assert.equal(page.live.stats,true)
    assert.ok(!Object.hasOwn(JSON.parse(data.get('tn-options')),'stats'))
    for(const value of ['low','mid','ultraLow','high']){
      input('quality',value)
      render(value,100)
      assert.equal(page.sockets.length,1)
    }
    $('back').onclick()
    $('resume').onclick()
    assert.equal($('panel').open,false)
    key('Escape')
    $('pauseSettings').onclick()
    assert.equal(input('quality'),'high')
    $('close').onclick()
    page.snapshot(0)
    render('high',0)
    page.snapshot(100)
    render('high',100)
    await page.enter(true)
    render('high',100)
    await page.leave()
    assert.equal(page.live.stats,false)
    assert.equal($('stats').hidden,true)
    render('high')
    gear.onclick()
    assert.equal(input('quality'),'high')
    $('back').onclick()
    await page.enter()
    render('high',100)
    await page.leave()
    gear.onclick()
    input('quality','low')
    $('back').onclick()
    render('low')
    const saved=JSON.parse(data.get('tn-options'))
    assert.equal(saved.volume,47)
    for(const k of ['sensitivity','ui','contrast','keys'])assert.deepEqual(saved[k],prefs[k])
    assert.equal(data.get('tn-save'),'untouched')
    assert.equal(data.get('tn-save-v2'),backup)
    const fresh=await visit(data,mode)
    assert.equal(data.get('tn-quality'),'low')
    fresh.render('low')
    assert.deepEqual(fresh.uploads,[sizes.low])
    assert.equal(fresh.live.volume,47)
    assert.equal(fresh.live.firstPerson,true)
  })
}

test('device quality restores before scene creation, ignores invalid settings, and accepts a boot override',async()=>{
  for(const q of ['high','low','ultraLow','mid']){
    const data=new Map([['tn-quality',q]])
    const page=await visit(data,'guest')
    page.render(q)
    assert.deepEqual(page.uploads,[sizes[q]])
  }
  const invalid=await visit(new Map([['tn-quality','unknown']]),'guest')
  invalid.render('mid')
  const data=new Map([['tn-quality','high']])
  const page=await visit(data,'guest','low')
  page.render('low')
  assert.equal(data.get('tn-quality'),'low')
})

test('a quality choice made on the loading screen reaches the first buffer and the lobby gear',async()=>{
  const page=await visit(new Map(),'guest','ultraLow')
  assert.deepEqual(page.uploads,[sizes.ultraLow])
  page.render('ultraLow')
  page.gear.onclick()
  assert.equal(page.input('quality'),'ultraLow')
})

test('while assets are pending, an early join waits and a newly selected quality applies immediately',async()=>{
  const page=await visit(new Map(),'guest',undefined,true)
  page.render('mid')
  page.$('name').value='測試'
  page.$('quick').onclick()
  const select=page.$('bootQuality')
  select.value='ultraLow'
  select.oninput()
  page.render('ultraLow')
  await flush()
  assert.equal(page.sockets.length,0)
  page.finishAssets()
  await flush()
  assert.equal(page.sockets.length,1)
  page.render('ultraLow')
})
