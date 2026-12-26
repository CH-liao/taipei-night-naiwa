import {createView,label} from './view.js'
import {options,$,notify,settings,dialog,store,arsenal,showMap,hud,nearby} from './hud.js'
import {startAudio,sound,ambience} from './sfx.js'
import {unpack} from './sync.js'
import {moveBody} from './rules.js'

const canvas=$('world'),panel=$('panel'),nick=$('name')
const {sin,cos,min,max,PI,hypot}=Math
let scene,ws,room,me,joining,backoff=0,latest=0,lastFrame=0,keys=new Set(),drag=false
const state={},view={pos:{x:0,y:0,z:0},yaw:PI,pitch:-.09,aim:false}
const invite=new URL(location.href).searchParams.get('room')?.toUpperCase()
const status=$('server'),error=$('error')
function report(e){
  error.textContent='無法顯示 3D 場景，請確認 WebGL 2 已啟用或重新載入。'
  $('banner').textContent=error.textContent
  console.error(e)
}
async function health(){
  if(room)return
  try{
    const response=await fetch('/healthz',{cache:'no-store',signal:AbortSignal.timeout(8500)})
    if(!(await response.json()).ok)throw Error()
    status.textContent='伺服器在線';status.style.setProperty('--light','#69ffd0')
  }catch{status.textContent='等候伺服器';status.style.setProperty('--light','#ffb26b');setTimeout(health,5000)}
}
health()
try{nick.value=localStorage.getItem('tn-name')||''}catch{}
nick.oninput=()=>{$('count').textContent=nick.value.length+' / 12';error.textContent=''}
nick.oninput()
if(invite&&/^[A-Z0-9]{6}$/.test(invite))$('quick').firstChild.textContent='加入房間 '+invite
function busy(on){
  for(const el of document.querySelectorAll('.entry button'))el.disabled=on
}
function showMenu(reason=''){
  if(panel.open)panel.close()
  document.exitPointerLock?.()
  joining=room=me=null
  $('menu').hidden=false;$('hud').hidden=true
  $('messages').replaceChildren();$('banner').textContent=''
  error.textContent=reason;busy(false);resetInput();ambience(null,null,0,false,0)
}
function send(packet){
  if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(packet))
}
function act(action,value){send({type:'act',action,value})}
function leave(){
  send({type:'quit'})
  const old=ws;ws=null;old?.close()
  showMenu();health()
}
async function copyInvite(){
  if(!room)return
  const url=new URL(location.origin)
  url.searchParams.set('room',room.code)
  try{await navigator.clipboard.writeText(url.href);notify('已複製邀請連結')}
  catch{dialog('邀請朋友','<input id="code" readonly aria-label="邀請連結">');$('code').value=url.href;$('code').select()}
}
$('invite').onclick=copyInvite
$('quick').onclick=()=>invite?start('join',invite):start('quick')
$('create').onclick=()=>start('create')
$('join').onclick=()=>{
  dialog('輸入房號','<input id="code" maxlength="6" placeholder="6 位房號" aria-label="房號"><button class="primary" id="go">加入房間</button>')
  $('code').focus()
  $('go').onclick=()=>{
    const code=$('code').value.trim().toUpperCase()
    if(!/^[A-Z0-9]{6}$/.test(code)){$('heading').textContent='房號需為 6 位英數字';return}
    panel.close();start('join',code)
  }
  $('code').onkeydown=e=>{if(e.key==='Enter')$('go').click()}
}
nick.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('quick').click()}
function start(mode,code){
  if(joining||room||!scene)return
  const name=nick.value.trim()
  if(!name){error.textContent='先輸入你的暱稱';nick.focus();return}
  try{localStorage.setItem('tn-name',name)}catch{}
  startAudio(options);sound('ui');busy(true)
  error.textContent='正在進入城市…'
  joining={type:'join',mode,name,code};backoff=0;connect()
}
function connect(){
  const socket=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
  const timeout=setTimeout(()=>{if(socket.readyState===0)socket.close()},12000)
  socket.onopen=()=>{clearTimeout(timeout);if(ws===socket)send(joining)}
  socket.onmessage=({data})=>{
    if(ws!==socket)return
    const msg=JSON.parse(data)
    if(msg.type==='error'){ws=null;socket.close();showMenu(msg.message);return}
    if(msg.type==='pong'&&room){room.ping=Math.round(performance.now()-msg.stamp);return}
    if(msg.type==='welcome'){
      room=msg;backoff=0
      joining={...joining,mode:'join',code:room.code,resume:room.resume}
      $('banner').textContent=''
      send({type:'ping',stamp:performance.now()})
      return
    }
    if(msg.type!=='frame'||!room)return
    unpack(msg,state)
    room.host=msg.host;room.online=msg.online
    const prev=me
    me=state.players.get(room.id)
    if(!me)return
    const pos=view.pos
    const gap=hypot(pos.x-me.x,pos.z-me.z)
    if(msg.full||!prev||gap>2.3||me.vehicle||!me.hp){
      pos.x=me.x;pos.z=me.z
      if(msg.full||view.wasDead&&!me.respawn){view.yaw=me.yaw;view.pitch=-.09}
    }else{
      const k=gap>.55?.64:.32
      pos.x+=(me.x-pos.x)*k;pos.z+=(me.z-pos.z)*k
    }
    pos.y=me.y
    view.wasDead=!me.hp
    if(msg.full){
      $('hud').hidden=false;$('menu').hidden=true;error.textContent=''
      canvas.focus({preventScroll:true})
      notify('E 拾取　·　點擊街景控制視角　·　Esc 設定')
    }
    lastFrame=performance.now()
    for(const e of msg.events)eventEffect(e)
    hud(me,state,room)
  }
  socket.onclose=()=>{
    clearTimeout(timeout)
    if(ws!==socket||!joining)return
    if(++backoff>5){showMenu('連線中斷，請重新加入');return}
    const line='正在重新連線… '+backoff+'/5'
    error.textContent=$('banner').textContent=line
    setTimeout(()=>{if(ws===socket&&joining)connect()},min(4000,450*2**backoff))
  }
}
setInterval(()=>{
  if(!me)return
  if(performance.now()-lastFrame>7500&&ws?.readyState===1)ws.close()
  else send({type:'ping',stamp:performance.now()})
},2000)
function pulse(el,ms){
  el.animate([{opacity:1},{opacity:0}],{duration:ms})
}
function eventEffect(e){
  const actor=id=>state.players.get(id)??state.npcs.get(id)
  if(e.type==='notice'&&(!e.id||e.id===me.id))notify(e.text)
  if(e.type==='hit'){
    if(e.by===me.id){
      pulse($('marker'),270);sound('hit')
      notify(label(actor(e.id))+'　−'+e.damage+'　'+e.hp+' HP')
    }
    if(e.id===me.id){
      sound('hit')
      $('vignette').style.background='radial-gradient(ellipse,transparent 38%,#ff263d99)'
      pulse($('vignette'),380);$('vignette').style.opacity='0'
      $('direction').style.transform='rotate('+(me.yaw-me.impact+PI)+'rad)';pulse($('direction'),670)
    }
  }
  if(e.type==='kill')notify(label(actor(e.by))+' 擊倒了 '+label(actor(e.id)))
  if(e.type==='shot'||e.type==='boom'||e.type==='crash'){
    if(e.type!=='crash')scene.effect(e,me)
    const level=max(0,1-hypot(me.x-e.x,me.z-e.z)/42)
    sound(e.weapon<2?'punch':e.type,level)
  }
  if(e.type==='buy'&&e.id===me.id)sound('ui')
}
const held=k=>keys.has(k)
function controls(){
  const x=+held('KeyD')-held('KeyA'),z=+held('KeyW')-held('KeyS'),y=view.yaw
  const driver=me?.vehicle
  return {type:'input',x:driver?x:sin(y)*z-cos(y)*x,z:driver?z:cos(y)*z+sin(y)*x,
    yaw:y,pitch:view.pitch,aim:view.aim,fire:held('fire'),heavy:held('KeyQ'),
    crouch:held('ControlLeft'),sprint:held('ShiftLeft'),jump:held('Space'),brake:held('Space')}
}
function input(){
  if(me&&ws?.readyState===1)send(controls())
}
setInterval(input,1000/30)
function resetInput(){keys.clear();view.aim=drag=false;input()}
window.addEventListener('blur',resetInput)
panel.addEventListener('close',resetInput)
function openSettings(){resetInput();settings(!!me,leave,()=>scene?.resize())}
for(const b of document.querySelectorAll('.settings'))b.onclick=openSettings
document.addEventListener('keydown',e=>{
  if(e.isComposing||panel.open||!me||e.metaKey)return
  if(e.code==='Tab'||e.code==='Space'||e.code==='AltLeft'||e.code==='ControlLeft')e.preventDefault()
  if(e.repeat)return
  keys.add(e.code)
  if(e.code==='Escape'){openSettings();return}
  if(e.code==='KeyI')copyInvite()
  if(e.code==='KeyE'){
    const shop=nearby(me,state.shops,3.3)
    if(shop&&!shop.robber&&state.npcs.get(shop.clerk)?.hp&&!nearby(me,state.items,2))store(shop,act)
    else act('use')
  }
  if(e.code==='KeyF')act('enter',e.shiftKey?'steal':undefined)
  if(e.code==='KeyM')showMap()
  if(e.code==='Tab')arsenal(me,act)
  if(e.code==='KeyV')act('reset')
  if(e.code==='KeyR')act('reload')
  if(e.code==='KeyG')act('drop')
  if(e.code==='AltLeft')act('dodge')
  if(/^Digit[1-8]$/.test(e.code))act('equip',+e.key-1)
  if(panel.open)resetInput()
  else input()
})
document.addEventListener('keyup',e=>{if(keys.delete(e.code))input()})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onmousedown=e=>{
  if(!me||panel.open)return
  if(document.pointerLockElement!==canvas){
    drag=true
    try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}
  }
  if(e.button===0)keys.add('fire')
  if(e.button===2)view.aim=true
  input()
}
document.addEventListener('mouseup',e=>{
  if(!me)return
  if(e.button===0)keys.delete('fire')
  if(e.button===2)view.aim=false
  drag=false;input()
})
document.addEventListener('pointerlockchange',()=>{
  if(!document.pointerLockElement&&me&&!panel.open)openSettings()
})
document.addEventListener('mousemove',e=>{
  if(!me||panel.open||document.pointerLockElement!==canvas&&!drag)return
  const speed=options.sensitivity*(view.aim?.00031:.00059)
  view.yaw-=e.movementX*speed
  view.pitch=max(-1.18,min(.97,view.pitch-e.movementY*speed))
  latest=performance.now()
})
function predict(dt,t){
  if(!panel.open){
    const turn=+held('ArrowLeft')-held('ArrowRight')
    if(turn){view.yaw+=turn*dt*1.7;latest=t}
    view.pitch=max(-1.18,min(.97,view.pitch+(+held('ArrowUp')-held('ArrowDown'))*dt*.94))
  }
  const v=state.vehicles.get(me.vehicle)
  if(v){
    if(t-latest>900)view.yaw+=Math.atan2(sin(v.yaw-view.yaw),cos(v.yaw-view.yaw))*(1-Math.exp(-4*dt))
  }else if(me.hp&&!panel.open){
    const c=controls()
    const speed=c.crouch?2.2:c.aim?2.7:c.sprint&&me.stamina?7.5:4.5
    const scale=dt*speed/max(1,hypot(c.x,c.z))
    if(hypot(view.pos.x-me.x,view.pos.z-me.z)<.48)moveBody(view.pos,c.x*scale,c.z*scale,.34,c.crouch?1.25:1.75)
  }
  let siren=0
  for(const car of state.vehicles.values())if(car.siren)siren=max(siren,1-hypot(car.x-me.x,car.z-me.z)/42)
  ambience(me,v,t/1000,held('Space'),siren)
}
let last=performance.now()
function frame(ms){
  const dt=min(.085,(ms-last)/1000);last=ms
  if(me)predict(dt,ms)
  scene.render(ms/1000,dt,state,me,view)
  requestAnimationFrame(frame)
}
try{
  scene=createView(canvas,options)
  frame(performance.now())
}catch(e){report(e)}
