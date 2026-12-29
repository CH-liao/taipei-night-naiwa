// Local, single-guest browser runs only. No browser protocol, existing user profile or persistence.
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {createServer} from 'node:http'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'
import {randomUUID} from 'node:crypto'
const [dir,mode='base',size='720',times='1',duration='30',out='evidence/smooth']=process.argv.slice(2)
const w=+size===720?1280:1920,h=+size,root=resolve(dir)
if(!process.env.TEMP||![720,1080].includes(h))throw Error('Use a session TEMP and 720 or 1080')
const read=f=>readFileSync(join(root,f)),manifest=JSON.parse(read('dist/manifest.json'))
const {multiplayer}=await import(pathToFileURL(join(root,'network.js')))
const {revisionOfSources}=await import(pathToFileURL(join(root,'release.js')))
if(revisionOfSources()!==manifest.release)throw Error('Build the tested revision first')
mkdirSync(out,{recursive:true})
function rawBanner(){
 const src=read('dist/game.js').toString()
 return src.startsWith('if(globalThis.tnIntro?.active)await')?src.split('\n')[0]:''
}
const variant=mode.split('-')[0]
const canopy=variant==='descent'?await import('./descent-replay.js'):null
const recorded=canopy?JSON.stringify(canopy.descentFrames()):''
const fixture=canopy?canopy.descent:['replay','tour','shelter'].includes(variant)?(await import('./smooth-replay.js'))[variant]:null
const capture=mode.endsWith('-pictures')
const output=await build({absWorkingDir:root,entryPoints:['public/game.js'],bundle:true,write:false,minify:true,format:'esm',banner:{js:rawBanner()},define:{__TN_RELEASE__:JSON.stringify(manifest.release)},plugins:[{name:'observe',setup(b){
 b.onLoad({filter:/[\\/]public[\\/](view|game)\.js$/},({path})=>{
 let src=readFileSync(path,'utf8')
 if(path.endsWith('view.js')){
 src=src.replace(/const ready=new Promise[^\n]+/,m=>m+';ready.then(()=>{window.lab.assets=performance.now()},()=>{})')
 .replace('const gl=renderer.getContext()',m=>m+';const extInfo=gl.getExtension("WEBGL_debug_renderer_info");window.lab.gpu=extInfo&&gl.getParameter(extInfo.UNMASKED_RENDERER_WEBGL)')
 } else src=src.replace('monitor(trace,canvas)',m=>m+';window.lab.module=performance.now()')
 .replace('const notice=document.createElement(\'div\')',m=>'window.lab.created=performance.now();window.lab.options=options;window.lab.scene=scene;'+m)
 .replace('trace.sample(ms,begin', 'window.track(ms,begin,me,scene.metrics,view,canvas);trace.sample(ms,begin')
 if(fixture&&path.endsWith('game.js')){
   const anchor='scene.render(ms/1000,dt,state,me,view)'
   if(!src.includes(anchor))throw Error('missing draw call')
   src='const route=('+fixture.toString()+')('+recorded+');let drawAt;\n'+src.replace(anchor,`if(!me){${anchor}}else{
    drawAt??=ms
    const at=window.clipTime(ms-drawAt),take=route(at,state,me,view,options,scene)
    scene.render(ms/1000,dt,take.state,take.me,take.view)
    window.lab.cut=take.name
    window.snap(at,canvas,take.name)
   }`)
 }
 return {contents:src,loader:'js'}
 })
}}]})
const raw=new Map([['/game.js',output.outputFiles[0].contents],['/style.css',read('dist/style.css')]])
for(const name of Object.keys(manifest.files))if(name.endsWith('.mp4')||name==='intro.js')raw.set('/'+name,read('dist/'+name))
const assets=new Map([...raw].map(([name,data])=>[name,name.endsWith('mp4')?data:gzipSync(data)]))
const host='127.0.0.1',port=Number(process.env.BENCH_PORT||3466)
let current
const server=createServer(async(req,res)=>{
 if(req.headers.host!==host+':'+port||!current)return res.writeHead(403).end()
 const path=req.url.split('?')[0]
 if(path==='/version'||path==='/healthz')return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({ok:true,release:manifest.release,protocol:3,format:2,recovery:false}))
 if(path.startsWith('/snap/'+current.token+'/')&&capture&&req.method==='POST'&&req.headers.origin==='http://'+req.headers.host){
   const file=path.split('/').at(-1)
   if(!/^[a-zA-Z0-9-]+$/.test(file))return res.writeHead(403).end()
   const data=[];for await(const chunk of req)data.push(chunk)
   writeFileSync(join(out,current.id+'-'+file+'.jpg'),Buffer.concat(data));return res.end('ok')
 }
 if(path==='/result/'+current.token&&req.method==='POST'&&req.headers.origin==='http://'+req.headers.host){
   let body='';for await(const s of req){body+=s;if(body.length>16000000)return res.writeHead(413).end()}
   res.end('ok');current.done(JSON.parse(body));return
 }
 if(path==='/')return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}).end(read('dist/index.html').toString().replace('<head>','<head><script src="/observe.js"></script>'))
 if(path==='/observe.js')return res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'}).end('('+client.toString()+')('+JSON.stringify(current)+')')
 if(!assets.has(path))return res.writeHead(404).end()
 const data=assets.get(path)
 // Error isolation only. Hold this test response back so a busy render
 // task cannot pre-empt the 404 / invalid-bitstream event under test.
 if(path==='/game.js'&&['missing','corrupt'].includes(current.variant))
   await new Promise(resolve=>setTimeout(resolve,850))
 if(path.endsWith('mp4')){
  current.requests++
  if(current.variant==='missing')return res.writeHead(404).end()
  if(current.variant==='corrupt')return res.writeHead(200,{'Content-Type':'video/mp4'}).end('invalid video')
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'')
  const from=range?+range[1]:0,to=range?.[2]?+range[2]:data.length-1
  const bytes=data.subarray(from,to+1)
  current.bytes+=bytes.length
  if(range)res.setHeader('Content-Range','bytes '+from+'-'+to+'/'+data.length)
  res.writeHead(range?206:200,{'Content-Type':'video/mp4','Content-Length':bytes.length,'Cache-Control':'public,max-age=31536000,immutable','Accept-Ranges':'bytes','ETag':'"'+path.slice(7,-4)+'"'})
  return res.end(bytes)
 }
 if(raw.has('/intro.js')){
  const etag='W/"'+manifest.files[path.slice(1)]+'"'
  res.setHeader('ETag',etag)
  if(req.headers['if-none-match']===etag)return res.writeHead(304,{'Cache-Control':'no-cache'}).end()
 }
 res.writeHead(200,{'Content-Encoding':'gzip','Content-Length':data.length,'Content-Type':path.endsWith('.css')?'text/css':'text/javascript','Cache-Control':'no-cache'})
 res.end(data)
})
const game=multiplayer(server,null,{release:manifest.release})
await new Promise(r=>server.listen(port,host,r))
function client(config){
 const media=['video','trial','automatic','missing','corrupt','blocked','slow','blur','skip','cover'].includes(config.variant)
 const lab=window.lab={video:window.__TN_INTRO_METRICS__={disable:!media},long:[],errors:[],samples:[]}
 // A profile with reduced motion remains the default for normal play. The
 // controlled video comparison emulates a separate, motion-enabled viewer.
 const match=window.matchMedia.bind(window)
 lab.reducedMotion=match('(prefers-reduced-motion: reduce)').matches
 if(media||config.variant==='off')window.matchMedia=q=>q==='(prefers-reduced-motion: reduce)'?{matches:false}:match(q)
 lab.network=navigator.connection?.effectiveType
 if(media||config.variant==='off')Object.defineProperty(navigator,'connection',{value:{effectiveType:config.variant==='slow'?'2g':'4g',downlink:25,rtt:20,saveData:false}})
 const native=console.error
 console.error=(...args)=>{if(lab.errors.length<8)lab.errors.push(String(args[0]).slice(0,500));native(...args)}
 const start=()=>performance.now()
 let video
 function mediaState(){
   const v=video??document.querySelector('video')
   if(!v)return null
   return {attached:v.isConnected,sourceAttribute:v.hasAttribute('src'),historicalURL:!!v.currentSrc,
     paused:v.paused,network:v.networkState,ready:v.readyState,time:v.currentTime,frames:v.getVideoPlaybackQuality?.().totalVideoFrames}
 }
 // Record the first enabled, hit-testable join button, separately from
 // a rendered frame, critical readiness and successful character input.
 lab.hiddenDuring=document.hidden
 document.addEventListener('visibilitychange',()=>{if(document.hidden)lab.hiddenDuring=true})
 function inspectEntry(){
   video??=document.getElementById('introVideo')
   const join=document.getElementById('create')
   if(lab.module&&join?.onclick&&!join.disabled&&!window.tnIntro?.active){
     const r=join.getBoundingClientRect()
     if(r.width&&r.height&&join.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))){
       lab.interactive=start()
       if(config.early)enter()
       return
     }
   }
   if(!lab.join&&!stopped)requestAnimationFrame(inspectEntry)
 }
 function enter(){
   document.getElementById('name').value='單人量測'
   lab.join=start()
   const create=document.getElementById('create')
   create.click()
   lab.accepted=create.disabled
 }
 requestAnimationFrame(inspectEntry)
 let stopped=false,prev,playAt,stage,lastTurn=0
 localStorage.setItem('tn-options',JSON.stringify({mute:!['blocked','automatic'].includes(config.variant),volume:28,quality:config.variant==='reference'?'mid':'low'}))
 // A/B requests start without a recent failure. Cover trials deliberately
 // exercise the opposite path. All storage belongs to this temporary profile.
 if(config.variant==='cover')localStorage.setItem('tn-intro-degraded',String(Date.now()))
 else localStorage.removeItem('tn-intro-degraded')
 if(config.variant==='blocked')HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('blocked','NotAllowedError'))
 if(['skip','blur'].includes(config.variant))document.addEventListener('readystatechange',()=>{
   if(document.readyState!=='interactive')return
   if(config.variant==='blur')window.dispatchEvent(new Event('blur'))
   else document.getElementById('intro')?.requestClose()
 })
 window.addEventListener('error',e=>lab.errors.push(e.message))
 window.addEventListener('unhandledrejection',e=>lab.errors.push(''+e.reason))
 new PerformanceObserver(list=>{for(const e of list.getEntries())lab.long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})
 const pictures=[],seen=new Set()
 let previous=-1
 // Identical poses for each A/B screenshot, even if one side misses a
 // display refresh. Never quantise the measured, non-capture runs.
 window.clipTime=at=>{
   if(!config.capture)return at
   const start=Math.floor(at/2500)*2500
   for(const offset of [350,1220,2070]){
     const mark=start+offset
     if(previous<mark&&mark<=at){previous=mark;return mark}
   }
   previous=at
   return at
 }
 window.snap=(at,canvas,name)=>{
   if(!config.capture)return
   const index=Math.floor(at/2500),phase=at%2500
   const k=name+'-'+(phase<920?'a':phase<1740?'b':'c')
   if(seen.has(k)||index>=12||phase<350||phase>=920&&phase<1220||phase>=1740&&phase<2070)return
   seen.add(k)
   pictures.push(new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95)).then(body=>fetch('/snap/'+config.token+'/'+k,{method:'POST',body})))
 }
 const end=async why=>{
  if(stopped)return
  stopped=true
  const {scene,options,...data}=lab
  const v=video??document.querySelector('video')
  data.mediaEnd=mediaState()
  data.sourceAttribute=!!v?.hasAttribute('src')
  // Chrome can retain the last URL in currentSrc on a detached, empty
  // element. Check the resource selection, clock and decoder, not just text.
  data.released=[data.mediaJoin,data.mediaEnd].every(s=>!s||(!s.attached&&!s.sourceAttribute&&s.paused&&
    s.network===HTMLMediaElement.NETWORK_EMPTY&&s.ready===HTMLMediaElement.HAVE_NOTHING&&s.time===0&&!s.frames))
  Object.assign(data,{why,width:innerWidth,height:innerHeight,dpr:devicePixelRatio,quality:options?.quality,frames:v?.getVideoPlaybackQuality()?.totalVideoFrames,playing:!!v&&!v.paused,src:!!v?.currentSrc,hidden:document.hidden,agent:navigator.userAgent,error:document.getElementById('error')?.textContent,assetsBytes:performance.getEntriesByType('resource').map(r=>[r.name.split('/').at(-1),r.transferSize])})
  await Promise.all(pictures)
  fetch('/result/'+config.token,{method:'POST',body:JSON.stringify(data)})
 }
 setTimeout(()=>end('timeout'),config.ms+32000)
 window.track=(ms,begin,me,m,view,canvas)=>{
  if(stopped)return
  if(!lab.first){
    lab.first=start();lab.initial=[lab.options.quality,canvas.width,canvas.height]
    if(lab.options.quality!==config.quality){const pick=document.getElementById('bootQuality');if(pick){pick.value=config.quality;pick.dispatchEvent(new Event('input'))}else{lab.options.quality=config.quality;lab.scene.resize()}}
  }
  if(!me){
    if(!lab.lobby&&!window.tnIntro?.active)lab.lobby=start()
    if(!lab.join&&!config.early&&lab.assets&&lab.lobby)enter()
    return
  }
  if(!playAt){
    playAt=ms;lab.control=start();lab.mediaJoin=mediaState();lab.draw=[canvas.width,canvas.height];prev=ms;lab.firstMetrics={...m}
    if(config.early){
      lab.spawn={x:me.x,z:me.z}
      document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD',cancelable:true}))
    }
    return
  }
  if(config.early&&!lab.moved&&Math.hypot(me.x-lab.spawn.x,me.z-lab.spawn.z)>.025){
    lab.moved=start()
    document.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'}))
  }
  const at=ms-playAt
  if(ms>prev)lab.samples.push([Math.round(at),+(ms-prev).toFixed(2),+(start()-begin).toFixed(2),m.calls,m.triangles,m.geometries,m.textures,Math.round(m.heap),canvas.width,canvas.height,Math.round(m.build||0),lab.cut??'street'])
  prev=ms
  // Fixed spawn for startup A/B. Endurance runs send movement through
  // the actual document handlers. Fixture routes supply their own poses.
  if(config.variant==='endurance'||config.variant==='endurance-stride'){
    const p=view.pos??me
    let phase=Math.floor(at/2500)%4
    if(config.variant==='endurance-stride'){
      // Follow the open sidewalk outside the shop instead of continuing
      // to walk against its counter or an occupied parking space.
      phase=stage??1
      if(at-lastTurn>3000||phase===1&&p.x>=20||phase===3&&p.x<=12)phase=4-phase
    }
    if(lab.pos)lab.travel+=Math.hypot(p.x-lab.pos.x,p.z-lab.pos.z)
    else lab.travel=0
    lab.pos={x:p.x,z:p.z}
    lab.distanceByMinute??=[]
    lab.distanceByMinute[Math.min(9,Math.floor(at/60000))]=Math.round(lab.travel)
    if(phase!==stage){
      if(stage!=null)document.dispatchEvent(new KeyboardEvent('keyup',{code:['KeyW','KeyD','KeyS','KeyA'][stage]}))
      stage=phase;lastTurn=at
      document.dispatchEvent(new KeyboardEvent('keydown',{code:['KeyW','KeyD','KeyS','KeyA'][stage]}))
    }
  }
  if(at>=config.ms)end('ok')
 }
}
const round=x=>Math.round(x*100)/100
function stats(rows){
 const list=i=>rows.map(r=>r[i]).sort((a,b)=>a-b),dt=list(1),n=dt.length
 const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,q=(p,a=dt)=>a[Math.ceil(p*n)-1]
 return {n,fps:round(1000/avg(dt)),low:round(1000/avg(dt.slice(-Math.ceil(n*.01)))),p95:q(.95),p99:q(.99),max:dt.at(-1),over100:dt.filter(t=>t>100).length,cpu:q(.5,list(2)),calls:q(.5,list(3)),triangles:q(.5,list(4)),geo:q(1,list(5)),textures:q(1,list(6)),heap:q(1,list(7)),build:q(1,list(10))}
}
const stamp=randomUUID()
for(let i=0;i<Number(times);i++){
 const pair=mode==='intro',check=mode==='safety',early=mode==='entry'
 const variant=early?['off','video','cover'][Math.floor(i/2)%3]:check?['automatic','blur','skip','missing','corrupt','blocked','slow','cover'][i%8]:pair?['off','video'][Math.floor(i/2)%2]:mode
 const quality=mode==='ultraLow'||mode.startsWith('endurance')||mode==='trial'||mode.includes('-ultra')?'ultraLow':pair||check||early||mode==='cover'||mode==='baseline'||mode==='reference'?'mid':'low'
 // Never let the previous scenario's immutable 200 hide a real 404 or a corrupt response.
 const cold=check||!(i%2),profile=join(process.env.TEMP,'chrome-'+stamp+'-'+(check?i:Math.floor(i/2)))
 const id=[manifest.release,mode,h,Date.now(),i,cold?'cold':'warm'].join('-')
 const token=randomUUID(),ms=Number(duration)*1000
 const promise=new Promise(done=>current={id,capture,early,quality,variant,ms,token,done,requests:0,bytes:0})
 const child=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
 ['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-sync','--disable-extensions','--enable-precise-memory-info','--force-device-scale-factor=1','--window-size='+(w+22)+','+(h+98),'--user-data-dir='+profile,'http://'+host+':'+port+'/?guest=1'],{stdio:'ignore',windowsHide:true})
 let timer
 try{
 const result=await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('browser timed out')),ms+78000);child.on('error',reject)})])
 const {bytes,requests}=current
 const summary={id,variant,cold,bytes,requests,why:result.why,width:result.width,height:result.height,draw:result.draw,created:result.created,first:result.first,lobby:result.lobby,assets:result.assets,join:round(result.control-result.join),video:result.video,...stats(result.samples),errors:result.errors.slice(0,3)}
 if(fixture)summary.scenes=Object.fromEntries([...new Set(result.samples.map(row=>row[11]))].map(name=>[name,stats(result.samples.filter(row=>row[11]===name))]))
 writeFileSync(join(out,id+'.json'),JSON.stringify({summary,result}))
 console.log(JSON.stringify({...summary,scenes:Object.keys(summary.scenes??{}).length}))
 if(result.errors.length||result.why!=='ok'||result.width!==w||result.height!==h)throw Error('Invalid dimensions or browser failure')
 if(result.hiddenDuring||result.playing||!result.released||result.sourceAttribute)throw Error('Visibility or media release')
 if(early&&(!result.accepted||!result.moved||result.control<result.assets))throw Error('Early join / keyboard input not verified')
 if(check||mode==='cover'){
   const reason={blur:'ended',skip:'skip',missing:'decode-error',corrupt:'decode-error',blocked:'autoplay-blocked',slow:'ended',cover:'ended'}[variant]
   if(reason&&result.video.reason!==reason||result.playing||!result.released||!result.control||result.quality!=='mid'||
     reason==='ended'&&result.video.mediaTime<4.99)throw Error('Failed media recovery '+variant)
 }
 }finally{clearTimeout(timer);child.kill();await new Promise(r=>setTimeout(r,1200))}
}
server.close()
await game.drain()
process.exit()
