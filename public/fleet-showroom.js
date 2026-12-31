import {craftInfo} from './fleet-craft-physics.js'
import * as T from 'three'
import {fleetSpecs, fleetPrices, craftSpecs, marine} from './rules.js'
import {makeCar} from './cars.js'
import {chassis} from './driving.js'

const aisles={
  '性能跑車':'apex viper nova gt sport rally',
  '賽車':'gt1 f1 dragster',
  '市區與越野':'sedan taxi patrol suv buggy military mammoth fang',
  '機車':'bike superbike naked dirtbike cruiser motogp',
  '機庫':'heli jet stealth b2 gunship bizjet tandem vtol mirage',
  '特殊載具':'mech railtank spider skyfort ufo2 ufo hoverbike skycar jetpack maglev hovercar amphibian hive tractor lumen invert',
  '碼頭':'boat jetski yacht catamaran sub frigate seawolf storm',
  '重型車':'tank armored apc semi bus firetruck ambulance excavator salvo falcon'
}
const summary={
  apex:'中置雙座，四輪驅動與中高速增壓',viper:'賽道煞車與固定大尾翼',nova:'電動四驅，單速直接傳動',
  gt:'長軸距雙門巡航',sport:'短車頭與靈巧後驅',rally:'碎石越野四驅與高車身',sedan:'四座市區通勤',
  taxi:'靠邊按 E 接送乘客',bike:'無段變速，適合穿梭小巷',suv:'高坐姿與越野四驅',patrol:'警示燈與巡邏勤務',
  boat:'雙座水面滑行',jet:'跑道加速起飛',heli:'雙座懸停，垂直起降',ufo:'單人懸停，近距離脈衝機槍，無自動鎖定',hoverbike:'滾輪切換機槍與追蹤導彈，左鍵發射'
}
const price=n=>'＄'+n.toLocaleString('en-US')
export function showroom(me,act,dialog,panel){
  const categories=Object.keys(aisles)
  dialog('夜線車行',`<section id="garage">
    <header><select aria-label="展示區">${categories.map(k=>'<option>'+k+'</option>').join('')}</select>
    <span>持有 ${me.garage.length} / ${Object.values(fleetSpecs).filter(s=>!s.facility).length}　<b>${price(me.money)}</b></span></header>
    <nav aria-label="車款"></nav>
    <article><div class="turntable"><canvas aria-label="拖曳旋轉載具"></canvas><small>拖曳旋轉</small></div>
    <div class="vehicle-info"></div><div class="offers"></div></article>
    <p>試駕每兩分鐘限一次。換車前請先停車、全員離座。按 J 查看車庫與定位，訪客收藏僅限本局。</p></section>`)
  const el=q=>panel.querySelector('#garage '+q)
  const select=el('select'),nav=el('nav'),canvas=el('canvas'),offers=el('.offers')
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.04,120)
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
  const key=new T.DirectionalLight(0xffedce,2.8),rim=new T.DirectionalLight(0x9fc4ff,2.2)
  key.position.set(-4,6,4);rim.position.set(3,3,-3)
  scene.add(key,rim,new T.HemisphereLight(0xe1f3ff,0x918fa1,1.84))
  let model,v,aim,radius,frame,drag,yaw,prev=0,still=0
  function drop(){
    if(!model)return
    scene.remove(model)
    model.userData.dispose?.()
    model=null
  }
  function rotate(t){
    if(!panel.open||!canvas.isConnected)return
    frame=requestAnimationFrame(rotate)
    const dt=Math.min(.1,(t-prev)*.001)
    if(dt<.031&&drag==null)return
    prev=t
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!h||!w)return
    if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.updateProjectionMatrix()
    if(drag==null&&t>still)yaw+=dt*.28
    const r=radius*Math.max(1,1.54/camera.aspect)
    camera.position.set(aim.x+r*Math.sin(yaw),aim.y+r*.235,aim.z+r*Math.cos(yaw))
    camera.lookAt(aim)
    renderer.render(scene,camera)
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.clientX}
  canvas.onpointermove=e=>{if(drag!=null){yaw+=(drag-e.clientX)*.012;drag=e.clientX}}
  canvas.onlostpointercapture=()=>{drag=null;still=performance.now()+2600}
  function display(k){
    drop()
    const s=fleetSpecs[k],c=chassis[k],owned=me.garage.includes(k),cost=fleetPrices[k]
    for(const a of nav.children)a.setAttribute('aria-pressed',a.value===k)
    model=makeCar(k,0)
    v={kind:k,x:0,y:0,z:0,hp:s.hp,yaw:0,speed:0,steer:0,spin:0,seats:[],grounded:true,
      style:me.styles?.[k]||0,kit:me.kits?.[k]||0,mode:+(k==='skycar'),deploy:+(k==='skycar')}
    if(v.kit&16){
      v.y=v.spring=-.025
      model.position.y=v.y
    }
    model.userData.update(v,0,.016,4)
    scene.add(model)
    const box=new T.Box3()
    model.updateMatrixWorld()
    model.traverseVisible(o=>{
      if(!o.isMesh||!o.geometry.drawRange.count)return
      if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
    })
    aim=box.getCenter(new T.Vector3())
    const dims=box.getSize(new T.Vector3())
    radius=Math.max(Math.hypot(dims.x,dims.z)*1.23,dims.y*2.15)
    yaw=.76;still=performance.now()+860
    const seats=['sedan','taxi','patrol','suv'].includes(k)?4:s.seats
    const site=marine(k)?'碼頭':craftSpecs[k]?'召喚站':s.d>5.95?'大型車位':'門市車位'
    el('.vehicle-info').innerHTML=`<h3>${s.name}　<small>${site}</small></h3>
      <p>${me.favorites?.includes(k)?'★ 最愛　':''}${s.ability??summary[k]}</p>
      <div><b>${Math.round(s.speed*3.6)}</b> km/h　<b>${seats}</b> ${k==='bus'?'人（含 3 站位）':'座'}　<b>${s.hp}</b> 耐久　${c?.label??''}</div>
      <small>${c?'加速 '+s.accel+' · 煞車 '+s.brake+' m/s² · 轉向 '+s.turn+' rad/s':craftInfo(k)}</small>`
    offers.replaceChildren()
    function offer(text,op,disabled=false){
      const b=document.createElement('button')
      b.disabled=disabled;b.textContent=text;b.onclick=()=>{act(op,k);panel.close()};offers.append(b)
    }
    if(owned)offer('免費取車','deliver')
    else{
      offer('試駕 90 秒','trial')
      offer((cost>me.money?'餘額不足　':'購買　')+price(cost),'order',cost>me.money)
    }
  }
  select.onchange=()=>{
    nav.replaceChildren()
    const kinds=aisles[select.value].split(' ')
    for(const k of kinds){
      const b=document.createElement('button')
      b.value=k;b.textContent=fleetSpecs[k].name+(me.garage.includes(k)?'　✓':'')
      b.onclick=()=>display(k);nav.append(b)
    }
    nav.scrollTop=0;display(kinds[0])
  }
  panel.addEventListener('close',()=>{
    cancelAnimationFrame(frame)
    drop();renderer.dispose();renderer.forceContextLoss()
  },{once:true})
  select.onchange()
  frame=requestAnimationFrame(rotate)
}
