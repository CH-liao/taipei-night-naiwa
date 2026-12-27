// Headless, in-process trials of the shipping server, flight integrator and
// packed wire format. The positions are isolated test fixtures, no profiles.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {command} from '../missions.js'
import {craftSpecs,seatPose,marine} from '../public/rules.js'
import {navigate,parkedCraft,touchdown,boundaryGuide} from '../public/flight.js'
import {delta,unpack,stepSeconds as dt,wireNumber} from '../public/sync.js'
import {water,airBounds,bounds,ground} from '../public/map.js'

const {PI,abs,round,min,max,sin,cos,hypot}=Math
const river=water[0]
const ids={heli:'B01',jet:'B02',hoverbike:'B03',boat:'B04',stealth:'C09',gunship:'C10',
  bizjet:'C11',tandem:'C12',vtol:'C13',skycar:'C14',jetpack:'C15',maglev:'C16',
  jetski:'D17',yacht:'D18',catamaran:'D19',sub:'D20'}
const go={z:1,sprint:true},lift={...go,jump:true,brake:true}
const noop=()=>{},advance=()=>true
const fixed=k=>k==='jet'||!!craftSpecs[k].runway
const fresh=(kind,pose={})=>parkedCraft({kind,...(marine(kind)?
  {x:river.x,z:15,y:river.y,yaw:0}:{x:300,z:-940,y:0,yaw:PI/2}),...pose},231)
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const round2=v=>round(v*100)/100
const height=v=>v.y-ground(v.x,v.z,v.y)
function run(v,input,ticks=1,others=[],impact=noop){
  for(let i=0;i<ticks;i++)navigate(v,input,dt,others,impact,advance)
  assert.ok(Number.isFinite(v.x+v.y+v.z+v.speed+v.yaw))
  return v
}
function cruise(kind){
  const sea=marine(kind),mag=kind==='maglev'
  const v=fresh(kind),start={...v},times=[null,null,null],targets=[50,100,200]
  if(kind==='skycar')v.mode=1
  let air=0,distance=0,top=0,up=0,low=Infinity,high=-Infinity
  for(let j=1;j<=269;j++){
    if(j===50&&kind==='vtol')v.mode=1
    run(v,sea||mag||air&&height(v)>45?go:lift)
    if(!sea&&!air&&height(v)>.1){
      air=j*dt
      distance=dist(v,start)
    }
    const speed=abs(v.speed)*3.6
    for(let i=0;i<3;i++)if(!times[i]&&speed>=targets[i])times[i]=round2(j*dt)
    top=max(top,speed)
    up=max(up,v.vy)
    low=min(low,v.y-river.y)
    high=max(high,v.y-river.y)
  }
  const turn=structuredClone(v)
  run(turn,{...go,x:-1},18)
  const spin=turn.spin*180/PI
  const slide=abs(turn.lateral)
  const coast=structuredClone(v)
  run(coast,{},15)
  const brake=structuredClone(v)
  run(brake,sea||mag?{brake:true}:{z:-1},15)
  assert.ok(top>30&&spin>0,kind+' low speed or no steering')
  assert.ok(brake.speed<v.speed&&coast.speed<v.speed,kind+' braking')
  const result=[...times,round2(top),round2(spin),round2(slide),round2(v.speed-coast.speed),round2(v.speed-brake.speed)]
  return {result,air:round2(air),distance:round2(distance),up:round2(up),heave:round2(high-low)}
}
function flying(k){
  const s=craftSpecs[k],mag=k==='maglev'
  const hold=fresh(k)
  if(k==='skycar')hold.mode=1
  const runway=fixed(k)
  run(hold,runway?{z:.12}:{jump:true},90)
  const hover=runway?hold.speed:hold.y
  assert.ok(hover>0&&(!runway||hold.grounded),k+' taxi or hover')
  if(!runway){
    run(hold,{},84)
    const start=hold.y
    run(hold,{},30)
    assert.ok(abs(hold.y-start)<.02,k+' trim')
  }
  const edge=fresh(k,{x:mag?940:airBounds.maxX-61,z:-940})
  Object.assign(edge,{speed:s.speed,y:mag?.39:65,grounded:false,mode:k==='skycar'?1:0,deploy:k==='skycar'?1:0})
  let turn=false
  for(let j=0;j<210;j++){
    run(edge,go)
    if(boundaryGuide(edge)?.turning)turn=true
    assert.ok(edge.x<=(mag?bounds:airBounds).maxX,k+' escaped world')
  }
  if(mag){
    run(hold,{crouch:true},90)
    assert.ok(hold.grounded)
    return [round2(hover),'-','貼地',0,'-',turn?'迴轉':'限位']
  }
  // Begin a flare from 1.4 m and pulse descent to keep a 2 m/s sink rate.
  const safe=fresh(k,{y:1.4})
  Object.assign(safe,{grounded:false,speed:runway?29:0,mode:k==='skycar'?1:0,deploy:k==='skycar'?1:0})
  let normal
  for(let i=0;i<100&&!safe.grounded;i++){
    run(safe,{z:runway?.7:0,crouch:safe.vy> -1.9},1,[],(n,u,h)=>{if(h)normal=h})
  }
  assert.ok(safe.grounded&&normal?.damage===0,k+' no safe landing')
  const fall=fresh(k,{y:1.27})
  Object.assign(fall,{grounded:false,bank:.27,vy:-14,speed:runway?30:0,gear:0})
  let hard
  run(fall,{crouch:true},27,[],(n,u,h)=>{if(h)hard=h})
  assert.ok(hard?.damage>0,k+' no hard contact')
  const forced=fresh(k,{y:3})
  Object.assign(forced,{grounded:false,vy:-4,speed:runway?9:4,gear:0})
  let emergency
  run(forced,null,78,[],(n,u,h)=>{if(h)emergency=h})
  assert.ok(forced.grounded&&emergency,k+' no forced landing')
  let recover='—'
  if(runway||k==='vtol'){
    const v=fresh(k,{y:85})
    Object.assign(v,{grounded:false,vy:13,speed:8})
    if(k==='vtol')v.mode=v.deploy=1
    run(v,lift)
    assert.ok(v.stall)
    for(let i=1;i<90;i++){
      run(v,lift)
      if(!v.stall){recover=round2(i*dt);break}
    }
    assert.ok(recover!=='—',k+' stall')
    if(runway)assert.ok(touchdown({...safe,gear:0},3).damage>0)
  }
  return [round2(hover),recover,emergency.damage,normal.damage,hard.damage,turn?'迴轉':'限位']
}
function hangar(kind){
  const s=craftSpecs[kind],v=fresh(kind,{x:717,z:-748,yaw:0})
  let hit=false
  for(let j=0;j<360&&v.z< -720;j++)run(v,{z:min(.8,5/(s.speed*.8))},1,[],()=>hit=true)
  if(hit||v.z< -720)return '受阻'
  for(let j=0;j<460&&v.z> -747;j++)run(v,{z:-.72},1,[],()=>hit=true)
  return hit||v.z> -747?'無法離庫':'進出'
}
function voyage(k){
  const v=fresh(k)
  const side=river.x+river.w/2,d=craftSpecs[k].d
  const approach=fresh(k,{x:side-d*.5-5,yaw:PI/2})
  let speed=0
  for(let j=0;j<270&&!approach.aground;j++){
    run(approach,{z:.33})
    speed=max(speed,approach.speed)
  }
  assert.ok(approach.aground&&abs(approach.speed)<.001,k+' shoal')
  const gap=side-approach.x-d/2
  run(approach,{z:-1},45)
  assert.ok(!approach.aground&&side-approach.x-d/2>gap+.5,k+' reverse off shelf')
  const target=fresh(k,{z:v.z+13+d})
  target.id='blocker'
  let impact
  run(v,go,210,[target],(n,u)=>{if(u===target)impact??=n})
  assert.ok(impact>2,k+' no hull contact')
  const level=fresh(k)
  let hi=-Infinity,lo=Infinity
  for(let j=0;j<180;j++){
    run(level,{})
    hi=max(hi,level.y);lo=min(lo,level.y)
  }
  assert.ok(abs(level.y-river.y)<.4,k+' afloat')
  const row=[round2(speed),round2(gap),round2(impact),round2(100*(hi-lo))]
  if(k==='sub'){
    run(level,{crouch:true},180)
    const depth=river.y-level.y
    run(level,{jump:true},32)
    run(level,{},31)
    const start=level.y
    run(level,{},60)
    const neutral=abs(level.y-start)
    let t=0
    while(!level.grounded&&t<260){run(level,{jump:true});t++}
    assert.ok(depth>10&&level.grounded&&neutral<.01)
    row.push(round2(depth),round2(neutral),round2(t*dt))
  }else row.push('—','—','—')
  return row
}

function transfer(kind){
  const world=new World(),v=fresh(kind),sea=marine(kind)
  world.craft.push(v)
  const pilot=world.add('craft-pilot','駕駛')
  world.board(pilot,v,0)
  const rider=v.seats.length>1?world.add('craft-guest','乘客'):null
  if(rider)world.board(rider,v,1)
  const peers=[{},{}]
  let bytes=0,samples=0,worst=0,prior
  const sync=()=>{
    const body={...v};delete body._
    const frame={craft:[body]}
    const packet=JSON.stringify({...delta(frame,prior,1,true),steps:1,full:!prior},wireNumber)
    prior=unpack({...structuredClone(frame),full:true},{})
    const [a,b]=peers.map(p=>unpack(JSON.parse(packet),p).craft.get(v.id))
    bytes+=Buffer.byteLength(packet)
    samples++
    assert.deepEqual(a,b)
    assert.deepEqual(v.seats,a.seats)
    for(let i=0;i<v.seats.length;i++)if(v.seats[i]){
      const l=seatPose(v,i),r=seatPose(a,i)
      worst=max(worst,hypot(l.x-r.x,l.y-r.y,l.z-r.z))
    }
  }
  world.step(dt)
  if(kind==='skycar')v.mode=1
  sync()
  const controls=sea||kind==='maglev'?go:lift
  for(let j=0;j<114;j++){
    world.input(pilot.id,controls)
    if(kind==='yacht')world.input(rider.id,{z:-1,yaw:0})
    world.step(dt)
    if(j%3===0)sync()
  }
  if(kind==='yacht')assert.ok(v.deck?.[1]?.[2]<-1)
  assert.equal(v.seats[0],pilot.id)
  const dropped=world.disconnect(pilot.id)
  assert.equal(dropped.vehicle,null)
  assert.equal(v.seats[0],null)
  sync()
  if(rider){
    world.act(rider.id,'takeOver')
    assert.equal(v.seats[0],rider.id,kind+' passenger takeover')
    world.step(dt)
    sync()
  }
  assert.ok(worst<.01)
  let wet='—'
  if(sea){
    const skipper=rider??world.add('crew','替班')
    if(!rider)world.board(skipper,v,0)
    world.act(skipper.id,'rescue')
    assert.ok(skipper.swimming&&!skipper.vehicle,kind+' river exit')
    wet='游泳'
    sync()
  }
  return [rider?'接管':'單座',wet,samples,round2(bytes/samples),round2(worst*1000)]
}
function seatTrial(kind){
  const w=new World(),p=w.add('pilot','測試')
  p.garage=[kind]
  command({world:w},p.id,'callCraft',kind)
  const v=w.craft.find(v=>v.summoned&&v.owner===p.id)
  const {x,y,z,name}=w.events.findLast(e=>e.type==='craftDelivery'&&e.id===p.id)
  function board(a){
    Object.assign(a,{x,y,z,yaw:Math.atan2(v.x-x,v.z-z)})
    w.act(a.id,'enter')
    assert.equal(a.vehicle,v.id,kind+' marker')
  }
  board(p)
  for(let j=0;j<24;j++)w.step(dt)
  w.act(p.id,'enter')
  assert.ok(!p.vehicle&&!p.swimming&&!p.parachute&&p.hp>0,kind+' parked exit')
  for(let j=0;j<24;j++)w.step(dt)
  w.act(p.id,'enter')
  assert.equal(p.vehicle,v.id,kind+' unassisted reentry')
  const riders=Array.from({length:v.seats.length-1},(_,j)=>w.add('rider'+j,'乘客'+j))
  for(const a of riders)board(a)
  for(let j=0;j<24;j++)w.step(dt)
  assert.deepEqual(v.seats,[p.id,...riders.map(a=>a.id)])
  const mate=riders.at(-1)
  if(!mate)return [name,'進出再上',1,'—']
  w.disconnect(p.id)
  w.act(mate.id,'takeOver')
  for(let j=0;j<30;j++){
    w.input(mate.id,{z:1})
    w.step(dt)
  }
  assert.equal(v.seats[0],mate.id)
  assert.equal(v.seats.at(-1),null)
  assert.ok(v.speed>0,kind+' no power after takeover')
  return [name,'進出再上',riders.length+1,round2(v.speed*3.6)]
}
function evacuation(kind){
  if(kind==='maglev')return ['貼地','—']
  const sea=marine(kind),sub=kind==='sub'
  const w=new World(),p=w.add('rider','逃生')
  const v=fresh(kind,{y:sea?river.y-(sub?8:0):24})
  w.craft.push(v)
  w.board(p,v,0)
  v.grounded=sea&&!sub
  v.speed=sea?11:29
  if(kind==='skycar')v.deploy=v.mode=1
  const input={z:sea?.75:kind==='jetpack'?.2:.9}
  for(let j=0;j<30;j++){
    w.input(p.id,input)
    w.step(dt)
    if(j===23){
      w.act(p.id,'enter')
      assert.ok(p.exitConfirm&&p.vehicle===v.id)
    }
  }
  if(sub)assert.ok(v.y<river.y-7)
  w.act(p.id,'enter')
  assert.ok(!p.vehicle&&(sea?p.swimming:p.parachute),kind+' emergency exit')
  if(sea)w.act(p.id,'rescue')
  let ticks=0
  while(ticks<260&&(p.swimming||p.parachute)){
    w.input(p.id,{})
    w.step(dt)
    ticks++
  }
  assert.ok(p.hp===100&&!p.rescue&&!p.swimming&&!p.parachute&&!p.vehicle&&abs(height(p))<.01,kind+' escape')
  return [sea?sub?'潛航逃生接駁':'游泳接駁':'開傘降落',round2(ticks*dt)]
}
function trial(){
  const acceleration=[],air=[],sea=[],wire=[],seats=[]
  for(const [k,id] of Object.entries(ids)){
    const name=id+' '+craftSpecs[k].name
    const run=cruise(k)
    acceleration.push([name,...run.result])
    if(marine(k))sea.push([name,run.heave,...voyage(k)])
    else{
      const result=hangar(k)
      assert.equal(result,'進出',name+' '+result)
      air.push([name,run.air,run.distance,run.up,...flying(k),result])
    }
    wire.push([name,...transfer(k)])
    seats.push([name,...seatTrial(k),...evacuation(k)])
  }
  return {acceleration,air,sea,wire,seats}
}

const runs=Array.from({length:3},trial)
assert.deepEqual(runs[0],runs[1])
assert.deepEqual(runs[0],runs[2])
const {acceleration,air,sea,wire,seats}=runs[0]
function table(columns,rows){
  const labels=columns.split('|')
  for(const row of rows)assert.equal(row.length,labels.length)
  return [labels,labels.map(()=>'---'),...rows].map(r=>'| '+r.map(v=>v??'—').join(' | ')+' |').join('\n')
}
const output=[
  '# 飛行與水面載具實測',
  '以 Node '+process.version+' 執行 `node tools/craft-trials.js`。測試採用遊戲的 navigate、World.craftStep、角色與封包程式，離線建立獨立場景。每個項目重跑三次，三次輸出一致。下表提供模擬秒數與量測值，未計入瀏覽器渲染或外部網路延遲。',
  '## 加減速、側移與轉向',
  '從靜止全力前進 269 個伺服器步長，每步 1/30 秒。空中組先爬升，約 45 公尺改為平飛。VTOL 在第 50 步切換巡航。記錄首次達標秒數、該路段最高時速、全舵 0.6 秒後角速度和側向速度。另由同一狀態放開油門或制動 0.5 秒。空中採反推減速，船艇與磁浮車採煞車。「—」代表未達門檻或不適用。',
  table('編號與名稱|至 50 秒數|至 100 秒數|至 200 秒數|最高 km/h|偏航 °/s|側移 m/s|滑行減速 m/s|制動減速 m/s',acceleration),
  '## 起降與機庫',
  '離地以超過 0.1 公尺計。升速取爬升峰值，定點欄為垂直起飛三秒後高度，固定翼為小油門滑行速度。懸停組再鬆開升降、確認穩定後一秒內漂移低於 2 公分。固定翼與巡航模式的垂直起降機以 8 m/s 空速、13 m/s 上升速度觸發失速，量至解除警告。迫降、正常與重摔依序測試 3 公尺高度失去駕駛、1.4 公尺低速脈衝下降、1.27 公尺傾斜並以 14 m/s 下墜，表列首次觸地扣除的耐久值。邊界從接近東側邊界測試七秒，機庫於松山首座庫由北側滑入並倒退離開。磁浮機車僅貼地行駛。',
  table('載具|離地 s|離地前進 m|升速 m/s|定點 m 或滑行 m/s|失速恢復 s|迫降|正常|重摔|邊界|機庫',air),
  '## 河道',
  '於河心下水。記錄加速至高速全程的水線高低差，並另測靜置六秒的高低差。海風快艇的水線受限，船身姿態會變動。再由距岸 5 公尺處以 33% 油門朝東靠岸，確認在淺水停止且倒車 1.5 秒可脫離。另與前方淨距 13 公尺的同型船碰撞，記錄首次碰撞速度。潛艇下潛六秒，離底後鬆開升降測定深兩秒，再上浮。',
  table('載具|航行高低差 m|抵岸前最高 m/s|停岸間隙 m|船碰速度 m/s|靜置高低差 cm|最深 m|定深誤差 m|上浮 s',sea),
  '## 駕駛斷線、乘客與狀態同步',
  '以伺服器駕駛 114 步，每三步編碼一次單載具封包，另發送初始、斷線與換座狀態。兩份獨立解碼結果逐次核對，位置誤差為有效座位的最大三維距離。多人座艙實際執行斷線與乘客接管，遊艇乘客另於移動中在駕駛台走動。水上組再緊急離座，確認進入游泳狀態。此試驗不含真實網路傳輸或多分頁。',
  table('載具|駕駛斷線後|離船|封包數|每包平均 B|最大座位誤差 mm',wire),
  '## 交車、滿座接管與緊急離座',
  '獨立測試訪客取得載具所有權後，透過伺服器召喚，從實際交車標記按 F 上車，停 0.8 秒按 F 下車。原地再過 0.8 秒按 F 重新進入同一載具。多座款逐一從同一標記按 F 坐滿，駕駛斷線後由最後一席按 K 接管，記錄持續前進一秒後的時速。',
  '另在機場上空 24 公尺、河心水面或水下 8 公尺的移動載具中，觸發 F 提示，等 0.2 秒再按 F，確認開傘或進入游泳狀態。游泳者另按 U 等待接駁。統計從離座至平安落地或抵岸的時間，確認生命值仍為 100。磁浮機車沒有高空逃生情境。測試使用伺服器動作介面，不含實體鍵盤延遲。',
  table('載具|交車位置|F 操作|滿座人數|接管一秒後 km/h|緊急離座|獲救 s',seats),
  '## 範圍',
  '機翼互鎖及收放、旋轉風扇、載荷差異、前座獨立瞄準、鎖定距離、起落架重摔與修復、背包穿戴與回充、潛艇海床與艙燈、遊艇多人座位及局部移動另見 `test/fleet-craft.test.js`。水陸切換屬兩棲車，不計入以上五船。實際瀏覽器、多人連線與正式站驗收另列。'
].join('\n\n')+'\n'
if(process.argv.includes('--write'))writeFileSync('vehicle-review/craft-trials.md',output)
console.log(output)
