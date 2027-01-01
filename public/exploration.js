import {outingAt} from './trail-stops.js'
import {activityAt} from './venue-games.js'
import {serviceFloor} from './lab-passages.js'
import {inVault,inTube,inPrototypeBay} from './eclipse.js'
import {marineDeck} from './abyss.js'
// Addresses point at the street entrance. Floor heights and the lift landing
// are shared by prediction, authority, route markers and the mesh builder.
import {poolActivity} from './splash-park.js'
const {abs,hypot}=Math
const districts=new Map()
const cell=(x,z)=>Math.floor(x/64)*128+Math.floor(z/64)
export const sites=[]
function venue(id,name,x,z,w,d,base,levels,options={}){
  const floors=levels.map(([dy,label])=>({y:base+dy,label}))
  const site={id,name,x,z,w,d,base,floors,...options}
  site.street=site.street??{x,z:z+d/2+3}
  site.landing={x,z:z+d/2-3}
  sites.push(site)
  for(let a=x-w/2-8;a<x+w/2+72;a+=64)for(let b=z-d/2-8;b<z+d/2+72;b+=64){
    const key=cell(a,b)
    if(!districts.has(key))districts.set(key,[])
    districts.get(key).push(site)
  }
  return site
}
venue('lab','UFO 外星飛船研究中心',1560,-1444,70,80,0,[
 [0,'1F 接待大廳 · 自動飛船工廠'],[7,'2F 主管辦公室 · 光學實驗室'],[14,'3F 試飛監控 · 衛星陣列'],[-8,'B1 武器庫 · 雷射試場'],[-16,'B2 生物培養 · 重力反轉'],[-26,'B3 空間研究 · 深淵傳送'],[-65,'B4 最高機密 · 虛空機庫'],[22,'屋頂 · 貨梯']],{roof:true,street:{x:1616,z:-1493}})
venue('tower','台北 101 景觀快梯',528,-131,23.6,23.6,0,[
 [0,'迎賓大廳'],[6,'精品商場'],[52,'雲端辦公室'],[154,'景觀餐廳'],[208,'環形觀景層'],[214,'天台 · 高空跳傘'],[-6,'地下停車場']],{existing:true,roof:true})
venue('mall','北星購物中心',305,-1600,92,52,0,[
 [0,'玻璃中庭 · 時裝'],[7,'美食街 · 露臺'],[14,'星幕電影院'],[21,'屋頂花園'],[-6,'地下停車場']],{roof:true})
for(const [x,id,name]of [[388,'west','北星站'],[674,'east','工藝園區站']])
 venue(id,'捷運 · '+name,x,-1650,38,34,0,[[0,name+' · 售票大堂'],[-7,'地下商店街'],[-14,'月台 · 維修通道']],{metro:true})
venue('medical','仁心綜合醫院',547,-45,23,55,0,[
 [0,'急診掛號 · 藥局'],[7,'無菌手術室'],[14,'住院病房'],[32,'屋頂急救停機坪'],[-6,'救護車庫']],{existing:true,roof:true})
venue('inn','北投泉庭溫泉飯店',-881,-1606,68,44,36,[
 [0,'木廊庭園'],[6,'和室湯屋'],[12,'山景客房'],[18,'懷石料理'],[-6,'接駁車庫']])
venue('command','東衛基地行政大樓',1648,-428,58,38,0,[
 [0,'整備維修中心'],[7,'作戰指揮室'],[15,'防空雷達室']],{existing:true,street:{x:1648,z:-403}})
venue('terminal','松山機場航廈',440,-687,212,14,0,[[0,'報到櫃台 · 候機區'],[4,'航務辦公室']],{existing:true})
venue('atc','松山塔台',679,-702,11,11,0,[[0,'塔台勤務室'],[36,'跑道管制中心']],{existing:true})
venue('rig','西海鑽井平台',-1750,500,78,56,6,[[0,'海上井架 · 輸油管'],[7,'輪班宿舍'],[14,'吊臂 · 直升機坪']],{sea:true,roof:true,street:{x:-1750,z:530}})
venue('aquarium','西岸海洋水族館',-1002,1123,60,36,0,[[0,'珊瑚礁展館'],[7,'海景餐廳'],[-8,'海底玻璃隧道'],[-15,'水母研究室']])
venue('ship','台北商港 · 海鷗號',-652,1191,122,42,3,[[0,'貨櫃甲板'],[6,'船員宿舍'],[12,'駕駛台'],[-6,'主機艙']],{sea:true,street:{x:-652,z:1155}})
venue('power','廢棄能源研究所',1830,395,90,66,0,[[0,'發電機大廳'],[7,'封鎖控制室'],[-6,'積水檢修道']])
venue('sky','雲海天文台',1440,1720,58,50,95,[[0,'星象廳'],[7,'主鏡觀測室'],[14,'露營觀星臺']],{roof:true})
venue('prison','北嶺監獄',1014,-1602,122,74,0,[[0,'放風場 · 監舍'],[6,'監控中心'],[-6,'逃生密道']])
venue('casino','東岸金曜娛樂城',1582,133,68,58,0,[[0,'遊戲大廳'],[7,'貴賓廳'],[14,'空中酒吧'],[-6,'金庫 · 停車場']])
venue('home','木禾家具倉庫',595,-1605,114,70,0,[[0,'倉儲 · 裝卸區'],[6,'生活樣品間'],[-6,'員工通道']])
venue('ruins','迷霧森林舊樂園',1210,1654,130,106,118,[[0,'廢棄樂園 · 鬼屋'],[-7,'舊機房隧道']],{open:true})
export const siteMap=sites.map(s=>({...s.street,name:s.name,use:s.sea?'海上探索':'入口 · E 搭乘電梯',icon:'◇',tag:true}))
export function siteAt(x,z,margin=0){
  const list=districts.get(cell(x,z))
  return list?.find(s=>abs(x-s.x)<=s.w/2+margin&&abs(z-s.z)<=s.d/2+margin)
}
export const reserve=(x,z,r)=>x>1512-r&&x<1718+r&&abs(z+1444)<48+r||
  sites.some(s=>!s.existing&&abs(s.x-x)<s.w/2+r&&abs(s.z-z)<s.d/2+r)
export function terrace(x,z,h){
  for(const id of ['sky','ruins','inn']){
    const s=byId[id],a=Math.max(abs(x-s.x)-s.w/2,abs(z-s.z)-s.d/2)
    if(a>39)continue
    const k=Math.max(0,a-6)/33
    return s.base+(h-s.base)*k*k*(3-2*k)
  }
  return h
}
export const byId=Object.fromEntries(sites.map(s=>[s.id,s]))
export const tunnel=(x,z)=>x>406&&x<656&&abs(z+1650)<5
export function siteFloor(x,z,previous=0){
  if(x>=1512&&x<=1564&&previous< -2){const h=serviceFloor(x,z,previous);if(h!=null)return h}
  if(x< -1400){const y=marineDeck(x,z,previous);if(y!=null)return y}
  if(previous>=-20&&previous< -2&&x<1505&&inPrototypeBay(x,z))return -16
  if(previous< -50&&x>=1594&&x<=1597&&abs(z+1440.5)<2.5)return -65
  if(previous<0&&x>1595&&(inVault(x,z)||inTube(x,z)))return -65
  if(inShaft(x,z))return -16
  if(previous< -9&&tunnel(x,z))return -14
  const s=siteAt(x,z)
  if(!s)return
  if(s.sea&&previous<s.base-1&&!(s.id==='ship'&&previous< -2))return
  if(s.id==='mall'&&previous<13&&previous>=-.4&&Math.abs(Math.abs(z-s.z)-4)<=1.3&&x>=292&&x<319){
    const step=Math.min(7,(x-292)*7/15.34)
    if(previous>=step-.45)return step
  }
  let level=-Infinity
  for(const f of s.floors)if(f.y>level&&previous>=f.y-.32)level=f.y
  if(level===-Infinity||level===s.base&&s.existing)return
  if(s.id==='tower'&&level>10&&Math.max(abs(x-s.x),abs(z-s.z))>10.7)return
  return level
}
export const basins=[[-866,-1696],[-795,-1696],[-866,-1766],[-795,-1766],[150,1704],[234,1704],[150,1770],[234,1770]]
// The northern baths and the pool rim are shallow. Only the southern
// basins have enough depth to absorb an impact.
export const deepPool=(x,z)=>z>0&&!!poolAt(x,z,10.9)
export function poolAt(x,z,r=12.1){
  if(z>-1696+r&&z<1704-r||z< -1766-r||z>1770+r)return
  let closest,best=r*r
  for(const pool of basins){
    const d=(pool[0]-x)**2+(pool[1]-z)**2
    if(d<best){best=d;closest=pool}
  }
  return closest
}
export function stopAt(p){
  if(!p.hp||p.vehicle||p.airborne||p.transfer||p.parachute)return
  const ride=poolActivity(p)
  if(ride)return ride
  if(p.swimming&&hypot(p.x+1750,p.z-530)<5)return {x:-1750,z:525,y:6,label:'攀登海上平台'}
  if(p.swimming)return
  const outing=outingAt(p)
  if(outing)return outing
  if(siteAt(p.x,p.z)){const play=activityAt(p);if(play)return play}
  if(poolAt(p.x,p.z)&&p.z<0)return {label:p.bathing?'起身':'坐下泡湯',bath:true}
  if(abs(p.y)<2&&hypot(p.x-1718,p.z+1444)<5)return {label:'進入東側機庫',entrance:true,x:1616,z:-1444,y:0}
  if(abs(p.y)<2&&p.x>1600&&hypot(p.x-1604,p.z+1444)<3.2)return {label:'通過查驗閘門',entrance:true,x:1560,z:-1407,y:0}
  if(abs(p.y)<2&&hypot(p.x-1616,p.z+1493)<5)return {label:'進入回收廠',entrance:true,x:1560,z:-1407,y:0}
  if(abs(p.y+16)<1&&hypot(p.x-1554,p.z+1407)<1.85)return {label:'母艦升降台',hangar:true,x:1659,z:-1444,y:-16}
  if(inShaft(p.x,p.z)&&p.x<1663&&abs(p.z+1444)<4)return {label:'研究中心大廳',x:1560,z:-1407,y:0}
  for(const s of districts.get(cell(p.x,p.z))??[]){
    const {x,z}=s.landing
    if(hypot(p.x-s.street.x,p.z-s.street.z)<4.2&&(s.sea||s.existing))
      return {label:'進入'+s.name,x,z,y:s.base}
    if(hypot(p.x-x,p.z-z)>3.1)continue
    const i=s.floors.findIndex(f=>abs(f.y-p.y)<.75)
    if(i<0)continue
    if(p.x<x-1&&s.id!=='lab')return {label:'離開'+s.name,...s.street,y:s.id==='rig'?-1.7:s.id==='ship'?0:s.base,shore:s.id==='ship',exit:true}
    let f=s.floors[(i+1)%s.floors.length]
    if(s.id==='lab'&&f.y===-65&&!p.pass)f=s.floors[(i+2)%s.floors.length]
    return {x,z,y:f.y,label:f.label}
  }
}

// Per-room clock drives the same motion on the server and in streamed sectors.
// Roof opens first, then the platform rises. The flight window lasts 32 s.
export const inShaft=(x,z)=>abs(x-1679)<23&&abs(z+1444)<23
export function launchCycle(t,start){
  const q=start==null?0:Math.max(0,t-start)
  const stage=(start,duration)=>Math.max(0,Math.min(1,(q-start)/duration))
  return {floor:-16+16*(stage(2,6)-stage(32,6)),aperture:22*(stage(0,2)-stage(38,2))}
}

// The flooded maintenance gallery crosses the direct lift–breaker route.
// Both end aisles, the switchboard and the lift lobby stay dry.
export const sump={x:1830,z:405,y:-6,w:61,d:11,depth:1.08}
export function inSump(p){
  return p.x>sump.x-sump.w/2&&p.x<sump.x+sump.w/2&&Math.abs(p.z-sump.z)<sump.d/2&&Math.abs(p.y-sump.y)<.45
}
