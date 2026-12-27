// node tools/fleet-performance.js [directory-of-final-six-runs]
import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const folder='evidence/vehicle-overhaul/',all=[]
const round=n=>Math.round(n*1000)/1000
function percentile(arr,p=.5){
  if(!arr?.length)return null
  return [...arr].sort((a,b)=>a-b)[Math.ceil(arr.length*p)-1]
}
for(const dir of ['driving','tuned',...process.argv.slice(2)]){
  for(const file of readdirSync(folder+dir).filter(s=>/^(before|after)-road-.*json$/.test(s))){
    const r=JSON.parse(readFileSync(folder+dir+'/'+file))
    const {samples:s,all:a,server:b,diagnostics:d}=r
    assert(r.ready&&s.width===1280&&s.height===800&&s.dpr===1.5&&s.quality==='mid'&&!s.background&&d.hiddenFrames===0,file)
    assert.equal(a.vehicleFrames,a.frameMs.n)
    if(s.expected===4)assert.equal(s.convoyTravel.filter(t=>t.metres>50).length,3)
    const t=d.summary,acks=s.trace.ackMs
    const name=dir==='lower'?'低座艙複測':dir==='driving'?file.startsWith('before')?'基準':'改版初測':dir==='tuned'?'調校後':file.startsWith('before')?'基準複測':'交接複測'
    const worst=s.rows.findIndex(row=>row[2]===a.frameMs.max)
    const peak={index:worst,priorCPUms:s.rows[worst-1]?.[3],currentCPUms:s.rows[worst]?.[3],outsideFrameMs:s.trace.rows[worst]?.[4]}
    all.push({name,peak,source:dir+'/'+file,bundle:r.hash,people:s.expected,run:s.run,recorded:r.recorded,
      fps:a.fps,low1:a.low1,low01:a.low01,frameMs:a.frameMs,over33:s.rows.filter(row=>row[2]>33).length,
      over33_3:a.over33_3,over50:a.over50,over100:a.over100,frameCPUms:a.frameCPUms,renderMs:t.renderMs,predictMs:t.predictMs,
      geometries:a.geometryCount.max,textures:a.textures.max,draws:a.calls.median,triangles:a.triangles.median,
      peakHeapMiB:round(a.heapBytes.max/1048576),loadMs:s.firstFrameMs,assetsMs:s.assetsReadyMs,joinMs:s.joinMs,createMs:s.createViewMs,
      travelM:a.travelM,convoy:s.convoyTravel,peakSpeed:a.speed.max,physicsHz:b.physicsHz,intervalMs:b.intervalMs,stepMs:b.stepMs,
      serverCores:b.processCpuCores,serverRSSMiB:round(b.rssBytes.max/1048576),down:b.peers[0].downKiBs,up:b.peers[0].upKiBs,ping:r.pingMs,
      ackN:acks?.length||0,ack50:percentile(acks),ack95:percentile(acks,.95),firstMovementMs:s.trace.firstMovementMs??null,
      firstMovementZ:s.trace.firstMovementZ??null,snapshotMs:t.snapshotAgeMs,residualM:t.drawResidualM,predictedGapM:t.predictionVsSnapshotM,
      displayGapM:t.drawVsPredictionM,gaps:d.gaps})
  }
}
all.sort((a,b)=>a.people-b.people||a.run-b.run)
const report=['# 同機高架駕駛量測','',
'右側內建瀏覽器單一渲染分頁，1280 × 800，DPR 1.5，原設定 mid，每輪重新載入並進入本機訪客房 24 秒。極峰沿同一條高架加速，途中切換人稱和後視。四人另有三條獨立 WebSocket 連線，同步駕駛星芒、赤蛇和星馳。四人數字只含一個畫面，無法代表四台實體電腦或公網。基準來自 03ec327。每個階段保存三輪，包括長幀較多的輪次。','',
'## 逐輪瀏覽器實測','',
'時間為毫秒，低幀率取最慢 1% 及 0.1% 幀的平均時間倒數。長幀三欄分別嚴格大於 33、50、100 毫秒，與原始工具中的 33.3 毫秒門檻分列。','',
'|階段|人|輪|FPS|1%|0.1%|平均|p50|p95|p99|最長|>33|>50|>100|公尺|',
'|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
const row=values=>report.push('|'+values.map(n=>n??'—').join('|')+'|')
const groups=[]
for(const stage of ['基準','改版初測','調校後','基準複測','交接複測','低座艙複測'])for(const people of [1,4]){
  const group=all.filter(r=>r.name===stage&&r.people===people)
  if(!group.length)continue
  assert.deepEqual(group.map(r=>r.run),[1,2,3])
  groups.push([stage,people,get=>percentile(group.map(get).filter(n=>n!=null)),group])
  for(const a of group){
    const f=a.frameMs
    row([stage,people,a.run,a.fps,a.low1,a.low01,f.mean,f.median,f.p95,f.p99,f.max,a.over33,a.over50,a.over100,a.travelM])
  }
}
report.push('','## 三輪中位數','',
'首次畫面與資源就緒從導覽起算，進房從按下建立到第一張已加入的畫面。JS 逐幀時間至渲染提交為止。幾何、貼圖、JS 堆積與伺服器 RSS 取每輪最高值，繪製呼叫和三角形取各輪中位數。','',
'|階段|人|首幀 ms|進房 ms|資源 ms|逐幀 JS p95|預測 p95|繪製|三角形|幾何|貼圖|JS MiB|伺服器 MiB|CPU 核心|',
'|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for(const [stage,p,m] of groups)row([stage,p,m(a=>a.loadMs),m(a=>a.joinMs),m(a=>a.assetsMs),m(a=>a.frameCPUms.p95),m(a=>a.predictMs.p95),...['draws','triangles','geometries','textures','peakHeapMiB','serverRSSMiB','serverCores'].map(k=>m(a=>a[k]))])
report.push('','## 反應與同步','',
'每列為三輪中位數。啟動為腳本按下 W 到首次提交前移超過 1 mm 的車體畫面。確認為本端輸入封包送出至畫面提交時看到相同 ack 的間隔。兩者都未計入實體按鍵或螢幕顯示延遲。空格代表該輪工具沒有這項量測。','',
'|階段|人|啟動 ms|確認 p50|確認 p95|Ping p50|下行 KiB/s|上行 KiB/s|伺服器 Hz|更新 p95 ms|單步 p95 ms|快照年齡 p95|畫面與預測差 p95 m|位移殘差 p95 m|',
'|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
for(const [stage,p,m] of groups)row([stage,p,m(a=>a.firstMovementMs),m(a=>a.ack50),m(a=>a.ack95),m(a=>a.ping.median),m(a=>a.down),m(a=>a.up),m(a=>a.physicsHz),m(a=>a.intervalMs.p95),m(a=>a.stepMs.p95),m(a=>a.snapshotMs.p95),m(a=>a.displayGapM.p95),m(a=>a.residualM.p95)])
report.push('','下行與上行只計第一個客戶端遊戲資料。位移殘差以相鄰兩段小於等於 50 ms 的實際位移與等速外推位置之差估算，包含加速。快照與預測的差包含傳輸期間正常移動。長幀前後的回呼間隔與 JS 計時不能單獨判定作業系統、驅動或 GPU 是原因。未取得 GPU 使用率、顯存用量或客戶端整體 CPU 使用率。','',
'調整包含減少靜止物件更新、重用鏡頭運算物件及縮小駕駛預測碰撞候選。渲染尺寸、品質、房間上限、路線與場景人口設定維持。短測無法保證所有裝置與長時間皆有 60 FPS。詳見 [逐輪數值與長幀紀錄](performance.json)。','')
writeFileSync('vehicle-review/performance.md',report.join('\n'))
writeFileSync('vehicle-review/performance.json',JSON.stringify(all,null,2)+'\n')
console.log(all.length+' samples')
