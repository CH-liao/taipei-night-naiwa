import {createView,label} from './view.js'
import {options,$,notify,settings,pause,saveState,dialog,store,showMap,showBoard,hud,showDamage} from './hud.js'
import {startAudio,sound,ambience,spatial,environment} from './sfx.js'
import {unpack} from './sync.js'
import {weaponWheel,throwableSlot} from './wheel.js'
import {prediction} from './motion.js'
import {autoFullscreen,exitScreen} from './fullscreen.js'
import {shotCue,ordnanceCue,contactPoint,impactCue,damageText,surface} from './feedback.js'
import {weapons,heavyInput,useTarget} from './rules.js'

const canvas=$('world'),panel=$('panel'),nick=$('name')
const {sin,cos,min,max,PI,hypot}=Math
let scene,ws,room,me,joining,backoff=0,latest=0,lastFrame=0,keys=new Set(),drag=false
const state={},view={pos:{x:0,y:0,z:0},yaw:PI,pitch:-.09,aim:false}
const wheel=weaponWheel($('loadout'))
const movement=prediction(view.pos)
const enterFullscreen=autoFullscreen(document)
let cameraControl=false,acquiring=false
let releasingPointer=false,manualWindow=false,escapeDown=false,leaving=false,exitTimer
$('windowed').onclick=async()=>{manualWindow=true;await exitScreen(document)}
// Some hosts consume keydown when releasing fullscreen or pointer lock.
function escapeScreen(e){
  if(e.key!=='Escape'&&e.code!=='Escape')return
  if(e.type==='keyup'){
    if(escapeDown){escapeDown=false;return}
  }else escapeDown=true
  if(e.repeat||!me||panel.open)return
  e.preventDefault()
  manualWindow=!!document.fullscreenElement
  openSettings()
  exitScreen(document)
}
document.addEventListener('keydown',escapeScreen,true)
document.addEventListener('keyup',escapeScreen,true)
document.addEventListener('fullscreenchange',()=>{
  if(!document.fullscreenElement&&me&&!manualWindow&&!panel.open)openSettings()
  manualWindow=false
})
let invite=new URL(location.href).searchParams.get('room')?.toUpperCase()
if(!/^[A-Z0-9]{6}$/.test(invite))invite=null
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
  clearTimeout(exitTimer);leaving=false
  if(panel.open)panel.close()
  document.exitPointerLock?.()
  exitScreen(document)
  joining=room=me=null
  if(invite){
    invite=null
    history.replaceState(null,'',location.pathname)
    $('quick').firstChild.textContent='快速加入'
  }
  $('menu').hidden=false;$('hud').hidden=true
  $('messages').replaceChildren();$('banner').textContent=''
  $('damage').replaceChildren()
  for(const id of ['wound','injury','finish','direction','marker','vignette'])for(const a of $(id).getAnimations())a.cancel()
  error.textContent=reason;busy(false);resetInput();ambience(null,0,false,0)
}
function send(packet){
  if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(packet))
}
function act(action,value){send({type:'act',action,value})}
function leave(){
  if(ws?.readyState!==WebSocket.OPEN)return saveState('failed','等候網路重新連線後再試。')
  resetInput()
  leaving=true
  send({type:'quit'})
  clearTimeout(exitTimer)
  exitTimer=setTimeout(()=>saveState('retry'),5200)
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
  const ready=Promise.all([enterFullscreen(),scene.waitForAssets()])
  view.joinedAt=performance.now()
  try{localStorage.setItem('tn-name',name)}catch{}
  try{startAudio(options);sound('ui')}catch{/* Play without audio if no device is available. */}
  busy(true)
  error.textContent='正在進入城市…'
  let receipt
  try{receipt=localStorage.getItem('tn-save')}catch{}
  joining={type:'join',mode,name,code,profile:true,receipt:receipt?.length<=1700?receipt:undefined};backoff=0;connect(ready)
}
function connect(ready){
  const socket=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
  const timeout=setTimeout(()=>{if(socket.readyState===0)socket.close()},12000)
  socket.onopen=async()=>{
    clearTimeout(timeout)
    // Connect in parallel, but don't spawn a vulnerable player during the browser transition.
    await ready
    if(ws===socket&&joining&&socket.readyState===1)send(joining)
  }
  socket.onmessage=({data})=>{
    if(ws!==socket)return
    const msg=JSON.parse(data)
    if(msg.type==='error'){ws=null;socket.close();showMenu(msg.message);return}
    if(msg.type==='pong'&&room){room.ping=Math.round(performance.now()-msg.stamp);return}
    if(msg.type==='left'){
      ws=null;socket.close()
      showMenu(room?.profile?'已儲存個人進度':'已離開房間')
      health()
      return
    }
    if(msg.type==='save-error'){clearTimeout(exitTimer);saveState('retry');return}
    if(msg.type==='receipt'&&room?.profile){
      joining.receipt=msg.receipt
      try{localStorage.setItem('tn-save',msg.receipt)}catch{$('banner').textContent='瀏覽器無法儲存備份，請檢查網站儲存設定。'}
      return
    }
    if(msg.type==='welcome'){
      room=msg;backoff=0
      joining={...joining,mode:'join',code:room.code,resume:room.resume,profile:room.profile}
      $('banner').textContent=''
      send({type:'ping',stamp:performance.now()})
      return
    }
    if(msg.type!=='frame'||!room)return
    unpack(msg,state)
    Object.assign(room,{host:msg.host,online:msg.online,tick:msg.tick,locked:msg.locked,now:msg.now})
    const prev=me
    me=state.players.get(room.id)
    if(!me)return
    const spawn=!prev||prev.id!==me.id||view.wasDead&&me.hp>0
    const reset=spawn||msg.full||me.vehicle!==view.vehicle
    movement.receive(me,state,performance.now(),reset)
    if(!me.hp&&!view.wasDead||spawn&&view.wasDead){
      resetInput()
      if(panel.open&&!$('saveExit'))panel.close()
      if(!me.hp)document.exitPointerLock?.()
      else canvas.focus({preventScroll:true})
    }
    if(spawn){view.yaw=me.yaw;view.pitch=-.09}
    if(me.vehicle!==view.vehicle){
      latest=performance.now()
      const seat=state.craft.get(me.vehicle)
      if(seat){view.yaw=seat.yaw;view.pitch=-.14;resetInput()}
    }
    if(reset){view.swing=null;view.readyAt=0;view.lastPunch=-Infinity}
    view.vehicle=me.vehicle
    view.wasDead=!me.hp
    if(msg.full){
      releaseControl()
      $('hud').hidden=false;$('menu').hidden=true;error.textContent=''
      canvas.focus({preventScroll:true})
      notify('E 拾取　·　J 委託與車庫　·　Esc 選單')
    }
    view.tick=msg.tick
    view.received=lastFrame=performance.now()
    if(me.reload&&!view.loading)sound('reload')
    view.loading=!!me.reload
    if(me.threat!==view.threat&&me.threat)sound('threat')
    view.threat=me.threat
    for(const e of msg.events)eventEffect(e)
    if(wheel.active){
      if(!me.hp||me.vehicle||reset)wheel.close()
      else wheel.update(me)
    }
    hud(me,state,room)
    view.pin=room.nav?.pin
  }
  socket.onclose=()=>{
    clearTimeout(timeout)
    if(ws!==socket||!joining)return
    if(leaving){ws=null;showMenu('退出時失去連線，請重新加入確認最後存檔。');health();return}
    if(++backoff>5){showMenu('連線中斷，請重新加入');return}
    const line='正在重新連線… '+backoff+'/5'
    error.textContent=$('banner').textContent=line
    setTimeout(()=>{if(ws===socket&&joining)connect()},min(4000,450*2**backoff))
  }
}
setInterval(()=>{
  if(!me||leaving)return
  if(performance.now()-lastFrame>7500&&ws?.readyState===1)ws.close()
  else send({type:'ping',stamp:performance.now()})
},2000)
function pulse(el,ms){
  for(const a of el.getAnimations())a.cancel()
  el.animate([{opacity:1},{opacity:0}],{duration:ms})
}
let lastGlass=-Infinity
function eventEffect(e){
  const play=(type,level,src=e)=>spatial(type,level,me,view.yaw,src,undefined,e.voice)
  if(e.type==='reward'&&e.id===me.id)return sound('ui')
  if(e.type==='horn'||e.type==='jam'||e.type==='voice'){
    const d=hypot(me.x-e.x,me.z-e.z)
    return play(e.cue||e.type,max(0,1-d/(e.type==='voice'?14:46)))
  }
  if(e.type==='swing'){
    if(e.id===me.id){
      const now=performance.now(),s=view.swing
      const predicted=s&&!s.strike&&s.weapon===e.weapon&&s.heavy===e.heavy&&now-s.start*1000<450
      view.lastPunch=predicted?s.start*1000:now
      view.swing={start:view.lastPunch/1000,weapon:e.weapon,heavy:e.heavy,combo:e.combo,strike:e.strike}
      if(predicted)return
    }
    return play(shotCue(e).sound,max(0,1-hypot(me.x-e.x,me.z-e.z)/14))
  }
  if(e.type==='bounce'){
    scene.effect(e,me)
    play(ordnanceCue(e),.57*max(0,1-hypot(me.x-e.x,me.z-e.z)/26))
    return
  }
  if(e.type==='pole'||e.type==='glass'){
    if(e.type==='glass'){
      scene.effect(e,me)
      const now=performance.now()
      if(now-lastGlass<55||hypot(me.x-e.x,me.z-e.z)>30)return
      lastGlass=now
    }
    play(e.type,max(0,1-hypot(me.x-e.x,me.z-e.z)/32))
    return
  }
  const actor=id=>state.players.get(id)??state.npcs.get(id)
  if(e.type==='burst'||e.type==='launch'){
    if(e.type==='burst')scene.effect({...e,type:'boom'},me)
    play(e.type==='burst'?'boom':'launch',max(0,1-hypot(me.x-e.x,me.y-e.y,me.z-e.z)/70))
  }
  if(e.by===me.id&&(e.type==='locked'||e.type==='lost')){
    notify(e.type==='locked'?'目標鎖定　左鍵發射':'失去鎖定')
    sound(e.type)
  }
  if(e.type==='notice'&&(!e.id||e.id===me.id))notify(e.text)
  if(e.type==='hit'){
    const contact=contactPoint(e),victim=e.id===me.id,local=e.by===me.id&&!victim
    const screen=contact&&scene.effect({...contact,local},me)
    const level=local||victim?1:contact?.melee?max(0,.68-hypot(me.x-contact.x,me.z-contact.z)/15):0
    if(level)play(impactCue(e),level,contact??me)
    if(local||victim)showDamage(e,actor(e.id),label(actor(e.id)),screen,victim)
    if(local){
      if(contact?.melee&&view.swing?.weapon===e.weapon&&e.strike===view.swing.strike){
        view.swing.contact=performance.now()/1000
        view.swing.hold=(contact.strong||contact.down)?.085:.055
      }
      $('marker').classList.toggle('fatal',!e.hp)
      $('marker').classList.toggle('shield',!!contact?.guarded)
      pulse($('marker'),e.hp?230:410)
      if(!e.hp){
        sound('down',.76)
        $('finish').textContent='擊倒　'+label(actor(e.id))
        const badge=$('finish')
        for(const a of badge.getAnimations())a.cancel()
        badge.animate([{opacity:1},{opacity:1,offset:.68},{opacity:0}],{duration:1300}).onfinish=()=>{badge.textContent=''}
      }
      notify(label(actor(e.id))+'　'+damageText(e)+'　'+e.hp+' HP')
    }
    if(victim){
      $('vignette').style.background='radial-gradient(ellipse,transparent 38%,'+(e.guard||!e.damage?'#269bff80':'#ff263d99')+')'
      pulse($('vignette'),380);$('vignette').style.opacity='0'
      $('direction').style.transform='rotate('+(view.yaw-e.impact+PI)+'rad)';pulse($('direction'),670)
    }
  }
  if(e.type==='kill')notify(label(actor(e.by))+' 擊倒了 '+label(actor(e.id)))
  if(e.type==='shot'||e.type==='boom'||e.type==='crash'){
    const material=surface(e,state.vehicles,weapons[e.weapon]?.range,state.craft)
    if(material&&e.first!==false)play(material,max(0,1-hypot(me.x-e.tx,me.z-e.tz)/32),{x:e.tx,y:e.ty,z:e.tz})
    scene.effect(e,me,material)
    const level=max(0,1-hypot(me.x-e.x,me.z-e.z)/42)
    if(e.type==='crash')play(e.face==='scrape'?'scrape':'crash',level*min(1,.25+e.speed/20))
    else if(e.type!=='shot')play(ordnanceCue(e),level)
    else{
      const cue=shotCue(e)
      if(e.weapon<2){
        if(e.id===me.id&&view.swing?.strike===e.strike){
          view.swing.confirmed=true
          view.swing.contact=performance.now()/1000
          view.swing.hold=0
        }
        return
      }
      if(cue)play(cue.sound,level)
    }
  }
  if((e.type==='buy'||e.type==='delivery')&&e.id===me.id)sound('ui')
}
const held=k=>keys.has(k)
function windup(heavy=false){
  const weapon=me.weapon,now=performance.now()
  // Gun recoil, report and muzzle use the same confirmed shot as the tracer.
  if(weapon>=2&&weapon<=6||!me.hp||me.bail||me.vehicle||me.reload||now<view.readyAt||heavy&&weapon>1)return
  if(weapon>1&&!me.inventory[weapon]?.ammo||weapon<2&&me.stamina<(heavy?22:8))return
  view.readyAt=now+1000*weapons[weapon].rate*(heavy?1.6:1)
  const combo=now-view.lastPunch<850?(me.combo+1)%3:0
  view.swing={start:now/1000,weapon,heavy,combo}
  if(weapon<2)sound(shotCue(view.swing).sound)
}
function controls(){
  const x=+held('KeyD')-held('KeyA'),z=+held('KeyW')-held('KeyS'),y=view.yaw
  const driver=me?.vehicle
  const hover=driver&&state.craft.get(driver)?.kind==='hoverbike'
  return {type:'input',x:driver?x:sin(y)*z-cos(y)*x,z:driver?z:cos(y)*z+sin(y)*x,
    yaw:y,pitch:view.pitch,aim:view.aim,fire:held('fire')||!!hover&&held('KeyX'),heavy:heavyInput(me,held('KeyQ')),
    crouch:held('ControlLeft'),sprint:held('ShiftLeft'),jump:held('Space'),brake:held('Space')}
}
function input(){
  if(me&&!leaving&&ws?.readyState===1)send(movement.send(controls(),performance.now()))
}
setInterval(input,1000/30)
function resetInput(){wheel.close();keys.clear();view.aim=drag=false;input()}
function releaseControl(){
  cameraControl=acquiring=false
  $('focusHint').textContent='點一下接手視角　再按左鍵攻擊'
  resetInput()
}
window.addEventListener('blur',releaseControl)
panel.addEventListener('close',releaseControl)
function openSettings(){
  releasingPointer=!!document.pointerLockElement
  resetInput()
  if(me)pause(me,leave,room.profile,()=>scene?.resize())
  else settings(false,leave,()=>scene?.resize())
}
for(const b of document.querySelectorAll('.settings'))b.onclick=openSettings
document.addEventListener('keydown',e=>{
  if(e.isComposing||panel.open||!me||e.metaKey)return
  if(e.code==='Tab'||e.code==='Space'||e.code==='AltLeft'||e.code==='ControlLeft')e.preventDefault()
  if(e.repeat)return
  if(wheel.active||!me.hp||leaving)return
  if(e.code==='Tab'){
    if(me.hp&&!me.vehicle){resetInput();wheel.open(me)}
    return
  }
  keys.add(e.code)
  if(e.code==='KeyL'&&state.craft.get(me.vehicle)?.kind==='hoverbike')view.aim=true
  if(e.code==='KeyQ'&&me.weapon<2)windup(true)
  if(e.code==='KeyI')copyInvite()
  if(e.code==='KeyE'){
    const {item,shop,open}=useTarget(me,state)
    if(item)act('use')
    else if(open)store(shop,act,me)
  }
  if(e.code==='KeyF')act('enter',e.shiftKey?'steal':undefined)
  if(e.code==='KeyM')showMap(room,me,state,act)
  if(e.code==='KeyJ')showBoard(room,me,state,act)
  if(e.code==='KeyC')act('jam')
  if(e.code==='KeyB')act('repair')
  if(e.code==='KeyV')act('reset')
  if(e.code==='KeyR')act('reload')
  if(e.code==='KeyG')act('drop')
  if(e.code==='AltLeft')act('dodge')
  if(/^Digit[1-8]$/.test(e.code))act('equip',e.code==='Digit8'?throwableSlot(me):Number(e.code.at(-1))-1)
  if(panel.open)resetInput()
  else input()
})
document.addEventListener('keyup',e=>{
  if(e.code==='Tab'&&wheel.active){
    e.preventDefault()
    const id=wheel.close(me)
    if(id!=null)act('equip',id)
    return
  }
  if(e.code==='KeyL')view.aim=held('right')
  if(keys.delete(e.code))input()
})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onmousedown=e=>{
  if(!me?.hp||panel.open||wheel.active||leaving||backoff||acquiring)return
  const locked=document.pointerLockElement===canvas
  drag=!locked
  if(!cameraControl){
    // Consume the whole gesture, including any other button until release.
    cameraControl=acquiring=true
    const fallback=()=>{if(cameraControl&&!document.pointerLockElement)$('focusHint').textContent='拖曳轉向　左鍵攻擊　右鍵瞄準'}
    $('focusHint').textContent=''
    if(!locked){
      try{
        if(canvas.requestPointerLock)canvas.requestPointerLock()?.catch(fallback)
        else fallback()
      }catch{fallback()}
    }
    return
  }
  if(!locked&&e.button===0)$('focusHint').textContent=''
  if(e.button===0){keys.add('fire');windup()}
  if(e.button===2){keys.add('right');view.aim=true}
  input()
}
document.addEventListener('mouseup',e=>{
  if(!me)return
  if(e.button===0)keys.delete('fire')
  if(e.button===2){keys.delete('right');view.aim=held('KeyL')&&!!me.vehicle}
  if(!e.buttons)acquiring=drag=false
  input()
})
document.addEventListener('pointerlockerror',()=>{
  if(cameraControl&&!document.pointerLockElement)$('focusHint').textContent='拖曳轉向　左鍵攻擊　右鍵瞄準'
})
document.addEventListener('pointerlockchange',()=>{
  if(!document.pointerLockElement)releaseControl()
  if(releasingPointer||document.pointerLockElement){releasingPointer=false;return}
  if(!document.pointerLockElement&&me?.hp&&!panel.open){
    openSettings()
  }
})
document.addEventListener('mousemove',e=>{
  if(wheel.active){wheel.move(e,me,document.pointerLockElement===canvas);return}
  if(!me?.hp||panel.open||!cameraControl||document.pointerLockElement!==canvas&&!drag)return
  const speed=options.sensitivity*(view.aim?.00031:.00059)
  view.yaw-=e.movementX*speed
  view.pitch=max(-1.18,min(.97,view.pitch-e.movementY*speed))
  latest=performance.now()
})
function predict(dt,t){
  if(!panel.open&&me.hp){
    if(me.weapon<2&&(held('fire')||held('KeyQ')))windup(held('KeyQ'))
    const turn=+held('ArrowLeft')-held('ArrowRight')
    if(turn){view.yaw+=turn*dt*1.7;latest=t}
    view.pitch=max(-1.18,min(.97,view.pitch+(+held('ArrowUp')-held('ArrowDown'))*dt*.94))
  }
  const flight=state.craft.get(me.vehicle)
  const v=flight??state.vehicles.get(me.vehicle)
  if(v){
    const slide=options.steady||v.speed<4?0:Math.atan2(v.lateral||0,v.speed)*.36
    const turn=(view.rideYaw??v.yaw)+slide-view.yaw
    if(t-latest>900&&!(flight&&view.aim)){
      view.yaw+=Math.atan2(sin(turn),cos(turn))*(1-Math.exp(-4*dt))
      if(flight)view.pitch+=((flight.grounded?-.14:-.28)-view.pitch)*(1-Math.exp(-3*dt))
    }
  }else movement.frame(dt,controls(),me,state,t)
  let siren=0
  for(const car of state.vehicles.values())if(car.siren)siren=max(siren,1-hypot(car.x-me.x,car.z-me.z)/42)
  environment(me,room.tick/30)
  ambience(v,t/1000,held('Space'),siren)
}
let last=performance.now()
function frame(ms){
  view.frameMs=Math.max(0,ms-last)
  const dt=min(.085,view.frameMs/1000);last=ms
  if(me)predict(dt,ms)
  scene.render(ms/1000,dt,state,me,view)
  if(me&&view.joinedAt){
    view.joinMs=Math.round(performance.now()-view.joinedAt)
    view.joinedAt=null
  }
  requestAnimationFrame(frame)
}
try{
  scene=createView(canvas,options)
  frame(performance.now())
}catch(e){report(e)}
