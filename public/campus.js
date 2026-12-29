// The NTU visitor map and Taiwan Tech's CampusStereoscopicMap are rotated
// into the game's street grid. Keelung Road runs east-west here. +Z goes
// from Zhoushan Road through the main gate into Taiwan Tech.
const {PI,abs,sin,cos,min,max,ceil}=Math
export const lake={x:50,z:466,w:64,d:42}
export const track={x:194,z:690,r:26,straight:40}
const bridge={x:72,z:624,w:7.6,flat:12,run:40,rise:6}
const stairs={start:190,end:206,z:516,d:28,count:12,rise:.16}
export const schools={
  ntu:'國立臺灣大學 NTU',library:'臺大總圖書館',bell:'傅鐘',palms:'椰林大道',
  lake:'醉月湖',cafe:'舟山路  •  咖啡',direction:'公館科技天橋  ↑  臺科大',
  ntust:'國立臺灣科技大學 NTUST',bridge:'公館科技天橋',ib:'國際大樓 IB',
  tr:'研揚大樓 TR',ai:'資訊工程系 CSIE · AI 運算實驗室',field:'台科操場',
  post:'台科郵局',canteen:'台科學生餐廳',ee:'電資館 EE',e1:'工程一館 E1',
  cs:'CSIE · 演算法實驗室',factory:'NTUST 未來實驗工廠',t4:'第四教學大樓 T4',
  admin:'行政大樓',history:'校史館',arts:'文學院',science:'理學院',engine:'工學院'
}
export const campusLabels=Object.values(schools)
export const campusPOIs=[
  ['國立臺灣大學',-73,516],['椰林大道',-12,516],['傅鐘',30,530],['台大總圖',188,516],
  ['醉月湖',50,491],['舟山路',40,564],['公館科技天橋',72,571],
  ['國立臺灣科技大學',96,646],['台科 TR 研揚大樓',256,644],['國際大樓 IB',-26,650],
  ['台科操場',194,690],['台科郵局',154,798],['台科學生餐廳',198,798]
].map(([name,x,z])=>({name,x,z}))

function patrol(tag,job,action,points){
  const walk=points.map(([x,z])=>({x,z}))
  return {...walk[0],tag,job,action,walk}
}
function lap(lane){
  const {x,z,r,straight}=track
  const path=[]
  for(const s of [1,-1])for(let i=0;i<=10;i++){
    const a=i*PI/10
    path.push([x+s*(r-lane)*cos(a),z+s*(straight/2+(r-lane)*sin(a))])
  }
  return patrol('ntust','student','jog',path)
}
export const campusWalks=[
  patrol('ntu','student','chat',[[-58,508],[-12,508],[60,508],[60,506],[-58,506]]),
  patrol('ntu','student','photo',[[23,529],[30,530],[37,529],[37,538],[23,538]]),
  patrol('ntu','researcher','photo',[[180,504],[187,512],[187,526],[181,535]]),
  patrol('ntu','student','chat',[[21,490],[46,490],[76,490],[76,493],[21,493]]),
  patrol('ntu','student','photo',[[50,495],[50,466]]),
  patrol('ntu','researcher','chat',[[113,554],[178,554],[178,556],[113,556]]),
  patrol('ntu','student','wave',[[71,570],[71,681],[73,681],[73,570]]),
  patrol('ntust','student','chat',[[56,687],[74,687],[82,693],[56,693]]),
  patrol('ntust','researcher','chat',[[-43,650],[-26,650],[-9,650],[-9,648],[-43,648]]),
  patrol('ntust','researcher','photo',[[244,644],[264,644],[264,642],[244,642]]),
  patrol('ntust','student','chat',[[154,798],[194,798],[203,798],[203,801],[154,801]]),
  patrol('ntust','researcher','chat',[[-66,745],[9,745],[9,748],[-66,748]]),
  lap(2),lap(5)
]

// Deck level is continuous and depends on the actor's previous level.
// Side rails prevent entry halfway up either ramp. The street underneath
// and the recess below the lake's walkway remain independent surfaces.
function techHeight(z){
  return bridge.rise*min(1,max(0,(bridge.flat+bridge.run-abs(z-bridge.z))/bridge.run))
}
function moonHeight(z){
  const u=(487-z)/16
  return .24*u+.92*sin(PI*u)
}
export function campusSurface(x,z,previous=0){
  if(z<445||z>820||x<18||x>244)return
  if(abs(x-bridge.x)<=bridge.w/2&&abs(z-bridge.z)<=bridge.flat+bridge.run){
    const h=techHeight(z)
    return previous>=h-.65?h:0
  }
  if(x>=18&&x<=82&&z>=445&&z<=487){
    if(abs(x-50)<=2.4&&z>=471)return moonHeight(z)
    if(abs(x-50)<=5&&abs(z-466)<=5)return .24
    return -.35
  }
  if(x>=stairs.start&&x<=stairs.end&&abs(z-stairs.z)<=stairs.d/2)
    return min(stairs.count,1+Math.floor(x-stairs.start))*stairs.rise
  if(x>=168&&x<=220&&z>=743&&z<=749)return min(6,1+Math.floor(z-743))*.2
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
  road(96,432,96,840,12,'campus')
  road(-96,516,180,516,13,'campus')
  road(-96,564,288,564,10,'campus')
  road(-96,780,288,780,10,'campus')
  point(106,514,'ntu',{x:96,z:514,y:0})
  point(106,702,'ntust',{x:96,z:702,y:0})
  point(-47,553,'ntu',{x:-47,z:564,y:0})
  point(31,790,'ntust',{x:31,z:780,y:0})
  // Low-rise halls of residence between the arterial and the north gate.
  for(const x of [-62,-30,30,66,126,162,221,259])for(const z of [365,402]){
    lot(x,z,19,18,9+abs(x-z)%6,'home')
  }
  for(const [x,z] of [[-65,454],[-39,454],[-13,454],[211,455],[239,455],[265,455],
    [-68,811],[-38,811],[-8,811],[22,811],[52,811],[255,813]]){
    lot(x,z,18,17,10+abs(x)%6,'home')
  }
  // College gates flank the road envelope. Even the overhead fascia
  // and the gateway lintels are indexed for projectiles and aircraft.
  for(const s of [-1,1]){
    build(-73,516+s*10,3.2,3.2,6.8,0,brick)
    build(-73,516+s*16,1.6,8,2.4,0,brick)
    build(96+s*12,646,2.5,4,9.4,0,blue)
    build(96+s*16,646,5.5,3.2,2.1,0,slate)
  }
  build(-73,516,3.4,23.2,2.2,6.8,cream)
  build(96,646,29,4,2.6,9.4,blue)
  feature('gates',-73,516)
  feature('gates',96,646,{tech:true})
  for(const x of [-58,-44,-30,-16,-2,12,24,36,48,62,76,112,126,140,154,168]){
    for(const s of [-1,1]){
      const z=516+12*s,h=10.5+.55*sin(x*3+s)
      build(x,z,.48,.48,h,0,0x918577)
      feature('palm',x,z,{h})
    }
  }
  feature('paving',30,516)
  for(const [x,z,w,label] of [[-48,486,41,S.history],[-2,486,33,S.arts],[145,483,56,S.engine],
    [-33,544,54,S.science],[30,548,40,S.admin],[145,543,50,S.arts]]){
    const side=z<516?1:-1
    hall(x,z,w,14,12,56,label,side)
    const front=z+side*8.8
    for(let i=-2;i<=2;i++)build(x+i*w*.21,front,.56,.56,4.45,0,cream)
    build(x,z+side*8,w,2,.6,4.45,brick)
  }
  for(const s of [-1,1])for(const t of [-1,1])build(30+s*1.61,534+t*1.61,.52,.52,4.54,0,cream)
  build(30,534,4.8,4.8,.46,4.54,slate)
  build(30,534,1.42,1.42,2.5,2.04,0x936839).hidden=true
  feature('bell',30,534)

  // Library west portico, twelve shallow risers and an open landing.
  const library=hall(226,516,40,60,23,56,S.library,-2)
  for(let i=0;i<stairs.count;i++)build(stairs.start+i+.5,516,1,stairs.d,(i+1)*stairs.rise,0,cream,'step')
  const top=stairs.rise*stairs.count
  build(204,516,4,28,top,0,cream,'step')
  for(let i=-3;i<=3;i++)if(i)build(203,516+(i-Math.sign(i)*.5)*5,.84,.84,7,top,cream)
  build(204,516,4,28,.8,top+7,brick)
  feature('library',226,516,{top})
  function dome(b,r){
    const {x,z,h,base}=b
    const y=base+h
    // Octagonal glass drums, each with the same convex rim used by ray,
    // pedestrian and aircraft contacts.
    for(let i=0;i<6;i++){
      const radius=r*Math.sqrt(1-((i+.5)/6)**2)
      const level=y+i*r*.1
      const ring=build(x,z,2*radius,2*radius,r*.1,level)
      ring.hidden=true
      ring.rim=[];ring.cuts=[]
      for(let k=0;k<16;k++){
        const a=k*PI/8,nx=cos(a+PI/16),nz=sin(a+PI/16)
        ring.rim.push([x+radius*cos(a),z+radius*sin(a)])
        ring.cuts.push({nx,nz,k:nx*x+nz*z+radius*cos(PI/16)})
      }
      feature('drum',x,z,{b:ring})
    }
  }
  dome(library,14)
  crossing(72,572,612,bridge.w,techHeight,.68)
  crossing(72,612,636,bridge.w,techHeight,.68)
  crossing(72,636,676,bridge.w,techHeight,.68)
  for(const z of [592.25,612.25,635.75,655.75])for(const s of [-1,1]){
    build(72+s*2.9,z,.74,.5,techHeight(z)-.68,0,slate)
  }
  feature('bridge',72,624)
  // The shallow lake is bounded by the actual sector cut. A raised
  // 4.8 m timber arc leads from the south bank to the pavilion.
  build(50,466,64,42,.15,-.50,0x395c60)
  for(const s of [-1,1]){
    build(50+s*31.94,466,.12,41.76,1.35,-.35,slate)
    build(50+s*17.2,486.94,29.6,.12,1.35,-.35,slate)
  }
  build(50,445.06,64,.12,1.35,-.35,slate)
  crossing(50,471,487,4.8,moonHeight,.32,true)
  build(50,466,10,10,.59,-.35,0x78533d,'deck')
  for(const s of [-1,1])for(const t of [-1,1])build(50+3.7*s,466+3.7*t,.42,.42,4.1,.24,brick)
  for(let i=0;i<5;i++)build(50,466,11.4-1.9*i,11.4-1.9*i,.42,4.34+.42*i,0x38545a)
  feature('lake',50,466)
  for(const [x,z,w,d] of [[-27,597,82,3],[163,590,80,3],[242,597,57,3]]){
    feature('stream',x,z,{w,d})
    for(const s of [-1,1])build(x,z+s*(d/2+.13),w,.26,.46,0,cream)
  }
  build(38,582,13,7,4.6,0,brick)
  build(38,577,13,3,.28,3.7,cream)
  build(38,578,9,1,.97,0,0x653f30)
  build(61,578,4.5,.3,2.9,0,blue)
  feature('cafe',38,582)

  // Taiwan Tech's road frontage, from the Gongguan end towards Taipei 101.
  const ib=hall(-26,672,40,34,39,54,S.ib,-1)
  for(const s of [-1,1])hall(-26+s*23,672,6,25,34,55,null)
  build(-26,652.5,29,5,.55,6,slate)
  dome(ib,13)
  for(const [i,h] of [17,15,13].entries()){
    hall(256,672+i*1.5,32-i*5,42-i*6,h,i===1?55:54,i?null:S.tr,-1,i===0?0:i===1?17:32)
  }
  build(256,675,1.1,1.1,10,45,blue)
  feature('tower',256,672)
  for(const [x,z,w,d,h,label] of [[-57,722,34,30,23,S.ee],[-8,722,32,30,24,S.e1],
    [37,722,34,30,18,S.t4],[128,673,28,37,21,S.factory]]){
    hall(x,z,w,d,h,57,label,1)
  }
  for(const [x,w] of [[-32,16],[14,12]]){
    build(x,722,w,4,4,9,blue).hidden=true
    feature('link',x,722,{w})
  }
  hall(154,811,26,18,7,57,S.post,-1)
  hall(200,821,44,12,11,55,null)
  build(200,808,44,14,.46,5,0xd1cfbe)
  for(const x of [180,188,196,204,212,220]){
    build(x,802,.45,.45,5,0,cream)
    for(const z of [805,811]){
      build(x,z,3.4,1.2,.85,0,0x775644)
      for(const s of [-1,1])build(x,z+s*1.15,3.4,.42,.44,0,0x9e7857)
    }
  }
  feature('canteen',200,808)
  for(let i=0;i<6;i++)build(194,743.5+i,52,1,(i+1)*.2,0,cream,'step')
  feature('track',track.x,track.z)
  for(const x of [158,230])for(const z of [645,735]){
    build(x,z,.55,.55,15,0,blue)
    build(x,z,5,.74,2.2,15,slate)
    feature('flood',x,z,{side:z<690?1:-1})
  }
}
