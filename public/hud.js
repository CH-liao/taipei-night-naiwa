import {bounds,venues,marinas,district,roads,walls,garage,airport,water} from './map.js'
import {bindings,remap,colors,outfit,handle,keyHint} from './controls.js'
import {contracts,bonusJob,modPrices,gap,streets,modes} from './contracts.js'
import {lossNote,dropTitle,remaining} from './recovery.js'
import {mapView,mapPoint,navigate,zoomMap,nearbyPlayer} from './navigation.js'
import {boundaryGuide} from './flight.js'
import {cityTime,businessOpen} from './urban.js'
import {weapons,atShelf,conditionPercent,repairCost,workshop,tach,parkClearance,entrySeat,supplies,carPrices,vehicleStats,craftStats,maxHealth,useTarget,nearestCar,isThrowable,throwCount,throwOffer,ammoOffer,canSupply} from './rules.js'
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
export const options={volume:40,sensitivity:4,horizontal:1,vertical:1,hip:1,ads:1,scope:1,follow:'hold',delay:1.5,turnSpeed:3,firstPerson:false,distance:1,fov:60,shoulder:1,mute:false,quality:'mid',steady:false,stats:false,
  keys:{},color:-1,outfit:0,cross:'ring',reticle:'#ffffff',numbers:true,contrast:false,ui:1,
  combat:100,motors:100,outdoor:100,voices:100}
try{Object.assign(options,JSON.parse(localStorage.getItem('tn-options')))}catch{}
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
  try{localStorage.setItem('tn-options',JSON.stringify(options))}catch{}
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
  const {attacker,victim,reason,streak,head}=killDetails(e)
  const local=e.by===me.id&&e.id!==me.id
  const row=document.createElement('div')
  row.dataset.side=local?'mine':e.id===me.id?'victim':'other'
  row.dataset.head=head?'yes':'no'
  for(const [tag,text] of [['span',attacker],['b',reason+(head?' ⊕':'')],['span',victim]]){
    const cell=document.createElement(tag)
    cell.textContent=text
    row.append(cell)
  }
  row.setAttribute('aria-label',attacker+' · '+reason+(head?' · 爆頭':'')+' · '+victim)
  const feed=$('killFeed')
  feed.prepend(row)
  if(feed.childElementCount>4)feed.lastChild.remove()
  fade(row,5900).onfinish=()=>row.remove()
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
  loss.style.top=Math.min(76,Math.max(19,(1-y)*50-(hit.weapon<2?14:4)))+'%'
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
function guide(back=()=>panel.close()){
  dialog('操作說明',$('guide').innerHTML)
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
      save();if(k==='quality')resize()
    }
  }
  const keys=$('rebind')
  if(keys?.append){
    function refresh(){
      for(const b of keys.children)b.textContent=bindings[b.value]+'　'+(options.keys[b.value]||b.value).replace(/^Key/,'')
    }
    for(const action of Object.keys(bindings)){
      const b=document.createElement('button')
      b.value=action
      b.onclick=()=>{
        refresh()
        b.textContent='按下新鍵…'
        b.onkeydown=e=>{
          if(e.code==='Escape'||e.code==='Tab')return
          e.preventDefault()
          if(!remap(options.keys,action,e.code)){b.textContent='請改用其他鍵';return}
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
function showroom(me,act){
  const trims={
    sport:['#ff873e','輕快雙門'],rally:['#668dff','寬體拉力'],gt:['#3ed8b4','長途巡航'],
    nova:['#d6f5ff','電力驅動'],viper:['#f05058','賽道制動'],apex:['#b494ff','旗艦極速']
  }
  const entries=Object.entries(carPrices)
  dialog('夜線車行', '<div class="balance">我的車庫 <b>＄'+me.money.toLocaleString('en-US')+'</b></div><div id="garage">'+entries.map(([kind,price])=>{
    const owned=me.garage.includes(kind),v=vehicleStats[kind],[color,trim]=trims[kind]
    return '<button style="--paint:'+color+'" '+(!owned&&price>me.money?'disabled':'')+'><span>'+v.name+'</span><small>'+trim+' · '+Math.round(v.speed*3.6)+' km/h</small><b>'+
      (owned?'已擁有　免費取車':'購買　＄'+price.toLocaleString('en-US'))+'</b></button>'
  }).join('')+'</div><p>交車在店外車格，白色菱形標示你的車。每次能領一輛，換車會收回上一輛。個人存檔會保留已購車款，訪客的進度不會保留。</p>')
  content.querySelectorAll('#garage button').forEach((button,i)=>{
    const [kind]=entries[i]
    button.onclick=()=>{act(me.garage.includes(kind)?'deliver':'buy',kind);panel.close()}
  })
}
export function store(shop,act,me){
  if(shop.type==='garage')return showroom(me,act)
  const food=shop.type==='food'
  const stock=food?['food','drink','med']:[1,2,3,4,5,6,7,8,'ammo','armor','helmet']
  const listing=i=>{
    const v=weapons[i]??supplies[i],ammo=i==='ammo',offer=isThrowable(i)?throwOffer(me,i):ammo?ammoOffer(me):null
    const price=offer?.price??v.price,owned=me.inventory[i],equipped=i===me.weapon
    const info=ammo?offer.cap?weapons[me.weapon].name+' × '+offer.count+' · '+offer.held+'/'+offer.cap:'請先裝備槍械':
      offer?'× '+offer.count+'　持有 '+throwCount(me,i)+' / '+v.max:weapons[i]?
      (i===4?'每顆 ':'')+pvp[i].join(' / ')+(v.clip?'　彈匣 '+v.clip:'　近戰'):
      {armor:'背心 '+(me.armor||0)+'/100 · 減傷 25%',helmet:'頭盔 '+(me.helmet||0)+'/50 · 減傷 20%',med:'恢復生命',food:'恢復生命',drink:'補充體力'}[i]
    const disabled=offer?!offer.count:weapons[i]?!!owned:!canSupply(me,i)
    const cost=disabled?(weapons[i]&&!offer?equipped?'已裝備':'已持有':ammo&&!offer.cap?'—':'已滿'):(price>me.money?'不足 ':'')+'＄'+price
    return {disabled:disabled||price>me.money,html:v.name+(equipped&&offer?' ✓':'')+'<small>'+info+'</small><b>'+cost+'</b>'}
  }
  const rows=stock.map(i=>{
    const {disabled,html}=listing(i)
    return '<button class="listing'+(isThrowable(i)?' throwable':'')+'" '+(disabled?'disabled':'')+'>'+html+'</button>'
  }).join('')
  dialog(food?'蛙好便利店':'夜線軍需','<div class="balance">可用遊戲幣 <b id="cash">＄'+me.money.toLocaleString('en-US')+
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
      button('導航至委託目標','取代手動設點',()=>{room.pin=null})
      button('取消委託','放棄這次報酬，可重新接單',()=>act('cancelJob'))
      return
    }
    add('p','',me.team?'車隊成員各自接同一份委託、依序過點。所有接單者抵達才結算，兩人以上每人多 20%。':'點選接單。每三分鐘輪換一份加成委託。想和朋友合作可先加入車隊。')
    contracts.forEach((spec,i)=>{
      const shared=me.team&&active
      const bonus=shared?active.bonus:bonusJob(room.tick/30)===i
      const start=shared&&active.kind===i?'跟隊　':''
      const title=start+spec.name+'　＄'+spec.reward+(bonus&&(!shared||start)?'　+25%':'')
      button(title,spec.seconds+' 秒 · '+spec.steps.map(s=>s.name).join(' → '),()=>{
        room.pin=null;act('job',i)
      },!!shared&&!start)
    })
    add('p','','倒地或逾時即失敗。駕車及航行關卡限駕駛，空中點高度至少 12 公尺。離房後時間照算，換房續跑為單人。')
  }else if(tab==='fleet'){
    button('導航至夜線車行','前往櫃台選購六款跑車',()=>{room.pin={...garage.door,name:'夜線車行'}})
    for(const kind of me.garage){
      const level=me.mods?.[kind]??0,cost=modPrices[level+1]
      const car=[...state.vehicles.values()].find(v=>v.owner===me.id&&v.kind===kind)
      add('h3','',vehicleStats[kind].name+'　'+(level?'性能 '+level+' 階':'原廠'))
      if(car){
        const locate=button('定位私車','',()=>{room.pin={x:car.x,z:car.z,name:vehicleStats[kind].name}})
        locate.id='locate'
        locate.refresh=()=>{
          const v=state.vehicles.get(car.id)
          locate.disabled=!v?.hp
          locate.lastChild.textContent=!v?'已回庫':!v.hp?'維修回庫倒數 '+Math.ceil(v.respawn)+' 秒':
            district(v.x,v.z)+'　'+Math.round(Math.hypot(v.x-me.x,v.z-me.z))+' m · 耐久 '+Math.ceil(v.hp)
        }
        locate.refresh()
      }
      button('叫車',me.vehicle?'下車後可叫車':'附近路邊交車 · 需有空位 · 冷卻 25 秒',()=>act('summon',kind),!!me.vehicle)
      const style=me.styles?.[kind]??0
      const form=add('details','dress','')
      const summary=document.createElement('summary')
      summary.textContent='外觀改裝 · 車漆、輪圈與尾翼'
      form.append(summary)
      const choices=[['車漆','原廠','絳紅','針葉綠','珍珠白','琥珀','風暴藍'],['輪圈','原廠','網格','渦輪','拉力'],['尾翼','原廠','碳纖維高尾翼']]
      const selects=choices.map(([title,...list],i)=>{
        const label=document.createElement('label'),sel=document.createElement('select')
        label.textContent=title
        list.forEach((text,k)=>sel.add(new Option(text,k)))
        sel.value=Math.floor(style/[1,6,24][i])%list.length
        label.append(sel);form.append(label)
        return sel
      })
      const apply=button('套用外觀　＄75',room.profile?'變更後自動儲存':'僅適用本局',()=>act('style',{kind,style:code()}))
      const code=()=>+selects[0].value+6*selects[1].value+24*selects[2].value
      form.append(apply)
      form.onchange=()=>{apply.disabled=!!me.vehicle||me.money<75||code()===style}
      form.onchange()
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
      if(me.team&&me.team===p.team)button('導航至隊友','目前位置 · '+Math.round(gap(me,p))+' m',()=>{room.pin={name:p.name,x:p.x,z:p.z}})
      if(room.host===me.id)button('移交房主','對方將能管理房間',()=>act('transfer',p.id))
    }
  }
}
export function showMap(room,me,state,act){
  room.wide??=me.x>106||me.z>160||me.z< -106
  dialog('台北夜線地圖','<div class="atlas"><canvas width="1000" height="1000" id="map" aria-label="城市地圖，點選導航，滾輪縮放"></canvas>'+
    '<aside><nav class="boardTabs"><button id="zoom"></button><button id="out" aria-label="縮小">−</button><button id="in" aria-label="放大">＋</button></nav>'+
    '<div id="pinLabel"></div><div id="recoverList"></div><div class="routeTools"><button id="alt"></button><button id="unpin">清除設點</button><button id="sharePin">分享給車隊</button></div>'+
    '<div id="layers"></div><p><b>▲ 自己　<span>◎ 隊友</span>　● 附近可見玩家</b><br>綠色便利店　橘色軍需店　紫色車行<br>粉菱形性能車　白菱形私人車<br>藍圈飛行器與船　金環掉落武器</p>'+
    '<small>點選導航，滾輪以游標縮放。道路只供參考，請留意入口。</small></aside></div>')
  room.layers??={}
  for(const [id,label] of Object.entries({cars:'汽車',goods:'補給',shops:'店家',craft:'海空',people:'玩家'})){
    const b=document.createElement('button')
    b.textContent=label
    b.setAttribute('aria-pressed',room.layers[id]!==false)
    b.onclick=()=>{room.layers[id]=room.layers[id]===false;b.setAttribute('aria-pressed',room.layers[id]);refresh()}
    $('layers').append(b)
  }
  function refresh(){
    $('zoom').textContent=room.wide?'市中心':'全區'
    $('alt').textContent=room.alt?'用最短路':'改走替代路'
    $('pinLabel').textContent=room.pin?room.pin.name+'　'+Math.round(gap(room.pin,me))+' m':'點擊地圖設點，或按 J 選擇委託'
    $('sharePin').disabled=!me.team||!room.pin||room.pin.x<bounds.minX
    navigate(room,me,state);map($('map'),state,me,true,room)
  }
  $('map').onclick=e=>{
    const b=e.target.getBoundingClientRect()
    const p=mapPoint(mapView(room),(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
    if(p.x< -204||p.x>bounds.maxX||p.z< -335||p.z>361){$('pinLabel').textContent='請點選市區或航道';return}
    const choices=[...(room.drops??[]),...(room.layers.craft===false?[]:state.craft.values()),...(room.layers.shops===false?[]:state.shops.values()),...venues,...marinas,...[...state.players.values()].filter(v=>v!==me&&v.team&&v.team===me.team&&v.pin).map(v=>({...v.pin,name:v.name+' 的標記'}))]
    const spot=choices.filter(v=>gap(v,p)<Math.max(2,(room.wide?13:6)/(room.zoom||1))).sort((a,b)=>gap(a,p)-gap(b,p))[0]
    const pos=spot??p
    room.pin=spot?.lostBy?dropPin(spot):{x:pos.x,z:pos.z,name:spot?.name??transport[spot?.kind]??({arms:'軍需店',food:'便利店',garage:'車行'}[spot?.type]||district(p.x,p.z))}
    refresh()
  }
  $('zoom').onclick=()=>{room.wide=!room.wide;room.zoom=1;room.focus=null;refresh()}
  $('in').onclick=()=>{zoomMap(room,1.5);refresh()}
  $('out').onclick=()=>{zoomMap(room,1/1.5);refresh()}
  $('map').onwheel=e=>{
    e.preventDefault()
    const b=e.target.getBoundingClientRect()
    zoomMap(room,e.deltaY<0?1.28:1/1.28,(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
    refresh()
  }
  $('alt').onclick=()=>{room.alt=!room.alt;refresh()}
  $('unpin').onclick=()=>{room.pin=null;act('pin',null);refresh()}
  $('sharePin').onclick=()=>{act('pin',room.pin);panel.close()}
  refresh()
}
const dropPin=i=>({x:i.x,z:i.z,loss:i.id,name:'拾回 '+dropTitle(i)})
function mapDetails(room,me){
  update('pinLabel',room.pin?room.pin.name+'　'+Math.round(gap(room.pin,me))+' m':keyHint(options.keys,'點地圖設點，或按 J 選擇委託'))
  $('sharePin').disabled=!me.team||!room.pin||room.pin.x<bounds.minX
  const list=$('recoverList')
  const drops=room.drops??[]
  const signature=drops.map(i=>i.id).join(',')
  if(list.dataset.items!==signature){
    list.dataset.items=signature
    list.replaceChildren()
    for(const i of drops){
      const b=document.createElement('button')
      b.onclick=()=>{
        if(!room.drops.some(d=>d.id===i.id))return
        room.pin=dropPin(i)
        room.focus={x:i.x,z:i.z}
        room.zoom=room.wide?4:2
      }
      list.append(b)
    }
  }
  drops.forEach((i,j)=>{list.children[j].textContent='拾回 '+dropTitle(i)+' · '+remaining(i,room.tick)+' 秒'})
}
const buildings=new Path2D()
for(const b of walls)if(!b.base)buildings.rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
function map(canvas,state,me,large,room){
  if(large)mapDetails(room,me)
  const layer=key=>room.layers?.[key]!==false
  const airBounds=mapView(room)
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=large?w/Math.max(airBounds.maxX-airBounds.minX+15,airBounds.maxZ-airBounds.minZ+16):me.vehicle?1.85:4.7
  c.fillStyle='#131d34ee';c.fillRect(0,0,w,h)
  c.save();c.translate(w/2,h/2);c.scale(scale,scale)
  if(!large)c.translate(-me.x,-me.z)
  else c.translate(-(airBounds.maxX+airBounds.minX)/2,-(airBounds.maxZ+airBounds.minZ)/2)
  c.fillStyle='#245179'
  for(const b of water)c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
  const strip=airport.runway
  c.fillStyle='#3c5369'
  c.fillRect(strip.x-strip.w/2,strip.z-strip.d/2,strip.w,strip.d)
  c.fillRect(-6,96,12,48)
  c.fillStyle='#b7c7d8'
  for(let x=-85;x<=85;x+=10)c.fillRect(x,strip.z,4,.95)
  c.fillStyle='#44506a'
  for(const r of streets)c.fillRect(r.x1-r.w/2,r.z1-r.w/2,r.x2-r.x1+r.w,r.z2-r.z1+r.w)
  c.fillStyle='#646e83';c.fillRect(-80,-89,10,178)
  c.fillStyle='#2a354e'
  c.fill(buildings)
  c.font='bold '+(25/scale)+'px sans-serif';c.fillStyle='#ced5e7';c.textAlign='center'
  if(large&&!room.wide)for(const [x,z] of [[-79,68],[-31,-40],[66,-55],[17,17]])c.fillText(district(x,z),x,z)
  if(large&&room.wide){
    c.fillStyle='#ddffed'
    c.font='bold '+(23/scale)+'px sans-serif'
    for(const v of [...venues,...marinas]){
      c.fillRect(v.x-2,v.z-2,4,4)
      c.fillText(v.name,v.x,v.z-10)
    }
    c.font='bold '+(21/scale)+'px sans-serif'
  }
  if(layer('shops'))for(const shop of state.shops.values()){
    c.fillStyle=!businessOpen(shop.id,room.tick/30)?'#747a90':shop.robber?'#ff466a':shop.type==='garage'?'#bb93ff':shop.type==='arms'?'#ff985f':'#4dfedb'
    c.fillRect(shop.x-2.4,shop.z-2.4,4.8,4.8)
    if(shop.type==='garage'&&large&&!room.wide){
      c.fillStyle='#ebdaff'
      c.fillText('夜線車行',garage.x,garage.z-5)
    }
  }
  function dot(a,color,r){
    c.beginPath();c.arc(a.x,a.z,r,0,2*Math.PI);c.fillStyle=color;c.fill()
  }
  if(layer('craft'))for(const v of state.craft.values())if(v.hp){
    dot(v,'#56d4ec',Math.max(2.5,9/scale))
    dot(v,'#0a172b',Math.max(1.2,4/scale))
    if(large&&!room.wide){
      c.fillStyle='#a6f2ff'
      c.fillText(transport[v.kind],v.x,v.z-4)
    }
  }
  for(const n of state.npcs.values())if(n.hp&&['cop','swat'].includes(n.role))dot(n,'#68a6ff',1.15)
  const marked=[]
  if(layer('cars'))for(const v of state.vehicles.values()){
    if(v.owner&&v.owner!==me.id||!v.owner&&!vehicleStats[v.kind].performance||v.seats[0]||!v.hp||v.roll||Math.abs(v.speed)>11)continue
    const {x,z}=v,r=(large?8:5)/scale
    if(!v.owner&&marked.some(p=>gap(p,v)<r*2.2))continue
    marked.push(v)
    c.beginPath();c.moveTo(x,z-r);c.lineTo(x+r,z);c.lineTo(x,z+r);c.lineTo(x-r,z);c.closePath()
    c.fillStyle=v.owner===me.id?'#fff':'#ff71a9';c.fill();c.lineWidth=.32;c.strokeStyle='#381935';c.stroke()
  }
  if(room.nav){
    const {path,pin}=room.nav
    c.strokeStyle=room.pin?'#62e7ff':'#ffbd52'
    c.lineWidth=4/scale;c.lineJoin='round';c.beginPath();c.moveTo(me.x,me.z)
    for(let i=1;i<path.length;i++)c.lineTo(path[i].x,path[i].z)
    c.stroke();dot(pin,c.strokeStyle,10/scale);dot(pin,'#182641',4/scale)
  }
  if(layer('goods'))for(const item of state.items.values()){
    if(!item.bound||item.bound===me.id)dot(item,'#ffda54',Math.max(.38,2/scale))
  }
  for(const item of room.drops??[]){
    dot(item,'#ffcd4a',13/scale);dot(item,'#202539',9/scale);dot(item,'#ffcd4a',4/scale)
  }
  const labels=[]
  for(const p of state.players.values())if(p.id!==me.id){
    const mate=me.team&&p.team===me.team
    if(mate&&p.pin){dot(p.pin,'#45ffcc',9/scale);dot(p.pin,'#14242e',5/scale)}
    if(!layer('people')||!mate&&!nearbyPlayer(me,p,state))continue
    const color=mate?'#41ffcf':'#ffffff'
    dot(p,'#162139',(mate?14:10)/scale);dot(p,color,(mate?11:7)/scale)
    if(mate)dot(p,'#162139',6/scale)
    if(p.number){
      const x=p.x+22/scale
      let z=p.z-10/scale
      while(labels.some(a=>Math.abs(a.x-x)*scale<37&&Math.abs(a.z-z)*scale<24))z-=24/scale
      labels.push({x,z})
      c.font='bold '+((large?24:16)/scale)+'px monospace'
      c.lineWidth=5/scale;c.strokeStyle='#121a2e'
      c.strokeText?.('#'+p.number,x,z)
      c.fillStyle=color;c.fillText('#'+p.number,x,z)
    }
  }
  c.translate(me.x,me.z);c.rotate(-me.yaw)
  const markerScale=(large?5:4)/scale
  c.scale(markerScale,markerScale)
  c.fillStyle='#ffda54';c.strokeStyle='#231e16';c.lineWidth=.5
  c.beginPath();c.moveTo(0,3.2);c.lineTo(2,-2.1);c.lineTo(0,-1.4);c.lineTo(-2,-2.1);c.closePath();c.fill();c.stroke();c.restore()
  c.fillStyle='#fff';c.font='bold 19px sans-serif';c.fillText('N',w-25,27)
}
function update(id,value){
  const el=$(id)
  if(el.textContent!==value)el.textContent=value
}
let lastKit
export function hud(me,state,room){
  const special=state.craft.get(me.vehicle),car=special??state.vehicles.get(me.vehicle)
  const {item,shop,open,shelf}=useTarget(me,state)
  const time=cityTime(room.tick/30)
  update('clock',time.label+'　'+time.weather+keyHint(options.keys,'　J 委託　M 導航'))
  navigate(room,me,state)
  const spec=me.job&&contracts[me.job.kind],step=spec?.steps[me.job.index]
  const arrow=$('arrow'),nav=room.nav
  arrow.hidden=!nav
  if(nav)arrow.style.transform='rotate('+(me.yaw-Math.atan2(nav.next.x-me.x,nav.next.z-me.z)+Math.PI)+'rad)'
  const job=spec?spec.name+' '+me.job.index+'/'+spec.steps.length+' · '+Math.max(0,Math.ceil((me.job.until-room.now)/1000))+' 秒':''
  const target=nav?(nav.pin.name||'設點')+'　'+nav.distance+' m':''
  update('journey',[job,target,!room.pin&&spec?(step?modes[step.mode]:'等待隊友'):''].filter(Boolean).join('　'))
  const guide=special&&boundaryGuide(car)
  const warning=me.threat?(me.threat===2?'飛彈接近':'遭鎖定 '+Math.round(me.lockProgress*100)+'%')+(me.jamCooldown?'　冷卻 '+Math.ceil(me.jamCooldown)+' 秒':'　按 C 干擾'):''
  update('alert',warning||(me.jam?'干擾中':guide?guide.turning?'接近邊界 · 自動回轉':'距離邊界 '+Math.round(guide.distance)+' m · 請轉向':''))
  const mag=me.inventory[me.weapon]
  $('hp').value=me.hp;$('armor').value=me.armor;$('helmet').value=me.helmet||0;$('energy').value=me.stamina
  update('armorValue',String(me.armor||0))
  update('helmetValue',String(me.helmet||0))
  $('radar').classList.toggle('critical',me.hp>0&&me.hp<=25)
  update('district',district(me.x,me.z)+'　'+me.hp+' HP')
  update('money','＄'+me.money.toLocaleString('en-US'))
  update('wanted','★'.repeat(me.wanted)+'☆'.repeat(5-me.wanted))
  update('dispatch',me.dispatch>0?'警方介入　'+Math.ceil(me.dispatch)+' 秒':me.wanted?'僅記錄　未出警':'')
  update('invite',(room.host===me.id?'♛ ':'')+room.code+' · '+room.online.length+'/8　邀請')
  update('ping',room.ping==null?'連線中':room.ping+' ms')
  const saved=room.profile&&room.savedAt?' · '+room.savedAt+(room.backupFailed?' 備份失敗':''):''
  update('profile',(me.number?'#'+me.number+' · ':'')+profileLabel(room.profile)+saved)
  if($('saveMode'))update('saveMode',profileLabel(room.profile)+saved)
  $('profile').classList.toggle('guest',!room.profile)
  const clearance=car&&!special&&!me.seat&&Math.abs(car.speed)<5?
    parkClearance(car,state).map((d,i)=>d<2.99?(i?'後':'前')+' '+d.toFixed(1)+' m':'').filter(Boolean).join('　'):''
  const extra=special?car.kind!=='boat'?'<small>　高度 '+Math.round(car.y)+' m</small>':'':
    car?'<br><small>'+tach(car)+' · '+(['關燈','近燈','遠燈'][car.beam??1])+(car.blink?['',' ◀',' ▶',' ◀▶'][car.blink]:'')+'</small>':''
  const throwing=!car&&isThrowable(me.weapon)
  const kit=car?specs[car.kind].name+'　<b>'+Math.round(Math.hypot(car.speed,car.lateral||0)*3.6)+'</b> km/h<br>車體 '+conditionPercent(car.hp,specs[car.kind].hp)+'%'+extra+(clearance?'<br><strong style="color:#ffcc72">'+clearance+'</strong>':''):
    throwing?weapons[me.weapon].name+'<br>共 <b>'+throwCount(me)+'</b> 顆':
    weapons[me.weapon].name+(me.weapon>=2?'<br><b>'+mag.ammo+'</b> / '+mag.reserve:'')+(me.reload?'　裝填中':'')
  if(kit!==lastKit){$('kit').innerHTML=kit;lastKit=kit}
  const toss=$('toss')
  toss.hidden=!throwing||!me.hp
  if(!toss.hidden){
    const text=me.primed?'左鍵投出　放開右鍵取消':throwCount(me)?'左鍵快投　按住右鍵預覽':'已用完　前往軍需店補充'
    if(toss.firstChild.textContent!==text)toss.firstChild.textContent=text
    toss.lastChild.hidden=!me.primed
    if(me.primed)toss.lastChild.firstChild.style.transform='scaleX('+me.charge+')'
  }
  if($('reticle').hidden!==(!!car||!me.hp))$('reticle').hidden=!!car||!me.hp
  const down=$('down')
  if(down.hidden!==!!me.hp)down.hidden=!!me.hp
  if(!me.hp){
    if(me.death)showReport(me.death)
    if($('recoverNote'))update('recoverNote',keyHint(options.keys,lossNote(room,me)))
    update('downCause',me.waitingSpawn?'周圍有危險':'生命歸零')
    update('downTitle',me.waitingSpawn?'等待安全位置':'你已倒地')
    update('revive',Math.ceil(me.respawn)+'')
    $('recovery').style.transform='scaleX('+Math.min(1,me.respawn/4)+')'
  }
  const nearCar=!car&&nearestCar(me,state.vehicles,state.craft,state.players)
  let hint=me.protect?'出生保護　'+Math.ceil(me.protect)+' 秒':''
  if(nearCar)hint='F　'+(entrySeat(me,nearCar,state.players)?'乘客座':'駕駛座')+' · '+specs[nearCar.kind].name
  else if(!car)for(const v of state.vehicles.values()){
    if(v.hp&&v.roll&&Math.hypot(v.x-me.x,v.z-me.z)<4)hint='V　扶正車身'
  }
  if(shop)hint=open?shelf?'E　選購架上商品':shop.type==='garage'?'E　夜線車行 · 購買與取車':'E　進入商店':state.npcs.get(shop.clerk)?.hp?'店員暫時無法服務':'店員倒地，暫停服務'
  if(shop&&!businessOpen(shop.id,room.tick/30))hint='休息中 · '+time.label
  if(shop?.cooldown&&!shop.robber)hint+='　警戒 '+Math.ceil(shop.cooldown)+' 秒'
  if(shop?.robber)hint='搶劫中　'+Math.floor(shop.progress*100)+'% · 距櫃檯 '+Math.hypot(me.x-shop.x,me.z-shop.z).toFixed(1)+' / 3.3 m'
  if(item){
    const k=item.weapon,amount=isThrowable(k)?Math.min(item.count,weapons[k].max-throwCount(me,k)):0
    hint='E　拾取 '+(weapons[k]??supplies[item.supply]).name+
      (amount?' × '+amount:item.supply==='ammo'&&throwing?' · '+weapons[me.weapon].name+' × 1':'')
  }
  let guidance=me.exitConfirm?'再按 F 跳車 · 高速離車會受傷':'F　下車'
  if(car&&!special&&!me.seat&&!me.exitConfirm){
    const price=repairCost(car)
    const parts=Object.entries(car.damage??{}).filter(([,d])=>d>.15).map(([k])=>({left:'左',right:'右',rear:'後',front:'前'}[k])).join('')
    if(price){
      const faults=[parts&&parts+'側',car.broken&&'玻璃',car.punctures&&'輪胎',car.lightsBroken&&'車燈'].filter(Boolean)
      guidance+='　'+(faults.join('、')||'車體')+'受損 · '+(workshop(car)?'車行七五折':'停穩')+'按 B 維修 ＄'+price
    }
    if(car.service)guidance='已修復　收尾 '+car.service.toFixed(1)+' 秒'
    if(car.park)guidance+='　T 鬆開駐車'
    if(car.ignition===false)guidance+='　O 發動引擎'
    if(car.mod)guidance+='　改裝 '+car.mod+' 階'
  }
  if(special){
    guidance=me.seat?'靠岸或降落後按 F 離開':car.kind==='boat'?'W / S 加減速　靠岸停船後按 F':
      car.kind==='hoverbike'?'空白 / Ctrl 升降　右鍵或 L 鎖定　左鍵或 X 發射':
      car.kind==='jet'?'W 加速　空白爬升　Ctrl 降低　S 煞車':'W / S 前後　空白 / Ctrl 升降　Shift 加速'
  }
  if(special&&car.returning)guidance='自動返航　K 接管 · U 緊急離座'
  if(special&&me.seat>0&&!car.seats[0])guidance='K 接管駕駛座　U 緊急離座'
  if(special&&me.exitConfirm)guidance='再按 F 緊急離座　高空自動開傘'
  if(me.parachute||me.swimming)hint=(me.parachute?'降落傘 · WASD 滑行':'游泳 · WASD 靠岸')+(me.rescue?'　救援 '+Math.ceil(me.rescue)+' 秒':'　U 脫困')
  if(car?.sinking)guidance='車身入水 · 按 F 立即逃生'
  const sight=$('targeting'),show=!!(me.hp&&car?.kind==='hoverbike')
  if(sight.hidden===show)sight.hidden=!show
  if(show){
    const line=car.cooldown>0?'冷卻 '+car.cooldown.toFixed(1)+' s':car.lock>=1?'已鎖定　發射':car.target?'鎖定 '+Math.floor(car.lock*100)+'%':'搜尋目標'
    if(sight.lastChild.textContent!==line)sight.lastChild.textContent=line
  }
  $('prompt').classList.toggle('riding',!!car)
  update('prompt',!me.hp?'':keyHint(options.keys,car?guidance:hint))
  map($('mini'),state,me,false,room)
  if(panel.open&&$('map'))map($('map'),state,me,true,room)
  if(panel.open){
    if($('garage')&&(!open||shop?.type!=='garage'))panel.close()
    $('locate')?.refresh()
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
