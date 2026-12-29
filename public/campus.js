// +Z goes from Zhoushan Road across Keelung Road into Taiwan Tech.
import {techNames,techPOIs,installTech,track,techNotices,underpassSign} from './tech-campus.js'
export {techHalls,techPlazas,techCourts,campusReserves,track} from './tech-campus.js'
const {PI,abs,sin,cos,min,max,ceil}=Math
import {installAxis} from './ntu-axis.js'
import {installLake,lakeSurface,moonHeight,lake} from './ntu-lake.js'
import {installCorridor} from './campus-corridor.js'
export {lake}
const bridge={x:72,z:624,w:7.6,flat:12,run:40,rise:6}
const stairs={start:190,end:206,z:516,d:28,count:12,rise:.16}
export const schools={
  ntu:'國立臺灣大學',ntuEnglish:'NATIONAL TAIWAN UNIVERSITY',library:'臺大總圖書館',bell:'傅鐘',palms:'椰林大道',
  lake:'醉月湖',cafe:'舟山路  •  咖啡',direction:'公館科技天橋  ↑  臺科大',
  bridge:'公館科技天橋',...techNames,
  admin:'行政大樓',history:'校史館',arts:'文學院',first:'一號館',second:'二號館',thirdHall:'三號館',boya:'博雅教學館',common:'普通教學館',forest:'森林館',health:'保健中心',farm:'臺大農場',avenue:'基隆路四段　公館',engine:'工學院'
}
export const gateNotices=['訪客登記','車輛通行證','校安值勤','校園導覽']
export const campusLabels=[...Object.values(schools),...techNotices,...gateNotices,underpassSign]
export const campusPOIs=[
  ['國立臺灣大學',-73,516],['椰林大道',-12,516],['傅鐘',30,530],['台大總圖',188,516],
  ['醉月湖',50,421],['舟山路',40,564],['公館科技天橋',72,571]
].map(([name,x,z])=>({name,x,z})).concat(techPOIs)

function patrol(tag,job,action,points){
  const walk=points.map(([x,z])=>({x,z}))
  return {...walk[0],tag,job,action,walk}
}
function lap(lane){
  const {x,z,r,straight}=track
  const path=[]
  for(const s of [1,-1])for(let i=0;i<=16;i++){
    const a=i*PI/16
    path.push([x+s*(straight/2+(r-lane)*sin(a)),z-s*(r-lane)*cos(a)])
  }
  return patrol('ntust','student','jog',path)
}
export const campusWalks=[
  patrol('ntu','student','chat',[[-58,503],[-12,503],[60,503],[60,505],[-58,505]]),
  patrol('ntu','student','photo',[[23,529],[30,530],[37,529],[37,538],[23,538]]),
  patrol('ntu','researcher','photo',[[180,504],[187,512],[187,526],[181,535]]),
  patrol('ntu','student','chat',[[28,419],[47,419],[72,419],[72,421],[28,421]]),
  patrol('ntu','student','photo',[[50,421],[50,399]]),
  patrol('ntu','researcher','chat',[[113,554],[178,554],[178,556],[113,556]]),
  patrol('ntu','student','wave',[[71,570],[71,679],[73,679],[73,570]]),
  patrol('ntust','student','chat',[[10,646],[10,653],[12,653],[12,646]]),
  patrol('ntust','student','photo',[[29,646],[31,646],[31,652],[29,652]]),
  patrol('ntust','researcher','chat',[[-64,788],[-40,788],[-40,786],[-64,786]]),
  patrol('ntust','researcher','photo',[[246,631.5],[264,631.5],[264,631],[246,631]]),
  patrol('ntust','student','chat',[[153,729],[159,729],[159,730],[153,730]]),
  patrol('ntust','student','chat',[[150,727.7],[150,730],[149,730],[149,727.7]]),
  patrol('ntust','student','cheer',[[212,701],[232,701],[232,703],[212,703]]),
  lap(2),lap(5)
]

// Deck level is continuous and depends on the actor's previous level.
// Side rails prevent entry halfway up either ramp. The street underneath
// and the recess below the lake's walkway remain independent surfaces.
function techHeight(z){
  return bridge.rise*min(1,max(0,(bridge.flat+bridge.run-abs(z-bridge.z))/bridge.run))
}
export function campusSurface(x,z,previous=0){
  if(x>=179&&x<=195&&z>=674&&z<678)return min(6,1+Math.floor((z-674)*2))*.2
  if(abs(x-24)<=5.5&&z>=709.8&&z<713)return Math.ceil((z-709.8)/.8)*.16
  if(abs(x+52)<=5.5&&z>=632.8&&z<636)return Math.ceil((z-632.8)/.8)*.16
  if(z>=lake.z0&&z<=lake.z1)return lakeSurface(x,z,previous)
  if(z<445||z>820||x<18||x>244)return
  if(abs(x-bridge.x)<=bridge.w/2&&abs(z-bridge.z)<=bridge.flat+bridge.run){
    const h=techHeight(z)
    return previous>=h-.65?h:0
  }
  if(x>=stairs.start&&x<=stairs.end&&abs(z-stairs.z)<=stairs.d/2)
    return min(stairs.count,1+Math.floor(x-stairs.start))*stairs.rise
}

export function installCampus({solid,lot,road,point,decor,blocks}){
  const feature=(part,x,z,data={})=>decor.push({kind:'campus',part,x,y:0,z,...data})
  const build=(x,z,w,d,h,base=0,paint=0x465663,style='campus')=>
    Object.assign(solid(x,z,w,d,h,base,style),{paint,campus:true})
  const brick=0x944b38,cream=0xcab695,blue=0x284759,slate=0x36404c
  const S=schools
  function hall(x,z,w,d,h,tile,label,side=1,base=0){
    const b=build(x,z,w,d,h,base,tile===56?brick:blue)
    if(!base)blocks.push(b)
    feature('hall',x,z,{b,tile,label,side})
    return b
  }
  // Both bridge decks and their two rail faces use the same height
  // samples as the surface query. Only the ramp soffits are subdivided.
  function crossing(x,z0,z1,w,profile,thickness,wood=false){
    const n=profile(z0)===profile(z1)&&!wood?1:ceil((z1-z0)*2)
    for(let i=0;i<n;i++){
      const d=(z1-z0)/n,z=z0+(i+.5)*d,y=profile(z)
      const b=build(x,z,w,d,thickness,y-thickness,slate,'deck')
      b.campusSlope=b.hidden=true
      for(const s of [-1,1]){
        const rail=build(x+s*(w/2-.09),z,.18,d,1.08,y,slate)
        rail.hidden=true
      }
    }
    const segments=wood?16:1
    for(let i=0;i<segments;i++){
      const d=(z1-z0)/segments,z=z0+(i+.5)*d
      feature('crossing',x,z,{a:profile(z-d/2),b:profile(z+d/2),w,d,thickness,wood})
    }
  }
  road(96,432,96,624,12,'campus')
  road(-96,516,180,516,16,'campus')
  road(-96,564,288,564,10,'campus')
  road(56,624,56,780,9,'campus')
  road(-96,705,130,705,8,'campus')
  road(130,705,130,840,8,'campus')
  road(-96,780,130,780,9,'campus')
  road(194,732,288,732,7,'campus')
  point(106,514,'ntu',{x:96,z:514,y:0})
  point(106,700,'ntust',{x:106,z:705,y:0})
  point(-47,553,'ntu',{x:-47,z:564,y:0})
  point(31,790,'ntust',{x:31,z:780,y:0})
  // Low-rise halls of residence between the arterial and the north gate.
  for(const x of [126,162,221,259])for(const z of [365,402]){
    lot(x,z,19,18,9+abs(x-z)%6,'home')
  }
  for(const [x,z] of [[-65,454],[-39,454],[-13,454],[211,455],[239,455],[265,455]]){
    lot(x,z,18,17,10+abs(x)%6,'home')
  }
  installAxis({build,feature,hall,stairs,schools})
  installCorridor({build,feature,schools})
  for(const [x,z,w,label] of [[-48,486,41,S.history],[-2,486,33,S.arts],[145,483,56,S.engine],
    [27,456,30,S.boya],[66,456,32,S.common],[-53,544,15,S.first],[-33,544,15,S.second],[-13,544,15,S.thirdHall],
    [30,548,40,S.admin],[129,543,31,S.forest],[163,543,23,S.health]]){
    const side=z<516?1:-1
    // Helmed slate eaves versus the post-war teaching blocks. Every
    // roof terrace remains a stepped physical surface for airborne players.
    const historic=[S.first,S.second,S.thirdHall,S.history,S.arts,S.admin].includes(label)
    const h=historic?(label===S.history?13.5:9.6):label===S.engine?15:12
    const body=hall(x,z,w,14,h,56,label,side)
    body.collegeRoof=[]
    if(historic){
      const n=9,rise=(w>30?3.62:2.85)/n
      for(let j=0;j<n;j++){
        const t=j/n
        const roof=build(x,z,w+.64-t*10,14.56-t*14,rise,h+j*rise,slate)
        roof.hidden=true
        body.collegeRoof.push(roof)
      }
    }else{
      for(const s of [-1,1]){
        build(x,z+s*6.8,w,.36,.65,h,cream)
        build(x+s*(w/2-.18),z,.36,13.24,.65,h,cream)
        build(x+w*.28*s,z,4,3,1.59,h,slate)
      }
    }
    const front=z+side*8.8
    for(let i=-2;i<=2;i++)build(x+i*w*.21,front,.56,.56,4.45,0,cream)
    build(x,z+side*8,w,2,.6,4.45,brick)
  }
  for(const s of [-1,1])for(const t of [-1,1])build(30+s*1.61,534+t*1.61,.52,.52,4.54,0,cream)
  build(30,534,4.8,4.8,.46,4.54,slate)
  build(30,534,1.42,1.42,2.5,2.04,0x936839).hidden=true
  feature('bell',30,534)

  crossing(72,572,612,bridge.w,techHeight,.68)
  crossing(72,612,636,bridge.w,techHeight,.68)
  crossing(72,636,676,bridge.w,techHeight,.68)
  for(const z of [592.25,612.25,635.75,655.75])for(const s of [-1,1]){
    build(72+s*2.9,z,.74,.5,techHeight(z)-.68,0,slate)
  }
  feature('bridge',72,624)
  installLake({build,feature,crossing,moonHeight,brick,slate,cream})
  for(const [x,z,w,d] of [[-10,597,42,3],[163,590,80,3],[242,597,57,3]]){
    feature('stream',x,z,{w,d})
    for(const s of [-1,1])build(x,z+s*(d/2+.13),w,.26,.46,0,cream)
  }
  build(38,582,13,7,4.6,0,brick)
  build(38,577,13,3,.28,3.7,cream)
  build(38,578,9,1,.97,0,0x653f30)
  build(61,578,4.5,.3,2.9,0,blue)
  feature('cafe',38,582)

  installTech({build,feature,blocks})
}
