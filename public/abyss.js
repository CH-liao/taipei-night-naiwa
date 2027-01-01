export const relayPad={x:1564,y:-26,z:-1432}
// World coordinates, shared by the collision world, navigation, controls and signage.
import {waters,depthMargin} from './world-coast.js'
const {abs,hypot,max,min}=Math
export function seabed(x,z){
  const river=waters[0]
  return river.y-shelfDepth(x,z)-max(.08,river.depth-.72)*min(1,max(.16,(depthMargin(x,z)-1.5)/18))
}
export const shelfDepth=(x,z)=>x>-1240?0:43*min(1,max(0,(300-Math.max(abs(x+1530),abs(z-90)*1.22))/135))
export const labs=[
 ['指揮中心','全景海底隧道','宿舍 · 餐廳','海底列車','逃生艙'],
 ['深海水族館','異星培養室','反重力實驗室','故障分艙','封鎖區'],
 ['水下武器測試','秘密武器庫','機械章魚培養艙','核融合核心','潛艇船塢']
]
export const floors=[-19,-31,-43]
// Both the server and the display sample the same piecewise eased trip.
// Single via points and arrays are both used by the transfer routes.
export function sampleTransit(out,{from,via,to,start,end},time){
  const list=Array.isArray(via),count=list?via.length:via?1:0
  const f=min(1,max(0,(time-start)/(end-start)))*(count+1)
  const i=min(count,Math.floor(f)),u=f-i,t=u*u*(3-2*u)
  const a=i===0?from:list?via[i-1]:via
  const b=i===count?to:list?via[i]:via
  out.x=a.x+(b.x-a.x)*t
  out.y=a.y+(b.y-a.y)*t
  out.z=a.z+(b.z-a.z)*t
}
export const bayX=i=>-1610+i*40
export function abyssLocation({x,y,z}){
  if(y>5)return
  const deck=marineDeck(x,z,y)
  if(deck==null)return
  if(deck===.4)return '海洋研究平台'
  if(z>115)return 'B3 船塢閘門'
  const i=floors.indexOf(deck)
  return 'B'+(i+1)+' '+labs[i][Math.round((x-bayX(0))/40)]
}
// Match the actual split slab. The lift car supports the central opening.
export const surfaceDeck={x:-1530,z:36,w:38,d:35,y:.4}
// The berth restraint, pump and F interaction must agree after a short reverse.
export const onBerthPad=v=>abs(v.y+43)<1&&abs(v.z-125)<5&&abs(v.x+1450)<12
export const inDiveBerth=v=>!!v.berth&&onBerthPad(v)
// The dry walkway ends here even while the sliding doors admit vessels.
export const lockGate={x:-1450,z:137,y:-43,halfWidth:13.6,h:9,d:.48}
export const slideSeconds=2.25
export function hatchTravel(v,t){
  if(!(v.hatch>t))return 0
  const u=max(0,min(1,(t-(v.hatchStart??-Infinity))/slideSeconds,(v.hatch-t)/1.25))
  return u*u*(3-2*u)
}
export const transferHatches=[
  {x:-1530,y:-19},{x:-1450,y:-19},{x:-1610,y:-43}
]
export const hatchLine=65
export const inDeepLock=v=>v.y>=lockGate.y-5&&v.y<lockGate.y+lockGate.h&&
  abs(v.x-lockGate.x)<14&&v.z>=115&&v.z<158
export const boardingDock={x:surfaceDeck.x,z:17.25,w:8.94,d:2.5,y:surfaceDeck.y}
export function onSurfaceDeck(x,z,r=0){
  return touchesDeck(surfaceDeck,x,z,r)||touchesDeck(boardingDock,x,z,r)
}
function touchesDeck(b,x,z,r){
  const u=abs(x-b.x)-b.w/2,v=abs(z-b.z)-b.d/2
  return u<=0&&v<=0||r>0&&u<r&&v<r&&max(0,u)**2+max(0,v)**2<r*r
}
export function marineDeck(x,z,y){
  if(x> -1410||x< -1650||z<10||z>180)return
  if(y>=-.4&&onSurfaceDeck(x,z))return surfaceDeck.y
  if(z>=hatchLine&&z<=115&&abs(x+1530)<100){
    for(const h of floors)if(y>=h-.48&&y<h+11)return h
  }
  if(z>=115&&z<=lockGate.z&&y<lockGate.y+lockGate.h&&abs(x-lockGate.x)<14)return lockGate.y
}
// Optical and acoustic enclosure. The maintenance pipe is wet even at deck height.
export function dryCabin(p){
 const {x,y,z}=p
 if(y>=0||y< -43.5||Math.abs(x+1530)>100||z<65||z>137)return false
 if(z>115)return Math.abs(x+1450)<14&&y< -33
 return marineDeck(x,z,y)!=null
}
export function floodLevel(left){
 return Math.max(0,Math.min(1,(22-left)/6,left/4))
}
export const weightless=a=>a.y>=-31.2&&a.y< -21&&abs(a.x+1530)<19&&a.z>66&&a.z<92
export const leakZone=a=>abs(a.x+1490)<19&&a.z>65&&a.z<91&&a.y> -32&&a.y< -20
// A short, enclosed training lane. The holographic target and authority
// evaluate the same time function, including travel time after launch.
export const beacon={x:-1610,z:65.24}
export function echoPath(u,south){
  return south?{x:-1510+170*u,y:-37+12*u,z:170+6*Math.sin(Math.PI*u)}:
    {x:-1666+208*u,y:-15-2*u,z:38+5*Math.sin(Math.PI*u)}
}
export const trialTarget=t=>-1610+4.5*Math.sin(t*1.07)
export function interact(p){
  if(p.transit?.type==='podReady')return ['launch','發射逃生艙']
  if(p.transit?.type==='afloat')return ['disembark','離艙登上海面平台']
  const {x,y,z}=p
  const near=(u,h,v,r=3)=>abs(y-h)<2.5&&hypot(x-u,z-v)<r
  if(near(relayPad.x,relayPad.y,relayPad.z,4))return ['relay','啟動深海實驗傳送器']
  if(x> -1350)return
  if(p.vehicle){
    if(!p.seat&&['sub','kraken'].includes(p.kind)&&near(-1450,-43,125,7))return ['dock','封艙排水並下艇']
    if(!p.seat&&['sub','kraken'].includes(p.kind)&&near(-1450,-43,141,17))return ['gate','申請開啟船塢閘門']
    return
  }
  if(p.swimming&&near(-1530,-1,15,7))return ['ladder','爬上海洋研究平台']
  if(p.swimming&&near(-1610,-1,53,7))return ['dive','穿戴潛水裝備 · 下潛維修管道']
  if(near(-1530,.4,45,4))return ['lift','搭乘全景電梯至 B1']
  if(near(-1530,.4,21,2))return ['swim','下水']
  if(near(-1530,.4,32,3))return ['gear','裝備潛水服 · 維修井']
  const i=floors.findIndex(h=>abs(h-y)<2.2)
  if(i<0)return
  if(near(-1530,y,105,3))return ['floor','升降梯 · '+(i===2?'返回 B1':'前往 B'+(i+2))]
  if(i===0){
    if(near(-1610,y,70))return ['sonar',p.echoFound?'重新追蹤第九道回聲':'轉向北窗 · 對準紅點掃描第九道回聲']
    if(near(-1536,y,105))return ['top','返回海面平台']
    if(near(-1450,y,78))return ['escape','進入逃生艙']
    if(near(-1490,y,78)||near(-1610,y,78))return ['train','海底快線 · '+(x<-1550?'東行':'西行')]
  }
  if(i===1&&p.flood)for(const [bit,x] of [[1,-1503],[2,-1477]]){
    if(near(x,y,87))return ['valve',p.valves&bit?'已關閉 · 前往另一側':'旋緊排水閥',bit]
  }
  if(i===1&&near(-1530,y,96))return ['back','跨館前往 UFO 地下實驗室']
  if(i===2){
    if(near(-1570,y,78))return ['kit','補充護甲、醫療及彈藥']
    if(near(-1530,y,94,4))return ['release','解除機械章魚封鎖']
    if(near(-1610,y,78))return ['tube','穿過維修井撤離']
    if(near(-1450,y,109,4))return ['sub','開啟船閘 · 到潛艇旁按 F 登艇']
    if(near(-1610,y,95))return ['test','試射魚雷 · 朝北瞄準橘靶　命中 '+(p.trialHits||0)+' 次']
  }
}
export const transitStops=[
 [-1530,.4,45,'全景電梯'],[-1530,.4,32,'潛水裝備'],[-1536,-19,105,'返回海面'],[-1450,-19,78,'逃生艙'],
 [-1610,-19,70,'第九道回聲'],[-1610,-19,78,'海底快線 →'],[-1490,-19,78,'← 海底快線'],[-1530,-31,96,'UFO 傳送器'],
 [-1570,-43,78,'裝甲補給'],[-1530,-43,94,'機密解除'],[-1610,-43,78,'維修井'],[-1450,-43,109,'潛艇登艦'],
 [-1610,-43,95,'魚雷試驗'],[relayPad.x,relayPad.y,relayPad.z,'深淵計畫'],
 ...floors.map(h=>[-1530,h,105,'樓層升降梯'])
]
// Two equipment cabinets east of the marked squares. Keep the well,
// swimmer approach and the west helicopter pad free of posts.
export const deckStations=transitStops.filter(([,y])=>y===.4).map(([x,y,z,label])=>({
  x:x+3.6,y,z,label,w:1.8,d:.92,h:2.7
}))
// The car occupies the opening. Split the surrounding deck into fixed
// solids so that passenger sweeps and camera rays use the same clear shaft.
function shaft(b,w,d,cz,height,color,y,style){
  for(const sign of [-1,1]){
    b(sign*(w/4+1.25),0,w/2-2.5,d,height,color,y,style)
    const length=d/2-2.5-sign*cz
    b(0,sign*(d-length)/2,5,length,height,color,y,style)
  }
}
// Coordinates in the pressure module's local frame. The middle four
// metres are the train, elevator and wet-lock access aisle.
export function cabinFurniture(label,place){
  if(label.includes('宿舍')){
    for(const u of [-15,-9,-3,3,9,15])place('bed',u,-19,2.5,2.6,4.29)
    for(const u of [-10,-5,5,10]){
      place('table',u,-6,4.6,1.12,2.5)
      place('bench',u,-4,4.31,1,.86)
    }
    place('rack',9,20,3.84,4.05,1.87)
  }else if(/指揮|武器/.test(label)){
    for(const s of [-1,1])place('rack',8*s,-17,3.84,4.05,1.87)
  }else if(!/核心|反重力|列車|全景|水族|故障|封鎖/.test(label)){
    for(const s of [-1,1])place('chamber',7*s,-8,4.26,6.14,4.26)
  }
}
export function hatchWidth(x,y,side){
  if(side>0)return y===-43&&x===-1450?18:0
  return transferHatches.some(a=>a.x===x&&a.y===y)?5:0
}
export function buildAbyss(batch){
  const steel=0x23405b,deck=0x285064,ice=0x9ebacb,warning=0xc96538
  const block=(x,z,w,d,h,label)=>batch({id:'abyss',x,z,w,d},h,label,0)
  const {x,z,w,d,y}=surfaceDeck
  const top=block(x,z,w,d,y,'ABYSS-07 海洋研究平台')
  shaft(top,w,d,9,.44,deck,-.44,'deck')
  top(0,boardingDock.z-z,boardingDock.w,boardingDock.d,.41,steel,-.41,'deck')
  for(const a of deckStations)top(a.x+1530,a.z-36,a.w,a.d,a.h,steel,0,'furniture')
  for(const s of [-1,1]){
    top(18.6*s,0,.45,35,1.2,ice)
    // Floating pontoons sit below the side rails and outside the lift channel.
    top(17.55*s,0,2.65,31,1.64,steel,-2.08)
    for(const v of [-11,0,11])top(17.55*s,v,2.84,.46,1.79,warning,-2.17)
    top(12*s,16,4,2.5,3,warning)
  }
  top(15,-11,.64,.64,12,steel)
  top(-14,8,1,1,9,warning)
  for(const [i,h]of floors.entries()){
    for(let j=0;j<5;j++){
      const b=block(bayX(j),90,40,50,h,labs[i][j])
      cabinFurniture(labs[i][j],(kind,u,v,w,height,d)=>b(u,v,w,d,height,steel,0,'furniture'))
      if(j===2&&i<2)shaft(b,40,50,15,.46,deck,-.46,'deck')
      else b(0,0,40,50,.46,deck,-.46,'deck')
      if(j===2&&i>0)shaft(b,40,50,15,.52,steel,9.8)
      else b(0,0,40,50,.52,steel,9.8)
      const passage=hatchWidth(bayX(j),h,-1)
      for(const s of passage?[-1,1]:[0]){
        const x=s*11.25,w=passage?17.5:40
        b(x,-25,w,.4,1.2,steel)
        b(x,-25,w,.4,2.8,steel,7)
        b(x,-25,w,.18,5.8,ice,1.2,'observation')
      }
      if(passage)b(0,-25,5,.4,5.8,steel,4)
      if(hatchWidth(bayX(j),h,1)){
        for(const sign of [-1,1])b(sign*14.5,25,11,.45,9.8,steel)
        b(0,25,18,.45,5.8,steel,4)
      }else b(0,25,40,.45,9.8,steel)
      for(const s of [-1,1]){
        b(s*19.86,-11,.28,28,9.8,steel)
        b(13*s,2,14,.5,7,steel)
        b(14*s,-11,5,7,1.3,i===2?warning:ice)
        if(j===0&&s<0||j===4&&s>0)b(s*19.86,14,.28,22,9.8,steel)
      }
    }
  }
  const berth=block(-1450,126,31,23,-43,'雙向船閘 · 載具專用')
  for(const s of [-1,1])berth(s*14,0,1,22,9,steel)
  berth(0,0,29,22,.6,deck,-.6,'deck')
  berth(0,0,29,22,.5,steel,9)
}
