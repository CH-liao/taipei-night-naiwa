import {craftSpecs as craftStats,conditionPercent} from './rules.js'
import {keyHint} from './controls.js'
import {previewCraft} from './summon-sites.js'

// Clockwise from north. The paths are original side profiles shared by
// the four-way selector and the click-to-confirm menu.
const catalog=[
  ['heli','直升機','垂直起降','M4 8h41M25 8v6M14 14h15l5 4h14q10 0 13 10l-4 3H28l-8-7L4 20v-8h4l3 5h8ZM44 18v9h16M31 31l-2 4m22-4 2 4M22 35h36'],
  ['hoverbike','飛行機車','鎖定飛彈','M4 25l7-8h16l6 6h7l6-14 7 4-1 4 8 3-8 6H40l-6 5H16l3-6ZM9 21h12m12 2h-9m20-8-5-4h-6M5 31h7m-10 4h15m22-4h14'],
  ['boat','快艇','水上巡航','M4 20h53l4-3-10 12H14ZM17 20l5-10h15l11 10M27 10l5 10m-8-10-2-5h-7M6 34q6-4 12 0t12 0 12 0 12 0'],
  ['jet','戰鬥機','跑道起飛','M3 23l5-5-3-11h6l13 11h10q8-8 15 0l11 4-7 3H8ZM32 21 16 32h8l21-10M10 19l8 1m21-5 4 4h8m-47 7h8']
]
const holdMs=400
export function callSector(x,y,r){
  if(!Number.isFinite(x+y)||Math.hypot(x,y)<.41*r)return -1
  return (Math.round(Math.atan2(x,-y)*2/Math.PI)+4)%4
}
function icon(path){
  return '<svg viewBox="0 0 64 40" aria-hidden="true"><path d="'+path+'"/></svg>'
}
const mark=(el,text)=>{if(el.textContent!==text)el.textContent=text}
const family=i=>craftStats[catalog[i][0]]
function card([kind,type,trait,path]){
  const spec=craftStats[kind]
  return '<button class="callOption" aria-pressed="false">'+icon(path)+'<strong>'+spec.name+'</strong>'+
    '<small>'+type+' · '+spec.seats+' 人 · '+trait+'</small><span></span><b></b></button>'
}
const menuHTML='<div class="callNotice"><strong>全員免費</strong><span id="callCurrent"></span></div>'+
  '<div id="callList">'+catalog.map(card).join('')+'</div>'+
  '<p>每人一輛。選定後確認，伺服器會再檢查空位並標出交付位置。多人遊戲仍在進行。</p>'+
  '<button class="primary" disabled id="callConfirm">請選擇載具</button>'
const ringHTML='<div class="callDial"><svg class="ring" viewBox="-250 -250 500 500" aria-hidden="true">'+
  catalog.map((item,i)=>'<path transform="rotate('+90*i+')" d="M-171 -175 A245 245 0 0 1 171 -175 L73 -77 A106 106 0 0 0 -73 -77 Z"/>').join('')+
  '</svg>'+catalog.map(([kind,type,trait,path],i)=>{
    const spec=craftStats[kind],angle=i*Math.PI/2
    return '<div class="callTile" style="left:'+(50+35*Math.sin(angle))+'%;top:'+(50-35*Math.cos(angle))+'%">'+icon(path)+
      '<strong>'+spec.name+'</strong><small>'+spec.seats+' 人 · '+trait+'</small><span></span></div>'
  }).join('')+
  '<div class="callCenter" role="status"><small></small><b></b><span></span><em></em></div></div><div class="callFooter"></div>'

function activeCraft(me,state){
  for(const v of state.craft.values())if(v.owner===me.id&&v.summoned)return v
}
function blocked(me,craft){
  if(!me.hp||me.vehicle||me.swimming||me.parachute||me.bail||me.airborne||me.primed||me.rescue||me.waitingSpawn)return '請先回到地面'
  if(me.callCooldown>0)return '冷卻 '+Math.ceil(me.callCooldown)+' 秒'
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
  return place?place.name+' · '+Math.round(place.distance)+' m':'暫無安全空位'
}

// A pending key press also masks input. Only a release after an actual
// wheel selection, or the separate confirmation button, can make a call.
export function craftPicker(root,panel,dialog,request,notify){
  let started=null,ring,menu,pick=-1,dx=0,dy=0,radius,refreshAt,places,subject,state,shortcut
  panel.addEventListener('close',()=>{if(!panel.open)menu=null})
  function cancel(){
    if(!menu)pick=-1
    started=null;ring=null;root.hidden=true
  }
  function commit(){
    const i=pick
    if(i<0)return
    const denial=blocked(subject,activeCraft(subject,state))
    if(denial||!places[i])return notify(denial||'暫無安全空位')
    request(catalog[i][0])
  }
  function paint(){
    const own=activeCraft(subject,state),reason=blocked(subject,own)
    const status=i=>reason||(places[i]?'可召喚':'暫無空位')
    const allowed=i=>i>=0&&!reason&&!!places[i]
    if(menu){
      mark(menu.current,current(own))
      menu.rows.forEach((el,i)=>{
        el.disabled=!allowed(i)
        el.setAttribute('aria-pressed',String(i===pick))
        mark(el.querySelector('span'),where(places[i]))
        mark(el.querySelector('b'),status(i))
      })
      menu.confirm.disabled=!allowed(pick)
      mark(menu.confirm,pick<0?'請選擇載具':allowed(pick)?'確認召喚 '+family(pick).name:status(pick))
    }else if(ring){
      ring.tiles.forEach((el,i)=>{
        const style=(i===pick?'hot ':'')+(allowed(i)?'owned':'locked')
        el.className='callTile '+style
        ring.arcs[i].setAttribute('class',style)
        mark(el.querySelector('span'),status(i))
      })
      mark(ring.type,pick<0?'特殊載具 · 免費':catalog[pick][1]+' · '+family(pick).seats+' 人')
      mark(ring.name,pick<0?'移動滑鼠':family(pick).name)
      mark(ring.place,pick<0?'中央取消':where(places[pick]))
      mark(ring.hint,pick<0?'Esc 取消':allowed(pick)?'放開 '+shortcut+' 召喚':status(pick))
      mark(ring.footer,current(own)+'　·　中央或 Esc 取消')
    }
  }
  function update(me,world,now){
    if(!panel.open||menu?.confirm.isConnected===false)menu=null
    if(!menu&&!ring)return
    subject=me;state=world
    if(now<refreshAt)return
    places=catalog.map(([kind])=>previewCraft(me,kind,state))
    refreshAt=now+500
    paint()
  }
  function showMenu(me,world,now){
    dialog('特殊載具召喚',menuHTML)
    menu={rows:panel.querySelectorAll('.callOption'),confirm:panel.querySelector('#callConfirm'),current:panel.querySelector('#callCurrent')}
    menu.rows.forEach((el,i)=>{el.onclick=()=>{pick=i;paint()}})
    menu.confirm.onclick=()=>{
      if(!menu||!panel.open||menu.confirm.disabled||pick<0)return
      menu.confirm.disabled=true
      commit();panel.close();menu=null
    }
    refreshAt=0
    update(me,world,now)
  }
  function showRing(me,world,now){
    root.innerHTML=ringHTML;root.hidden=false
    ring={tiles:root.querySelectorAll('.callTile'),arcs:root.querySelectorAll('.ring path'),
      type:root.querySelector('.callCenter small'),name:root.querySelector('.callCenter b'),
      place:root.querySelector('.callCenter span'),hint:root.querySelector('.callCenter em'),footer:root.querySelector('.callFooter')}
    dx=dy=0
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
      if(i!==pick){pick=i;paint()}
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
