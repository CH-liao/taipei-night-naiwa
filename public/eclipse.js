import {rangeTask} from './flight-range.js'
// Local coordinates shared by the HUD, sector builder and authority.
// Set the operator-side centre arm back into a service alcove. Rendering,
// walking, rays and the shoulder camera must share these support locations.
export function craneBaseX(side,row){
  return 1628+side*(side<0&&row===1?20:16)
}
export const berth={kind:'voidwalker',x:1628,y:-65,z:-1444,yaw:0}
// A second visitor may authenticate at the console while the pilot waits.
// A ship already moving through the hangar is no longer at the console berth.
export const atVoidBerth=v=>!!v?.hp&&!v.seats?.every(Boolean)&&
 Math.hypot(v.x-berth.x,v.z-berth.z)<=3&&Math.abs(v.y-berth.y)<=2
export const inVault=(x,z)=>Math.abs(x-berth.x)<32&&Math.abs(z-berth.z)<34
export const launchDuration=1.16
export const tunnelExit=-1340
export const inTube=(x,z)=>Math.abs(x-berth.x)<12&&z>=-1411&&z< -1330
export const phaseNames=['身分確認','啟動警示','供能纜線脫離','維修臂收回','磁力鎖釋放','虛空核心點火','反轉環加速','發射井展開']
export const areas=[
 [0,'接待大廳','自動飛船工廠','反重力組裝','維修機庫'],
 [7,'航太餐廳','主管辦公室','全息試飛','光學實驗室'],
 [14,'雷達指揮','全景觀測','試飛監控','衛星陣列'],
 [-8,'武器庫','雷射試場','裝甲測試','機甲裝配'],
 [-16,'生物培養','重力反轉','反物質核心','失敗實驗'],
 [-26,'時間扭曲','空間折疊','雙向蟲洞','深淵傳送'],
 [-65,'文明收藏','最高機密控制室','虛空供能','實驗機庫']
]
// Both rings face south. Convert the crossing point into the other
// frame with a half-turn, retaining exit height and unused travel.
export function demoClock(lab,t){
 const elapsed=lab?.slow?Math.max(0,Math.min(t,lab.slow)-(lab.slow-30)):0
 return t-(lab?.delaySum||0)-elapsed*.92
}
export const trainingGates=[{x:1548,y:-24,z:-1430},{x:1572,y:-24,z:-1461}]
// One captive sample rides the overhead rail, always clear of the player aisle.
export function samplePosition(lab,t){
 const end=lab?.sampleEnd??0
 const left=Math.max(0,end-t)
 const side=(lab?.sampleSide||0)^(left>1?1:0)
 const gate=trainingGates[side]
 return {x:gate.x+(side?-.9:.9),y:gate.y+.68,z:gate.z+2.6*Math.min(1,Math.abs(1-left))}
}
export function trainingCrossing(from,d,length,pad=0){
 if(from.y< -26||from.y> -22||from.x<1525||from.x>1595||!d.z)return
 for(const [i,a] of trainingGates.entries()){
  const dist=(a.z-from.z)/d.z
  if(dist<=0||dist>length)continue
  const dx=from.x+dist*d.x-a.x,y=from.y+dist*d.y
  if(Math.hypot(dx,y-a.y)>1.72-pad)continue
  const b=trainingGates[1-i]
  return {dist,exit:{x:b.x-dx,y,z:b.z-Math.sign(d.z)*.025},dir:{x:-d.x,y:d.y,z:-d.z}}
 }
}
export const consoles=[
 ['card',1572,7,-1418,'讀取主管行程'],
 ['badge',1586,7,-1437,'主管識別證'],
 ['override',1572,-26,-1418,'啟動折疊迴路'],
 ['breach',1548,-65,-1418,'切斷南鎖 · 觸發警報'],
 ['breaker',1548,-65,-1461,'北側備用門鎖'],
 ['open',1572,-65,-1418,'開啟最高機密機庫'],
 ['leave',1600,-65,-1444,'重啟西側艙門 · 步行返回'],
 ['wake',1614,-65,-1444,'啟動虛空核心'],
 ['roof',1560,22,-1444,'貨梯前往 2F',0,[1560,7,-1407]],
 ['mine',1516,0,-1444,'廢棄運輸井 → B2',0,[1516,-16,-1444]],
 ['switch',1514.4,-16,-1435,'操作道岔 · 抬升礦車'],
 ['switch',1514.4,-16,-1423,'操作道岔 · 抬升礦車'],
 ['mineExit',1516,-16,-1444,'返回山壁',0,[1516,0,-1444]],
 ['drain',1560,0,-1393,'排水維修井 → B1',0,[1560,-8,-1393]],
 ['fan',1547,-8,-1393,'洩壓閥 · 關閉排風機'],
 ['fan',1536,-8,-1393,'洩壓閥 · 關閉排風機'],
 ['vent',1560,-8,-1393,'返回排水口',0,[1560,0,-1393]],
 ['fold',1572,-8,-1418,'折疊門 → 3F',0,[1572,14,-1418]],
 ['foldBack',1572,14,-1418,'折疊門 → B1',0,[1572,-8,-1418]],
 ['testA',1548,-26,-1430,'測試門 A → B',0,[1572,-26,-1461]],
 ['testB',1572,-26,-1461,'測試門 B → A',0,[1548,-26,-1430]],
 ['gravity',1572,-16,-1418,'切換重力模式'],
 ['clock',1548,-26,-1418,'切換時間示範'],
 ['supply',1548,-8,-1461,'領取護甲補給'],
 ['reactor',1548,-16,-1461,'切換備用電源'],
 ['prototype',1584,-16,-1461,'原型機庫 · 備援門禁'],
 ['returnLab',1480,-16,-1444,'返回反物質核心'],
 ['tank',1548,-16,-1418,'打開生物培養艙'],
 ['line',1572,0,-1416,'啟動組裝線'],
 ['sim',1548,7,-1418,'全息試飛艙 · 啟動訓練']
]
export const labRows=[[1540,-1425],[1580,-1425],[1540,-1470],[1580,-1470]]
export const prototypeBay={x:1480,y:-16,z:-1444,w:48,d:76}
export const inPrototypeBay=(x,z)=>Math.abs(x-prototypeBay.x)<24&&Math.abs(z-prototypeBay.z)<38
export const backupDuration=45
export const prototypeDoor=[1584,-16,-1461]
export const returnDoor=[1480,-16,-1444]
export const inCenter=p=>p.x>1455&&p.x<1725&&Math.abs(p.z+1444)<64
// Inside the south-east partition only. The public aisle, freight lift
// and other floors must remain in ordinary gravity even during a pulse.
export const gravityRoom=p=>p.y>=-16.15&&p.y< -8.3&&p.x>1568.28&&p.x<1594.8&&p.z> -1435.73&&p.z< -1408.7
export const gravityNames=['正常','月球','反向','零重力','脈衝']
export const fieldMode=(mode,t)=>mode===4?(t%6<3?2:0):mode||0
export function labAction(p){
 if(!p?.hp||p.transit||p.transfer||p.x<1455||p.x>1665||Math.abs(p.z+1444)>56)return
 if(p.airborne){
  if(!p.vehicle&&gravityRoom(p))return consoles.find(([op,x,,z])=>op==='gravity'&&Math.hypot(p.x-x,p.z-z)<3)
  return
 }
 if(p.vehicle){
  if(!p.seat&&p.y< -3&&p.y> -18&&inPrototypeBay(p.x,p.z)&&['ufo','ufo2','invert'].includes(p.kind))return ['eject',0,0,0,'空間彈射起飛']
  if(p.kind==='voidwalker'&&!p.seat&&inVault(p.x,p.z)&&p.y< -52)return ['launch',0,0,0,'空間發射門']
  return
 }
 return consoles.find(([,x,y,z])=>Math.abs(p.y-y)<2&&Math.hypot(p.x-x,p.z-z)<3)
}
// The scanner lane is optional. Its phase comes from the shared simulation clock.
export const scanGates=[1576,1580,1584]
export const scanHeight=(i,t)=>1.62+.49*Math.sin(t*2.2+i*2.1)
export const inScanLane=p=>p.hp>0&&!p.vehicle&&p.y>=-8.1&&p.y< -3&&p.x>=1571&&p.x<=1589&&Math.abs(p.z+1415)<2.5
export function labHint(p,time,v){
 if(inScanLane(p))return '雷射試場 · 西側藍線起跑，蹲下等光柵升高，再向東穿越三道光柵'


 if(p.y< -50&&inVault(p.x,p.z)){
  if(p.startEnd>time)return phaseNames[Math.max(0,8-Math.ceil(p.startEnd-time))]+' · '+Math.ceil(p.startEnd-time)+' 秒'
  if(p.vehicle&&v?.launchAt)return '空間發射門 · 鎖定出口中'
  if(p.vehicle&&p.seat)return '副駕席 · 等待駕駛發射　F 離座'
  if(p.vehicle)return 'Ctrl 垂直發射　前進走水平通道　E 空間發射門'
 }
 const q=labAction(p)
 const left=Math.ceil((p.lab?.backup||0)-time)
 if(p.y< -58&&!p.vehicle&&!q&&p.lab?.vaultEnd>time)return '金色通道 · '+(p.x<1596?'向東進入機庫':'可選路線 · 西側出口')+'　'+Math.ceil(p.lab.vaultEnd-time)+' 秒'
 if(q?.[0]==='tank'&&p.lab?.bio>time)return '生物隔離中 · 靠側門撤離　'+Math.ceil(p.lab.bio-time)+' 秒'
 const op=q?.[0],seconds=end=>Math.ceil(end-time)+' 秒'
 if(p.pass&&['badge','card','override','breach','breaker'].includes(op))
   return (op==='card'&&p.readSchedule?'主管行程已讀取 · ':'')+'已有 B4 權限 · '+(p.y< -58?'前往機庫控制台':'搭貨梯前往 B4')
 if(op==='card'&&p.nextLab==='badge'&&p.taskEnd>time)return '主管行程已讀取 · 前往東側檔案室　'+seconds(p.taskEnd)
 if(op==='override'&&p.taskEnd>time&&['testA','testB'].includes(p.nextLab))return '迴路已啟動 · 前往測試門 '+(p.nextLab==='testA'?'A':'B')+'　'+seconds(p.taskEnd)
 if(op==='breach'&&p.nextLab==='breaker'&&p.taskEnd>time)return '南鎖已切斷 · 前往北側門鎖　'+seconds(p.taskEnd)
 if(op==='breaker'&&!(p.nextLab==='breaker'&&p.taskEnd>time))return '先切斷南側門鎖'
 if(op==='supply'&&p.labKitUntil>time)return '已領取補給 · '+seconds(p.labKitUntil)+'後補充'
 if(op==='switch'&&p.lab?.switch>time)return '礦車已抬升 · 通道開放　'+seconds(p.lab.switch)
 if(op==='fan'&&p.lab?.fan>time)return '排風已停止 · 通道開放　'+seconds(p.lab.fan)
 if(op==='clock')return p.lab?.slow>time?'慢速播放中 · E 恢復正常　'+seconds(p.lab.slow):'正常播放中 · E 啟動慢速示範'
 if((op==='open'||op==='leave')&&p.lab?.vaultEnd>time&&!p.lab.vaultOpen)return '防爆門開啟中'
 if(op==='leave'&&p.lab?.vaultOpen)return '西側艙門已開 · 步行返回　'+seconds(p.lab.vaultEnd)
 if(q?.[0]==='badge'&&!(p.nextLab==='badge'&&p.taskEnd>time))return '先到南側辦公室讀取主管行程'
 if((q?.[0]==='open'||q?.[0]==='wake')&&!p.pass)return '需要權限 · 請到 2F 主管辦公室取證'
 if(q?.[0]==='open'&&p.lab?.vaultOpen)return '防爆門已開 · 沿金色地線進入'
 if(q?.[0]==='wake'&&v&&!atVoidBerth(v))return '穿梭艦已離庫、滿座或重製中'
 if(q?.[0]==='wake'&&p.voidAccess&&(!v||v.generation===p.voidAccess))return '已完成解纜 · 走近穿梭艦按 F'
 if(q?.[0]==='wake'&&v?.startEnd)return 'E 驗證本次登艦權限'
 if(q?.[0]==='line'){
   if(p.lab?.line>time)return '組裝進度 · '+Math.ceil(p.lab.line-time)+' 秒'
   if(p.lab?.queued)return '組裝完畢 · 等待原型機庫淨空及補機時間'
   if(p.lab?.delivered>time)return '已交付 · 前往 B2 原型機庫'
   if(p.lab?.inspected>time)return '機庫已有飛船 · 本次完成試組裝'
 }
 if(q?.[0]==='sim'&&p.lab?.demoEnd>time)return rangeTask(p.lab)+'　E 換模式　命中 '+(p.lab.score||0)+' 次'
 if((q?.[0]==='testA'||q?.[0]==='testB')&&(!(p.taskEnd>time)||p.nextLab!==q[0]))return 'E '+q[4]+'　蹲下按 E 運送試驗箱　可向環內投擲'
 if(q?.[0]==='testB'&&p.nextLab==='testB')return '失去的七秒 · 瞄準東側金色接收器　E 回傳光束　'+Math.ceil(p.taskEnd-time)+' 秒'
 if(q?.[0]==='eject')return 'E 彈射至地面試飛區'
 if(q?.[0]==='gravity'&&left>0)return '備用電源 · 重力控制停機 '+left+' 秒'
 if(q?.[0]==='gravity'||!q&&gravityRoom(p)&&p.lab?.gravity){
  const mode=p.lab?.gravity||0
  const keys=mode===3?'　空白上升／C 下降':mode===2||mode===4?'　按住 C 下降':''
  return (q?'E 切換重力 · ':'重力實驗 · ')+gravityNames[mode]+keys
 }
 if(q?.[0]==='reactor')return left>0?'E 恢復主電源 · 備援門禁開放 '+left+' 秒':'E 切換備用電源 · 解除東側機庫封鎖'
 if(q?.[0]==='prototype')return left>0?'E 進入地下原型機庫 · '+left+' 秒':'門禁鎖定 · 往西尋找備用電源'
 if(q)return 'E '+q[4]+(q[5]?' · '+q[5]+' 秒':'')
 if(p.y>=-16.1&&p.y< -9&&p.x>1512&&p.x<1525&&Math.abs(p.z+1433)<16)return p.lab?.switch?'道岔開放 · 北端吊籠／南端 B2':p.z> -1429?'西側復歸道岔 · 向北出井':'沿軌道向南找道岔'
 if(p.y>=-8.1&&p.y< -2&&p.x>1528&&p.x<1564&&Math.abs(p.z+1395)<7)return p.lab?.fan?'排風已停 · 東端吊籠／西端 B1':p.x<1541?'內側洩壓閥 · 向東出井':'沿管道向西找洩壓閥'
 if(p.y< -3&&p.y> -18&&inPrototypeBay(p.x,p.z))return '地下原型機庫 · 靠近飛碟按 F 登艦　中央控制台返回'
 if(p.x>1525&&p.x<1595&&Math.abs(p.z+1444)<40&&!p.vehicle){
  const i=areas.findIndex(([y])=>Math.abs(p.y-y)<2)
  if(i<0)return
  if(i===4&&left>0)return '備用電源 '+left+' 秒　東側門禁 '+Math.round(Math.hypot(p.x-1584,p.z+1461))+' m · 重力實驗暫停'
  const level=i<3?(i+1)+'F':'B'+(i-2)
  if(!p.pass&&p.taskEnd>time){
    const target=consoles.find(c=>c[0]===p.nextLab)
    if(target&&Math.abs(p.y-target[2])<3)return level+' · '+target[4]+'　'+Math.round(Math.hypot(p.x-target[1],p.z-target[3]))+' m　'+Math.ceil(p.taskEnd-time)+' 秒'
  }
 const key=p.pass?(level==='B4'?'東側機庫控制台':'B4 東側機庫控制台'):'通行卡 · 2F 主管辦公室與東側檔案室'
  return level+' · '+key+' · 貨梯 '+Math.round(Math.hypot(p.x-1560,p.z+1407))+' m'
 }
}
