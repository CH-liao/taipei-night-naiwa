// Compile existing local evidence only. Do not reconfigure or start a game.
import {readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {chassis} from '../public/driving.js'
import {stations} from '../public/gunnery.js'
import {armor} from '../mounted-guns.js'

const read=name=>JSON.parse(readFileSync('evidence/'+name,'utf8'))
const root='evidence/motion-browser/',dest='docs/handoff/'
const source=readdirSync(root).filter(n=>n.endsWith('.json')).map(file=>({file,...read('motion-browser/'+file)}))
  .sort((a,b)=>a.recorded.localeCompare(b.recorded))
const fmt=(x,n=3)=>x==null?'—':Number(x.toFixed(n))
const table=(titles,rows)=>['| '+titles.join(' | ')+' |','|'+titles.map(()=>'---').join('|')+'|',
  ...rows.map(row=>'| '+row.join(' | ')+' |')].join('\n')
const kinds={armor:'坦克',jump:'跑跳',turn:'連彎',road:'高架'}
const timed=source.filter(r=>r.samples.kind in kinds&&!r.samples.events.images)
const perf=timed.map(({samples:s,ready,all:a,file,transitions:t,diagnostics:b})=>[
  file.slice(0,-5),ready&&s.expected===1&&a.maxPlayers===1&&s.width===1280&&s.height===800&&s.quality==='mid'&&
    s.dpr===1.5&&!b.unfocusedFrames?'是':'否',t[0]?.weather,a.fps,a.low1,a.low01,a.frameMs.p95,a.frameMs.p99,a.frameMs.max,
  a.over33_3,fmt(a.heapBytes?.max/1048576,1),a.frameCPUms.mean,s.joinMs,s.trace.firstMovementMs??'—',
  b.summary.drawResidualM?.max??'—',s.events.mounted??s.events.shots])
const before=read('dynamics/before.json'),after=read('dynamics/final.json')
const roadA=read('dynamics/before-trials.json'),roadB=read('dynamics/after-trials.json')
const pair=(a,b,n=2)=>fmt(a,n)+' → '+fmt(b,n)
const rows=after.all.map(b=>{
  const a=before.all.find(v=>v.kind===b.kind)
  const bench=f=>f.runs[0].find(v=>v.kind===b.kind)
  const [u,v]=[bench(roadA),bench(roadB)]
  const onset=x=>Math.max(...x.combinations.filter(c=>!c.brake).map(c=>c.first))
  const hits=x=>x.sweeps.filter(s=>s.penetration).length
  const c=chassis[b.kind]
  return [b.kind,c.mass,fmt(c.height),fmt(c.rack),fmt(c.lock),pair(a.radius.r,b.radius.r),
    pair(onset(a),onset(b)),pair(a.seconds,b.seconds),pair(a.stop,b.stop),pair(u.slalomSlip,v.slalomSlip,3),
    pair(u.wetSlip,v.wetSlip,3),pair(hits(a),hits(b))]
})
const fleet=read('art/fleet.json').rows
const inventory=fleet.map(({kind:k,name,route:r})=>[k,name,stations[k]?.gun.name??'—',r.delivery&&r.boarded&&r.active?'通過':'失敗',
  r.onset,fmt(r.speed),fmt(r.steering),fmt(r.yaw),fmt(r.travel),r.contacts.length])
const arms=fleet.filter(v=>v.service).map(({kind:k,service:s,route:r,impacts:c,range:d,blocked:b})=>{
  const hit=i=>i.touched&&!i.overlap&&!i.turnedOver&&i.driver?i.loss:'異常'
  return [k,r.precise?'是':'否',fmt(r.traverse),r.shots.length,fmt(r.shots[0].speed),fmt(d.metres),d.loss,d.confirmations,
    b?b.shots:'—',Object.values(s.losses).join('/'),hit(c.sedan)+'/'+c.sedan.otherLoss,hit(c.pole),hit(c.wall),
    s.retained&&s.exited&&s.reboarded&&s.recall&&s.driven?'通過':'失敗']
})
const ox=read('ox/before.json'),feet=read('ox/after.json')
const gait=feet.filter(v=>v.hz===60).map(b=>{
  const a=ox.find(v=>v.route===b.route&&v.hz===60)
  return [b.route,pair(a.pairs,b.pairs),pair(a.p50,b.p50,3),pair(a.p95,b.p95,3),pair(a.max,b.max,3)]
})
const jumps=['before','last'].flatMap(k=>{
  const set=read('jump/'+k+'.json')
  return [15,24,30,60,90,120].map(f=>{
    const runs=set.filter(b=>b.hz===f),peak=field=>fmt(Math.max(...runs.map(b=>b[field])),5)
    return [k,f,runs.length,runs.filter(b=>b.ups!==2||b.lands!==2||b.reverse).length,
      peak('first'),peak('high'),peak('vy'),peak('maxStep'),peak('correction')]
  })
})
const passages=['before','final'].map(k=>read('dynamics/'+k+'-passages.json'))
const passageRows=rows.map(([kind])=>{
  const [initial,final]=passages.map(set=>set.filter(p=>p.kind===kind))
  const outcome=p=>p.completed?'過':'停'
  const count=(set,name)=>set.filter(p=>p[name]).length
  return [kind,...final.map(p=>outcome(initial.find(z=>z.name===p.name))+' → '+outcome(p)),
    ...['roll','overlap'].map(k=>pair(count(initial,k),count(final,k)))]
})
const sections=[
'# 台北夜線・單人量測明細',
'## 內建瀏覽器前景量測',
'只含未錄影的四條量測路線，依紀錄時間排序。檔名 1 是首批含早期連彎探測，2 是加入逐幀本機姿勢後的複測。合格欄核對前景、單一玩家、1280 × 800、mid、DPR 1.5、階段完整。第 1 批只有高架記錄到起步時間。起步從按下 W 到送出第一個可見位移的繪製，未包含實體螢幕掃描。殘差為相鄰幀各不超過 50 ms 時的等速外推差，含真實加減速。JS 堆為瀏覽器估算。低分位以最慢的 ceil(n × 比例) 個幀間隔平均換算。所有原始與長幀資料在 evidence/motion-browser 同名 JSON。',
table(['檔名','合格','天候','FPS','1%','0.1%','P95 ms','P99 ms','最長 ms','>33.3','峰值 MiB','CPU ms','入房 ms','起步 ms','殘差 m','開火'],perf),
'## 全目錄的獨立訪客交付',
'每款從召喚事件指定上車點按互動，持續 36 個 30 Hz 步驟，後半段轉向。速度、轉向輸入後的舵量與偏航為最大絕對值，距離為相對起點的最大位移，接觸為途中實際碰撞事件。',
table(['代碼','名稱','武器','召喚登車啟動','起步步數','速 m/s','舵量','偏航 rad','位移 m','接觸'],inventory),
'## 八款武裝載具實測',
'精瞄記錄權威輸入及追蹤狀態。獨立方位為局部最大轉角，機身固定掛點只有有限角度。射距與扣血來自另一組正前方轎車測試。貼牆只測三款地面砲座。四類耗損依序為基礎 40 的普通、爆炸、重擊、碰撞。撞車為本車／轎車耗損，撞柱撞牆為本車耗損。這三項均驗證無殘留重疊、未翻覆、仍在座。末欄包含歸零續駛、離座、重登、回收及重召。',
table(['載具','精瞄','方位 rad','射數','開火 m/s','射距 m','扣血','確認數','貼牆射數','耗損','撞車','撞柱','撞牆','重召'],arms),
'## 地面車輛的同條件比較',
'箭頭由基準指向專項。轉向反應為無手煞各方向從輸入到首次非零偏航的最長時間。半徑採低速半圓最大縱向偏移，加速到 min(15 m/s, 80% 車型極速)，再量測腳煞停止距離。乾濕量為相同 S 彎測得的滑動指標。穿透逐款含六種顯示頻率及兩側細柱，包含初始已有局部交疊的高車。質量與重心採遊戲設定。',
table(['車','kg','重心 m','轉向速率','鎖角係數','半徑 m','反應 ms','加速 s','煞停 m','乾地','濕地','穿透/12'],rows),
'## 六段地面通行測試',
'每段重新設定起點並使用單人權威車步進。未加入交通車，停代表在時間內未通過，末兩欄為有翻覆或有框體重疊的路段數。地下車道倒車進入，semi 超過入口淨高，預期停在入口。原始資料見 evidence/dynamics/*-passages.json。',
table(['車','高架','橋樑','隧道','地下','快速道路','窄道','翻覆','重疊'],passageRows),
'## 牛來支撐腳的逐幀滑動',
'60 Hz，僅比較同一支撐腳連續接地的樣本。零值依表格精度四捨五入。六種頻率的原始座標在 evidence/ox。',
table(['動作','接地對數','中位 mm','P95 mm','最大 mm'],gait),
'## 連跳重播',
'每組兩跳，三種往返延遲各有一般和突發長幀兩條路線。最大移動含整段長幀正常路程。垂直殘差按重力與前幀速度推算。異常計一次路線內起落次數不符或下墜時反向。',
table(['版本','Hz','路線','異常','最慢離地 ms','最高 m','上升 m/s','最大移動 m','垂直殘差 m'],jumps),
'## 各級裝甲倍率',
table(['車','普通','爆炸','重擊','碰撞','衝量','乘員'],Object.entries(armor).map(([k,a])=>[k,...Object.values(a)]))
]
mkdirSync(dest,{recursive:true})
writeFileSync(dest+'vehicle-motion-metrics.md',sections.join('\n\n')+'\n')
console.log({timed:perf.length,inventory:inventory.length,arms:arms.length,road:rows.length,feet:gait.length})
