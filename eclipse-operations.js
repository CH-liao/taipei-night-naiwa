import {inScanLane,scanGates,scanHeight,trainingGates,demoClock,fieldMode,gravityNames as gravity,labAction,inVault,atVoidBerth,berth,launchDuration,inCenter,backupDuration,prototypeDoor,returnDoor} from './public/eclipse.js'
import {moveBody,seatPose,playerHeight} from './public/rules.js'
const {hypot,abs,min,max}=Math
import {simulations,atRange,rangeZ,targetX} from './public/flight-range.js'
function releaseRange(w){
 delete w.rangePilot
 for(const key of ['demo','demoEnd','aimX','shotX','markX','flash','score','hit','gateX','entryX','layers'])delete w.lab[key]
}
export function pilotRange(w,p,input){
 const lab=w.lab
 if(!atRange(p)||!(lab?.demoEnd>w.time)){releaseRange(w);return false}
 // Bench limits make aiming independent of network throttling.
 const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw)
 lab.aimX=Math.round(max(1538,min(1548,p.x+dx*(p.z-rangeZ)/max(.15,-dz)))*20)/20
 if((input.fire||p._.press)&&!(lab.flash>w.time)){
   lab.shotX=lab.aimX
   lab.markX=targetX(w.time+(lab.demo===2?.25:0))
   const miss=abs(lab.shotX-lab.markX)
   lab.hit=false;lab.flash=w.time+.83
   let feedback='朝北對準試驗區'
   if(dz<0){
     switch(lab.demo){
       case 0:
         lab.hit=miss<1
         if(lab.hit)lab.layers=(lab.layers||0)%3+1
         feedback=lab.hit?'裝甲剝離 '+lab.layers+'/3':'對準橘靶連射'
         break
       case 1:
         lab.hit=miss<2.35
         feedback=lab.hit?'已吸入引力中心':'靠近橘靶投放'
         break
       case 2:
         lab.hit=miss<1.1
         feedback=lab.hit?'橘靶升空':'瞄準橘靶前進方向'
         break
       case 3:
         lab.hit=miss<.78
         feedback=lab.hit?'躍遷穿靶':'對齊橘靶中央再跳'
         break
       case 4:
         if(lab.gateX==null){
           delete lab.entryX;lab.gateX=lab.shotX
           feedback='藍門已放置 · 在橘靶放出口'
         }else if(abs(lab.shotX-lab.gateX)<2)feedback='兩門過近 · 等橘靶移開'
         else{
           lab.entryX=lab.gateX;lab.hit=miss<1.2
           if(lab.hit)delete lab.gateX
           feedback=lab.hit?'橘靶穿越成功':'藍門保留 · 重試出口'
         }
         break
     }
   }
   if(lab.hit)lab.score++
   w.notice(p.id,simulations[lab.demo]+' · '+feedback)
 }
 p._.press=null
 return true
}
const hull=w=>w.craft.find(v=>v.id==='cclassified')
function relocate(w,p,x,y,z){
 const at={x,y,z}
 if(!moveBody(at,0,0,.48,1.75)||!w.free(p,at)){
  w.notice(p.id,'出口受阻 · 請稍後重試')
  return
 }
 Object.assign(p,at,{vy:0,speed:0,swimming:false,airborne:false,walkX:0,walkZ:0,warpSeq:(p.warpSeq||0)+1})
 p._.jump=p._.press=null
 return true
}
export function eclipseUse(w,p,intent){
 const point=labAction(p)
 if(!point)return false
 const [op,,,,,,target]=point
 const m=p._,t=w.time
 if(m.labWait>t){w.notice(p.id,'操作處理中 · 稍候再按 E');return true}
 m.labWait=t+.6
 const notice=text=>w.notice(p.id,text)
 if(p.pass&&['card','badge','override','breach','breaker'].includes(op)){
   notice('已有 B4 權限 · 搭貨梯前往東側機庫控制台')
   return true
 }
 const next=(op,span,msg)=>{
   p.nextLab=op;p.taskEnd=t+span
   notice(msg)
 }
 const grant=()=>{
   p.pass=true;p.taskEnd=0;p.nextLab=null
   notice('B4 權限核准 · 前往 B4 東側機庫控制台')
 }
 if(op==='testA'&&p.nextLab==='testA'&&p.taskEnd>t){
   if(relocate(w,p,...target))next('testB',15,'折疊迴路已對接 · 在 B 端按 E 回傳脈衝')
   return true
 }
 if(op==='testB'&&p.nextLab==='testB'&&p.taskEnd>t){
   const dx=1584-p.x,dz=-1457-p.z
   const aim=(Math.sin(p.yaw)*dx+Math.cos(p.yaw)*dz)/hypot(dx,dz)
   p.pulse={x:p.x,z:p.z,yaw:p.yaw,end:t+.6}
   if(aim>.992){p.taskEnd=0;p.nextLab=null;notice('失去的七秒 · B4 有南側通道與空間發射門，請到 2F 取證')}
   else notice('光束偏離 · 對準東側金色接收器，再按 E')
   return true
 }
 if((op==='testA'||op==='testB')&&(intent==='sample'||intent==null&&p.crouch)){
   const lab=w.lab??={},side=op==='testA'?0:1
   if(lab.sampleEnd>t){notice('試驗箱傳送中');return true}
   if((lab.sampleSide||0)!==side){notice('試驗箱在另一側 · 站立按 E 穿越');return true}
   const b=trainingGates[1-side]
   if(!w.free(p,{x:b.x,y:-26,z:b.z})){notice('出口有人 · 待淨空後再試');return true}
   lab.sampleSide=1-side;lab.sampleEnd=t+2
   notice('試驗箱送往 '+(side?'A':'B')+' · 站立按 E 跟隨')
   return true
 }
 if(['mine','mineExit','vent','drain'].includes(op)){
   const [x,y,z]=target
   const to={x,y,z}
   if(!w.free(p,to)){notice('吊籠出口受阻');return true}
   p.transit={type:'winch',from:{x:p.x,y:p.y,z:p.z},via:{x,y:p.y,z},to,start:t,end:t+2.6}
   p.speed=p.vy=p.walkX=p.walkZ=0
   return true
 }
 if(target){relocate(w,p,...target);return true}
 const v=hull(w)
 const lab=w.lab??={}
 switch(op){
  case 'switch':lab.switch=t+30;notice('礦車已吊起 · 由南側進入 B2');break
  case 'fan':lab.fan=t+30;notice('維修鎖已解除 · 由西側進入 B1');break
  case 'card':
   if(p.nextLab==='badge'&&p.taskEnd>t){notice('主管行程已讀取 · 前往東側檔案室');break}
   w.archiveUntil=t+60;next('badge',60,'主管前往東側檔案室 · 沿金色指示取證');break
  case 'badge':
   if(p.nextLab==='badge'&&p.taskEnd>t){
     p.readSchedule=true
     grant()
     notice('監控少了七秒 · 穿梭艦在 B4 試跳，登艦後按 E 從空間門撤離')
   }
   else notice('先到南側辦公室讀取主管行程')
   break
  case 'override':next('testA',40,'前往西側測試門 A · 穿越至 B 回傳脈衝');break
  case 'breach':
   w.labAlarm=t+35
   next('breaker',20,'警報 · 20 秒內切斷北側電源鎖，亦可開槍破壞')
   break
  case 'breaker':
   if(p.nextLab==='breaker'&&p.taskEnd>t){p.taskEnd=0;p.nextLab=null;notice('備用鎖已切斷 · 請回 2F 取證')}
   else notice('雙重鎖定 · 先切斷南側門鎖')
   break
  case 'prototype':
   if(lab.backup>t)relocate(w,p,...returnDoor)
   else notice('原型機庫已封鎖 · 先啟動西側備用電源')
   break
  case 'returnLab':relocate(w,p,...prototypeDoor);break
  case 'eject':{
   const ship=w.craft.find(a=>a.id===p.vehicle)
   if(!ship?.hp||ship.seats[0]!==p.id)break
   const out={...ship,x:1629,y:48,z:ship.z}
   if(!w.craftBayClear(out,[...w.craft,...w.vehicles],ship)){notice('試飛空域受阻 · 請稍後重試');break}
   Object.assign(ship,{x:out.x,y:out.y,z:out.z,vy:0,grounded:false,warpSeq:(ship.warpSeq||0)+1})
   Object.assign(p,seatPose(ship,0),{warpSeq:(p.warpSeq||0)+1})
   notice('彈射完成 · 已進入試飛空域')
   break
  }
  case 'open':
   if(!p.pass)notice('請先去 2F 讀取主管行程並領取識別證')
   else{lab.vaultAt??=t;lab.vaultEnd=t+35;notice('東側艙門開啟 · 沿金色地線步行進入')}
   break
  case 'leave':
   lab.vaultAt??=t;lab.vaultEnd=t+35
   notice('西側艙門開啟 · 原路返回控制室')
   break
  case 'wake':
   if(!p.pass)notice('需要 B4 通行權限')
   else if(!atVoidBerth(v))notice('穿梭艦已離庫、滿座或重製中')
   else{
    if(!v.startEnd){v.startEnd=t+8;w.labAlarm=t+12}
    p.startEnd=v.startEnd;p.voidAccess=v.generation
    notice(v.startEnd>t?'驗證通過 · 依序解除八條供能纜線':'驗證通過 · 走近穿梭艦按 F 登乘')
   }
   break
  case 'launch':{
   if(!v?.hp||p.vehicle!==v.id||p.seat!==0||v.startEnd>t||!v.startEnd)break
   if(v.launchAt)break
   if(!w.craftBayClear(launchExit(v),[...w.craft,...w.vehicles],v)){notice('發射空域受阻');break}
   v.launchAt=t+launchDuration
   v._.launchPilot=p.id
   v._.launchBase=v.y
   v.speed=v.spin=v.lateral=v.vy=0
   break
  }
  case 'gravity':if(lab.backup>t){notice('使用備用電源中 · 重力實驗已停機');break}lab.gravity=((lab.gravity||0)+1)%gravity.length;notice('局部重力 · '+gravity[lab.gravity]);break
  case 'clock':
   if(lab.slow>t){lab.delaySum=t-demoClock(lab,t);delete lab.slow}
   else lab.slow=t+30
   notice(lab.slow?'時間示範 · 觀察研究員與機械臂':'正常播放')
   break
  case 'supply':
   if(p.labKitUntil>t)notice('已領取補給 · '+Math.ceil(p.labKitUntil-t)+' 秒後補充')
   else{p.helmet=50;p.armor=100;p.labKitUntil=t+40;notice('裝甲補給完成')}
   break
  case 'reactor':
   lab.backup=lab.backup>t?0:t+backupDuration
   if(lab.backup)lab.gravity=0
   notice(lab.backup?'備用電源接通 · 東側原型機庫開放 45 秒':'主電源恢復 · 原型機庫重新上鎖')
   break
  case 'tank':
   if(lab.bio>t){notice('隔離中 · 沿門側黃線撤離');break}
   w.labAlarm=t+25;lab.bio=t+25;notice('培養艙解除封鎖 · 留意衝撞，從側門撤離');break
  case 'line':
   if(lab.line>t||w.delivery){notice('組裝或移交中 · 請等待機庫淨空');break}
   lab.line=t+14;notice('組裝中 · 完工後依機位冷卻與淨空狀態交付');break
  case 'sim':
   if(w.rangePilot&&w.rangePilot!==p.id){notice('試飛艙使用中');break}
   w.rangePilot=p.id
   lab.demo=((lab.demo??-1)+1)%simulations.length
   delete lab.gateX;delete lab.entryX;delete lab.layers;delete lab.hit
   lab.demoEnd=t+12;lab.score??=0;lab.aimX=1543;lab.flash=0
   notice('全息試飛 · '+simulations[lab.demo]+' · 左鍵射擊，離開控制台結束')
   break
 }
 return true
}
// Track only three centres at 5 Hz. Escapees stay inside the clear part
// of the B2 pen. No rigid bodies, global NPC searches or frame-by-frame rays.
function quarantine(w,lab){
 if(!(lab.bio>w.time)){
   delete lab.specimens;delete lab.shutter;delete w.specimenTick
   return
 }
 const left=lab.bio-w.time
 const players=[...w.players.values()].filter(p=>p.hp&&p.y>=-16.2&&p.y<-10&&p.x>1528&&p.x<1555&&p.z>-1433&&p.z<-1409)
 if(left<2)delete lab.shutter
 else if(left<24&&!lab.shutter&&!players.some(p=>abs(p.x-1552)<1.25&&abs(p.z+1422.8)<1.68))lab.shutter=true
 if(w.specimenTick>w.time)return
 w.specimenTick=w.time+.2
 const coords=[]
 for(let n=0;n<3;n++){
   const home=1536.9+3.1*n
   let x=lab.specimens?.[2*n]??home,z=lab.specimens?.[2*n+1]??-1423
   let target,d=12
   for(const p of players){
     const dist=hypot(p.x-x,p.z-z)
     if(dist<d&&p.x<1547&&p.z>=-1423){target=p;d=dist}
   }
   if(left<3){x+=(home-x)*.38;z+=(-1423-z)*.38}
   else if(left<24){
     const sign=n===2?1:-1
     const ax=target?(target.x-x)*sign:1540+4*Math.sin(n*2+left*.68)-x
     const az=target?(target.z-z)*sign:-1418+3*Math.cos(n+left*.78)-z
     const f=min(1,(n===2?.76:.57)/max(.001,hypot(ax,az)))
     x=max(1534,min(1546,x+ax*f));z=max(-1423,min(-1414,z+az*f))
     if(n===2&&target&&d<1.28&&target.y<-14.6&&!(target._.nextBump>w.time)){
       target._.nextBump=w.time+3
       target.airborne=true;target.vy=3.2
       w.notice(target.id,'變異奶蛙撞擊 · 側移或跳開')
     }
   }
   coords.push(Math.round(x*100)/100,Math.round(z*100)/100)
 }
 lab.specimens=coords
}
// Timing is per player. The end lamp is shared with spectators.
export function runScanners(w,p,lab){
 const state=p._
 if(!inScanLane(p)){delete state.scanner;return}
 if(p.x<=1573){
   if(!state.scanner)w.notice(p.id,'光柵測試開始 · 向東通過三道紅光')
   state.scanner={start:w.time,next:0}
   return
 }
 const run=state.scanner
 if(!run)return
 for(const [i,x]of scanGates.entries()){
   const dy=scanHeight(i,w.time)-(p.y+8)
   if(abs(x-p.x)<.4&&dy>=-.03&&dy<=playerHeight(p)+.03){
     delete state.scanner
     lab.scanHit=w.time+1.5
     w.notice(p.id,'碰到第 '+(i+1)+' 道光柵 · 回西側藍線重試')
     return
   }
   if(i===run.next&&p.x>x+.4)run.next++
 }
 if(p.x>=1587&&run.next===3){
   lab.scanClear=w.time+2.5
   w.notice(p.id,'三道光柵通過 · '+(w.time-run.start).toFixed(2)+' 秒')
   delete state.scanner
 }
}
function launchExit(v){
 return {...v,x:berth.x,z:berth.z,y:58}
}
// Charge in the hangar, never interpolate the hull through the intervening floors.
export function launchStep(w,v,bodies){
 const pilot=w.players.get(v._.launchPilot)
 const active=v.hp&&pilot?.hp&&v.seats[0]===pilot.id&&pilot.vehicle===v.id&&inVault(v.x,v.z)
 if(active&&w.time<v.launchAt){
   const u=1-(v.launchAt-w.time)/launchDuration
   const y=v._.launchBase+2.6*u*u*(3-2*u)
   if(Math.hypot(v.x-berth.x,v.z-berth.z)<6&&w.craftBayClear({...v,y},bodies,v)){
     v.y=y;v.grounded=false
   }
   return true
 }
 v.launchAt=0 // Explicitly clear the countdown in delta snapshots.
 delete v._.launchPilot
 delete v._.launchBase
 if(!active)return false
 const out=launchExit(v)
 if(!w.craftBayClear(out,bodies,v)){
   w.notice(pilot.id,'發射空域受阻 · 留在機庫，稍後再按 E')
   return false
 }
 Object.assign(v,{x:out.x,z:out.z,y:out.y,grounded:false,warpSeq:(v.warpSeq||0)+1})
 for(const [i,id] of v.seats.entries()){
   const a=w.players.get(id)
   if(a)Object.assign(a,seatPose(v,i),{warpSeq:(a.warpSeq||0)+1})
 }
 return true
}
export function eclipseStep(w,dt){
 const lab=w.lab??={}
 if(lab.slow&&lab.slow<=w.time)lab.delaySum=w.time-demoClock(lab,w.time)
 if(lab.gravity===4)lab.pulseMode=fieldMode(4,w.time)
 else if(lab.pulseMode!=null)delete lab.pulseMode
 if(lab.bio||lab.specimens)quarantine(w,lab)
 if(lab.line&&lab.line<=w.time){
   if(w.assemblyBay?.prepare()){
     w.delivery=w.assemblyBay.plane
     lab.queued=true
   }else lab.inspected=w.time+8
 }
 if(w.delivery&&w.assemblyBay.plane!==w.delivery){
   delete w.delivery;delete lab.queued
   lab.delivered=w.time+12
 }
 if(w.rangePilot&&(!(lab.demoEnd>w.time)||!atRange(w.players.get(w.rangePilot)??{})))releaseRange(w)
 if(w.labAlarm>w.time)lab.alarm=w.labAlarm
 for(const p of w.players.values()){
   if(!p.hp)continue
   if(lab.vaultEnd&&p.y< -58&&abs(p.x-1595.5)<2.1&&abs(p.z+1440.5)<3)lab.vaultEnd=max(lab.vaultEnd,w.time+2)
   if(lab.switch&&p.x>1511&&p.x<1521&&p.y< -10&&abs(p.z+1429)<2.7)lab.switch=max(lab.switch,w.time+1)
   if(lab.fan&&abs(p.x-1541)<2&&abs(p.z+1393)<5&&p.y< -2)lab.fan=max(lab.fan,w.time+1)
 }
 if(lab.vaultEnd<=w.time){delete lab.vaultAt;delete lab.vaultEnd;delete lab.vaultOpen}
 else if(w.time>=lab.vaultAt+.85)lab.vaultOpen=true
 for(const key of ['scanHit','scanClear','switch','fan','alarm','backup','slow','line','bio','demoEnd','delivered','inspected']){
   if(lab[key]&&lab[key]<=w.time)delete lab[key]
 }
 for(const p of w.players.values()){
  if(p._.scanner||inScanLane(p))runScanners(w,p,lab)
  // Copy on change: the previous snapshot must keep its own values.
  if(inCenter(p)&&p.hp){
   if(!p.lab||Object.keys(p.lab).length!==Object.keys(lab).length||Object.keys(lab).some(k=>lab[k]!==p.lab[k]))p.lab={...lab}
  }else if(p.lab)p.lab=null
  if(p.pulse&&p.pulse.end<w.time)p.pulse=null
  if(p.nextLab&&(!p.hp||w.time>=p.taskEnd)){
   if(p.hp)w.notice(p.id,'連線逾時 · 可以重新啟動')
   p.nextLab=null;p.taskEnd=0
  }
 }
}

export function labImpact(w,p,end){
 if(!p?.hp||!end||!inCenter(end))return
 if(end.y>=-14.95&&end.y<=-12.11&&abs(end.z+1425)<.86&&[-1,0,1].some(j=>abs(end.x-1540-j*3.1)<.86)){
   const lab=w.lab??={}
   if(!(lab.bio>w.time)){w.labAlarm=w.time+25;lab.bio=w.time+25}
 }
 if(p.nextLab==='breaker'&&p.taskEnd>w.time&&Math.abs(p.y+65)<3&&
    Math.abs(end.x-1548)<.91&&Math.abs(end.z+1462.39)<.28&&end.y>=-65&&end.y<=-63.88){
   p.taskEnd=0;p.nextLab=null
   w.notice(p.id,'北側門鎖破壞 · 請回 2F 取證')
 }
}
