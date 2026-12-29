// Local-only visual checks. Render the actual game sector and city modules,
// without any server hooks, save data, avatars, QA routes or runtime flags
// in the public release. Run from the project root with Node.
import {createServer} from 'node:http'
import {build} from 'esbuild'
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
  ['入園',[-11,2,-670],[-12,4,-688],0]
]
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>台北夜線 · 街景檢查</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#0e1721;color:#ebf0f1;font:15px system-ui}
nav{display:flex;flex-wrap:wrap;gap:4px;padding:7px;max-height:23vh;overflow:auto}button{font:13px system-ui;background:#223448;color:white;padding:5px 8px;border:none;border-radius:4px;cursor:pointer}button:hover{background:#34606c}
button[aria-pressed=true]{background:#aa4725}canvas{display:block;width:100%}div{float:right;margin:0 7px}output{display:block;font-size:12px;line-height:29px;padding:0 8px 6px;white-space:nowrap}</style>
<nav>${shots.map(([label])=>'<button>'+label+'</button>').join('')}</nav><div><button>日夜切換</button> <button>播放動態</button></div>
<output>載入本機場景…</output><canvas></canvas><script type="module" src="/scene.js"></script></html>`
const source=`
import * as T from 'three'
import {buildCity} from './public/city.js'
import {createSectors} from './public/world-sectors.js'
const buttons=[...document.querySelectorAll('button')],status=document.querySelector('output')
const shots=${JSON.stringify(shots)}
try{
  const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.035,330)
  const city=buildCity(scene,renderer),sectors=createSectors(scene)
  scene.add(sectors.boards)
  let index=0,night=false,token=0,playing=false
  const empty=new Map()
  function render(){
    const stamp=++token,origin=performance.now()
    const [name,eye,aim]=shots[index]
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===shots.length?night:i===shots.length+1?playing:index===i))
    buttons.at(-1).textContent=playing?'暫停動態':'播放動態'
    status.textContent=name+' · 載入中'
    const w=innerWidth,h=Math.max(260,innerHeight-canvas.offsetTop-6)
    renderer.setPixelRatio(1.5)
    renderer.setSize(w,h)
    camera.aspect=w/h;camera.updateProjectionMatrix()
    camera.position.set(...eye);camera.lookAt(...aim)
    function load(){
      if(stamp!==token)return
      try{
        const start=performance.now(),clock=(night?60:380)+(playing?(start-origin)/1000:0)
        do{sectors.update(camera,null,clock*30,null,0,clock)}
        while(sectors.pending&&performance.now()-start<10)
        if(sectors.pending)return requestAnimationFrame(load)
        sectors.services(clock*30,empty,empty)
        city(clock,camera,undefined,clock)
        renderer.render(scene,camera)
        if(playing)requestAnimationFrame(load)
        status.textContent=name+' · '+(night?'夜間':'白天')+' · '+renderer.info.render.calls+' 批 · '+renderer.info.render.triangles+' 三角形'
      }catch(e){status.textContent=String(e)}
    }
    requestAnimationFrame(load)
  }
  buttons.forEach((b,i)=>b.onclick=()=>{
    if(i===shots.length)night=!night
    else if(i===shots.length+1)playing=!playing
    else {index=i;night=shots[index][3]===0}
    render()
  })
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
