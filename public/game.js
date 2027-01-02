import './intro-barrier.js'
import {labAction} from './eclipse.js'
import {interact} from './abyss.js'
import {stopAt} from './exploration.js'
import {qualityName} from './quality.js'
import {flightKeys,flies,hasVerticalControl} from './flight-input.js'
import {seekerPrompt,equipmentKey,gunOf,isGunner,canMagnify,hasSecondary,missileMode,fighter} from './gunnery.js'
import {WEAPON,isMelee,isGun,isSniper,scopedRifle,fireInterval,fistHoldDelay,categoryOf,groups} from './arsenal.js'
import { supplyFeedback } from './supply-feedback.js'
import {createView,label} from './view.js'
import {resolveKey,keyHint,shortcut} from './controls.js'
import {lookControl,ridingPitch} from './look.js'
import {options,save,$,notify,settings,pause,saveState,dialog,showPractice,practiceCount,store,showMap,showBoard,hud,radarFrame,showDamage} from './hud.js'
import {previewRounds,confirmHit,logKill,clearCombat} from './hud.js'
import {startAudio,sound,ambience,spatial,environment} from './sfx.js'
import {playArcade} from './arcade-games.js'
import {attractionAt} from './leisure.js'
import {unpack} from './sync.js'
import {trackDrops,missingHint} from './recovery.js'
import {weaponWheel,wheelSteps,syncScope,changeScope,advanceScope,slotWeapon} from './wheel.js'
import {guideDelivery,finishDelivery,routeBearing} from './navigation.js'
import {setDestination} from './navigation.js'
import {craftPicker} from './summon-ui.js'
import {gestures} from './gestures.js'
import {prediction} from './motion.js'
import {autoFullscreen,exitScreen} from './fullscreen.js'
import {shotCue,ordnanceCue,contactPoint,impactCue,combatHistory,confirmation,hitBearing,surface} from './feedback.js'
import {weapons,heavyInput,useTarget,riding,canUseRiderGun,fleetSpecs,craftSpecs as craftStats} from './rules.js'
import {gunPreview,firearm} from './gun-preview.js'
import {clientVersion,maintenanceNote,profileBackups,updatePage} from './release.js'

import {guardFrames} from './frame-guard.js'
import {frameChannel,supportsFrames} from './frame-channel.js'
import {packInput,controlStream} from './input-wire.js'
import {showPing} from './ping.js'
import {frameLog,monitor} from './frame-log.js'
const trace=frameLog()
let interrupted=false,resumeMenu
const canvas=$('world'),panel=$('panel'),nick=$('name')
const {sin,cos,min,max,PI,hypot}=Math
let scene,ws,room,me,joining,backoff=0,lastFrame=0,keys=new Set()
const state={},view={gestures:gestures(),pos:{x:0,y:0,z:0},yaw:PI,pitch:-.09,aim:false,settings:options}
const look=lookControl(view,options)
const wheel=weaponWheel($('loadout'),t=>keyHint(options.keys,t))
const picker=craftPicker($('summonWheel'),panel,dialog,kind=>{
  if(me?.hp&&!leaving&&!backoff&&!document.hidden&&ws?.readyState===WebSocket.OPEN)act('callCraft',kind)
},notify,pin=>{setDestination(room,pin);notify('已導航至'+pin.name)})
const movement=prediction(view.pos)
const combat=combatHistory()
const gun=gunPreview()
const swings=[]
let swingTrigger
const enterFullscreen=autoFullscreen(document)
let cameraControl=false,acquiring=false
let closeCabinet=null,exitingCabinet=false,lastRide=null
function syncPark(){
  if(!me?.arcade){
    closeCabinet?.()
    closeCabinet=null
    exitingCabinet=false
  }else if(!closeCabinet&&!exitingCabinet){
    resetInput()
    releasingPointer=!!document.pointerLockElement
    closeCabinet=playArcade(me.arcade-1,esc=>{
      escapeDown=esc
      closeCabinet=null
      exitingCabinet=true
      act('leaveArcade')
      canvas.focus({preventScroll:true})
    })
  }
  const changed=(me?.attraction??null)!==lastRide
  if(changed){
    lastRide=me?.attraction??null
    if(me){
      resetInput()
      view.yaw=lastRide?0:me.yaw
      view.pitch=-.085
    }
  }
  return changed
}
let releasingPointer=false,manualWindow=false,escapeDown=false,leaving=false,exitTimer
let draining=false,updating=false,refreshing=false,finishing=false,unconfirmed=false
$('windowed').onclick=async()=>{manualWindow=true;await exitScreen(document)}
// Some hosts consume keydown when releasing fullscreen or pointer lock.
// Browsers can deliver pointer-lock exit, fullscreen exit and Escape in
// different orders. Consume a single cancellation without reopening Pause.
let cancelledPicker=-Infinity
function cancelPicker(){
  if(picker.held||picker.choosing){
    picker.dismiss()
    resetInput()
    cancelledPicker=performance.now()
    return true
  }
  return performance.now()-cancelledPicker<250
}
function escapeScreen(e){
  if(closeCabinet||exitingCabinet)return
  if(e.key!=='Escape'&&e.code!=='Escape')return
  if(e.type==='keyup'){
    if(escapeDown){escapeDown=false;return}
  }else escapeDown=true
  if(!e.repeat&&cancelPicker()){e.preventDefault();return}
  if(e.repeat||!me||panel.open)return
  e.preventDefault()
  manualWindow=!!document.fullscreenElement
  openSettings()
  exitScreen(document)
}
document.addEventListener('keydown',escapeScreen,true)
document.addEventListener('keyup',escapeScreen,true)
document.addEventListener('fullscreenchange',()=>{
  look.reset(null,performance.now())
  if(!document.fullscreenElement&&me&&!manualWindow&&!cancelPicker()&&!panel.open)openSettings()
  manualWindow=false
})
const params=new URL(location.href).searchParams
// Opt-in guest sessions can exercise the deployed client without loading an
// existing identity's name or receipt. Never persist this mode in settings.
const guest=params.get('guest')==='1'
const backups=guest?null:profileBackups()
const meta=name=>document.querySelector?.('meta[name="'+name+'"]')?.content
const version=clientVersion(typeof __TN_RELEASE__!=='undefined'?__TN_RELEASE__:'',
  meta('tn-release'),meta('tn-recovery'))
const roomCode=/^\d{3}$/
let invite=params.get('room')
if(!roomCode.test(invite))invite=null
const status=$('server'),error=$('error')
function report(e){
  globalThis.tnIntro?.fail('場景載入失敗，請確認 WebGL 2 可用後重試。')
  error.textContent='無法顯示 3D 場景，請確認 WebGL 2 已啟用或重新載入。'
  $('banner').textContent=error.textContent
  console.error(e)
}
async function health(){
  if(room||version.enabled)return
  try{
    const response=await fetch('/healthz',{cache:'no-store',signal:AbortSignal.timeout(8500)})
    if(!(await response.json()).ok)throw Error()
    status.textContent='伺服器在線';status.style.setProperty('--light','#69ffd0')
  }catch{status.textContent='等候伺服器';status.style.setProperty('--light','#ffb26b');setTimeout(health,5000)}
}
health()
async function siteRequest(path){
  try{
    const response=await fetch('/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
      body:'{}',signal:AbortSignal.timeout(path==='visit'?15000:2500)})
    if(response.ok)return await response.json()
  }catch{/* Anonymous play remains available offline from the identity service. */}
}
async function lobbyVisit(){
  const notice=$('privacyNotice')
  notice.hidden=false
  if(invite)$('privacyLink').href='/auth/login?room='+invite+'#privacy'
  if(globalThis.tnIntro?.active)await globalThis.tnIntro.playbackDone
  // Let the lobby paint its privacy link before requesting the visitor cookie.
  if(notice.isConnected)await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
  const info=await siteRequest('visit')||await siteRequest('visit')
  if(!info&&location.origin!=='https://taipeinight.duckdns.org')notice.hidden=true
  return info
}
const lobbyIdentity=guest&&document.querySelector?.('#loginLink')?lobbyVisit():null
if(lobbyIdentity&&location.origin==='https://taipeinight.duckdns.org'){
  $('loginLink').hidden=false
  if(invite)$('loginLink').href='/auth/login?room='+invite
}
lobbyIdentity?.then(info=>{
  if(!info?.enabled)return
  const login=$('loginLink')
  login.hidden=false
  login.textContent=info.signedIn?'帳號與登出':'Google 登入'
  if(invite)login.href='/auth/login?room='+invite
  $('adminLink').hidden=!info.admin
})
if(guest){
  $('subtitle').textContent='訪客遊玩　不讀取或儲存個人進度'
  nick.autocomplete='off'
  nick.value=''
}else try{nick.value=localStorage.getItem('tn-name')||''}catch{}
if(version.recovery)$('subtitle').textContent=(guest?'訪客 · ':'')+maintenanceNote
nick.oninput=()=>{$('count').textContent=nick.value.length+' / 12';if(!updating&&!unconfirmed)error.textContent=''}
nick.oninput()
if(invite)$('quick').firstChild.textContent='加入房間 '+invite
function busy(on){
  for(const el of document.querySelectorAll('.entry button'))el.disabled=on
}
function showMenu(reason=''){
  if(leaving||room){
    options.stats=false
    $('stats').hidden=true
    scene?.resize?.()
  }
  resumeMenu?.()
  picker.dismiss()
  clearTimeout(exitTimer);leaving=draining=finishing=false
  if(panel.open)panel.close()
  document.exitPointerLock?.()
  exitScreen(document)
  joining=room=me=null
  showPing($('ping'),undefined,'未連線')
  syncPark()
  if(invite){
    invite=null
    if(guest&&document.querySelector?.('#loginLink')){
      $('privacyLink').href='/auth/login#privacy'
      $('loginLink').href='/auth/login'
    }
    const url=new URL(location.href)
    url.searchParams.delete('room')
    history.replaceState(null,'',url.href)
    $('quick').firstChild.textContent='快速加入'
  }
  $('menu').hidden=false;$('hud').hidden=true
  $('messages').replaceChildren();$('banner').textContent=''
  combat.clear()
  gun.clear()
  view.draw=view.reloadCue=view.motor=null
  view.flash=view.gun=null
  view.linkActive=false;view.deck=null
  clearCombat(true)
  error.textContent=reason;busy(updating);resetInput();ambience(null,0,false,0)
}
function savingForUpdate(){
  picker.dismiss()
  releaseControl()
  releasingPointer=!!document.pointerLockElement
  document.exitPointerLock?.()
  const note=room?.profile?'版本更新中，正在儲存個人進度。請勿關閉分頁。':'版本更新中，正在安全離房。'
  if(room){
    pause(me,leave,room.profile,()=>scene?.resize?.())
    saveState('saving',note)
  }
  error.textContent=$('banner').textContent=note
}
function outdated(info){
  if(unconfirmed)return
  updating=true
  if(refreshing||leaving||finishing||draining)return
  if(ws?.readyState===WebSocket.OPEN&&ws.joinSent){
    // An initial join may still be acquiring a profile lease. Wait for its
    // welcome/rejection rather than racing quit against the server's open.
    if(ws.accepted){savingForUpdate();leave()}
    return
  }
  const pending=ws
  ws=null
  pending?.close()
  showMenu()
  refreshing=true
  let next=updatePage(location.href,info)
  try{
    // Share the rolling-deploy guard with the server's stale-module stub.
    const key='tn-asset-refresh',last=Number(sessionStorage.getItem(key))
    if(last&&Date.now()-last<30000)next=null
    else if(next)sessionStorage.setItem(key,String(Date.now()))
  }catch{} // The URL marker alone still prevents a reload loop.
  if(!next){
    error.textContent='更新尚未完成，請稍後重新整理。瀏覽器備份已保留。'
    return
  }
  error.textContent='有新版本，將自動更新並返回主選單。'
  setTimeout(()=>location.replace(next),1250)
}
const versionWarning='暫時無法確認遊戲版本，正在自動重試…'
let checkTimer,checkFailures=0
function scheduleCheck(){
  if(checkTimer||document.hidden||room||joining||leaving||refreshing||unconfirmed)return
  const delay=min(30000,1200*2**min(checkFailures++,5))
  checkTimer=setTimeout(()=>{
    checkTimer=null
    if(!document.hidden&&!room&&!joining&&!leaving&&!refreshing&&!unconfirmed)verify(true)
  },delay)
}
async function verify(force=false){
  if(!version.enabled)return true
  let info
  try{info=await version.check(force)}
  catch{
    status.textContent='等候伺服器';status.style.setProperty('--light','#ffb26b')
    if(!room&&!joining&&!unconfirmed&&!refreshing){
      if(!error.textContent)error.textContent=versionWarning
      scheduleCheck()
    }
    return false
  }
  clearTimeout(checkTimer)
  checkTimer=null
  checkFailures=0
  if(error.textContent===versionWarning)error.textContent=''
  status.textContent='伺服器在線';status.style.setProperty('--light','#69ffd0')
  if(!version.matches(info)){outdated(info);return false}
  // A restart can bring back exactly the same build. Only a successful
  // check on the menu may release the join buttons. Never auto-rejoin.
  if(updating&&!refreshing&&!unconfirmed&&!joining&&!room&&!finishing&&!leaving){
    updating=false
    busy(false)
    error.textContent='伺服器已恢復，請重新選擇房間。'
  }
  if(updating||unconfirmed)return false
  if(params.has('tn-update')){
    const url=new URL(location.href)
    url.searchParams.delete('tn-update')
    params.delete('tn-update')
    history.replaceState(null,'',url.href)
    if(!joining&&!room)error.textContent='已完成更新，請選擇房間。'
  }
  return true
}
if(version.enabled){
  const wake=force=>{if(!document.hidden&&!leaving&&!refreshing&&!unconfirmed)verify(force)}
  window.addEventListener('pageshow',e=>wake(e.persisted))
  window.addEventListener('online',()=>wake(true))
  document.addEventListener('visibilitychange',()=>wake(true))
  setInterval(()=>{if(!room&&!joining)wake()},180000)
  wake()
}
function send(packet){
  if(packet.type!=='join'&&!ws?.accepted)return
  if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(packet))
}
let order=0
function act(action,value){
  if(leaving)return null
  if(['equip','reload','drop','enter','dodge','use'].includes(action))gun.wait()
  if(me&&me.hp&&(!me.vehicle||me.rideGun)&&!panel.open&&!backoff&&ws?.readyState===WebSocket.OPEN){
    if(action==='equip'&&me.weapon!==value&&me.inventory[value]){
      view.draw={id:value,start:performance.now()/1000}
      sound('switch',.59)
    }
    if(action==='reload'&&!me.reload&&firearm(me.weapon)&&me.inventory[me.weapon]?.reserve&&
      me.inventory[me.weapon].ammo<weapons[me.weapon].clip&&!view.reloadCue){
      view.reloadCue={weapon:me.weapon,seq:(view.sent||0)+1,start:performance.now()/1000}
      sound('reload')
    }
  }
  if(action==='buy'||action==='order'){
    if(backoff||!room?.online||ws?.readyState!==WebSocket.OPEN)return null
    order=Math.max(order,me.order||0)+1
    send({type:'act',action,value,order})
    return order
  }
  send({type:'act',action,value})
}
function leave(){
  closeCabinet?.();closeCabinet=null;exitingCabinet=true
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
$('join').onclick=()=>{
  dialog('輸入房號','<input id="code" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="3 位數房號" aria-label="房號"><button class="primary" id="go">加入房間</button>')
  $('code').focus()
  $('go').onclick=()=>{
    const code=$('code').value.trim()
    if(!roomCode.test(code)){$('heading').textContent='房號需為 3 位數字';return}
    panel.close();start('join',code)
  }
  $('code').onkeydown=e=>{if(e.key==='Enter')$('go').click()}
}
nick.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('quick').click()}
function start(mode,code){
  if(joining||room||!scene||updating||finishing)return
  const name=nick.value.trim().slice(0,12)
  if(!name){error.textContent='先輸入你的暱稱';nick.focus();return}
  globalThis.tnIntro?.stop('join')
  const ready=scene.then?Promise.all([enterFullscreen(),scene.then(s=>s.waitForAssets())]):
    Promise.all([enterFullscreen(),scene.waitForAssets()])
  view.joinedAt=performance.now()
  if(!guest)try{localStorage.setItem('tn-name',name)}catch{}
  try{startAudio(options);sound('ui')}catch{/* Play without audio if no device is available. */}
  busy(true)
  error.textContent='正在進入城市…'
  unconfirmed=false
  joining={type:'join',sync:3,mode,name,code,look:options.color<0?undefined:+options.color+8*options.outfit,
    outfit:options.outfit,profile:!guest,release:version.release,recovery:version.recovery}
  backoff=0
  // No socket, profile lease or character can be created while the first
  // view is still being built. The user gesture for fullscreen stays above.
  if(scene.then||scene.ready){
    const attempt=joining
    ready.then(()=>{
      if(joining===attempt&&!updating&&!leaving)prepare()
    },()=>{
      if(joining===attempt)showMenu('載入失敗，請重新載入後再試。')
    })
  }else prepare(ready)
}
async function prepare(ready,second=false){
  const attempt=joining
  if(version.enabled){
    const ok=await verify(true)
    if(!attempt||joining!==attempt||updating||leaving)return
    if(!ok){
      if(room)retry(ws)
      else if(!second){
        error.textContent='正在重新確認遊戲版本…'
        setTimeout(()=>{
          if(joining===attempt&&!updating&&!leaving&&!unconfirmed)prepare(ready,true)
        },1200)
      }else{
        showMenu(versionWarning)
        scheduleCheck()
      }
      return
    }
  }
  connect(ready)
}
function retry(socket){
  if(room){
    room.ping=view.ping=undefined
    showPing($('ping'),undefined,'重連中')
  }
  trace.mark('retry',backoff)
  if(++backoff>5){ws=null;showMenu('連線中斷，請重新加入');return}
  const line='正在重新連線… '+backoff+'/5'
  error.textContent=$('banner').textContent=line
  setTimeout(()=>{if(ws===socket&&joining&&!updating)prepare()},min(4000,450*2**backoff))
}
async function left(socket,msg){
  finishing=leaving=true
  updating=version.enabled&&(updating||draining||!!msg.update)
  ws=null
  socket.close()
  if(room?.profile)await backups?.settled()
  const notice=room?.profile?'已儲存個人進度'+(room.backupFailed?'，瀏覽器備份未更新。':''):'已離開房間'
  showMenu(notice+(updating?'　正在確認更新…':''))
  health()
  if(!await verify(true)&&updating&&!refreshing){
    // A draining instance may still be serving the old /version briefly.
    error.textContent=notice+'　等待新版上線，將自動更新。'
    setTimeout(()=>{if(updating&&!refreshing&&!document.hidden)verify(true)},15000)
  }
}
let compressedFrames=guest&&supportsFrames()
function connect(ready){
  const identity=lobbyIdentity&&lobbyIdentity.then(()=>siteRequest('ticket'))
  const socket=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
  const timeout=setTimeout(()=>{if(socket.readyState===0)socket.close()},12000)
  socket.onopen=async()=>{
    clearTimeout(timeout)
    // Connect in parallel, but don't spawn a vulnerable player during the browser transition.
    await ready
    const info=await Promise.race([identity,new Promise(resolve=>setTimeout(resolve,150))])
    if(version.enabled&&joining?.profile)await backups.settled()
    if(ws!==socket||!joining||socket.readyState!==1||updating||leaving)return
    if(joining.profile){
      const prior=backups.read()
      joining.receipt=prior.receipt
      if(prior.warning)error.textContent=$('banner').textContent=socket.warning=prior.warning
    }
    socket.joinSent=true
    const request=info?.ticket?{...joining,siteTicket:info.ticket}:joining
    send(guest?{...request,inputPack:1,repeatInput:1,...(compressedFrames&&{frameZip:1,quickFrame:1})}:request)
  }
  function receive(data){
    if(ws!==socket)return
    const beginDecode=performance.now()
    const msg=typeof data==='string'?JSON.parse(data):data
    if(msg.type==='draining'){
      if(!draining){
        draining=updating=true
        savingForUpdate()
        leaving=true
        clearTimeout(exitTimer)
      }
      return
    }
    if(msg.type==='update'){
      if(!socket.accepted)socket.joinSent=false
      if(msg.release)outdated(msg)
      else verify(true)
      return
    }
    if(msg.type==='error'){
      ws=null;socket.close()
      showMenu(msg.message+(socket.warning?' 已保留原有備份。':''))
      if(updating)verify(true)
      return
    }
    if(msg.type==='pong'&&room){
      room.ping=view.ping=Math.round(performance.now()-msg.stamp)
      showPing($('ping'),room.ping)
      trace.mark('pong',room.ping)
      return
    }
    if(msg.type==='left')return left(socket,msg)
    if(msg.type==='save-error'){clearTimeout(exitTimer);saveState('retry');return}
    if(msg.type==='receipt'&&!guest&&room?.profile){
      const session=room
      room.savedAt=new Date().toLocaleTimeString('zh-TW',{hour12:false})
      backups.save(msg).then(result=>{
        if(session!==room)return
        room.backupFailed=!!result.warning
        if(result.warning&&!leaving)$('banner').textContent=result.warning
      })
      return
    }
    if(msg.type==='welcome'){
      socket.accepted=true
      socket.inputPack=guest&&msg.inputPack===1
      if(socket.inputPack)socket.pack=msg.repeatInput===1?controlStream():packInput
      lastFrame=performance.now()
      gun.clear()
      view.reloadCue=view.motor=view.draw=null
      view.flash=view.gun=null
      if(joining.resume&&room?.id===msg.id&&room.code===msg.code){
        for(const k of ['pin','beforeDelivery','beforeLoss','alt','atlas','layers'])msg[k]=room[k]
      }
      room=msg;backoff=0
      showPing($('ping'))
      view.syncHz=room.syncHz??15
      room.reconnected=!!joining.resume
      joining={...joining,mode:'join',code:room.code,resume:room.resume,profile:!guest&&room.profile}
      if(updating||!version.matches(msg)){outdated(msg);return}
      $('banner').textContent=''
      send({type:'ping',stamp:performance.now()})
      return
    }
    if(msg.type!=='frame'||!room||leaving)return
    unpack(msg,state)
    trace.decode+=performance.now()-beginDecode
    if(msg.full)trace.mark('full-snapshot')
    room.radarAt=performance.now()
    if(msg.syncHz)view.syncHz=room.syncHz=msg.syncHz
    view.online=msg.online
    Object.assign(room,{host:msg.host,online:msg.online,tick:msg.tick,locked:msg.locked,now:msg.now})
    const prev=me
    me=state.players.get(room.id)
    if(!me)return
    const spawn=!prev||prev.id!==me.id||view.wasDead&&me.hp>0
    if(panel.open)practiceCount(state,me)
    if(!me.hp||me.kind!=='b2'||me.seat||!state.craft.get(me.vehicle)?.hp)view.bombSight=false
    const transferring=!!me.transfer
    const transferChanged=transferring!==!!view.transferring
    view.transferring=transferring
    const reset=syncPark()||transferChanged||spawn||msg.full||me.vehicle!==view.vehicle
    movement.receive(me,state,performance.now(),reset,msg.tick)
    if(!me.hp&&!view.wasDead||spawn&&view.wasDead){
      resetInput()
      if(panel.open&&!$('saveExit')&&!$('practiceCount'))panel.close()
      if(!me.hp)document.exitPointerLock?.()
      else canvas.focus({preventScroll:true})
    }
    if(spawn){clearCombat(false);view.bearingUntil=0;view.yaw=me.yaw;view.pitch=-.09;view.turnSource=5}
    if(me.vehicle!==view.vehicle||me.seat!==view.seat){
      look.board(performance.now(),me,state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle))
      view.seat=me.seat
      view.bombSight=false;view.kickX=view.kickY=0
      coax=false;view.gateMode=false;localShot=0;view.plate=null
      if(!transferChanged&&!transferring)resetInput()
    }
    const link=me.kind==='frigate'&&state.craft.get(me.vehicle)?.linkPilot===me.id
    const changed=!!view.linkActive!==link
    view.linkActive=link
    const ship=link&&state.craft.get(me.vehicle)
    if(!ship?.linkRocket)view.deck=null
    else if(view.deck?.deckId!==ship.linkRocket){
      view.deck={deckId:ship.linkRocket,deckYaw:ship.yaw,deckPitch:0}
      deckAnchor=null
    }
    if(changed)resetInput()
    if(transferChanged)resetInput(true)
    if(spawn||msg.full)view.gestures.clear()
    view.gestures.prune(state.players)
    if(reset){view.zero=view.swing=null;view.readyAt=0;view.fistRepeatAt=undefined;view.lastPunch=-Infinity;swings.length=0;swingTrigger=undefined}
    if(!me.hp||spawn||me.vehicle&&!me.rideGun){
      view.reloadCue=view.motor=view.draw=null
    }
    if(!me.hp||spawn||me.vehicle&&!me.rideGun||view.gun&&view.gun.weapon!==me.weapon)view.flash=view.gun=null
    view.vehicle=me.vehicle
    view.wasDead=!me.hp
    if(msg.full){
      releaseControl()
      $('hud').hidden=false;$('menu').hidden=true;error.textContent=''
      canvas.focus({preventScroll:true})
      notify(keyHint(options.keys,'P 地圖　·　M 免費召喚　·　Y 切換人稱'))
      notify(keyHint(options.keys,'E 互動　·　J 委託與車庫　·　Esc 選單'))
      if(room.recovery)notify(maintenanceNote)
      if(socket.warning)notify('瀏覽器備份無法驗證，原件已保留。')
      if(room.starterGrant){
        notify('舊進度補發完成　保留原進度，餘額至少 100 萬，全武器與彈藥已補滿')
        room.starterGrant=false
      }else if(room.arsenalGrant){
        notify('已補發 15 款新裝備，原有武器、彈藥與餘額均保留')
        room.arsenalGrant=false
      }
    }
    view.ping=room.ping
    view.tick=msg.tick
    view.received=lastFrame=performance.now()
    // A held launcher can load, fire and restart its countdown in one tick.
    if(me.reload>(view.loading||0)&&!view.reloadCue)sound('reload')
    if(view.reloadCue&&(me.reload||me.ack>=view.reloadCue.seq||me.weapon!==view.reloadCue.weapon||!me.hp))view.reloadCue=null
    view.loading=me.reload
    if(me.threat!==view.threat&&me.threat)sound('threat')
    view.threat=me.threat
    for(const e of msg.events)if(combat.accept(e)&&gun.accept(e)){
      if(interrupted&&['shot','mounted','web','boom','crash','burst','splash','swing','bounce'].includes(e.type))continue
      if(e.id!==me.id&&!interrupted)view.gestures.accept(e,view.received/1000)
      try{eventEffect(e)}catch{trace.incidentAt('event-effect')}
    }
    gun.reconcile(me)
    if(combat.heartbeat(me.hp,view.received)&&!document.hidden&&!options.mute)sound('heartbeat')
    trackDrops(room,me,state,txt=>notify(keyHint(options.keys,txt)),spawn)
    if(wheel.active){
      if(!me.hp||me.vehicle||reset)wheel.close()
      else wheel.update(me,room.drops)
    }
    // Remove only the automatic route. A manual or mission pin survives boarding.
    const delivery=room.pin?.delivery
    if(delivery&&(me.vehicle===delivery||!(state.craft.get(delivery)??state.vehicles.get(delivery))?.hp))finishDelivery(room)
    room.reserved=gun.reserved(me.weapon)
    view.accelerating=!!me.vehicle&&!me.seat&&held('KeyW')&&!held('KeyS')&&!panel.open
    view.sprinting=held('ShiftLeft')
    hud(me,state,room,view)
    room.reconnected=false
    view.pin=room.nav?.pin
  }
  socket.onclose=()=>{
    trace.mark('socket-closed')
    clearTimeout(timeout)
    if(ws!==socket||!joining)return
    if(leaving||updating){
      ws=null;updating=false;unconfirmed=true
      showMenu('退出時失去連線，尚未確認最後存檔。請重新加入核對。')
      health();return
    }
    picker.dismiss()
    releaseControl()
    retry(socket)
  }
  if(compressedFrames)frameChannel(socket,receive,()=>{compressedFrames=false})
  else socket.onmessage=event=>receive(event.data)
}
let checkedAt=performance.now()
setInterval(()=>{
  const now=performance.now(),delayed=now-checkedAt>3500
  checkedAt=now
  if(!me||leaving)return
  // Let queued messages drain after a suspended tab or a blocked main thread.
  if(!delayed&&now-lastFrame>7500&&ws?.readyState===1&&ws.accepted)ws.close()
  else send({type:'ping',stamp:now})
},1000)
function pulse(el,ms){
  for(const a of el.getAnimations())a.cancel()
  el.animate([{opacity:1},{opacity:0}],{duration:ms})
}
let lastGlass=-Infinity
function eventEffect(e){
  if(e.type==='supply')return supplyFeedback(e,me,options)
  if(e.type==='delivery'&&e.id===me.id&&!craftStats[e.kind]&&hypot(e.x-me.x,e.z-me.z)>18)
    guideDelivery(room,{...e,name:'交車位'})
  if(e.type==='craftDelivery'&&e.id===me.id&&Object.hasOwn(fleetSpecs,e.kind)){
    if(me.vehicle===e.vehicle)return
    guideDelivery(room,e)
    notify(fleetSpecs[e.kind].name+' · '+(e.reason?e.reason+' · ':'')+e.name+'　'+Math.round(hypot(me.x-e.x,me.z-e.z))+' m　'+keyHint(options.keys,'靠近按 F 搭乘'))
    return sound('ui')
  }
  const play=(type,level,src=e)=>spatial(type,level,me,view.yaw,src,undefined,e.type==='horn'?e.kind:e.voice)
  if(e.type==='boom'&&e.wreck){
    // An emergency exit can move the listener before this frame arrives.
    // Keep the occupant cue independent of occlusion and visual effects.
    if(e.crew?.includes(me.id)||me.vehicle===e.wreck)sound('wreckBlast',.95)
    else if(e.forceWreck&&e.id===me.id)play('wreckBlast',.68)
    else play('wreckBlast',max(0,1-hypot(me.x-e.x,me.y-e.y,me.z-e.z)/115))
    scene.effect(e,me)
    return
  }
  if(e.type==='web'){scene.effect(e,me);return play('webCatch',max(0,1-hypot(me.x-e.x,me.z-e.z)/48))}
  if(e.type==='plate'&&e.id===me.id){
    const label=e.heat==null?(e.broken?'破甲':'命中車體'):
      e.broken?'車體熔毀':e.heat===100?'熔穿裝甲':'命中 · 熔甲 '+e.heat+'%'
    view.plate={until:performance.now()+(e.broken?850:e.heat!=null?390:580),heat:e.heat,broken:e.broken,
      text:label+' −'+Math.round(e.damage)}
    return
  }
  if(e.type==='airImpact'||e.type==='venom')return scene.effect(e,me)
  if(e.type==='mounted'){
    if(e.id===me.id&&me.kind==='jetpack'&&me.vehicle===e.source){
      view.kickX=(view.kickX||0)+(Math.random()-.5)*.006
      view.kickY=Math.min(.038,(view.kickY||0)+.007)
    }
    const predicted=e.id===me.id&&localShot&&e.trigger===localShot
    if(predicted)localShot=0
    const material=e.projectile?null:surface({...e,type:'shot',weapon:3},state.vehicles,245,state.craft)
    scene.effect(e,me,material,predicted)
    if(!predicted)play(e.voice,max(0,1-hypot(me.x-e.x,me.z-e.z)/85))
    return
  }
  if(e.type==='deepEcho')return play('deepEcho',max(0,1-hypot(me.x-e.x,me.y-e.y,me.z-e.z)/160))
  if(e.type==='nitro')return play('nitro',max(0,1-hypot(me.x-e.x,me.z-e.z)/58))
  if(e.type==='splash')scene.effect(e,me)
  if(e.type==='prop'&&(e.kind==='crate'||e.kind==='panel'))scene.effect({...e,type:'crash',speed:4},me)
  if(e.type==='tyre'||e.type==='prop'||e.type==='splash')return play(e.type,max(0,1-hypot(me.x-e.x,me.z-e.z)/28))
  if(e.type==='canopyOpen'||e.type==='canopyLand')return play(e.type,max(0,1-hypot(me.x-e.x,me.z-e.z)/48))
  if(['smoke','flame','douse','overheat'].includes(e.type))return play(e.type,max(0,1-hypot(me.x-e.x,me.z-e.z)/38))
  if(e.type==='empty')return play('empty',e.id===me.id?.75:max(0,.48-hypot(me.x-e.x,me.z-e.z)/12))
  if(e.type==='motor')return play(e.start?'starter':'stopMotor',max(0,1-hypot(me.x-e.x,me.z-e.z)/26))
  if(e.type==='repair')return play('service',max(0,1-hypot(me.x-e.x,me.z-e.z)/16))
  if(e.type==='reward'&&e.id===me.id)return sound('ui')
  if(e.type==='horn'||e.type==='jam'||e.type==='voice'){
    const d=hypot(me.x-e.x,me.z-e.z)
    return play(e.cue||e.type,max(0,1-d/(e.type==='voice'?14:46)))
  }
  if(e.type==='swing'){
    if(e.id===me.id){
      // A slow acknowledgement may arrive during the next jab. Bind
      // confirmed strikes in trigger order without restarting the new pose.
      const now=performance.now()
      const i=swings.findIndex(s=>s.weapon===e.weapon&&s.heavy===e.heavy&&s.trigger===e.trigger)
      if(i>=0){
        const [s]=swings.splice(i,1)
        s.strike=e.strike
        s.combo=e.combo
        view.lastPunch=s.start*1000
        return
      }
      view.lastPunch=now
      view.swing={start:now/1000,weapon:e.weapon,heavy:e.heavy,combo:e.combo,strike:e.strike}
    }
    return play(shotCue(e).sound,max(0,1-hypot(me.x-e.x,me.z-e.z)/14))
  }
  if(e.type==='bounce'){
    scene.effect(e,me)
    play(ordnanceCue(e),.57*max(0,1-hypot(me.x-e.x,me.z-e.z)/26))
    return
  }
  if(e.type==='pole'||e.type==='glass'){
    if(e.type==='pole'){
      const body=state.vehicles.get(e.id)??state.craft.get(e.id)
      scene.effect({...e,type:'crash',y:e.y+.64,speed:body?max(3,hypot(body.speed,body.lateral||0)):12},me)
    }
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
    else scene.effect(e,me)
    play(e.type==='burst'?'boom':'launch',max(0,1-hypot(me.x-e.x,me.y-e.y,me.z-e.z)/70))
  }
  if(e.by===me.id&&coax&&(e.type==='locked'||e.type==='lost')){
    notify(e.type==='locked'?'目標鎖定':'失去鎖定')
    sound(e.type)
  }
  if(e.type==='notice'&&(!e.id||e.id===me.id)){
    notify(e.text)
    if(e.id&&$('purchaseInfo'))$('purchaseInfo').textContent=e.text
  }
  if(e.type==='hit'){
    const contact=contactPoint(e),victim=e.id===me.id,local=e.by===me.id&&!victim
    const screen=contact&&scene.effect({...contact,local,targetId:e.id,impact:e.impact},me)
    if(local||victim){
      const c=confirmation(e)
      confirmHit(c,local,!!me.vehicle)
      showDamage(e,actor(e.id),label(actor(e.id)),screen,victim)
      if(local)sound(c.sound,.86)
      else play(c.broken?'shatter':c.mark==='shield'?c.sound:'hurt',.86,contact??me)
    }else if(contact?.melee)play(impactCue(e),max(0,.68-hypot(me.x-contact.x,me.z-contact.z)/15),contact)
    if(local){
      if(contact?.melee&&view.swing?.weapon===e.weapon&&e.strike===view.swing.strike){
        view.swing.contact=performance.now()/1000
        view.swing.hold=(contact.strong||contact.down)?.085:.055
      }
    }
    if(victim){
      $('vignette').style.background='radial-gradient(ellipse,transparent 38%,'+(e.guard||e.absorbed||!e.damage?'#269bff80':'#ff263d99')+')'
      pulse($('vignette'),380);$('vignette').style.opacity='0'
      if(Number.isFinite(e.impact)&&e.by&&e.by!==me.id){
        view.bearingUntil=performance.now()+670
        view.impact=e.impact
        pulse($('direction'),670)
      }
    }
  }
  if(e.type==='kill')logKill(e,me)
  if(e.landing==='buffer')return play('touch',max(0,.75-hypot(me.x-e.x,me.z-e.z)/25))
  if(e.type==='shot'||e.type==='boom'||e.type==='crash'){
    const ours=e.type==='shot'&&e.first!==false&&e.id===me.id&&firearm(e.weapon)
    const previewed=ours&&gun.confirm(e,view.received)
    if(ours&&!previewed&&me.hp&&me.weapon===e.weapon)view.gun={start:view.received/1000,weapon:e.weapon}
    const material=surface(e,state.vehicles,weapons[e.weapon]?.range,state.craft)
    if(material&&e.first!==false)play(material,max(0,1-hypot(me.x-e.tx,me.z-e.tz)/32),{x:e.tx,y:e.ty,z:e.tz})
    scene.effect(e,me,material,previewed)
    if(previewed)return
    const level=max(0,1-hypot(me.x-e.x,me.z-e.z)/42)
    if(e.type==='crash')play(e.face==='scrape'?'scrape':'crash',level*min(1,.25+e.speed/20))
    else if(e.type!=='shot'){
      play(ordnanceCue(e),level*min(1,(e.radius??5)/5))
      if(e.weapon!==WEAPON.STUN&&e.radius>=3)play('afterburn',level)
    }
    else{
      const cue=shotCue(e)
      if(isMelee(e.weapon)){
        if(e.stop)play(e.stop,level*(e.heavy?.86:.58),{x:e.tx,y:e.ty,z:e.tz})
        if(e.id===me.id&&view.swing?.strike===e.strike){
          view.swing.confirmed=true
          view.swing.contact=performance.now()/1000
          view.swing.stop=e.stop
          view.swing.hold=e.stop?.033:0
        }
        return
      }
      if(cue)play(cue.sound,e.weapon===WEAPON.SILENCED_PISTOL?max(0,1-hypot(me.x-e.x,me.z-e.z)/15):level)
    }
  }
  if((e.type==='buy'||e.type==='delivery')&&e.id===me.id)sound('ui')
}
// Capture the browser zoom gesture before the map or either wheel handles it.
// Do not stop propagation: game controls still receive the original delta.
window.addEventListener('wheel',e=>{
  if(e.ctrlKey&&me&&!leaving&&!document.hidden&&e.cancelable)e.preventDefault()
},{capture:true,passive:false})
let scrollAt=-Infinity,scrollSlot=0,mountedStep=wheelSteps()
window.addEventListener('wheel',e=>{
  if(me?.transfer)return
  if(me?.hp&&me.vehicle&&!me.seat&&me.kind==='excavator'&&cameraControl&&!panel.open&&!picker.held&&!e.ctrlKey&&!e.metaKey&&e.deltaY){
    e.preventDefault()
    act('equipment',e.deltaY<0?'+bucket':'-bucket')
    return
  }
  if(!me?.hp||!cameraControl||panel.open||wheel.active||picker.choosing||picker.held||
     backoff||leaving||interrupted||document.hidden||e.metaKey||e.altKey||!e.deltaY)return
  if(scopedRifle(me,view)){
    if(e.ctrlKey)return
    e.preventDefault()
    syncScope(view,me)
    changeScope(view,e,options.reverseWheel)
    return
  }
  if(me.vehicle&&me.kind==='kraken'){
    e.preventDefault()
    const n=mountedStep(e)
    if(n)act('equipment','next')
    return
  }
  // Mounted pairs have a dedicated binding, independent of quick swapping handheld weapons.
  if(me.vehicle&&!me.rideGun&&hasSecondary(me.kind)){
    const body=state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle)
    if(!isGunner(body,me)||e.ctrlKey&&!flightModifier(e))return
    e.preventDefault()
    if(view.bombSight||!mountedStep(e))return
    if(body.kind==='voidwalker'){
      const slot=((view.gateMode?2:coax?1:0)+1)%3
      view.gateMode=slot===2
      coax=slot===1
      if(view.gateMode){notify('蟲洞發射器 · '+(body.portals&&!body.portals.b?'橘門 B':'藍門 A'));input();return}
    }else coax=!coax
    notify(missileMode(body.kind,coax)?seekerPrompt:gunOf({...body,coax}).name)
    input()
    return
  }
  if(!options.quickWheel||me.vehicle&&!canUseRiderGun(me.kind)||e.ctrlKey)return
  e.preventDefault()
  const now=performance.now()
  if(now-scrollAt<100)return
  const dir=Math.sign(e.deltaY)*(options.reverseWheel?-1:1)
  if(me.vehicle){
    const slots=[0,2,3].filter(k=>me.inventory[k])
    const slot=Math.max(0,slots.indexOf(me.rideGun?me.weapon:0))
    scrollAt=now
    act('equip',slots[(slot+dir+slots.length)%slots.length])
    input()
    return
  }
  const base=me.weapon
  const start=now-scrollAt<300?scrollSlot:categoryOf(base)
  const usable=k=>{const mag=me.inventory[k];return mag&&(isMelee(k)||mag.ammo||mag.reserve)}
  for(let j=1;j<8;j++){
    const slot=(start+dir*j+8)%8,preferred=slotWeapon(me,slot)
    const k=usable(preferred)?preferred:groups[slot].find(usable)
    if(k==null)continue
    scrollAt=now;scrollSlot=slot
    act('equip',k);input();break
  }
},{passive:false})
const held=k=>keys.has(k)
const piloting=()=>me?.hp&&me.vehicle&&me.seat===0&&hasVerticalControl(me.kind)
const flightModifier=e=>piloting()&&e.ctrlKey&&!e.altKey&&!e.metaKey
const pilotKeys=new Set(['KeyW','KeyS','KeyA','KeyD','Space','KeyX','ShiftLeft','KeyC','KeyE','KeyR'])
const shifts=new Set()
// A chrome shortcut can be handled before the page ever sees W. Offer the
// browser's own close confirmation only while that risky chord is in use.
let chord=false
function guardClose(e){
  if(!(chord||held('ControlLeft')||held('ControlRight'))||!me||leaving||updating||panel.open)return
  e.preventDefault()
  e.returnValue=true
}
function clearChord(){
  window.removeEventListener('beforeunload',guardClose)
  chord=false
}
function interruptChord(e){
  if(e.cancelable)e.preventDefault()
  if(chord)return
  resetInput()
  chord=true
  window.addEventListener('beforeunload',guardClose)
  notify(keyHint(options.keys,piloting()?'放開組合鍵。Ctrl 上升，Shift 下降':'放開組合鍵。C 蹲下，V 閃避，Shift 衝刺'))
}
const wheelKeys=new Set(['KeyW','KeyS','KeyA','KeyD','ShiftLeft','KeyC','Space'])
function windup(heavy=false){
  const weapon=me.weapon,now=performance.now()
  // Firearms run from the sequenced trigger in input(), not the melee timer.
  if(isGun(weapon)||!me.hp||me.bail||me.vehicle||me.reload||now<view.readyAt||heavy&&!isMelee(weapon))return
  if(!isMelee(weapon)&&!me.inventory[weapon]?.ammo)return
  const due=isMelee(weapon)?now:view.readyAt
  if(weapon===WEAPON.FIST){
    if(now<view.fistRepeatAt)return
    view.fistRepeatAt??=now+1000*fistHoldDelay
  }
  view.readyAt=(due&&now-due<40?due:now)+1000*fireInterval(weapon,heavy)
  const previous=swings.at(-1)
  const combo=previous&&now-previous.start*1000<850?(previous.combo+1)%3:
    now-view.lastPunch<850?(me.combo+1)%3:0
  view.swing={start:now/1000,weapon,heavy,combo}
  if(isMelee(weapon)){
    view.swing.trigger=swingTrigger
    swings.push(view.swing)
    // Keep enough matching triggers for a fast knife burst at high latency.
    if(swings.length>24)swings.shift()
    sound(shotCue(view.swing).sound)
  }
}
function previewGun(now){
  if(!me||!me.hp||leaving||backoff||ws?.readyState!==WebSocket.OPEN||
     wheel.active||picker.held||panel.open||document.hidden||now-lastFrame>500)return
  gun.frame(me,now,previewRound)
  if(me.weapon===WEAPON.GATLING&&gun.startSpin()){
    sound('spool')
    view.motor=now/1000
  }
}
function previewRound(local,index){
  local.yaw=view.yaw+(view.zero?.dx||0);local.pitch=view.pitch+(view.zero?.dy||0);local.aim=view.aim
  local.casings=view.flash?.weapon===local.weapon&&!view.flash.cancelled?(view.flash.casings||1)+1:1
  view.gun=local
  view.flash=local
  spatial(shotCue(local).sound,1,me,view.yaw,me,undefined,0,index*.015)
  room.reserved=gun.reserved(me.weapon)
  previewRounds(me,room.reserved)
}
let jointAt=0,jointTravel=0,joint=0,coax=false,localShot=0,deckAnchor=null
function mountedFlash(v,pose,{voice,plasma}){
  const {muzzle,dir}=pose
  scene.effect({type:'mounted',...muzzle,voice,plasma,tx:muzzle.x+dir.x,ty:muzzle.y+dir.y,tz:muzzle.z+dir.z,preview:true},me)
  spatial(voice,1,me,view.yaw,v)
}
function controls(){
  if(view.linkActive)return {type:'input',x:0,z:0,yaw:view.yaw,pitch:view.pitch,safe:true,...view.deck}
  if(me?.transit?.type==='dive'||me?.transit?.type==='tube'){
    return {type:'input',x:0,z:+held('KeyW')-held('KeyS'),yaw:view.yaw,pitch:view.pitch,safe:true}
  }
  if(me?.transfer||me?.attraction||me?.arcade||me?.transit)return {x:0,z:0,yaw:view.yaw,pitch:view.pitch,safe:true}
  const axis=(plus,minus)=>{
    if(me?.vehicle||!held(plus)||!held(minus))return +held(plus)-held(minus)
    // Set preserves keydown order. OS repeat never reorders held keys.
    for(const code of keys)if(code===plus||code===minus)return code===plus?-1:1
  }
  const x=axis('KeyD','KeyA'),z=axis('KeyW','KeyS'),y=view.yaw
  const driver=me?.vehicle
  const flight=flightKeys(driver&&me.kind,held)
  return {type:'input',x:driver?x:sin(y)*z-cos(y)*x,z:driver?z:cos(y)*z+sin(y)*x,
    yaw:y,pitch:view.pitch,wheel:wheel.active||picker.held||picker.choosing||undefined,aim:view.aim,heavy:heavyInput(me,held('KeyQ')),
    ...(driver&&{coax,gateMode:view.gateMode||undefined,bombSight:view.bombSight||undefined,aimOffset:view.mountSight?.offset}),
    footBrake:driver&&state.vehicles.has(driver)&&held('KeyW')&&held('KeyS')||undefined,
    ...flight,...(me?.parachute&&{glideX:x,glideZ:z})}
}
function input(press=false,safe=false){
  if(me&&!leaving&&ws?.readyState===WebSocket.OPEN){
    const now=performance.now()
    const packet=movement.send(controls(),now)
    if(safe===true)packet.safe=true
    if(press===true&&packet.fire&&me.vehicle&&view.mountSight){
      const v=state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle)
      if(!view.gateMode&&isGunner(v,me)&&v.ignition!==false&&!missileMode(v.kind,coax)&&
        view.mountSight.ready&&view.mountSight.id===v.id){
        if(v.kind==='ufo'||v.kind==='ufo2'||v.kind==='hive'){
          packet.yaw=view.mountSight.yaw
          packet.pitch=view.mountSight.pitch
        }
        const gun=gunOf({...v,coax})
        if(!gun.bomb&&(!gun.interval||gun.unlimited||!v.gunWait)){
          localShot=packet.seq
          mountedFlash(v,view.mountSight.pose,gun)
        }
      }
    }
    if((packet.fire||packet.heavy)&&(!me.vehicle||me.rideGun)&&view.zero?.weapon===me.weapon&&(firearm(me.weapon)||packet.aim)){
      // The first trigger uses the displayed lens. Pointer events received
      // since the last frame must not rotate a shot already on screen.
      if(press===true){packet.yaw=view.zero.yaw;packet.pitch=view.zero.pitch}
      packet.zero=[view.zero.dx,view.zero.dy]
    }
    view.sent=packet.seq
    send(ws.pack?ws.pack(packet):packet)
    if(packet.fire||packet.heavy){
      swingTrigger??=packet.seq
      if(swings.length)swings.at(-1).trigger??=swingTrigger
    }else {swingTrigger=undefined;view.fistRepeatAt=undefined}
    gun.command(packet)
    if(packet.fire)previewGun(now)
  }
}
setInterval(input,1000/30)
const travelKeys=new Set([...wheelKeys,'ControlLeft','ControlRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
function resetInput(transfer=false){
  deckAnchor=null
  syncScope(view,null)
  view.thermal=false;view.magnification=1;mountedStep=wheelSteps();view.mountSight=null
  if(transfer){
    for(const code of keys)if(!travelKeys.has(code))keys.delete(code)
  }else{
    shifts.clear();clearChord();keys.clear()
  }
  view.zero=null;picker.cancel();wheel.close()
  view.aim=view.rear=acquiring=false
  look.reset(null,performance.now())
  input(false,!transfer||!!me?.transfer)
}
function releaseControl(){
  cameraControl=acquiring=false
  $('focusHint').setAttribute?.('data-state','waiting')
  $('focusHint').textContent='尚未接手 · 點一下取得控制，這次不會攻擊'
  resetInput()
}
function lostFocus(){picker.dismiss();releaseControl()}
window.addEventListener('blur',lostFocus)
document.addEventListener('visibilitychange',()=>{if(document.hidden)lostFocus()})
window.addEventListener('resize',()=>look.reset(null,performance.now()))
panel.addEventListener('close',releaseControl)
function openSettings(){
  if(leaving||updating)return
  releasingPointer=!!document.pointerLockElement
  resetInput()
  if(me)pause(me,leave,room.profile,()=>scene?.resize?.())
  else settings(false,leave,()=>scene?.resize?.())
}
for(const b of document.querySelectorAll('.settings'))b.onclick=openSettings
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||document.hidden||!me||me.arcade)return
  if(e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return
  const code=resolveKey(options.keys,e.code)
  if(panel.open){
    if(shortcut(e))return
    if(!e.repeat&&(code==='KeyP'&&$('map')||code==='KeyU'&&$('practiceCount'))){e.preventDefault();panel.close()}
    return
  }
  // Ctrl alone must not cancel a wheel or steal its scroll. Retain the
  // close guard even if the browser consumes the following W key.
  if((e.code==='ControlLeft'||e.code==='ControlRight')&&!e.altKey&&!e.metaKey&&!leaving&&!backoff&&!interrupted){
    e.preventDefault()
    if(!e.repeat){
      clearChord()
      keys.add(e.code)
      window.addEventListener('beforeunload',guardClose)
      if(piloting())input()
    }
    return
  }
  if(flightModifier(e)&&!leaving&&!backoff&&!interrupted){
    if(!pilotKeys.has(code))return interruptChord(e)
  }else if(shortcut(e))return interruptChord(e)
  if(chord)clearChord()
  if(!code){if(e.code==='Tab')e.preventDefault();return}
  // Includes Shift+Tab and remapped browser Find or scroll keys. Do this
  // before rejecting autorepeat, so a held Tab cannot move keyboard focus.
  e.preventDefault()
  if(interrupted||e.repeat||leaving||backoff||!me.hp&&code!=='KeyU')return
  if(code==='KeyP'&&!picker.held&&!wheel.active){
    releasingPointer=!!document.pointerLockElement
    resetInput();showMap(room,me,state,act)
    return
  }
  if(me.transfer&&!travelKeys.has(code))return
  if(picker.held||wheel.active&&!wheelKeys.has(code))return
  if(e.code==='ShiftLeft'||e.code==='ShiftRight'){
    shifts.add(e.code)
    if(shifts.size>1)return
  }
  if(me.transfer){keys.add(code);return}
  if(me.attraction&&code==='Space'){
    e.preventDefault()
    if(!e.repeat)act('parkBeat')
    return
  }
  if(me.attraction&&code!=='KeyY'&&code!=='KeyF'&&code!=='KeyP')return
  if(code==='Space'&&me.kind==='frigate'&&state.craft.get(me.vehicle)?.linkPilot===me.id){
    e.preventDefault()
    if(!e.repeat)act('equipment','launch')
    return
  }
  if(view.linkActive&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','KeyE','KeyR','KeyH'].includes(code))return
  if(code==='KeyU'){
    const v=state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle)
    if(me.swimming||me.parachute||me.rescue||stopAt(me)?.bath||v?.sinking||v?.roll||v?.destroyed||v?.stuck||v?.expired)
      return act('rescue')
    releasingPointer=!!document.pointerLockElement
    resetInput()
    return showPractice(state,act,me)
  }
  if(code==='KeyM'){
    e.preventDefault()
    if(me.vehicle||me.parachute||me.swimming||me.bail)return notify('請先回到地面，再召喚載具')
    keys.clear();shifts.clear();view.aim=view.rear=acquiring=false;view.swing=null
    const now=performance.now()
    look.reset(null,now)
    picker.start(now,options.keys)
    input()
    return
  }
  if(code==='Tab'){
    if(!me.vehicle){
      for(const k of keys)if(!wheelKeys.has(k))keys.delete(k)
      view.aim=view.rear=acquiring=false
      view.swing=null
      look.reset(null,performance.now())
      wheel.open(me,room.drops)
      input()
    }
    return
  }
  if(code==='KeyE'&&(interact(me)||labAction(me))){
    e.preventDefault()
    if(!e.repeat){
      const op=labAction(me)?.[0]
      act('use',op==='testA'||op==='testB'?(held('KeyC')?'sample':'travel'):undefined)
    }
    return
  }
  if(code==='KeyE'&&scopedRifle(me,view)){
    view.thermal=!view.thermal
    return
  }
  keys.add(code)
  if(code==='Home'){
    e.preventDefault()
    look.center(me,state.craft.get(me.vehicle)??state.vehicles.get(me.vehicle),performance.now())
  }
  if(code==='KeyV'&&me.vehicle&&!me.seat&&me.kind==='b2'){
    keys.delete('fire')
    view.bombSight=!view.bombSight
    if(view.bombSight)coax=true
    input()
    view.rear=false
  }
  if(code==='KeyY'||code==='KeyH'||code==='KeyF')view.bombSight=false
  if(code==='KeyY'){
    options.firstPerson=!options.firstPerson
    if(options.firstPerson&&me.vehicle&&riding(me.kind)&&Math.abs(view.pitch)<.18)view.pitch=ridingPitch(me.kind)??-.32
    save()
  }
  if(code==='KeyZ'&&me.kind!=='excavator'){options.shoulder*=-1;save()}
  if(code==='KeyH'&&me.vehicle&&!view.aim)view.rear=true
  if(code==='KeyQ'&&!me.vehicle&&isMelee(me.weapon))windup(true)
  if(code==='KeyN'&&!me.vehicle&&attractionAt(me)?.id){
    view.declined=attractionAt(me).id
    act('leaveArcade')
    notify('下次再來玩！')
    return
  }
  if(code==='KeyI')copyInvite()
  if(code==='KeyE'&&!me.vehicle){
    const {item,shop,open,booth,serving}=useTarget(me,state)
    const stop=stopAt(me)
    if(stop&&!stop.exit&&!stop.bath&&!stop.ride&&!stop.activity){view.yaw=Math.PI;view.pitch=-.1}
    if(stopAt(me)||attractionAt(me)||item){view.declined=attractionAt(me)?.id;act('use')}
    else if(serving)act(me.hp>=100?'taste':'buy',booth.id)
    else if(open){resetInput();store(shop,act,me)}
  }
  if(code==='KeyF')act('enter',held('ShiftLeft')?'steal':undefined)
  if(code==='KeyJ'){resetInput();showBoard(room,me,state,act)}
  if(me.vehicle&&me.seat===0){
    const value={KeyN:'horn',KeyL:'beam',KeyO:'engine',KeyT:'park',Comma:1,Period:2,Slash:3}[code]
    if(value)act('vehicle',value)
  }
  if(me.vehicle&&!me.seat){
    if(me.kind==='excavator'){
      const op={KeyQ:held('ShiftLeft')?'-boom':'+boom',KeyZ:'+elbow',KeyX:'-elbow'}[code]
      if(op)act('equipment',op)
    }
    if(code==='KeyV'&&me.kind==='kraken')act('equipment','shock')
    if(code===equipmentKey(me.kind)){
      act('equipment','mode')
    }
    const names=['turret','boom','elbow','bucket']
    if(code==='Backslash'||me.kind==='excavator'&&code==='KeyR'){joint=(joint+1)%names.length;notify(['旋轉台','大臂','小臂','挖斗'][joint])}
    if(me.kind==='excavator'&&['BracketLeft','BracketRight','Minus','Equal'].includes(code))act('equipment',(code==='BracketLeft'||code==='Minus'?'-':'+')+names[joint])
  }
  if(code==='KeyK')act('takeOver')
  if(code==='Backquote')act('jam')
  if(code==='KeyB')act('repair')
  if(code==='Semicolon'&&me.vehicle)act('reset')
  if(code==='KeyG'&&me.vehicle&&me.kind==='kraken')act('equipment','sonar')
  if(code==='KeyR'&&(me.kind==='kraken'||!me.vehicle||me.rideGun||isGunner(state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle),me)))act('reload')
  if(code==='KeyG'&&!me.vehicle)act('drop')
  if(code==='KeyV'&&!me.vehicle){
    movement.roll?.(controls(),me,performance.now())
    act('dodge')
  }
  if(me.vehicle?canUseRiderGun(me.kind)&&/^Digit[1-3]$/.test(code):/^Digit[1-8]$/.test(code)){
    const k=me.vehicle&&code==='Digit1'?0:slotWeapon(me,Number(code.at(-1))-1,room.drops)
    if(!me.inventory[k])notify(keyHint(options.keys,missingHint(k,room.drops)))
    else act('equip',k)
  }
  if(panel.open)resetInput()
  else input()
})
document.addEventListener('keyup',e=>{
  if(e.code==='ControlLeft'||e.code==='ControlRight'){
    if(keys.delete(e.code)){
      if(!held('ControlLeft')&&!held('ControlRight'))clearChord()
      input()
      return
    }
  }
  if(chord&&!e.ctrlKey&&!e.altKey&&!e.metaKey)clearChord()
  if(e.code==='ShiftLeft'||e.code==='ShiftRight'){
    shifts.delete(e.code)
    if(shifts.size)return
  }
  const code=resolveKey(options.keys,e.code)
  if(!code)return
  if(code==='KeyM'&&picker.held){
    e.preventDefault()
    if(!me?.hp||me.vehicle||document.hidden||panel.open||leaving||backoff)return resetInput()
    const now=performance.now()
    const locked=!!document.pointerLockElement
    picker.release(me,state,now)
    if(panel.open){
      releasingPointer=locked
      cameraControl=false
    }
    look.reset(null,now)
    input()
    return
  }
  if(code==='Tab'&&wheel.active){
    e.preventDefault()
    const id=wheel.close(me)
    look.reset(null,performance.now())
    if(id!=null)act('equip',id)
    input()
    return
  }
  if(code==='KeyH')view.rear=false
  if(keys.delete(code))input()
})
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onmousedown=e=>{
  if(interrupted)return
  if(!me?.hp||panel.open||picker.held||wheel.active||leaving||backoff||acquiring||chord||shortcut(e)&&!flightModifier(e))return
  const locked=document.pointerLockElement===canvas
  if(!locked&&(e.button===1||options.dragRight&&e.button===2))look.reset(e,performance.now())
  if(!cameraControl){
    // Consume the whole gesture, including any other button until release.
    cameraControl=acquiring=true
    $('focusHint').setAttribute?.('data-state','ready')
    const fallback=()=>{if(cameraControl&&!document.pointerLockElement)$('focusHint').textContent=me?.vehicle?'':(options.dragRight?'右鍵拖曳轉向　左鍵攻擊':'中鍵拖曳轉向　左鍵攻擊　右鍵瞄準')}
    $('focusHint').textContent='放開後即可操作'
    if(!locked){
      try{
        if(canvas.requestPointerLock)canvas.requestPointerLock()?.catch(fallback)
        else fallback()
      }catch{fallback()}
    }
    return
  }
  if(me.transfer||me.attraction||me.arcade||me.transit||view.linkActive)return
  if(e.button===0&&me.kind==='invert'&&me.vehicle&&!me.seat){input();act('equipment','mode');return}
  if(e.button===2&&me.kind==='kraken'){act('equipment','grip');return}
  if(e.button===2&&view.gateMode&&me.kind==='voidwalker'){act('equipment','cancel');return}
  if(e.button===0){keys.add('fire');windup()}
  if(e.button===2&&(!options.dragRight||locked||fighter(me.kind)||!me.vehicle&&isSniper(me.weapon))){keys.add('right');view.aim=true;syncScope(view,me)}
  input(e.button===0)
}
document.addEventListener('mouseup',e=>{
  if(!me)return
  if(e.button===0)keys.delete('fire')
  if(e.button===2){syncScope(view,null);if(options.dragRight&&look.drag)look.reset(null,performance.now());keys.delete('right');view.aim=false}
  if(e.button===1&&!document.pointerLockElement)look.reset(null,performance.now())
  if(!e.buttons){
    if(acquiring)$('focusHint').textContent=document.pointerLockElement===canvas||me?.vehicle?'':(options.dragRight?'右鍵拖曳轉向　左鍵攻擊':'中鍵拖曳轉向　左鍵攻擊　右鍵瞄準')
    acquiring=false;if(!document.pointerLockElement)look.reset(null,performance.now())
  }
  input()
})
document.addEventListener('pointerlockerror',()=>{
  if(cameraControl&&!document.pointerLockElement)$('focusHint').textContent=me?.vehicle?'':(options.dragRight?'右鍵拖曳轉向　左鍵攻擊':'中鍵拖曳轉向　左鍵攻擊　右鍵瞄準')
})
document.addEventListener('pointerlockchange',()=>{
  deckAnchor=null
  look.reset(null,performance.now())
  const cancelled=!document.pointerLockElement&&!releasingPointer&&!panel.open&&cancelPicker()
  if(!document.pointerLockElement)releaseControl()
  else if(cameraControl)$('focusHint').textContent=''
  if(cancelled)return
  if(releasingPointer||document.pointerLockElement){releasingPointer=false;return}
  if(!document.pointerLockElement&&me?.hp&&!panel.open&&!me.arcade){
    openSettings()
  }
})
document.addEventListener('mousemove',e=>{
  if(interrupted)return
  if(picker.held){picker.move(e,document.pointerLockElement===canvas);return}
  if(wheel.active){wheel.move(e,me,document.pointerLockElement===canvas);return}
  if(!me?.hp||panel.open||!cameraControl||document.hidden||view.rear)return
  if(view.linkActive){
    const d=view.deck
    if(!d)return
    // Keep the helm camera untouched. Without pointer lock anchor on the
    // first sample after activation or re-entry to avoid a sudden turn.
    const locked=document.pointerLockElement===canvas
    const dx=locked?e.movementX:deckAnchor?e.clientX-deckAnchor.x:0
    const dy=locked?e.movementY:deckAnchor?e.clientY-deckAnchor.y:0
    deckAnchor={x:e.clientX,y:e.clientY}
    if(!Number.isFinite(dx+dy)||Math.hypot(dx,dy)>360)return
    const gain=.00115*options.sensitivity
    d.deckYaw-=dx*gain*options.horizontal
    d.deckPitch=Math.min(1.28,Math.max(-1.48,d.deckPitch-dy*gain*options.vertical))
    return
  }
  if(me.vehicle&&!me.seat&&me.kind==='excavator'&&(document.pointerLockElement===canvas||e.buttons)){
    jointTravel+=e.movementX||0
    if(Math.abs(jointTravel)>=18&&performance.now()-jointAt>=90){
      act('equipment',jointTravel>0?'-turret':'+turret')
      jointAt=performance.now()
      jointTravel=0
    }
  }
  look.mouse(e,document.pointerLockElement===canvas,me,performance.now())
})
function predict(dt,t){
  syncScope(view,me)
  if(view.scopeTarget!=null)advanceScope(view,dt)
  const flight=state.craft.get(me.vehicle)
  const v=flight??state.vehicles.get(me.vehicle)
  const optics=canMagnify(v,me)&&!view.rear&&!view.photo&&!panel.open&&!document.hidden
  const mag=view.magnification??1
  view.magnification=!optics?1:held('KeyE')?Math.min(4,mag+18*dt):Math.max(1,mag-24*dt)
  if(picker.held||picker.choosing)picker.frame(me,state,t)
  if(!picker.held&&!panel.open&&!document.hidden&&me.hp){
    if(held('fire'))previewGun(t)
    if(!wheel.active&&isMelee(me.weapon)&&(held('fire')||held('KeyQ')))windup(held('KeyQ'))
    if(view.aim)view.rear=false
    if(!wheel.active&&!view.linkActive)look.frame(me,v,flight,held,t,dt)
    if(me.kind==='jetpack'){
      const damp=Math.exp(-dt*9)
      view.kickX=(view.kickX||0)*damp
      view.kickY=(view.kickY||0)*damp
    }
    if(!held('fire')||me.weapon!==WEAPON.GATLING||me.overheat||!me.inventory[WEAPON.GATLING]?.ammo||me.reload)view.motor=null
  }
  view.predictedCar=me.transfer?null:movement.frame(dt,controls(),me,state,t)
  let siren=0
  for(const car of state.vehicles.values())if(car.siren)siren=max(siren,1-hypot(car.x-me.x,car.z-me.z)/42)
  environment(me,room.tick/30,view.yaw)
  ambience(view.predictedCar??v,t/1000,!flies(me.kind)&&held('Space'),siren,undefined,options.firstPerson,state,me,view.yaw)
}
function rotateIndicator(element,angle){
  if(Math.abs(angle-element.lastBearing)<.002)return
  element.lastBearing=angle
  element.style.transform='rotate('+angle+'rad)'
}
const routeArrow=$('arrow')
let last=performance.now()
function frame(ms){
  const begin=performance.now()
  view.frameMs=Math.max(0,ms-last)
  const dt=min(.085,view.frameMs/1000);last=ms
  if(me)predict(dt,ms)
  const predicted=performance.now()
  if(me&&radarFrame&&ms>=radarRetry){
    try{radarFrame(me,state,room,view)}
    catch{trace.mark('radar-error');radarRetry=ms+2000}
  }
  const routeAngle=me?routeBearing(room.nav,view,me.vehicle):null
  if(routeArrow.hidden!==(routeAngle===null))routeArrow.hidden=routeAngle===null
  if(routeAngle!==null)rotateIndicator(routeArrow,routeAngle)
  if(me&&ms<view.bearingUntil)rotateIndicator($('direction'),hitBearing(view.yaw,view.impact,me.vehicle&&view.rear))
  const renderStart=performance.now()
  scene.render(ms/1000,dt,state,me,view)
  trace.sample(ms,begin,predicted,renderStart,me?lastFrame:0,scene.metrics,document.hidden)
  view.turnSource=0
  if(me&&view.joinedAt){
    view.joinMs=Math.round(performance.now()-view.joinedAt)
    view.joinedAt=null
  }
}
let radarRetry=0
async function boot(){
try{
  globalThis.tnIntro?.bindQuality(value=>{
    options.quality=qualityName(value)
    scene?.resize?.()
  })
  globalThis.tnIntro?.stage('正在建立城市與街道…')
  monitor(trace,canvas)
  scene=createView(canvas,options)
  if(scene.then)scene=await scene
  if(scene.ready)scene.ready.then(()=>globalThis.tnIntro?.ready(),report)
  const notice=document.createElement('div')
  notice.setAttribute('role','status')
  notice.style.cssText='position:fixed;top:15%;left:50%;transform:translateX(-50%);background:#142430;color:white;padding:1em;z-index:9999;pointer-events:none'
  notice.hidden=true
  canvas.parentElement.append(notice)
  resumeMenu=guardFrames(canvas,frame,{
    log:trace,
    status(message){interrupted=!!message;notice.hidden=!message;notice.textContent=message},
    pause(){
      view.swing=view.motor=view.flash=view.gun=null
      swings.length=0;swingTrigger=undefined
      releaseControl()
    },
    resume(ms,restored){
      last=ms;scene.recover(restored)
      if(me)movement.receive(me,state,performance.now(),true,room.tick)
    }
  })
}catch(e){report(e)}
}
boot()
