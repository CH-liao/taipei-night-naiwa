// Reproducible headless road bench. No account, persistence, ports or timers.
// Run from the project root with node tools/road-trials.js.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {World} from '../sim.js'
import {drive,resetDrive,velocity} from '../public/driving.js'
import {roadHeight,roadSurface} from '../public/powertrain.js'
import {roadSpecs,emptyDamage,repairCost,vehiclePose} from '../public/rules.js'
import {deflate,healthParts,roadJump,suspension} from '../public/roadside.js'
import {flyoverX,ground} from '../public/map.js'

const {abs,min,max,sin,cos,hypot,PI,atan2}=Math
const dt=1/30,world=new World(),actor=world.add('bench','路測')
const clamp=(n,lo,hi)=>min(max(n,lo),hi)
const deg=180/PI
const round=x=>Math.round(x*1000)/1000
const wrap=x=>atan2(sin(x),cos(x))
const all=Object.keys(roadSpecs)
function car(kind,speed=0,surface='asphalt'){
  const s=roadSpecs[kind]
  const v={id:'benchcar',kind,surface,seats:[actor.id],hp:s.hp,x:0,y:0,z:0,yaw:0,ignition:true,
    ...healthParts,damage:emptyDamage,pressure:Array(max(4,s.axles.length)).fill(1),_:{}}
  resetDrive(v)
  v.speed=min(s.speed,speed)
  return v
}
function step(v,input){
  drive(v,input,dt)
  const speed=velocity(v)
  v.x+=speed.x*dt
  v.z+=speed.z*dt
  assert.ok(Number.isFinite(v.x+v.z+v.yaw+v.speed+v.slip),v.kind)
}
// Feedback controller follows a 28 m radius circle centred at (28,0).
// Use the actual path to calculate arc completion and radial RMS error.
function circle(kind){
  const r=28,v=car(kind,8)
  let angle=0,ss=0,n=0
  while(angle<2*PI&&n<1200){
    const radius=hypot(v.x-r,v.z)
    const heading=wrap(angle-v.yaw)
    const steer=.152+(radius-r)*.085+heading*1.09
    step(v,{z:clamp((8-v.speed)*.36+.046,0,1),x:-clamp(steer,-1,1)})
    angle+=wrap(atan2(v.z,r-v.x)-angle)
    ss+=(hypot(v.x-r,v.z)-r)**2
    n++
  }
  return {circleDeg:angle*deg,circleSec:angle>=2*PI?n*dt:null,circleRms:Math.sqrt(ss/n)}
}
function maneuver(kind,mode,surface='asphalt'){
  const v=car(kind,15,surface)
  let slip=0,side=0,spin=0,x=0,rotation=0,driftTime=0,correction=0
  for(let i=0;i<(mode==='slalom'?180:90);i++){
    const t=i*dt
    let control
    if(mode==='slalom')control={x:.65*sin(t*PI),z:.16}
    else if(mode==='lock')control={x:t<.95?-1:0,z:.1}
    else if(mode==='swerve')control={x:t<.45?-1:t<1?1:0,z:.08}
    else if(mode==='hand')control={brake:true}
    else control={brake:t<.44,x:t<.46?-.94:mode==='counter'&&t<1.1?.81:0,z:t<.44?0:.27}
    const heading=v.yaw
    step(v,control)
    rotation+=wrap(v.yaw-heading)
    slip=max(slip,v.slip)
    side=max(side,abs(v.lateral))
    x=max(x,abs(v.x))
    spin=max(spin,abs(v.spin))
    if(t>=.46&&t<1.44)correction+=abs(v.lateral)*dt
    if(abs(v.lateral)>.2*abs(v.speed)&&abs(v.speed)>3)driftTime+=dt
  }
  return {slip,side,spin,x,rotation:rotation*deg,driftTime,correction,exit:v.speed*3.6}
}
function sprint(v){
  resetDrive(v)
  v.x=v.z=v.yaw=0
  for(let i=0;i<75;i++)step(v,{z:1})
  return v.speed*3.6
}
function hill(kind){
  const v=car(kind,18),s=roadSpecs[kind]
  v.x=flyoverX+2
  v.z=-93
  let climbSec=null,speed=null,air=0,peak=0,landing=0,grade=0
  for(let i=0;i<300;i++){
    const old={x:v.x,y:v.y,z:v.z}
    v.surface=roadSurface(v,0)
    v.grade=v.surface==='slope'?clamp(ground(v.x,v.z+1,v.y)-ground(v.x,v.z,v.y),-.34,.34):0
    grade=max(grade,v.grade)
    const input={z:1}
    step(v,input)
    v.y=roadHeight(v,old.y)
    suspension(v,s,old,Math.ceil(abs(v.speed)*dt/.4),dt)
    const touch=roadJump(v,old,input,dt)
    if(v.lift>0){air+=dt;peak=max(peak,v.lift)}
    if(touch)landing=touch
    if(v.z>=-61&&!climbSec){climbSec=(i+1)*dt;speed=v.speed*3.6}
    if(climbSec&&i*dt-climbSec>1.3)break
  }
  assert.ok(!v.lift,kind+' did not land on deck')
  return {climbSec,grade,crestKph:speed,air,peak,landing}
}
function hop(kind){
  const v=car(kind,10),s=roadSpecs[kind]
  let peak=0,air=0,landing=0,pitch=0
  for(let i=0;i<60;i++){
    const old={x:v.x,y:v.y,z:v.z},input={z:.15,jump:true,sprint:true,brake:true}
    step(v,input)
    v.y=roadHeight(v,old.y)
    suspension(v,s,old,1,dt)
    const hit=roadJump(v,old,input,dt)
    if(v.lift>0){air+=dt;peak=max(peak,v.lift)}
    if(hit){assert.equal(landing,0,'held key triggered a second hop');landing=hit}
    pitch=max(pitch,abs(vehiclePose(v).pitch*deg))
  }
  assert.ok(air&&landing&&!v.lift,kind+' hop')
  return {hopPeak:peak,hopTime:air,hopLanding:landing,hopPitch:pitch}
}
function curb(kind){
  const v=car(kind,8),s=roadSpecs[kind]
  v.x=18
  let rise=0,tilt=0
  for(let i=0;i<120;i++){
    const old={x:v.x,y:v.y,z:v.z}
    step(v,{})
    v.y=ground(v.x,v.z,old.y)
    suspension(v,s,old,1,dt)
    rise=max(rise,v.spring)
    tilt=max(tilt,abs(v.pitchRoad))
  }
  return {springMm:rise*1000,curbPitch:tilt*deg}
}
function impact(kind,scrape){
  const initial=roadSpecs[kind].hp,v=car(kind,scrape?8:30)
  const before=v.speed*3.6
  if(scrape)v.lateral=1.2
  const hit=scrape?{nx:-1,nz:0}:{nx:0,nz:-1}
  world.crash(v,null,hit,null)
  return {before,loss:initial-v.hp,after:v.speed*3.6}
}
function workshop(kind){
  const s=roadSpecs[kind]
  let flat=null,drop=null,bias=null
  if(!s.noTyres){
    const v=car(kind)
    const [x,r,z]=s.axles[0]
    world.dent(v,1,null,{x,y:r,z})
    assert.equal(v.punctures,1,kind+' contact')
    for(let i=0;i<45;i++)deflate(v,dt)
    assert.equal(v.pressure[0],0)
    const intact={...v,pressure:v.pressure.map(()=>1),punctures:0}
    flat=sprint(v)
    drop=sprint(intact)-flat
    bias=v.x-intact.x
  }
  const engine=car(kind)
  world.dent(engine,.23*s.hp,null,{x:0,y:s.belt,z:s.d*.5})
  const damaged=sprint(engine)
  resetDrive(engine)
  world.vehicles.splice(0,world.vehicles.length,engine)
  Object.assign(actor,{vehicle:engine.id,kind,seat:0,money:1e6})
  const price=repairCost(engine)
  world.repair(actor)
  assert.equal(1e6-actor.money,price)
  assert.equal(repairCost(engine),0)
  assert.equal(engine.hp,s.hp)
  const healthy=sprint(engine)
  assert.ok(healthy>=damaged,kind)
  return {healthy,damaged,flat,drop,bias,price}
}
function trials(kind){
  const slalom=maneuver(kind,'slalom'),lock=maneuver(kind,'lock'),swerve=maneuver(kind,'swerve')
  const drift=maneuver(kind,'drift'),counter=maneuver(kind,'counter'),hand=maneuver(kind,'hand')
  const scrape=impact(kind,true),crash=impact(kind,false)
  const measurements={
    ...circle(kind),slalomSpin:slalom.spin,slalomSlip:slalom.slip,wetSlip:maneuver(kind,'slalom','wet').slip,
    lockDeg:lock.rotation,swerveM:swerve.x,swerveDeg:swerve.rotation,handKph:hand.exit,
    driftSec:drift.driftTime,driftLateral:drift.side,driftM:drift.correction,counterM:counter.correction,
    gravel:sprint(car(kind,0,'gravel')),mud:sprint(car(kind,0,'mud')),
    ...hill(kind),...curb(kind),...(['buggy','military','dirtbike'].includes(kind)?hop(kind):{}),
    scrapeLoss:scrape.loss,crashKph:crash.before,crashLoss:crash.loss,crashExit:crash.after,...workshop(kind)
  }
  for(const [key,x] of Object.entries(measurements)){
    if(x===null)continue
    assert.ok(Number.isFinite(x),kind+' '+key)
    measurements[key]=round(x)
  }
  return {kind,...measurements}
}
const runs=Array.from({length:3},()=>all.map(trials))
assert.deepEqual(runs[1],runs[0])
assert.deepEqual(runs[2],runs[0])
console.table(runs[0].map(({kind,circleRms,slalomSpin,wetSlip,grade,peak,crashLoss,drop,price})=>
  ({kind,circleRms,slalomSpin,wetSlip,grade,peak,crashLoss,drop,price})))
writeFileSync('vehicle-review/road-trials.json',JSON.stringify({node:process.version,hz:1/dt,runs},null,2)+'\n')
const result=runs[0],complete=result.filter(v=>v.circleSec!==null),tyred=result.filter(v=>v.flat!==null)
const lines=[
  '# 地面車種補充台架測試',
  '',
  '使用 node tools/road-trials.js 重建本報告和 [三輪原始量測](road-trials.json)。讀取遊戲中的 roadSpecs、drive、suspension、roadJump，碰撞、損傷與維修使用記憶體內的 World。全程離線執行，沒有帳號或儲存資料。每秒 30 次控制輸入，動力模型分為每秒 120 步。每次採相同的路面、車況及輸入，三輪各欄四捨五入至小數第三位後逐一檢查相等。這是固定條件重現性檢查，未涵蓋真人操作及連線延遲。',
  '',
  '共 '+all.length+' 款地面車，包含一般房車。'+complete.length+' 款在 40 秒內完成繞圈。'+tyred.length+' 款有可刺破的輪胎，另三款為履帶或無輪式懸浮車。無適用值以「—」標示。各項獨立重置。速度單位為 km/h，距離為公尺，時間為秒。',
  '',
  '## 轉向、閃避與漂移',
  '',
  '以 28 公尺半徑、目標車速 8 m/s 進行圓周路徑跟隨。控制器以車頭誤差、距圓心誤差和速度誤差回授，最多執行 40 秒。「圓偏差」是相對目標半徑的均方根誤差。'+
    result.filter(v=>v.circleSec===null).map(v=>v.kind+' 累積 '+v.circleDeg+'°，未完成整圈。').join(''),
  '',
  '其餘轉向測試初速 15 m/s，低速車以自身速度上限為準。蛇行連續六秒，輸入振幅 0.65，週期兩秒，記錄最大偏航角速度（rad/s）和遊戲的滑移量峰值（0 至 1）。急轉持續 0.95 秒滿舵，第三秒記錄累積轉角。閃避先滿舵 0.45 秒再反向至第一秒，記錄三秒內最大側移。手煞全程三秒，記錄終速。',
  '',
  '漂移測試在 0.44 秒內拉手煞並轉至 94% 舵角，以側速大於前進速度兩成且前進速度絕對值超過 3 m/s 的累計時間計量。0.46 秒後放開方向或反打 81% 到 1.10 秒，分別積分至 1.44 秒的絕對側速。反打時間固定，部分車款會矯枉過正，數據直接呈現差異。'
]
function table(labels,columns,vehicles=result){
  lines.push('', '| 車款 | '+labels+' |','|---|'+columns.map(()=>'---:|').join(''))
  for(const v of vehicles)lines.push('| '+v.kind+' | '+columns.map(k=>v[k]??'—').join(' | ')+' |')
}
table('繞圈秒 | 圓偏差 | 蛇行偏航 | 乾滑移 | 濕滑移 | 急轉° | 閃避側移 | 手煞終速',
  ['circleSec','circleRms','slalomSpin','slalomSlip','wetSlip','lockDeg','swerveM','handKph'])
table('漂移秒 | 最大側速 m/s | 放舵側滑 | 反打側滑',
  ['driftSec','driftLateral','driftM','counterM'])
lines.push('', '## 路面、坡頂離地與落地', '',
  '平地自靜止全油門 2.5 秒，分別指定遊戲的乾燥瀝青、碎石及泥地路面，量測終速。爬坡沿高架道路中心偏右兩公尺，從 z = −93 行駛到 −61，初速 18 m/s 或車種上限，全油門通過遊戲中實際 20% 坡道。測得相對路面的最大離地高、滯空時間與落地向下速率，未跳起則為零。另以 8 m/s 滑行，從 x = 18、z = 0 通過既有路緣，記錄車身最大彈起量和懸吊俯仰。這一組刻意排除道路障礙與其他車流。')
table('乾地 | 碎石 | 泥地 | 上坡秒 | 坡頂速度 | 離地高 | 滯空秒 | 落地 m/s | 彈起 mm | 俯仰°',
  ['healthy','gravel','mud','climbSec','crestKph','peak','air','landing','springMm','curbPitch'])
lines.push('', '下列越野車另以 10 m/s 起步，維持 Shift + 空白鍵的主動起跳指令兩秒。每輪均檢查壓住按鍵只觸發一次，落地後高度回到地面。')
table('主動跳高 | 滯空秒 | 落地 m/s | 最大俯仰°',['hopPeak','hopTime','hopLanding','hopPitch'],result.filter(v=>v.hopTime))
lines.push('', '## 碰撞、胎壓、引擎損壞與維修', '',
  '擦撞以縱速 8 m/s、橫速 1.2 m/s 接觸固定側牆。迎面碰撞以 30 m/s 或車款上限正撞固定牆面，負的撞後速度表示反彈。兩者均直接送入遊戲碰撞處理器，記錄實際扣除的耐久值。另一路徑在第一個輪胎接觸點施加一點損傷，等待 1.5 秒，確認胎壓歸零，再與同損傷但胎壓完好的車輛比較 2.5 秒全油門後的速度及側移。引擎測試在車頭施加相當於 23% 車體耐久的傷害，記錄 2.5 秒後的終速，停車後依正常交易流程維修。費用和修復後的耐久值均透過斷言驗證。')
table('擦撞損失 | 正撞速度 | 正撞損失 | 撞後速度 | 爆胎終速 | 爆胎降速 | 爆胎側移 | 引擎受損終速 | 維修金額 | 修復終速',
  ['scrapeLoss','crashKph','crashLoss','crashExit','flat','drop','bias','damaged','price','healthy'])
writeFileSync('vehicle-review/road-trials.md',lines.join('\n')+'\n')
