// Standalone offline viewer for the guest canvas captures. No server or libraries.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
const root='evidence/motion-browser/'
const gates=['front','profile','rear','top','cockpit','detail','distance']
const titles=['坦克車','裝甲運兵車','武裝越野車','武裝直升機','戰鬥機','匿蹤戰機','垂直起降機','飛行機車']
const ox=['market','front','face','profile','back','sidearm','rifle','crouch','rotary','shoulder','scope','hands','unarmed']
const films=[]
for(const folder of readdirSync(root).filter(k=>/^after-(jump|pace|armor|arm[0-7]|ox)-[a-f0-9]{6}$/.test(k))){
  const [,kind,id]=folder.split('-')
  const file=readdirSync(root).find(k=>k.endsWith('-'+id+'.json'))
  if(!file)continue
  const data=JSON.parse(readFileSync(root+file,'utf8'))
  const {rows,trace,events}=data.samples
  if(!data.ready||events.peers!==1)continue
  const sequence=['armor','jump','pace'].includes(kind)
  const names=sequence?readdirSync(root+folder).filter(n=>/^\d+\.jpg$/.test(n)).map(f=>f.split('.')[0]).sort():(kind==='ox'?ox:gates)
  const label=sequence?(kind==='pace'?'牛來・戶外側拍':kind==='jump'?'牛來・店內跳射':'坦克・轉向開火'):kind==='ox'?'牛來・十三視角':titles[+kind.at(-1)]
  const frames=names.map(n=>{
    const file=folder+'/'+n+'.jpg'
    const row=sequence?rows.findIndex(r=>r[1]-rows[0][1]+.01>=Number(n)*150):-1
    const r=rows[row],l=trace.local?.[row]
    return {file,tag:sequence?(Number(n)*.15).toFixed(2)+' s':n,
      info:r?'約第 '+(row+1)+' 幀　位置 '+(l??r.slice(9)).slice(0,3).map(k=>k.toFixed(2)).join(' / ')+
        (kind==='armor'?'　車速 '+(r[12]*3.6).toFixed(1)+' km/h':l?'　垂直速度 '+l[3]+' m/s':''):''}
  })
  films.push({folder,frames,label,sequence,file,recorded:data.recorded,kind})
}
films.sort((a,b)=>Number(b.kind==='pace')-Number(a.kind==='pace')||Number(b.sequence)-Number(a.sequence)||b.recorded.localeCompare(a.recorded))
const selected=films.filter((v,i)=>i===films.findIndex(item=>v.kind===item.kind))
if(selected.length!==12)throw Error('Incomplete gallery')
for(const f of selected)for(const s of f.frames)if(!readFileSync(root+s.file).length)throw Error(s.file)
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>台北夜線｜單人動態驗收</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#07131e;color:#dcebf4;font:16px/1.65 system-ui,sans-serif}main{max-width:1120px;padding:24px;margin:auto}header,section,nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header{justify-content:space-between}h1{font-size:clamp(22px,4vw,31px);letter-spacing:.06em;margin:0}small,a{color:#7dedcf}nav{margin:16px 0;gap:6px}button{padding:7px 12px;color:inherit;background:#142638;border:1px solid #32526b;border-radius:7px;cursor:pointer;font:inherit;font-size:14px}button[aria-current=true],button:hover{background:#76e9cf;color:#092126}img{width:100%;max-height:62vh;object-fit:contain;background:#020709;display:block;border-radius:12px}section{margin-top:14px}input{flex:1;min-width:130px;accent-color:#7dedcf}output{font-variant-numeric:tabular-nums;color:#fff}p{font-size:14px;color:#b1c8da;margin:7px 0}aside{border-top:1px solid #20394b;margin-top:18px;padding-top:12px}
</style>
<main><header><h1>台北夜線　單人動態驗收</h1><small>LOCAL GUEST　/　1280 × 800</small></header>
<nav></nav><img id="screen" alt="遊戲畫布"><section><button id="prev">上一張</button><button id="play">播放</button><button id="next">下一張</button><input id="scrub" type="range" aria-label="逐格檢視" min="0"><output id="count"></output></section>
<p id="info"></p><aside><a id="data">開啟本段逐幀 JSON</a>　<a href="../ox/after.csv">支撐腳座標 CSV</a>　<a href="../jump/last.csv">延遲重播 CSV</a>　<a href="../dynamics/route-final.csv">跨區行程 CSV</a>
<p>內建瀏覽器的單人訪客實際繪製結果，輸入由本機量測程式驅動。連續畫面約每 150 毫秒取樣一張，時間與逐幀對應取最近的取樣區間。靜態視角按順序切換。截取範圍為遊戲畫布，未包含網頁疊加介面。效能比較使用其他未錄影場次。</p></aside></main>
<script>
const clips=${JSON.stringify(selected)},$=id=>document.getElementById(id),nav=document.querySelector('nav')
let clip,timer,index=0
function display(i){
  index=(i+clip.frames.length)%clip.frames.length
  const f=clip.frames[index]
  $('screen').src=f.file
  $('screen').alt=clip.label+' '+f.tag
  $('scrub').value=index
  $('count').textContent=(index+1)+' / '+clip.frames.length+'　'+f.tag
  $('info').textContent=clip.label+'　'+f.info
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='播放'}
function change(i){
  stop();clip=clips[i]
  Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-current',i===j))
  $('data').href=clip.file;$('scrub').max=clip.frames.length-1;display(0)
}
clips.forEach((f,i)=>{const b=document.createElement('button');b.textContent=f.label;b.onclick=()=>change(i);nav.append(b)})
$('scrub').oninput=e=>{stop();display(+e.target.value)}
$('prev').onclick=()=>{stop();display(index-1)}
$('next').onclick=()=>{stop();display(index+1)}
$('play').onclick=()=>{if(timer)return stop();$('play').textContent='暫停';timer=setInterval(()=>display(index+1),clip.sequence?150:1400)}
change(0)
</script></html>`
writeFileSync(root+'index.html',html)
console.log(selected.map(f=>[f.folder,f.frames.length]))
