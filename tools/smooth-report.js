// node tools/smooth-report.js ../smooth-results ../smooth-scenes <oldRelease> <newRelease>
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
const [results,scenes,before,after]=process.argv.slice(2)
if(!after||after===before)throw Error('Specify both release ids')
const samples=[]
for(const dir of [results,scenes])for(const entry of readdirSync(dir)){
  if(!entry.endsWith('.json')||![before,after].some(v=>entry.startsWith(v+'-')))continue
  const {summary:s,result:r}=JSON.parse(readFileSync(join(dir,entry)))
  if(r.width!==r.height*16/9||r.errors.length||r.why!=='ok'||r.hidden||r.hiddenDuring||!r.samples.length)continue
  const version=entry.startsWith(before)?'before':'after'
  const type=entry.split('-')[1]
  if(entry.includes('-pictures-')||r.samples.at(-1)[0]<(type==='endurance'?600000:30000))continue
  const old=version==='before'
  const policies={
    base:old&&s.variant==='base'?'low':null,ultraLow:!old&&s.variant==='ultraLow'?'ultraLow':null,
    reference:old&&s.variant==='reference'&&r.initial?.[0]==='mid'?'mid':null,
    baseline:old&&s.variant==='baseline'?'mid':null,
    intro:!old&&['video','off'].includes(s.variant)?'mid':null,
    cover:!old&&s.variant==='cover'?'mid':null,
    endurance:!old&&s.variant.startsWith('endurance')?'ultraLow':null
  }
  if(type==='tour'||type==='replay'){
    if(Object.keys(s.scenes??{}).length!==12||s.variant!==type+(old?'-low':'-ultra'))continue
    policies[type]=old?'low':'ultraLow'
  }
  if(![720,1080].includes(r.height)||s.height!==r.height||r.quality!==policies[type]||
     (r.height!==720&&!['base','ultraLow'].includes(type)))continue
  if(r.playing||(r.released==null?r.src:!r.released)||r.sourceAttribute)throw Error('Media not released '+entry)
  if(type==='reference')s.variant='baseline'
  const {id}=s
  const frames=r.samples,preload=r.long.filter(([at])=>at<r.assets)
  const action=r.interactive!=null?Math.round(r.interactive):null
  samples.push({...s,version,type,action,accepted:r.accepted,agent:r.agent,gpu:r.gpu,quality:r.quality,size:[...new Set(frames.map(f=>f[8]+' × '+f[9]))].join('、'),
    travel:r.travel,distanceByMinute:r.distanceByMinute,init:Math.round(r.module),total:Math.round(r.control),peakTask:Math.max(0,...preload.map(v=>v[1])),
    afterRelease:{playing:r.playing,source:r.sourceAttribute??r.src,verified:r.released,atJoin:r.mediaJoin,atEnd:r.mediaEnd},bytesByResource:r.assetsBytes.map(([p,n])=>[p.split('?')[0],n]),
    initial:r.initial,ms:frames.at(-1)[0],memoryStart:frames[0][7],memoryEnd:frames.at(-1)[7],
    interval:type==='endurance'?Array.from({length:10},(_,i)=>{
      const window=frames.filter(row=>row[0]>60000*i&&(i===9||row[0]<=60000*(i+1)))
      if(!window.length)return null
      const dt=window.map(x=>x[1]).sort((a,b)=>a-b),sum=dt.reduce((a,b)=>a+b,0)
      return {minute:i+1,n:dt.length,fps:Math.round(100000*dt.length/sum)/100,p95:dt[Math.ceil(dt.length*.95)-1],
        long:dt.filter(t=>t>100).length,peak:Math.max(...window.map(x=>x[7])),end:window.at(-1)[7],
        geometry:window.at(-1)[5],textures:window.at(-1)[6]}
    }):undefined})
}
if(samples.some(s=>s.type==='reference')){
  for(let i=samples.length-1;i>=0;i--)if(samples[i].type==='baseline')samples.splice(i,1)
}
samples.sort((a,b)=>a.id.localeCompare(b.id))
const median=a=>{
  const sorted=a.filter(Number.isFinite).sort((x,y)=>x-y)
  return sorted.length?(sorted[Math.floor(sorted.length/2)]+sorted[Math.floor((sorted.length-1)/2)])/2:NaN
}
const fmt=(x,d=1)=>Number.isFinite(x)?x.toFixed(d):'—'
const m=(rows,key,d=1)=>fmt(median(rows.map(r=>r[key])),d)
const sum=(rows,key)=>rows.reduce((n,r)=>n+(r[key]||0),0)
const report=[]
function line(s=''){report.push(s)}
function table(headers,rows){
  const show=cols=>line('| '+cols.join(' | ')+' |')
  show(headers)
  show(headers.map(()=> '---'))
  rows.forEach(show)
  line()
}
line('# 極致流暢實測紀錄')
line()
line('本機 Chrome 自動化，單一訪客。基準 '+before+'，新版 '+after+'。非實體低階筆電，也未測多人。')
line()
if(samples[0]){
  line(samples[0].agent+' · '+samples[0].gpu)
  line()
}
line('## 出生點固定視角')
line()
line('每輪先在大廳選定檔位，資源就緒再按進房，首個角色畫面回呼後觀察 30 秒。僅收錄尺寸和檔位正確、收尾時頁面在前景、未報錯的資料。新量測也排除中途隱藏。每兩輪共用一個隔離設定檔。冷指新設定檔，暖指重用同一設定檔並重建網頁與 WebGL。是否重傳影片另以回環伺服器的回應位元組核對。若需切換檔位，於第一個大廳畫面回呼時設定。')
line()
line('每格為各輪中位數。超過 100 毫秒欄是該組總次數，最長欄與堆積上限是全組峰值。1% low 為最慢 1% 幀時間平均值的倒數。CPU 是瀏覽器主執行緒幀回呼執行時間，未涵蓋 GPU 排隊和所有背景工作。呼叫及三角形取各輪中位，幾何體及貼圖取各輪峰值，再列全組中位。記憶體採瀏覽器公開的 JS heap 估算。')
line()
const rows=[]
for(const h of [720,1080])for(const [type,label] of [['base','原流暢'],['ultraLow','極致流暢']])for(const cold of [true,false]){
 const hits=samples.filter(s=>s.type===type&&s.height===h&&s.cold===cold&&s.ms>=30000)
 if(!hits.length)continue
 rows.push([h+'p',label,cold?'冷':'暖',hits.length,[...new Set(hits.map(s=>s.size))].join('、'),m(hits,'fps',2),m(hits,'low',2),m(hits,'p95'),m(hits,'p99'),fmt(Math.max(...hits.map(s=>s.max))),sum(hits,'over100'),m(hits,'join',0),m(hits,'cpu'),m(hits,'calls',0),m(hits,'triangles',0),m(hits,'geo',0),m(hits,'textures',0),Math.max(...hits.map(s=>s.heap))])
}
table(['視窗','畫質','啟動','輪數','畫布','FPS','1% low','p95 ms','p99 ms','最長 ms','>100 ms','進房 ms','CPU ms','呼叫','三角形','幾何','貼圖','堆積 MiB'],rows)
if(samples.some(s=>['intro','reference','baseline','cover'].includes(s.type))){
line('## 標準畫質片頭對照')
line()
line('使用同一 1280 × 720 視窗。新版本以兩輪一組切換停播與播放，每組各有冷、暖一次。測試頁模擬允許動態效果及一般連線的偏好，影片仍由 Chrome 依原生解碼與自動播放機制處理。影片首幀、按鈕可用、大廳首繪、資源就緒及角色首幀由導覽起算。按鈕可用需處理函式已掛載、未停用且按鈕中心可被點到。無資料以橫線標示。大廳首繪取不再被片頭遮住的首次渲染回呼。就緒限出生區關鍵預熱，角色首幀是收到本人狀態並完成繪製回呼。進房欄為就緒後點擊到角色首幀，實際輸入另測。停播組使用相同預載流程。封面組預置近期失敗時間戳，走實際回退流程。預熱最長任務為各輪關鍵資源成功前最長主執行緒任務的中位數。首格僅計已收到呈現回報的輪次，掉幀分母為停止時已送入解碼器的影格，包含提前停片。')
line()
const loads=[]
for(const cold of [true,false])for(const variant of ['baseline','off','video','cover']){
  const hits=samples.filter(x=>x.cold===cold&&x.variant===variant)
  if(!hits.length)continue
  const film=hits.map(r=>r.video)
  loads.push([cold?'冷':'暖',({baseline:'舊版',off:'新版停播',video:'新版請求播放',cover:'新版回退封面'})[variant],hits.length,m(film,'firstFrameMs',0),m(hits,'action',0),m(hits,'lobby',0),m(hits,'peakTask',0),m(hits,'assets',0),m(hits,'join',0),m(hits,'total',0),m(hits,'p95'),sum(hits,'over100'),m(hits,'heap',0),m(hits,'bytes',0),film.map(v=>v.reason||'—').join('、'),film.map(v=>[v.droppedVideoFrames??'—',v.totalVideoFrames??'—'].join('/')).join('、')])
}
table(['啟動','條件','輪數','影片首格 ms','按鈕 ms','大廳首繪 ms','預熱最長任務 ms','就緒 ms','進房 ms','角色首幀 ms','p95 ms','>100 ms','堆積 MiB','MP4 bytes','停止原因','掉幀/總格'],loads)
for(const cold of [true,false]){
  const get=(variant,k)=>median(samples.filter(r=>r.cold===cold&&r.variant===variant).map(r=>r[k]))
  const time=get('video','action')-get('off','action'),delta=(get('video','p95')/get('off','p95')-1)*100
  if(!Number.isFinite(time))continue
  line((cold?'冷':'暖')+'啟動影片組相較停播組，按鈕可用中位數差 '+fmt(time,0)+' ms，首 30 秒 p95 變化 '+fmt(delta,2)+'%。')
  line()
}
const movies=samples.filter(s=>s.variant==='video')
line('影片請求播放 '+movies.length+' 輪。收到 ended 共 '+movies.filter(s=>s.video.reason==='ended').length+' 輪。其餘原因逐輪列於上表，停片不計為完整播放。收尾時仍有媒體來源或播放狀態共 '+movies.filter(s=>s.afterRelease.playing||s.afterRelease.source).length+' 輪。')
line()
}
for(const type of ['tour','replay']){
 const subset=samples.filter(s=>s.type===type&&s.scenes)
 if(!subset.length)continue
 line(type==='tour'?'## 城市與載具':'## 戰鬥與遮擋')
 line()
 line('30 秒固定動作重播。每個畫面間隔依後一幀的鏡頭歸組，段首可能包含前一段工作的成本。每段 2.5 秒，含機位切換及跨區時的載入成本。依各場景分組取中位數，最長幀列所有輪次的最大值，超過 100 ms 列總次數。每段很短，1% low 容易受到首次切換影響。截圖輪另錄，不列入效能資料。')
 line()
 const data=[]
 for(const name of Object.keys(subset[0].scenes))for(const quality of ['low','ultraLow']){
   const hits=subset.filter(s=>s.quality===quality).map(s=>s.scenes[name]).filter(Boolean)
   if(!hits.length)continue
   data.push([name,quality,hits.length,m(hits,'fps'),m(hits,'low'),m(hits,'p95'),m(hits,'p99'),fmt(Math.max(...hits.map(h=>h.max))),sum(hits,'over100'),m(hits,'cpu'),m(hits,'calls',0),m(hits,'triangles',0),m(hits,'heap',0)])
 }
 table(['場景','檔位','輪數','FPS','1% low','p95 ms','p99 ms','最長 ms','>100 ms','CPU ms','呼叫','三角形','堆積 MiB'],data)
}
for(const r of samples.filter(s=>s.type==='endurance')){
 line('## 連續遊玩')
 line()
 line('極致流暢 '+r.height+'p，'+fmt(r.ms/1000,1)+' 秒，'+r.n+' 幀，移動路程約 '+fmt(r.travel,1)+' 公尺。平均 '+r.fps+' FPS，1% low '+r.low+'，p95 / p99 為 '+r.p95+' / '+r.p99+' ms。最長 '+r.max+' ms，超過 100 ms 共 '+r.over100+' 幀。')
 line()
 table(['分鐘','FPS','p95 ms','>100 ms','堆積峰值 MiB','分鐘末 MiB','幾何','貼圖','累計步行 m'],r.interval.filter(Boolean).map(v=>[v.minute,v.fps,v.p95,v.long,v.peak,v.end,v.geometry,v.textures,r.distanceByMinute?.[v.minute-1]??'—']))
}
writeFileSync(join(results,'measurements.md'),report.join('\n').trimEnd()+'\n')
writeFileSync(join(results,'runs.json'),JSON.stringify(samples,null,2)+'\n')
console.log(samples.length+' accepted runs')
