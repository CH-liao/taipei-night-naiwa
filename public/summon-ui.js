import {fleetSpecs as craftStats,conditionPercent} from './rules.js'
import {keyHint} from './controls.js'
import {previewCraft,airSeaSlot} from './summon-sites.js'

import {stations} from './gunnery.js'
import {wheelSteps} from './wheel.js'

// Keep the four original quick picks on the cardinal directions. Diagonals
// expose the road fleet. The tap menu uses its own branching catalogue.
export const callGroups=[
  ['垂直起降','heli','tandem','skycar','jetpack','ufo','skyfort','ufo2','hive','invert','voidwalker'],
  ['二輪機車','hoverbike','bike','superbike','naked','dirtbike','cruiser','motogp','maglev','lumen'],
  ['水上載具','boat','jetski','catamaran','yacht','sub','frigate','seawolf','kraken'],
  ['固定翼','jet','stealth','vtol','b2','bizjet','mirage'],
  ['跑車賽道','gt','sport','apex','rally','nova','viper','f1','gt1','hovercar','dragster'],
  ['一般四輪','sedan','taxi','suv','buggy'],
  ['武裝防護','tank','mech','railtank','spider','apc','armored','military','gunship','salvo','fang','mammoth','falcon','tractor','storm'],
  ['工程勤務','patrol','bus','firetruck','ambulance','semi','excavator','amphibian']
]
const slots=[0,4,1,5,2,6,3,7]
const profiles=[
  ['heli','直升機','垂直起降','M4 8h41M25 8v6M14 14h15l5 4h14q10 0 13 10l-4 3H28l-8-7L4 20v-8h4l3 5h8ZM44 18v9h16M31 31l-2 4m22-4 2 4M22 35h36'],
  ['hoverbike','飛行機車','鎖定飛彈','M4 25l7-8h16l6 6h7l6-14 7 4-1 4 8 3-8 6H40l-6 5H16l3-6ZM9 21h12m12 2h-9m20-8-5-4h-6M5 31h7m-10 4h15m22-4h14'],
  ['boat','快艇','水上巡航','M4 20h53l4-3-10 12H14ZM17 20l5-10h15l11 10M27 10l5 10m-8-10-2-5h-7M6 34q6-4 12 0t12 0 12 0 12 0'],
  ['jet','戰鬥機','道路／跑道起飛','M3 23l5-5-3-11h6l13 11h10q8-8 15 0l11 4-7 3H8ZM32 21 16 32h8l21-10M10 19l8 1m21-5 4 4h8m-47 7h8']
]
const paths=profiles.map(e=>e[3]).concat([
  'M4 28v-6l14-3 15-8h12l9 6 6 1v9h-6m-12 0H23m-12 0H4M24 19h22l-4-6m-7 1-4 5M12 27a5 5 0 1 0 10 0 5 5 0 1 0-10 0m30 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  'M4 29V16h9l7-8h21l9 10 10 3v8h-7m-11 0H22m-11 0H4M16 17h30m-16-8v8M11 28a5 5 0 1 1 10 0 5 5 0 1 1-10 0m31 0a5 5 0 1 1 10 0 5 5 0 1 1-10 0',
  'M6 21h50l4 4-8 7H12L4 25ZM17 21l4-10h19l6 10M42 14l19-3m-39 0V7m-9 19h37',
  'M4 28V8h30v20H21m16 0V15h13l10 8v5h-7m-11 0h-9m16-10v5h9M10 28a5 5 0 1 1 10 0 5 5 0 1 1-10 0m32 0a5 5 0 1 1 10 0 5 5 0 1 1-10 0'
])
export const callModels=callGroups.map(row=>row[1]).concat(callGroups.flatMap(row=>row.slice(2)))
const groups=callModels.map(k=>callGroups.findIndex(row=>row.includes(k)))
const catalog=callModels.map((k,i)=>{
  const g=groups[i]
  return [k,callGroups[g][0],g===3?'跑道交付':g===2?'河岸交付':'就近交付',paths[k==='gunship'?0:g]]
})
// Long press keeps the familiar compass. A tap opens only these four doors.
const disc='M4 23Q5 18 18 16Q20 6 32 6T46 16Q59 18 60 23Q58 31 32 31T4 23ZM5 23Q32 31 59 23M18 16Q32 20 46 16M13 21h5m10 1h8m10-1h5M21 33l-4 4m26-4 4 4'
const bikeOutline='M4 27a8 8 0 1 0 16 0 8 8 0 1 0-16 0m40 0a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 27l13-10 6 10H12m19 0 12-13m9 13L40 8h-7M9 13l16 4 5-4h11'
const modelIcons={
  mech:'M27 3h10v7H27zM23 10h18l-2 11-7 3-7-3zM23 9 11 8 7 14l9 3 4-3m21-5 12-1 4 6-9 3-4-3M11 16l-3 11h7l4-10m34-1 3 11h-7l-4-10M25 22l-6 7-3 8h11l5-13 5 13h11l-3-8-6-7M29 6h6',
  railtank:'M6 26h43l-6 9H12zM5 25l6-7h31l8 7M18 18l4-8h14l5 8M36 11 60 7v4l-21 4M14 30h26M22 6h9',
  spider:'M20 16 27 9h10l7 7-4 9H24zM24 20h16m-18-6L13 8 5 26m15-8-9-1-7 15m19-11-9 5-3 10m31-22 9-6 8 18M44 18l9-1 7 15m-19-11 9 5 3 10M29 24l-3 6m9-6 3 6',
  skyfort:'M3 17 43 11l18 6-8 6H9zM13 24l5 6h29l5-6M16 17l32-2M22 14V7h9l4 5M26 7V3M10 25l4 10h6m34-10-4 10h-6',
  ufo2:'M21 7 6 18l11 13 9-7-7-6zM43 7l15 11-11 13-9-7 7-6zM23 18a9 9 0 1 0 18 0 9 9 0 1 0-18 0M28 18a4 4 0 1 0 8 0 4 4 0 1 0-8 0M28 31l4 6 4-6',
  invert:disc,kraken:paths[2],lumen:bikeOutline,voidwalker:disc,falcon:paths[7],tractor:paths[5],storm:paths[2],seawolf:paths[2],
  mirage:paths[3],hive:disc,frigate:paths[2],fang:paths[4],salvo:paths[7],mammoth:paths[5],
  amphibian:paths[5],ufo:disc,skycar:paths[4],patrol:paths[5],military:paths[5],armored:paths[7],vtol:paths[3],
  b2:'M32 3 62 30v4L51 29l-7 4-7-5-5 4-5-4-7 5-7-4-11 5v-4ZM29 14l3-4 3 4-3 2ZM23 17v7m18-7v7',
  jetpack:'M17 10h9v20H12V15l5-5Zm30 0h-9v20h14V15l-5-5ZM26 12V5h12v18H26m-10 9v4m6-4v4m20-4v4m6-4v4',
  sub:'M4 23Q4 14 26 14V8h10v6q18 0 24 9-6 9-28 9T4 23ZM31 8V4h6M13 23h3m6 0h3m6 0h3m6 0h3'
}
const branch=(title,path,models)=>({title,path,models:models.split(' ')})
const group=(title,path,children)=>({title,path,children,models:children.flatMap(c=>c.models)})
export const fleetMenu=[
  group('車輛',paths[4],[
    branch('二輪',bikeOutline,'bike superbike naked dirtbike cruiser motogp maglev lumen'),
    branch('一般四輪',paths[5],'sedan taxi suv patrol buggy armored'),
    branch('工程車',paths[7],'excavator semi firetruck ambulance bus amphibian'),
    branch('跑車',paths[4],'sport apex gt rally nova viper f1 gt1 dragster')
  ]),
  group('飛機',paths[3],[
    branch('直升機',paths[0],'heli tandem gunship'),
    branch('戰機',paths[3],'jet stealth vtol b2 mirage'),
    branch('商務機',paths[3],'bizjet')
  ]),
  branch('船',paths[2],'boat jetski catamaran yacht sub frigate seawolf kraken'),
  group('特殊',disc,[
    branch('機甲與戰車',modelIcons.mech,'mech spider railtank'),
    branch('軍用車輛',modelIcons.salvo,'tank apc military salvo falcon tractor storm'),
    branch('陸空載具',paths[4],'fang hovercar mammoth hoverbike skycar jetpack'),
    branch('飛碟與空中堡壘',disc,'ufo ufo2 hive skyfort invert voidwalker')
  ])
]
for(const k of fleetMenu[0].children[0].models)modelIcons[k]=bikeOutline
const holdMs=400
export function callSector(x,y,r){
  if(!Number.isFinite(x+y)||Math.hypot(x,y)<.41*r)return -1
  return slots[(Math.round(Math.atan2(x,-y)*4/Math.PI)+8)%8]
}
function icon(path){
  return '<svg viewBox="0 0 64 40" aria-hidden="true"><path d="'+path+'"/></svg>'
}
const mark=(el,text)=>{if(el.textContent!==text)el.textContent=text}
const family=i=>craftStats[catalog[i][0]]
function card([kind,type,trait,path]){
  const spec=craftStats[kind]
  const armed=spec.facility?'<em class="fireTag secretHull">◆ 最高機密</em>':stations[kind]?'<em class="fireTag">武裝</em>':''
  const summary=spec.facility?'機密載具，無法直接召喚。點選導航至'+facilityTarget(kind).name+'，請親自前往取得。':['jet','stealth','vtol'].includes(kind)?'熱追蹤導彈 · 空用高爆機砲':spec.ability??(kind==='ufo'?'脈衝機槍 · '+stations.ufo.gun.range+' m':kind==='hovercar'?'懸停 · 熱追蹤飛彈':trait)
  return '<button class="callOption" data-model="'+kind+'" aria-pressed="false" hidden>'+armed+
    icon(modelIcons[kind]??path)+(spec.facility?'<strong class="secretHull">':'<strong>')+spec.name+'</strong>'+
    '<small>'+spec.seats+' 人 · '+summary+'</small><span></span><b></b></button>'
}
function categoryCards(items){
  return items.map(({title,path,models},i)=>
    '<button class="fleetDoor" data-choice="'+i+'">'+icon(path)+'<strong>'+title+
    '</strong><small>'+models.length+' 款</small></button>').join('')
}
const menuHTML='<div class="callNotice"><strong>全員免費</strong><span id="callCurrent"></span></div>'+
  '<nav id="fleetTabs" aria-label="載具分類"></nav>'+
  '<div id="fleetChoices">'+categoryCards(fleetMenu)+'</div>'+
  '<div id="callList" hidden>'+catalog.map(card).join('')+'</div>'+
  '<p id="fleetHelp"></p>'+
  '<button class="primary" disabled hidden id="callConfirm">請選擇載具</button>'
const ringHTML='<div class="callDial"><svg class="ring" viewBox="-250 -250 500 500" aria-hidden="true">'+
  callGroups.map((item,i)=>'<path transform="rotate('+45*slots.indexOf(i)+')" d="M-91 -227 A245 245 0 0 1 91 -227 L38 -102 A109 109 0 0 0 -38 -102 Z"/>').join('')+
  '</svg>'+catalog.slice(0,8).map(([kind,type,trait,path],i)=>{
    const spec=craftStats[kind],angle=slots.indexOf(i)*Math.PI/4
    return '<div class="callTile" style="left:'+(50+35*Math.sin(angle))+'%;top:'+(50-35*Math.cos(angle))+'%">'+icon(path)+
      '<strong>'+spec.name+'</strong><small>'+spec.seats+' 人 · '+trait+'</small><span></span></div>'
  }).join('')+
  '<div class="callCenter" role="status"><small></small><b></b><span></span><em></em></div></div><div class="callFooter"></div>'

function activeCraft(me,state,air){
  for(const group of [state.craft,state.vehicles])for(const v of group.values())if(v.owner===me.id&&v.loan&&airSeaSlot(v.kind)===air)return v
}
const waitFor=(me,air)=>Math.max(0,Math.ceil((air?me.airSeaCooldown:me.roadCooldown)??me.callCooldown??0))
function blocked(me,craft,air){
  if(!me.hp||me.vehicle||me.swimming||me.parachute||me.bail||me.airborne||me.primed||me.rescue||me.waitingSpawn)return '請先回到地面'
  const wait=waitFor(me,air)
  if(wait>0)return '冷卻 '+wait+' 秒'
  if(craft?.seats.some(Boolean))return '尚有乘員'
  if(craft&&Math.hypot(craft.speed||0,craft.lateral||0,craft.vy||0)>=.2)return '原載具未停穩'
  return ''
}
function current(v){
  if(!v)return '尚未召喚'
  const spec=craftStats[v.kind]
  return spec.name+' · '+(!v.hp?'已摧毀':(v.seats.some(Boolean)?'搭乘中':'待命')+' · 耐久 '+conditionPercent(v.hp,spec.hp)+'%')
}
function where(place){
  return place?place.name+' · '+Math.round(place.distance)+' m'+(place.reason?' · '+place.reason:''):'暫無安全空位'
}

// A pending key press also masks input. Only a release after an actual
// wheel selection, or the separate confirmation button, can make a call.
export function facilityTarget(kind){
  if(kind==='voidwalker')return {x:1616,z:-1493,name:'UFO 研究中心北門'}
  if(kind==='kraken')return {x:-1530,z:15,name:'ABYSS-07 海面平台登船梯'}
}
export function craftPicker(root,panel,dialog,request,notify,guide){
  let started=null,ring,menu,pick=-1,dx=0,dy=0,radius,refreshAt,places,subject,state,shortcut
  const chosen=callGroups.map((_,i)=>i)
  let scroll=wheelSteps(),sector=-1
  function locate(i){
    if(i>=0&&family(i).facility){
      const q=facilityTarget(callModels[i])
      places[i]={...q,distance:Math.hypot(q.x-subject.x,q.z-subject.z)}
    }else if(i>=0)places[i]=previewCraft(subject,catalog[i][0],state)
  }
  root.ownerDocument?.addEventListener('wheel',e=>{
    if(!ring||sector<0||e.metaKey)return
    e.preventDefault()
    const step=scroll(e)
    if(!step)return
    const row=callGroups[sector].slice(1)
    const next=row[(row.indexOf(callModels[pick])+step+row.length)%row.length]
    pick=callModels.indexOf(next)
    locate(pick);paint()
  },{passive:false})
  panel.addEventListener('close',()=>{if(!panel.open)menu=null})
  function cancel(){
    if(!menu)pick=-1
    started=null;ring=null;root.hidden=true;sector=-1
  }
  function commit(){
    const i=pick
    if(i<0)return
    if(family(i).facility)return guide?.(facilityTarget(callModels[i]))
    const air=airSeaSlot(callModels[i])
    const denial=blocked(subject,activeCraft(subject,state,air),air)
    if(denial||!places[i])return notify(denial||'暫無安全空位')
    chosen[groups[i]]=i
    request(catalog[i][0])
  }
  function paint(){
    const facilityStatus=i=>{
      const v=state.craft?.get?.(callModels[i]==='voidwalker'?'cclassified':'cabyss')
      if(v&&!v.hp)return v.respawn>0?'重新製造 '+Math.ceil(v.respawn)+' 秒':'等待機庫淨空'
      return v&&(v.seats.some(Boolean)||v.y> -38)?'已被取得 · 導航':'導航至設施'
    }
    const own=[false,true].map(air=>activeCraft(subject,state,air))
    const reasons=own.map((v,i)=>blocked(subject,v,!!i))
    const slot=i=>Number(airSeaSlot(callModels[i]))
    const reason=i=>i>=0&&family(i).facility?'':reasons[slot(i)]
    const summary=i=>current(own[i])+(waitFor(subject,i)>0?' · 冷卻 '+waitFor(subject,i)+' 秒':'')
    const status=i=>reason(i)||(places[i]?'可召喚':'暫無空位')
    const allowed=i=>i>=0&&!reason(i)&&!!places[i]
    if(menu){
      mark(menu.current,'車輛／特殊　'+summary(0)+'　｜　飛機／船　'+summary(1))
      menu.rows.forEach((el,i)=>{
        if(el.hidden)return
        el.disabled=!!reason(i)
        el.setAttribute('aria-pressed',String(i===pick))
        mark(el.querySelector('span'),i===pick?where(places[i]):'')
        mark(el.querySelector('b'),family(i).facility?facilityStatus(i):reason(i)||(i===pick?status(i):'查看取車點'))
      })
      menu.confirm.disabled=!allowed(pick)
      mark(menu.confirm,pick<0?'請選擇載具':family(pick).facility?'導航至設施':allowed(pick)?'確認召喚 '+family(pick).name:status(pick))
    }else if(ring){
      ring.tiles.forEach((el,g)=>{
        const i=sector===g?pick:chosen[g]
        const style=(sector===g?'hot ':'')+(!reason(i)&&(sector!==g||places[i])?'owned':'locked')
        el.className='callTile '+style
        ring.arcs[g].setAttribute('class',style)
        mark(el.querySelector('strong'),family(i).name)
        mark(el.querySelector('small'),callGroups[g][0])
        mark(el.querySelector('span'),callGroups[g].indexOf(callModels[i])+' / '+(callGroups[g].length-1))
      })
      mark(ring.type,pick<0?'免費借用 · '+catalog.length+' 款':catalog[pick][1]+' · '+family(pick).seats+' 人')
      mark(ring.name,pick<0?'移動滑鼠':family(pick).name)
      mark(ring.place,pick<0?'中央取消':where(places[pick]))
      mark(ring.hint,pick<0?'Esc 取消':family(pick).facility?'放開 '+shortcut+' 導航至設施':allowed(pick)?'放開 '+shortcut+' 召喚':status(pick))
      mark(ring.footer,summary(slot(pick))+'　·　滾輪換款　·　中央或 Esc 取消')
    }
  }
  function update(me,world,now){
    if(!panel.open||menu?.confirm.isConnected===false)menu=null
    if(!menu&&!ring)return
    subject=me;state=world
    if(now<refreshAt)return
    places=[];locate(pick)
    refreshAt=now+500
    paint()
  }
  function showMenu(me,world,now){
    dialog('車庫快選 · 特殊載具召喚',menuHTML)
    menu={rows:panel.querySelectorAll('.callOption'),confirm:panel.querySelector('#callConfirm'),current:panel.querySelector('#callCurrent')}
    menu.rows.forEach((el,i)=>{el.onclick=()=>{if(!menu||el.hidden||el.disabled)return;pick=i;locate(i);if(family(i).facility){commit();panel.close();menu=null;return}paint();el.scrollIntoView?.({block:'nearest'})}})
    const tabs=panel.querySelector('#fleetTabs'),choices=panel.querySelector('#fleetChoices')
    const list=panel.querySelector('#callList'),help=panel.querySelector('#fleetHelp')
    const trail=[]
    function browse(){
      const page=trail.at(-1),items=page?page.children:fleetMenu
      pick=-1
      tabs.innerHTML=page?'<button data-up>‹ 返回</button><strong>'+trail.map(p=>p.title).join('　/　')+
        '</strong><small>'+page.models.length+' 款</small>':''
      choices.hidden=!items
      if(items)choices.innerHTML=categoryCards(items)
      list.hidden=menu.confirm.hidden=!!items
      menu.rows.forEach((el,i)=>{
        const pos=items?-1:page.models.indexOf(callModels[i])
        el.hidden=pos<0
      })
      // Keep reading and keyboard order identical to the visible grid.
      if(!items)for(const kind of page.models)list.append?.(menu.rows[callModels.indexOf(kind)])
      help.textContent=items?'':
        page.models.includes('hovercar')?'懸浮跑車滾輪切換導彈，自動鎖定玩家或陪練的載具，左鍵發射。':
        page.models.includes('ufo')?'UFO 連擊熔甲。UFO（2）發射後冷卻約 5 秒，黑洞形成後 2 秒引爆。':''
      list.scrollTop=choices.scrollTop=0
      paint()
    }
    choices.onclick=e=>{
      const button=e.target.closest('button[data-choice]')
      if(!button||choices.hidden)return
      const next=(trail.at(-1)?.children??fleetMenu)[Number(button.dataset.choice)]
      if(next){trail.push(next);browse()}
    }
    tabs.onclick=e=>{
      if(e.target.closest('[data-up]')){trail.pop();browse()}
    }
    menu.confirm.onclick=()=>{
      if(!menu||!panel.open||menu.confirm.disabled||pick<0)return
      menu.confirm.disabled=true
      commit();panel.close();menu=null
    }
    refreshAt=0
    update(me,world,now)
    browse()
  }
  function showRing(me,world,now){
    root.innerHTML=ringHTML;root.hidden=false
    ring={tiles:root.querySelectorAll('.callTile'),arcs:root.querySelectorAll('.ring path'),
      type:root.querySelector('.callCenter small'),name:root.querySelector('.callCenter b'),
      place:root.querySelector('.callCenter span'),hint:root.querySelector('.callCenter em'),footer:root.querySelector('.callFooter')}
    dx=dy=0;sector=-1;scroll=wheelSteps()
    radius=root.firstChild.getBoundingClientRect().width/2
    refreshAt=0
    update(me,world,now)
  }
  return {
    get held(){return started!=null},
    get choosing(){return !!menu&&panel.open&&menu.confirm.isConnected!==false},
    start(now,keys){
      if(started!=null||panel.open)return
      shortcut=keyHint(keys,'M')
      started=now;pick=-1;menu=null
    },
    frame(me,world,now){
      if(started!=null&&!ring&&now-started>=holdMs)showRing(me,world,now)
      else update(me,world,now)
    },
    move(e,locked){
      if(!ring||e.timeStamp>0&&e.timeStamp<started+holdMs)return
      if(locked){
        if(!Number.isFinite(e.movementX+e.movementY))return
        dx+=e.movementX;dy+=e.movementY
        const scale=Math.max(1,Math.hypot(dx,dy)/(.75*radius))
        dx/=scale;dy/=scale
      }else{
        dx=e.clientX-innerWidth/2;dy=e.clientY-innerHeight/2
      }
      const i=callSector(dx,dy,radius)
      if(i!==sector){sector=i;pick=chosen[i]??-1;scroll=wheelSteps();locate(pick);paint()}
    },
    release(me,world,now){
      if(started==null)return
      const tap=now-started<holdMs&&!ring
      if(ring)commit()
      cancel()
      if(tap)showMenu(me,world,now)
    },
    cancel,
    dismiss(){
      cancel()
      if(menu&&panel.open&&menu.confirm.isConnected!==false)panel.close()
      menu=null
    }
  }
}
