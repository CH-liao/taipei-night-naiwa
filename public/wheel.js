import {weapons} from './rules.js'

// Clockwise from twelve o'clock. The centre keeps the current loadout.
export function sector(x,y,r){
  if(Math.hypot(x,y)<r*.25)return -1
  return (Math.round(Math.atan2(x,-y)*4/Math.PI)+8)%8
}
export function choice(me,index){
  return me?.hp&&!me.vehicle&&me.inventory[index]&&me.weapon!==index?index:null
}
const symbols=[
  'M12 20v-9h5V6h5V4h5v2h5v2h5v11l-6 8H18ZM17 11v4m5-8v7m5-7v7m5-5v5m-20 1 8 3 1 5',
  'M6 24 37 4q4-1 5 4L9 28ZM15 17l5 8',
  'M7 6h34v7H24l-1 5h-7l-2 9H7l4-14H7ZM18 13l-1 5M11 9h12',
  'M3 9h11V6h22v3h8v4h-9v4h-5l3 9h-6l-4-9h-5l-3 8H9l3-12H3ZM21 9h8',
  'M2 13 13 9h31v3H17l-3 5L3 22ZM20 12v5h15v-5M15 17h5',
  'M2 9h9l4-2h14v2h9v2h8v2H30l-3 4 4 8-5 2-5-10h-4l-3 6h-5l3-9-10 3ZM17 7V4h7v3',
  'M2 14l11-4h18v2h15v2H28l-4 3h-5l-3 6h-5l2-7-11 5ZM19 10V7h-6V4h14v3h-5v3',
  'M16 12h15v11l-4 4h-7l-4-4Zm3 0V6h11l5 10M20 17h7m-7 5h7M29 6l2-3'
]
export function weaponWheel(root){
  const arc='M-83 -207 A223 223 0 0 1 83 -207 L40 -101 A109 109 0 0 0 -40 -101Z'
  root.innerHTML='<div class="wheel"><svg class="ring" viewBox="-226 -226 452 452" aria-hidden="true">'+
    weapons.map((_,i)=>'<path transform="rotate('+i*45+')" d="'+arc+'"/>').join('')+'</svg>'+
    weapons.map((w,i)=>{
      const angle=i*Math.PI/4
      return '<div class="slot" style="left:'+(50+Math.sin(angle)*36)+'%;top:'+(50-Math.cos(angle)*36)+'%"><svg viewBox="0 0 48 32" aria-hidden="true"><path d="'+symbols[i]+'"/></svg><span>'+(i+1)+' '+w.name+'</span><small></small></div>'
    }).join('')+'<div class="hub" role="status"><small>隨身武器</small><b></b><span></span></div></div>'
  const paths=root.querySelectorAll('.ring path'),slots=root.querySelectorAll('.slot')
  const dial=root.firstChild
  let x=0,y=0,r=1,pick=-1
  function paint(me){
    for(let i=0;i<slots.length;i++){
      const item=me.inventory[i]
      const state=(i===pick?'hot ':'')+(item?'owned':'locked')+(i===me.weapon?' equipped':'')
      slots[i].className='slot '+state
      paths[i].setAttribute('class',state)
      slots[i].lastChild.textContent=!item?'未持有':i>=2?item.ammo+' / '+item.reserve:i===me.weapon?'裝備中':'已持有'
    }
    const i=pick<0?me.weapon:pick
    root.querySelector('.hub b').textContent=weapons[i].name
    root.querySelector('.hub span').textContent=pick<0?'移動滑鼠選擇':!me.inventory[i]?'未持有':i===me.weapon?'已裝備':'放開 Tab 切換'
  }
  return {
    get active(){return !root.hidden},
    open(me){
      root.hidden=false
      x=y=0;pick=-1
      r=dial.getBoundingClientRect().width/2
      paint(me)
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
      root.hidden=true
      return choice(me,pick)
    }
  }
}
