// Local, in-memory instrumentation for "node tools/pace.js --look [--before]".
// Open /?case=free&run=1&frames=600 and create a private room. F8 saves
// early or starts another take. F9 discards the open take and starts over.
// auto=0 disables scripted controls. pixels=1 also reads one framebuffer
// pixel synchronously; use separate takes for frame-time measurements.
export const lookCases=['cross','cabin','rain','loss','free','idle','gun','swap','walk','wall','car','bike','jet','heli','hoverbike','boat','respawn','steering','pistol','drive','run']
export const lookHeader=[
  'frame,ms,rafMs,dtMs,cpuMs,tick,packets,packetAgeMs,reset,ack,correctionX,correctionY,correctionZ',
  'movementX,movementY,moves,peak,duplicate,buttons,locked,focus,visible,fullscreen,drag,control,acquiring,panel,wheel',
  'left,right,up,down,w,a,s,d,sprint,jump,crouch,aim,turnSource,sourceMask,yawWrites,pitchWrites,firstPerson,shoulder,rear,hideSelf',
  'yaw,pitch,dyaw,dpitch,lensYaw,lensPitch,lensStep,fov,range,camX,camY,camZ,anchorX,anchorY,anchorZ',
  'px,py,pz,serverX,serverY,serverZ,hp,weapon,vehicle,speed,rideYaw,ridePitch,action,npcGap,carGap,foreground',
  'width,height,bufferWidth,bufferHeight,worldX,worldY,worldZ,pixelX,pixelY,visiblePoint,farX,farY,farStep,rgb,readMs',
  'events'
].join(',')

// Only the loopback WebSocket server imports this initializer. Leave other
// players and rooms alone and let the regular simulation run after staging.
export function stageLook(w,p) {
  const kind=p.name.slice(2)
  if(!p.name.startsWith('L-')||!lookCases.includes(kind))return
  if(['gun','swap','walk','wall'].includes(kind)){
    // The historic --before room starts empty. It still needs the original
    // camera fixture. Leave a stocked player's reserve untouched.
    if(!p.inventory[2])w.give(p,2)
    w.act(p.id,'equip',kind==='gun'?2:0)
  }
  if(kind==='cross'){
    Object.assign(p,{x:0,y:0,z:127,yaw:Math.PI,pitch:-.09,weapon:2})
    const car=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats[0])
    const advance=w.step.bind(w)
    // A repeatable crossing for both revisions. Real client interpolation,
    // world geometry and camera, controlled traffic in this loopback room.
    w.step=dt=>{
      advance(dt)
      Object.assign(car,{x:6*Math.sin(w.time*2),z:125,y:0,yaw:Math.PI/2,speed:0})
    }
  }
  if(kind==='rain'){
    Object.assign(p,{x:16,y:0,z:-12.36,yaw:Math.PI,pitch:-.09,weapon:2})
  }
  if(kind==='cabin'){
    const v=w.vehicles.find(v=>v.kind==='apex'&&!v.seats[0])
    w.board(p,v,0,true)
  }
  if(kind==='loss'){
    p.protect=0;p.weapon=5
    setTimeout(()=>{if(w.players.get(p.id)===p)w.hurt(p,105,null,0)},2600)
  }
  if(kind==='wall')Object.assign(p,{x:37.82,z:-10.17,yaw:0})
  if(['walk','steering','run','pistol'].includes(kind))Object.assign(p,{x:0,z:-9,yaw:0})
  if(kind==='pistol')w.act(p.id,'equip',2)
  if(kind==='car'||kind==='drive'||kind==='bike'){
    const v=w.vehicles.find(v=>v.kind===(kind==='bike'?'bike':'sedan')&&!v.seats[0])
    Object.assign(v,{x:0,y:0,z:-26,yaw:0})
    w.board(p,v,0,true)
  }
  const flight=w.craft.find(v=>v.kind===kind)
  if(flight)w.board(p,flight,0,true)
  if(kind==='respawn'){
    p.protect=0
    setTimeout(()=>{if(w.players.get(p.id)===p)w.hurt(p,105,null,0)},1650)
  }
}

const round=(n,k=1e4)=>Number.isFinite(n)?Math.round(n*k)/k:''
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n))
const number=(q,key,def,max)=>Math.min(max,Math.max(1,Math.trunc(Number(q.get(key)))||def))
const tracked=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','ShiftLeft','Space','ControlLeft']
const gameplay=new Set([...tracked,'Tab','Escape','KeyR','KeyF','KeyV','KeyL','KeyE','KeyC','KeyM','KeyJ','KeyQ','KeyX','KeyP','KeyH','KeyZ','AltLeft',
  'Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8'])

function course(kind) {
  if(kind==='run')return [[510,1420,'KeyW'],[1700,3150,'KeyW'],[1700,3150,'ShiftLeft'],
    [2010,2270,'KeyA'],[2310,2580,'KeyD'],[2600,2760,'Space'],[3900,4510,'KeyS']]
  if(kind==='drive')return [[480,1630,'KeyW'],[760,1030,'KeyD'],[1270,1460,'KeyA'],
    [1630,2720,'Space'],[2820,3770,'KeyS'],[3900,4710,'KeyW']]
  if(kind==='steering')return [[600,3500,'KeyW'],[620,3220,'ShiftLeft'],[1600,3100,'Tab'],
    [1800,2350,'KeyD'],[2030,2220,'Space'],[3240,3700,'ArrowLeft'],[3850,4350,'ControlLeft']]
  // Time-based key transitions, not a frame-index replay: a slow renderer
  // must not turn a 0.5 second keystroke into a 5 second one.
  if(kind==='swap')return [[1100,1180,'Digit3'],[2800,2890,'Digit1'],[4200,4300,'Digit3'],[5200,5600,'Tab']]
  if(kind==='walk')return [[550,2500,'KeyW'],[1100,2400,'ShiftLeft'],[1420,1590,'Space'],
    [2630,3420,'ControlLeft'],[3600,4120,'ArrowRight'],[4360,4650,'ArrowUp'],
    [4890,5170,'ArrowDown'],[5250,5340,'Digit3'],[6000,6500,'ArrowLeft'],[7030,7100,'Digit1']]
  if(kind==='wall')return [[500,2340,'ArrowRight'],[2600,4850,'ArrowLeft'],[5200,5320,'Digit3'],[5770,6500,'ArrowRight']]
  if(['car','bike','jet','heli','hoverbike','boat'].includes(kind)){
    const airborne=['jet','heli','hoverbike'].includes(kind)
    const keys=[[400,1000,'ArrowRight'],[1220,1710,'ArrowUp'],[4200,4490,'ArrowDown'],[5300,5530,'ArrowLeft']]
    if(airborne&&kind!=='jet')keys.push([260,2400,'Space'])
    keys.push([2650,kind==='jet'?6600:3750,'KeyW'])
    return keys
  }
  return []
}

// Runs in the browser. Receive closures over the actual client, never a
// second camera or a copy of the game's input calculations.
export function watchLook({canvas,nick,view,get,traceWall,label}){
  const query=new URL(location.href).searchParams
  const full=query.get('peers')==='8'&&location.hostname==='127.0.0.1'
  let crew
  function fill(code){
    crew=Array.from({length:7},(_,i)=>{
      const ws=new WebSocket('ws://'+location.host+'/play')
      ws.onopen=()=>ws.send(JSON.stringify({type:'join',mode:'join',code,sync:2,name:'R-'+i}))
      return ws
    })
    const timer=setInterval(()=>{
      const t=performance.now()/1000
      crew.forEach((ws,i)=>{
        if(ws.readyState===1)ws.send(JSON.stringify({type:'input',x:Math.cos(t+i),z:Math.sin(t+i),yaw:t+i,sprint:i%2===0}))
      })
    },100)
    window.addEventListener('pagehide',()=>{clearInterval(timer);crew.forEach(ws=>ws.close())},{once:true})
  }
  const kind=lookCases.includes(query.get('case'))?query.get('case'):'free'
  if(query.has('fp'))view.settings.firstPerson=query.get('fp')==='1'
  const max=number(query,'frames',600,6000)
  const scripted=query.get('auto')!=='0'?course(kind):[]
  const pixels=query.get('pixels')==='1',color=new Uint8Array(4)
  let run=number(query,'run',1,9999)
  nick.value='L-'+kind
  nick.oninput()
  const note=document.createElement('output')
  note.style.cssText='position:fixed;top:2px;left:2px;z-index:99999;color:white;background:#11202fe6;pointer-events:none;font:12px monospace;padding:4px 8px'
  document.body.appendChild(note)
  const report=text=>{note.textContent=label+' / '+kind+' / '+text}
  report('建立私人房間開始量測')
  const held=new Set()
  let lines=[],start=0,frame=0,previous,point,far,reading,active=false,ready=true,saving=false
  let cpu=0,buttons=0,lastMouse,source=0,mask=0,yawWrites=0,pitchWrites=0,moveIndex=0
  let events=[],dx=0,dy=0,peak=0,count=0,duplicates=0,packets=0,reset=0,cx=0,cy=0,cz=0
  const relative=t=>round(t-start,100)
  function resetFrame(){
    events=[]
    dx=dy=peak=count=duplicates=packets=reset=cx=cy=cz=source=mask=yawWrites=pitchWrites=0
    reading=null
  }
  // A frame can contain both a hardware event and a later automatic turn.
  // Record each source and all effective angle writes, including same-frame
  // cancellations. A write of zero only clears the game's per-frame source.
  for(const prop of ['turnSource','yaw','pitch']){
    let value=view[prop]
    Object.defineProperty(view,prop,{configurable:true,enumerable:true,get(){return value},set(v){
      if(active&&prop==='turnSource'&&v){source=v;mask|=1<<v}
      if(active&&value!==v&&prop!=='turnSource'){
        if(prop==='yaw')yawWrites++
        else pitchWrites++
      }
      value=v
    }})
  }
  function key(code,on){
    if(on)held.add(code)
    else held.delete(code)
    document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,cancelable:true,bubbles:true}))
  }
  function release(){for(const code of held)key(code,false)}
  function begin(){
    if(saving||!get().me)return
    active=false
    release()
    ready=false
    start=performance.now()
    previous=point=far=lastMouse=null
    lines=[lookHeader]
    frame=0
    moveIndex=0
    resetFrame()
    active=true
    report('run '+run+' / F8 儲存　F9 重錄')
  }
  async function save(){
    if(!active||!frame)return
    active=false
    saving=true
    release()
    report('寫入 '+frame+' 幀…')
    try{
      const response=await fetch('/look-'+kind+'-'+run,{method:'POST',body:lines.join('\n')+'\n'})
      if(!response.ok)throw Error('HTTP '+response.status)
      const target=await response.text()
      report(target+' · '+frame+' 幀　F8 下一段')
      lines=[]
      run++
    }catch(e){report('無法儲存 '+e.message+'　F8 重試')}
    finally{saving=false}
  }
  // Store sequences inside one CSV column. M@time:x:y:clientX:clientY:buttons:trusted
  // uses CSS-pixel movement. K/U carry only game keys, never text input.
  const event=(id,e,extra='')=>{
    if(active)events.push(id+'@'+relative(e.timeStamp)+extra)
  }
  document.addEventListener('mousemove',e=>{
    if(!active)return
    buttons=e.buttons
    dx+=e.movementX;dy+=e.movementY;count++
    peak=Math.max(peak,Math.hypot(e.movementX,e.movementY))
    if(lastMouse?.timeStamp===e.timeStamp&&lastMouse.movementX===e.movementX&&lastMouse.movementY===e.movementY&&
        lastMouse.clientX===e.clientX&&lastMouse.clientY===e.clientY)duplicates++
    lastMouse=e
    event('M',e,':'+[e.movementX,e.movementY,e.clientX,e.clientY,e.buttons,+e.isTrusted].join(':'))
  },true)
  for(const name of ['mousedown','mouseup'])document.addEventListener(name,e=>{
    buttons=e.buttons
    event(name==='mousedown'?'B':'R',e,':'+[e.button,e.buttons,+e.isTrusted].join(':'))
  },true)
  for(const name of ['keydown','keyup'])window.addEventListener(name,e=>{
    if(name==='keydown'&&!e.repeat&&!saving&&(e.code==='F8'||e.code==='F9')){
      if(e.code==='F9')begin()
      else if(active)save()
      else if(lines.length>1){active=true;save()}
      else begin()
    }
    if(gameplay.has(e.code))event(name==='keydown'?'K':'U',e,':'+e.code+':'+(+e.isTrusted)+':'+(+e.repeat))
  },true)
  for(const name of ['focus','blur','resize'])window.addEventListener(name,e=>{
    if(name==='blur')buttons=0
    event(name,e)
  })
  for(const name of ['pointerlockchange','pointerlockerror','fullscreenchange','visibilitychange']){
    document.addEventListener(name,e=>event(name,e,':'+[+(document.pointerLockElement===canvas),
      +!!document.fullscreenElement,+!document.hidden].join(':')),true)
  }
  function receive(force){
    if(full&&ready){
      if(!crew)fill(get().room.code)
      if(get().state.players.size!==8)return
    }
    if(ready)begin()
    if(!active)return
    packets++
    if(force)reset++
    events.push('N@'+relative(performance.now())+':'+(+force))
  }
  function correction(x,y,z){
    if(active){cx+=x;cy+=y;cz+=z}
  }
  // A reproducible drag, two isolated warps, a flick and a wheel selection.
  // The CSV marks all injected events as untrusted.
  const moves=kind==='pistol'?[[200,'mousedown',0,0],[270,'mouseup',0,0],
    ...[610,1360,2170,3110,3940,4810].flatMap(t=>[[t,'mousedown',0,0],[t+62,'mouseup',0,0]])]:
    [[200,'mousedown',0],[360,'mousemove',3],[540,'mousemove',430],[750,'mousemove',-430],
    [910,'mousemove',65],[930,'mousemove',92],[950,'mousemove',96],[980,'mouseup',0],
    [1930,'mousemove',150],[2590,'mousemove',0],[3990,'mousedown',0,2],[4180,'mousemove',3,2],[4590,'mouseup',0,2]]
  let mouseX
  function before(ms){
    if(!active)return
    const elapsed=ms-start
    const next=new Set()
    for(const [from,to,code] of scripted)if(elapsed>=from&&elapsed<to)next.add(code)
    for(const code of held)if(!next.has(code))key(code,false)
    for(const code of next)if(!held.has(code))key(code,true)
    if(kind==='steering'&&scripted.length||kind==='pistol'&&query.get('auto')!=='0'){
      while(moveIndex<moves.length&&elapsed>=moves[moveIndex][0]){
        const [,type,dx,button=1]=moves[moveIndex++]
        if(type==='mousedown'||get().wheel.active&&dx)mouseX=innerWidth/2
        mouseX+=dx
        canvas.dispatchEvent(new MouseEvent(type,{bubbles:true,button,buttons:type==='mouseup'||get().wheel.active?0:button===2?2:button===0?1:4,
          clientX:mouseX,clientY:innerHeight/2,movementX:dx,movementY:0}))
      }
    }
    cpu=performance.now()
  }
  const projected=(p,camera)=>{
    const v=p.clone().project(camera)
    return [round((v.x+1)*canvas.clientWidth/2),round((1-v.y)*canvas.clientHeight/2),
      +(v.z>=-1&&v.z<=1&&Math.abs(v.x)<1&&Math.abs(v.y)<1)]
  }
  function cameraFrame(camera,pos,rig,range){
    if(!active)return
    const axis=camera.getWorldDirection(camera.position.clone())
    if(!point){
      // Both weapon takes use an identical world anchor, independent of
      // camera shoulder offset, lens direction and nearby traffic.
      const origin=camera.position.clone().copy(pos)
      origin.y+=1.48
      const dir=axis.clone().set(Math.sin(view.yaw),0,Math.cos(view.yaw))
      far=origin.clone().addScaledVector(dir,32)
      const hit=traceWall(origin,dir)
      point=Number.isFinite(hit)&&hit>.01?origin.addScaledVector(dir,hit):far.clone()
    }
    const [x,y,inside]=projected(point,camera),[fx,fy,visible]=projected(far,camera)
    const lensYaw=Math.atan2(axis.x,axis.z),lensPitch=Math.asin(Math.max(-1,Math.min(1,axis.y)))
    const lensStep=previous?axis.angleTo(previous.axis):0
    const farStep=visible&&previous?.visible?Math.hypot(fx-previous.fx,fy-previous.fy):undefined
    reading={axis,lensYaw,lensPitch,lensStep,range,foreground:rig.foreground?.size||0,first:!!rig.firstPerson,hide:!!rig.hideSelf,
      pos:[pos.x,pos.y,pos.z],cam:camera.position.toArray(),fov:camera.fov,
      x,y,inside,fx,fy,visible,farStep,yaw:view.yaw,pitch:view.pitch}
  }
  const snap=number(query,'photo',0,5000)
  function rendered(renderer,final=false){
    if(final){
      if(active&&query.has('photo')&&frame+1===snap&&location.hostname==='127.0.0.1'){
        canvas.toBlob(blob=>fetch('/frame-'+kind+'-'+run,{method:'POST',body:blob}),'image/jpeg',.97)
      }
      return
    }
    if(!active||!reading||!pixels||!reading.inside)return
    const begin=performance.now(),gl=renderer.getContext()
    const x=Math.min(canvas.width-1,Math.max(0,Math.floor(reading.x*canvas.width/canvas.clientWidth)))
    const y=Math.min(canvas.height-1,Math.max(0,Math.floor((1-reading.y/canvas.clientHeight)*canvas.height)))
    gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,color)
    reading.rgb=color[0]*65536+color[1]*256+color[2]
    reading.read=performance.now()-begin
  }
  function after(ms,dt){
    if(!active)return
    const cost=performance.now()-cpu
    const {me,keys,drag,control,acquiring,panel,wheel,state,room}=get()
    if(!me){save();return}
    const r=reading
    if(!r)return
    const ride=state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle)
    const nearest=all=>{
      let d=Infinity
      for(const a of all.values())if(!me.vehicle||a.id!==me.vehicle&&a.vehicle!==me.vehicle)
        d=Math.min(d,Math.hypot(a.x-r.pos[0],a.y-r.pos[1],a.z-r.pos[2]))
      return round(d,100)
    }
    if(full){
      signal('draw')
      events.push('seats@'+state.players.size,'ping@'+(room.ping||0),'rate@'+(room.syncHz||15))
    }
    if(kind==='cross'){
      const ret=document.getElementById('reticle').style
      const obstruction=document.getElementById('obstruction')
      events.push('sight@'+round(parseFloat(ret.left)*canvas.clientWidth/100)+':'+round(parseFloat(ret.top)*canvas.clientHeight/100)+':'+Number(!!obstruction&&!obstruction.hidden))
    }
    const precise=n=>round(n,1e8)
    const values=[++frame,relative(ms),round(view.frameMs,1000),round(dt*1000,1000),round(cost-(r.read||0),1000),
      view.tick,packets,round(performance.now()-view.received,100),reset,me.ack,round(cx),round(cy),round(cz),
      dx,dy,count,round(peak),duplicates,buttons,+(document.pointerLockElement===canvas),+document.hasFocus(),
      +!document.hidden,+!!document.fullscreenElement,+!!drag,+!!control,+!!acquiring,+!!panel.open,+!!wheel.active,
      ...tracked.map(k=>+keys.has(k)),+!!view.aim,source,mask,yawWrites,pitchWrites,+r.first,view.settings?.shoulder,+!!view.rear,+r.hide,
      precise(r.yaw),precise(r.pitch),precise(previous?angle(r.yaw-previous.yaw):0),precise(previous?r.pitch-previous.pitch:0),
      precise(r.lensYaw),precise(r.lensPitch),precise(r.lensStep),round(r.fov),round(r.range),
      ...r.cam.map(precise),...r.pos.map(precise),...['x','y','z'].map(k=>round(view.pos[k])),
      round(me.x),round(me.y),round(me.z),me.hp,me.weapon,ride?.kind||'foot',round(ride?.speed??me.speed),
      precise(view.rideYaw),precise(ride?.pitch),me.action,nearest(state.npcs),nearest(state.vehicles),r.foreground,
      canvas.clientWidth,canvas.clientHeight,canvas.width,canvas.height,...point.toArray().map(precise),r.x,r.y,r.inside,
      r.fx,r.fy,round(r.farStep),r.rgb,round(r.read,1000),events.join('|')]
    lines.push(values.join(','))
    previous=r
    resetFrame()
    if(frame===max)save()
    else if(frame%30===0)report('run '+run+' / '+frame+' of '+max+'　F8 儲存　F9 重錄')
  }
  function signal(name){
    if(active)events.push(name+'@'+relative(performance.now()))
  }
  globalThis.qaSignal=signal
  return {before,after,receive,correction,cameraFrame,rendered,signal}
}
