import {bounds,venues,marinas,airport,water,walls,district} from './map.js'
import {gap,streets} from './contracts.js'
import {navigate} from './navigation.js'
import {supplyPoints,visitPoints} from './supply-points.js'
import {districts} from './world-regions.js'
import {heliPads} from './summon-sites.js'
import {craftStats,vehicleStats,traceWall,cameraCar} from './rules.js'
import {businessOpen} from './urban.js'

const layerNames={places:'地標',travel:'交通',cars:'車輛',shops:'店家',hp:'醫療',armor:'護甲',helmet:'頭盔',ammo:'彈藥'}
const byId=id=>document.getElementById(id)
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const facility={arms:'軍需店',food:'便利店',garage:'夜線車行'}
export const usableCraft=(a,me)=>a.hp&&(a.owner===me.id||!a.owner&&!a.summoned&&!a.seats?.some(Boolean))
export function visiblePlayer(me,p,state){
  if(!p.hp||!me.hp||p.protect||p.vehicle||gap(me,p)>26||Math.abs(me.y-p.y)>6)return false
  const o={x:me.x,y:me.y+(me.crouch?1:1.48),z:me.z}
  const ray={x:p.x-o.x,y:p.y+(p.crouch?1:1.48)-o.y,z:p.z-o.z}
  const len=Math.hypot(ray.x,ray.y,ray.z)||1
  for(const k of ['x','y','z'])ray[k]/=len
  if(traceWall(o,ray,.025)<len)return false
  for(const group of [state.craft,state.vehicles])for(const v of group.values()){
    if(v.id!==me.vehicle&&gap(me,v)<len+7&&cameraCar(o,ray,v)<len)return false
  }
  return true
}
export function mapLocation(view,u,v){
  return {x:view.x+(u-.5)*view.size,z:view.z+(v-.5)*view.size}
}
export function magnify(view,u,v,ratio){
  const p=mapLocation(view,u,v)
  view.size=clamp(view.size*ratio,70,4200)
  view.x=clamp(p.x-(u-.5)*view.size,-2000,2000)
  view.z=clamp(p.z-(v-.5)*view.size,-2000,2000)
}
export function openAtlas(room,me,state,act,dialog){
  const view=room.atlas??={x:0,z:0,size:2120}
  const layers=room.layers??={hp:false,armor:false,ammo:false,helmet:false}
  dialog('台北夜線地圖','<div class="atlasTools"><button id="zoom">全市</button><button id="skyMap">空域</button><button id="centerMap">回到我</button><button id="alt"></button><button id="unpin">清除</button></div>'+
    '<div id="atlasLayers">'+Object.entries(layerNames).map(([id,name])=>'<button data-layer="'+id+'">'+name+'</button>').join('')+'</div>'+
    '<canvas width="1000" height="1000" id="map" aria-label="台北夜線全圖，滾輪縮放，拖曳平移，點選導航"></canvas>'+
    '<div id="pinLabel"></div><button id="sharePin">分享給車隊</button>'+
    '<p class="atlasKey">▲ 自己　<span>● 隊友</span>　紅點 近處可見玩家　◆ 私車　H 停機坪　⚓ 碼頭<br>滾輪縮放、拖曳平移、點選導航。切換補給圖層後放大可看個別位置。</p>')
  const canvas=byId('map'),buttons=byId('atlasLayers').querySelectorAll('button')
  function refresh(){
    for(const b of buttons)b.setAttribute('aria-pressed',layers[b.dataset.layer]!==false)
    byId('alt').textContent=room.alt?'最短路':'替代路'
    byId('sharePin').disabled=!me.team||!room.pin||Math.abs(room.pin.x)>1000||Math.abs(room.pin.z)>1000
    navigate(room,me,state)
    byId('pinLabel').textContent=room.pin?room.pin.name+'　'+(room.nav?.unreachable?'未找到可通行路線':room.nav.distance+' m'):'點選目的地　·　J 查看委託'
    drawMap(canvas,state,me,true,room)
  }
  const uv=e=>{
    const b=canvas.getBoundingClientRect()
    return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]
  }
  let drag
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    canvas.setPointerCapture?.(e.pointerId)
    drag={uv:uv(e),x:view.x,z:view.z}
  }
  canvas.onpointermove=e=>{
    if(!drag)return
    const [u,v]=uv(e),dx=drag.uv[0]-u,dz=drag.uv[1]-v
    if(Math.hypot(dx,dz)<.006&&!drag.moved)return
    drag.moved=true
    view.x=clamp(drag.x+dx*view.size,-2000,2000)
    view.z=clamp(drag.z+dz*view.size,-2000,2000)
    drawMap(canvas,state,me,true,room)
  }
  canvas.onpointercancel=()=>{drag=null}
  canvas.onpointerup=e=>{
    if(!drag||drag.moved){drag=null;return}
    drag=null
    const point=mapLocation(view,...uv(e))
    const candidates=[...state.players.values()].filter(p=>p!==me&&p.team&&p.team===me.team&&p.pin)
      .map(p=>({...p.pin,name:p.name+' 的標記'}))
    if(layers.places!==false)candidates.push(...venues,...districts)
    if(layers.travel!==false)candidates.push(...marinas,...heliPads)
    if(layers.shops!==false)candidates.push(...state.shops.values())
    if(layers.cars!==false)candidates.push(...[...state.craft.values()].filter(a=>usableCraft(a,me)),
      ...[...state.vehicles.values()].filter(v=>v.owner===me.id))
    for(const q of supplyPoints)if(layers[q.field]&&!state.supplyTimers?.has(q.id))candidates.push(q)
    const tolerance=view.size*.017
    const best=candidates.filter(p=>gap(p,point)<tolerance).sort((a,b)=>gap(a,point)-gap(b,point))[0]
    const p=best??point
    if(Math.abs(p.x)>1000||Math.abs(p.z)>1000){byId('pinLabel').textContent='請選擇地面或水上目的地';return}
    room.pin={x:p.x,y:p.y,z:p.z,name:p.name??facility[p.type]??craftStats[p.kind]?.name??vehicleStats[p.kind]?.name??district(p.x,p.z)}
    refresh()
  }
  canvas.onwheel=e=>{e.preventDefault();magnify(view,...uv(e),e.deltaY<0?.77:1/.77);refresh()}
  for(const b of buttons)b.onclick=()=>{const k=b.dataset.layer;layers[k]=layers[k]===false;refresh()}
  const focus=(x,z,size)=>()=>{Object.assign(view,{x,z,size});refresh()}
  byId('zoom').onclick=focus(0,0,2120)
  byId('skyMap').onclick=focus(0,0,4200)
  byId('centerMap').onclick=()=>focus(me.x,me.z,254)()
  byId('alt').onclick=()=>{room.alt=!room.alt;refresh()}
  byId('unpin').onclick=()=>{room.pin=null;act('pin',null);refresh()}
  byId('sharePin').onclick=()=>{act('pin',room.pin);byId('panel').close()}
  refresh()
}

const structures=new Path2D(),roads=new Path2D(),elevated=new Path2D(),runways=new Path2D()
for(const b of walls)if(b.h>=1.6&&b.style!=='acoustic')structures.rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
for(const r of streets){
  const path=r.type==='bridge'||r.type==='express'?elevated:r.type==='runway'?runways:roads
  path.rect(r.x1-r.w/2,r.z1-r.w/2,r.x2-r.x1+r.w,r.z2-r.z1+r.w)
}
const strip=airport.runway
runways.rect(strip.x-strip.w/2,strip.z-strip.d/2,strip.w,strip.d)

export function drawMap(canvas,state,me,large,room){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const {x,z,size}=large?room.atlas:{x:me.x,z:me.z,size:w/(me.vehicle?1.85:4.7)}
  const pixel=size/w,scale=1/pixel,layers=large?room.layers:{}
  const visible=a=>Math.abs(a.x-x)<size*.56&&Math.abs(a.z-z)<size*.56
  c.fillStyle='#0a1626';c.fillRect(0,0,w,h)
  c.save();c.translate(w/2,h/2);c.scale(scale,scale);c.translate(-x,-z)
  c.fillStyle='#19293a';c.fillRect(bounds.minX,bounds.minZ,2000,2000)
  c.fillStyle='#26443f';c.fillRect(-1000,-1000,424,520);c.fillRect(576,528,424,472)
  c.fillStyle='#205686'
  for(const b of water)c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
  for(const [path,color] of [[roads,'#4a5c71'],[runways,'#738593'],[structures,'#344358'],[elevated,'#988064']]){
    c.fillStyle=color;c.fill(path)
  }
  c.textAlign='center'
  function dot(a,color,r){c.beginPath();c.arc(a.x,a.z,r*pixel,0,2*Math.PI);c.fillStyle=color;c.fill()}
  function label(p,str,color,px=17,offset=0){
    c.font='bold '+px*pixel+'px "Microsoft JhengHei",sans-serif'
    c.lineWidth=4*pixel;c.strokeStyle='#0a1626';c.lineJoin='round'
    c.strokeText(str,p.x,p.z+offset*pixel);c.fillStyle=color;c.fillText(str,p.x,p.z+offset*pixel)
  }
  if(layers.shops!==false)for(const shop of state.shops.values()){
    c.fillStyle=!businessOpen(shop.id,room.tick/30)?'#747a90':shop.robber?'#ff466a':shop.type==='garage'?'#bb93ff':shop.type==='arms'?'#ff985f':'#4dfedb'
    const r=Math.max(2.4,4*pixel)
    c.fillRect(shop.x-r,shop.z-r,r*2,r*2)
    if(large&&size<530&&visible(shop))label(shop,facility[shop.type],'#feecce',16,-12)
  }
  if(large&&layers.travel!==false){
    for(const m of marinas)if(visible(m))label(m,size<700?'⚓ '+m.name:'⚓','#7fdcff',17)
    for(const p of heliPads)if(visible(p))label(p,'H','#ffdd93',17)
    label({x:61,z:120},'H','#ffdd93')
  }
  if(layers.cars!==false){
    for(const v of state.craft.values())if(usableCraft(v,me)&&visible(v)){
      dot(v,v.owner===me.id?'#ffdf68':'#56d4ec',6);dot(v,'#0a172b',2.5)
      if(large&&(size<670||v.owner===me.id))label(v,craftStats[v.kind].name,'#a6f2ff',15,-10)
    }
    for(const v of state.vehicles.values()){
      if(!v.hp||!visible(v)||v.owner&&v.owner!==me.id)continue
      if(v.owner!==me.id&&(!vehicleStats[v.kind].performance||v.seats[0]||v.roll||Math.abs(v.speed)>11||size>950))continue
      label(v,'◆',v.owner===me.id?'#fff':'#ff71a9',v.owner?19:12,5)
    }
  }
  for(const n of state.npcs.values())if(n.hp&&['cop','swat'].includes(n.role)&&visible(n))dot(n,'#68a6ff',3)
  for(const item of state.items.values())if(!item.site&&visible(item)&&size<640)dot(item,'#ffda54',2.7)
  const cells=new Set()
  if(!large||['hp','armor','helmet','ammo'].some(k=>layers[k])){
    visitPoints(x,z,size*.57,q=>{
      if(!visible(q)||large&&!layers[q.field]||state.supplyTimers?.has(q.id))return
      const id=Math.floor((q.x-x)*scale/20)*1024+Math.floor((q.z-z)*scale/20)
      if(cells.has(id))return
      cells.add(id)
      if(large&&size<680)label(q,q.icon,q.color,18,6)
      else dot(q,q.color,large?3.2:3)
    })
  }
  if(room.nav){
    const {path,pin}=room.nav
    c.strokeStyle=room.pin?'#62e7ff':'#ffbd52'
    c.lineWidth=4*pixel;c.lineJoin='round';c.beginPath();c.moveTo(me.x,me.z)
    for(let i=1;i<path.length;i++)c.lineTo(path[i].x,path[i].z)
    c.stroke();dot(pin,c.strokeStyle,10);dot(pin,'#182641',4)
  }
  if(large&&layers.places!==false){
    for(const p of districts)if(visible(p))label(p,p.name,'#eff5ed',size>2700?17:22,-12)
    if(size<1200)for(const v of venues)if(visible(v))label(v,v.name,'#e0e3ee',16)
    if(size<600)for(const [x,z] of [[-79,68],[-31,-40],[66,-55],[17,17]])label({x,z},district(x,z),'#ced5e7',16)
  }
  for(const p of state.players.values())if(p.id!==me.id){
    const mate=me.team&&p.team===me.team
    if(!mate&&!visiblePlayer(me,p,state))continue
    dot(p,mate?'#41ffcf':'#ff6970',7);dot(p,'#182641',3)
    if(large&&p.number)label(p,'#'+p.number,'#fff',15,-10)
    if(mate&&p.pin){dot(p.pin,'#45ffcc',9);dot(p.pin,'#14242e',5)}
  }
  c.translate(me.x,me.z);c.rotate(-me.yaw);c.scale(pixel,pixel)
  c.fillStyle='#ffda54';c.strokeStyle='#231e16';c.lineWidth=2
  c.beginPath();c.moveTo(0,14);c.lineTo(9,-9);c.lineTo(0,-6);c.lineTo(-9,-9);c.closePath();c.fill();c.stroke();c.restore()
  c.fillStyle='#fff';c.font='bold 19px sans-serif';c.fillText('N',w-25,27)
}
