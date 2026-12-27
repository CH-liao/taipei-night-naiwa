import {weapons,throwCount,isThrowable} from './rules.js'

// Clockwise from twelve o'clock. The centre keeps the current loadout.
export function sector(x,y,r){
  if(Math.hypot(x,y)<r*.25)return -1
  return (Math.round(Math.atan2(x,-y)*4/Math.PI)+8)%8
}
export function choice(me,index){
  return me?.hp&&!me.vehicle&&me.inventory[index]&&me.weapon!==index?index:null
}
// Both throwables share the eighth direction. Prefer the equipped type,
// otherwise show one the player can actually use.
export function throwableSlot(me){
  if(isThrowable(me.weapon)&&throwCount(me))return me.weapon
  return !throwCount(me,7)&&throwCount(me,8)?8:7
}
const sectors=[0,1,2,3,4,5,6,7]
const symbols=[
  'M12 20v-9h5V6h5V4h5v2h5v2h5v11l-6 8H18ZM17 11v4m5-8v7m5-7v7m5-5v5m-20 1 8 3 1 5',
  'M6 24 37 4q4-1 5 4L9 28ZM15 17l5 8',
  'M7 6h34v7H24l-1 5h-7l-2 9H7l4-14H7ZM18 13l-1 5M11 9h12',
  'M3 9h11V6h22v3h8v4h-9v4h-5l3 9h-6l-4-9h-5l-3 8H9l3-12H3ZM21 9h8',
  'M2 13 13 9h31v3H17l-3 5L3 22ZM20 12v5h15v-5M15 17h5',
  'M2 9h9l4-2h14v2h9v2h8v2H30l-3 4 4 8-5 2-5-10h-4l-3 6h-5l3-9-10 3ZM17 7V4h7v3',
  'M2 14l11-4h18v2h15v2H28l-4 3h-5l-3 6h-5l2-7-11 5ZM19 10V7h-6V4h14v3h-5v3',
  'M14 20a10 10 0 1 0 20 0 10 10 0 1 0-20 0M20 10V6h8v4M12 13l-4-3m28 3 4-3M24 14l-4 7h5l-1 5 5-8h-6l2-4',
  'M16 12h16l5 9-4 8H15l-4-8ZM19 12V6h10v6M23 6l9-3 6 9M17 18h14M18 23h12M21 13v15m6 0V13'
]
export function weaponWheel(root,hintKey=t=>t){
  const arc='M-83 -207 A223 223 0 0 1 83 -207 L40 -101 A109 109 0 0 0 -40 -101Z'
  root.innerHTML='<div class="wheel"><svg class="ring" viewBox="-226 -226 452 452" aria-hidden="true">'+
    sectors.map(i=>'<path transform="rotate('+i*45+')" d="'+arc+'"/>').join('')+'</svg>'+
    sectors.map(i=>{
      const angle=i*Math.PI/4
      return '<div class="slot" style="left:'+(50+Math.sin(angle)*36)+'%;top:'+(50-Math.cos(angle)*36)+'%"><svg viewBox="0 0 48 32" aria-hidden="true"><path d="'+symbols[i]+'"/></svg><span>'+(i+1)+' '+weapons[i].name+'</span><small></small></div>'
    }).join('')+'<div class="hub" role="status"><small>隨身武器</small><b></b><span></span></div></div>'+
    '<div class="wheel-guide"><strong>第 8 格 · 滾輪切換</strong><span></span><span></span></div>'
  const paths=root.querySelectorAll('.ring path'),slots=root.querySelectorAll('.slot')
  const dial=root.firstChild,name=root.querySelector('.hub b'),hint=root.querySelector('.hub span')
  const category=root.querySelector('.hub small'),totals=root.querySelectorAll('.wheel-guide span')
  const set=(el,value)=>{if(el.textContent!==value)el.textContent=value}
  let x=0,y=0,r=1,pick=-1,throwable=7,player
  const selected=()=>pick===7?throwable:pick
  let losses=[]
  function paint(me,drops=losses){
    losses=drops
    player=me
    for(let i=0;i<slots.length;i++){
      const k=i===7?throwable:i,item=me.inventory[k]
      const state=(i===pick?'hot ':'')+(item?'owned':'locked')+(k===me.weapon?' equipped':'')
      slots[i].className='slot '+state
      paths[i].setAttribute('class',state)
      set(slots[i].lastChild,!item?(drops.some(x=>x.weapon===k)?hintKey('掉落 · P 導航'):'未持有'):i===7?'共 '+throwCount(me,k)+' 顆':i>=2?item.ammo+' / '+item.reserve:i===me.weapon?'裝備中':'已持有')
    }
    set(slots[7].querySelector('span'),'8 '+weapons[throwable].name)
    slots[7].querySelector('path').setAttribute('d',symbols[throwable])
    totals.forEach((el,i)=>{
      set(el,weapons[7+i].name+' × '+throwCount(me,7+i))
      el.classList.toggle('current',i+7===throwable)
    })
    const i=pick<0?me.weapon:selected()
    set(category,pick===7?'滾輪切換投擲物':'隨身武器')
    set(name,weapons[i].name)
    set(hint,pick<0?'移動滑鼠選擇':!me.inventory[i]?(drops.some(x=>x.weapon===i)?hintKey('P 定位拾回'):'軍需店購買'):i===me.weapon?'已裝備':'放開 Tab 切換')
  }
  // Pointer lock routes scroll events to the canvas, even over the overlay.
  root.ownerDocument.addEventListener('wheel',e=>{
    if(root.hidden||!player||pick!==7||!e.deltaY||e.ctrlKey)return
    e.preventDefault()
    throwable=throwable===7?8:7
    paint(player)
  },{passive:false})
  return {
    get active(){return !root.hidden},
    open(me,drops=[]){
      root.hidden=false;throwable=throwableSlot(me)
      x=y=0;pick=-1
      r=dial.getBoundingClientRect().width/2
      paint(me,drops)
    },
    move(e,me,locked){
      if(locked){
        x+=e.movementX;y+=e.movementY
        const scale=Math.max(1,Math.hypot(x,y)/(.7*r))
        x/=scale;y/=scale
      }else{x=e.clientX-innerWidth/2;y=e.clientY-innerHeight/2}
      const i=sector(x,y,r)
      if(i!==pick){pick=i;paint(me)}
    },
    update:paint,
    close(me){
      if(root.hidden)return null
      root.hidden=true;player=null
      return choice(me,selected())
    }
  }
}
