import {guideText,researchLiftHint} from './research-guide.js'
import {outingHint} from './trail-stops.js'
import {gameHint} from './venue-games.js'
import {interact,abyssLocation,inDeepLock,onBerthPad} from './abyss.js'
import {labHint,inTube} from './eclipse.js'
import {stopAt,poolAt} from './exploration.js'
import {dashSpeed} from './dash-speed.js'
import {pullAt} from './boarding.js'
import {freshOptions,qualityName} from './quality.js'
import {attractionHint} from './leisure.js'
import {boostedLimit,rotationSpeed} from './fleet-craft-physics.js'
import {coupleAngle} from './utility-kinematics.js'
import {helicopter,nitrous} from './flight-input.js'
import {seekerPrompt,reloadable,guided,isGunner,canMagnify,hasSecondary,fighter,gunOf} from './gunnery.js'
import {WEAPON,groups,isMelee,isGun,scopedRifle,scopePower} from './arsenal.js'
import {workshopPanel} from './sport-package.js'
import {showroom} from './fleet-showroom.js'
import {bounds,venues,marinas,district,roads,walls,garage,airport,water} from './map.js'
import {bindingLabel,bindings,remap,shortcut,colors,outfit,handle,keyHint,keyVersion,migrateKeys} from './controls.js'
import {allContracts as contracts,bonusJob,modPrices,gap,streets,modes} from './contracts.js'
import {lossNote} from './recovery.js'
import {navigate,setDestination} from './navigation.js'
import {openAtlas,drawMap as map} from './atlas.js'
import {boundaryGuide,canRollJet} from './flight.js'
import {cityTime,businessOpen} from './urban.js'
import {callModels} from './summon-ui.js'
import {fleetSpecs,weapons,canUseRiderGun,marine,atShelf,conditionPercent,repairCost,workshop,tach,parkClearance,entrySeat,supplies,carPrices,roadSpecs as vehicleStats,craftSpecs as craftStats,maxHealth,useTarget,vehicleActionTarget,isThrowable,throwCount,throwOffer,ammoOffer,canSupply} from './rules.js'
import {powerHit,damageText,killDetails} from './feedback.js'
import {pvp} from './balance.js'
import {startAudio,sound,volume} from './sfx.js'

export const $=id=>document.getElementById(id)
const icons={
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  settings:'M9 3l.5-1h5l.5 3 2 1 3-.6 2 4-2.4 2v2l2.4 2-2 4-3-.6-2 1-.5 2h-5L9 19l-2-1-3 .6-2-4 2.4-2v-2L2 9l2-4 3 .6L9 4Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  arrow:'M3 12h17m-7-7 7 7-7 7',
  hash:'M10 3 6 21M18 3l-4 18M3 9h19M2 15h19',
  lock:'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  keyboard:'M2 5h20v14H2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15.5h8',
  audio:'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q6 6 0 12',
  mute:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
for(const el of document.querySelectorAll('[data-icon],.settings'))el.innerHTML=icon(el.dataset.icon||'settings')
const guideContent=$('guide')?.content
for(const el of guideContent?.querySelectorAll('[data-vehicle-count]')??[])el.textContent=Object.keys(fleetSpecs).length
for(const el of guideContent?.querySelectorAll('[data-summon-count]')??[])el.textContent=callModels.length
export const options={quickWheel:true,reverseWheel:false,dragRight:false,keyTurn:1,volume:40,sensitivity:4,horizontal:1,vertical:1,hip:1,ads:1,scope:1,follow:'hold',delay:1.5,turnSpeed:3,firstPerson:false,distance:1,fov:60,shoulder:1,mute:false,quality:'mid',steady:false,stats:false,
  keys:{},color:-1,outfit:0,cross:'ring',reticle:'#ffffff',numbers:true,contrast:false,ui:1,
  combat:100,motors:100,outdoor:100,voices:100}
try{Object.assign(options,freshOptions(JSON.parse(localStorage.getItem('tn-options'))))}catch{}
options.keys=migrateKeys(options.keys,options.keyVersion)
options.keyVersion=keyVersion
export function save(){
  $('sound').innerHTML=icon(options.mute?'mute':'audio')
  const display=$('hud')
  if(display){
    display.style.setProperty('--ui',options.ui)
    display.style.setProperty('--dot',options.reticle)
    display.dataset.cross=options.cross
    display.classList.toggle('accessible',options.contrast)
    display.classList.toggle('silentText',!options.numbers)
  }
  volume(options)
  try{localStorage.setItem('tn-options',JSON.stringify(freshOptions(options)))}catch{}
}
save()
$('sound').onclick=()=>{options.mute=!options.mute;startAudio(options);save();sound('ui')}
export function notify(text){
  const row=document.createElement('div');row.textContent=text
  $('messages').prepend(row)
  if($('messages').childElementCount>4)$('messages').lastChild.remove()
  setTimeout(()=>row.remove(),4200)
}
const panel=$('panel'),content=$('content')
function replay(el,keys,duration){
  for(const a of el.getAnimations())a.cancel()
  return el.animate(keys,{duration,easing:'ease-out'})
}
const fade=(el,ms)=>replay(el,[{opacity:1},{opacity:1,offset:.68},{opacity:0}],ms)
export function confirmHit(c,local,mounted){
  if(local){
    const el=$(mounted?'mountedMark':'marker')
    el.dataset.mark=c.mark
    el.dataset.head=c.head?'yes':'no'
    fade(el,c.fatal?425:230)
  }
  if(c.broken){
    const notice=$('breakNotice')
    notice.dataset.mine=local?'no':'yes'
    update('breakText',(local?'對方':'你的')+c.broken)
    fade(notice,1100)
  }
}
export function logKill(e,me){
  if(!e.pvp||!e.by||!e.id||e.by===e.id)return
  const {attacker,victim,reason,streak,head}=killDetails(e)
  const local=e.by===me.id&&e.id!==me.id
  const row=document.createElement('div')
  row.dataset.side=local?'mine':e.id===me.id?'victim':'other'
  row.dataset.head=head?'yes':'no'
  for(const [tag,text] of [['span',attacker],['b',reason],['span',victim]]){
    const cell=document.createElement(tag)
    cell.textContent=text
    row.append(cell)
  }
  row.setAttribute('aria-label',attacker+' · '+reason+(head?' · 爆頭':'')+' · '+victim)
  const feed=$('killFeed')
  feed.prepend(row)
  if(feed.childElementCount>4)feed.lastChild.remove()
  fade(row,6800).onfinish=()=>row.remove()
  if(local){
    const badge=$('finish')
    badge.dataset.head=head?'yes':'no'
    badge.textContent=[streak,head?'⊕ 爆頭擊殺':'擊殺',victim].filter(Boolean).join('　')
    fade(badge,streak?1850:1330).onfinish=()=>{badge.textContent=''}
  }
}
// Read the server's death snapshot instead of looking up the killer live.
// Names, exchanged HP and distance must survive quits and later respawns.
export function showReport(e){
  $('deathReport').hidden=!e
  if(!e){
    for(const id of ['deathNote','fatalInfo','taken','dealt','killerHp','duelNote'])update(id,'')
    return
  }
  const {attacker,reason,region,opponent}=killDetails(e)
  const at=opponent&&Number.isFinite(e.distance)?e.distance.toFixed(1)+' m':''
  update('deathNote',opponent?'擊殺者　'+attacker:attacker)
  update('fatalInfo',[reason,at,region].filter(Boolean).join('　·　'))
  const hp=n=>Number.isFinite(n)?n+' HP':'—'
  update('taken',hp(e.taken))
  update('dealt',opponent?hp(e.dealt):'—')
  update('killerHp',opponent?hp(e.killerHp):'—')
  update('duelNote',opponent?'雙方本輪交手的生命損失，不含護具耐久':'本次生命損失')
}
export function clearCombat(newRoom){
  if(newRoom)$('killFeed').replaceChildren()
  $('damage').replaceChildren()
  for(const id of ['wound','injury','finish','direction','marker','mountedMark','breakNotice','vignette','lost']){
    for(const a of $(id).getAnimations())a.cancel()
  }
  for(const id of ['injury','finish','breakText','opponent','remaining'])update(id,'')
  showReport(null)
}
export function showDamage(hit,actor,name,screen,victim){
  const shield=hit.guard||!!(hit.absorbed||hit.vestLoss||hit.helmetLoss)
  const loss=victim?$('injury'):document.createElement('span')
  loss.textContent=damageText(hit)
  if(victim){
    loss.classList.toggle('shield',shield)
    replay(loss,[{opacity:1,transform:'translate(-50%,0)'},{opacity:0,transform:options.steady?'translate(-50%,0)':'translate(-50%,22px)'}],850).onfinish=()=>{loss.textContent=''}
    return
  }
  const strong=powerHit(hit)||!hit.hp
  const x=screen?.x??0,y=screen?.y??0
  const side=$('damage').childElementCount%2?-1:1
  loss.className='loss'+(strong?' power':'')+(shield?' shield':'')
  loss.style.left=Math.min(78,Math.max(22,(x+1)*50+side*6))+'%'
  loss.style.top=Math.min(76,Math.max(19,(1-y)*50-(isMelee(hit.weapon)?14:4)))+'%'
  $('damage').append(loss)
  replay(loss,options.steady?[{opacity:1,transform:'translateX(-50%)'},{opacity:0,transform:'translateX(-50%)'}]:[{opacity:1,transform:'translate(-50%,0) scale(.7)'},
    {opacity:1,transform:'translate(-50%,-12px) scale(1.16)',offset:.16},
    {opacity:1,transform:'translate(-50%,-29px) scale(1)',offset:.6},
    {opacity:0,transform:'translate(-50%,-50px) scale(.88)'}],strong?830:650).onfinish=()=>loss.remove()
  $('opponent').textContent=name
  $('remaining').textContent=hit.hp+' HP'
  const scale=hp=>'scaleX('+hp/maxHealth(actor)+')'
  $('left').style.transform=$('lost').style.transform=scale(hit.hp)
  const start=scale(hit.hp+hit.damage)
  replay($('lost'),[{transform:start},{transform:start,offset:.42},{transform:scale(hit.hp)}],575)
  replay($('wound'),[{opacity:1},{opacity:1,offset:.77},{opacity:0}],1450).onfinish=()=>{
    $('remaining').textContent=$('opponent').textContent=''
  }
}
$('close').onclick=()=>panel.close()
export function dialog(title,html){
  document.exitPointerLock?.()
  panel.oncancel=null
  $('close').disabled=false
  $('heading').textContent=title;content.innerHTML=html
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
export function showPractice(state,act,me){
  dialog('PvP 陪練機器人',`<section class="practice">
    <p id="practiceCount" aria-live="polite"></p>
    <button id="infantryBot"><b>1 · 純步兵陪練</b><small>全程徒步槍戰。即使你開車或起飛，也只用槍械迎戰。</small></button>
    <button id="vehicleBot"><b>2 · 純載具陪練</b><small>只駕駛武裝載具作戰。原車被摧毀前不換車，徒步時不開槍。</small></button>
    <button id="groundBot"><b>3 · 全能陪練</b><small>你徒步就槍戰，你上車就駕車或空戰。下車後保留原車。</small></button>
    <button id="clearPractice">清除所有機器人</button>
    <button id="manualRescue">緊急脫困 / 碼頭接駁</button>
  </section>`)
  for(const mode of ['infantry','vehicle','ground'])$(mode+'Bot').onclick=()=>{act('spawnBot',mode);panel.close()}
  $('clearPractice').onclick=()=>{act('clearBots');panel.close()}
  $('manualRescue').onclick=()=>{act('rescue');panel.close()}
  practiceCount(state,me)
}
function practiceSize(state){
  let n=0
  for(const p of state.players.values())if(p.bot)n++
  return n
}
export function practiceCount(state,me){
  const line=$('practiceCount')
  if(!line)return
  const n=practiceSize(state)
  const label='目前 '+n+' / 3 隻　·　房內共 '+state.players.size+' / 8　·　真人優先'
  if(line.textContent!==label)line.textContent=label
  $('infantryBot').disabled=$('groundBot').disabled=$('vehicleBot').disabled=!me.hp||n>=3||state.players.size>=8
  $('clearPractice').disabled=!n
  $('manualRescue').disabled=!me.hp
}
function guide(back=()=>panel.close()){
  dialog('操作說明',$('guide').innerHTML)
  for(const row of content.querySelectorAll('dt,dd,p')){
    const text=row.textContent
    row.textContent=text==='1–8'&&Object.keys(options.keys).some(k=>k.startsWith('Digit'))?
      Array.from({length:8},(_,i)=>keyHint(options.keys,String(i+1))).join(' '):keyHint(options.keys,text)
  }
  $('guideBack').onclick=back
}
export function settings(playing,leave,resize,back){
  dialog('遊戲設定',$('options').innerHTML)
  for(const input of content.querySelectorAll('[data-setting]')){
    const k=input.dataset.setting
    if(input.type==='checkbox')input.checked=options[k]
    else input.value=options[k]
    input.oninput=()=>{
      options[k]=input.type==='checkbox'?input.checked:input.type==='range'||['shoulder','outfit','color'].includes(k)?+input.value:input.value
      if(k==='quality'){
        options.quality=qualityName(options.quality)
        globalThis.tnIntro?.quality(options.quality)
        resize()
      }
      save()
    }
  }
  const keys=$('rebind')
  if(keys?.append){
    function refresh(){
      $('viewKey').textContent=keyHint(options.keys,'Y')
      for(const b of keys.children)b.textContent=bindings[b.value]+'　'+bindingLabel(options.keys[b.value]||b.value)
    }
    for(const action of Object.keys(bindings)){
      const b=document.createElement('button')
      b.value=action
      b.onclick=()=>{
        refresh()
        b.textContent='按下新鍵…'
        b.onkeydown=e=>{
          if(e.code==='Escape')return
          e.preventDefault()
          if(shortcut(e)||!remap(options.keys,action,e.code)){b.textContent='請改用其他鍵';return}
          save()
          b.onkeydown=null
          refresh()
        }
      }
      b.onblur=()=>{b.onkeydown=null;refresh()}
      keys.append(b)
    }
    $('restoreKeys').onclick=()=>{options.keys={};save();refresh()}
    refresh()
  }
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{$('full').textContent='瀏覽器不支援'}
  }
  $('settingsGuide').onclick=()=>guide(()=>settings(playing,leave,resize,back))
  $('back').textContent=playing?'返回遊戲選單':'返回主選單'
  $('back').onclick=back??(()=>panel.close())
}
document.addEventListener('click',e=>{if(e.target.closest('.help'))guide()})
const profileLabel=personal=>personal?'個人存檔':'訪客 · 不存檔'
export function pause(me,onSave,personal,resize){
  dialog('遊戲選單',$('pauseMenu').innerHTML)
  const mode=$('saveMode'),exit=$('saveExit')
  mode.textContent=profileLabel(personal)
  mode.classList.toggle('guest',!personal)
  $('saveScope').textContent=personal?
    '保留遊戲幣、武器與彈藥、投擲物、背心、頭盔和已購車款。請用同一瀏覽器的同一份個人資料繼續遊戲。':
    '這是訪客連線，退出後不保留本次進度。若已在其他分頁進城，請回到原分頁儲存。'
  $('resume').onclick=()=>panel.close()
  const subpage=show=>{
    const warning=exit.dataset.state==='failed'&&$('saveStatus').textContent
    show(()=>{
      pause(me,onSave,personal,resize)
      if(warning)saveState('failed',warning)
    })
  }
  $('pauseSettings').onclick=()=>subpage(back=>settings(true,onSave,resize,back))
  $('pauseGuide').onclick=()=>subpage(guide)
  exit.dataset.profile=personal?'personal':'guest'
  exit.onclick=async()=>{
    if(exit.disabled)return
    saveState('saving')
    try{await onSave()}
    catch{if($('saveExit')===exit)saveState('failed')}
  }
  saveState('idle')
  $('resume').focus({preventScroll:true})
}
export function saveState(status,message=''){
  const exit=$('saveExit'),notice=$('saveStatus')
  if(!panel.open||!exit)return
  const personal=exit.dataset.profile==='personal',saving=status==='saving',retry=status==='retry'
  const failed=retry||status==='failed'
  // Once quit has reached the server, the avatar has already left the room.
  // Only failures before sending quit can safely offer to continue playing.
  exit.dataset.state=failed?'failed':status
  for(const button of panel.querySelectorAll('button'))button.disabled=saving||(retry&&button!==exit)
  panel.oncancel=saving||retry?e=>e.preventDefault():null
  exit.textContent=personal?(saving?'儲存中…':failed?'重試儲存並退出至主選單':'儲存並退出至主選單'):
    (saving?'退出中…':failed?'重試退出至主選單':'退出至主選單')
  notice.textContent=message||(saving?'請稍候，完成前請勿關閉分頁。':
    retry&&personal?'尚未確認儲存成功，請重試。若持續失敗，重新載入網頁只能恢復上次成功儲存的進度。':failed?
    (personal?'未能確認儲存成功，請檢查連線後重試。':'退出失敗，請重試。'):'')
  if(failed)exit.focus()
}
export function store(shop,act,me){
  if(shop.type==='garage')return showroom(me,act,dialog,panel)
  const food=shop.type==='food'
  const stock=food?['food','drink','med']:[1,2,3,4,5,6,7,8,'ammo','armor','helmet',...groups.flat().filter(k=>k>8)]
  const listing=i=>{
    const v=weapons[i]??supplies[i],ammo=i==='ammo',offer=isThrowable(i)?throwOffer(me,i):ammo?ammoOffer(me):null
    const price=offer?.price??v.price,owned=me.inventory[i],equipped=i===me.weapon
    const info=ammo?offer.cap?weapons[me.weapon].name+' × '+offer.count+' · '+offer.held+'/'+offer.cap:'請先裝備槍械':
      offer?'× '+offer.count+'　持有 '+throwCount(me,i)+' / '+v.max:weapons[i]?
      (v.launcher?'爆風 '+v.blast+' · '+v.radius+' m':(v.category===3?'每顆 ':'')+pvp[i].join(' / '))+(v.clip?'　彈匣 '+v.clip:'　近戰'):
      {armor:'背心 '+(me.armor||0)+'/100 · 減傷 25%',helmet:'頭盔 '+(me.helmet||0)+'/50 · 減傷 20%',med:'恢復生命',food:'恢復生命',drink:'恢復 15 點生命'}[i]
    const disabled=offer?!offer.count:weapons[i]?!!owned:!canSupply(me,i)
    const cost=disabled?(weapons[i]&&!offer?equipped?'已裝備':'已持有':ammo&&!offer.cap?'—':'已滿'):(price>me.money?'不足 ':'')+'＄'+price
    return {disabled:disabled||price>me.money,html:v.name+(equipped&&offer?' ✓':'')+'<small>'+info+'</small><b>'+cost+'</b>'}
  }
  const rows=stock.map(i=>{
    const {disabled,html}=listing(i)
    return '<button class="listing'+(isThrowable(i)?' throwable':'')+'" '+(disabled?'disabled':'')+'>'+html+'</button>'
  }).join('')
  dialog(shop.name??(food?'蛙好便利店':'夜線軍需'),'<div class="balance">可用遊戲幣 <b id="cash">＄'+me.money.toLocaleString('en-US')+
    '</b></div>'+(food?'':'<p>對玩家近距離傷害依序為頭部、胸部、手臂或大腿。霰彈按每顆計算。頭盔保護頭部，背心保護胸腹。</p>')+
    '<div class="shelf">'+rows+'</div><div id="purchaseInfo" role="status">選購後可繼續購物</div><button class="danger" id="rob" '+(shop.cooldown?'disabled':'')+'>'+(shop.cooldown?'警戒中 · '+Math.ceil(shop.cooldown)+' 秒':'發動搶劫 · 留在櫃檯 4 秒')+'</button>')
  const rowsUI=content.querySelectorAll('.listing'),rob=$('rob')
  rob.hidden=atShelf(me,shop)
  let pending=0
  rowsUI.forEach((el,i)=>el.onclick=()=>{
    if(pending||el.disabled)return
    pending=act('buy',stock[i])
    if(pending===null){
      $('purchaseInfo').textContent='連線中斷，訂單未送出。請等候重新連線。'
      return
    }
    $('purchaseInfo').textContent='確認交易中…'
    for(const row of rowsUI)row.disabled=true
  })
  rob.refresh=(current=me,reconnected=false)=>{
    // Full packets replace the player object. An ordinary full packet can
    // precede an in-flight order. Only a resumed session closes that window.
    me=current
    const waiting=pending&&(me.order??0)<pending
    if(waiting&&!reconnected)return
    if(waiting)update('purchaseInfo','重新連線成功，上次訂單未送達，請重新選購。')
    else if(pending&&$('purchaseInfo').textContent==='確認交易中…')
      update('purchaseInfo','已同步交易結果，請查看餘額及持有數量。')
    else if(reconnected&&pending===null)update('purchaseInfo','重新連線成功，請重新選購。')
    pending=0
    update('cash','＄'+me.money.toLocaleString('en-US'))
    rowsUI.forEach((el,i)=>{
      const row=listing(stock[i])
      if(el.innerHTML!==row.html)el.innerHTML=row.html
      el.disabled=row.disabled
    })
  }
  rob.onclick=()=>{act('rob');panel.close()}
  rob.dataset.shop=shop.id
}
const specs={...vehicleStats,...craftStats}
const transport={boat:'快艇',jet:'戰機',heli:'直升機',hoverbike:'飛行機車'}
export function showBoard(room,me,state,act,tab='jobs'){
  const group=[...state.players.values()].filter(p=>p.team)
  const active=group.find(p=>p.job)?.job
  const tabs={jobs:'城市委託',fleet:'私人車庫',friends:'車隊與房間'}
  dialog('夜線通訊站','<nav class="boardTabs">'+Object.entries(tabs).map(([key,label])=>
    '<button data-tab="'+key+'" aria-pressed="'+(tab===key)+'">'+label+'</button>').join('')+'</nav>'+
    '<div class="balance">完成 '+(me.completed||0)+' 份委託<b>＄'+me.money.toLocaleString('en-US')+'</b></div><div id="board"></div>')
  for(const b of content.querySelectorAll('[data-tab]'))b.onclick=()=>showBoard(room,me,state,act,b.dataset.tab)
  function add(tag,name,text){
    const el=document.createElement(tag)
    if(name)el.className=name
    el.textContent=text
    $('board').append(el)
    return el
  }
  function button(title,details,go,disabled=false){
    const b=add('button','task',title)
    const line=document.createElement('small')
    line.textContent=details;b.append(line)
    b.disabled=disabled
    b.onclick=()=>{panel.close();go()}
    return b
  }
  if(tab==='jobs'){
    if(me.job){
      const {kind,index}=me.job,spec=contracts[kind]
      add('h3','',spec.name+'　'+index+' / '+spec.steps.length)
      for(const [i,step] of spec.steps.entries())add('div',i===index?'current':'', (index>i?'✓　':(i+1)+'　')+step.name+' · '+modes[step.mode])
      button('導航至委託目標','取代手動設點',()=>setDestination(room,null))
      button('取消委託','放棄這次報酬，可重新接單',()=>act('cancelJob'))
      return
    }
    add('p','',me.team?'車隊成員各自接同一份委託、依序過點。所有接單者抵達才結算，兩人以上每人多 20%。':'點選接單。每三分鐘輪換一份加成委託。想和朋友合作可先加入車隊。')
    contracts.forEach((spec,i)=>{
      const shared=me.team&&active
      const bonus=shared?active.bonus:bonusJob(room.tick/30)===i
      const start=shared&&active.kind===i?'跟隊　':''
      const title=start+spec.name+'　＄'+spec.reward+(bonus&&(!shared||start)?'　+25%':'')
      button(title,spec.seconds+' 秒 · '+(spec.steps[0].fleet?spec.steps[0].fleet.kinds.map(k=>specs[k].name).join('、')+' · ':'')+spec.steps.map(s=>s.name).join(' → '),()=>{
        setDestination(room,null);act('job',i)
      },!!shared&&!start)
    })
    add('p','','倒地或逾時即失敗。駕車及航行關卡限駕駛，空中巡檢高度至少 12 公尺，其他依站點指示。離房後時間照算，換房續跑為單人。')
  }else if(tab==='fleet'){
    button('導航至夜線車行',Object.keys(specs).length+' 款展示、試駕、購買與交車',()=>setDestination(room,{...garage.door,name:'夜線車行'}))
    const favorites=me.favorites??[]
    for(const kind of [...favorites,...me.garage.filter(k=>!favorites.includes(k))]){
      if(fleetSpecs[kind]?.facility)continue
      const pinned=favorites.includes(kind)
      const level=me.mods?.[kind]??0,cost=modPrices[level+1]
      const special=craftStats[kind],list=special?state.craft:state.vehicles
      const car=[...list.values()].find(v=>!v.loan&&v.owner===me.id&&v.kind===kind)
      add('h3','',(pinned?'★ ':'')+specs[kind].name+'　'+(level?'性能 '+level+' 階':'原廠'))
      button(pinned?'取消最愛':'加入最愛','收藏的載具優先顯示',()=>act('favorite',{kind,on:!pinned}))
      if(car){
        const locate=button('定位私車','',()=>setDestination(room,{x:car.x,y:car.y,z:car.z,name:specs[kind].name}))
        locate.classList.add('locate')
        locate.refresh=()=>{
          const v=list.get(car.id)
          locate.disabled=!v?.hp
          locate.lastChild.textContent=!v?'已回庫':!v.hp?'維修回庫倒數 '+Math.ceil(v.respawn)+' 秒':
            district(v.x,v.z)+'　'+Math.round(Math.hypot(v.x-me.x,v.z-me.z))+' m · 耐久 '+conditionPercent(v.hp,specs[v.kind].hp)+'%'
        }
        locate.refresh()
      }
      if(special){
        button('安排交付','前往可用的召喚站或碼頭',()=>act('callCraft',kind),!!me.vehicle)
      }else button('叫車',me.vehicle?'下車後可叫車':'附近路邊交車 · 需有空位 · 冷卻 25 秒',()=>act('summon',kind),!!me.vehicle)
      const full=Object.hasOwn(carPrices,kind)
      {
      const style=me.styles?.[kind]??0
      const form=add('details','dress','')
      const summary=document.createElement('summary')
      summary.textContent=full?'外觀改裝 · 車漆、輪圈與尾翼':'外觀改裝 · 車漆'
      form.append(summary)
      const choices=[['車漆','原廠','絳紅','針葉綠','珍珠白','琥珀','風暴藍'],['輪圈','原廠','網格','渦輪','拉力'],['尾翼','原廠','碳纖維高尾翼']]
      const selects=choices.slice(0,full?3:1).map(([title,...list],i)=>{
        const label=document.createElement('label'),sel=document.createElement('select')
        label.textContent=title
        list.forEach((text,k)=>sel.add(new Option(text,k)))
        sel.value=Math.floor(style/[1,6,24][i])%list.length
        label.append(sel);form.append(label)
        return sel
      })
      const apply=button('套用外觀　＄75',room.profile?'變更後自動儲存':'僅適用本局',()=>act('style',{kind,style:code()}))
      const code=()=>+selects[0].value+6*(selects[1]?.value||0)+24*(selects[2]?.value||0)
      form.append(apply)
      form.onchange=()=>{apply.disabled=!!me.vehicle||me.money<75||code()===style}
      form.onchange()
      }
      {
        const prior=me.kits?.[kind]??0
        const form=add('details','dress',''),title=document.createElement('summary')
        title.textContent='進階套件 · 逐項計價，拆回原廠免費'
        form.append(title)
        workshopPanel(form,prior,kit=>{panel.close();act('kit',{kind,prior,kit})},!!me.vehicle,me.money,kind)
      }
      if(cost)button('升級至 '+(level+1)+' 階　＄'+cost,
        '需完成 '+(level+1)+' 份委託 · 加速 +7% · 煞車 +6% · 極速 +4%',
        ()=>act('tune',{kind,level:level+1}),!!me.vehicle||me.money<cost||!(me.completed>level))
    }
  }else{
    button(me.team?'離開車隊':'加入房內車隊',me.job?'先完成或取消委託':'組隊可共享標記與合作接單，目前 '+group.length+' 人',()=>act('squad',!me.team),!!me.job)
    if(room.host===me.id&&room.private)button(room.locked?'重新開放房間':'暫停新玩家加入','不影響原成員短暫斷線重連',()=>act('lockRoom',!room.locked))
    for(const p of state.players.values()){
      add('h3','',(p.team?'◆ ':'')+handle(p)+(p.id===room.host?' · 房主':'')+(p===me?' · 你':''))
      if(p.job)add('div','',contracts[p.job.kind].name+'　'+p.job.index+'/'+contracts[p.job.kind].steps.length)
      if(p===me)continue
      if(me.team&&me.team===p.team)button('導航至隊友','目前位置 · '+Math.round(gap(me,p))+' m',()=>setDestination(room,{name:p.name,x:p.x,y:p.y,z:p.z}))
      if(room.host===me.id)button('移交房主','對方將能管理房間',()=>act('transfer',p.id))
    }
  }
}
export function showMap(room,me,state,act){
  openAtlas(room,me,state,act,dialog,s=>keyHint(options.keys,s))
}
function update(id,value){
  const el=$(id)
  if(el.textContent!==value)el.textContent=value
}
let lastKit,ammoNode
export function previewRounds(me,reserved){
  const counter=$('kit')?.querySelector?.(me.rideGun?'[data-rider-ammo]':'b')
  if(!counter)return
  const count=Math.max(0,me.inventory[me.weapon].ammo-reserved)
  counter.textContent=String(count)
  counter.classList.toggle('lowAmmo',count<=weapons[me.weapon].clip*.2)
  lastKit=null
}
export function radarFrame(me,state,room,view){
  const canvas=$('mini')
  map(canvas,state,me,false,room,view)
}
function serviceHint(car,me,special){
  if(!car||me.seat||!car.hp||car.roll||car.sinking)return ''
  if(car.service)return '已修復 · 收尾 '+car.service.toFixed(1)+' 秒'
  const price=repairCost(car)
  if(!price)return ''
  let rule
  if(special)rule=marine(car.kind)?'靠岸停穩後':car.grounded?'停穩後':'降落停穩後'
  else {
    const parts=Object.entries(car.damage??{}).filter(([,d])=>d>.15).map(([k])=>({left:'左',right:'右',rear:'後',front:'前'}[k])).join('')
    const faults=[car.seized?'引擎熄火':car.tempGauge>55?'過熱 '+car.tempGauge+'%':car.coolant<99?'冷卻液 '+car.coolant+'%':'',car.struts&&'避震器',parts&&parts+'側',car.broken&&'玻璃',car.punctures&&'輪胎',car.lightsBroken&&'車燈'].filter(Boolean)
    rule=(faults.join('、')||'車體')+'受損 · '+(workshop(car)?'車行七五折 · ':'停穩後')
  }
  return rule+keyHint(options.keys,'按 B 維修 ＄'+price)
}
export function hud(me,state,room,view){
  const special=state.craft.get(me.vehicle),car=special??state.vehicles.get(me.vehicle)
  const doors=$('dockDoors')
  if(doors)doors.classList.toggle('closing',!!me.hp&&!!special?.drain&&special.drain-room.tick/30<=.45)
  const {item,shop,open,shelf,booth,serving}=useTarget(me,state)
  const time=cityTime(room.tick/30)
  update('clock',keyHint(options.keys,'P 地圖 M 召喚載具 Y 切換視角 Tab 選槍'))
  navigate(room,me,state)
  const spec=me.job&&contracts[me.job.kind],step=spec?.steps[me.job.index]
  const nav=room.nav
  const job=spec?spec.name+' '+me.job.index+'/'+spec.steps.length+' · '+Math.max(0,Math.ceil((me.job.until-room.now)/1000))+' 秒':''
  const target=nav?(nav.pin.name||'設點')+'　'+(nav.unreachable?'未找到通行路線':nav.distance+' m')+(nav.transfer?' · '+nav.transfer:''):''
  update('journey',[job,target,!room.pin&&spec?(step?modes[step.mode]:'等待隊友'):''].filter(Boolean).join('　'))
  const guide=special&&boundaryGuide(car)
  const warning=me.threat===2?'飛彈接近':me.threat?'遭鎖定 '+Math.round(me.lockProgress*100)+'%':''
  const deadline=car?.flightDeadline||me.flightDeadline
  const outside=deadline?'飛行越界 · '+Math.max(0,Math.ceil(deadline-room.tick/30))+' 秒後爆炸，立即返回地圖':''
  update('alert',outside||warning||(me.jam?'干擾中':guide?guide.turning?'接近邊界 · 自動回轉':'距離邊界 '+Math.round(guide.distance)+' m · 請轉向':''))
  const mag=me.inventory[me.weapon]
  $('hp').value=me.hp;$('armor').value=me.armor;$('helmet').value=me.helmet||0
  update('armorValue',String(me.armor||0))
  update('helmetValue',String(me.helmet||0))
  $('radar').classList.toggle('critical',me.hp>0&&me.hp<=25)
  const location=abyssLocation(me)??(me.y< -52&&inTube(me.x,me.z)?'B4 載具發射通道':me.lab&&me.y<0?'UFO 外星飛船研究中心':district(me.x,me.z))
  update('district',location+'　'+me.hp+' HP')
  update('money','＄'+me.money.toLocaleString('en-US'))
  update('wanted','★'.repeat(me.wanted)+'☆'.repeat(5-me.wanted))
  update('dispatch',me.dispatch>0?(me.airWatch?'警用直升機搜索　':'警方介入　')+Math.ceil(me.dispatch)+' 秒':'')
  const bots=practiceSize(state)
  const occupants=bots?'陪練 '+bots:room.online.length
  update('invite',(room.host===me.id?'♛ ':'')+room.code+' · '+occupants+'/8　邀請')
  update('ping',room.ping==null?'連線中':room.ping+' ms')
  const saved=room.profile&&room.savedAt?' · '+room.savedAt+(room.backupFailed?' 備份失敗':''):''
  if($('saveMode'))update('saveMode',profileLabel(room.profile)+saved)
  const clearance=car&&!car.cling&&!special&&!me.seat&&Math.abs(car.speed)<5?
    parkClearance(car,state).map((d,i)=>d<2.99?(i?'後':'前')+' '+d.toFixed(1)+' m':'').filter(Boolean).join('　'):''
  const speedLimit=special&&!car.grounded?boostedLimit(car):Infinity
  const depth=car?.kind==='sub'
  const extra=car?.cling?'<br><small>攀爬中 · 離地 '+Math.max(0,car.y-car.cling.base).toFixed(1)+' m</small>':special?'<br><small>'+(depth?'深度 '+Math.max(0,water[0].y-car.y).toFixed(1)+' m':
    marine(car.kind)?'航速 '+Math.round(Math.abs(car.speed)*1.944)+' 節':'高度 '+Math.round(car.y)+' m · 升降 '+(car.vy||0).toFixed(1)+' m/s')+
    (Number.isFinite(speedLimit)?' · 限速 '+Math.round(speedLimit*3.6)+' km/h':'')+
    (car.stall?'　失速':car.kind==='jetpack'?'　電量 '+Math.round((car.energy??1)*100)+'%':'')+'</small>':
    car?'<br><small>'+tach(car)+' · '+(['關燈','近燈','遠燈'][car.beam??1])+(car.blink?['',' ◀',' ▶',' ◀▶'][car.blink]:'')+'</small>':''
  const throwing=!car&&isThrowable(me.weapon),w=weapons[me.weapon]
  const count=Math.max(0,(mag?.ammo||0)-(room.reserved||0))

  const motor=me.weapon===WEAPON.GATLING?'<br><small>'+(me.overheat?'過熱冷卻':me.spin>=1?'全速':'轉速 '+Math.round((me.spin||0)*100)+'%')+' · 熱量 '+Math.round((me.heat||0)*100)+'%</small>':''
  const boost=car&&nitrous(car.kind)&&!me.seat
  const charge=boost?Math.floor((car.charge??1)*100):0
  const meter=boost?'<div class="nitro"><i style="width:'+charge+'%"></i></div><small>'+
    (car.kind==='kraken'?keyHint(options.keys,'X 噴射 '+(charge===100?'就緒':(car.boost>0?'推進中 · ':'')+Math.ceil(80*(1-car.charge)-1e-7)/10+' 秒')):car.boost>0?'推進中':charge===100?keyHint(options.keys,car.kind==='skycar'&&car.deploy<.99?'Q 展翼後按 X':'X 氮氣就緒'):'氮氣 '+charge+'%')+'</small>':''
  const riderAmmo=me.rideGun?'<br>'+w.name+'　<b data-rider-ammo>'+count+'</b> / '+mag.reserve+(me.reload?' · 裝填中':''):''
  const service=serviceHint(car,me,special)
  const kit=car?(specs[car.kind].facility?'<span class="secretHull">◆ 最高機密　'+specs[car.kind].name+'</span>':specs[car.kind].name)+'　<b>'+dashSpeed(car,view?.accelerating,view?.sprinting,room.tick/30)+'</b> km/h<br>耐久 '+conditionPercent(car.hp,specs[car.kind].hp)+'%'+(special&&car.speed<-.2?' · 倒退':'')+extra+meter+riderAmmo+(clearance?'<br><strong style="color:#ffcc72">'+clearance+'</strong>':'')+(service?'<small class="serviceHint">'+service+'</small>':''):
    throwing?weapons[me.weapon].name+'<br>共 <b>'+throwCount(me)+'</b> 顆':
    w.name+(isGun(me.weapon)?'<br><b'+(count<=w.clip*.2?' class="lowAmmo"':'')+'>'+count+'</b> / '+mag.reserve:'')+motor
  if(kit!==lastKit){
    const display=$('kit')
    if(!car&&!throwing&&isGun(me.weapon)&&!motor&&ammoNode?.parentNode===display&&
       ammoNode.previousSibling?.previousSibling?.textContent===w.name){
      const digits=String(count)
      if(ammoNode.textContent!==digits)ammoNode.textContent=digits
      ammoNode.classList.toggle('lowAmmo',count<=w.clip*.2)
      const tail=' / '+mag.reserve
      if(ammoNode.nextSibling.textContent!==tail)ammoNode.nextSibling.textContent=tail
    }else{
      display.innerHTML=kit
      ammoNode=!car&&!throwing&&isGun(me.weapon)&&!motor?display.querySelector?.('b'):null
    }
    lastKit=kit
  }
  const toss=$('toss')
  toss.hidden=!throwing||!me.hp
  if(!toss.hidden){
    const text=me.primed?'左鍵投出　放開右鍵取消':throwCount(me)?'左鍵快投　按住右鍵預覽':'已用完　前往軍需店補充'
    if(toss.firstChild.textContent!==text)toss.firstChild.textContent=text
    toss.lastChild.hidden=!me.primed
    if(me.primed)toss.lastChild.firstChild.style.transform='scaleX('+me.charge+')'
  }
  const hideReticle=!me.hp||!!car&&(!me.rideGun&&car.kind!=='invert'&&car.kind!=='kraken'&&!isGunner(car,me)||!!view?.rear)
  if($('reticle').hidden!==hideReticle)$('reticle').hidden=hideReticle
  const down=$('down')
  if(down.hidden!==!!me.hp)down.hidden=!!me.hp
  if(!me.hp){
    if(me.death)showReport(me.death)
    if($('recoverNote'))update('recoverNote',me.death?'重生後補滿全部武器、彈藥與投擲物':keyHint(options.keys,lossNote(room,me)))
    update('downCause',me.waitingSpawn?'周圍有危險':'生命歸零')
    update('downTitle',me.waitingSpawn?'等待安全位置':'你已倒地')
    update('revive',Math.ceil(me.respawn)+'')
    $('recovery').style.transform='scaleX('+Math.min(1,me.respawn/4)+')'
  }
  const nearCar=!car&&vehicleActionTarget(me,state.vehicles,state.craft,state.players)
  let hint=me.protect?'出生保護　'+Math.ceil(me.protect)+' 秒':''
  if(nearCar&&!nearCar.roll)hint='F　'+(entrySeat(me,nearCar,state.players)?'乘客座':'駕駛座')+' · '+specs[nearCar.kind].name
  if(nearCar?.generation&&!nearCar.roll){
    const end=nearCar.kind==='voidwalker'?nearCar.startEnd:nearCar.waking
    if(end>room.tick/30)hint=(nearCar.kind==='kraken'?'等待八臂解鎖':'等待解纜')+' · '+Math.ceil(end-room.tick/30)+' 秒'
    if(nearCar.kind==='voidwalker'&&me.voidAccess!==nearCar.generation)hint=me.pass?'請先操作 B4 虛空核心控制台':'需取得 B4 通行權限並啟動虛空核心'
    if(nearCar.kind==='kraken'&&me.clearance!==nearCar.generation)hint='需先至 B3 解除機械章魚封鎖'
  }
  if(shop)hint=open?shelf?'E　選購架上商品':shop.type==='garage'?'E　夜線車行 · 購買與取車':'E　'+(shop.name??'進入商店'):state.npcs.get(shop.clerk)?.hp?'店員暫時無法服務':'店員倒地，暫停服務'
  if(shop&&!businessOpen(shop.id,room.tick/30))hint='休息中 · '+time.label
  if(shop?.cooldown&&!shop.robber)hint+='　警戒 '+Math.ceil(shop.cooldown)+' 秒'
  if(shop?.robber)hint='搶劫中　'+Math.floor(shop.progress*100)+'% · 距櫃檯 '+Math.hypot(me.x-shop.x,me.z-shop.z).toFixed(1)+' / 3.3 m'
  if(booth)hint=serving?'E　'+booth.name+(me.hp>=100?' · 免費試吃':' · ＄'+booth.price+'　生命 ＋'+Math.min(30,100-me.hp)):
    booth.name+(time.hour>=2&&time.hour<16?' · 休息中　16:00 開攤':' · 暫停接單')
  if(item){
    const k=item.weapon,amount=isThrowable(k)?Math.min(item.count,weapons[k].max-throwCount(me,k)):0
    hint='E　拾取 '+(weapons[k]??supplies[item.supply]).name+
      (amount?' × '+amount:'')
  }
  let guidance=me.exitConfirm?'再按 F 跳車 · 高速離車會受傷':'F　下車　Shift 加速'
  if(car&&!special&&!me.seat&&!me.exitConfirm){
    if(car.park)guidance+='　T 鬆開駐車'
    if(car.ignition===false)guidance+='　O 發動引擎'
    if(car.mod)guidance+='　改裝 '+car.mod+' 階'
  }
  if(special){
    guidance=me.seat?'靠岸或降落後按 F 離開':car.kind==='boat'?'靠岸停船後按 F':
      car.stall?'失速　加速恢復升力':'Ctrl 爬升　Shift 下降　X 噴射'

  }
  if(car&&!me.seat&&!me.exitConfirm){
    const help={spider:car.cling?'攀牆中 · 鬆開停住':'朝牆前進可攀爬',f1:'E 直線開啟減阻翼',tank:'滑鼠操砲',excavator:'滑鼠旋轉　Q / Shift+Q 大臂　Z/X 小臂　滾輪挖斗　E 拾放　R 選關節　− / = 調整',
      semi:'E 停妥裝卸貨櫃',taxi:'E 接送行人',bus:'E 站牌開關門',apc:'Q 後艙',armored:'E 保全裝卸',
      ambulance:'E 救援',firetruck:'E 雲梯及水柱',patrol:'E 警示',dragster:'E 減速傘'}
    if(help[car.kind])guidance+='　'+help[car.kind]+(car.mode?' · 啟用':'')
    if(special){
      if(marine(car.kind))guidance=depth?'Ctrl 上浮　Shift 下潛':car.kind==='yacht'?'停船按 F 離座　乘客可在甲板行走':'靠岸停船後按 F'
      if(car.kind==='maglev')guidance='F 離座'
      if(car.kind==='jetski')guidance='加速壓身　給油轉彎　落水後游近按 F'
      if(car.kind==='sub'&&(car.broken&1))guidance='球罩破裂　操控正常'
      if(['skycar','vtol','bizjet','tandem'].includes(car.kind))guidance+='　Q '+({skycar:'展收翼',vtol:'切換巡航',bizjet:'艙門',tandem:car.drop?'等待醫療箱回收':car.sling?'空投醫療箱':car.load?'已裝貨':'貨艙'})[car.kind]+(car.mode?' · 啟用':'')
    }
    if(special&&(marine(car.kind)||car.kind==='maglev')&&!guidance.includes('Shift')&&!car.stall&&!car.returning&&!(depth&&car.broken&1))guidance+='　Shift 加速'
    if(special&&car.grounded&&(car.kind==='jet'||specs[car.kind].runway))guidance='滑跑至 '+Math.ceil(rotationSpeed(car)*3.6)+' km/h　Ctrl 抬頭　離地後 X 噴射'
    if(car.carrier)guidance='已降落於航母 · Ctrl 離艦'
    if(car.kind==='skyfort')guidance+=me.seat?'　獨立砲位':'　艦首 H 小型機起降區'+(car.seats[1]?' · 砲手已接管':'')
    if(car.kind==='b2')guidance=view?.bombSight?'V 退出轟炸鏡':guidance+'　V 轟炸鏡'
    if(helicopter(car.kind)&&car.grounded&&car.rpm<1)
      guidance=car.ignition===false?'O 開啟電源':car.spoolActive?'旋翼啟動中 '+Math.floor(car.rpm*100)+'%　就緒後按 Ctrl 起飛':'給油啟動旋翼 · 3 秒後可起飛'
    if(car.kind==='semi'&&car.mode&&car.detached)
      guidance=coupleAngle(car)==null?'沿橘線倒車對準牽引銷':Math.hypot(car.speed,car.lateral)>.55?'已對準 · 請停穩':'已對準 · 按 E 接掛'
    if(car.trialUntil)guidance='試駕 '+Math.max(0,Math.ceil(car.trialUntil-room.tick/30))+' 秒　'+guidance
  }
  if(car&&canUseRiderGun(car.kind)&&!me.exitConfirm){
    if(me.rideGun)guidance='R 裝填　1 收槍　2 手槍　3 衝鋒槍'
    else guidance+='　2 手槍　3 衝鋒槍'
  }
  if(special&&me.seat>0&&isGunner(car,me))guidance='F 離座'
  if(special&&me.seat>0&&car.kind==='yacht')guidance='C 回座　F 靠岸離開'
  if(special&&car.returning)guidance='自動返航　K 接管 · U 緊急離座'
  if(special&&me.seat>0&&!car.seats[0])guidance='K 接管駕駛座　U 緊急離座'
  if(special&&me.exitConfirm)guidance=car.kind==='kraken'&&car.medium==='陸行'?'再按 F 離開機體':car.kind==='kraken'||car.kind==='sub'?'再按 F 離艇游泳':'再按 F 緊急離座　高空自動開傘'
  if(me.parachute||me.swimming)hint=(me.skydive?'Space 開啟降落傘 · W 俯衝　A/D 左右轉向':me.parachute?(me.flare>0?'自動拉平 · S 緩降':'降落傘 · A/D 左右轉向　W 前進　S 煞車　鬆鍵垂降'):me.y< -5&&Math.abs(me.x-1830)<32&&Math.abs(me.z-405)<6?'WASD 游過積水 · 直行自動上岸':me.climb>0?'抓邊上岸中':'WASD 游泳 · 靠岸按一下空白鍵上岸')+(me.rescue?'　救援 '+Math.ceil(me.rescue)+' 秒':'　U 脫困')
  if(me.webbed>0&&!car)hint='蛛網束縛　'+me.webbed.toFixed(1)+' 秒'
  if(me.poisoned||car?.poisoned){
    const poison='腐蝕中　'+((me.poisoned||0)+(car?.poisoned||0))+' 層 · 每層每秒 −5'
    if(car)guidance=poison
    else hint=poison
  }
  if(canMagnify(car,me)&&!me.exitConfirm&&!car.returning){
    if(!view?.bombSight&&car.kind!=='voidwalker'&&isGunner(car,me)&&hasSecondary(car.kind))guidance+='　滾輪切換'+gunOf({...car,coax:!car.coax}).name
    guidance+=view?.magnification>1?'　放大 '+(+view.magnification.toFixed(1))+'×':'　按住 E 放大'
    if(isGunner(car,me)&&reloadable(gunOf(car)))guidance+='　R 裝填'
  }
  if(car&&(car.kind==='hive'||car.kind==='mirage')&&!me.seat){
    const label=car.kind==='hive'?'子機出擊':'幻影誘餌'
    if(car.kind==='hive')guidance+='　滾輪切換電漿砲／原力炮'
    guidance+='　'+(car.wingLeft>0?label+' '+Math.ceil(car.wingLeft)+' 秒':car.wingWait>0?label+'冷卻 '+Math.ceil(car.wingWait)+' 秒':'Q '+label)
  }
  if(car?.kind==='sub'&&!me.seat)guidance+='　Q 主動聲納　E 潛望鏡　'+(car.coax&&!car.grounded?'需上浮發射':'發射後暴露 5 秒')
  if(car?.kind==='tractor'&&!me.seat)guidance+=car.towing?'　牽引中':'　牽引就緒'
  if(car?.kind==='lumen')guidance='E '+(car.drawing?'停止':'啟動')+'光牆 · '+(car.wallCharge??100)+'%'
    if(car?.kind==='kraken'){
      guidance=(me.seat&&!car.seats[0]?'F 接管駕駛':car.medium==='陸行'?'F 離開機體':'F 下艇')+'　'+(car.medium??'潛航')+'　滾輪切換武器　E 放大'+(me.krakenGun===2?'':'　R 裝填')+'　G 聲納'+
        (me.seat?'':(car.medium==='陸行'?'':'　Ctrl 上浮　Shift 下潛')+'　Q 墨霧 '+(car.inkWait?car.inkWait+' 秒':'就緒')+'　V 震盪波 '+(car.shockWait?car.shockWait+' 秒':'就緒'))
    }
    if(car?.kind==='invert')guidance+='　反重力場 '+(car.fieldWait?car.fieldWait+' 秒':'就緒')
    if(car?.kind==='voidwalker'&&!me.seat)guidance+='　Q '+(car.jumpWait?car.jumpWait+' 秒':'躍遷')+'　滾輪切換'+(view?.gateMode?'虛空脈衝機砲':view?.coax||car.coax?'蟲洞發射器':'空間撕裂彈')
  if(car?.kind==='frigate'&&!me.seat){
    const wait=car.deckWait>0?'　導彈冷卻 '+Math.ceil(car.deckWait)+' 秒':''
    guidance=car.linkPilot===me.id?(car.linkRocket?'移動滑鼠轉向／俯仰　Q 中止':'艦載電腦　'+(wait||'空白 就緒')+'　Q 退出'):guidance+'　Q 艦載電腦'+wait
  }
  if(car?.sinking)guidance='車身入水 · 按 F 立即逃生'
  const sight=$('targeting'),show=!!(me.hp&&!me.transfer&&!me.rideGun&&guided(car?.kind)&&car.coax)
  if(sight.hidden===show)sight.hidden=!show
  if(show){
    const line=car.lock>=1?(car.gunWait?'已鎖定　等待裝填':'已鎖定'):car.target?'鎖定 '+Math.floor(car.lock*100)+'% · 可直射':seekerPrompt
    if(sight.lastChild.textContent!==line)sight.lastChild.textContent=line
  }
  if(scopedRifle(me,view))hint=scopePower(view).toFixed(1)+'×　'+(view.thermal?'熱成像':'光學')+'　滾輪變倍　E 切換'
  $('prompt').classList.toggle('riding',!!car||!!me.transfer)
  if(!car&&!view?.aim)hint=attractionHint(me,room.tick/30)??hint
  const stop=stopAt(me),access=interact(me)
  if($('researchStep'))update('researchStep',keyHint(options.keys,guideText(me,room.tick/30,state.craft,view?.yaw,nearCar||false)))
  if(stop)hint=stop.activity?gameHint(stop,me,room.tick/30):'E '+stop.label+(stop.entrance||stop.bath||stop.exit||stop.ride||stop.activity||stop.hangar||stop.x===1560&&stop.z===-1407?'':' · 左側出口')
  if(!stop&&!car&&!me.swimming&&!me.airborne)hint=outingHint(me,room.tick/30)??hint
  if(!stop)hint=labHint(me,room.tick/30,state.craft?.get?.('cclassified'))??hint
  if(access){
    const k=state.craft.get('cabyss')
    if(access[0]==='release'&&me.clearance&&me.clearance===k?.generation)
      hint=k.waking>room.tick/30?'機庫已認證 · 正在解纜':'已認證 · 沿金線到船塢按 F'
    else if(access[0]==='back'&&me.relayConfirm>room.tick/30)hint='跨館至 UFO · 再按 E 確認 · 走開取消'
    else if(access[0]==='kit'&&me.abyssKitUntil>room.tick/30)hint='已領取補給 · '+Math.ceil(me.abyssKitUntil-room.tick/30)+' 秒後補充'
    else if(access[0]==='valve'&&(me.valves&access[2]))hint=me.valves===3?'兩閥已關閉 · 排水中':'已關閉 · 前往另一側'
    else if(access[0]==='test'&&me.trial?.end>room.tick/30)hint='魚雷已發射 · 等待命中結果'
    else if(access[0]==='sub'&&k?.hatch>room.tick/30)hint='船閘已開 · 到潛艇旁按 F 登艇'
    else if(access[0]==='sonar'&&me.sonarRead)hint='已追蹤第九道回聲 · E 重新掃描'
    else hint=(access[0]==='sub'?'可選路線 · ':'')+'E '+access[1]
  }
  hint=researchLiftHint(me,stop,access)??hint
  if(nearCar?.roll&&!me.attraction)hint='F　扶正車身'
  if(me.transit)hint=({ladder:me.climb?'攀梯登上甲板':'游向登船梯',dive:'W 沿導索下潛　S 折返　放開停留',tube:'W 沿導索撤離　S 折返　放開停留',podReady:'E 發射逃生艙',afloat:'E 離艙登上海面平台',gangway:'踏上接駁梯'})[me.transit.type]??me.transit.ride??(me.transit.type==='winch'?'維修井 · 吊籠運轉中':'深淵計畫 · 運送中')
    if(me.flood&&!access)hint='觀景窗進水 · 南側兩端關閥 '+(me.valves===3?2:me.valves?1:0)+'/2　'+me.flood+' 秒後修復'
    const t=me.transfer
  const elapsed=t?room.tick/30-t.start:0
  const label=t?.out?'離開載具':t?.id==='cabyss'&&!t.seat?'登上克拉肯 · 船閘開啟中':t?.route&&elapsed<t.route.seconds?'繞至駕駛側':
    t?.victim&&elapsed<pullAt(t,1)?'拉出駕駛':'登上載具'
  const transition=t?`${label}　${Math.max(0,t.duration+t.start-room.tick/30).toFixed(1)} 秒`:null
  if(car){
    hint=access?'E '+access[1]:labHint(me,room.tick/30,state.craft?.get?.('cclassified'))??guidance
    if((me.kind==='kraken'||me.kind==='sub')&&access){
      if(car.drain>room.tick/30)hint='排水中 · 等待離艇'
      else if(access[0]==='dock')hint='駛向船閘　F / E 返港排水下艇'
      else if(access[0]==='gate'&&car.hatch>room.tick/30)hint='船閘已開 · 可駛出'
    }
    if(me.kind==='kraken'||me.kind==='sub'){
      if(inDeepLock(car)){
        const exit=me.seat?(car.seats[0]?'由駕駛排水下艇':'F 接管駕駛'):onBerthPad(car)?'F 排水下艇':'回定位線後按 F 下艇'
        hint=car.drain>room.tick/30?'排水中 · 等待離艇':(access?.[0]==='gate'?hint+'　':'')+exit
      }else if(me.exitConfirm)hint=guidance
      if(car.departure&&!car.drain&&!me.seat)hint='操作方向即可接管'+(onBerthPad(car)?'　F 排水下艇':'')
    }
  }
  if(stop?.bath)hint+='　U 回到池畔'
  if(me.rescue&&poolAt(me.x,me.z))hint='回到池畔　'+Math.ceil(me.rescue)+' 秒 · 移動取消'
  update('prompt',!me.hp?'':transition||keyHint(options.keys,hint))
  if(!view)map($('mini'),state,me,false,room,view)
  if(panel.open&&$('map'))map($('map'),state,me,true,room)
  if(panel.open){
    if($('garage')&&(!open||shop?.type!=='garage'))panel.close()
    for(const locator of content.querySelectorAll('.locate'))locator.refresh()
    const rob=$('rob')
    if(rob){
      const s=state.shops.get(rob.dataset.shop)
      if(!open||s!==shop)panel.close()
      else{
        rob.refresh(me,room.reconnected)
        rob.hidden=shelf
        rob.disabled=s.cooldown>0
        rob.textContent=rob.disabled?'警戒中 · '+Math.ceil(s.cooldown)+' 秒':'發動搶劫 · 留在櫃檯 4 秒'
      }
    }
  }
}
