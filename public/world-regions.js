import {marineDeck} from './abyss.js'
import {buildSites} from './site-layout.js'
import {siteFloor,siteAt,poolAt} from './exploration.js'
import {buildTrails} from './trail-stops.js'
import {buildRing,resort} from './outer-ring.js'
import {insidePost,buildPost,postFloor} from './east-post.js'
import {airportServices} from './airport-services.js'
// Metres. Shared footprints and analytic surfaces, independent of the render cache.
import {wetAt,worldBounds} from './world-coast.js'
import {buildFrontier,ridgeHeight,frontierRegion,cutY,inCut,spurY,spurs,viaductY,extensionHeight} from './frontier.js'
export {worldBounds}
export const riverZ=[-864,-480,432,840]
export const riverAt=wetAt
export const onBridge=(x,z)=>x>=-336&&x<=0&&riverZ.some(k=>Math.abs(k-z)<=9)
export const submerged=(x,z,y=0)=>riverAt(x,z)&&marineDeck(x,z,y)==null&&!(onBridge(x,z)&&y>=bridgeY(x)-.85)&&!siteAt(x,z)?.sea||!!poolAt(x,z)
import {installStreetDetail} from './street-detail.js'
import {installPlazas,plazaSurface} from './plaza-sites.js'
import {placementIndex} from './placement-index.js'
import {installParkIndustry} from './park-industry.js'
import {installArcade} from './arcade.js'
import {installRides,rideSurface} from './rides.js'
import {installStunts,stuntSurface} from './stunts.js'
import {installCampus,campusSurface} from './campus.js'
import {installArena,arenaFloor,arenaSurface} from './arena.js'
import {installNeo} from './neo.js'
import {installCampaign} from './beiping.js'
import {industrialLot} from './industrial.js'
import {installStructures} from './metropolitan.js'
import {boardingFloor,gate,installAirliner} from './airliner.js'
import {stallPlan} from './market.js'
export const districts=[
  ['station','台北車站',43,-528],['office','信義商圈',624,-144],
  ['cinema','西門映街',-640,48],['market','士林夜市',-512,-432],
  ['mountain','象山步道',864,852],['airport','松山空港',605,-835],
  ['park','淡水河濱',-281,220],['hills','北投山城',-832,-720],
  ['industry','南港工業區',720,288],['express','環西高架',-448,192],
  ['home','松庭別墅',340,736],['port','台北商港',-357,724],
  ['ntu','國立臺灣大學',96,496],['ntust','國立臺灣科技大學',96,732],
  ['beiping','北平東路競選總部',146,-498],['arena','夜線賽博競技場',394,245.4],
  ['parkland','夜線未來樂園',42,-779]
].map(([tag,name,x,z])=>({tag,name,x,z}))
export function regionAt(x,z){
  if(x>1512&&x<1724&&Math.abs(z+1444)<62)return {tag:'lab',name:'UFO 外星飛船研究中心',x:1616,z:-1444}
  const site=siteAt(x,z)
  if(site&&!site.existing)return {tag:'explore',name:site.name,x:site.x,z:site.z}
  if(insidePost(x,z))return {tag:'fort',name:'東衛聯合基地',x:1670,z:-624}
  const trip=resort(x,z)
  if(trip&&!riverAt(x,z))return {tag:trip[0],name:trip[1],x,z}
  if(Math.abs(x)>1000||Math.abs(z)>1000)return frontierRegion(x,z)
  if(x>=-96&&x<=192&&z>=-960&&z<=-672)return districts[16]
  if(x>288&&x<480&&z>336&&z<528||x>=-86&&x<=-10&&z>=299&&z<=326)return districts[12]
  if(x>=-96&&x<=288){
    if(z>=352&&z<=608)return districts[12]
    // The approach to the Taiwan Tech gate starts at the NTU boundary.
    // Include the bridge and the pavement above Keelung Road in the same
    // transition. Otherwise the grid labels these 16 m as the villa area.
    if(z>608&&z<=840)return districts[13]
    if(x>=96&&z>=-576&&z<=-384)return districts[14]
  }
  if(x>=394&&x<=470&&z>=203&&z<=277)return districts[15]
  return gridRegion(x,z)
}
function gridRegion(x,z){
  if(x<=-576&&z<=-480)return districts[7]
  if(x>=576&&z>=528)return districts[4]
  if(x>=240&&z<=-662)return districts[5] // Include the terminal access road and its south pavement.
  if(x<-204){
    if(Math.abs(x+448)<12&&Math.abs(z)<768)return districts[9]
    if(z>=432&&x>=-576)return districts[11]
    if(x>-336)return districts[6]
    return z< -288?districts[3]:z<336?districts[2]:districts[10]
  }
  if(x<-96)return districts[6]
  if(z<=-312)return x>384?districts[1]:districts[0]
  return z<144?districts[1]:z<528?districts[8]:districts[10]
}
const {abs,min,max,sin,cos}=Math
const ramp=(t,n)=>min(1,max(0,t/n))
// The busway is bounded by vertical retaining walls, not banks. Outside
// their inner faces both pavements stay at street level all the way along.
export const inStationCut=(x,z)=>abs(x-96)<8&&abs(z+480)<87
export const stationBed=z=>-6*ramp(87-abs(z+480),48)
export function terrain(x,z){
  if(Math.abs(x)>1000||Math.abs(z)>1000)return extensionHeight(x,z)
  if(x>=394&&x<=470&&z>=210&&z<=270)return arenaFloor(x,z)??0
  if(x>576&&z>528)return ridgeHeight(x,z)
  if(x< -576&&z< -480)return min((-x-576)*.135,(-z-480)*.11,36)*(1+.08*sin(x/54)*cos(z/60))
  if(inStationCut(x,z))return stationBed(z)
  return 0
}
// Leave the crossing at grade. Rejoin the existing deck before the campus underpass.
export function bridgeY(x){
  const d=min(x+336,-x)
  return min(13.2,max(0,d-12)*.22)
}
export const bridgeGrades=[{center:42,width:60,slope:.22}]
export const expressY=z=>8*min(ramp(768-abs(z),87),1)
// Analytic approach slabs are drawn on a grade and are not axis-aligned
// walls. Use the lowest point over the player's radius, including at the
// underside of the transition into the level span.
export function rampCeiling(x,z,y,r){
  if(x>1130-r&&x<1270+r)for(const s of spurs){
    if(abs(x-s.x)<=7+r&&z*s.side>=11-r&&z*s.side<=96+r&&y<spurY(z)-.24)
      return spurY(z)-.91-r*8/85
  }
  if(x>=960-r&&x<=1440+r&&abs(z)<=11+r&&(x<1056+r||x>1344-r)){
    const h=viaductY(x)
    if(y<h-.24)return h-.91-r/12
  }
  if(x>=-336-r&&x<=r&&(x< -264+r||x> -72-r)){
    for(const k of riverZ)if(abs(k-z)<=9+r){
      const h=bridgeY(x)
      if(y<h-.24)return min(bridgeY(x-r),bridgeY(x+r))-.76
    }
  }
  if(abs(x+448)<=10+r&&abs(z)>681-r&&abs(z)<=768+r){
    const h=expressY(z)
    if(y<h-.24)return h-.91-r*8/87
  }
  return Infinity
}
// Both basements are open to traffic from the south. A continuous 1:7
// driveway meets the parking aisle below a separate, walkable roof slab.
export const parking=[
  {x:720,z:-240,name:'信義百貨地下停車場'},
  {x:432,z:672,name:'松庭社區地下停車場'}
]
export function basement(x,z){
  if(x>1500)return postFloor(x,z)
  if(x<408||x>744)return
  for(const p of parking){
    const dx=abs(x-p.x),dz=z-p.z
    if(dx<=24&&dz>=-24&&dz<=6)return -4.2
    if(dx<=4.5&&dz>6&&dz<=36)return (dz-36)*.14
  }
}
export function surface(x,z,previous){
  const deck=siteFloor(x,z,previous)
  if(deck!=null)return deck
  if(x>1130&&x<1270&&abs(z)>11&&abs(z)<96&&previous>=spurY(z)-.85&&
    spurs.some(s=>abs(x-s.x)<=7&&z*s.side>0))return spurY(z)
  if(inCut(x,z)){
    if((abs(z-216)<=44||abs(z-312)<=44)&&previous> -1)return 0
    return cutY(z)
  }
  if(x>=960&&x<=1440&&abs(z)<=11){
    const h=viaductY(x)
    if(previous==null||previous>=h-.85)return h
  }
  if(z>=-143&&z<=-110&&x>=462&&x<=786){
    const walk=plazaSurface(x,z,previous)
    if(walk!=null)return walk
  }
  if(z< -672&&x>=-96&&x<=192){
    const park=z< -776?rideSurface(x,z,previous):stuntSurface(x,z,previous)
    if(park!=null)return park
  }
  if(x>=-96&&x<=288&&z>=352&&z<=840){
    const campus=campusSurface(x,z,previous)
    if(campus!=null)return campus
  }
  if(x>=384&&x<=480&&z>=192&&z<=288)return arenaSurface(x,z,previous)??terrain(x,z)
  if(x>=289&&x<=334&&z>=-696&&z<=-678.8)return boardingFloor(x,z,previous)
  const floor=basement(x,z)
  if(floor!=null)return (floor===-4.2||floor===-6)&&previous>=-.85?0:floor
  if(onBridge(x,z)){
    const h=bridgeY(x)
    // Entering a ramp from the side must preserve the lower road. A body
    // following the grade from either end stays close to the deck height.
    if(previous>=h-.85)return h
  }
  if(abs(x+448)<=10&&abs(z)<768){
    const h=expressY(z)
    if(previous>=h-.85)return h
  }
  if(abs(x-96)<=10&&abs(z+480)<=11&&previous> -1)return 0
  if(abs(x-514)<=6&&z>=-68&&z<=-26)return min(4,(z+68)/5.85)
  return terrain(x,z)
}
export const regionRoads=[],blocks=[],solids=[],supplySites=[],decor=[],circuits=[],regionSpawns=[]
export const xs=[-960,-832,-704,-576,-448,-336,-256,-96,0,96,192,288,384,480,576,672,768,864,960]
export const zs=[-960,-864,-768,-672,-576,-480,-384,-288,-192,-96,0,96,192,288,336,432,528,624,720,840,960]
const edges=(a)=>a.slice(1).map((end,i)=>[a[i],end])
function road(a,b,c,d,w=13,type='road'){
  const r={x1:min(a,c),x2:max(a,c),z1:min(b,d),z2:max(b,d),w,type}
  regionRoads.push(r)
  return r
}
function solid(x,z,w,d,h,base=terrain(x,z),style='concrete'){
  const b={x,z,w,d,h,base,style}
  solids.push(b)
  return b
}
function point(x,z,tag,access,y=terrain(x,z)){
  supplySites.push({x,y,z,tag,access})
}
function sign(x,z,y,label,yaw=0){decor.push({kind:'sign',x,z,y,label,yaw})}
function tree(x,z,scale=1){decor.push({kind:'tree',x,z,y:terrain(x,z),scale})}
const insideAirfield=(x,z)=>x>240&&z< -672
const mountain=(x,z)=>x>=576&&z>=528
function link(x1,z1,x2,z2){
  const x=(x1+x2)/2,z=(z1+z2)/2,across=z1===z2
  if(x>=-96&&x<=288&&z>=-288&&z<=288)return
  if(x> -96&&x<192&&z> -960&&z< -672&&!(x===0&&!across&&z< -864))return
  if(x> -96&&x<288&&z>432&&z<840&&z!==624)return
  if(x> -256&&x< -96||insideAirfield(x,z)||mountain(x,z)&&x>576&&z>528)return
  if(across&&x<0&&x> -336&&riverZ.includes(z))return
  if(!across&&x===-448&&z1===720)return road(x,768,x,840)
  if(!across&&x===-448&&abs(z)<768)return

  const fast=x===-832&&!across||z===336&&across
  const type=fast?'boulevard':x===96&&!across&&abs(z+480)<96?'tunnel':x===-256?'bank':
    x===-704&&!across&&abs(z)<288?'oneway':'road'
  road(x1,z1,x2,z2,fast?18:13,type)
}
// Use existing arteries at the old city edge, including five short connectors.
for(const x of xs)for(const [a,b] of edges(zs))link(x,a,x,b)
for(const z of zs)for(const [a,b] of edges(xs))link(a,z,b,z)
for(const z of [-48,48])road(288,z,384,z)
for(const z of riverZ){
  road(-336,z,0,z,18,'bridge')
  solid(-168,z,192,18,.76,12.44,'deck')
  for(const s of [-1,1]){
    for(let x=-318;x< -12;x+=12){
      const n=bridgeY(x-6)===bridgeY(x+6)?1:4
      for(let i=0;i<n;i++){
        const u=x-6+(i+.5)*12/n
        solid(u,z+s*8.92,12/n,.32,1.12,bridgeY(u)-.35,'rail')
      }
    }
    for(const x of [-236,-84])solid(x,z+s*6,2,2,13.2)
    for(const x of [-217,-121])solid(x,z+s*8.9,2,1.4,24.2,0,'pylon')
  }
}
road(-448,-768,-448,768,20,'express')
road(-217,537,-217,790,12,'bank')
for(const z of [624,720])road(-256,z,-217,z,12,'bank')
// The apron and taxi lanes meet the runway thresholds.
for(let i=0;i<8;i++){
  const z=-940+22*i
  road(260,z,280,z,13,'taxiway')
  road(940,z,950,z,13,'taxiway')
}
road(260,-714,260,-672,14,'apron')
solid(-448,0,20,1362,.91,7.09,'deck')
for(let z=-750;z<756;z+=12)for(const s of [-1,1]){
  // Short stepped panels follow the descending edge. The lower road at
  // z=720 retains at least 3.5 m under the last panel above its shoulder.
  const n=abs(z)>=678?4:1
  for(let i=0;i<n;i++){
    const v=z-6+(i+.5)*12/n
    solid(-448+s*9.9,v,.28,12/n,abs(z)<670?2.3:1.5,expressY(v)-(n>1?.2:.51),'acoustic')
  }
}
for(let z=-624;z<666;z+=48)if(zs.every(t=>abs(t-z)>14)){
  solid(-448,z,3.2,2.5,7.1)
}
// Close only the open edges of the cutting. The south rail is in two
// lengths so its end posts abut the existing sign supports at z=-464.
for(const s of [-1,1]){
  const x=96+s*8.2
  solid(x,-480,.4,174,6,-6,'tile')
  for(const [a,b] of [[-567,-491],[-469,-464.16],[-463.84,-393]]){
    solid(x,(a+b)/2,.4,b-a,1.28,0,'stationRail')
  }
  solid(96,-480+s*10.8,16.8,.4,1.28,0,'stationRail')
}
solid(96,-480,20,22,.68,-.68,'deck')
sign(96,-464,2.6,'地下道　↓　車站')
for(let i=0;i<8;i++){
  road(280,-940+22*i,940,-940+22*i,19,'runway')
  decor.push({kind:'pad',x:340+i*42,y:0,z:-714})
}
for(const x of [260,950])road(x,-940,x,-672,15,'taxiway')
road(260,-748,950,-748,13,'taxiway')
road(260,-714,660,-714,14,'apron')
// The north aprons lead to 26 m clear doors. Keep the wall, lintel and
// roof solids shared by the renderer, collision solver and rain shelter.
for(let i=0;i<4;i++){
  const x=717+i*57
  for(const s of [-1,1]){
    solid(x+s*23.5,-713,1,49,12.8,0,'hangar')
    solid(x+s*18,-737,10,1,12.8,0,'hangar')
  }
  solid(x,-689,46,1,12.8,0,'hangar')
  solid(x,-737,26,1,2.8,10,'hangar')
  solid(x,-713,48,49,1.2,12.8,'hangar')
}
solid(679,-702,11,11,36,0,'tower')
solid(679,-702,17,17,7,36,'glass')
decor.push(...airportServices)
solid(440,-687,212,14,8,0,'glass')
sign(444,-695,6,'松山空港　國內線')
decor.push({kind:'stand',x:276,y:0,z:-703},gate)
installAirliner(solid)
for(let i=0;i<14;i++)point(287+i*44,-737,'airport',{x:287+i*44,z:-748,y:0})
for(let i=0;i<8;i++)point(304+i*42,-704,'airport',{x:304+i*42,z:-714,y:0})
// Switchbacks. Ends alternate, avoiding a shortcut straight up the hill.
for(let i=0;i<6;i++){
  const z=578+i*70
  road(i?634:576,z,950,z,10,'hill')
  if(i<5)road(i%2?634:950,z,i%2?634:950,z+70,10,'hill')
  for(let x=651;x<=940;x+=12){
    // A single 12 m panel could leave an 87 cm gap at the foot of
    // a switchback. Subdivide only where the retaining wall climbs.
    const edge=z+5.2,n=abs(terrain(x+6,edge)-terrain(x-6,edge))>.24?6:1
    for(let j=0;j<n;j++){
      const u=x-6+(j+.5)*12/n
      solid(u,edge,12/n,.3,.98,terrain(u,edge)-.3,'rail')
    }
    tree(x+2,z+19,1+(x%5)/4)
    tree(x-3,z+44,1+(x%7)/5)
  }
  for(let x=662;x<940;x+=62)point(x,z-4,'mountain',{x,z,y:terrain(x,z)})
}
road(634,928,634,960,7,'trail')
solid(940,914,14,13,.4,76.6,'lookout')
sign(940,912,80,'象山　觀景臺')
point(944,910,'mountain',{x:944,z:928,y:77},77)
solid(514,-35,12,18,4,0,'tile')
for(let i=0;i<24;i++)solid(514,-67.5+i,12,1,(i+1)/6,0,'step')
point(514,-34,'roof',{x:514,y:4,z:-40},4)
let seed=78637
const roll=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
function hall(x,z,w,d,style){
  for(const s of [-1,1]){
    solid(x+s*(w/2-.3),z,.6,d,8,0,style)
    for(const t of [-1,1])solid(x+t*(w/4+2),z+s*(d/2-.3),w/2-4,.6,8,0,style)
    solid(x+s*7,z,5,6,2.8,0,'crate')
  }
  solid(x,z,w,d,.65,8,style)
}
function lot(x,z,w,d,h,style){
  const base=min(...[-1,1].flatMap(i=>[-1,1].map(j=>terrain(x+i*w/2,z+j*d/2))))
  const b=solid(x,z,w,d,h+terrain(x,z)-base,base,style)
  if(style==='home'||style==='hills'){
    const tint=abs(Math.floor(x*17+z*5))%4
    for(let j=0;j<4;j++)solid(x,z,w+1-j*1.35,d+1-j*2.6,.54,b.base+b.h+.07+j*.51,tint%2?'roofTile':'roofSlate')
  }
  blocks.push(b)
  return b
}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
for(const [l,r] of edges(xs))for(const [n,s] of edges(zs)){
  const x=(l+r)/2,z=(n+s)/2,region=gridRegion(x,z),{tag}=region
  if(x>=-96&&x<=288&&z>=-288&&z<=288||x> -256&&x< -96||
    mountain(x,z)||insideAirfield(x,z))continue
  if(n===288&&x>=-96&&x<=288)continue
  // Keep consuming the original deterministic lot sequence and retaining
  // supply slots. Replacing a block must not regenerate every lot east of it.
  const campus=l>=-96&&r<=288&&n>=336&&s<=840
  const park=l>=-96&&r<=192&&n>=-960&&s<=-672
  const custom=campus||l>=288&&r<=480&&n>=336&&s<=528||park||l===-704&&n===0||l===96&&n===-576||l===384&&(n===96||n===192)||l===672&&n===192
  const start=solids.length,firstBlock=blocks.length,firstDecor=decor.length
  const horizontal=l===288&&abs(z)===48
  const width=r-l,depth=s-n
  if(l===480&&n===-96){
    lot(547,-45,23,55,32,'hospital')
    sign(547,-16,6,'信義聯合醫院')
    point(540,-12,'hospital',{x:540,z:0,y:0})
  }else if(l===0&&n===-576){
    hall(43,z,54,39,'station')
    solid(43,z,56,41,.39,8.65,'roofTile')
    for(let i=0;i<5;i++)solid(43,z,52-5*i,38-4*i,.68,8.84+i*.62,i%2?'roofTile':'roofRed')
    for(const k of [-1,1])for(let j=-3;j<=3;j++)solid(43+k*25,z+j*5,1.3,1.3,4.5,0,'limestone')
    solid(76,-490,15,3.4,.2,2.96,'canopy')
    solid(76,-490,8,.55,.57,0,'bench')
    for(const s of [-1,1])solid(76+s*6.7,-490.95,.14,.14,3,0,'pole')
    for(let i=0;i<5;i++)decor.push({kind:'taxi',x:20+i*10,z:-495,y:0})
    sign(43,z+20,6,'臺北車站　南出口')
    decor.push({kind:'bus',x:76,z:-490,y:0})
    point(43,z,'station',{x:43,y:0,z:-480})
  }else if(tag==='park'){
    for(let j=0;j<4;j++)tree(x+(j%2?12:-12),z+(j-1.5)*depth/6)
  }else if(tag==='port'||tag==='industry'){
    if(depth>60&&roll()>.45){
      hall(x,z,41,42,'factory')
      point(x,z,'industry',{x,z:s,y:0})
      sign(x,z+22,6,tag==='port'?'貨櫃集散站':'南港機械廠')
    }else for(let k=-1;k<=1;k++)for(const side of [-1,1]){
      if(depth<60&&k)continue
      if(k===0&&side===1&&depth>60){
        decor.push({kind:'outpost',part:'yard',x,z,y:0})
        solid(x,z,60,2.4,2,17,'crane')
      }
      // Reserve a clear gap for the crane mast in the narrow port lots.
      const shift=tag==='port'&&r===-256&&side===1&&!k?3:0
      const stack=solid(x+side*17-shift,z+k*13,18,6,3+3*(roll()>.5),0,'crate')
      if(!k&&depth>60)solid(x+side*25.52-shift,z,1.4,1.6,17-stack.h,stack.h,'crane')
    }
    if(tag==='industry')industrialLot(solid,x,z,depth)
    if(tag==='port'&&r===-256){
      solid(r-15,z,2,2,30,0,'crane')
      solid(r-6,z,43,2,2,28,'crane')
      decor.push({kind:'crane',x:r-15,z,y:0})
    }
  }else if(tag==='market'&&depth>64&&z> -610){
    for(const side of [-1,1])for(let k=-3;k<=3;k++){
      const u=x+side*11,v=z+k*8
      const {counter:c,rack}=stallPlan(u,v)
      solid(u,v,5,5.5,.3,2.6,'stall')
      solid(c.x,c.z,c.w,c.d,c.h,0,'stallCounter')
      solid(rack.x,rack.z,rack.w,rack.d,rack.h,0,'stallRack')
      const table=x+side*19,setting=abs(Math.round(table+v/8))%4
      solid(table,v,2,2,.74,0,'table')
      for(const seat of [-1,1]){
        // Keep the inward stool off the service walk beside the aisle.
        const axis=seat===side?setting%2:0
        solid(table+seat*1.37*axis,v+seat*1.37*(1-axis),.55,.55,.52,0,'stool').paint=setting<2?0xab4040:0x435e66
      }
    }
    sign(x,z+30,4,'士林夜市　夜食街')
    point(x,z,'market',{x,z:s,y:0})
  }else{
    const town=tag==='home'||tag==='hills',dense=tag==='cinema'
    const cols=dense?4:town||width>104?3:2,rows=depth<60?1:2
    const dx=(width-30)/cols,dz=(depth-30)/rows
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const u=l+15+(i+.5)*dx,v=n+15+(j+.5)*dz
      const w=dx*(town?.56:dense?.88:.71),d=dz*(horizontal?.54:town?.62:.74)
      if(roll()<.12){if(tag!=='airport'||u<240)tree(u,v,1.6);continue}
      const h=town?6+8*roll():dense?12+23*roll():tag==='office'?26+roll()**2*105:12+33*roll()
      if(tag==='airport'&&u>240)continue
      if(u===432&&v===688.5)continue // entrance courtyard above the ramp
      // Set the two tower plinths back from the garage ramp parapets.
      const setback=v===-223.5&&abs(u-720)===16.5?.6:0
      lot(u,v,w-setback,d,h,tag==='office'?'glass':tag)
    }
    // Keep the trunk clear of the mid-block supply point and its two
    // alternative approaches. The short connector uses the centre line.
    if(town||tag==='office')tree(l+13,z+(horizontal?13:3.4),1.45)
    if(dense&&roll()<.42)sign(x,s-15,5,'西門戲院　午夜場')
  }
  if(custom){
    solids.length=start
    blocks.length=firstBlock
    decor.length=firstDecor
  }
  if(horizontal)continue
  const anchor=(x,z)=>({x,z,y:terrain(x,z)})
  for(const [a,b,c,d] of [[l+12,z,l,z],[r-12,z,r,z],[x,n+12,x,n],[x,s-12,x,s]]){
    if(abs(a-96)<12&&abs(b+480)<96||abs(a+448)<13||onBridge(a,b))continue
    // The expanded library covers the old grid cell. Keep its supply IDs
    // in order, with approaches from the forecourt and the eastern street.
    if(a===240&&b===516)point(184,518,tag,anchor(172,516))
    else if(a===240&&b===540)point(278,541,tag,anchor(288,541))
    else if(a===240&&b===480)point(277,480,tag,anchor(288,480))
    else point(a,b,tag,anchor(c,d))
  }
  if(park||campus||depth<70||[l,r].includes(-448)||[l,r].includes(-256)||[n,s].some(k=>riverZ.includes(k))||
    tag==='hills'||tag==='mountain'||l===96||r===96||l===288||l===192&&s<=-672)continue
  const loop=inset=>[{x:l+inset,z:n+inset},{x:r-inset,z:n+inset},{x:r-inset,z:s-inset},{x:l+inset,z:s-inset}]
  circuits.push({x,z,tag,walk:l===384&&n===192?
      [{x:411,z:203},{x:453,z:203},{x:453,z:206},{x:411,z:206}]:
      l===384&&n===96?loop(9.3):loop(10.3),drive:loop(3),bay:{x,z:n+5.15,yaw:Math.PI/2}})
}
// Textured signs use their own artwork but the backings, supports and
// overhead clearance live permanently in the same index as the walls.
function post(x,z,w,d,h,base,paint){
  const b=solid(x,z,w,d,h,base,'signPost')
  b.paint=paint
}
for(const a of decor){
  const {x,y,z,label,kind}=a
  if(kind==='stand'){
    for(const s of [-1,1])post(x+s*4.06,z-2,.11,.11,2.55,0,0x383d42)
    a.backing=solid(x,z-2,8,.06,1.34,1.87,'signPlate')
  }
  if(kind==='sign'&&(label.startsWith('士林')||label.startsWith('西門'))){
    for(const s of [-1,1])solid(x+s*6.15,z,.36,.41,y+1.22,0,label.startsWith('士林')?'gate':'blueGate')
    post(x,z,13.65,.72,.2,y+1.22,0x383134)
    a.backing=solid(x,z,11.94,.08,2.42,y-1.21,'signPlate')
  }
  if(label==='地下道　↓　車站'){
    a.backing=solid(x,z,12,.08,2.42,y-1.21,'signPlate')
  }
  if(a.backing)a.backing.hidden=true
}
for(const {x,z,name} of parking){
  // Reserve 3.88 m below grade for the tractor roof and trailer on
  // the ramp. The slab top remains at street level.
  solid(x,z-9,48,30,.32,-.32,'deck')
  solid(x,z-23.75,48,.5,4.2,-4.2,'tile')
  for(const s of [-1,1]){
    solid(x+s*23.75,z-9,.5,30,4.2,-4.2,'tile')
    solid(x+s*14.25,z+5.75,19.5,.5,4.2,-4.2,'tile')
    solid(x+s*4.65,z+21,.38,30,5,-4.2,'tile')
    post(x+s*4.65,z+35,.18,.18,4.1,.8,0x282c32)
    for(const m of [-18,0])solid(x+s*9,z+m,.66,.66,3.88,-4.2,'parking')
  }
  road(x,z-9,x,z+48,8,'parking')
  decor.push({kind:'carpark',x,z,y:-4.2,label:name})
  point(x+16,z-9,'parking',{x,z:z-9,y:-4.2},-4.2)
}
const expansion={solid,lot,road,point(x,z,tag,access,y){
  point(x,z,tag,access,y)
  supplySites.at(-1).expansion=true
  return supplySites.at(-1)
},decor,blocks,solids,terrain,crossesRoad,regionAt,expressY,bridgeY}
road(-96,-779,192,-779,8,'parkway')
road(-12,-779,-12,-672,9,'parkway')
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
installRides(expansion)
installStunts(expansion)
installArcade(expansion)
installCampus(expansion)
installArena(expansion)
installCampaign(expansion)
for(const district of districts){
  const {x,z,tag}=district
  const near=[...supplySites].filter(p=>p.tag===tag&&p.access&&!riverAt(p.x,p.z)).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]
  if(tag==='parkland'||tag==='ntu'||tag==='ntust'||tag==='arena'||tag==='beiping'){
    regionSpawns.push({x,z,y:surface(x,z,0),tag,yaw:0})
    continue
  }
  if(near)regionSpawns.push({...near.access,tag,yaw:0})
}

// Objects that never fall use the same indexed solids as walls. Reserve the
// full roadway, including its end caps where adjacent road segments overlap.
export function crossesRoad(x,z,r){
  return regionRoads.some(a=>x>=a.x1-a.w/2-r&&x<=a.x2+a.w/2+r&&z>=a.z1-a.w/2-r&&z<=a.z2+a.w/2+r)
}
for(const t of decor)if(t.kind==='tree'){
  const width=.32*t.scale
  const low=min(t.y,...[-1,1].flatMap(i=>[-1,1].map(j=>terrain(t.x+i*width/2,t.z+j*width/2))))
  t.y=low
  solid(t.x,t.z,width,width,2.5*t.scale,low,'treeTrunk')
}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
let lampId=0,nearSolid=placementIndex(solids)
for(const r of regionRoads){
  if(r.type!=='road')continue
  const across=r.z1===r.z2,length=across?r.x2-r.x1:r.z2-r.z1
  const count=Math.ceil(length/9),step=length/count
  for(let i=2;i<count;i+=4){
    // Leave the diagonal walks to mid-block supplies and their paired
    // ammunition crates open. The old grid has its own crossing lamps.
    const nominal=(i+.5)*step,side=r.w/2+.64
    const travel=abs(nominal-length/2)<9?length/2+14:nominal
    const x=r.x1+(across?travel:side),z=r.z1+(across?side:travel)
    if(x>=-106&&x<=296&&abs(z)<=296)continue
    if(x>=-90&&x<186&&z> -954&&z< -678)continue
    if(x>=-90&&x<=282&&z>=438&&z<=836)continue
    if(abs(x+448)<=16||crossesRoad(x,z,.32)||insideAirfield(x,z)||riverAt(x,z))continue
    if(nearSolid(x,z,.32,.32,b=>abs(b.x-x)<b.w/2+.32&&abs(b.z-z)<b.d/2+.32))continue
    const post=solid(x,z,.13,.13,5.6,terrain(x,z),'streetPole')
    post.signal=post.post='district-lamp-'+lampId++
  }
}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
installStructures(solid,blocks,solids,{terrain,crossesRoad,supplySites,regionAt,nearSolid})
// Steel joints between rising solar fins are drawn by structure().
for(const b of solids)if(b.style==='leafRoof'&&b.rib){
  solid(b.x-Math.sign(b.rib)*b.w/2,b.z,.17,b.d,.58,b.base-.4,'roofBracket').hidden=true
}
installNeo(expansion)
const streetscape={...expansion,supplySites,regionRoads,regionSpawns,circuits,districts}
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
installPlazas(streetscape,nearSolid)
nearSolid=null
const reserves=installParkIndustry(streetscape)
if(globalThis.tnIntro?.active)await globalThis.tnIntro.yieldTask()
installStreetDetail(streetscape,reserves)
buildFrontier(streetscape,()=>buildRing(streetscape))
buildPost(streetscape)
buildTrails(streetscape)
buildSites(decor)
