import {bounds,district,roads,walls} from './map.js'
import {weapons,supplies,vehicleStats,maxHealth,useTarget,nearestCar} from './rules.js'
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
  $('heading').textContent=title;content.innerHTML=html
  if(!panel.open)panel.showModal()
}
export function settings(playing,leave,resize){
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
  $('leave').hidden=!playing;$('leave').onclick=leave
  $('back').textContent=playing?'回到遊戲':'回主選單'
  $('back').onclick=()=>panel.close()
}
document.addEventListener('click',e=>{if(e.target.closest('.help'))dialog('操作說明',$('guide').innerHTML)})
export function store(shop,act){
  const food=shop.type==='food'
  const stock=food?['food','drink','med']:[1,2,3,4,5,6,7,'ammo','armor']
  dialog(food?'蛙好便利店':'夜線軍需',stock.map(i=>{
    const v=weapons[i]??supplies[i]
    const info=weapons[i]?'威力 '+v.damage+(v.clip?'　彈匣 '+v.clip:'　近戰'):{armor:'補充護甲',med:'恢復生命',food:'恢復生命',drink:'補充體力',ammo:'補充當前武器'}[i]
    return '<button class="listing">'+v.name+'<small>'+info+'</small><b>＄'+v.price+'</b></button>'
  }).join('')+'<button class="danger" id="rob" '+(shop.cooldown?'disabled':'')+'>'+(shop.cooldown?'警戒中 · '+Math.ceil(shop.cooldown)+' 秒':'發動搶劫 · 留在櫃檯 4 秒')+'</button>')
  content.querySelectorAll('.listing').forEach((el,i)=>el.onclick=()=>{act('buy',stock[i]);panel.close()})
  $('rob').onclick=()=>{act('rob');panel.close()}
  $('rob').dataset.shop=shop.id
}
export function arsenal(me,act){
  dialog('隨身武器',weapons.map((w,i)=>'<button class="listing weapon">'+(i+1)+'　'+w.name+'<b></b></button>').join(''))
  content.querySelectorAll('button').forEach((el,i)=>el.onclick=()=>{act('equip',i);panel.close()})
  syncArsenal(me)
}
function syncArsenal(me){
  content.querySelectorAll('.weapon').forEach((el,i)=>{
    el.disabled=!me.inventory[i]
    const status=i===me.weapon?'裝備中':me.inventory[i]?'切換':'未持有'
    if(el.lastChild.textContent!==status)el.lastChild.textContent=status
  })
}
export function showMap(){
  dialog('台北夜線地圖','<canvas width="640" height="640" id="map"></canvas><p>青色為便利店，橘色為軍需店。白點是玩家，藍點是警察，黃色標記是你。粉紅菱形是可駕駛的空座性能車。</p>')
}
const buildings=new Path2D()
for(const b of walls)if(!b.base)buildings.rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
function map(canvas,state,me,large){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,scale=large?w/(bounds.maxX-bounds.minX+12):4.7
  c.fillStyle='#131d34ee';c.fillRect(0,0,w,h)
  c.save();c.translate(w/2,h/2);c.scale(scale,scale)
  if(!large)c.translate(-me.x,-me.z)
  c.fillStyle='#245179';c.fillRect(-250,-240,143,480)
  c.fillStyle='#44506a'
  for(const r of roads){c.fillRect(r-6,-106,12,212);c.fillRect(-106,r-6,212,12)}
  c.fillStyle='#646e83';c.fillRect(-80,-89,10,178)
  c.fillStyle='#2a354e'
  c.fill(buildings)
  c.font='bold 6px sans-serif';c.fillStyle='#ced5e7';c.textAlign='center'
  if(large)for(const [x,z] of [[-79,68],[-31,-40],[66,-55],[17,17]])c.fillText(district(x,z),x,z)
  for(const shop of state.shops.values()){
    c.fillStyle=shop.robber?'#ff466a':shop.type==='arms'?'#ff985f':'#4dfedb'
    c.fillRect(shop.x-2.4,shop.z-2.4,4.8,4.8)
  }
  function dot(a,color,r){
    c.beginPath();c.arc(a.x,a.z,r,0,2*Math.PI);c.fillStyle=color;c.fill()
  }
  for(const n of state.npcs.values())if(n.hp&&['cop','swat'].includes(n.role))dot(n,'#68a6ff',1.15)
  for(const v of state.vehicles.values()){
    if(!vehicleStats[v.kind].performance||v.seats[0]||!v.hp||v.roll||Math.abs(v.speed)>11)continue
    const {x,z}=v,r=large?1.7:1.25
    c.beginPath();c.moveTo(x,z-r);c.lineTo(x+r,z);c.lineTo(x,z+r);c.lineTo(x-r,z);c.closePath()
    c.fillStyle='#ff71a9';c.fill();c.lineWidth=.32;c.strokeStyle='#381935';c.stroke()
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
  const car=state.vehicles.get(me.vehicle)
  const {item,shop,open}=useTarget(me,state)
  const mag=me.inventory[me.weapon]
  $('hp').value=me.hp;$('armor').value=me.armor;$('energy').value=me.stamina
  update('district',district(me.x,me.z)+'　'+me.hp+' HP')
  update('money','＄'+me.money.toLocaleString('en-US'))
  update('wanted','★'.repeat(me.wanted)+'☆'.repeat(5-me.wanted))
  update('dispatch',me.dispatch>0?'警方介入　'+Math.ceil(me.dispatch)+' 秒':me.wanted?'僅記錄　未出警':'')
  update('invite',(room.host===me.id?'♛ ':'')+room.code+' · '+room.online.length+'/8　邀請')
  update('ping',room.ping==null?'連線中':room.ping+' ms')
  const kit=car?vehicleStats[car.kind].name+'　<b>'+Math.round(Math.hypot(car.speed,car.lateral||0)*3.6)+'</b> km/h<br>車況 '+Math.ceil(car.hp/vehicleStats[car.kind].hp*100)+'%':
    weapons[me.weapon].name+(me.weapon>=2?'<br><b>'+mag.ammo+'</b> / '+mag.reserve:'')+(me.reload?'　裝填中':'')
  if(kit!==lastKit){$('kit').innerHTML=kit;lastKit=kit}
  if($('reticle').hidden!==(!!car||!me.hp))$('reticle').hidden=!!car||!me.hp
  update('down',me.hp?'':'倒地　'+Math.ceil(me.respawn)+' 秒後重生')
  const nearCar=!car&&nearestCar(me,state.vehicles)
  let hint=me.protect?'出生保護　'+Math.ceil(me.protect)+' 秒':''
  if(nearCar)hint='F　上車 · '+vehicleStats[nearCar.kind].name
  else if(!car)for(const v of state.vehicles.values()){
    if(v.hp&&v.roll&&Math.hypot(v.x-me.x,v.z-me.z)<4)hint='V　扶正車身'
  }
  if(shop)hint=open?'E　進入商店':state.npcs.get(shop.clerk)?.hp?'店員暫時無法服務':'店員倒地，暫停服務'
  if(shop?.robber)hint='搶劫中　'+Math.floor(shop.progress*100)+'%'
  if(item)hint='E　拾取 '+(weapons[item.weapon]??supplies[item.supply]).name
  update('prompt',!me.hp?'':car?'F　下車':hint)
  map($('mini'),state,me,false)
  if(panel.open&&$('map'))map($('map'),state,me,true)
  if(panel.open){
    syncArsenal(me)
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
