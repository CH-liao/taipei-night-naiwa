import {airBounds,district,roads,walls,garage,airport,water} from './map.js'
import {weapons,supplies,carPrices,vehicleStats,craftStats,maxHealth,useTarget,nearestCar,isThrowable,throwCount,throwOffer,canSupply} from './rules.js'
import {powerHit,damageText} from './feedback.js'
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
export const options={volume:40,sensitivity:4,mute:false,quality:'mid',steady:false,stats:false}
try{Object.assign(options,JSON.parse(localStorage.getItem('tn-options')))}catch{}
function save(){
  $('sound').innerHTML=icon(options.mute?'mute':'audio')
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
export function showDamage(hit,actor,name,screen,victim){
  const shield=hit.guard||!!hit.absorbed
  const loss=victim?$('injury'):document.createElement('span')
  loss.textContent=damageText(hit)
  if(victim){
    loss.classList.toggle('shield',shield)
    replay(loss,[{opacity:1,transform:'translate(-50%,0)'},{opacity:0,transform:'translate(-50%,22px)'}],850).onfinish=()=>{loss.textContent=''}
    return
  }
  const strong=powerHit(hit)||!hit.hp
  const x=screen?.x??0,y=screen?.y??0
  const side=$('damage').childElementCount%2?-1:1
  loss.className='loss'+(strong?' power':'')+(shield?' shield':'')
  loss.style.left=Math.min(78,Math.max(22,(x+1)*50+side*6))+'%'
  loss.style.top=Math.min(76,Math.max(19,(1-y)*50-(hit.weapon<2?14:4)))+'%'
  $('damage').append(loss)
  replay(loss,[{opacity:1,transform:'translate(-50%,0) scale(.7)'},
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
      options[k]=input.type==='checkbox'?input.checked:input.type==='range'?+input.value:input.value
      save();if(k==='quality')resize()
    }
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
    '保留遊戲幣、武器與彈藥、投擲物、護甲和已購車款。請用同一瀏覽器的同一份個人資料繼續遊戲。':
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
  const stock=food?['food','drink','med']:[1,2,3,4,5,6,7,8,'ammo','armor']
  const rows=stock.map(i=>{
    const v=weapons[i]??supplies[i],offer=isThrowable(i)?throwOffer(me,i):null
    const price=offer?.price??v.price
    const info=offer?'× '+offer.count+'　持有 '+throwCount(me,i)+' / '+v.max:weapons[i]?
      '威力 '+v.damage+(v.clip?'　彈匣 '+v.clip:'　近戰'):
      {armor:'補充護甲',med:'恢復生命',food:'恢復生命',drink:'補充體力',
        ammo:isThrowable(me.weapon)?weapons[me.weapon].name+' × 1':'補充當前武器'}[i]
    const disabled=offer?!offer.count:weapons[i]?!!me.inventory[i]:!canSupply(me,i)
    const cost=disabled?(weapons[i]&&!offer?'已持有':'已滿'):'＄'+price
    return '<button class="listing'+(offer?' throwable':'')+'" '+(disabled||price>me.money?'disabled':'')+'>'+v.name+
      '<small>'+info+'</small><b>'+cost+'</b></button>'
  }).join('')
  dialog(food?'蛙好便利店':'夜線軍需','<div class="balance">可用遊戲幣 <b>＄'+me.money.toLocaleString('en-US')+
    '</b></div><div class="shelf">'+rows+'</div><button class="danger" id="rob" '+(shop.cooldown?'disabled':'')+'>'+(shop.cooldown?'警戒中 · '+Math.ceil(shop.cooldown)+' 秒':'發動搶劫 · 留在櫃檯 4 秒')+'</button>')
  content.querySelectorAll('.listing').forEach((el,i)=>el.onclick=()=>{act('buy',stock[i]);panel.close()})
  $('rob').onclick=()=>{act('rob');panel.close()}
  $('rob').dataset.shop=shop.id
}
const specs={...vehicleStats,...craftStats}
const transport={boat:'快艇',jet:'戰機',heli:'直升機',hoverbike:'飛行機車'}
export function showMap(){
  dialog('台北夜線地圖','<canvas width="640" height="640" id="map"></canvas><p>青色為便利店，橘色為軍需店，紫色為夜線車行。白點是玩家，藍點是警察，黃色標記是你。粉紅菱形是空座性能車，白色菱形是你的車。藍綠圓圈標示水上和飛行載具。</p>')
}
const buildings=new Path2D()
for(const b of walls)if(!b.base)buildings.rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
function map(canvas,state,me,large){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=large?w/Math.max(airBounds.maxX-airBounds.minX+15,airBounds.maxZ-airBounds.minZ+16):4.7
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
  for(const r of roads){c.fillRect(r-6,-106,12,212);c.fillRect(-106,r-6,212,12)}
  c.fillStyle='#646e83';c.fillRect(-80,-89,10,178)
  c.fillStyle='#2a354e'
  c.fill(buildings)
  c.font='bold 6px sans-serif';c.fillStyle='#ced5e7';c.textAlign='center'
  if(large)for(const [x,z] of [[-79,68],[-31,-40],[66,-55],[17,17]])c.fillText(district(x,z),x,z)
  for(const shop of state.shops.values()){
    c.fillStyle=shop.robber?'#ff466a':shop.type==='garage'?'#bb93ff':shop.type==='arms'?'#ff985f':'#4dfedb'
    c.fillRect(shop.x-2.4,shop.z-2.4,4.8,4.8)
    if(shop.type==='garage'&&large){
      c.fillStyle='#ebdaff'
      c.fillText('夜線車行',garage.x,garage.z-5)
    }
  }
  function dot(a,color,r){
    c.beginPath();c.arc(a.x,a.z,r,0,2*Math.PI);c.fillStyle=color;c.fill()
  }
  for(const v of state.craft.values())if(v.hp){
    dot(v,'#56d4ec',2.5)
    dot(v,'#0a172b',1.2)
    if(large){
      c.fillStyle='#a6f2ff'
      c.fillText(transport[v.kind],v.x,v.z-4)
    }
  }
  for(const n of state.npcs.values())if(n.hp&&['cop','swat'].includes(n.role))dot(n,'#68a6ff',1.15)
  for(const v of state.vehicles.values()){
    if(v.owner&&v.owner!==me.id||!vehicleStats[v.kind].performance||v.seats[0]||!v.hp||v.roll||Math.abs(v.speed)>11)continue
    const {x,z}=v,r=large?1.7:1.25
    c.beginPath();c.moveTo(x,z-r);c.lineTo(x+r,z);c.lineTo(x,z+r);c.lineTo(x-r,z);c.closePath()
    c.fillStyle=v.owner===me.id?'#fff':'#ff71a9';c.fill();c.lineWidth=.32;c.strokeStyle='#381935';c.stroke()
  }
  for(const p of state.players.values())if(p.id!==me.id)dot(p,'white',1.4)
  for(const item of state.items.values())dot(item,'#ffda54',.56)
  c.translate(me.x,me.z);c.rotate(-me.yaw)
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
  const {item,shop,open}=useTarget(me,state)
  const mag=me.inventory[me.weapon]
  $('hp').value=me.hp;$('armor').value=me.armor;$('energy').value=me.stamina
  update('district',(me.z>106?'南區機場':me.x< -106?'淡水河':district(me.x,me.z))+'　'+me.hp+' HP')
  update('money','＄'+me.money.toLocaleString('en-US'))
  update('wanted','★'.repeat(me.wanted)+'☆'.repeat(5-me.wanted))
  update('dispatch',me.dispatch>0?'警方介入　'+Math.ceil(me.dispatch)+' 秒':me.wanted?'僅記錄　未出警':'')
  update('invite',(room.host===me.id?'♛ ':'')+room.code+' · '+room.online.length+'/8　邀請')
  update('ping',room.ping==null?'連線中':room.ping+' ms')
  update('profile',profileLabel(room.profile))
  $('profile').classList.toggle('guest',!room.profile)
  const extra=special&&car.kind!=='boat'?'<small>　高度 '+Math.round(car.y)+' m</small>':''
  const throwing=!car&&isThrowable(me.weapon)
  const kit=car?specs[car.kind].name+'　<b>'+Math.round(Math.hypot(car.speed,car.lateral||0)*3.6)+'</b> km/h<br>車況 '+Math.ceil(car.hp/specs[car.kind].hp*100)+'%'+extra:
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
    update('revive',Math.ceil(me.respawn)+'')
    $('recovery').style.transform='scaleX('+Math.min(1,me.respawn/4)+')'
  }
  const nearCar=!car&&nearestCar(me,state.vehicles,state.craft)
  let hint=me.protect?'出生保護　'+Math.ceil(me.protect)+' 秒':''
  if(nearCar)hint='F　搭乘 · '+specs[nearCar.kind].name
  else if(!car)for(const v of state.vehicles.values()){
    if(v.hp&&v.roll&&Math.hypot(v.x-me.x,v.z-me.z)<4)hint='V　扶正車身'
  }
  if(shop)hint=open?shop.type==='garage'?'E　夜線車行 · 購買與取車':'E　進入商店':state.npcs.get(shop.clerk)?.hp?'店員暫時無法服務':'店員倒地，暫停服務'
  if(shop?.robber)hint='搶劫中　'+Math.floor(shop.progress*100)+'%'
  if(item){
    const k=item.weapon,amount=isThrowable(k)?Math.min(item.count,weapons[k].max-throwCount(me,k)):0
    hint='E　拾取 '+(weapons[k]??supplies[item.supply]).name+
      (amount?' × '+amount:item.supply==='ammo'&&throwing?' · '+weapons[me.weapon].name+' × 1':'')
  }
  let guidance='F　下車'
  if(special){
    guidance=me.seat?'靠岸或降落後按 F 離開':car.kind==='boat'?'W / S 加減速　靠岸停船後按 F':
      car.kind==='hoverbike'?'空白 / Ctrl 升降　右鍵或 L 鎖定　左鍵或 X 發射':
      car.kind==='jet'?'W 加速　空白爬升　Ctrl 降低　S 煞車':'W / S 前後　空白 / Ctrl 升降　Shift 加速'
  }
  const sight=$('targeting'),show=!!(me.hp&&car?.kind==='hoverbike')
  if(sight.hidden===show)sight.hidden=!show
  if(show){
    const line=car.cooldown>0?'冷卻 '+car.cooldown.toFixed(1)+' s':car.lock>=1?'已鎖定　發射':car.target?'鎖定 '+Math.floor(car.lock*100)+'%':'搜尋目標'
    if(sight.lastChild.textContent!==line)sight.lastChild.textContent=line
  }
  $('prompt').classList.toggle('riding',!!car)
  update('prompt',!me.hp?'':car?guidance:hint)
  map($('mini'),state,me,false)
  if(panel.open&&$('map'))map($('map'),state,me,true)
  if(panel.open){
    if($('garage')&&(!open||shop?.type!=='garage'))panel.close()
    const rob=$('rob')
    if(rob){
      const s=state.shops.get(rob.dataset.shop)
      if(!open||s!==shop)panel.close()
      else{
        rob.disabled=s.cooldown>0
        rob.textContent=rob.disabled?'警戒中 · '+Math.ceil(s.cooldown)+' 秒':'發動搶劫 · 留在櫃檯 4 秒'
      }
    }
  }
}
