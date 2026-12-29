import {scopedRifle,scopePower,categoryOf,defaultSlots,groups,groupNames,weapons,isMelee,isThrowable,repeatInterval} from './arsenal.js'
import {throwCount} from './rules.js'

// Clockwise from twelve o'clock. A small margin on either edge prevents
// flapping between two sectors while moving the pointer along a seam.
export function sector(x,y,r,previous=-1){
  if(![x,y,r].every(Number.isFinite)||r<=0||Math.hypot(x,y)<r*(previous<0?.25:.2))return -1
  const turn=Math.atan2(x,-y)*4/Math.PI
  if(previous>=0&&Math.abs((turn-previous+12)%8-4)<=.56)return previous
  return (Math.round(turn)+8)%8
}
const held=(me,k)=>!!me?.inventory?.[k]&&(!isThrowable(k)||throwCount(me,k)>0)
export function choice(me,k){
  return me?.hp&&!me.vehicle&&held(me,k)&&me.weapon!==k?k:null
}
export function slotWeapon(me,index,drops=[]){
  const group=groups[index]
  if(!group)return null
  const saved=me?.slots?.[index]
  if(group.includes(saved)&&held(me,saved))return saved
  if(group.includes(me?.weapon)&&held(me,me.weapon))return me.weapon
  return group.find(k=>held(me,k))??drops.find(d=>group.includes(d.weapon))?.weapon??defaultSlots[index]
}
export const throwableSlot=me=>slotWeapon(me,7)

export function cycleWeapon(me,index,k,direction){
  const group=groups[index]
  if(!group||!direction)return k
  const start=group.indexOf(k)
  for(let j=1;j<=group.length;j++){
    const next=group[(start+j*Math.sign(direction)+group.length)%group.length]
    if(held(me,next))return next
  }
  return k
}

// One detent per line/page event or physical mouse tick. Smaller pixel
// deltas accumulate and are rate limited so a single swipe is controllable.
export function wheelSteps(){
  let sum=0,last=-Infinity,taken=-Infinity
  return e=>{
    const dy=e.deltaY,t=e.timeStamp
    if(!Number.isFinite(dy)||!dy)return 0
    if(t-last>150||t<last||sum*dy<0)sum=0
    last=t
    if(!e.deltaMode&&Math.abs(dy)<80){
      if(t-taken<90)return 0
      sum+=dy
      if(Math.abs(sum)<35)return 0
    }
    sum=0;taken=t
    return Math.sign(dy)
  }
}

// Each distinct ADS session starts at 2×. Synchronize at input edges as
// well as on frames so releasing and re-aiming within one frame works.
export function syncScope(view,me){
  const rifle=scopedRifle(me,view)?me.weapon:null
  if(rifle===view.scopeWeapon)return
  view.scopeWeapon=rifle
  view.scopeZoom=2
  view.scopeTarget=null
}

// Four notches double the focal length. Keep sub-notch trackpad input.
export function changeScope(view,event,reverse=false){
  const dy=event.deltaY
  if(!Number.isFinite(dy)||!dy)return
  const step=event.deltaMode||Math.abs(dy)>=80?Math.sign(dy):dy/100
  const delta=(reverse?step:-step)/4
  const current=Math.log2(scopePower(view))
  let next=Math.log2(view.scopeTarget??scopePower(view))+delta
  // A quick reverse should not keep zooming in the old direction.
  if((next-current)*delta<0)next=current+delta
  view.scopeTarget=2**Math.max(1,Math.min(4,next))
}

export function advanceScope(view,dt){
  if(view.scopeTarget==null)return
  const zoom=scopePower(view),target=view.scopeTarget
  const distance=Math.log(target/zoom)
  // Limit rapid swipes to a constant optical speed, easing out over the
  // final notch. Split the frame at the join to keep 24 and 144 Hz in sync.
  const speed=4.8,decay=24
  const linear=Math.min(dt,Math.max(0,Math.abs(distance)/speed-1/decay))
  const remaining=(Math.abs(distance)-speed*linear)*Math.exp(-decay*(dt-linear))
  if(remaining<.0005){
    view.scopeZoom=target
    view.scopeTarget=null
  }else view.scopeZoom=target*Math.exp(-Math.sign(distance)*remaining)
}

const symbols=[
  'M12 20v-9h5V6h5V4h5v2h5v2h5v11l-6 8H18ZM17 11v4m5-8v7m5-7v7m5-5v5m-20 1 8 3 1 5',
  'M6 24 37 4q4-1 5 4L9 28ZM15 17l5 8',
  'M7 6h34v7H24l-1 5h-7l-2 9H7l4-14H7ZM18 13l-1 5M11 9h12',
  'M3 9h11V6h22v3h8v4h-9v4h-5l3 9h-6l-4-9h-5l-3 8H9l3-12H3ZM21 9h8',
  'M2 13 13 9h31v3H17l-3 5L3 22ZM20 12v5h15v-5M15 17h5',
  'M2 9h9l4-2h14v2h9v2h8v2H30l-3 4 4 8-5 2-5-10h-4l-3 6h-5l3-9-10 3ZM17 7V4h7v3',
  'M2 14l11-4h18v2h15v2H28l-4 3h-5l-3 6h-5l2-7-11 5ZM19 10V7h-6V4h14v3h-5v3',
  'M14 20a10 10 0 1 0 20 0 10 10 0 1 0-20 0M20 10V6h8v4M12 13l-4-3m28 3 4-3M24 14l-4 7h5l-1 5 5-8h-6l2-4',
  'M16 12h16l5 9-4 8H15l-4-8ZM19 12V6h10v6M23 6l9-3 6 9M17 18h14M18 23h12M21 13v15m6 0V13',
  'M7 24 31 4Q38 0 42 6L40 10 14 24L8 30 3 26ZM11 21 15 25M16 17 19 21',
  'M3 23 16 16 13 12 16 10 19 13Q33 3 46 4L36 14 22 18 24 22 21 23 18 20 6 28ZM28 12 39 7',
  'M4 5H43V14H24L23 20H17L16 29H6L10 14H4ZM9 9H33M18 14H23M11 23H15',
  'M5 10H30V12H34V9H47V15H34V14H30V16H18L16 27H8L11 16H5ZM15 19H21V16M9 13H17',
  'M2 11H11L14 8H31V11H44V15H32V18H27L35 25 29 28 21 18H17L14 25H8L10 17H2ZM17 12H24M16 8V5H21V8',
  'M1 11H42L46 14 42 16H24V20H34V17M20 16H14L12 23 4 22ZM25 20 27 28H20L18 18M23 8H38',
  'M2 9H12V12H17V9H33V12H46V15H29L32 24 27 26 22 17H19L17 23H11L13 15H6V19H2ZM23 9V5H28V9M32 12V15',
  'M2 9H11L13 7H32V9H44V13H32L30 16 34 26H26L22 17H19L16 24H9L12 16 2 18ZM14 10H24M20 7V4H26V7',
  'M1 13H12L14 10H28V13H43V11H47V16H33L39 26M32 16 26 26M25 10V6H30V3H10V7H16V10M6 17 1 22ZM17 17 15 24H20L22 17',
  'M1 13H11L15 9H27V12H45V15H27V19H24L25 26H20L19 19H14L12 24H7L9 17 1 20ZM14 9V6H11V4H30V7H25V9M31 12V15',
  'M1 9H9V6H18L24 9H31V12H46V20H26L22 23H17L14 28H8L10 19H1ZM29 16H46M39 12V20M10 10H22V18H10ZM13 6V3H17V6',
  'M2 8H31V15H2ZM31 6 40 6 47 12 40 17H31ZM10 15 8 23H13L15 15M22 15 24 22H28L28 15M15 8V5H19V8',
  'M1 8H12V11H17V6H44V15H30A9 9 0 1 1 13 15H10L7 22H2ZM32 6V15M37 6V15M20 21A4 4 0 1 0 19 13 4 4 0 1 0 20 21',
  'M17 12H31V29H17ZM17 17H31M17 25H31M22 12V9H26V12M24 6C14 1 34 1 27 6M13 10C5 6 12 2 16 4',
  'M17 29V18L21 13V9H27V13L31 18V29ZM17 20H31M17 25H31M24 9Q14 4 24 1Q22 5 26 4L30 2Q32 8 24 9'
]
const quantity=(me,k)=>{
  if(!held(me,k))return '未持有'
  if(isMelee(k))return k===me.weapon?'已裝備':'已持有'
  if(isThrowable(k))return '共 '+throwCount(me,k)+' 顆'
  const item=me.inventory[k]
  return item.ammo+' / '+item.reserve
}
const statLine=k=>{
  const w=weapons[k]
  if(isThrowable(k))return '半徑 '+w.radius+' m · '+w.fuse+' 秒'
  if(isMelee(k))return '威力 '+w.damage+' · '+w.range+' m'
  const hit=w.damage+([4,14].includes(k)?'×7':'')
  return '威力 '+hit+' · '+w.range+' m'
}
const icon=k=>'<svg viewBox="0 0 48 32" aria-hidden="true"><path d="'+symbols[k]+'"/></svg>'
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
export function weaponWheel(root,hintKey=t=>t){
  const arc='M-83 -207 A223 223 0 0 1 83 -207 L40 -101 A109 109 0 0 0 -40 -101Z'
  root.innerHTML='<div class="wheel"><svg class="ring" viewBox="-226 -226 452 452" aria-hidden="true">'+
    groups.map((_,i)=>'<path transform="rotate('+i*45+')" d="'+arc+'"/>').join('')+'</svg>'+
    groups.map(([k],i)=>{
      const angle=i*Math.PI/4
      return '<div class="slot" style="left:'+(50+Math.sin(angle)*36.5)+'%;top:'+(50-Math.cos(angle)*36.5)+'%">'+icon(k)+'<span></span><small></small></div>'
    }).join('')+'<div class="hub" role="status" aria-live="polite" aria-atomic="true">'+
      '<small></small>'+icon(0)+'<b></b><strong></strong><em></em><span></span></div></div>'+
    '<div class="wheel-guide"><strong></strong>'+groups[0].map(()=>'<span></span>').join('')+'</div>'
  const paths=root.querySelectorAll('.ring path'),slots=root.querySelectorAll('.slot')
  const dial=root.firstChild,name=root.querySelector('.hub b'),hint=root.querySelector('.hub span')
  const category=root.querySelector('.hub small'),selectedIcon=root.querySelector('.hub path')
  const quantityLabel=root.querySelector('.hub strong'),stats=root.querySelector('.hub em')
  const guide=root.querySelector('.wheel-guide strong'),totals=root.querySelectorAll('.wheel-guide span')
  const labels=Array.from(slots,s=>s.querySelector('span')),icons=Array.from(slots,s=>s.querySelector('path'))
  let x=0,y=0,r=1,pick=-1,player,scroll,losses=[],preview=[],signature=''
  const selected=()=>preview[pick]
  function paint(me,drops=losses){
    player=me
    losses=drops
    const k=pick<0?me.weapon:selected(),index=categoryOf(k),group=groups[index]
    // Game state updates much more often than the preview. Avoid writing
    // identical DOM and live-region values on every network frame.
    const stamp=[k,pick,me.weapon,...preview.map(id=>quantity(me,id)),...group.map(id=>quantity(me,id)),...drops.map(d=>d.weapon)].join('|')
    if(stamp===signature)return
    signature=stamp
    const dropped=id=>drops.some(d=>d.weapon===id)
    const missing=id=>dropped(id)?hintKey('P 定位拾回'):'軍需店購買或重生補滿'
    for(let i=0;i<slots.length;i++){
      const id=preview[i],owned=held(me,id)
      const state=(i===pick?'hot ':'')+(owned?'owned':'locked')+(id===me.weapon?' equipped':'')
      slots[i].className='slot '+state
      paths[i].setAttribute('class',state)
      icons[i].setAttribute('d',symbols[id])
      text(labels[i],hintKey(String(i+1))+' '+groupNames[i])
      text(slots[i].lastChild,owned?quantity(me,id):dropped(id)?hintKey('掉落 · P 定位'):'未持有')
      slots[i].setAttribute('aria-label',labels[i].textContent+' '+weapons[id].name+' '+slots[i].lastChild.textContent)
    }
    const owned=held(me,k)
    text(category,groupNames[index]+' · '+(group.indexOf(k)+1)+' / '+group.length)
    text(name,weapons[k].name)
    selectedIcon.setAttribute('d',symbols[k])
    text(quantityLabel,owned?quantity(me,k):'未持有')
    text(stats,statLine(k)+'\n'+(k===20?'裝填 ':'間隔 ')+Math.round(repeatInterval(k)*1000)+' ms')
    text(hint,pick<0?'移動滑鼠選擇':!owned?missing(k):k===me.weapon?'已裝備':hintKey('放開 Tab 確認'))
    text(guide,hintKey('滾輪切換 · Esc 取消'))
    totals.forEach((el,i)=>{
      const id=group[i]
      el.hidden=id==null
      if(el.hidden)return
      const has=held(me,id)
      el.className=id===k?'current':''
      el.classList.toggle('absent',!has)
      text(el,weapons[id].name+(has?(isThrowable(id)?' × '+throwCount(me,id):''):' · '+missing(id)))
    })
  }
  // Pointer lock routes wheel events to the canvas, not the overlay.
  root.ownerDocument.addEventListener('wheel',e=>{
    if(root.hidden||!player||pick<0||!e.deltaY)return
    e.preventDefault()
    const step=scroll(e)
    if(!step)return
    preview[pick]=cycleWeapon(player,pick,selected(),step)
    paint(player)
  },{passive:false})
  return {
    get active(){return !root.hidden},
    open(me,drops=[]){
      if(!root.hidden||!me?.hp||me.vehicle)return
      root.hidden=false
      preview=groups.map((_,i)=>slotWeapon(me,i,drops))
      x=y=0;pick=-1;signature='';scroll=wheelSteps()
      r=Math.max(1,dial.getBoundingClientRect().width/2)
      paint(me,drops)
    },
    move(e,me,locked){
      if(root.hidden||!player)return
      if(locked){
        x+=e.movementX;y+=e.movementY
        const scale=Math.max(1,Math.hypot(x,y)/(.7*r))
        x/=scale;y/=scale
      }else{x=e.clientX-innerWidth/2;y=e.clientY-innerHeight/2}
      const i=sector(x,y,r,pick)
      if(i!==pick){pick=i;scroll=wheelSteps();paint(me)}
    },
    update(me,drops){
      if(!root.hidden&&player)paint(me,drops)
    },
    close(me){
      if(root.hidden)return null
      root.hidden=true;player=null
      return pick<0?null:choice(me,selected())
    }
  }
}
