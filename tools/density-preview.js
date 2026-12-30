// Local-only visual checks. Render the actual game sector and city modules,
// without any server hooks, save data, QA routes or runtime flags
// in the public release. Run from the project root with Node.
import {createServer} from 'node:http'
import {build} from 'esbuild'
import {districts,stationWalks} from './scene-routes.js'
import {relative} from 'node:path'
import {execFileSync} from 'node:child_process'
const compare=process.env.SCENE_COMPARE==='1'
const stills=process.env.SCENE_STILLS==='1'
const worldTour=process.env.SCENE_WORLD==='1'
const pvp=process.env.SCENE_PVP==='1'
const shots=pvp?[
  ['母艦外環',[463,42,-871],[435,32,-863],0,{vehicle:'hive',y:28}],
  ['原力砲',[470,23,-851],[435,23,-850],0,{vehicle:'hive',y:28,beam:true}],
  ['80° 火箭',[454,9,-857],[435,7,-863],1,{vehicle:'salvo'}],
  ['坦克主砲',[455,6,-855],[435,2,-857],1,{vehicle:'tank'}],
  ['武裝直升機',[446,21,-853],[435,19,-863],1,{vehicle:'gunship',y:17}],
  ['武裝跑車',[440,1.7,-858],[435,1,-863],1,{vehicle:'fang'}],
  ['幻影戰機',[446,54,-853],[435,51,-863],1,{vehicle:'mirage',y:50}],
  ['戰鬥機',[449,54,-851],[435,51,-863],1,{vehicle:'jet',y:50}],
  ['直升機旋翼',[441,19,-857],[435,18,-863],1,{vehicle:'heli',y:17}],
  ['怪獸卡車俯射',[440,4,-858],[435,2.5,-863],1,{vehicle:'mammoth',depressed:true}],
  ['護衛艦艦尾',[-1060,10,578],[-1081,3,590],1,{vehicle:'frigate',x:-1081,z:604,aft:true,depressed:true}],
  ['UFO 脈衝',[442,18,-858],[435,17,-863],0,{vehicle:'ufo',y:16}],
]:worldTour?[
  ['松山西門',[256,3,-661],[261,3,-688]],
  ['松山東門',[967,5,-654],[949,3,-692]],
  ['松山圍界',[1040,67,-620],[1070,0,-780]],
  ['機場外環',[241,3.8,-829],[259,2,-875]],
  ['軍港',[ -1159,26,558],[-1081,6,604]],
  ['空軍基地',[870,32,-1320],[850,4,-1220]],
  ['東環高架',[1158,39,77],[1210,4,-10]],
  ['隧道北口',[1200,-1,135],[1200,-6,192]],
  ['東環隧道',[1200,-5,184],[1200,-5,272]],
  ['南港重工',[1350,37,315],[1260,7,220]],
  ['北投湯屋',[-813,54,-1146],[-758,27,-1173]],
  ['象山彎道',[1257,163,696],[1200,31,705]],
  ['北投山城',[-832,55,-1092],[-891,41,-1040]],
  ['象山雲海',[1375,106,1290],[1230,74,1190]],
  ['白塔島',[-1304,23,764],[-1392,14,850]],
  ['南岸沙灘',[-790,6,1154],[-835,3,1137]],
  ['西門町',[-687,3,-91],[-650,9,-90],0],
  ['信義商圈',[575,9,-76],[575,17,-117],0],
  ['臺大總圖',[165,18,516],[222,12,511]],
  ['臺科大',[96,150,573],[96,0,724]],
  ['松山場內',[864,20,-785],[967,9,-721]],
  ['河口',[-430,140,1270],[-144,0,1110]],
  ['東航廈',[1071,16,-773],[1147,8,-855]],
  ['台北101',[555,49,-67],[528,67,-131],0],
  ['軍港夜景',[-1128,13,710],[-1106,13,596],0],
  ['信義天際線',[703,119,-7],[522,102,-122],0],
  ['南郊運動公園',[210,31,1266],[277,2,1310]]
]:[
  ['臺大正門',[-94,2.1,516],[-54,4.1,516]],
  ['臺大總圖',[165,2.4,516],[222,12,511]],
  ['臺科大正門',[24,2,613],[24,6,638]],
  ['臺科大圖書館',[86,2,682],[86,7,665]],
  ['門口看椰林',[-68,1.74,516],[81,14,516]],
  ['傅鐘看椰林',[30,1.74,526.5],[126,10,516]],
  ['總圖看椰林',[202,3.61,516],[35,10,516]],
  ['臺大東區',[378,113,505],[379,0,416]],
  ['臺大院館',[84,11,510],[30,4,493]],
  ['臺大俯瞰',[85,170,601],[85,0,488]],
  ['臺科大俯瞰',[96,177,573],[96,0,724]],
  ['醉月湖',[50,1.81,420],[50,2.7,399]],
  ['湖區俯瞰',[52,43,429],[49,0,383]],
  ['臺大運動場',[-20,9,416],[-55,1,387]],
  ['公館斜路',[-94,3,566],[-48,2,612]],
  ['農場綠帶',[112,6,610],[184,3,581]],
  ['精誠水池',[36.4,2.1,649],[23,2.6,662]],
  ['臺科大行政樓',[25,2.2,670],[24,6.9,678]],
  ['工程一館院落',[94,6,771],[94,5,737]],
  ['浩揚實驗大樓',[-11,4,772],[-20,13,810]],
  ['教學區俯瞰',[5,106,797],[24,0,713]],
  ['東側後門',[166,1.85,818],[166,3,829]],
  ['泳池全長',[265,3.3,793],[224,1.7,793]],
  ['司令台看跑道',[187,3.4,675],[187,1,641]],
  ['椰林開車',null,null,1,{mode:1,route:[-91,516,Math.PI/2],speed:20,ticks:390}],
  ['椰林回程',null,null,1,{mode:1,route:[175,516,-Math.PI/2],speed:20,ticks:377}],
  ['椰林散步',null,null,1,{mode:0,route:[-61,504,Math.PI/2],ticks:690}],
  ['公館駕駛',null,null,1,{mode:1,route:[-96,564,Math.PI/4],speed:12,ticks:209}],
  ['東門步行',null,null,1,{mode:0,route:[166,817,0],ticks:215}],
  ['東門回程',null,null,1,{mode:0,route:[166,850,Math.PI],ticks:215}],
  ['場館步行',null,null,1,{mode:0,route:[239,676,0],ticks:390}],
  ['場館飛行',null,null,1,{mode:2,route:[187,84,574,0],ticks:266}],
  ['臺大飛越',null,null,1,{mode:2,route:[-83,86,516,Math.PI/2],ticks:387}],
  ['校門',[25,2,613],[24,6,638]],
  ['噴水池',[30,2.1,639],[17,4.8,658]],
  ['國際大樓',[-15,8,608],[-53,19,653]],
  ['研究大樓',[78,7,599],[116,12,649]],
  ['運動場',[188,75,748],[191,1,675]],
  ['學餐',[177,2.2,725],[161,3,735]],
  ['泳池',[252,17,806],[216,6,771]],
  ['宿舍',[53,5,777],[74,5,812]],
  ['椰林大道',[10,2,516],[104,4,516]],
  ['西門',[-687,3,-91],[-650,9,-90],0],
  ['紅樓',[-602,3,54],[-603,5,29],0],
  ['空橋',[575,2,-76],[575,7,-117],0],
  ['北平東路',[115,2.2,-479],[153,4,-500]],
  ['南港',[561,16,260],[600,7,230],0],
  ['樂園',[66,9,-788],[53,6,-835],0],
  ['木馬',[68,3,-842],[83,5,-853],0],
  ['全景',[100,154,564],[96,0,734]],
  ['單車',[-58,1.8,681],[-62,1,674]],
  ['電資館',[-28,4,778],[-56,7,803]],
  ['研揚',[223,5,619],[253,19,658]],
  ['總圖',[165,3,508],[208,7,516]],
  ['鬆餅',[143,1.9,730],[151,2,724]],
  ['三餐',[-54,2,737],[-52,2.6,747],0],
  ['郵局',[179,1.8,724.5],[181,2.3,734]],
  ['後門',[-38,1.85,818],[-38,3,829]],
  ['單車站',[-7,2,636.5],[-1,1,635]],
  ['球網',[204,1.65,708],[201,2,721]],
  ['信義廣場',[425,2,-193],[413,6,-209],0],
  ['西門攤車',[-601,2,49],[-608,2,57],0],
  ['北平街角',[166,2,-492],[158,2,-501]],
  ['資料中心',[657,2.1,241],[655,2.3,232],0],
  ['入園',[-11,2,-670],[-12,4,-688],0],
  ['樂園噴泉',[66,2,-802],[50,2,-811],0],
  ['警衛亭',[16,1.7,629.4],[15.2,1.9,634]],
  ['水道',[237.4,1.75,788],[225,1,788]],
  ...stationWalks.map(w=>[w.name,null,null,1,{mode:0,route:[w.x,w.z,w.dx*Math.PI/2],walk:w}]),
  ['地下道南行',null,null,1,{mode:1,route:[96,-570,0],speed:24,ticks:225}],
  ['地下道北行',null,null,1,{mode:1,route:[96,-390,Math.PI],speed:24,ticks:225}],
  ['地下道上層',null,null,1,{mode:1,route:[80,-480,Math.PI/2]}],
  ['信義斑馬線',null,null,1,{mode:1,route:[576,-65,Math.PI]}],
  ['球場低飛',null,null,1,{mode:2,route:[190,58,566,0]}],
  ['球場高飛',null,null,1,{mode:2,route:[190,110,499,0]}],
  ['天橋往台科',null,null,1,{mode:0,route:[72,572,0],ticks:695}],
  ['天橋往臺大',null,null,1,{mode:0,route:[72,676,Math.PI],ticks:695}],
  ['天橋下方',null,null,1,{mode:0,route:[48,624,Math.PI/2],ticks:322}],
  ...[['二館到一館','guest','guest1'],['二館到郵局','guest','post'],['司令台到二館','rostrum','guest'],
      ['一館到二館','guest1','guest'],['郵局到二館','post','guest'],['二館到司令台','guest','rostrum']]
    .map(([name,from,to])=>[name,null,null,1,{mode:0,guide:[from,to]}]),
  ...districts.flatMap(([area,...routes],district)=>routes.map((route,mode)=>
    [area+['步行','駕駛','飛行'][mode],null,null,[2,3,6].includes(district)?0:1,{mode,route}]))
]
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>台北夜線 · 街景檢查</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#0e1721;color:#ebf0f1;font:15px system-ui}
nav{display:flex;flex-wrap:wrap;gap:3px;padding:6px;max-height:27vh;overflow:auto}button{font:13px system-ui;background:#223448;color:white;padding:4px 7px;border:none;border-radius:4px;cursor:pointer}button:hover{background:#34606c}
button[aria-pressed=true]{background:#aa4725}canvas{display:block;margin:auto;width:100%;height:auto;max-width:100%}div{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;margin:4px;font-size:13px}output{display:block;text-align:center;font-size:12px;line-height:18px;min-height:18px;padding:0 8px 6px;overflow-wrap:anywhere}
@media(max-width:720px){nav{max-height:23vh}output{min-height:36px}button{padding:4px 5px}div{gap:4px}}</style>
<nav>${shots.map(([label])=>'<button>'+label+'</button>').join('')}</nav><div>${compare?'<span>新版場景</span> <a style="color:#87dcfe" href="/before">查看舊版</a> ':''}<input type="range" aria-label="沿路移動" min="0" max="100" value="0" hidden style="width:74px;vertical-align:middle"> <button>日夜切換</button> <button>播放動態</button></div>
<output>載入本機場景…</output><canvas></canvas><script type="module" src="/scene.js"></script></html>`
const source=`
import * as T from 'three'
import {buildCity} from './public/city.js'
import {followCamera,cameraAnchor} from './public/camera.js'
import {movePlayer} from './public/locomotion.js'
import {district} from './public/map.js'
import {navigate} from './public/navigation.js'
import {techPOIs} from './public/tech-campus.js'
import {makeCar} from './public/cars.js'
${pvp?`import {gunPose,stations} from './public/gunnery.js'
import {projectileModel} from './public/weapon-model.js'
import {sizeProjectile,projectileTrails,forceLayers} from './public/projectile-trails.js'`:''}
import {person} from './public/people.js'
import {roadSweep,roadSample} from './public/road-step.js'
import {roadSpecs,craftSpecs} from './public/rules.js'
import {blockedByWall} from './public/driving.js'
import {createSectors} from './public/world-sectors.js'
const buttons=[...document.querySelectorAll('button')],status=document.querySelector('output')
const shots=${JSON.stringify(shots)}
try{
  const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.035,330)
  const city=buildCity(scene,renderer),sectors=createSectors(scene)
  scene.add(sectors.boards)
  const [entry,time,at]=location.hash.slice(1).split(','),toggle=document.querySelector('a')
  let index=Math.max(0,shots.findIndex(s=>s[0]===decodeURIComponent(entry))),night=time==='night',token=0,playing=false
  const empty=new Map(),actors=new Map(),progress=document.querySelector('input')
  progress.value=Number(at)||0
  function sample({mode,route,walk,speed,ticks,guide}){
    // Use the current game planner and movement, never a prerecorded spline.
    let room,initial
    if(guide){
      const [from,pin]=guide.map(id=>techPOIs.find(p=>p.id===id))
      room={pin,tick:0}
      route=[from.x,from.z,0]
      ticks=4400
    }
    const kind=['walker','sport','heli'][mode],flying=mode===2
    const [x,y,z,yaw]=flying?route:[route[0],0,route[1],route[2]]
    const step={id:'c1',x,y,z,yaw,hp:(roadSpecs[kind]??craftSpecs[kind])?.hp??100,kind,speed:speed??[0,8,16][mode],lateral:0,pitch:0,bank:0,
      seats:['p1'],gear:0,rpm:1,spin:0,steer:0,deploy:0,vy:0,stamina:100,weapon:0}
    const me={...step,hp:100,id:'p1',vehicle:mode?step.id:null,seat:0,action:'idle',age:1}
    const view={yaw,pitch:flying?-.55:mode?-.13:-.09,pos:me}
    const vx=Math.sin(yaw),vz=Math.cos(yaw),frames=[{...step}]
    const cars=new Map(),craft=new Map(),follow=followCamera(camera)
    const total=walk?walk.steps+walk.rest:ticks??[35,120,150][mode]
    for(let i=0;i<total;i++){
      if(!mode){
        let input=walk?(i<walk.steps?{x:walk.dx}:{}):{x:vx,z:vz}
        if(room){
          if(Math.hypot(room.pin.x-step.x,room.pin.z-step.z)<.15)break
          room.tick=i
          navigate(room,step,{craft})
          initial??=room.nav.distance
          if(room.nav.unreachable)break
          input={x:room.nav.next.x-step.x,z:room.nav.next.z-step.z}
          step.yaw=Math.atan2(input.x,input.z)
          if(!i)frames[0].yaw=step.yaw
        }
        movePlayer(step,input,1/30,[],[])
      }
      else if(flying){step.x+=vx*step.speed/30;step.z+=vz*step.speed/30}
      else{
        const old=frames.at(-1),sweep=roadSweep(step,old,1/30)
        for(let j=0;j<sweep.steps;j++){
          const safe=roadSample(step,old,sweep,j,1/30,{x:vx*step.speed,z:vz*step.speed})
          if(blockedByWall(step,roadSpecs[kind],safe)){Object.assign(step,safe);break}
        }
      }
      frames.push({...step})
    }
    if(!actors.has(kind)){
      const mesh=mode?makeCar(kind,2):person(me)
      actors.set(kind,mesh);scene.add(mesh)
    }
    const mesh=actors.get(kind)
    mesh.visible=true
    return (fraction,t)=>{
      const pose=frames[Math.round((frames.length-1)*fraction)]
      if(room)view.yaw=pose.yaw
      if(mode)(flying?craft:cars).set(step.id,pose)
      else Object.assign(me,pose,{id:'p1',action:pose.speed?'walk':'idle'})
      mesh.position.copy(pose);mesh.rotation.y=room?pose.yaw:yaw
      mesh.userData.update?.(mode?pose:me,t,1/30,0,-1,t)
      const rig=follow(cameraAnchor(cars,me,view,craft,t),me,view,cars,1/30,craft)
      mesh.visible=!rig.hideSelf||!!mode
      camera.fov=rig.fov;camera.updateProjectionMatrix()
      if(!mode){
        const xyz=[pose.x,pose.y,pose.z].map(v=>v.toFixed(3)).join(', ')
        progress.setAttribute('aria-valuetext',district(pose.x,pose.z)+' ('+xyz+')'+(room?' · 規劃 '+initial+' m · 距目的地 '+Math.hypot(room.pin.x-pose.x,room.pin.z-pose.z).toFixed(2)+' m':''))
      }
      return mode?pose:null
    }
  }
  // Local-only armament inspection. Fraction scrubs a six-second sequence.
  ${pvp?`function inspect({vehicle:kind,x=435,y=0,z=-863,beam,aft,depressed},eye,aim){
    const group=new T.Group(),m=makeCar(kind),gun=stations[kind].gun
    const v={kind,x,y,z,hp:100,yaw:0,rpm:1,coax:!!beam,seats:['p'],extension:1,
      turret:aft?Math.PI:0,elevation:depressed?stations[kind].low:beam?-.41:kind==='salvo'?stations.salvo.high:0,grounded:!y,speed:0,steer:0}
    group.add(m)
    m.position.copy(v)
    camera.position.set(...eye);camera.lookAt(...aim)
    const {dir,muzzle}=gunPose(v),start=new T.Vector3().copy(muzzle),axis=new T.Vector3().copy(dir)
    let update=()=>{}
    if(beam){
      const distance=start.y/-dir.y
      const layers=forceLayers.map(([scale,life],index)=>{
        const geometry=index?new T.CylinderGeometry(.5,.5,1,12,1,true).rotateX(Math.PI/2):new T.BoxGeometry()
        const material=new T.MeshBasicMaterial({color:[0xdfffff,0xbfa6ff,0x881cff][index],
          transparent:!!index,depthWrite:!index,blending:index?T.AdditiveBlending:T.NormalBlending})
        const line=new T.Mesh(geometry,material)
        line.position.copy(start).addScaledVector(axis,distance/2)
        line.lookAt(start.clone().addScaledVector(axis,distance))
        line.scale.set(scale*9.6,scale*9.6,distance)
        group.add(line)
        return {line,life}
      })
      update=t=>{for(const {line,life} of layers)line.visible=t<life}
    }else if(kind==='salvo'||kind==='tank'){
      const missile=projectileModel(20),fx=projectileTrails()
      const p={...muzzle,id:'round',weapon:20,kind:'rocket',vehicleRocket:kind==='salvo',salvoRocket:kind==='salvo',
        tankShell:kind==='tank',vx:dir.x*gun.speed,vy:dir.y*gun.speed,vz:dir.z*gun.speed,fuse:1,yaw:0}
      group.add(missile,fx.mesh)
      sizeProjectile(missile,p)
      update=t=>{
        fx.update(1,null)
        fx.event({...p,...muzzle,type:'mounted',projectile:p.id})
        missile.position.copy(start).addScaledVector(axis,8+8*(t%1))
        Object.assign(p,missile.position)
        missile.userData.update(p,t)
        fx.update(1/30,new Map([[p.id,p]]))
      }
    }
    actors.set(kind,group);scene.add(group)
    let last=-1/30
    return (fraction,clock)=>{
      const t=fraction*6
      m.userData.update(v,clock,Math.max(0,Math.min(.12,t-last)),18,-1)
      last=t
      update(t)
      progress.setAttribute('aria-valuetext',t.toFixed(2)+' 秒')
      return v
    }
  }`:''}
  function render(){
    const stamp=++token,origin=performance.now()
    const [name,eye,aim,,route]=shots[index]
    for(const m of actors.values())m.visible=false
    const track=route?.vehicle?inspect(route,eye,aim):route&&sample(route)
    progress.hidden=!track
    progress.removeAttribute('aria-valuetext')
    const from=Number(progress.value)/100
    const hash='#'+encodeURIComponent(name)+','+(night?'night':'day')+','+progress.value
    if(toggle)toggle.hash=hash
    if(location.hash!==hash)history.replaceState(null,'',hash)
    let startTime=0,peak=0
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===shots.length?night:i===shots.length+1?playing:index===i))
    buttons.at(-1).textContent=playing?'暫停動態':'播放動態'
    status.textContent=name+' · 載入中'
    // Fix aspect and pixel dimensions across the two builds, including
    // when a docked tab changes width while checking the pair.
    const w=${stills}?1024:document.documentElement.clientWidth,h=${stills}?576:Math.max(240,innerHeight-canvas.offsetTop-6)
    renderer.setPixelRatio(${worldTour}?1:1.5)
    renderer.setSize(w,h,false)
    canvas.style.width=Math.min(document.documentElement.clientWidth,Math.max(240,innerHeight-canvas.offsetTop-6)*w/h)+'px'
    camera.fov=64;camera.aspect=w/h;camera.updateProjectionMatrix()
    if(!track){camera.position.set(...eye);camera.lookAt(...aim)}
    function load(){
      if(stamp!==token)return
      try{
        const start=performance.now(),clock=(night?60:380)+(playing?(start-origin)/1000:0)
        const part=playing&&startTime?Math.min(1,from+(start-startTime)/6000):from
        if(track)progress.value=Math.round(part*100)
        const mount=track?.(part,clock)
        do{
          sectors.update(camera,mount,clock*30,null,0,clock)
          peak=Math.max(peak,sectors.buildMs)
        }
        while(sectors.pending&&performance.now()-start<10)
        if(sectors.pending)return requestAnimationFrame(load)
        sectors.services(clock*30,empty,empty)
        city(clock,camera,undefined,clock)
        renderer.render(scene,camera)
        // Optional visual-review export. Only the game canvas is captured.
        if(${stills}&&!playing&&index<40){
          const slot='/still/'+(location.pathname==='/before'?'old':'new')+'-'+index+'-'+(night?'night':'day')
          const frame=canvas.toDataURL('image/jpeg',.93).split(',')[1]
          fetch(slot,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:frame}).then(()=>{
            if(${worldTour}&&stamp===token&&location.search==='?tour'&&index+1<shots.length){
              index++;night=shots[index][3]===0;render()
            }
          }).catch(()=>{})
        }
        if(!startTime)startTime=performance.now()
        if(track&&part===1&&playing){
          playing=false
          buttons.at(-1).textContent='播放動態'
          buttons.at(-1).setAttribute('aria-pressed',false)
        }
        if(playing)requestAnimationFrame(load)
        const position=route?.mode===0||route?.vehicle?' · '+progress.getAttribute('aria-valuetext'):''
        status.textContent=name+position+' · '+(night?'夜間':'白天')+' · '+renderer.info.render.calls+' 批 · '+renderer.info.render.triangles+' 三角形 · '+peak.toFixed(1)+' ms'
      }catch(e){status.textContent=String(e)}
    }
    requestAnimationFrame(load)
  }
  buttons.forEach((b,i)=>b.onclick=()=>{
    if(i===shots.length)night=!night
    else if(i===shots.length+1){playing=!playing;if(playing&&progress.value==='100')progress.value=0}
    else {index=i;night=shots[index][3]===0;progress.value=0}
    render()
  })
  progress.oninput=()=>{playing=false;render()}
  addEventListener('resize',render)
  render()
}catch(e){status.textContent=String(e)}
`
// Both sides use the same camera sampler. Only serve compiled modules.
const previous=process.env.SCENE_BASELINE||'7cf251fc87970b443de10f4bcddd7e9cb9792012'
if(!/^[0-9a-f]{40}$/.test(previous))throw Error('SCENE_BASELINE requires a full commit id')
const options={stdin:{contents:source,resolveDir:process.cwd()},bundle:true,format:'esm',write:false}
const scene=await build(options)
const before=compare&&await build({...options,plugins:[{
  name:'previous-campus',
  setup(builder){
    const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true})
    const changed=new Set(git('diff','--name-only',previous,'--','public').split(/\r?\n/))
    builder.onLoad({filter:/\.js$/},({path})=>{
      const rel=relative(process.cwd(),path).replaceAll('\\','/')
      if(changed.has(rel))return {contents:git('show',previous+':'+rel),loader:'js'}
    })
  }
}]})
const port=Number(process.env.SCENE_PORT||3420)
const pages=new Map([['/',html],['/scene.js',scene.outputFiles[0].contents]])
if(before){
  pages.set('/before',html.replace('/scene.js','/before.js').replace('查看舊版','查看新版').replace('href="/before"','href="/"').replace('新版場景','舊版 '+previous.slice(0,7)))
  pages.set('/before.js',before.outputFiles[0].contents)
}
if(worldTour)pages.set('/?tour',html)
// Bound, loopback-only proof sheets for visual review. No disk writes,
// arbitrary paths, player data, uploads to the game server or save hooks.
const frames=new Map()
createServer(async(req,res)=>{
  const host='127.0.0.1:'+port
  if(req.headers.host!==host)return res.writeHead(404).end()
  if(stills&&/^\/still\/(?:old|new)-[0-3]?\d-(?:day|night)$/.test(req.url)){
    if(req.method==='POST'&&req.headers.origin==='http://'+host&&
        req.headers['content-type']==='application/octet-stream'&&Number(req.headers['content-length'])<2400000){
      let bytes=''
      try{
        for await(const chunk of req)bytes+=chunk.toString('ascii')
      }catch{return res.writeHead(400).end()}
      const jpeg=Buffer.from(bytes,'base64')
      if(jpeg[0]===255&&jpeg[1]===216&&jpeg.at(-2)===255&&jpeg.at(-1)===217)frames.set(req.url,jpeg)
      return res.writeHead(204).end()
    }
    if(req.method==='GET'&&frames.has(req.url))
      return res.writeHead(200,{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}).end(frames.get(req.url))
  }
  if(!pages.has(req.url))return res.writeHead(404).end()
  const js=req.url.endsWith('.js')
  res.writeHead(200,{'Content-Type':js?'text/javascript':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; img-src data: blob:; frame-ancestors 'none'"})
  res.end(pages.get(req.url))
}).listen(port,'127.0.0.1',()=>console.log('Local street scenes on '+port))
