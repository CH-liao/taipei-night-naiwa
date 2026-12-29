// Local-only visual checks. Render the actual game sector and city modules,
// without any server hooks, save data, QA routes or runtime flags
// in the public release. Run from the project root with Node.
import {createServer} from 'node:http'
import {build} from 'esbuild'
import {districts,stationWalks} from './scene-routes.js'
const shots=[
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
  ...districts.flatMap(([area,...routes],district)=>routes.map((route,mode)=>
    [area+['步行','駕駛','飛行'][mode],null,null,[2,3,6].includes(district)?0:1,{mode,route}]))
]
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>台北夜線 · 街景檢查</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#0e1721;color:#ebf0f1;font:15px system-ui}
nav{display:flex;flex-wrap:wrap;gap:3px;padding:6px;max-height:27vh;overflow:auto}button{font:13px system-ui;background:#223448;color:white;padding:4px 7px;border:none;border-radius:4px;cursor:pointer}button:hover{background:#34606c}
button[aria-pressed=true]{background:#aa4725}canvas{display:block;width:100%}div{float:right;margin:0 7px}output{display:block;font-size:12px;line-height:29px;padding:0 8px 6px;overflow-wrap:anywhere}</style>
<nav>${shots.map(([label])=>'<button>'+label+'</button>').join('')}</nav><div><input type="range" aria-label="沿路移動" min="0" max="100" value="0" hidden style="width:74px;vertical-align:middle"> <button>日夜切換</button> <button>播放動態</button></div>
<output>載入本機場景…</output><canvas></canvas><script type="module" src="/scene.js"></script></html>`
const source=`
import * as T from 'three'
import {buildCity} from './public/city.js'
import {followCamera,cameraAnchor} from './public/camera.js'
import {movePlayer} from './public/locomotion.js'
import {district} from './public/map.js'
import {makeCar} from './public/cars.js'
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
  let index=0,night=false,token=0,playing=false
  const empty=new Map(),actors=new Map(),progress=document.querySelector('input')
  function sample({mode,route,walk,speed,ticks}){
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
        const input=walk?(i<walk.steps?{x:walk.dx}:{}):{x:vx,z:vz}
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
      const pose=frames[Math.round(total*fraction)]
      if(mode)(flying?craft:cars).set(step.id,pose)
      else Object.assign(me,pose,{id:'p1',action:pose.speed?'walk':'idle'})
      mesh.position.copy(pose);mesh.rotation.y=yaw
      mesh.userData.update?.(mode?pose:me,t,1/30,0,-1,t)
      const rig=follow(cameraAnchor(cars,me,view,craft,t),me,view,cars,1/30,craft)
      mesh.visible=!rig.hideSelf||!!mode
      camera.fov=rig.fov;camera.updateProjectionMatrix()
      if(!mode){
        const xyz=[pose.x,pose.y,pose.z].map(v=>v.toFixed(3)).join(', ')
        progress.setAttribute('aria-valuetext',district(pose.x,pose.z)+' ('+xyz+')')
      }
      return mode?pose:null
    }
  }
  function render(){
    const stamp=++token,origin=performance.now()
    const [name,eye,aim,,route]=shots[index]
    for(const m of actors.values())m.visible=false
    const track=route&&sample(route)
    progress.hidden=!track
    progress.removeAttribute('aria-valuetext')
    const from=Number(progress.value)/100
    let startTime=0,peak=0
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===shots.length?night:i===shots.length+1?playing:index===i))
    buttons.at(-1).textContent=playing?'暫停動態':'播放動態'
    status.textContent=name+' · 載入中'
    const w=innerWidth,h=Math.max(260,innerHeight-canvas.offsetTop-6)
    renderer.setPixelRatio(1.5)
    renderer.setSize(w,h)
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
        if(!startTime)startTime=performance.now()
        if(track&&part===1&&playing){
          playing=false
          buttons.at(-1).textContent='播放動態'
          buttons.at(-1).setAttribute('aria-pressed',false)
        }
        if(playing)requestAnimationFrame(load)
        const position=route?.mode===0?' · '+progress.getAttribute('aria-valuetext'):''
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
const scene=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,format:'esm',write:false})
const port=Number(process.env.SCENE_PORT||3420)
createServer((req,res)=>{
  if(req.headers.host!=='127.0.0.1:'+port||!['/','/scene.js'].includes(req.url))return res.writeHead(404).end()
  const js=req.url==='/scene.js'
  res.writeHead(200,{'Content-Type':js?'text/javascript':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data: blob:; frame-ancestors 'none'"})
  res.end(js?scene.outputFiles[0].contents:html)
}).listen(port,'127.0.0.1',()=>console.log('Local street scenes on '+port))
