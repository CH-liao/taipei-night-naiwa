import {echoPath} from './abyss.js'
import {siteMap} from './exploration.js'
import {outings} from './trail-stops.js'
import {trips} from './outer-ring.js'
import {rides} from './rides.js'
import {postMap,post,flightLine,armouredBay} from './east-post.js'
import {colleges} from './college-plan.js'
import {fenceLines,airportGates} from './songshan-perimeter.js'
import {waypoints} from './frontier.js'
import {inBounds,limit,west,mouth,left,island,ledges} from './world-coast.js'
import {radarMotion} from './radar-motion.js'
import {headingUp,nextTurn,turnBanner} from './copilot.js'
import {shops,garage,taipei101,bounds,docks,marketRows,busStops,deliveries,warehouse,venues,marinas,airport,water,walls,district} from './map.js'
import {scenic} from './scenic-roads.js'
import {gap,streets} from './contracts.js'
import {dropTitle,remaining} from './recovery.js'
import {navigate,finishDelivery,guideLoss,finishLoss,setDestination} from './navigation.js'
import {visitPoints} from './supply-points.js'
import {destinations} from './destinations.js'
import {techWings,promenades} from './tech-campus.js'
import {campusTarget,campusSights,athletics,farmPlots,greenhouses,gardenPond} from './campus-targets.js'
import {bridgePaving,campusCrossings} from './campus-crossings.js'
import {palmPositions} from './ntu-axis.js'
import {lakeMap} from './ntu-lake.js'
import {lake,track,techCourts,techPlazas,techHalls,schools} from './campus.js'
import {districts,parking,regionAt,decor,solids} from './world-regions.js'
import {ramp} from './airliner.js'
import {baseApron} from './frontier.js'
import {jetStarts,heliPads,trainingStrip} from './summon-sites.js'
import {craftSpecs as craftStats,roadSpecs as vehicleStats} from './rules.js'
import {businessOpen} from './urban.js'

const layerNames={places:'◇ 地標',indoors:'▣ 室內',people:'◎ 玩家',hp:'醫療',armor:'護甲',helmet:'頭盔'}
const byId=id=>document.getElementById(id)
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const facility={arms:'軍需店',food:'便利店',garage:'夜線車行'}
export const usableCraft=(a,me)=>a.hp&&(a.owner===me.id||!a.owner&&!a.summoned&&!a.seats?.some(Boolean))
export function summonedPins(state,me,position=v=>v){
  const pins=[]
  for(const group of [state.craft,state.vehicles])for(const v of group.values()){
    if(!v.summoned||v.owner!==me.id||!v.hp||v.destroyed)continue
    const k=v.kind,s=craftStats[k]
    const icon=k==='boat'||s?.marine?'⚓':['heli','gunship','tandem'].includes(k)?'直':
      ['ufo','ufo2','hive'].includes(k)?'碟':s?.runway||k==='jet'?'✈':
      k==='jetpack'||k==='hoverbike'?'飛':'車'
    const at=position(v)
    pins.push({x:at.x,y:v.y,z:at.z,id:v.id,icon,owned:true,tag:true,
      name:(s??vehicleStats[k]).name,use:'我的召喚載具'})
  }
  return pins
}
const online=(room,p)=>p.bot||!room.online||room.online.includes(p.id)
// Radar extrapolates motion; eligibility and the seat's map anchor are identical.
export function mapPlayers(me,room,state,position=p=>p){
  const markers=[]
  for(const p of state.players.values()){
    if(p.id===me.id||p.hp<=0||!online(room,p))continue
    const hull=p.vehicle&&(state.vehicles.get(p.vehicle)??state.craft.get(p.vehicle))
    const pos=position(hull||p)
    markers.push(pos===p?p:{...p,x:pos.x,z:pos.z})
  }
  return markers
}
export function framePlayers(room,state){
  const view=room.atlas??={x:0,z:0,size:limit*2.12}
  let extent=0,clipped=false
  for(const p of state.players.values())if(online(room,p)){
    extent=Math.max(extent,Math.abs(p.x),Math.abs(p.z))
    if(Math.max(Math.abs(p.x-view.x),Math.abs(p.z-view.z))>view.size*.48)clipped=true
  }
  if(clipped)Object.assign(view,{x:0,z:0,size:extent>limit*1.017?5200:limit*2.12})
  return view
}
// Clip in screen space. The driver sits below centre, so aft and forward differ.
export function radarEdge(dx,dy,w,h,cy,inset=16){
  if(Math.abs(dx)<=w/2&&dy>=-cy&&dy<=h-cy)return null
  const scale=Math.min((w/2-inset)/Math.abs(dx),((dy<0?cy:h-cy)-inset)/Math.abs(dy))
  if(scale>=1)return null
  return {x:w/2+dx*scale,y:cy+dy*scale,angle:Math.atan2(dy,dx)}
}
export function mapLocation(view,u,v){
  return {x:view.x+(u-.5)*view.size,z:view.z+(v-.5)*view.size}
}
export function magnify(view,u,v,ratio){
  const p=mapLocation(view,u,v)
  view.size=clamp(view.size*ratio,70,5200)
  view.x=clamp(p.x-(u-.5)*view.size,-2500,2500)
  view.z=clamp(p.z-(v-.5)*view.size,-2500,2500)
}
const transport=[
  ...marinas.map(q=>({...q,icon:'⚓',use:'碼頭與船隻停泊'})),
  ...heliPads.map(q=>({...q,icon:'H',use:'直升機起降'})),
  ...baseApron.map(q=>({...q,icon:'✈',use:'隨機戰機含 B-2 · 駛離後 45 秒補機'})),
  ...[...jetStarts,trainingStrip].map(q=>({...q,icon:'✈',use:'固定翼起降'})),
  ...parking.map(q=>({...q,z:q.z-9,y:-4.2,icon:'P',use:'地下停車場'})),
  ...busStops.map(q=>({...q,icon:'▣',name:'公車站',use:'候車亭'})),
  ...trips.map(a=>({icon:"♨",...a})),
  ...outings.map(({x,z,label})=>({x,z,name:label,icon:"☆",use:"步行探索"})),
  ...siteMap,
  ...postMap.map(a=>({icon:'★',use:'軍事警戒區',...a})),
    ...docks.map(q=>({...q,icon:q.pad?'H':q.kind==='jet'?'✈':'⚓',name:q.pad?'隨機飛行載具':q.rotation?'隨機戰機停放點':craftStats[q.kind].name+' 停放點',use:q.pad?'駛離後 45 秒補機':q.rotation?'含 B-2 · 駛離後 45 秒補機':'公共載具'})),
  {...airport.runway,name:'夜線機場跑道',icon:'✈',use:'固定翼起降'},
  {x:ramp.x,z:ramp.foot,name:'松山 A8 展示客機',icon:'A8',use:'步行登機參觀'}
]
const shortNames={ntu:'臺大',ntust:'臺科大'}
const radarSites=[...destinations,...waypoints]
const mainSites=new Set(['海軍港區','夜線空軍基地','象山雲海台','西岸觀潮台','南港重工東廠','北嶺溫泉街','南堤沙灘'])
const campaign={...districts.find(q=>q.tag==='beiping'),name:'市長競選區',use:'北平東路競選總部',campaign:true}
const park={...districts.find(q=>q.tag==='parkland'),name:'夜線未來樂園 · 遊樂場',use:'遊樂園入口',x:-12,z:-686}
const compass=[park,...trips.slice(0,4),{...postMap[1],name:'東衛聯合基地'}].concat([...waypoints.filter(q=>mainSites.has(q.name)),...districts.slice(0,12),campaign])
const gates=destinations.filter(p=>p.name===schools.ntu||p.name===schools.ntust)
const sites=[{...taipei101,tag:true,use:'信義地標'},park,...siteMap,...trips,...rides.map(r=>({...r,sight:true,use:'遊樂場設施'})),...districts.slice(0,12),campaign,...waypoints,
  ...campusSights.map(p=>({...p,sight:true,use:p.z<624?'臺大校園':'臺科大校園'})),
  ...destinations.filter(p=>!gates.includes(p)),...venues.map(q=>({...q,use:'室內空間'})),
  {...warehouse,name:'倉庫'},...marketRows.map(q=>({...q,z:q.z-6,name:'夜市攤區'}))]
const abyssGate={x:-1530,z:15,name:'深淵計畫 ABYSS-07',use:'海面平台 · E 搭乘透明電梯'}
// Route to the walkable side of the door, including open vehicle bays.
const doors=[
  ...siteMap,
  ...venues.map(v=>({...v.door,name:v.name})),
  ...shops.map(s=>({...s.type==='garage'?garage.door:{x:s.x,z:s.z+4},
    name:(s.name??({ximen:'西門便利店',forge:'西門軍需店',wharf:'碼頭便利店',east:'信義軍需店'})[s.id]??facility[s.type])+'入口'})),
  {name:'河畔茶倉',x:warehouse.x+6,z:warehouse.z},
  ...parking.map(p=>({...p,z:p.z+36,use:'南側車道'})),
  {name:'北嶺精密設備回收廠',x:1616.5,z:-1486,use:'北門 · 步行穿過廠房門廊'},
  {name:'北嶺東側機庫',x:1718,z:-1444,use:'東門 · E 進入機庫'},
  ...postMap.filter(p=>p.name==='地下地堡入口'),
  ...flightLine.map(p=>({x:p.x+25,z:p.z,name:'東衛機務棚 '+p.stand})),
  ...armouredBay.map((p,i)=>({x:p.x,z:p.z+10,name:'裝甲車庫 '+(i+1)})),
  ...solids.filter(p=>p.style==='hangar'&&p.base===10).map((p,i)=>({x:p.x,z:p.z-1,name:'松山機棚 '+(i+1)})),
  ...decor.filter(p=>p.kind==='frontier'&&p.part==='hangar').map((p,i)=>({x:p.x,z:p.z-25,name:'機棚 '+p.label+' · '+(i+1)})),
  transport.at(-1)
]
const doorPin=q=>({...q,indoor:true,tag:true,icon:'▣',color:'#70ffce',use:'室內 · '+(q.use??'步行入口')})
const openDoors=doors.map(doorPin),allDoors=[...openDoors,doorPin(abyssGate)]
export const entrances=me=>me?.abyss?allDoors:openDoors
const unique=new Map()
for(const q of [...gates,...openDoors,...sites,...transport]){
  if(!q.name||!inBounds(q))continue
  const key=[q.name,q.x,q.z,q.y??0].join('|')
  if(!unique.has(key))unique.set(key,q)
}
const publicDirectory=[...unique.values()]
export const atlasDirectory=me=>me?.abyss?[...publicDirectory,allDoors.at(-1)]:publicDirectory
export function atlasPoints(state,me,room,size){
  if(room.layers?.places===false)return []
  const out=[],seen=new Set()
  function mark(q,icon,use,color='#d5e7ff',tag=false){
    if(seen.has(q.name))return
    seen.add(q.name)
    out.push({...q,icon,use,color,tag})
  }
  if(me?.abyss)mark(abyssGate,'深淵計畫',abyssGate.use,'#75eee6',true)
  for(const p of gates)mark({...p,school:true},size<950?p.name:shortNames[p.id??'ntu'],p.use,'#baffdc',true)
  mark(sites[0],sites[0].name,'信義地標','#ffd787',true)
  for(const q of compass)mark(q,q.name,q.use??'地標','#a5defa',true)
  if(size<1200)for(const q of sites)
    mark(q,q.sight&&size<950||size<380&&q.use?q.name:'◇',q.use??'地標')
  return out
}
export function openAtlas(room,me,state,act,dialog,hint=s=>s){
  const storage='nightline.chart.v3'
  if(!room.atlas)try{
    const options=JSON.parse(localStorage.getItem(storage))
    if(options){
      if(Number.isFinite(options.size))room.atlas={x:options.size>=limit*2?0:me.x,z:options.size>=limit*2?0:me.z,size:clamp(options.size,70,5200)}
      if(options.layers)room.layers=Object.fromEntries(Object.keys(layerNames).filter(k=>typeof options.layers[k]==='boolean').map(k=>[k,options.layers[k]]))
    }
  }catch{}
  const view=framePlayers(room,state)
  const layers=room.layers??={hp:false,armor:false,helmet:false}
  dialog('台北夜線地圖','<div class="atlas"><div class="mapStage"><output id="mapTip" hidden></output><canvas tabindex="-1" width="1000" height="1000" id="map" aria-label="台北夜線全圖，滾輪縮放，拖曳平移，點選導航"></canvas></div><aside><div class="atlasSearch"><input id="chartSearch" type="search" placeholder="搜尋地標或輸入「室內」" aria-label="搜尋地圖"><select id="chartResults" aria-label="地點清單"></select><button id="doorFilter" type="button" aria-pressed="false">只看室內入口</button><button id="chartGo">定位</button><button id="chartPin">導航</button></div>'+
    '<div id="atlasLayers">'+Object.entries(layerNames).map(([id,name])=>'<button data-layer="'+id+'">'+name+'</button>').join('')+'</div>'+
    '<div id="recoverList"></div>'+
    '<div id="pinLabel"></div><button id="sharePin">分享給車隊</button>'+
    '<p class="atlasKey">拖曳移動　滾輪縮放<br>左鍵導航　右鍵取消<br>'+hint('P / Esc 關閉')+'</p></aside></div>')
  const canvas=byId('map'),buttons=byId('atlasLayers').querySelectorAll('button')
  const query=byId('chartSearch'),results=byId('chartResults')
  if(query&&results?.add){
    const directory=atlasDirectory(me)
    const norm=s=>s.toLowerCase().replaceAll('遊樂園','遊樂場').replaceAll('台','臺').replace(/\s/g,'').replaceAll('國立','').replaceAll('臺灣科技大學','臺科大').replaceAll('臺灣大學','臺大')
    let matches,onlyDoors=false
    const filter=byId('doorFilter')
    if(filter)filter.onclick=()=>{
      onlyDoors=!onlyDoors
      filter.setAttribute?.('aria-pressed',onlyDoors)
      filter.textContent=onlyDoors?'顯示所有地點':'只看室內入口'
      canvas.onlyDoors=onlyDoors
      if(onlyDoors)layers.indoors=true
      query.value=''
      query.oninput()
      refresh()
    }
    query.oninput=()=>{
      const term=norm(query.value)
      matches=(onlyDoors?entrances(me):directory).filter(q=>norm(q.name+(q.use||'')).includes(term))
      results.replaceChildren()
      for(const p of matches)results.add(new Option(p.name+(p.use?' · '+p.use:'')))
      byId('chartGo').disabled=byId('chartPin').disabled=!matches.length
      if(!matches.length)results.add(new Option('找不到符合的地點'))
    }
    const choose=pin=>{
      const q=matches[results.selectedIndex]
      if(!q)return
      if(pin)setDestination(room,{x:q.x,z:q.z,y:q.y,name:q.name,use:q.use})
      Object.assign(view,{x:q.x,z:q.z,size:420})
      canvas.focus()
      refresh()
    }
    query.onkeydown=e=>{if(!e.isComposing&&e.key==='Enter'){e.preventDefault();choose(false)}}
    byId('chartGo').onclick=()=>choose(false)
    byId('chartPin').onclick=()=>choose(true)
    query.oninput()
  }
  let lastOptions
  function refresh(){
    const options=JSON.stringify({size:view.size,layers})
    if(lastOptions!==options)try{localStorage.setItem(storage,options);lastOptions=options}catch{}
    me=state.players.get(room.id)??me
    for(const b of buttons)b.setAttribute('aria-pressed',layers[b.dataset.layer]!==false)
    navigate(room,me,state)
    drawMap(canvas,state,me,true,room)
  }
  canvas.updateGuide=()=>{
    me=state.players.get(room.id)??me
    const {pin,nav,drops=[]}=room
    const share=byId('sharePin'),title=byId('pinLabel')
    const set=(el,text)=>{if(el.textContent!==text)el.textContent=text}
    share.hidden=!me.team
    share.disabled=!me.team||!pin||!!pin.loss||!!pin.delivery||!inBounds(pin)
    set(title,nav?nav.pin.name+'　'+(nav.unreachable?'未找到可通行路線':nav.distance+' m')+(nav.transfer?' · '+nav.transfer:'')+(pin?.use?' · '+hint(pin.use):''):hint('點選目的地　·　J 查看委託'))
    const list=byId('recoverList'),signature=drops.map(i=>i.id).join(',')
    if(list.dataset.items!==signature){
      list.dataset.items=signature
      list.replaceChildren()
      for(const {id} of drops){
        const b=document.createElement('button')
        b.onclick=()=>{
          const item=room.drops.find(i=>i.id===id)
          if(!item||!remaining(item,room.tick))return
          guideLoss(room,item,'拾回 '+dropTitle(item))
          Object.assign(view,{x:item.x,z:item.z,size:140})
          refresh()
        }
        list.append(b)
      }
    }
    drops.forEach((i,j)=>set(list.children[j],'拾回 '+dropTitle(i)+' · '+remaining(i,room.tick)+' 秒'))
  }
  const uv=e=>{
    const b=canvas.getBoundingClientRect()
    return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]
  }
  const tip=byId('mapTip')
  function nearest(point,extra=[]){
    const pin=canvas.points?.find(p=>p.owned&&gap(point,p.caption??p)<=16*view.size/canvas.width)
    if(pin)return pin
    const area=canvas.onlyDoors?null:campusTarget(point.x,point.z)
    const door=canvas.points?.find(p=>p.indoor&&p.caption&&gap(p.caption,point)<=10*view.size/canvas.width)
    const shopHit=!canvas.onlyDoors&&shops.some(q=>gap(point,q)<.6)
    if(door&&!area&&!shopHit)return door
    let best,radius=view.size*.017
    // A nearby label's generous hover halo must not steal a roof click.
    // Explicit job, shop, team and recovery marks retain their own hit area.
    function consider(p,priority){
      if(p.indoor&&!canvas.onlyDoors){
        if(area&&gap(point,p)>.6||shopHit&&gap(p,point)>2)return
        if(gap(p,point)>view.size*.009&&(!p.caption||gap(p.caption,point)>view.size*.011))return
      }
      const hit=priority?9:.5
      let d=gap(p,point)
      if(p.caption){
        // Both the gate dot and the displayed name remain clickable.
        const dx=Math.abs(p.caption.x-point.x),dz=p.caption.z-point.z
        const halfWidth=(p.caption.width??(area?0:p.icon.length*9))*view.size/canvas.width
        d=Math.min(d,Math.hypot(Math.max(0,dx-halfWidth),dz))
      }
      if(d>=radius||area&&d>view.size*(p.caption?.width?7.5:hit)/canvas.width)return
      radius=d;best=p
    }
    for(const p of extra)consider(p,true)
    for(const p of canvas.points)consider(p,p.tag)
    return best??area
  }
  canvas.onpointerleave=()=>{tip.hidden=true}
  canvas.oncontextmenu=e=>{e.preventDefault();drag=null;clearRoute()}
  let drag
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    canvas.setPointerCapture?.(e.pointerId)
    drag={uv:uv(e),x:view.x,z:view.z}
  }
  canvas.onpointermove=e=>{
    if(!drag){
      const [u,v]=uv(e),q=nearest(mapLocation(view,u,v))
      tip.hidden=!q
      if(q){
        tip.textContent=q.name+' · '+Math.round(gap(me,q))+' m'+(q.use?' · '+hint(q.use):'')
        tip.style.left=clamp(100*u,24,76)+'%'
        tip.style.top=clamp(100*v,12,94)+'%'
      }
      return
    }
    tip.hidden=true
    const [u,v]=uv(e),dx=drag.uv[0]-u,dz=drag.uv[1]-v
    if(Math.hypot(dx,dz)<.006&&!drag.moved)return
    drag.moved=true
    view.x=clamp(drag.x+dx*view.size,-2500,2500)
    view.z=clamp(drag.z+dz*view.size,-2500,2500)
    drawMap(canvas,state,me,true,room)
  }
  canvas.onpointercancel=()=>{drag=null}
  canvas.onpointerup=e=>{
    me=state.players.get(room.id)??me
    if(!drag||drag.moved){drag=null;return}
    drag=null
    const point=mapLocation(view,...uv(e))
    const candidates=[...state.players.values()].filter(p=>p!==me&&p.team&&p.team===me.team&&p.pin)
      .map(p=>({...p.pin,name:p.name+' 的標記'}))
    const p=nearest(point,candidates)??point
    if(!inBounds(p)){byId('pinLabel').textContent='請選擇地面或水上目的地';return}
    if(p.lostBy===me.id)guideLoss(room,p,'拾回 '+dropTitle(p))
    else setDestination(room,{x:p.x,y:p.y,z:p.z,use:p.use,name:p.name??facility[p.type]??craftStats[p.kind]?.name??vehicleStats[p.kind]?.name??district(p.x,p.z)})
    refresh()
  }
  canvas.onwheel=e=>{e.preventDefault();magnify(view,...uv(e),e.deltaY<0?.77:1/.77);refresh()}
  for(const b of buttons)b.onclick=()=>{const k=b.dataset.layer;layers[k]=layers[k]===false
    if(k==='indoors'&&canvas.onlyDoors&&!layers[k])byId('doorFilter').onclick()
    else refresh()}
  function clearRoute(){
    if(room.pin?.delivery)finishDelivery(room)
    else if(room.pin?.loss)finishLoss(room)
    else {setDestination(room,null);act('pin',null)}
    refresh()
  }
  byId('sharePin').onclick=()=>{act('pin',room.pin);byId('panel').close()}
  refresh()
}

// Both caches store north-up geometry. Markers and routes always use live positions.
const colors=['#4a5c71','#738593','#344358','#bd9565','#7793ad']
const all=colors.map(()=>new Path2D()),tiles=new Map()
function footprint(layer,x,z,w,d){
  all[layer].rect(x,z,w,d)
  for(let i=Math.floor(x/128);i<=Math.floor((x+w)/128);i++){
    for(let j=Math.floor(z/128);j<=Math.floor((z+d)/128);j++){
      const id=i*64+j
      if(!tiles.has(id))tiles.set(id,colors.map(()=>new Path2D()))
      tiles.get(id)[layer].rect(x,z,w,d)
    }
  }
}
for(const b of walls)if(b.h>=1.6&&b.style!=='acoustic')footprint(2,b.x-b.w/2,b.z-b.d/2,b.w,b.d)
for(const r of streets){
  const layer=['bridge','express','flyover','slip'].includes(r.type)?3:['runway','airstrip'].includes(r.type)?1:r.type==='underpass'?4:0
  footprint(layer,r.x1-r.w/2,r.z1-r.w/2,r.x2-r.x1+r.w,r.z2-r.z1+r.w)
}
const strip=airport.runway
footprint(1,strip.x-strip.w/2,strip.z-strip.d/2,strip.w,strip.d)
function place(c,x,z,w,h,scale,angle=0,cy=h/2){
  c.save();c.translate(w/2,cy);if(angle)c.rotate(angle);c.scale(scale,scale);c.translate(-x,-z)
}
// Both the north-up map and moving radar use the same venue footprints.
// The navigation point stays on the pavement outside each door.
function campusPaving(c){
  c.fillStyle='#897e70'
  for(const [u,v,w,d] of promenades)c.fillRect(u-w/2,v-d/2,w,d)
  // The front court and canteen square connect to the wider paved paths.
  c.fillRect(8,635,32,44)
  c.fillRect(140,721,52,12)
}
function campusMap(c){
  const {x,z,r,straight}=track
  function disc(x,z,r){
    c.beginPath();c.arc(x,z,r,0,Math.PI*2);c.fill()
  }
  for(const [radius,color] of [[r,'#b35847'],[r-8,'#37735b']]){
    c.fillStyle=color;c.fillRect(x-straight/2,z-radius,straight,2*radius)
    for(const s of [-1,1])disc(x+s*straight/2,z,radius)
  }
  for(const {x,z,w,d,id} of techCourts){
    c.fillStyle=id==='basketball'?'#bd6856':id==='tennis'?'#378d89':'#4a7ba8'
    c.fillRect(x-w/2,z-d/2,w,d)
    c.fillStyle='#ceddd9'
    if(id==='volleyball')c.fillRect(x-.25,z-d/2,.5,d)
    else c.fillRect(x-w/2,z-.25,w,.5)
  }
  for(const {x,z,w,d,id} of techPlazas){
    if(id==='fountain'){c.fillStyle='#68cadd';c.beginPath();c.ellipse(x,z,w/2,d/2,0,0,Math.PI*2);c.fill()}
    if(id==='pool'){
      c.fillStyle='#2577b4';c.fillRect(x-w/2,z-d/2,w,d)
      c.fillStyle='#98d6e1'
      for(let j=1;j<8;j++)c.fillRect(x-w/2,z+d*(j/8-.5),w,.29)
    }
  }
  const pond=gardenPond
  c.fillStyle='#589a9c';c.fillRect(pond.x-pond.w/2,pond.z-pond.d/2,pond.w,pond.d)
  for(const {x,z,w,d,design} of [...techHalls,...techWings]){
    c.fillStyle=design==='dorm'?'#705456':design==='gallery'?'#586586':'#405673'
    c.fillRect(x-w/2,z-d/2,w,d)
  }
  c.fillStyle='#fde2a4'
  for(const {x,z,w,d,side,cross} of techHalls){
    if(cross)c.fillRect(x+cross*w/2-.68,z-1.65,1.36,3.3)
    else c.fillRect(x-1.65,z+side*d/2-.68,3.3,1.36)
  }
}
function ntuMap(c){
  for(const x of [336,432])for(const z of [394,491]){
    c.fillStyle='#4e7155';c.fillRect(x-35,z-16,70,32)
    c.fillStyle='#918977';c.fillRect(x-35,z-2,70,4);c.fillRect(x-2,z-16,4,32)
  }
  for(const hall of colleges){
    const {x,z,w,d,style,door}=hall
    c.fillStyle=style==='brick'?'#896159':style==='glass'?'#476e89':'#69707c'
    c.fillRect(x-w/2,z-d/2,w,d)
    c.fillStyle='#fde2a4'
    c.fillRect(door.x-1.65,z+hall.side*d/2-.68,3.3,1.36)
  }
  const {x,z,w,d}=athletics
  c.fillStyle='#417150';c.fillRect(x-w/2,z-d/2,w,d)
  c.fillStyle='#c6ddcb'
  c.fillRect(x-11.4,z-.2,22.8,.4)
  c.beginPath();c.arc(x,z,3.6,0,Math.PI*2);c.strokeStyle='#c6ddcb';c.lineWidth=.4;c.stroke()
  c.strokeStyle='#ae6048';c.lineWidth=3
  c.beginPath();c.arc(x,z-20,15,Math.PI,2*Math.PI);c.arc(x,z+20,15,0,Math.PI);c.closePath();c.stroke()
  for(const {x,z,w,d} of farmPlots){
    c.fillStyle='#496646';c.fillRect(x-w/2,z-d/2,w,d)
    c.fillStyle='#84a254'
    for(let i=-2;i<=2;i++)c.fillRect(x-w/2,z+d*(i-.25)/5,w,d/10)
  }
  for(const {x,z,w,d} of greenhouses){
    c.fillStyle='#729784';c.fillRect(x-w/2,z-d/2,w,d)
    c.fillStyle='#badaa9';c.fillRect(x-w/2,z-.38,w,.76)
  }
  c.fillStyle='#897e70'
  c.fillRect(104,591,176,2.4)
  c.fillStyle='#53818d'
  c.fillRect(101,589.5,159,1)
  c.fillRect(180,502,26,28)
}
function campusLinks(c){
  c.fillStyle='#897e70'
  for(const side of [bridgePaving.north,bridgePaving.south])
    for(const [l,t,r,b] of side)c.fillRect(l,t,r-l,b-t)
  for(const x of [-38,166])c.fillRect(x-3,824.5,6,27)
  c.fillStyle='#e0d5ac'
  for(const {x,z,across,road,walk} of Object.values(campusCrossings)){
    for(let i=0;i<6;i++){
      const start=(i/6-.5)*road,span=road/11
      if(across)c.fillRect(x-walk/2,z+start,walk,span)
      else c.fillRect(x+start,z-walk/2,span,walk)
    }
  }
  c.fillStyle='#a98a62';c.fillRect(68.2,572,7.6,104)
  c.fillStyle='#e0c692'
  for(const x of [68.2,75.25])c.fillRect(x,572,.55,104)
}
function backdrop(c,x,z,w,h,scale,angle=0,cy=h/2){
  c.fillStyle='#0a1626';c.fillRect(0,0,w,h)
  place(c,x,z,w,h,scale,angle,cy)
  c.fillStyle='#19293a';c.fillRect(bounds.minX,bounds.minZ,limit*2,limit*2)
  c.fillStyle='#26443f';c.fillRect(west,-limit,-576-west,limit-480);c.fillRect(576,528,limit-576,limit-528)
  for(const e of ledges)c.fillRect(e.x-e.reach/2,e.z-6,e.reach,12)
  c.fillRect(island.x-island.w/2,island.z-island.d/2,island.w,island.d)
  c.fillStyle='#364258';c.fillRect(275,-limit,limit-275,436)
  c.fillStyle='#4e4e3b';c.fillRect(post.west,post.north,post.east-post.west,post.south-post.north)
  c.fillStyle='#343448';c.fillRect(990,110,510,412)
  c.fillStyle='#314559';c.fillRect(west,350,110,620)
  c.fillStyle='#987d5a';c.fillRect(west,mouth-48,left-west,48)
  c.fillStyle='#21433f'
  c.fillRect(-86,299,76,27);c.fillRect(288,348,192,180)
  c.fillRect(-96,352,384,256);c.fillRect(-96,624,384,216);c.fillRect(-96,-960,288,288)
  c.fillStyle='#30304c';c.fillRect(394,210,76,60)
  c.fillStyle='#478661';c.fillRect(232,1280.5,92,59)
  c.fillStyle='#9dd5b0';c.fillRect(277.4,1286,1.2,49)
  c.fillStyle='#205686'
  for(const b of water)c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
  const reach=Math.hypot(w/2,cy)/scale,rx=angle?reach:w/scale/2,rz=angle?reach:cy/scale
  const paths=[]
  if(rx>=190)paths.push(all)
  else for(let i=Math.floor((x-rx)/128);i<=Math.floor((x+rx)/128);i++){
    for(let j=Math.floor((z-rz)/128);j<=Math.floor((z+rz)/128);j++){
      const part=tiles.get(i*64+j)
      if(part)paths.push(part)
    }
  }
  const nearTech=x+rx>=-96&&x-rx<=288&&z+rz>=624&&z-rz<=840
  for(let i=0;i<colors.length;i++){
    // Paint plaza paving below the walls of kiosks and gatehouses.
    if(i===2&&nearTech)campusPaving(c)
    c.fillStyle=colors[i]
    for(const part of paths)c.fill(part[i])
  }
  c.fillStyle='#d4ad70'
  const rail=Math.max(.32,1.45/scale)
  for(const [u,v,a,b] of fenceLines)c.fillRect(u-rail/2,v-rail/2,a-u+rail,b-v+rail)
  c.fillStyle='#64ffbb'
  for(const p of airportGates)c.fillRect(p.x-7,p.z-rail,14,rail*2)
  c.fillStyle='#293748'
  for(let v=174;v<354;v+=12)c.fillRect(1193,v,14,7)
  if(x+rx>980||z-rz< -1110){
    c.strokeStyle='#555f70';c.lineWidth=10
    for(const road of scenic){
      c.beginPath();c.moveTo(road[0].x,road[0].z)
      for(const p of road)c.lineTo(p.x,p.z)
      c.stroke()
    }
  }
  if(nearTech)campusMap(c)
  if(x+rx>=-96&&x-rx<=480&&z+rz>=299&&z-rz<=615)ntuMap(c)
  if(x+rx>=lake.x0&&x-rx<=lake.x1&&z+rz>=lake.z0&&z-rz<=lake.z1)lakeMap(c)
  if(x+rx>=-41&&x-rx<=169&&z+rz>=535&&z-rz<=852)campusLinks(c)
  c.fillStyle='#43556a';c.beginPath();c.moveTo(-100,568);c.lineTo(-92,560);c.lineTo(-32,620);c.lineTo(-40,628);c.fill()
  c.fillStyle='#699050'
  for(const k of palmPositions)for(const s of [-1,1])c.fillRect(k-1.4,514.6+s*9,2.8,2.8)
  c.fillStyle='#48b8ba'
  for(const z of [210,268])c.fillRect(394,z,76,2)
  for(const x of [394,468])for(const z of [212,250])c.fillRect(x,z,2,18)
  for(const z of [-754,-731,-708])c.fillRect(6,z,162,2)
  if(c.ellipse){
    c.beginPath();c.ellipse(54,-864,119,75,0,0,Math.PI*2)
    c.strokeStyle='#67d3cc';c.lineWidth=2;c.stroke()
  }
  c.restore()
}
let cached
function baseMap(c,x,z,w,h,scale,large){
  if(!large||!c.drawImage)return backdrop(c,x,z,w,h,scale)
  if(!cached||cached.x!==x||cached.z!==z||cached.scale!==scale||cached.w!==w||cached.h!==h){
    const image=cached?.image??document.createElement('canvas')
    if(image.width!==w)image.width=w
    if(image.height!==h)image.height=h
    backdrop(image.getContext('2d'),x,z,w,h,scale)
    cached={image,x,z,scale,w,h}
  }
  c.drawImage(cached.image,0,0)
}

const radars=new WeakMap()
export function prepareRadar(canvas){
  if(!canvas?.getContext)return
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  if(ctx?.drawImage)radarBase(ctx,canvas,12,-8,w,h,4.7,0,h*.64,performance.now())
}
function radarBase(c,canvas,x,z,w,h,scale,angle,cy,now){
  if(!c.drawImage||!globalThis.document?.createElement)return backdrop(c,x,z,w,h,scale,angle,cy)
  // The driver is below centre. Cover the farthest rotated corner plus a
  // pan margin, even during a rapid change of zoom. Supersample fine edges.
  const reach=Math.hypot(w/2,Math.max(cy,h-cy))
  let tile=radars.get(canvas)
  if(!tile){
    const image=document.createElement('canvas')
    if(!image.getContext)return backdrop(c,x,z,w,h,scale,angle,cy)
    tile={image,scale:0}
    radars.set(canvas,tile)
  }
  const half=Math.ceil((reach+116)*1.5)
  const moved=Math.max(Math.abs(x-tile.x),Math.abs(z-tile.z))
  if(!tile.scale||half!==tile.half||(moved+reach/scale)*tile.density>=half-2||
    (Math.abs(scale/tile.scale-1)>.05&&now-tile.at>=120)){
    const image=tile.image
    if(image.width!==2*half||image.height!==2*half)image.width=image.height=2*half
    Object.assign(tile,{x,z,half,scale,density:scale*1.5,at:now})
    backdrop(image.getContext('2d'),x,z,2*half,2*half,tile.density)
  }
  const radius=reach+1,src=radius*tile.density/scale
  const sx=half+(x-tile.x)*tile.density,sz=half+(z-tile.z)*tile.density
  c.save()
  c.translate(w/2,cy)
  c.rotate(angle)
  c.drawImage(tile.image,sx-src,sz-src,2*src,2*src,-radius,-radius,2*radius,2*radius)
  c.restore()
}

const carMarker=(v,me,size)=>v.hp&&(v.owner===me.id||!v.owner&&vehicleStats[v.kind]?.performance&&!v.seats.some(Boolean)&&!v.roll&&Math.abs(v.speed)<=11&&size<=950)
import {mapPortals} from './portal-view.js'
export function drawMap(canvas,state,me,large,room,view){
  if(large)canvas.updateGuide?.()
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const riding=me.vehicle&&(view?.predictedCar?.id===me.vehicle?view.predictedCar:state.vehicles.get(me.vehicle)??state.craft.get(me.vehicle))
  const missile=!large&&riding&&riding.linkPilot===me.id&&riding.linkRocket&&state.projectiles?.get(riding.linkRocket)
  const center=missile||riding||view?.pos||me
  const target=missile?missile.yaw:riding?riding.yaw:view?.yaw??me.yaw
  const now=performance.now()
  const motion=large?null:(canvas.motion??=radarMotion())
  if(!large){
    canvas.bearing=target
    motion.frame(room,now)
  }
  const position=v=>large?v:v===riding||v.id===me.vehicle?riding??v:motion.at(v)
  const players=mapPlayers(me,room,state,position)
  const angle=large?0:canvas.bearing-Math.PI,cy=large?h/2:h*.64
  const boat=riding?.kind==='boat'||craftStats[riding?.kind]?.marine
  const altitude=craftStats[riding?.kind]&&!boat?clamp((riding.y-12)/160,0,2):0
  const reach=1+Math.min(1,Math.abs(riding?.speed||0)/65)*.48+(boat?.46:altitude)
  const {x,z,size}=large?room.atlas:{x:center.x,z:center.z,size:w/(me.vehicle?1.85/reach:4.7)}
  const turn=large||missile?null:nextTurn(room.nav,center,canvas.bearing)
  if(!large){
    const badge=globalThis.document?.getElementById('nextTurn')
    const message=missile?'導彈 · '+Math.ceil(missile.fuse)+' 秒':turnBanner(room.nav,turn)
    if(badge&&badge.textContent!==message)badge.textContent=message
  }
  const pixel=size/w,scale=1/pixel,layers=large?room.layers:{}
  const range=large?.56:.69,visible=a=>Math.abs(a.x-x)<size*range&&Math.abs(a.z-z)<size*range
  if(large)baseMap(c,x,z,w,h,scale,true)
  else radarBase(c,canvas,x,z,w,h,scale,angle,cy,now)
  place(c,x,z,w,h,scale,angle,cy)
  c.textAlign='center'
  const seconds=(view?.tick??room?.tick??0)/30
  mapPortals(c,state.craft.get(me.vehicle),seconds,pixel)
  function dot(a,color,r){c.beginPath();c.arc(a.x,a.z,r*pixel,0,2*Math.PI);c.fillStyle=color;c.fill()}
  if(riding?.ping?.until>seconds)for(const contact of riding.ping.contacts)dot(contact,'#63ffce',5)
  for(const v of state.craft.values())if(v.echo?.until>seconds&&v.id!==me.vehicle){
    c.strokeStyle='#ffad55';c.lineWidth=2*pixel
    c.beginPath();c.arc(v.echo.x,v.echo.z,43,0,2*Math.PI);c.stroke()
  }
  let fontSize
  function label(p,str,color,px=17,offset=0){
    if(fontSize!==px){
      c.font='bold '+px*pixel+'px "Microsoft JhengHei",sans-serif'
      fontSize=px
    }
    c.lineWidth=4*pixel;c.strokeStyle='#0a1626';c.lineJoin='round'
    c.save();c.translate(p.x,p.z);if(angle)c.rotate(-angle)
    c.strokeText(str,0,offset*pixel);c.fillStyle=color;c.fillText(str,0,offset*pixel);c.restore()
  }
  const boxes=large?[]:null,schoolLabels=large?[]:null
  function reserve(p,rx,{x,z}=p){
    if(boxes.some(q=>Math.abs(q.x-x)<(rx+q.rx)*pixel&&Math.abs(q.z-z)<24*pixel))return false
    boxes.push({x,z,rx})
    canvas.points.push(p)
    return true
  }
  if(large){
    canvas.points=[]
    // A crowded block keeps every entrance. Relocate just the badge,
    // preserve its real coordinate for clicks, search, and navigation.
    const indoor=layers.indoors!==false?entrances(me):[]
    for(const door of indoor){
      if(Math.max(Math.abs(door.x-x),Math.abs(door.z-z))>size*.5)continue
      const p={...door},rx=10
      let placed=false
      for(let ring=0;ring<=6&&!placed;ring++)for(let i=0;i<(ring?ring*6:1);i++){
        const theta=ring?i*Math.PI/(3*ring):0
        const caption={x:p.x+Math.cos(theta)*ring*26*pixel,z:p.z+Math.sin(theta)*ring*26*pixel,width:rx}
        if(!canvas.onlyDoors&&campusTarget(caption.x,caption.z)||Math.abs(caption.x-x)>size*.5-11*pixel||Math.abs(caption.z-z)>size*.5-11*pixel||
          gap(caption,me)<21*pixel||!reserve(p,rx,caption))continue
        p.caption=caption
        if(ring){
          c.beginPath();c.moveTo(p.x,p.z);c.lineTo(caption.x,caption.z)
          c.strokeStyle='#69e7bcc4';c.lineWidth=1.4*pixel;c.stroke()
          dot(p,p.color,3)
        }
        schoolLabels.push(p)
        placed=true;break
      }
      if(!placed){canvas.points.push(p);dot(p,p.color,4)}
    }
    for(const p of canvas.onlyDoors?[]:atlasPoints(state,me,room,size)){
      if(p.indoor||indoor.length&&p.icon==='◇'&&indoor.some(q=>q.name===p.name))continue
      if(!visible(p))continue
      const campus=(p.use==='臺科大校園'||p.use==='臺大校園')&&p.icon===p.name
      const px=p.tag?19:campus?15:21,rx=p.tag?p.icon.length*10:campus?p.name.length*7.5:12
      if(p.school||p.campaign){
        // Park the caption beside a busy gate, retaining the real pin.
        const edge=Math.max(0,w/2-rx-5)*pixel
        const side=p.id==='ntust'?1:-1
        for(const dy of [0,27,-27,54,-54,81,-81]){
          const caption={x:clamp(p.x,x-edge,x+edge),z:p.z+dy*side*pixel}
          if(Math.abs(caption.z-z)>(h/2-15)*pixel)continue
          if(Math.abs(caption.x-me.x)<(rx+14)*pixel&&Math.abs(caption.z-me.z)<28*pixel)continue
          if(!reserve(p,rx,caption))continue
          if(gap(p,caption)>2*pixel){
            c.beginPath();c.moveTo(p.x,p.z);c.lineTo(caption.x,caption.z)
            c.strokeStyle=p.color;c.lineWidth=1.5*pixel;c.stroke()
            dot(p,p.color,3)
          }
          p.caption=p.campaign?{...caption,width:rx}:caption
          schoolLabels.push(p)
          break
        }
        continue
      }
      if(!reserve(p,rx))continue
      label(p,p.icon,p.color,px,7)
      if(campus)p.caption={x:p.x,z:p.z,width:Math.min(rx,(c.measureText?.(p.icon)?.width||rx*2*pixel)/(2*pixel))}
    }
  }else{
    if(layers.places!==false)for(const p of radarSites)if(visible(p)){
      dot(p,'#11273e',4);dot(p,'#ffd385',2.5)
    }
    const shopRadius=Math.max(2.4,4*pixel)
    const shopReach=Math.hypot(w/2,cy)*pixel+shopRadius
    if(layers.shops!==false)for(const shop of state.shops.values()){
      if(Math.abs(shop.x-x)>shopReach||Math.abs(shop.z-z)>shopReach)continue
      c.fillStyle=!businessOpen(shop.id,room.tick/30)?'#747a90':shop.robber?'#ff466a':shop.type==='garage'?'#bb93ff':shop.type==='arms'?'#ff985f':'#4dfedb'
      const r=shopRadius
      c.fillRect(shop.x-r,shop.z-r,r*2,r*2)
    }
    if(layers.craft!==false){
      for(const v of state.craft.values())if(!v.summoned&&usableCraft(v,me)&&visible(v)){
        dot(position(v),v.owner===me.id?'#ffdf68':'#56d4ec',6);dot(position(v),'#0a172b',2.5)
      }
    }
    if(layers.cars!==false){
      const occupied=new Set()
      for(const v of state.vehicles.values()){
        if(v.summoned||!visible(v)||!carMarker(v,me,size))continue
        const cell=Math.floor(v.x*scale/19)+':'+Math.floor(v.z*scale/19)
        if(!v.owner&&occupied.has(cell))continue
        occupied.add(cell)
        label(position(v),'◆',v.owner===me.id?'#fff':'#ff71a9',v.owner?19:12,5)
      }
    }
    if(layers.goods!==false)for(const item of state.items.values())if(!item.site&&visible(item)&&size<640&&(!item.bound||item.bound===me.id))dot(item,'#ffda54',2.7)
  }
  const cells=new Set()
  if(!large||['hp','armor','helmet'].some(k=>layers[k])){
    visitPoints(x,z,size*range,q=>{
      if(q.indoor&&Math.abs((me.y??0)-q.y)>3||!visible(q)||large&&!layers[q.field]||state.supplyTimers?.has(q.id))return
      const id=Math.floor((q.x-x)*scale/20)*1024+Math.floor((q.z-z)*scale/20)
      if(cells.has(id))return
      cells.add(id)
      if(large&&!reserve({...q,use:"經過即可補給"},10))return
      if(large&&size<680)label(q,q.icon,q.color,18,6)
      else dot(q,q.color,large?3.2:3)
    })
  }
  if(missile){
    c.beginPath();c.moveTo(x,z)
    c.lineTo(x+Math.sin(target)*size,z+Math.cos(target)*size)
    c.strokeStyle='#ffe36d';c.lineWidth=2*pixel;c.stroke()
    dot(riding,'#68eaff',9)
  }else if(room.nav){
    const {path,pin}=room.nav
    c.strokeStyle=room.pin?'#62e7ff':'#ffbd52'
    c.lineWidth=4*pixel;c.lineJoin='round';c.beginPath();c.moveTo(large?me.x:x,large?me.z:z)
    for(let i=1;i<path.length;i++)c.lineTo(path[i].x,path[i].z)
    if(!large){
      const color=c.strokeStyle;c.strokeStyle='#0d1726';c.lineWidth=10*pixel;c.stroke()
      c.strokeStyle=color;c.lineWidth=6*pixel
    }
    c.stroke()
    if(room.nav.curb&&path.length>1){
      c.save();c.setLineDash([4*pixel,5*pixel]);c.lineWidth=2*pixel
      c.beginPath();c.moveTo(path.at(-1).x,path.at(-1).z);c.lineTo(pin.x,pin.z);c.stroke();c.restore()
    }
    dot(pin,c.strokeStyle,10);dot(pin,'#182641',4)
    if(turn&&turn.distance>9&&turn.distance+3<room.nav.distance){
      dot(turn.point,'#081420',14);label(turn.point,turn.arrow,'#ffde80',23,7)
    }
  }
  if(!large)for(const item of room.drops??[])if(visible(item)){
    dot(item,'#ffbc47',10);dot(item,'#392814',6)
    if(large&&size<480)label(item,dropTitle(item)+' '+remaining(item,room.tick)+' 秒','#ffd886',17,22)
  }
  if(large)for(const p of schoolLabels){
    if(p.indoor){dot(p.caption,'#082e30',11);label(p.caption,p.icon,p.color,18,6)}
    else label(p.caption,p.icon,p.color,19,7)
  }
  // Keep the actual destination at the hull even if we move the badge
  // away from a driver, passenger or another vehicle at the same pad.
  const badges=[center],vehicleBadges=[]
  for(const p of players)if(visible(p))badges.push(p)
  for(const pin of summonedPins(state,me,position)){
    if(!visible(pin))continue
    let badge=pin
    for(let n=0;n<36&&badges.some(q=>gap(q,badge)<36*pixel);n++){
      const a=2.4*n,r=(39+Math.floor(n/6)*14)*pixel
      badge={x:pin.x+Math.cos(a)*r,z:pin.z+Math.sin(a)*r}
      if(large){
        badge.x=clamp(badge.x,x-(w/2-17)*pixel,x+(w/2-17)*pixel)
        badge.z=clamp(badge.z,z-(h/2-17)*pixel,z+(h/2-17)*pixel)
      }
    }
    badges.push(badge);vehicleBadges.push(badge)
    if(badge!==pin){
      pin.caption={...badge,width:14}
      c.beginPath();c.moveTo(pin.x,pin.z);c.lineTo(badge.x,badge.z)
      c.strokeStyle='#ffcd54';c.lineWidth=2*pixel;c.stroke();dot(pin,'#ffcd54',4)
    }
    if(large)canvas.points.push(pin)
    dot(badge,'#071724',16);dot(badge,'#ffcd54',14);dot(badge,'#30220e',11)
    label(badge,pin.icon,'#ffe59b',pin.icon==='✈'?20:15,5)
  }
  const arrows=[],occupied=large?[me,...vehicleBadges]:null
  if(layers.people!==false)for(const p of players){
    const mate=me.team&&p.team===me.team
    if(mate&&p.pin){dot(p.pin,'#45ffcc',9);dot(p.pin,'#14242e',5)}
    const color=mate?'#41ffcf':'#ffffff'
    if(large){
      if(!visible(p))continue
      const ink=mate?'#3affcd':'#ff5576'
      // Fan out nearby badges at full zoom, retaining the precise location
      // at the end of the leader, even when several riders share a seat row.
      let badge=p
      for(let n=0;n<80&&occupied.some(q=>Math.abs(q.x-badge.x)<32*pixel&&Math.abs(q.z-badge.z)<34*pixel);n++){
        const a=n*2.4,r=35*Math.sqrt(1+n*.36)
        badge={x:clamp(p.x+Math.cos(a)*r*pixel,x-(w/2-17)*pixel,x+(w/2-17)*pixel),
          z:clamp(p.z+Math.sin(a)*r*pixel,z-(h/2-17)*pixel,z+(h/2-17)*pixel)}
      }
      occupied.push(badge)
      if(badge!==p){
        c.beginPath();c.moveTo(p.x,p.z);c.lineTo(badge.x,badge.z)
        c.strokeStyle=ink;c.lineWidth=2*pixel;c.stroke();dot(p,ink,4)
      }
      dot(badge,'#081521',16);dot(badge,ink,14);dot(badge,'#142132',10.5)
      if(p.number)label(badge,String(p.number),'#fff',14,5)
      else dot(badge,ink,6)
    }else if(p.hp>0){
      // The radar follows the camera or predicted vehicle, with more room ahead than behind.
      const pos=riding&&p.vehicle===me.vehicle?riding:p
      const offset=headingUp(pos,center,canvas.bearing)
      const edge=radarEdge(offset.x*scale,offset.y*scale,w,h,cy)
      if(edge){arrows.push({...edge,color});continue}
      dot(pos,'#081420',14);dot(pos,color,11.5);dot(pos,'#182641',6)
    }
  }
  if(me.echo>seconds&&(!large||me.abyss)){
    const q=echoPath(Math.max(0,1-(me.echo-seconds)/9),me.southEcho)
    const offset=!large&&headingUp(q,center,canvas.bearing)
    const edge=offset&&radarEdge(offset.x*scale,offset.y*scale,w,h,cy)
    if(edge)arrows.push({...edge,color:'#ff445b'})
    else{
      dot(q,'#200d24',10);dot(q,'#ff445b',7)
      c.beginPath();c.arc(q.x,q.z,(9+12*(seconds%1))*pixel,0,2*Math.PI)
      c.strokeStyle='#ff8998';c.lineWidth=2*pixel;c.stroke()
    }
  }
  if(large){
    dot(me,'#0c1829',17)
    if(me.number)label(me,'#'+me.number,'#ffda54',16,-18)
  }
  c.translate(large?me.x:x,large?me.z:z);c.rotate(large?-me.yaw:-canvas.bearing);c.scale(pixel,pixel)
  c.fillStyle='#ffda54';c.strokeStyle='#231e16';c.lineWidth=2
  c.beginPath();c.moveTo(0,14);c.lineTo(9,-9);c.lineTo(0,-6);c.lineTo(-9,-9);c.closePath();c.fill();c.stroke();c.restore()
  c.save();c.textAlign='center';c.fillStyle='#fff';c.font='bold 19px sans-serif'
  // A local radar usually cannot see the gates. Keep the campus name
  // upright and legible even when the player rotates or crosses the bridge.
  if(layers.places!==false&&(!large||size<950)){
    const {tag}=regionAt(x,z),short=shortNames[tag]
    if(short&&(!large||!schoolLabels.some(p=>(p.id??'ntu')===tag))){
      const str=large?schools[tag]:short,bw=str.length*19+16
      c.fillStyle='#071424e6';c.fillRect(8,8,bw,32)
      c.fillStyle='#baffdc';c.fillText(str,8+bw/2,31)
      c.fillStyle='#fff'
    }
  }
  if(large){
    c.fillText('N',w-25,27)
    const metres=[500,250,100,50,25,10,5].find(m=>m*scale<=176)??5
    const bar=metres*scale
    c.fillStyle='#071424e6';c.fillRect(10,h-56,bar+26,46)
    c.fillStyle='#baffdc';c.fillText(metres+' m',23+bar/2,h-33)
    c.fillRect(23,h-23,bar,3)
    for(const u of [23,21+bar])c.fillRect(u,h-28,2,8)
  }
  else {
    const dx=Math.sin(angle),dy=-Math.cos(angle),r=Math.min((w/2-20)/(Math.abs(dx)||1e-6),((dy>0?h-cy:cy)-20)/(Math.abs(dy)||1e-6))
    const nx=w/2+r*dx,ny=cy+r*dy
    for(const arrow of arrows){
      c.save()
      c.translate(arrow.x,arrow.y)
      c.rotate(arrow.angle)
      if(Math.hypot(nx-arrow.x,ny-arrow.y)<32)c.translate(-34,0)
      c.beginPath();c.moveTo(12,0);c.lineTo(-10,11);c.lineTo(-5,0);c.lineTo(-10,-11);c.closePath()
      c.strokeStyle='#081420';c.lineWidth=5;c.lineJoin='round';c.stroke()
      c.fillStyle=arrow.color;c.fill();c.restore()
    }
    c.translate(nx,ny);c.beginPath();c.arc(0,0,15,0,Math.PI*2)
    c.fillStyle='#071424ee';c.fill();c.fillStyle='#fff';c.fillText('N',0,7)
  }
  c.restore()
}
