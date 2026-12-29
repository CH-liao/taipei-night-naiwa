// Loopback-only performance harness. No files in dist, gameplay sources,
// databases, browser accounts or external services are used for recording.
// node tools/world-bench.js <baseline directory> [--check]
// 4031 = baseline, 4032 = new. Compare one foreground tab at a time.
// --port=4051 --out=evidence/vehicle-feel/browser selects 4051 + 4052.
// Expanded baselines also support vehicle routes. Older builds use city only.
// ?case=city&peers=8&run=1 or ?case=jet (road, river, hill, call, cycle).
// ?case=manual&guest=1 leaves the real lobby open for manual local tests.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {existsSync,readFileSync,mkdirSync,writeFileSync,appendFileSync} from 'node:fs'
import {join,resolve,relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {once} from 'node:events'

const base=process.argv.slice(2).find(s=>!s.startsWith('--'))
if(!base||resolve(base)===process.cwd())throw Error('Supply a separate checkout of the baseline as the first argument')
const option=name=>process.argv.slice(2).find(s=>s.startsWith('--'+name+'='))?.slice(name.length+3)
const firstPort=Number(option('port')??(process.env.ROUND_O?3068:4031))
if(!Number.isInteger(firstPort)||firstPort<1024||firstPort>65534)throw Error('Invalid first loopback port')
const outputDir=option('out')??(process.env.ROUND_O?'evidence/review-o/browser':'evidence/world-expansion/browser')
if(!/^evidence(?:\/[a-z0-9_-]+)+$/i.test(outputDir))throw Error('Use --out=evidence/<folder> with forward slashes')
const columns=['phase','ms','dt','frameCPUms','calls','triangles','geometries','textures',
  'players','x','y','z','speed','tick','syncHz','hp','heapBytes','cameraYaw','inVehicle','cityCPUms','pendingSectors','buildMs','inactiveSupplies']
// Keep the original sample schema and summaries intact. Parallel rows share
// the same index as samples.rows. Null indicates unavailable (not zero).
const traceColumns=['callbackMs','callbackDeltaMs','rafLagMs','rafWaitMs','outsideFrameMs','predictMs','renderMs',
  'visible','focused','timerCount','timerGapMs','snapshots','snapshotAgeMs','tickJump','gameDtMs',
  'serverX','serverY','serverZ','predX','predY','predZ','drawX','drawY','drawZ','drawYaw',
  'predictionVsSnapshotM','drawVsSnapshotM','drawVsPredictionM','drawStepM','drawYawStepRad','cameraStepM','drawResidualM','sectorTotalMs','sectorsAdded','sectorsRemoved']
// Isolated visitor camera survey. These positions are staged in a single
// local private room. Export the game's canvas only, never names or codes.
// Survey cuts and JPEG capture must not be counted as timed driving runs.
const survey=[
  ['station',43,-485,Math.PI],['office',672,-192,2.28],['cinema',-640,48,2.7],
  ['market',-512,-447,0],['mountain',659,578,1.45],['airport',717,-739,0],
  ['park',-245,216,-.84],['hills',-832,-720,1.02],['industry',720,288,Math.PI/2],
  ['express',-448,-766,.05],['home',340,736,1.13],['port',-217,746,-1.57],
  ['bridge',-160,-480,1.75,-.12,6],['hangar',717,-724,0],['ramp',720,-198,Math.PI],
  ['factory',768,277,-2.12],['terminal',415,-719,-.17],['river',-105.1,-740,-1.65],
  ['crossing',0,0,-.85],['tower',556,-6,Math.PI],['service',604,-746,0],['below',-88,-480,1.55,-.04,0]
]
const apronViews=[
  ['forecourt',440,-669,Math.PI,.05],['gangway',323,-675,Math.PI,.095],
  ['nose',339,-705,-1.24,.03],['airliner',313,-728,-.32,.05],['portWing',280,-721,.595,.04],
  ['turbine',310,-704,-1.22,-.05],['service',289,-705,.83,.02],
  ['stairs',323,-684,Math.PI,.19],['cabin',313,-693.5,-Math.PI/2,-.045],
  ['garage',720,-245,0,-.07,-4.2],['port',-214,745,1.7],['courtyard',720,281,1.18],
  ['arrival',445,-747,0],['tree',-280,219,1.35],['birdseye',321,-726,-.52,-.65,32]
]
const sideViews=[
  ['departures',433,-708,-.67,.03],['rail',43,-501,Math.PI,.07],['cityHall',683,-205,1.08,-.025],
  ['orders',-516.5,-441,-1.4,-.087],['browse',-513,-417,Math.PI,-.07],['kitchens',-508,-336,1.4,-.035],
  ['workshop',721,270,Math.PI,-.05],['cargo',-227,754,-1.48],['harbour',-209,746,-1.43,-.045],
  ['garden',351,721,-.55],['hotels',-792,-726,-.43],['lookout',940,923,Math.PI],
  ['storefront',-664,55,2.36],['bank',-247,227,.3],['basement',720,-209,Math.PI,-.14,-2.3],
  ['screen',-448,240,0,-.05,8],['rooftops',669,-131,1.63,-.52,83]
]
// Single-guest inspection only. The first view is composed at 20:18
// along the Shilin aisle. Camera overrides exist only in this local bundle.
const futureViews=[
  ['glass',672,-202,Math.PI,.328],['style',672,-64,.052,.304],['film',-704,-88,0,.182],
  ['thermal',-896,-819.23,0,.061],['charge',-280,329,Math.PI,-.052],
  ['dispatch',916,279,2.649,.078],['ribs',-444,219,.021,.194,0],
  ['hall',43,-479,Math.PI,.194],['container',-529,454,.023,.082],
  ['alley',454,715,Math.PI,-.025],['express',-448,204,.009,.062,8],
  ['runway-side',445,-668,Math.PI,.16],['marketRows',-519,-441,-.47,.03],
  ['wharf',-499.7,708.2,Math.PI,0],['ridge',669,-131,1.63,-.52,83]
]
const oxViews=[
  ['market',3.78,1.93,1.67],['front',2.4,1.15,.93],['face',.88,1.57,1.55],
  ['profile',2.19,1.19,.93,Math.PI/2],['back',2.22,1.32,.91,Math.PI],
  ['sidearm',2.07,1.33,1.01,-.58],['rifle',2.25,1.3,1.1,1.03],
  ['crouch',1.98,1.02,.81,.84],['rotary',2.25,1.47,.98,-.55],
  ['shoulder'],['scope'],['hands'],['unarmed']
].map(([name,d,y,h,angle=0])=>[name,-512,-447,Math.PI-(name==='market'?.32:0),-.04,null,d,y,h,angle])
const stalls=[
  ['rain-2253',-518,-416,-2.82,-.036],['counter',-520.14,-440,-Math.PI/2,-.16],
  ['alarm',-520.14,-440,-Math.PI/2,-.16],['away',-520.14,-440,-Math.PI/2,-.16],
  ['return',-520.14,-440,-Math.PI/2,-.16],['east',-505,-440,Math.PI/2,-.08],
  ['side',-775,-331,-2.17,-.08],['side-east',-762,-337,.97,-.07],
  ['revisit',-520.14,-440,-Math.PI/2,-.16],['queue',-513,-432,-.92,-.05]
]
const models=['tank','apc','military','gunship','jet','stealth','vtol','hoverbike','mech','railtank','spider','skyfort','ufo2','jet','sport','apex','vtol','heli','mech','spider','b2','vtol','ufo2','ufo','sedan','boat','heli','mech','skyfort','spider','jet','sport','ufo2','tank']
const views=['front','profile','rear','top','cockpit','detail','distance']
const cases={
  ...Object.fromEntries(models.map((model,i)=>['arm'+i,{model,seconds:9,peers:1,phases:views}])),
  hop:{seconds:8,peers:1,phases:['land'],photos:[['jump1',900],['jump2',1600],['jump3',2290]]},
  lift:{seconds:8,peers:1,phases:['release'],photos:[['walk',900],['sprint',2760],['jump',4800],['stand',7150]]},
  pedal:{seconds:10,peers:1,phases:['stop'],photos:[['go',1400],['coast',2150],['brake',2650],['park',5900],['reverse',7560],['hold',9000]]},
  stand:{seconds:26,peers:1,phases:stalls.map(s=>s[0]),survey:stalls},
  noon:{seconds:10,peers:1,phases:stalls.slice(0,4).map(s=>s[0]),survey:stalls.slice(0,4)},
  row:{seconds:14,peers:1,phases:['start','cross','last']},
  bays:{seconds:39,peers:1,phases:futureViews.map(s=>s[0]),survey:futureViews},
  rain:{seconds:39,peers:1,phases:futureViews.map(s=>s[0]),survey:futureViews},
  ox:{seconds:34,peers:1,phases:oxViews.map(s=>s[0]),survey:oxViews},
  side:{seconds:45,peers:1,phases:sideViews.map(s=>s[0]),survey:sideViews},
  trip:{seconds:66,peers:1,phases:['ximen','industry','xinyi','airport']},
  rush:{seconds:24,peers:1,phases:['dinner','shoot','turn','mixed','retreat','exit']},
  lane:{seconds:12,peers:1,phases:['dinner','stalls','exit']},
  cabin:{seconds:9,peers:1,phases:['aisle','return']},
  gate:{seconds:40,peers:1,phases:apronViews.map(s=>s[0]),survey:apronViews},
  dusk:{seconds:58,peers:1,phases:survey.map(s=>s[0]),survey},
  tour:{seconds:58,peers:1,phases:survey.map(s=>s[0]),survey},
  armor:{seconds:14,peers:1,phases:['start','traverse','salvo','cab','brake','reverse']},
  pace:{seconds:12,peers:1,phases:['start','sprint','leap','rifle','strafe','stop']},
  jump:{seconds:12,peers:1,phases:['start','sprint','leap','rifle','strafe','stop']},
  turn:{seconds:10,peers:1,phases:['start','right','brake','turn','left','stop']},
  quay:{seconds:9,peers:1,phases:['entry','swim','return','grab','stand']},
  air:{seconds:12,peers:1,phases:['tower','dive','throttle','boost']},
  salvo:{seconds:10,peers:1,phases:['aim','shot','wreck','cool']},
  strip:{seconds:12,peers:1,phases:['departure','climb','fly','pass']},
  city:{seconds:20,peers:8,phases:['enter','join','sprint','jump','shoot','look','weapons','map','mixed']},
  call:{seconds:14,peers:8,phases:['enter','menu','cancel','summon','cooldown']},
  jet:{seconds:34,peers:1,phases:['takeoff','climb','cruise','west']},
  road:{seconds:24,peers:1,phases:['ramp','accelerate','cross','express']},
  river:{seconds:28,peers:1,phases:['launch','river','bridge','waterfront']},
  cycle:{seconds:56,peers:1,phases:['dawnRain','mist','sunrise','day']},
  hill:{seconds:8,peers:1,phases:['ascent','slope','ridge','brake']}
}
const digits=n=>Number(n.toFixed(3))
function stats(values){
  if(!values.length)return null
  const a=values.slice().sort((x,y)=>x-y),pct=q=>digits(a[Math.ceil(a.length*q)-1])
  return {n:a.length,mean:digits(a.reduce((s,x)=>s+x,0)/a.length),median:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(1)}
}
function summarize(rows){
  if(!rows.length)return null
  const field=name=>rows.map(r=>r[columns.indexOf(name)])
  const dt=field('dt').sort((a,b)=>b-a)
  const fps=(q=1)=>{
    const slow=dt.slice(0,Math.ceil(dt.length*q))
    return digits(1000*slow.length/slow.reduce((sum,t)=>sum+t,0))
  }
  return {fps:fps(),low1:fps(.01),low01:fps(.001),frameMs:stats(dt),
    over33_3:dt.filter(t=>t>33.3).length,over50:dt.filter(t=>t>50).length,over100:dt.filter(t=>t>100).length,
    frameCPUms:stats(field('frameCPUms')),cityCPUms:stats(field('cityCPUms')),
    calls:stats(field('calls')),triangles:stats(field('triangles')),
    inactiveSupplies:stats(field('inactiveSupplies').filter(n=>n>=0)),
    sectorQueue:stats(field('pendingSectors').filter(n=>n>=0)),
    sectorCPUms:rows[0][20]===-1?null:stats(field('buildMs')),
    geometryCount:stats(field('geometries')),textures:stats(field('textures')),
    heapBytes:stats(field('heapBytes').filter(v=>v>0)),
    maxPlayers:Math.max(...field('players')),travelM:digits(rows.reduce((n,r,i)=>{
      const a=rows[i-1]
      return i?n+Math.hypot(r[9]-a[9],r[10]-a[10],r[11]-a[11]):0
    },0)),speed:stats(field('speed')),height:stats(field('y')),
    vehicleFrames:rows.filter(r=>r[18]).length,deadFrames:rows.filter(r=>!r[15]).length}
}

// Included only in the transient game.js bundle. Use actual WebSockets,
// game handlers and the animation clock. No WebDriver or external browser.
function client(cases,isBaseline){
  const url=new URL(location.href),kind=url.searchParams.get('case')||'city'
  if(!Object.hasOwn(cases,kind)||isBaseline&&kind!=='city')throw Error('Unsupported benchmark case')
  const {seconds,peers,phases}=cases[kind]
  const number=(key,defaultValue,min,max)=>{
    const n=Number(url.searchParams.get(key))
    return Number.isInteger(n)&&n>=min&&n<=max?n:defaultValue
  }
  const duration=1000*number('seconds',seconds,8,kind==='trip'?80:60),expected=url.searchParams.get('solo')==='1'?1:number('peers',peers,1,8)
  const convoy=kind==='road'&&expected===4&&url.searchParams.get('convoy')==='1'
  const run=number('run',1,1,9999),id=crypto.randomUUID().slice(0,6)
  const rows=[],sockets=[],pings=[],held=new Set(),events={shots:0,jumps:0,deliveries:0,full:0,peers:1,maps:0,weaponFrames:0,callFrames:0,menuFrames:0}
  // Local instrumented bundle only. Exercise the real WebGL event path,
  // never a driver reset or any change to the installed game.
  const inject=expected===1&&url.searchParams.get('fault')==='1'
  let fault=0,identity,lossTime,wasLost=false,loser
  if(inject){
    events.recoveries=[]
    canvas.addEventListener('webglcontextlost',()=>{
      wasLost=true;lossTime=performance.now()
      setTimeout(()=>loser?.restoreContext(),350)
    })
    canvas.addEventListener('webglcontextrestored',()=>events.restored=(events.restored||0)+1)
  }
  let done=false,first,prev,start,joinAt,frameAt,firstFull,readyAt,sent=0,phase=0,previous=-1,air=false,background=document.hidden,requested=false
  let stage,viewSetup,firstRender
  const trace={rows:[],lifecycle:[],tasks:[],supported:[],vehicleKind:null,ackMs:[]}
  const sentAt=new Map()
  const profiling=kind==='lane'||kind==='rush'
  let gl,gpu,query,packet=0,decoded=0
  const pending=[]
  if(profiling){
    trace.market={columns:['timestamp','prep','sight','actors','skeleton','actorCreate','city','draw','boards','boardUpdate','steam','decode','packet','programs','gpu'],rows:[]}
  }
  function beginGPU(){
    if(!gl){
      gl=canvas.getContext('webgl2')
      gpu=gl?.getExtension('EXT_disjoint_timer_query_webgl2')
      trace.market.gpuAvailable=!!gpu
    }
    if(!gpu)return
    const invalid=gl.getParameter(gpu.GPU_DISJOINT_EXT)
    while(pending.length&&(invalid||gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE))){
      const {query,row}=pending.shift()
      if(!invalid)row[14]=ms(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6)
      gl.deleteQuery(query)
    }
    if(pending.length<8){
      query=gl.createQuery()
      gl.beginQuery(gpu.TIME_ELAPSED_EXT,query)
    }
  }
  let callback,queued,submitted,renderAt,predictAt,predictMs,oldPose,oldTick,oldCamera
  let pulses=0,beat=performance.now(),maxGap=0,snapshots=0
  const ticker=setInterval(()=>{
    const now=performance.now()
    maxGap=Math.max(maxGap,now-beat);beat=now;pulses++
  },50)
  function lifecycle(e){
    if(!done)trace.lifecycle.push([ms(performance.now()),e.type,!document.hidden,document.hasFocus()])
  }
  for(const type of ['focus','blur','pageshow','pagehide'])window.addEventListener(type,lifecycle)
  for(const type of ['visibilitychange','freeze','resume'])document.addEventListener(type,lifecycle)
  function collect(entries){
    for(const entry of entries)trace.tasks.push([entry.entryType,ms(entry.startTime),ms(entry.duration),
      ms(entry.blockingDuration),ms(entry.renderStart),ms(entry.styleAndLayoutStart)])
  }
  const observers=[]
  for(const type of ['longtask','long-animation-frame']){
    if(!globalThis.PerformanceObserver?.supportedEntryTypes?.includes(type))continue
    try{
      const observer=new PerformanceObserver(list=>collect(list.getEntries()))
      observer.observe({type})
      trace.supported.push(type);observers.push(observer)
    }catch{} // unsupported telemetry must not prevent a run
  }
  document.addEventListener('visibilitychange',()=>{background||=document.hidden})
  let pressedForward,initialPosition
  const photographed=new Set()
  const pictures=[]
  function key(code,on){
    if(on===held.has(code))return
    if(cases[kind].photos)(trace.edges??=[]).push([performance.now(),code,+on])
    if(on)held.add(code);else held.delete(code)
    if(code==='KeyW'&&on&&pressedForward==null){
      const pos=view.benchPose??view.pos
      if(pos)initialPosition={x:pos.x,y:pos.y,z:pos.z}
      pressedForward=performance.now()
    }
    document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
  }
  const tap=code=>{key(code,true);key(code,false)}
  function hover(dx,dy){
    document.dispatchEvent(new MouseEvent('mousemove',{clientX:innerWidth/2+dx,clientY:innerHeight/2+dy,bubbles:true}))
  }
  function peer(k){
    const s=new WebSocket('ws://'+location.host+'/play')
    s.onopen=()=>s.send(JSON.stringify({type:'join',mode:'join',sync:3,name:(convoy?'車隊':'同房')+k,profile:false,code:room.code}))
    sockets.push(s)
  }
  function controlsAt(ms){
    if(!start||done)return
    const elapsed=Math.max(0,ms-start)
    phase=Math.min(phases.length-1,Math.floor(elapsed*phases.length/duration))
    const name=phases[phase],u=elapsed-phase*duration/phases.length
    if(previous!==phase){
      if(panel.open){
        if(!isBaseline&&$('map'))tap('KeyP')
        else panel.close()
      }
      for(const code of [...held])key(code,false)
      if(phase===(convoy?0:1))while(sockets.length<expected-1)peer(sockets.length+1)
      if(kind==='road'&&(name==='accelerate'||name==='express'))tap('KeyY')
      if(name==='map')tap(isBaseline?'KeyM':'KeyP')
      if(name==='weapons')key('Tab',true)
      if(name==='shoot')tap('Digit3')
      if(name==='look')tap('KeyR')
      if(name==='menu')tap('KeyM')
      if(name==='cancel'||name==='summon'||name==='cooldown')key('KeyM',true)
      previous=phase
    }
    if(elapsed-sent>85){
      sent=elapsed
      for(const [i,s] of sockets.entries())if(s.readyState===1){
        const t=elapsed/600+i
        if(convoy){s.send(JSON.stringify({type:'input',yaw:0,z:1,x:0}));continue}
        s.send(JSON.stringify({type:'input',yaw:t,x:Math.sin(t),z:Math.cos(t),sprint:true,jump:t%3<.14,fire:name==='mixed'}))
      }
    }
    if(cases[kind].model){
      if(kind==='arm17'){
        if(phase===0&&u>180&&!trace.bail){tap('KeyU');trace.bail=true}
        if(me.parachute){
          view.pitch=-.065
          key('KeyA',phase===2)
          key('KeyD',phase===3)
          key('KeyW',phase===4)
          events.gliding=(events.gliding||0)+1
        }else if(events.gliding)events.landed=true
        return
      }
      const v=state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle)
      if(!v)return
      if(url.searchParams.get('sweep')==='1'){
        if(kind==='arm14'||kind==='arm15'){
          if(kind==='arm14'){
            const run=elapsed<1400
            key('KeyW',run)
            key('Space',!run)
            view.yaw=elapsed>2900?Math.PI:0
            view.pitch=-.34
          }else{
            key('KeyW',elapsed<3200)
            key('ShiftLeft',elapsed<3200)
            key('KeyD',elapsed>1300&&elapsed<2400)
            key('Space',elapsed>3400)
            view.yaw=v.yaw
          }
          return
        }
        if(kind==='arm33'){
          key('KeyW',elapsed>1350&&elapsed<3800)
          key('Space',elapsed>=3800)
          view.yaw=elapsed<3600?0:Math.PI;view.pitch=-.26
          ;(trace.lamp??=[]).push([elapsed,v.z,v.speed,state.poles?.get('district-lamp-368')?.tilt])
          return
        }
        if(kind==='arm30'){
          view.pitch=-.11;view.yaw=0
          if(v.warningSmoke)events.smokeFrames=(events.smokeFrames||0)+1
          return
        }
        if(kind==='arm31'){
          key('KeyW',elapsed<4800)
          key('KeyD',elapsed>1660&&elapsed<2440)
          key('Space',elapsed>1660&&elapsed<2440||elapsed>=4800)
          view.yaw=v.yaw;view.pitch=-.25
          ;(trace.drift??=[]).push([elapsed,v.speed,v.yaw,v.lateral,v.handbrake])
          return
        }
        if(Number(kind.slice(3))>=22){
          if(options.firstPerson!==(phase===4))tap('KeyY')
          view.yaw=v.yaw+[0,0,.91,0,0,1.57,Math.PI][phase]
          view.pitch=[-.06,-.92,.39,-.13,0,-.3,-.21][phase]
          view.aim=phase===3
          return
        }
        if(kind==='arm18'){
          view.yaw=phase<2?0:phase<4?1.55:Math.PI
          view.pitch=phase===1?.25:-.12
          view.aim=phase===3
          return
        }
        if(kind==='arm19'){
          view.yaw=0;view.pitch=-.35
          if(u>500&&u<610)keys.add('fire')
          else keys.delete('fire')
          if([...state.npcs.values()].some(a=>a.webbed))events.wraps=(events.wraps||0)+1
          return
        }
        if(kind==='arm20'||kind==='arm21'){
          key('KeyC',elapsed<4800);key('KeyW',elapsed>1050)
          key('KeyX',elapsed<500)
          if(!events.rotation&&!v.grounded)events.rotation=[Math.round(elapsed),v.x,v.speed,v.y]
          view.pitch=phase>=3?-.44:-.095;view.yaw=v.yaw
          if(kind==='arm20'&&elapsed>3600&&!trace.drop){tap('KeyR');trace.drop=true}
          if(phase>=2&&u>400&&u<905)keys.add('fire')
          else keys.delete('fire')
          return
        }
        if(kind==='arm16'){
          key('KeyW',phase<3)
          key('ControlLeft',phase<3)
          if(phase!==trace.jetSlot&&phase<2){
            for(const event of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(event,{code:'KeyR',ctrlKey:true,bubbles:true,cancelable:true}))
            trace.jetSlot=phase
          }
          if(u>510&&u<800&&phase<2)keys.add('fire')
          else keys.delete('fire')
          view.pitch=.18;view.yaw=v.yaw
          return
        }
        if(kind==='arm13'){
          if(phase===0){keys.add('KeyX');keys.add('KeyW')}
          else{keys.delete('KeyX');keys.delete('KeyW')}
        }else if(Number(kind.slice(3))>=8){
          if(phase===0)keys.add('KeyW')
          else keys.delete('KeyW')
        }
        if(/^arm[456]$/.test(kind)&&phase>=1&&phase<=2){
          if(trace.jetSlot!==phase){tap('KeyR');trace.jetSlot=phase}
          if(u>960)keys.add('fire')
          else keys.delete('fire')
          view.aim=false
          view.pitch=phase===1?.003:-.04;view.yaw=v.yaw
          return
        }
        if(options.firstPerson!==(phase===4))tap('KeyY')
        view.aim=phase===1||phase===5
        const [bearing,vertical]=[[0,0],[.12,kind==='arm12'||kind==='arm11'?-.41:-.1],[-.89,.25],[.99,-.22],[0,.02],[1.58,.05],[Math.PI,.14]][phase]
        const turn=bearing+v.yaw-view.yaw
        const factor=options.sensitivity*(view.aim?.00031*options.ads:.00059*options.hip)
        const x=-Math.atan2(Math.sin(turn),Math.cos(turn))/factor/options.horizontal,y=(view.pitch-vertical)/factor/options.vertical
        const m=94/Math.max(94,Math.hypot(x,y))
        // Exercise real middle-drag handler in the isolated benchmark.
        if(!cameraControl){cameraControl=true;acquiring=false}
        look.reset({clientX:0,clientY:0},performance.now())
        document.dispatchEvent(new MouseEvent('mousemove',{clientX:Math.round(x*m),clientY:Math.round(y*m),buttons:4,bubbles:true}))
        if((kind==='arm12'||kind==='arm11')&&phase===1&&u>470&&u<650||phase===2&&u>950&&u<1040||phase===6&&u>970&&u<1040)keys.add('fire')
        else keys.delete('fire')
        ;(trace.sweep??=[]).push([phase,elapsed,view.yaw,view.pitch,v.turret,v.elevation,v.trackError,v.extension,v.rounds,v.aft,view.turnSource])
        return
      }
      const span=fleetSpecs[v.kind],r=Math.max(span.w,span.d),h=span.height*.49
      const [sideView,a,b]=[[.12,.43,1.22],[1.08,.35,0],[.21,.43,-1.19],[.01,1.41,.01],[0,0,0],[.521,.56,.511],[-1.65,.87,-2.22]][phase]
      if(options.firstPerson!==(phase===4))tap('KeyY')
      view.yaw=v.yaw;view.pitch=-.056
      view.photo=phase===4?null:{from:[v.x+r*sideView,v.y+r*a,v.z+r*b],at:[v.x,v.y+h,v.z]}
    }else if(cases[kind].survey){
      const shot=cases[kind].survey[me.tour]
      if(shot&&(kind==='stand'||kind==='noon')){
        view.yaw=shot[3];view.pitch=shot[4]
        if(trace.marketView!==me.tour){
          trace.marketView=me.tour
          if(me.tour===1||me.tour===9)tap('KeyY')
          if([1,2,8].includes(me.tour))tap('KeyE')
        }
      }else if(shot&&kind==='ox'){
        const [label,x,z,yaw,pitch,,distance,height,focus,bearing]=shot
        view.yaw=yaw;view.pitch=pitch
        view.photo=distance?{from:[x+distance*Math.sin(bearing),height,z-distance*Math.cos(bearing)],at:[x,focus,z]}:null
        if(trace.oxView!==label){
          trace.oxView=label
          if(label==='hands')tap('KeyY')
        }
        key('KeyC',label==='crouch')
        view.aim=['rifle','shoulder','scope'].includes(label)
        if(view.aim)keys.add('right')
        else keys.delete('right')
      }else if(shot){view.yaw=shot[3];view.pitch=shot[4]??-.09;key('KeyW',kind!=='gate'&&kind!=='side'&&kind!=='bays'&&kind!=='rain'&&shot[0]!=='river'&&elapsed%2600<600)}
    }else if(kind==='trip'){
      const car=state.vehicles.get(me.vehicle)
      if(car)view.yaw=car.yaw
    }else if(kind==='rush'){
      key('KeyW',elapsed<10600||elapsed>=20100)
      key('KeyS',elapsed>=10600&&elapsed<20000)
      key('ShiftLeft',elapsed<2200||elapsed>16300&&elapsed<17200)
      key('Space',(elapsed>1600&&elapsed<1770)||(elapsed>13400&&elapsed<13570))
      key('ArrowLeft',elapsed>=8000&&elapsed<8580||elapsed>=12000&&elapsed<12580)
      key('ArrowRight',elapsed>=8700&&elapsed<9280||elapsed>=12700&&elapsed<13280)
      if(name==='shoot'||name==='mixed')keys.add('fire')
      else keys.delete('fire')
    }else if(kind==='hop'){
      key('Space',elapsed>380&&(elapsed-380)%700<82)
    }else if(kind==='lift'){
      view.yaw=0
      key('KeyW',elapsed>250&&elapsed<1210||elapsed>2150&&elapsed<3320||elapsed>4120&&elapsed<5250||elapsed>6480&&elapsed<6520)
      key('ShiftLeft',elapsed>2150&&elapsed<3320)
      key('KeyD',elapsed>1430&&elapsed<1870||elapsed>4400&&elapsed<4880)
      key('Space',elapsed>4480&&elapsed<4610)
      key('KeyA',elapsed>5560&&elapsed<6000)
    }else if(kind==='pedal'){
      if(run%2===0&&!trace.interior){tap('KeyY');trace.interior=true}
      key('KeyW',elapsed>250&&elapsed<1830)
      key('ShiftLeft',elapsed>720&&elapsed<1350)
      key('KeyS',elapsed>2330&&elapsed<6450||elapsed>6860&&elapsed<7890)
      key('Space',elapsed>7890&&elapsed<9550)
    }else if(kind==='row'){
      view.pitch=-.07
      key('KeyW',elapsed<12400)
      view.yaw=0
    }else if(kind==='lane'||kind==='cabin'){
      key('KeyW',kind==='lane'?elapsed<10800:elapsed<4260)
      key('KeyS',kind==='cabin'&&elapsed>4540)
    }else if(kind==='quay'){
      key('KeyW',elapsed<800)
      key('KeyS',elapsed>2300&&elapsed<5090)
      key('Space',elapsed>5100&&elapsed<6700)
    }else if(kind==='armor'){
      key('KeyW',elapsed<7700);key('KeyD',elapsed>2350&&elapsed<3080)
      key('KeyS',elapsed>11200);key('Space',elapsed>8200&&elapsed<10800)
      key('ArrowLeft',elapsed>2800&&elapsed<3510)
      key('ArrowRight',elapsed>9400&&elapsed<11200)
      if(name==='cab'&&!options.firstPerson||name==='brake'&&options.firstPerson)tap('KeyY')
      view.aim=name==='salvo'||name==='cab'
      if(elapsed>4250&&elapsed<9100)keys.add('fire');else keys.delete('fire')
    }else if(kind==='jump'||kind==='pace'){
      if(kind==='pace'){
        // Lateral observer for foot strikes. Do not follow the vertical bob
        // or the jump. This camera is exclusive to the recorded outdoor view.
        const {x,z}=view.pos
        view.yaw=Math.PI/2
        view.photo={from:[x+1.2,1.17,z+3.85],at:[x,1.42,z]}
        if(elapsed>9800&&!trace.reloaded){trace.reloaded=true;tap('KeyR')}
      }
      key('KeyW',elapsed>500&&elapsed<8300)
      key('ShiftLeft',elapsed>2000&&elapsed<5400)
      key('Space',elapsed>2300&&elapsed<8500&&elapsed%1300<170)
      if(name==='rifle'&&!requested){tap('Digit3');requested=true}
      if(elapsed>6300&&elapsed<9450)keys.add('fire');else keys.delete('fire')
      key('KeyA',elapsed>8300&&elapsed<9900)
    }else if(kind==='turn'){
      key('KeyW',elapsed<2850||elapsed>4170&&elapsed<8050)
      key('KeyD',elapsed>1940&&elapsed<2410)
      key('KeyS',elapsed>2850&&elapsed<3260)
      key('KeyA',elapsed>5320&&elapsed<5830)
      key('Space',elapsed>8100)
    }else if(kind==='air'){
      view.yaw=Math.PI
      view.pitch=-.21-Math.min(1,Math.max(0,(elapsed-3000)/1100))*.86
      if(url.searchParams.get('demo')==='1'&&elapsed>700&&!requested){
        requested=true
        logKill({pvp:true,id:'sample-b',by:'sample-a',attacker:'夜行者 #2',victim:'飛行員 #3',weapon:5,part:'head'},me)
        logKill({pvp:false,id:'npc',by:'sample-a',attacker:'夜行者 #2',victim:'奶蛙路人',weapon:5},me)
      }
      key('ControlLeft',elapsed>4400&&elapsed<5400)
      key('Space',elapsed>6000&&elapsed<9000)
      key('KeyX',elapsed>9050&&elapsed<9630)
      key('ShiftLeft',elapsed>10300)
    }else if(kind==='salvo'){
      view.yaw=Math.PI/2
      view.pitch=-.222
      if(elapsed>2850&&elapsed<3200)keys.add('fire');else keys.delete('fire')
    }else if(kind==='strip'){
      key('KeyW',elapsed>1230)
      key(typeof flightKeys==='undefined'?'Space':'KeyC',elapsed<3500)
    }else if(kind==='city'){
      if(name==='sprint'||name==='mixed'){
        key('ShiftLeft',true);key('KeyA',u%1600<800);key('KeyD',u%1600>=800)
      }
      if(name==='jump'||name==='mixed')key('Space',u%1100<180)
      if(name==='shoot'||name==='mixed'){
        if(name==='shoot')key('KeyD',u%1300<650)
        if(u>320)keys.add('fire')
      }else keys.delete('fire')
      if(name==='look'||name==='mixed')key('ArrowRight',true)
      if(name==='weapons')hover(150*Math.sin(elapsed/250),-150*Math.cos(elapsed/250))
    }else if(kind==='call'){
      if(name==='cancel'&&u>1100&&held.has('KeyM')){hover(0,0);key('KeyM',false)}
      if(name==='summon'&&u>680&&!requested){
        requested=true
        hover(170,0);key('KeyM',false)
        for(const s of sockets)if(s.readyState===1)s.send(JSON.stringify({type:'act',action:'callCraft',value:'heli'}))
      }
    }else if(kind==='cycle'){
      key('ArrowLeft',elapsed%9000<2100)
    }else{
      if(kind==='road')key('KeyH',name==='cross'&&u>800&&u<2200)
      const stop=kind==='hill'&&elapsed>5900
      key('KeyW',!stop);key('ShiftLeft',!stop)
      key(kind==='jet'&&typeof flightKeys!=='undefined'?'KeyC':'Space',stop||kind==='jet'&&elapsed<8900)
    }
  }
  const ms=n=>Number.isFinite(n)?Math.round(n*1000)/1000:null
  const distance=(a,b)=>a&&b?ms(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)):null
  const xyz=a=>[ms(a?.x),ms(a?.y),ms(a?.z)]
  function sample(t,dt,body,step,stop){
    const live=me.vehicle&&body!==me?body:null
    if(live)trace.vehicleKind??=live.kind
    const candidate=view.predictedCraft??view.predictedCar
    const pred=live&&candidate?.id===live.id?candidate:null
    const draw=live&&view.benchPose?.id===live.id?view.benchPose:null
    if(cases[kind].photos){
      const elapsed=t-start
      ;(trace.stops??=[]).push([elapsed,frameAt,me.ack,room.tick,...xyz(body),...xyz(draw??view.pos),...xyz(view.benchEye),
        draw?.speed??me.speed,draw?.braking,draw?.dive,draw?.sway,me.walkTime,me.action,view.yaw,view.pitch])
      if(url.searchParams.get('photos')==='1'){
        const i=photographed.size,shot=cases[kind].photos[i]
        if(shot&&elapsed>=shot[1]){
          photographed.add(i)
          pictures.push(fetch('/scene/'+id+'/'+i,{method:'POST',body:canvas.toDataURL('image/jpeg',.94)}).then(r=>r.ok))
        }
      }
    }
    if(pressedForward!=null&&trace.firstMovementMs==null){
      const pos=draw??view.pos
      const moved=kind==='road'?draw&&draw.z> -766.999:initialPosition&&distance(pos,initialPosition)>.001
      if(moved){
        trace.firstMovementMs=ms(stop-pressedForward)
        trace.firstMovementZ=pos.z
      }
    }
    if(url.searchParams.get('solo')==='1'){
      trace.localFields??=['x','y','z','vy','airborne','ack','stamina','turret','elevation','trackError','extension','gunWait']
      const pos=draw??view.pos
      ;(trace.local??=[]).push([...xyz(pos),ms(pos?.vy),+!!pos?.airborne,me.ack,me.stamina,ms(draw?.turret),
        ms(draw?.elevation),ms(draw?.trackError),ms(draw?.extension),ms(draw?.gunWait)])
    }
    const last=draw&&oldPose?.id===draw.id?oldPose:null
    const yaw=last?draw.yaw-last.yaw:0
    // Extrapolate the prior rendered segment for just one normal frame.
    // A large pause belongs to the scheduling trace, never to this metric.
    let residual=null
    if(last?.vx!=null&&dt<=50)residual=distance(draw,{x:last.x+last.vx*dt,y:last.y+last.vy*dt,z:last.z+last.vz*dt})
    trace.rows.push([ms(frameAt),ms(frameAt-callback),ms(frameAt-t),ms(frameAt-queued),ms(frameAt-submitted),
      ms(predictMs),ms(stop-renderAt),+!document.hidden,+document.hasFocus(),pulses,ms(Math.max(maxGap,frameAt-beat)),
      snapshots,ms(frameAt-view.received),ms(room.tick-oldTick),ms(step*1000),
      ...xyz(live),...xyz(pred),...xyz(draw),ms(draw?.yaw),distance(pred,live),distance(draw,live),distance(draw,pred),
      distance(draw,last),last?ms(Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))):null,
      distance(view.benchEye,oldCamera),residual,ms(view.benchSectorTotal),view.benchAdded??null,view.benchRemoved??null])
    oldPose=draw?{id:draw.id,x:draw.x,y:draw.y,z:draw.z,yaw:draw.yaw}:null
    if(last&&dt<=50)for(const axis of ['x','y','z'])oldPose['v'+axis]=(draw[axis]-last[axis])/dt
    const eye=view.benchEye
    if(eye)oldCamera={x:eye.x,y:eye.y,z:eye.z}
    callback=frameAt;submitted=stop;oldTick=room.tick
    pulses=maxGap=snapshots=0
  }
  async function finish(){
    done=true
    clearInterval(ticker)
    for(const observer of observers){collect(observer.takeRecords());observer.disconnect()}
    const summary={kind,run,id,convoy,background,expected,events,requestedSize:options.recordSize,width:canvas.width,height:canvas.height,quality:options.quality,dpr:devicePixelRatio,
      joinMs:ms(firstRender-joinAt),firstFullMs:ms(firstFull-joinAt),firstFrameMs:ms(first),
      createViewMs:ms(viewSetup),assetsReadyMs:ms(readyAt),cityBuildMs:ms(view.benchBuild),
      scriptStartMs:ms(stage),pings,rows,trace}
    const output=document.createElement('pre')
    output.style.cssText='position:fixed;inset:9%;z-index:2000;padding:20px;background:#0b1426;color:#edf6ff;white-space:pre-wrap;overflow:auto'
    output.textContent='正在寫入本機量測記錄…'
    document.body.append(output)
    try{
      if(cases[kind].survey||pictures.length)events.images=(await Promise.all(pictures)).filter(Boolean).length
      if(kind==='arm13'&&typeof OfflineAudioContext==='function'){
        // Only render the game's own signal. Never capture device or tab audio.
        events.audio=[]
        for(const mute of [false,true]){
          const audio=new OfflineAudioContext(2,96000,48000)
          startAudio({mute,volume:100,combat:100,outdoor:0,motors:0,voices:0},audio)
          sound('wreckBlast',.95,0)
          const clip=await audio.startRendering()
          let energy=0,peak=0
          for(const x of clip.getChannelData(0)){energy+=x*x;peak=Math.max(peak,Math.abs(x))}
          events.audio.push({mute,peak,rms:Math.sqrt(energy/clip.length)})
        }
      }
      const response=await fetch('/bench',{method:'POST',body:JSON.stringify(summary)})
      output.textContent=await response.text()
      // Optional local sequence. Each pass loads a fresh page and room.
      const sequence=url.searchParams.get('solo')==='1'&&url.searchParams.get('sequence')?.split(',')
      if(sequence&&sequence.every(s=>['turn','jump','pace','armor','air','salvo','road','city','trip','quay','ox','call','lane','rush','strip','jet','cycle'].includes(s)||cases[s]?.model)){
        url.searchParams.set('case',sequence.shift())
        url.searchParams.set('sequence',sequence.join(','))
        setTimeout(()=>location.replace(url.href),700)
      }
      if(kind==='road'&&url.searchParams.get('series')==='drive'&&output.textContent.startsWith('量測完成')&&(run<3||expected===1)){
        url.searchParams.set('run',run===3?1:run+1)
        if(run===3){url.searchParams.set('peers','4');url.searchParams.set('convoy','1')}
        setTimeout(()=>location.replace(url.href),650)
      }
    }catch{output.textContent='本機量測寫入失敗'}
    finally{
      for(const s of sockets)s.close()
      if(ws?.readyState===1)send({type:'quit'})
    }
  }
  return {
    init(){lifecycle({type:'init'});stage=performance.now();view.benchReady=()=>{readyAt=performance.now()};Object.assign(options,{recordSize:url.searchParams.get('hd')==='1'?[1920,1080]:[1280,800],quality:'mid'})},
    boot(){
      viewSetup=performance.now()-stage
      nick.value=kind+'-'+id;nick.oninput()
      requestAnimationFrame(()=>{joinAt=performance.now();$('create').click()})
    },
    sent(packet){
      if(packet.type==='input'&&packet.seq){
        if(cases[kind].photos)(trace.driverInputs??=[]).push([performance.now(),packet.seq,packet.x,packet.z,packet.walkAt])
        sentAt.set(packet.seq,performance.now())
        if(sentAt.size>100)sentAt.delete(sentAt.keys().next().value)
      }
    },
    occupantSound(){events.occupantSound=(events.occupantSound||0)+1},
    decoded(t){decoded+=performance.now()-t},
    packet(t){packet+=performance.now()-t},
    receive(msg){
      if(msg.type==='frame')snapshots++
      if(msg.type==='pong')pings.push(ms(performance.now()-msg.stamp))
      if(msg.full){firstFull??=performance.now();events.full++}
      for(const e of msg.events??[]){
        if(e.type==='shot'&&e.id===room.id&&e.first!==false)events.shots++
        if(e.type==='craftDelivery')events.deliveries++
        if(e.type==='boom')events.blasts=(events.blasts||0)+1
        if(e.type==='web')(events.webAt??=[]).push([e.x,e.y,e.z])
        if(e.type==='web'||e.voice==='bombDrop')events[e.voice||e.type]=(events[e.voice||e.type]||0)+1
        if(kind==='arm30'&&(e.warning||e.wreck||e.type==='kill'&&e.id===room.id))
          (events.impacts??=[]).push([e.type,performance.now()])
        if(e.wreck)events.wrecks=(events.wrecks||0)+1
        if(e.type==='nitro')events.boosts=(events.boosts||0)+1
        if(e.type==='launch'||e.type==='locked'||e.type==='burst'||e.burst)events[e.burst?'explosiveMG':e.type]=(events[e.burst?'explosiveMG':e.type]||0)+1
        if(e.type==='pole')events.knockdowns=(events.knockdowns||0)+1
        if(e.type==='launch'&&!e.target)events.straight=(events.straight||0)+1
        if(e.type==='mounted')events.mounted=(events.mounted||0)+1
      }
    },
    before(t){
      frameAt=performance.now();controlsAt(t)
      if(!inject||!me||!start||done)return
      identity??=room
      if(t-start<[1100,2600,4400,6500,8500][fault]||fault>=5)return
      const step=fault++
      if(step===0||step===3){
        const ext=canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
        if(ext){loser=ext;ext.loseContext()}
        else events.unsupported=true
      }else if(step===1)throw Error('Local single frame test')
      else if(step===2)Promise.reject(Error('Local promise test'))
      else for(let i=0;i<40;i++)window.dispatchEvent(new Event('resize'))
    },
    queued(){queued=performance.now()},
    predicting(){predictAt=performance.now()},
    predicted(){predictMs=performance.now()-predictAt},
    rendering(){if(profiling&&me&&!done)beginGPU();renderAt=performance.now()},
    after(t,step){
      const stop=performance.now()
      if(profiling&&me&&!done){
        if(query)gl.endQuery(gpu.TIME_ELAPSED_EXT)
        const p=view.benchParts??{}
        const row=[ms(t),ms(p.prepare),ms(p.sight),ms(p.entities),ms(p.rigs),ms(p.created),ms(p.city),ms(p.draw),
          ms(p.boards),p.boardVersion,ms(p.steam),ms(decoded),ms(packet),p.programs,null]
        trace.market.rows.push(row)
        if(query){pending.push({query,row});query=null}
        packet=decoded=0
      }
      if(me&&view.benchParts){
        if(!trace.firstParts)trace.firstParts=view.benchParts
        if(!trace.slowestParts||trace.slowestParts.total<view.benchParts.total)trace.slowestParts=view.benchParts
      }
      first??=stop
      const dt=t-prev
      prev=t
      if(done||!me)return
      if(inject){
        if(wasLost&&!canvas.getContext('webgl2').isContextLost()){
          wasLost=false
          events.recoveries.push({ms:ms(stop-lossTime),sameRoom:room===identity,draws:view.benchCalls,triangles:view.benchTriangles})
        }
        events.faultSteps=fault
        events.sameRoom=!identity||room===identity
      }
      if(!start){start=t;firstRender=stop;beat=frameAt;pulses=maxGap=0}
      const at=sentAt.get(me.ack)
      if(at!=null){trace.ackMs.push(ms(stop-at));sentAt.delete(me.ack)}
      const center=$('reticle'),progress=$('reloadDial')
      if(progress&&!progress.hidden){
        events.reloadFrames=(events.reloadFrames||0)+1
        const x=parseFloat(progress.style.getPropertyValue('--loaded'))
        if(Number.isFinite(x))events.reloadMax=Math.max(events.reloadMax||0,x)
      }
      if(center?.style?.left&&(center.style.left!=='50%'||center.style.top!=='50%'))events.offAxis=(events.offAxis||0)+1
      if(view.mountSight){
        events.gunnerFrames=(events.gunnerFrames||0)+1
        if(view.mountSight.ready)events.clearFrames=(events.clearFrames||0)+1
        if(view.aim)events.scopedFrames=(events.scopedFrames||0)+1
      }
      if(me.airborne&&!air)events.jumps++
      air=me.airborne
      events.peers=Math.max(events.peers,state.players.size)
      if(wheel.active)events.weaponFrames++
      if(panel.open&&$('map'))events.maps++
      if(panel.open&&$('callList'))events.menuFrames++
      const dial=$('summonWheel')
      if(dial&&!dial.hidden)events.callFrames++
      const body=state.craft.get(me.vehicle)??state.vehicles.get(me.vehicle)??me
      if(dt>0)rows.push([phase,ms(t),ms(dt),ms(stop-frameAt),view.benchCalls,view.benchTriangles,view.benchGeoms,view.benchTextures,
        state.players.size,me.x,me.y,me.z,Math.abs(body.speed||0),room.tick,room.syncHz||15,me.hp,performance.memory?.usedJSHeapSize||0,ms(view.yaw),+!!me.vehicle,ms(view.benchCity),view.benchPending??-1,ms(view.benchSectors??0),state.supplyTimers?.size??-1])
      if(cases[kind].model&&url.searchParams.get('nosnap')!=='1'&&t-start-phase*duration/phases.length>(kind==='arm13'&&phase===0?1170:880)&&!photographed.has(phase)){
        photographed.add(phase)
        pictures.push(fetch('/scene/'+id+'/'+phase,{method:'POST',body:canvas.toDataURL('image/jpeg',.94)}).then(r=>r.ok))
      }
      if(url.searchParams.get('film')==='1'&&['jump','armor','pace','air','salvo','turn'].includes(kind)){
        const i=Math.floor((t-start)/150)
        if(i<96&&!photographed.has(i)){
          photographed.add(i)
          pictures.push(fetch('/scene/'+id+'/'+i,{method:'POST',body:canvas.toDataURL('image/jpeg',.91)}).then(r=>r.ok))
        }
      }
      if(cases[kind].survey&&Number.isInteger(me.tour)){
        const i=me.tour
        if(trace.station!==i){trace.station=i;trace.began=t}
        if(t-trace.began>1540&&!photographed.has(i)){
          photographed.add(i)
          if(kind==='stand'||kind==='noon'){
            const npc=state.npcs.get('nStall-523_-440')
            ;(trace.visits??=[]).push({i,tick:room.tick,hp:me.hp,money:me.money,
              owners:[...state.npcs.keys()].filter(id=>id.startsWith('nStall')).length,
              counter:npc&&[npc.x,npc.z,npc.hp,npc.action,npc.intent]})
          }
          const data=canvas.toDataURL('image/jpeg',.94)
          pictures.push(fetch('/scene/'+id+'/'+i,{method:'POST',body:data}).then(r=>r.ok))
        }
      }
      if(me.swimming)events.swimming=(events.swimming||0)+1
      if(me.climb)events.climbing=(events.climbing||0)+1
      if(me.vehicle)events.ridden=(events.ridden||0)+1
      events.highest=Math.max(events.highest||0,me.y||0)
      events.minHealth=Math.min(events.minHealth??100,me.hp)
      if(dt>0)sample(t,dt,body,step,stop)
      if(t-start>=duration)finish()
    }
  }
}

function instrument(dir,baseline,manual=false){
  return {name:'measure',setup(b){
    b.onLoad({filter:/\.js$/},({path})=>{
      const file=relative(dir,path).replaceAll('\\','/')
      if(!['public/hud.js','public/game.js','public/view.js','public/world-sectors.js'].includes(file))return
      let code=readFileSync(path,'utf8')
      function hook(find,replace){
        if(code.split(find).length!==2)throw Error(file+' missing hook '+find)
        code=code.replace(find,()=>replace)
      }
      if(file==='public/hud.js'){
        code='const localStorage={getItem(){return null},setItem(){}}\n'+code
      }
      if(file==='public/game.js'){
        hook("const guest=params.get('guest')==='1'",'const guest=true')
        if(manual)return {contents:code,loader:'js'}
        hook('Promise.all([enterFullscreen(),scene.waitForAssets()])','Promise.all([scene.waitForAssets()])')
        hook('const msg=JSON.parse(data)','const qaMsg=performance.now(),msg=JSON.parse(data);benchmark.decoded(qaMsg);benchmark.receive(msg)')
        if(code.includes('    view.pin=room.nav?.pin'))hook('    view.pin=room.nav?.pin','    view.pin=room.nav?.pin;benchmark.packet(qaMsg)')
        hook('let last=performance.now()','const benchmark=('+client.toString()+')('+JSON.stringify(cases)+','+baseline+')\nlet last=performance.now()')
        if(code.includes('function send(packet){'))hook('function send(packet){','function send(packet){benchmark.sent(packet)')
        if(code.includes("sound('wreckBlast',.95)"))hook("sound('wreckBlast',.95)","(benchmark.occupantSound(),sound('wreckBlast',.95))")
        hook('function frame(ms){','function frame(ms){benchmark.before(ms)')
        hook('if(me)predict(dt,ms)','if(me){benchmark.predicting();predict(dt,ms);benchmark.predicted()}')
        if(code.includes('guardFrames(canvas,frame,{'))hook('guardFrames(canvas,frame,{','guardFrames(canvas,frame,{request:cb=>{benchmark.queued();requestAnimationFrame(cb)},')
        else hook('requestAnimationFrame(frame)','benchmark.queued();requestAnimationFrame(frame)')
        hook('scene.render(ms/1000,dt,state,me,view)','benchmark.rendering();scene.render(ms/1000,dt,state,me,view);benchmark.after(ms,dt)')
        hook('scene=createView(canvas,options)','benchmark.init();scene=createView(canvas,options);benchmark.boot()')
      }
      if(file==='public/world-sectors.js'&&!manual){
        hook('parent.remove(s.mesh)','stats.removed++;parent.remove(s.mesh)')
        hook('parent.add(s.mesh)','stats.added++;parent.add(s.mesh)')
      }
      if(file==='public/view.js'&&!manual){
        if(code.includes('const players=track.players(state.players,t,view),npcs=track.npcs(state.npcs,t,view)')){
          const mark=(token,str)=>hook(token,str+';'+token)
          hook('function render(t,dt,state,me,view){','function render(t,dt,state,me,view){const qa0=performance.now();let qa1=qa0,qa2=qa0,qa3=qa0,qaCreated=0,qaActors=0,qaRigs=0,qaBoard=0,qaSteam=0,qaVersion=-1')
          mark('const players=track.players(state.players,t,view),npcs=track.npcs(state.npcs,t,view)','qa1=performance.now()')
          mark("for(const key of ['vehicles','craft','npcs','players','items','projectiles']){",'qa2=performance.now()')
          if(code.includes('const {m,shade,tag}=entry??make(a,key)')){
            hook('const {m,shade,tag}=entry??make(a,key)','const qaAt=!entry&&performance.now();const {m,shade,tag}=entry??make(a,key);if(!entry){qaCreated+=performance.now()-qaAt;qaActors++}')
          }
          if(code.includes('sectors.services(view.tick,cars,craft)')){
            hook('sectors.services(view.tick,cars,craft)','const qaSign=performance.now();sectors.services(view.tick,cars,craft);qaBoard=performance.now()-qaSign;qaVersion=sectors.boards.geometry.attributes.uv.version')
          }
          if(code.includes('steam.update(camera.position,t)'))hook('steam.update(camera.position,t)','const qaJet=performance.now();steam.update(camera.position,t);qaSteam=performance.now()-qaJet')
          const joint=code.split('\n').find(line=>line.includes('const contact=m.userData.update?.(pose,t,dt,dist,'))
          if(joint)hook(joint,'const qaBone=performance.now();'+joint+';qaRigs+=performance.now()-qaBone')
          mark('let lens','qa3=performance.now()')
          hook('renderer.render(scene,camera)','const qa4=performance.now();renderer.render(scene,camera);const qa5=performance.now();if(me)view.benchParts={total:qa5-qa0,prepare:qa1-qa0,sight:qa2-qa1,entities:qa3-qa2,created:qaCreated,count:qaActors,city:qa4-qa3,draw:qa5-qa4,rigs:qaRigs,steam:qaSteam,boards:qaBoard,boardVersion:qaVersion,programs:renderer.info.programs.length}')
        }
        if(code.includes('yield* assembleCity(scene,renderer)')){
          hook('const animateCity=yield* assembleCity(scene,renderer)','const qaBegin=performance.now(),animateCity=yield* assembleCity(scene,renderer),qaBuild=performance.now()-qaBegin')
        }else hook('const animateCity=buildCity(scene,renderer),','const qaBegin=performance.now(),animateCity=buildCity(scene,renderer),qaBuild=performance.now()-qaBegin,')
        hook('animateCity(t,camera,me?', 'const qaPaint=performance.now();animateCity(t,camera,me?')
        const rigCall=code.includes('dt,craft,state.poles)')?'const rig=follow(pos,me,view,cars,dt,craft,state.poles)':'const rig=follow(pos,me,view,cars,dt,craft)'
        hook(rigCall,rigCall+';view.benchPose=craft.get(me.vehicle)??cars.get(me.vehicle);view.benchEye=camera.position')
        if(code.includes('sectors.update(camera,mount??cars.get(me.vehicle),view.tick)')){
          hook('sectors.update(camera,mount??cars.get(me.vehicle),view.tick)',
            'const qaSectorStart=performance.now();sectors.added=sectors.removed=0;sectors.update(camera,mount??cars.get(me.vehicle),view.tick);view.benchSectorTotal=performance.now()-qaSectorStart;view.benchAdded=sectors.added;view.benchRemoved=sectors.removed')
        }
        const sectors=(code.includes('createSectors(')||code.includes('prepareSectors('))?'view.benchPending=sectors.pending;view.benchSectors=sectors.buildMs;':''
        hook('renderer.render(scene,camera)','view.benchCity=performance.now()-qaPaint;view.benchBuild=qaBuild;'+sectors+'renderer.render(scene,camera)')
        // Capture after the last pass, including the mirror and first-person
        // overlay on builds that have them. Fail if the measurement anchor drifts.
        const lastPass=code.includes('mirror.draw(renderer)')?'mirror.draw(renderer)':'renderer.render(scene,camera)'
        const lastIndex=code.lastIndexOf(lastPass)
        if(lastIndex<0)throw Error('Missing final render pass')
        const end=lastIndex+lastPass.length
        code=code.slice(0,end)+';view.benchCalls=renderer.info.render.calls;view.benchTriangles=renderer.info.render.triangles;'+
          'view.benchGeoms=renderer.info.memory.geometries;view.benchTextures=renderer.info.memory.textures;'+code.slice(end)
        const wait=code.includes('then(finish,fail)')?'Promise.all(compiles.splice(0)).then(finish,fail)':code.includes('compiles.splice(0)')?'Promise.allSettled(compiles.splice(0)).then(finish)':'Promise.allSettled(compiles).then(finish)'
        hook(wait,wait+'.then(()=>view.benchReady?.())')
      }
      return {contents:code,loader:'js'}
    })
  }}
}

// The four routes move an unoccupied public vehicle to a fixed starting
// slot before the first snapshot. All subsequent motion is authoritative.
function cityDrive(){
  const points=[[16,-1],[192,-1],[192,192],[768,192],[768,-672],[604,-672]]
  let i=1
  return function input(v){
    const [x,z]=points[i],dx=x-v.x,dz=z-v.z,len=Math.hypot(dx,dz)
    if(len<8.5&&i<points.length-1)i++
    const [u,w]=points[i-1],[a,b]=points[i]
    const speed=Math.abs(v.speed)
    const lead=Math.min(25,4+speed*.44)
    const tx=u===a?u:Math.max(Math.min(a,u),Math.min(Math.max(a,u),v.x+Math.sign(a-u)*lead))
    const tz=w===b?w:Math.max(Math.min(b,w),Math.min(Math.max(b,w),v.z+Math.sign(b-w)*lead))
    const e=Math.atan2(tx-v.x,tz-v.z)-v.yaw
    const error=Math.atan2(Math.sin(e),Math.cos(e))
    const left=Math.hypot(a-v.x,b-v.z)
    const target=Math.abs(error)>.46?8:Math.min(47,Math.sqrt(70+Math.max(0,left-11)*18))
    const done=i===points.length-1&&left<6
    return {yaw:v.yaw,x:-Math.max(-1,Math.min(1,error*2.2-v.spin*.39)),z:done?0:speed<target?1:speed>target+1?-1:0,sprint:target>30,brake:done}
  }
}

function stage(kind,world,p,map){
  if(kind==='hop'){
    Object.assign(p,{x:192,z:-220,y:0,yaw:0,stamina:0})
    const step=world.step.bind(world)
    world.step=(...args)=>{p.stamina=0;step(...args);p.stamina=0}
    return true
  }
  if(kind==='lift'){Object.assign(p,{x:192,z:-220,y:0,yaw:0});return true}
  if(kind==='row'){Object.assign(p,{x:-764,z:-364,y:0,yaw:0});return true}
  if(cases[kind]?.model){
    const v=world.act(p.id,'callCraft',cases[kind].model)
    if(!v)return false
    Object.assign(v,{x:485,y:map.ground(485,-833,0),z:-833,yaw:0,speed:0,lateral:0})
    if(/^arm[456]$/.test(kind)){
      v.yaw=Math.PI/2
      world.vehicles.push(world.loanVehicle('sedan',{x:565,y:0,z:-833,yaw:0}))
    }
    if(kind==='arm22')Object.assign(v,{x:54.85,y:0,z:.16,yaw:0,grounded:true})
    if(kind==='arm23'||kind==='arm26')Object.assign(v,{y:32,grounded:false,rpm:1})
    if(kind==='arm25')Object.assign(v,{x:-148,y:map.water[0].y,z:90})
    if(kind==='arm33')Object.assign(v,{x:583.14,y:0,z:-133.45,yaw:0,speed:0})
    if(kind==='arm30')Object.assign(v,{x:-859.3384,y:16,z:-273.5,yaw:0,grounded:false,rpm:1,speed:70,vy:0})
    if(kind==='arm31')Object.assign(v,{x:420,z:-940,y:0,yaw:Math.PI/2,speed:12})
    if(kind==='arm32')Object.assign(v,{x:80,y:0,z:.16,yaw:.48,grounded:true})
    if(kind==='arm18'||Number(kind.slice(3))>=27&&Number(kind.slice(3))<=29)Object.assign(v,{x:31.5,y:0,z:kind==='arm28'?46.5:40,yaw:0})
    if(kind==='arm19'){
      const n=world.npcs.find(n=>n.role==='ped'&&n.hp&&!n.vehicle)
      Object.assign(n,{x:485,y:0,z:-809,yaw:Math.PI})
      n._.stun=14
    }
    if(kind==='arm20'||kind==='arm21')Object.assign(v,{x:370,z:-940,y:0,grounded:true,yaw:Math.PI/2})
    if(kind==='arm14')Object.assign(v,{x:54.85,z:.16,y:0,yaw:0})
    if(kind==='arm15')Object.assign(v,{x:376,z:-939,y:0,yaw:Math.PI/2})
    if(kind==='arm16'||kind==='arm17')Object.assign(v,{x:485,z:-833,y:kind==='arm17'?24:92,grounded:false,rpm:1})
    if(kind==='arm11'||kind==='arm12')Object.assign(v,{y:28,grounded:false,rpm:1})
    if(kind==='arm13')Object.assign(v,{x:122,y:35,z:-196,yaw:0,speed:31,rpm:1,grounded:false})
    world.board(p,v,0,true)
    return p.vehicle===v.id
  }
  if(kind==='pace'){Object.assign(p,{x:485,z:-833,y:0,yaw:Math.PI/2});return true}
  if(kind==='rush'||kind==='lane'){Object.assign(p,{x:-516,z:-457,y:0,yaw:0});return true}
  if(kind==='cabin'){Object.assign(p,{x:315,z:-693.5,y:4,yaw:-Math.PI/2});return true}
  if(kind==='quay'){Object.assign(p,{x:-106.6,z:100,y:0,yaw:-Math.PI/2});return true}
  if(kind==='air'||kind==='salvo'){
    const air=kind==='air',v=world.act(p.id,'callCraft',air?'skycar':'tank')
    if(!v)return false
    if(air)Object.assign(v,{x:5,y:72,z:12,yaw:Math.PI,grounded:false,mode:1,deploy:1,rpm:1})
    else{
      Object.assign(v,{x:485,y:0,z:-833,yaw:Math.PI/2})
      const sedan=world.loanVehicle('sedan',{x:515,y:0,z:-833,yaw:0})
      if(!sedan)return false
      world.vehicles.push(sedan)
    }
    world.board(p,v,0,true)
    return p.vehicle===v.id
  }
  const paths={
    pedal:['sedan',620,-940,Math.PI/2],
    trip:['apex',16,-1,Math.PI/2],
    strip:['heli',252,-756,Math.PI/2],
    armor:['tank',485,-833,Math.PI/2],
    turn:['apex',485,-833,Math.PI/2],
    heli:['heli',300,-779,0],
    jet:['jet',912,-852,-Math.PI/2],
    road:['apex',-448,-767,0],
    river:['boat',-154,-930,0],
    hill:['apex',594,578,Math.PI/2],
    parking:['apex',720,-198,Math.PI]
  }
  if(!Object.hasOwn(paths,kind))return true
  const [model,x,z,yaw]=paths[kind]
  const group=model==='apex'||model==='sedan'||model==='tank'?world.vehicles:world.craft
  if(model==='tank'){
    Object.assign(p,{x:map.garage.x,y:0,z:map.garage.z+2})
    world.act(p.id,'trial',model)
  }
  const v=group.find(v=>v.kind===model&&v.hp&&!v.seats.some(Boolean))
  if(!v)return false
  Object.assign(v,{x,y:model==='boat'?map.water[0].y:map.ground(x,z,100),z,yaw,speed:0,lateral:0})
  world.board(p,v,0,true)
  return p.vehicle===v.id
}

const manualStarts=new Map([
  ['驗收攀岸',[-106.6,100,-Math.PI/2]],
  ['驗收空橋',[323,-675,Math.PI]],
  ['驗收客機',[313,-728,-.32]],
  ['驗收碼頭',[-104.2,100,-Math.PI/2]],
  ['驗收岸邊',[-103,100,-Math.PI/2]],
  ['驗收航廈',[440,-669,Math.PI]],
  ['驗收機棚',[717,-739,0]],
  ['驗收工業',[720,288,Math.PI/2]],
  ['驗收單人',[16,-8.1,Math.PI]],
  ['驗收坦克',[16,-8.1,Math.PI,'armor']],
  ['驗收爬升',[301,-779,0,'heli']],
  ['驗收彈箱',[7.9,64.2,0]],
  ['驗收滿箱',[7.9,64.2,0]],
  ['驗收補給',[9.8,-10.5,0]],
  ['驗收補給二',[7.7,-8.4,Math.PI/2]],
  ['驗收護甲',[34,-6.3,Math.PI]],
  ['驗收戰機',[300,-779,Math.PI]],
  ['驗收快艇',[-105.1,-740,0]],
  ['驗收地勤',[550,-698,0]],
  ['驗收高架',[-448,-766,0,'road']],
  ['驗收山路',[594,578,Math.PI/2,'hill']],
  ['驗收比賽',[768,336,0]],
  ['驗收對手',[768,343,Math.PI]],
  ['驗收停車',[720,-198,Math.PI,'parking']],
  ['驗收夜市',[-512,-447,0]],
  ['驗收車站',[43,-496,Math.PI]],
  ['驗收西門',[-640,48,0]],
  ['驗收北投',[-832,-720,Math.PI]],
  ['驗收別墅',[340,736,0]],
  ['驗收商港',[-217,746,-Math.PI/2]],
  ['驗收倉庫',[720,288,Math.PI]],
  ['驗收公園',[-281,220,Math.PI/2]],
  ['驗收市集',[-512,-432,0]]
])
function stageGuest(world,p,map){
  const [x,z,yaw,drive]=manualStarts.get(p.name)
  const at={x,y:map.ground(x,z),z}
  if(!world.free(p,at))return world.notice(p.id,'測試起點已被佔用，沿用正常出生點')
  Object.assign(p,at,{yaw,hp:50,armor:0,helmet:0})
  if(p.name==='驗收彈箱')p.inventory[5].reserve-=30
  if(p.name==='驗收滿箱')p.inventory[5].ammo-=4
  if(drive)stage(drive,world,p,map)
  if(world.observingGuests)return
  world.observingGuests=true
  const folder=outputDir
  mkdirSync(folder,{recursive:true})
  const log=join(folder,'guest-'+Date.now()+'.jsonl')
  const step=world.step
  let last=0
  world.step=function(dt){
    const from=this.events.length
    const result=step.call(this,dt)
    const actions=this.events.slice(from).filter(e=>['supply','craftDelivery','shot','death','mounted','plate','boom'].includes(e.type))
      .map(({type,point,amount,kind,weapon,voice,trigger})=>({type,point,amount,kind,weapon,voice,trigger}))
    if(this.time>=last+.5||actions.length){
      last=this.time
      const actors=[...this.players.values()].filter(a=>manualStarts.has(a.name)).map(a=>({
        task:a.name.slice(2),hp:a.hp,armor:a.armor,kind:a.kind,x:digits(a.x),y:digits(a.y),z:digits(a.z),
        speed:digits(a.speed),area:map.district(a.x,a.z),seat:a.seat,weapon:a.weapon,
        rifle:a.inventory[5],hold:a.supplyHold?.reason,reload:digits(a.reload||0),
        sprint:a._.input.sprint,ascend:a._.input.jump,descend:a._.input.crouch,
        climb:a.climb,swimming:a.swimming,owns:this.craft.concat(this.vehicles).filter(v=>v.owner===a.id).map(v=>[v.kind,v.hp,v.grounded])
      }))
      if(actors.length)appendFileSync(log,JSON.stringify({seconds:digits(this.time),actors,actions})+'\n')
    }
    return result
  }
}

function observe(wss,host,runs,map,baseline,supplyPoints,cityTime){
  wss.on('connection',(ws,req)=>{
    if(req.headers.host!==host||req.headers.origin!=='http://'+host){ws.close(1008);return}
    const record={downBytes:0,upBytes:0}
    const send=ws.send
    ws.send=function(data,...rest){
      record.downBytes+=Buffer.byteLength(data)
      return send.call(this,data,...rest)
    }
    ws.on('message',raw=>{
      record.upBytes+=raw.length
      const r=ws.room
      if(!r||record.startMs)return
      record.startMs=performance.now()
      const p=r.world.players.get(ws.member.id)
      if(r.bench){
        if(r.bench.kind==='road'&&/^車隊[123]$/.test(p.name)){
          const i=Number(p.name.at(-1))-1
          const kind=['nova','viper','gt'][i],x=-448+[-4,4,-4][i],z=-767+[12,8,29][i]
          const v=r.world.vehicles.find(v=>v.kind===kind&&v.hp&&!v.seats.some(Boolean))
          if(v){
            Object.assign(v,{x,y:map.ground(x,z,100),z,yaw:0,speed:0,lateral:0})
            r.world.board(p,v,0,true)
            record.car=v;record.from=z
          }
        }
        r.bench.peers.push(record);return
      }
      if(!baseline&&r.private&&!ws.member.profile&&manualStarts.has(p?.name))return stageGuest(r.world,p,map)
      const match=/^(arm(?:[0-9]|1[0-9]|2[0-9]|3[0-3])|air|salvo|armor|jump|pace|city|call|jet|road|river|hill|cycle|tour|dusk|gate|turn|quay|strip|side|trip|lane|rush|cabin|ox|bays|rain|stand|noon|row|lift|hop|pedal)-([a-f0-9]{6})$/.exec(p?.name)
      if(!match||!r.private||ws.member.profile||baseline&&match[1]!=='city')return
      const [,kind,id]=match
      if(cases[kind].survey){r.world.time=kind==='rain'?46:kind==='ox'?7.5:kind==='dusk'?0:kind==='gate'?515:347;r.frame=r.world.time*30}
      if(kind==='cycle'){
        // Start at 05:22 in a pre-staged guest room. The simulation and
        // weather clock continue advancing at the normal rate.
        r.world.time=281;r.frame=281*30
        for(const point of supplyPoints)if(point.field!=='ammo'){
          r.world.supplyTimers.set(point.id,{id:point.id,nextAt:r.world.time+8})
        }
      }
      if(kind==='rush'||kind==='lane'){r.world.time=45;r.frame=45*30}
      if(kind==='stand'||kind==='noon'||kind==='row'){
        r.world.time=kind==='noon'?480:85;r.frame=r.world.time*30
        p.hp=50;p.armor=0;p.helmet=0
      }
      const go=kind==='trip'?cityDrive():null
      const run=r.bench={kind,cityTime,district:map.district,started:record.startMs,cpu:process.cpuUsage(),memory:[process.memoryUsage()],
        staged:stage(kind,r.world,p,map),peers:[record],ticks:[],physics:[]}
      runs.set(id,run)
      setTimeout(()=>runs.delete(id),120000).unref()
      const step=r.world.step
      r.world.step=function(dt){
        // Repeat the same approach, leaving the actual collision, smoke,
        // explosion and death to the single-player simulation.
        if(kind==='arm30'&&run.ticks.length===96){
          const jet=this.craft.find(v=>v.id===p.vehicle)
          if(jet?.warningSmoke)Object.assign(jet,{x:-859.3384,y:16,z:-273.5,yaw:0,grounded:false,rpm:1,speed:70,vy:0})
        }
        const start=performance.now()
        if(cases[kind].survey){
          const survey=cases[kind].survey,n=Math.min(survey.length-1,Math.floor(run.ticks.length/78))
          if(p.tour!==n){
            const [,x,z,yaw,,alt]=survey[n]
            if(kind==='stand'&&n===2){
              const seller=this.find('nStall-523_-440')
              if(seller)this.hurt(seller,12,p,0,{cause:'shot'})
            }
            Object.assign(p,{x,z,y:alt??map.ground(x,z,100),yaw,vy:0,tour:n,swimming:false,parachute:false,climb:0,airborne:false,rescue:0})
            if(kind==='ox'){
              p.weapon=[0,0,0,0,0,2,5,3,19,3,6,5,0][n]
              p.holster=p.sling=0;p.helmet=n===8?50:0;p.armor=n===8?100:0
            }
            p._.ascent=null
            if(alt>10){
              const heli=this.craft.find(v=>v.kind==='heli'&&!v.seats.some(Boolean)&&v.hp)
              if(heli){Object.assign(heli,{x,z,y:alt,yaw,grounded:false,speed:0,vy:0});this.board(p,heli,0,true)}
            }
          }
        }
        if(go){
          const v=this.vehicles.find(car=>car.id===p.vehicle)
          if(v)this.input(p.id,go(v))
        }
        const out=step.call(this,dt)
        run.physics.push(performance.now()-start)
        run.ticks.push(start)
        if(run.ticks.length%30===0)run.memory.push(process.memoryUsage())
        return out
      }
    })
  })
}

function metrics(run){
  const now=performance.now(),cpu=process.cpuUsage(run.cpu),duration=now-run.started
  const memory=run.memory.concat(process.memoryUsage())
  return {duration,staged:run.staged,physicsSteps:run.ticks.length,physicsHz:digits(1000*run.ticks.length/duration),
    stepMs:stats(run.physics),intervalMs:stats(run.ticks.slice(1).map((t,i)=>t-run.ticks[i])),
    processCpuCores:digits((cpu.user+cpu.system)/1000/duration),rssBytes:stats(memory.map(m=>m.rss)),
    heapBytes:stats(memory.map(m=>m.heapUsed)),
    peers:run.peers.map(({startMs,downBytes,upBytes})=>({downBytes,upBytes,
      seconds:digits((now-startMs)/1000),downKiBs:digits(downBytes*1000/(now-startMs)/1024),upKiBs:digits(upBytes*1000/(now-startMs)/1024)}))}
}

function backlog(rows){
  if(!rows.length||rows[0][20]<0)return null
  const backlog=[]
  let enter
  for(const row of rows){
    if(row[20]>0)enter??=row[1]
    else if(enter!=null){
      backlog.push(digits(row[1]-enter))
      enter=null
    }
  }
  return {completedMs:stats(backlog),unfinishedSince:enter??null}
}

function diagnostics(rows,trace){
  if(!trace)return null
  const frames=trace.rows
  if(!Array.isArray(frames)||frames.length!==rows.length||!Array.isArray(trace.tasks)||
    trace.tasks.length>4000||!Array.isArray(trace.supported)||
    trace.tasks.some(a=>!Array.isArray(a)||!Number.isFinite(a[1])||!Number.isFinite(a[2]))||
    frames.some(r=>!Array.isArray(r)||r.length!==traceColumns.length||!r.every(n=>n===null||Number.isFinite(n))))throw Error('Invalid frame trace')
  const field=(i,k)=>frames[i][traceColumns.indexOf(k)]
  const summary=Object.fromEntries(traceColumns.filter(k=>/Ms$|M$|Rad$|tickJump/.test(k)&&k!=='callbackMs')
    .map(k=>[k,stats(frames.map((r,i)=>field(i,k)).filter(Number.isFinite))]))
  const gaps=[]
  for(let i=1;i<rows.length;i++){
    if(rows[i][2]<50&&field(i,'callbackDeltaMs')<50)continue
    // The frame that *preceded* the gap may have blocked the next callback.
    const from=field(i-1,'callbackMs'),to=field(i,'callbackMs')
    const tasks=trace.tasks.filter(([,t,d])=>t<to&&t+d>from)
    const overlap=type=>!trace.supported.includes(type)?null:digits(tasks.reduce((n,[k,t,d])=>
      n+(k===type?Math.min(to,t+d)-Math.max(from,t):0),0))
    gaps.push({row:i,rafMs:rows[i][2],callbackDeltaMs:field(i,'callbackDeltaMs'),rafWaitMs:field(i,'rafWaitMs'),
      previousFrameMs:rows[i-1][3],currentFrameMs:rows[i][3],outsideFrameMs:field(i,'outsideFrameMs'),
      previousBuildMs:rows[i-1][21],currentBuildMs:rows[i][21],pending:rows[i][20],
      timerCount:field(i,'timerCount'),timerGapMs:field(i,'timerGapMs'),snapshots:field(i,'snapshots'),
      longTaskMs:overlap('longtask'),longAnimationFrameMs:overlap('long-animation-frame'),
      visible:!!field(i,'visible'),focused:!!field(i,'focused'),drawStepM:field(i,'drawStepM')})
  }
  return {columns:traceColumns,summary,gaps,unfocusedFrames:frames.filter((r,i)=>!field(i,'focused')).length,
    hiddenFrames:frames.filter((r,i)=>!field(i,'visible')).length,
    taskColumns:['type','startMs','durationMs','blockingMs','renderStartMs','styleAndLayoutStartMs'],
    lifecycleColumns:['ms','event','visible','focused']}
}

function save(body,runs,label,hash){
  const data=JSON.parse(body)
  const {kind,rows,run,id,events,expected}=data
  const session=runs.get(id)
  if(!session||session.kind!==kind||!Number.isInteger(run)||run<1||run>9999||
    !Array.isArray(rows)||!rows.length||rows.some(r=>!Array.isArray(r)||r.length!==columns.length||
      !r.every(Number.isFinite)||r[2]<=0))throw Error('Invalid benchmark sample')
  const server=metrics(session)
  const {phases}=cases[kind]
  const phaseStats=Object.fromEntries(phases.map((phase,i)=>[phase,summarize(rows.filter(r=>r[0]===i))]))
  const all=summarize(rows)
  const convoyTravel=session.peers.slice(1).map(p=>p.car?{kind:p.car.kind,metres:digits(p.car.z-p.from)}:null)
  if(data.convoy)data.convoyTravel=convoyTravel
  const hd=data.requestedSize?.[0]===1920&&data.requestedSize?.[1]===1080
  const ready=(!data.convoy||convoyTravel.every(p=>p?.metres>50))&&!data.background&&events.peers===expected&&server.staged&&data.width===(hd?1920:1280)&&data.height===(hd?1080:800)&&
    Object.values(phaseStats).every(Boolean)&&server.peers.length===expected
  const transitions=[]
  for(const row of rows){
    const district=session.district(row[9],row[11])
    const {label:clock,night,weather,rain,mist}=session.cityTime(row[13]/30)
    const last=transitions.at(-1)
    if(!last||district!==last.district||weather!==last.weather||row===rows.at(-1)||
        kind==='cycle'&&row[1]-last.ms>1000){
      transitions.push({ms:row[1],district,clock,weather,night,rain,mist})
    }
  }
  const report={label,hash,recorded:new Date(),ready,all,phaseStats,transitions,server,pingMs:stats(data.pings),
    gpuUtilization:null,clientCpuUtilization:null,pendingSectorIntervals:backlog(rows),
    notes:[expected===1?'One local guest using programmatic input, without other connected players.':
      'Guest with programmatic browser input and loopback WebSocket peers. No human or remote players.',
      'samples.trace.rows and samples.rows align by index. RAF dt is timestamp spacing. callbackDelta uses actual callback entry. rafLag = entry minus RAF timestamp. rafWait includes normal vsync wait after requesting the next callback.',
      'Outside-frame time includes all work since previous render submission. Timer gaps use a 50 ms heartbeat. Check focus, visibility, snapshot arrivals and long tasks together. No metric alone attributes a stall.',
      'Task lists depend on observer support and delivery before the final frame. Gap overlaps refer to consecutive callback entries. Long tasks and long animation frames overlap; do not add them.',
      'Draw pose is the local vehicle transform supplied to rendering. Prediction vs latest snapshot includes normal transport delay. drawResidualM is a constant-velocity residual over two adjacent frame intervals at most 50 ms each. Null means unavailable.',
      '1% and 0.1% lows use 1000 / mean of the slowest ceil(n*q) frame intervals. CPU frame time spans JS update to render submission, not GPU completion.',
      'Server process figures include the two idle loopback listeners. Bytes count game WebSocket payloads, excluding headers and control frames.',
      'Queue intervals count continuous non-empty preload backlogs. A single sector completed in its first frame may never enter the backlog.',
      'Script, assets and first frame times are relative to navigation. Join times are relative to simulated join click. Browser JS heap is an estimate where exposed.'],
    diagnostics:diagnostics(rows,data.trace),columns,samples:data}
  const dir=outputDir
  mkdirSync(dir,{recursive:true})
  const file=[label,kind,run,id].join('-')+'.json'
  writeFileSync(join(dir,file),JSON.stringify(report)+'\n',{flag:'wx'})
  runs.delete(id)
  return [(ready?'量測完成':'量測條件未滿足')+' · '+file,
    '人數 '+events.peers+' / '+expected+'   '+data.width+' × '+data.height+'   背景 '+data.background,
    '平均 FPS '+all.fps+'   1% low '+all.low1+'   0.1% low '+all.low01,
    'p95 '+all.frameMs.p95+' ms   p99 '+all.frameMs.p99+' ms   最長 '+all.frameMs.max+' ms',
    '入房 '+data.joinMs+' ms   物理 '+server.physicsHz+' Hz',
    '階段　幀　FPS　p95　最長　繪製次數中位數',
    ...Object.entries(phaseStats).map(([name,m])=>m?[name,m.frameMs.n,m.fps,m.frameMs.p95,m.frameMs.max,m.calls.median].join('  '):name+' 缺少樣本'),
    JSON.stringify(events)].join('\n')
}

async function serve(dir,baseline){
  const local=file=>pathToFileURL(join(dir,file)).href
  const label=baseline?'before':'after',port=firstPort+(baseline?0:1),host='127.0.0.1:'+port
  const legacy=baseline&&!existsSync(join(dir,'public/world-regions.js'))
  const {multiplayer}=await import(local('network.js'))
  const map=await import(local('public/map.js'))
  const {cityTime}=await import(local('public/urban.js'))
  const {supplyPoints}=legacy?{}:await import(local('public/supply-points.js'))
  const bundle=manual=>build({absWorkingDir:dir,entryPoints:['public/game.js'],bundle:true,write:false,format:'esm',
    minify:true,platform:'browser',plugins:[instrument(dir,legacy,manual)]})
  const output=await bundle(false)
  const pages={'/':readFileSync(join(dir,'public/index.html')),'/style.css':readFileSync(join(dir,'public/style.css')),
    '/game.js':output.outputFiles[0].contents,'/healthz':'{"ok":true}'}
  // Manual guests use the ordinary lobby, fullscreen flow and game
  // controls. No benchmark input, timing hooks or automatic join.
  pages['/manual.js']=(await bundle(true)).outputFiles[0].contents
  const manualPage=pages['/'].toString().replace('src="/game.js"','src="/manual.js"')
  const hash=createHash('sha256').update(pages['/game.js']).digest('hex')
  if(process.argv.includes('--check')){console.log(label,'build OK',hash);return}
  const runs=new Map()
  const server=createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const route=req.url.split('?')[0]
    if(req.headers.host!==host){res.writeHead(403);return res.end()}
    const shot=/^\/scene\/([a-f0-9]{6})\/(\d{1,2})$/.exec(route)
    const gallery=shot&&cases[runs.get(shot[1])?.kind]
    const scenes=gallery?.survey??gallery?.photos
    const frameName=shot&&(gallery?.model?views[+shot[2]]:['jump','armor','pace','air','salvo','turn'].includes(runs.get(shot[1])?.kind)?shot[2].padStart(2,'0'):scenes?.[+shot[2]]?.[0])
    if(shot&&req.method==='POST'&&req.headers.origin==='http://'+host&&frameName){
      let body=''
      req.on('data',chunk=>{body+=chunk;if(body.length>2500000)req.destroy()})
      return req.on('end',()=>{
        try{
          const bytes=Buffer.from(body.split(',')[1],'base64')
          if(bytes.readUInt16BE(0)!==0xffd8)throw Error('JPEG required')
          const folder=join(outputDir,label+'-'+runs.get(shot[1]).kind+'-'+shot[1])
          mkdirSync(folder,{recursive:true})
          writeFileSync(join(folder,frameName+'.jpg'),bytes,{flag:'wx'})
          res.writeHead(201).end()
        }catch{res.writeHead(400).end()}
      })
    }
    if(req.method==='POST'&&req.headers.origin==='http://'+host&&route==='/bench'){
      res.setHeader('Content-Type','text/plain; charset=utf-8')
      let data=''
      req.on('data',part=>{data+=part;if(data.length>12e6)req.destroy()})
      req.on('end',()=>{
        try{res.end(save(data,runs,label,hash))}
        catch{res.writeHead(400);res.end('量測檔案寫入失敗，請確認資料格式和訪客房間。')}
      })
      return
    }
    if(req.method!=='GET'||!Object.hasOwn(pages,route)){res.writeHead(404);return res.end()}
    const mime={'/':'text/html','/game.js':'text/javascript','/manual.js':'text/javascript','/style.css':'text/css','/healthz':'application/json'}
    res.setHeader('Content-Type',mime[route]+'; charset=utf-8')
    const manual=route==='/'&&new URL(req.url,'http://'+host).searchParams.get('case')==='manual'
    res.end(manual?manualPage:pages[route])
  })
  observe(multiplayer(server),host,runs,map,legacy,supplyPoints,cityTime)
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  console.log(label,'http://'+host+'/?case=city&run=1')
}

try{
  await serve(resolve(base),true)
  await serve(process.cwd(),false)
}catch(error){console.error(error.message);process.exit(1)}
