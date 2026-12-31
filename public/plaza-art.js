// All surfaces here append to the current sector's shared material batches.
// Nothing in a plaza allocates its own scene graph or per-frame callback.
import {prints} from './beiping.js'
import {movies,brickPanels,fixturePanels} from './plaza-sites.js'
const {PI,cos,sin,abs,hypot,ceil}=Math
const steel=0x24333e,night=0x152536,pearl=0xccc8b6,stone=0x77858b,wood=0x9e6744
const mint=0x6cf3d8,gold=0xffb457,ice=0x8edfff,white=0xffeed6
const inks=[0x40e9ff,0xff538b,0xffb143,0x51e59c]
const orange=0xf17f33,green=0x185d50
const sides=[-1,1]
const facing=s=>s>0?0:PI

// Each projecting sign owns one of four frontage bays in a 128 m Ximen
// block. Keep the original kerb, shop aprons and marked crossings on top.
const pavers=[0xa35d49,0xaf6b53,0x964e43,0x95584b,0x965546,0xa46551]
const spectrum=[0xe54458,0xf1823b,0xf6c54c,0x47b68b,0x358bc3,0x8158ab]
function promenade({x,z,s},{quad,light}){
  const block=128*Math.round(x/128),curb=96*Math.round(z/96)
  const slot=Math.floor((x-block+49)/24.5)
  const start=block+(slot===0?-52:(slot-2)*24.5)
  const end=block+(slot===3?52:(slot-1)*24.5)
  const mid=(start+end)/2,width=end-start,v=offset=>curb-s*offset
  // Terra-cotta courses, a charcoal border and ivory joint strips. The
  // two central bays share a rainbow entrance carpet at the arcade axis.
  const accent=slot===1||slot===2
  const near=slot===1?end-3.3:start
  const lo=slot===2?start+3.3:start,hi=slot===1?end-3.3:end
  const step=(hi-lo)/9
  quad(mid,v(13.33),width,11.3,-.021,0x3d4549)
  for(let j=0;j<9;j++){
    const u=lo+(j+.5)*step
    for(let row=0;row<3;row++){
      const shade=pavers[(slot+j+row*2)%pavers.length]
      quad(u,v(10.22+row*3.02),step-.054,2.97,-.014,shade)
    }
    quad(u,v(18.35),step-.054,.87,-.014,j%2?0x637477:0x51636a)
    quad(u,v(8.14),step*.63,.21,-.014,0xe8d9ad)
  }
  if(accent)for(let j=0;j<3;j++){
    const u=near+(j+.5)*1.1,c=spectrum[j+(slot-1)*3]
    quad(u,v(13.33),1.045,10.96,-.014,c)
    light(u,.019,v(8.07),.95,.023,.079,c)
  }
  quad((lo+hi)/2,v(8.58),hi-lo,.115,-.014,0xf6d4a8)
  quad((lo+hi)/2,v(17.83),hi-lo,.097,-.014,0xf6d4a8)
  light((lo+hi)/2,.019,v(8.42),hi-lo-.23,.024,.057,s<0?0xffbc78:0x6ce0d9)
}

// The three goods sit behind the same glazed plane as the collision bound.
// Keep handles, stitching and closures in the near batch.
function displayCase({x,z,w,d,h,base},s,kind,{box,detail,light,bays,panel}){
  const back=z-s*(d/2-.06),front=z+s*(d/2-.035),y=base+h/2
  const trim=[0xc59161,0xe3c4a0,0x9eb2ba][kind]
  box(x,y,back,w,h,.12,[0x512e31,0x213338,0x152437][kind])
  box(x,base+.16,z,w,.32,d,steel)
  box(x,base+h-.074,z,w,.148,d,trim)
  bays.glass(x,y,front,w-.092,h-.07,.062,0x6694a4)
  for(const j of sides){
    box(x+j*(w/2-.057),y,z,.114,h,d,trim)
    light(x+j*(w/2-.137),y,front-s*.16,.042,h-.38,.076,white)
  }
  light(x,base+.31,front,w-.23,.046,.094,gold)
  panel(x,base+h-.68,back+s*.087,w*.65,.6,['精品選物','香氛專櫃','城市旅行'][kind],facing(s),null)
  for(let j=-1;j<=1;j++){
    const u=x+j*w*.286,rise=.39+(h-3)*.29+(j===0?.35:0),floor=base+.32+rise
    const dye=[[0xcc6844,0xe0ae61,0x951e37],[0x57bdbc,0xe08a3e,0xc8778d],[0x496472,0xbc7c31,0x698d8c]][kind][j+1]
    box(u,floor-rise/2,z,.997,rise,.9,0x766656)
    box(u,floor-.023,z,1.054,.049,.94,pearl)
    light(u,base+h-.17,z,.46,.061,.23,white)
    if(kind===0){
      box(u,floor+.265,z,.82,.53,.433,dye)
      detail(u,floor+.412,z+s*.23,.816,.205,.038,wood)
      detail(u,floor+.321,z+s*.261,.123,.098,.041,trim)
      for(const side of sides)detail(u+side*.192,floor+.637,z,.05,.235,.091,wood)
      detail(u,floor+.765,z,.431,.061,.091,wood)
    }else if(kind===1){
      for(const side of sides){
        const v=u+.211*side,t=side<0?.334:.54
        box(v,floor+t/2,z,.304,t,.293,dye)
        detail(v,floor+t+.067,z,.154,.134,.163,trim)
        detail(v,floor+t*.51,z+s*.151,.213,.121,.031,pearl)
      }
    }else{
      box(u,floor+.463,z,.598,.79,.412,dye)
      for(const side of sides){
        detail(u+side*.216,floor+.053,z,.081,.105,.211,night)
        detail(u+side*.126,floor+.998,z,.037,.302,.04,stone)
        detail(u+side*.184,floor+.47,z+s*.211,.042,.643,.038,trim)
      }
      detail(u,floor+1.151,z,.337,.07,.102,steel)
    }
  }
}

export function drawPlaza(a,k){
  const {part,backing:b,s,i=0,x,z,y}=a
  const {w,d,h,base}=b
  const {box,detail,light,round,quad,beam,arc,bays,panel,moving}=k
  const color=inks[i%4]
  const solid=(p,c)=>box(p.x,p.base+p.h/2,p.z,p.w,p.h,p.d,c)
  if(part==='blade'){
    if(quad)promenade(a,k)
    solid(b,night)
    for(const side of sides){
      panel(x+side*(w/2+.014),y,z,d-.22,h-.22,a.text,side*PI/2,null)
      detail(x,base+h*(.5+side*.31),z-s*d*.39,.47,.21,.63,stone)
      light(x,base+h*(.5+side*.49),z,w+.034,.09,d,color)
    }
    const nose=z+s*d/2
    light(x,y,nose,w+.022,h,.09,color)
    if(i%3===0)for(let j=0;j<6;j++)light(x,base+.42+j*(h-.84)/5,nose+s*.06,.12,.14,.09,white)
    if(i%3===1)for(const j of sides)detail(x,base+h*(.5+j*.43),nose,w+.085,.27,.27,steel)
    if(i%3===2)detail(x,y,nose+s*.038,w-.116,h-.12,.047,steel)
    return
  }
  if(part==='arcadeBay'){
    const {legs,ac,shutter:p,brand,trade}=a
    const plane=z-s*d/2,edge=z+s*d/2,tint=[0x762f38,0x286577,0x85452d,0x4b523c,0x3d3e52][trade]
    solid(b,steel)
    box(x,base+.144,edge,w,.237,.06,tint)
    light(x,base+.036,edge+s*.037,w-.34,.038,.067,color)
    for(const leg of legs){
      solid(leg,tint)
      detail(leg.x,.204,leg.z,.293,.409,.367,stone)
      detail(leg.x,base-.301,leg.z,.291,.567,.361,pearl)
    }
    quad(x,z,w,d,.006,0x524b46)
    for(const side of sides){
      light(x+side*4.28,base-.034,z,3.17,.056,.147,white)
      detail(x+side*5.98,base-.016,z,.13,.11,d,stone)
    }
    solid(ac,0xc1bfb3)
    const grill=ac.z+s*ac.d*.5
    panel(ac.x,4.18,grill+s*.013,1.39,.852,fixturePanels[0],facing(s),null)
    detail(ac.x+s*.186,4.179,grill+s*.034,.036,.893,.048,pearl)
    detail(ac.x,3.73,grill+s*.038,1.618,.097,.094,steel)
    const v=p.z+s*p.d*.5
    // Partially rolled shutters reveal a trade-specific window dressing.
    const blind=i%7===0?3.14:.52+.314*(i%4)
    box(p.x,3.41-blind/2,p.z,p.w,blind,p.d,0x48525a)
    panel(p.x,3.41-blind/2,v+s*.013,p.w-.18,blind,fixturePanels[1],facing(s),null)
    detail(p.x,3.41-blind,v,p.w,.089,.074,stone)
    if(blind<3){
      const hh=3.41-blind
      bays.panel([12,9,13,8,15][trade],p.x,hh/2,v-s*.11,s,0,p.w-.12,hh,0xf6e6cf)
      bays.glass(p.x,hh/2,v,p.w-.103,hh,.035,0x8cb8c9)
      detail(p.x,hh/2,v,.064,hh,.056,steel)
      light(p.x,.12,v,p.w,.027,.049,gold)
    }
    // A second, small shopfront sign at pedestrian height reads from
    // the street, while the large blade reads along the pavement.
    box(x,2.992,plane+s*.082,4.394,.728,.137,steel)
    panel(x,2.992,plane+s*.17,4.33,.667,'橫｜'+brand,facing(s),null)
    return
  }
  if(part==='marquee'||part==='poster'){
    const front=z+s*(d/2+.016)
    solid(b,night)
    if(part==='poster'){
      for(let j=-1;j<=1;j++){
        const u=x+j*w/3,film=movies[(movies.indexOf(a.text)+j*3+movies.length)%movies.length]
        panel(u,y,front,w/3-.166,h-.38,film,facing(s),null)
        for(const side of sides)light(u+side*(w/6-.062),y,front,.042,h-.21,.06,color)
      }
      for(let j=-8;j<=8;j++)light(x+j*.71,base+.1,front+s*.037,.108,.108,.11,white)
    }else{
      panel(x,y,front,w-.32,h-.2,a.text,facing(s),null)
      for(const j of sides)light(x+j*(w/2-.08),y,front,.086,h,.086,color)
    }
    for(const side of sides)light(x,y+side*(h/2-.056),front,w,.092,.081,color)
    return
  }
  if(part==='redHouse')return redHouse(a,k)
  if(part==='busker'){
    solid(b,night);solid(a.backdrop,steel)
    panel(x,2.68,z-2.29,8.85,1.38,'街頭現場',0,'gold')
    for(let j=-7;j<=7;j++){
      const t=1.08+.28*sin(j*1.58)
      light(x+j*.61,.46+t*.5,z-2.29,.38,t,.09,inks[(j+8)%4])
      detail(x+j*.61,.43,z,.567,.022,4.6,wood)
    }
    for(const j of sides){
      light(x+j*4.85,2.15,z-2.28,.07,3.4,.08,0xff724f)
      light(x+j*4.85,.45,z,.07,.067,4.7,ice)
    }
    light(x,.327,z+2.51,10,.059,.079,0xff5e9c)
    return
  }
  if(part==='cart'){
    quad(x,z,3.06,1.88,.028,0x655249)
    quad(x,z,2.77,1.54,.035,0x453e39)
    box(x,.7,z,w,.8,d,wood)
    for(const j of sides){
      for(const side of sides){
        round(x+j*1.11,.19,z+side*.47,.12,.37,.37,night,true)
        round(x+j*1.18,.19,z+side*.47,.038,.181,.181,stone,true)
        detail(x+j*1.249,.694,z+side*.69,.103,.77,.104,steel)
        k.incline(x+j*1.21,2.113,z+side*.244,.059,.067,.683,pearl,-side*.68)
        detail(x+j*1.209,1.275,z+side*.345,.073,.24,.641,wood)
      }
      box(x+j*1.21,1.69,z,.08,1.3,.08,pearl)
      detail(x,.337,z+j*.711,2.65,.058,.053,steel)
      panel(x,.68,z+j*.72,2.37,.54,a.text,facing(j),null)
    }
    box(x,1.07,z,w,.12,d,steel)
    box(x,1.135,z,2.61,.057,1.38,0xa4a29a)
    bays.glass(x,1.46,z+.567,2.24,.593,.045,0x9cc3cd)
    detail(x,1.758,z+.567,2.28,.049,.071,pearl)
    for(const side of sides)detail(x+side*1.106,1.458,z+.566,.055,.608,.076,steel)
    for(let j=-3;j<=3;j++){
      box(x+j*.425,2.46,z,.423,.29,1.88,j%2?color:pearl)
      for(const side of sides)detail(x+j*.425,2.257,z+side*.893,.416,.137,.065,j%2?color:pearl)
      const u=x+j*.294
      if([1,3,4,5,8].includes(i)){
        round(u,1.32,z+.32,.191,.322,.191,j%2?0xbd7544:0xd7b680)
        round(u,1.485,z+.32,.203,.024,.203,pearl)
        detail(u,1.56,z+.32,.021,.157,.021,green)
      }else{
        detail(u,1.19,z+.32,.264,.061,.416,stone)
        for(const side of sides)detail(u+.054*side,1.275,z+.315,.096,.107,.37,j%2?0xde9452:0xa45028)
      }
      light(x+j*.387,2.241,z+.636,.081,.113,.081,0xffd081)
    }
    light(x,2.29,z,2.72,.074,.162,white)
    return
  }
  if(part==='skywalk'||part==='gallery'){
    const high=base+h,bridge=part==='skywalk'
    solid(b,steel)
    box(x,high-.038,z,w,.091,d-.14,0x947e70)
    for(const p of a.rails){
      const along=p.w>=p.d,length=along?p.w:p.d
      bays.glass(p.x,high+.59,p.z,p.w,.99,p.d,0x74ddec)
      box(p.x,high+1.122,p.z,p.w+.044,.12,p.d+.044,pearl)
      const count=ceil(length/3.68)
      for(let j=0;j<=count;j++){
        const u=(j/count-.5)*(length-.095)
        box(p.x+(along?u:0),high+.554,p.z+(along?0:u),.091,1.11,.094,stone)
      }
    }
    for(const side of sides){
      const v=z+side*1.932
      box(x,base+.31,v,w,.166,.218,0xa0adb4)
      detail(x,base+.23,v+side*.11,w,.035,.041,night)
      light(x,base+.12,v,w,.115,.21,bridge?gold:ice)
      light(x,base+.021,z+side*1.52,w-.21,.058,.13,white)
      detail(x,high+.018,z+side*1.47,w,.036,.12,0xc4a965)
      if(bridge){
        moving(x,base+.12,v+side*.117,1.43,.127,.044,white,16.7,6,side*PI/2)
        panel(x,high+.61,v+side*.09,5.37,.92,'香堤步道',facing(side),null)
      }
    }
    for(let j=1;j<w/2;j+=2.4)for(const side of sides){
      const u=x+j*side
      detail(u,high+.013,z,.025,.015,3.51,steel)
      detail(u,base-.037,z,.113,.074,3.82,0x5c6970)
      if(j%4.8<2.4)light(u,base-.06,z,.264,.052,.39,white)
    }
    return
  }
  if(part==='stairs'){
    const first=a.steps[0],last=a.steps.at(-1),length=a.steps.length*first.d
    const v=(first.z+last.z)/2,rise=last.h/length,angle=-Math.atan(rise)
    // Granite apron, drained shoulders and shadow under the concrete plinth.
    quad(x,v,7.2,length+6,-.019,0x8b8d87)
    for(let r=-9;r<=9;r++)quad(x,v+r*1.78,7.18,.032,-.009,0x5c615f)
    for(let r=-2;r<=2;r++)quad(x+1.39*r,v,.032,length+5.98,-.005,0x606666)
    quad(x,v,first.w+.87,length+.47,.002,0x555d5e)
    quad(x,v,first.w+.29,length+.17,.008,0x343e44)
    quad(x,z,1.83,2.17,.009,0x333c42)
    const gable=last.z+last.d/2
    bays.panel(44,x,3.25,gable+.012,1,0,first.w-.12,5.89,0xffffff)
    box(x,.234,gable+.056,first.w,.48,.127,steel)
    for(const sign of sides){
      const u=x+sign*1.45
      box(u,3.28,gable+.048,.184,6.44,.113,stone)
      light(u,3.63,gable+.122,.047,4.86,.045,white)
    }
    panel(x,3.1,gable+.121,2.51,.75,'香堤步道',0,null)
    solid(b,stone)
    box(x,.22,z,w,.44,d,steel)
    for(const j of sides){
      light(x+j*.476,y,z,.036,h-.57,.16,gold)
      beam(x,4.86,x+j*2.92,h-.1,z,.18,pearl)
      detail(x+j*.454,y,z+.695,.102,h,.178,0x46545a)
      for(const level of [.53,4.78,5.86])detail(x,level,z+j*.718,w,.084,.05,steel)
      const u=x+j*(first.w/2-.065)
      const run=hypot(length,last.h),edge=x+j*first.w/2
      k.incline(u,last.h/2+1,v,.146,.122,run,stone,angle)
      k.incline(u,last.h/2+.21,v,.106,.13,run,steel,angle)
      k.incline(edge,last.h/2-.104,v,.137,.386,run,0xb7c4c0,angle)
      k.trackBox(edge+j*.075,last.h/2-.174,v,.025,.056,run,0xffcb86,angle,0,true)
      quad(x+j*3.43,v,.17,length+5.97,.002,steel)
      for(let n=0;n<10;n++){
        const t=first.z+(n*4+1.5)*first.d,level=last.h*(n+.5)/10
        // Glazed guards above the diagonal stringer. Underneath, recessed
        // louvres alternate with backlit posters between stainless uprights.
        for(const m of sides)bays.glass(u,level+.59+m*.17,t+m*.7,.052,.77,1.397,0x67cbea)
        if(n===0)continue
        const wall=level-.59
        bays.panel(n<4?44:n%3?54:60,edge+j*.016,wall*.5+.087,t,0,-j,2.73,wall,0xa1baba)
        box(edge+j*.025,wall*.5+.04,t-1.34,.123,wall+.26,.137,0x465d67)
        detail(edge+j*.036,.19,t,.088,.32,2.74,0x414b50)
        if(n>4){
          light(edge+j*.057,wall-.032,t,.078,.047,2.42,0xd2f2ed)
          detail(edge+j*.034,wall*.53,t,.065,.064,2.74,night)
        }
      }
    }
    for(const [index,p] of a.steps.entries()){
      solid(p,0x41505b)
      detail(x,p.h-.033,p.z,p.w-.09,.067,p.d+.013,index%2?0xb4afa1:0xa5a79f)
      detail(x,p.h+.007,p.z-p.d*.34,p.w-.29,.018,.067,0x505961)
      if(index%4===0||p===last){
        for(const j of sides){
          const post=x+j*(first.w/2-.065)
          box(post,p.h+.48,p.z,.105,1.05,.11,steel)
          detail(post,p.h+.129,p.z,.171,.254,.21,stone)
          detail(post,p.h+.764,p.z,.157,.093,.162,pearl)
        }
        light(x,p.h-.017,p.z-p.d/2,p.w-.19,.046,.039,white)
      }
    }
    quad(x,first.z-first.d,first.w,.41,.043,0xefaf52)
    return
  }
  if(part==='boutique'){
    const plane=z-s*d/2,edge=z+s*d/2,shop=Math.floor(i/3)%3
    solid(b,steel)
    for(const [j,p] of a.windows.entries())displayCase(p,s,(shop+j)%3,k)
    quad(x,z,6.02,d,.019,0x434041)
    for(let n=-3;n<=3;n++)quad(x+n*.833,z,.807,d-.06,.022,0x877b6b)
    box(x,2.315,plane+s*.038,6.02,4.63,.076,night)
    for(const j of sides){
      const u=x+j*1.495
      bays.glass(u,1.793,plane+s*.097,2.96,3.586,.042,0x92b1b4)
      box(x+j*.043,1.8,plane+s*.121,.072,3.6,.088,pearl)
      detail(x+j*.234,1.264,plane+s*.225,.058,.84,.074,pearl)
      detail(u,.127,plane+s*.124,2.91,.261,.066,steel)
      detail(u,1.5,plane+s*.124,2.91,.042,.04,pearl)
      light(u,base-.042,z,.84,.072,.19,white)
    }
    panel(x,4.039,plane+s*.118,5.52,.936,['四季百貨','都會時裝','星光名店'][shop],facing(s),null)
    light(x,base+.13,edge,w-.14,.081,.083,gold)
    return
  }
  if(part==='showcase'){
    displayCase(b,1,Math.floor(x/32)%3,k)
    solid(a.canopy,steel)
    light(x,base+h+.12,a.canopy.z+1.25,a.canopy.w,.085,.037,gold)
    return
  }
  if(part==='ledCorner'){
    solid(b,night);solid(a.turn,night)
    const u=a.turn.x+a.side*.29,v=z+s*.29
    panel(x,y,v,w-.3,h-.45,i%2?'信義廣場':'信義藝廊',facing(s),null)
    bays.panel(60,u,y,a.turn.z,0,-a.side,a.turn.d-.27,h-.4,0xffffff)
    for(const j of sides){
      light(x,y+j*(h/2-.12),v,w+.14,.17,.18,color)
      light(u,y+j*(h/2-.12),a.turn.z,.18,.17,a.turn.d,color)
      moving(x,y+j*(h/2-.12),v+s*.11,2.8,.14,.08,white,(w-3)/2,5,x*.29)
    }
    return
  }
  if(part==='cafe'){
    quad(x,z,5.87,4.3,.018,0x9f8d80)
    for(const p of [b,...a.seats]){
      box(p.x,p.h*.47,z,.19,p.h*.94,.19,steel)
      box(p.x,.047,z,p.w*.67,.092,p.w*.67,night)
      box(p.x,p.h-.055,z,p.w,.11,p.d,wood)
      detail(p.x,p.h+.006,z,p.w*.83,.012,.026,0xb68057)
    }
    solid(a.mast,steel)
    for(let j=-3;j<=3;j++){
      const u=x+j*.53
      box(u,2.546-.081*abs(j),z,.537,.14,3.42,j%2?pearl:color)
      detail(u,2.437-.081*abs(j),z+s*1.69,.53,.146,.062,j%2?pearl:color)
    }
    light(x,2.416,z,.46,.108,.46,white)
    for(const j of sides)detail(x+j*.32,.923,z,.11,.169,.11,pearl)
    return
  }
  if(part==='tierSeat'){
    for(const p of a.tiers){
      solid(p,stone)
      box(p.x,p.h-.041,p.z,p.w+.048,.089,p.d,wood)
      light(p.x,p.h-.159,p.z+s*.5,p.w-.13,.046,.067,white)
    }
    return
  }
  if(part==='sculpture'){
    solid(b,steel)
    // Opposing strips twist around a common spine on the plinth.
    for(let j=0;j<14;j++){
      const theta=(j+i)*PI/14,r=.22+.86*abs(cos(j*.235))
      const level=.697+j*.326
      arc(x,level,z,2*r+.42,.329,.42,j%2?0x53768b:0xc69d52,theta)
      for(const side of sides)light(x+side*r*cos(theta),level,z-side*r*sin(theta),.22,.33,.22,side>0?color:white)
    }
    light(x,.53,z,2.63,.028,2.63,mint)
    return
  }
  if(part==='curtain'){
    solid(b,stone)
    light(x,.54,z,w-.32,.036,d-.32,0x38aec4)
    bays.glass(x,1.57,z,w-.79,2,.36,ice)
    for(let j=-12;j<=12;j++){
      const level=1.61+.91*cos(j*.74)
      light(x+j*.55,.56+level/2,z,.064,level,.067,j%3?0x70e9ff:white)
      detail(x+j*.55,.613,z,.19,.131,.2,pearl)
    }
    return
  }
  if(part==='flag'){
    solid(b,stone)
    const c=a.cloth
    solid(c,i%2?green:orange)
    for(const j of sides){
      panel(c.x,c.base+c.h/2,z+j*.044,c.w,c.h,a.text,facing(j),null)
      for(const y of [1.716,2.924,4.306]){
        detail(c.x-.43,y,z+j*.055,.065,.061,.034,steel)
        detail(c.x-.497,y,z+j*.068,.14,.023,.026,pearl)
      }
      // A bound hem, with a little slack between its ties.
      for(let n=-3;n<=3;n++){
        const u=c.x+n*.127
        detail(u,1.669+.031*cos(n*1.72),z+j*.051,.128,.045,.021,n<0?orange:green)
      }
    }
    quad(x,z,.68,.62,.008,0x4b5151)
    detail(x,.085,z,.287,.17,.287,steel)
    for(const t of [1.71,2.92,4.31]){
      detail(x,t,z,.147,.094,.143,0xbcc3bc)
      detail(x+.09,t,z,.164,.037,.103,pearl)
    }
    detail(c.x+.453,3.01,z,.036,2.74,.094,pearl)
    box(c.x,4.441,z,1.12,.063,.079,steel)
    light(c.x,1.639,z,.94,.051,.094,i%2?gold:mint)
    return
  }
  if(part==='tent'){
    quad(x,z,6.19,4.54,.022,0x6d6961)
    quad(x,z,5.69,4.04,.025,0x484849)
    for(const p of a.posts){
      solid(p,pearl)
      box(p.x,.125,p.z,.184,.25,.184,steel)
      detail(p.x,1.23,p.z,.109,.125,.109,stone)
      detail(p.x,2.097,p.z,.129,.14,.126,green)
      beam(p.x,2.09,p.x+Math.sign(x-p.x)*.61,2.533,p.z,.051,pearl)
      k.incline(p.x,2.19,(p.z*3+z)/4,.061,.057,1.178,pearl,Math.sign(p.z-z)*.58)
    }
    solid(a.desk,green);solid(a.board,orange)
    for(const j of sides){
      panel(x,1.38,a.board.z+j*.057,4.86,1.21,prints[0],facing(j),null)
      light(x+j*2.39,1.14,a.board.z,.061,2.17,.136,white)
      box(x+j*2.87,2.47,z,.1,.295,d,green)
      k.incline(x,2.88,z+j*1.018,5.84,.112,2.156,green,j*.297)
      for(let m=-3;m<=3;m++){
        const u=x+m*.808,v=z+1.824*j
        for(const q of sides)beam(u-.402,2.297+q*.169,u+.402,2.297-q*.169,v,.043,stone)
        detail(u,2.297,v,.073,.073,.072,steel)
        k.incline(u+.386,2.956,z+j*1.018,.036,.035,2.108,pearl,j*.297)
      }
      const u=x+j*1.964,v=a.desk.z+.1
      detail(u,1.052,v,.212,.28,.193,pearl)
      for(let m=-1;m<=1;m++)detail(u+m*.052,1.225,v,.027,.231,.032,m?green:orange)
      detail(x+2.187*j,.433,a.desk.z+.41,.063,.806,.053,orange)
    }
    box(x,3.194,z,5.861,.071,.124,green)
    light(x,2.444,a.desk.z,3.6,.049,.118,white)
    box(x,.889,a.desk.z,4.55,.055,.84,wood)
    panel(x,.51,a.desk.z+.422,3.48,.57,prints[1],0,null)
    for(let j=-3;j<=3;j++){
      const u=x+j*.833
      for(const dir of sides)k.incline(u,2.913,z+dir*1.018,.826,.091,2.151,j%2?orange:green,dir*.297)
      const sheets=2+(j&1),cx=x+j*.553
      for(let f=0;f<sheets;f++)detail(cx,.94+f*.034,a.desk.z+.14,.324,.033,.46,f%2?pearl:0xfff4df)
      panel(cx,.96+(sheets-1)*.034,a.desk.z+.14,.322,.458,prints[7],0,null,-PI/2)
      // Upright counter samples have the same cover as the take-away piles.
      if(Math.abs(j)===3){
        box(cx,1.262,a.desk.z-.21,.422,.586,.044,pearl)
        box(cx,.944,a.desk.z-.21,.422,.056,.108,green)
        panel(cx,1.262,a.desk.z-.184,.414,.58,prints[7],0,null)
      }
      detail(u,2.404,z+2.024,.808,.174,.084,j%2?orange:green)
    }
    box(x,2.58,z+2,5.84,.45,.16,green)
    panel(x,2.578,z+2.09,4.22,.43,'大洋流服務站',0,null)
    light(x,2.36,z+2.08,5.8,.061,.063,gold)
    for(const j of sides){
      box(x+j*2.01,1.43,a.desk.z,.036,1.12,.036,steel)
      box(x+j*1.78,1.818,a.desk.z,.42,.3,.044,orange)
      panel(x+j*1.78,1.818,a.desk.z+.026,.211,.298,prints[7],0,null)
    }
    return
  }
  if(part==='van'){
    quad(x,z,7.25,3.21,.017,0x646661)
    quad(x,z,6.82,2.79,.022,0x41454a)
    box(x,.58,z,5.95,.56,2.04,night)
    box(x-.86,1.27,z,4.57,1.52,d,orange)
    box(x+2.267,.98,z,1.75,.948,d,orange)
    box(x-.86,2.16,z,4.57,.38,d,green)
    if(k.cab){
      k.cab(x+2.21,1.88,z,1.81,.85,2.21)
      box(x+1.383,1.856,z,.077,.882,2.226,night)
      box(x+2.972,1.414,z,.286,.146,2.126,steel)
      for(const side of sides)box(x+1.789,1.353,z+side*.574,.17,.633,.69,night)
    }else box(x+2.21,1.88,z,1.81,.85,2.21,0x234455)
    box(x+2.21,2.33,z,1.85,.08,d,pearl)
    box(x+3.1,.7,z,.176,.37,d,steel)
    for(let i=0;i<4;i++)detail(x+3.154,.875+i*.107,z,.068,.071,1.239,i%2?stone:night)
    detail(x+3.19,.619,z,.061,.202,.548,pearl)
    detail(x+3.125,1.877,z,.079,.853,.054,steel)
    box(x-3.161,.601,z,.16,.261,2.25,steel)
    panel(x-3.16,1.51,z,2.05,.626,prints[4],-PI/2,null)
    solid(a.ad,orange)
    for(const j of sides){
      const edge=z+j*1.158
      // Door rebate and opening quarter-light, stamped waist moulding,
      // paired wipers and the chrome lip of the front bumper.
      if(!k.cab)detail(x+2.209,1.884,edge,1.382,.784,.019,0x254357)
      detail(x+2.635,1.884,edge+j*.016,.058,.807,.037,steel)
      beam(x+1.62,1.527,x+2.041,2.218,edge+j*.024,.033,0x678c9c)
      for(const t of [1.487,2.978])detail(x+t,.986,edge+j*.011,.033,.859,.04,steel)
      detail(x+2.232,1.032,edge+j*.025,1.484,.034,.033,pearl)
      k.incline(x+3.139,1.652,z+j*.536,.057,.046,.893,steel,j*.289)
      detail(x+3.186,.807,z+j*.827,.053,.079,.555,stone)
      detail(x-3.152,1.91,z+j*1.045,.077,.611,.094,stone)
      detail(x-.866,2.274,edge,4.504,.047,.057,pearl)
      detail(x+2.17,1.416,edge,1.69,.073,.038,pearl)
      detail(x+1.73,1.198,edge,.331,.057,.086,steel)
      for(const u of [1.51,2.997])box(x+u,1.874,edge,.102,.87,.091,orange)
      detail(x+2.763,1.651,edge+j*.05,.14,.214,.125,steel)
      detail(x+2.755,1.697,edge+j*.101,.091,.163,.069,stone)
      detail(x-.85,.679,edge,4.43,.124,.067,green)
      light(x-3.17,.933,z+j*.923,.054,.287,.218,0xff5044)
      for(const end of sides)detail(a.ad.x+end*2.272,2.975,edge,.036,1.195,.043,pearl)
      for(const dir of sides){
        const u=x+dir*2.01,v=z+j*1.128
        // Tyre tread, wheel-arch trim and five spoke steel wheels share
        // the sector's beam batch. No independent wheel meshes.
        box(u,.46,v,.578,.558,.127,night)
        for(let n=0;n<12;n++){
          const t=n*PI/6,a=t+PI/6
          beam(u+.369*cos(t),.46+.369*sin(t),u+.369*cos(a),.46+.369*sin(a),v,.191,night)
          if(n<6)beam(u+.494*cos(t),.46+.494*sin(t),u+.494*cos(a),.46+.494*sin(a),edge+j*.052,.078,steel)
          beam(u+.228*cos(t),.46+.228*sin(t),u+.228*cos(a),.46+.228*sin(a),edge+j*.082,.066,stone)
        }
        k.hub?.(u,.46,edge+j*.087)
        for(let n=0;n<5;n++){
          const t=n*PI*.4
          beam(u,.46,u+.224*cos(t),.46+.224*sin(t),edge+j*.087,.063,pearl)
          detail(u+.085*cos(t),.46+.085*sin(t),edge+j*.124,.034,.033,.024,steel)
        }
        detail(u,.46,edge+j*.108,.129,.119,.074,stone)
        k.hub?.()
      }
      panel(x-.86,1.641,z+j*1.175,4.028,1.007,prints[1],facing(j),null)
      panel(a.ad.x,2.97,z+j*1.163,4.49,1.2,prints[0],facing(j),null)
      light(x+3.148,.96,z+j*.86,.047,.31,.43,white)
      for(let n=0;n<5;n++){
        const r=.28+.1*n
        round(a.horns.x+j*(.146+n*.21),3.97,z,.285,r,r,n===4?pearl:stone,true)
      }
      round(a.horns.x+j*1.111,3.97,z,.039,.54,.54,night,true)
      round(a.horns.x+j*1.133,3.97,z,.033,.216,.216,steel,true)
      round(a.horns.x+j*1.144,3.97,z,.034,.117,.117,pearl,true)
      beam(a.horns.x+j*.11,3.626,a.horns.x+j*.764,3.817,z+j*.119,.061,steel)
      detail(a.horns.x+j*.976,3.602,z,.168,.064,1.969,stone)
    }
    box(a.horns.x,3.747,z,.241,.317,.284,steel)
  }
}

function redHouse({x,z,backing,roof,jambs,canopy},{box,trackBox,tri,panel,quad,light,detail}){
  // A continuous brick drum with dressed stone piers and an octagonal roof.
  // The polygon winding also gives each roof cap an upward normal.
  const tan=Math.tan(PI/8),brick=0x954335,tile=0x424e57
  for(let j=0;j<8;j++){
    const yaw=j*PI/4,dx=sin(yaw),dz=cos(yaw)
    function piece(u,y,r,w,h,d,c,lit=false){
      trackBox(x+dx*r+dz*u,y,z+dz*r-dx*u,w,h,d,c,0,yaw,lit)
    }
    const radius=backing.w/2,width=2*radius*tan
    piece(0,4.2,radius-.156,width,8.4,.31,brick)
    for(const [k,key] of brickPanels.entries()){
      panel(x+dx*(radius+.012),1.4+2.8*k,z+dz*(radius+.012),width,2.8,key,yaw,null)
    }
    piece(0,.165,radius+.028,width,.33,.279,0x5c5550)
    piece(0,8.116,radius+.052,width,.127,.412,0x683525)
    for(let n=-3;n<=3;n++)piece(n*.981,7.939,radius+.104,.268,.253,.304,0xbc7654)
    for(const side of sides){
      piece(side*(width/2-.25),4.2,radius,.4,8.4,.28,brick)
      piece(side*(width/2-.25),.46,radius,.56,.93,.46,pearl)
      for(const level of [1.06,3.66,4.21,7.27])piece(side*(width/2-.25),level,radius+.086,.548,.118,.284,pearl)
      piece(side*3.018,3.97,radius+.147,.094,7.21,.096,0x523b36)
      piece(side*2.79,3.8,radius+.147,.094,6.72,.071,0xffb667,true)
      for(const level of [.96,3.45,6.58])piece(side*3.018,level,radius+.172,.158,.055,.166,0x987355)
      piece(side*2.48,2.52,radius+.231,.095,.073,.363,steel)
      piece(side*2.48,2.278,radius+.356,.239,.426,.202,0xf8b15f,true)
      for(const t of [2.048,2.499])piece(side*2.48,t,radius+.356,.324,.071,.28,steel)
    }
    for(const fy of [3.86,7.44,8.29])piece(0,fy,radius,width+.113,.159,.224,pearl)
    for(const base of j===0?[4.07]:[.19,4.07]){
      piece(0,base+1.28,radius+.084,3.94,2.57,.112,night)
      for(let c=-3;c<=3;c++){
        const t=2.15+.92*cos(c*.51)
        piece(c*.531,base+t/2,radius+.145,.47,t,.049,c%2?0x363e43:0x49514e)
        piece(c*.531,base+t-.34,radius+.178,.422,.51,.033,c%2?0x926443:0xb58048,true)
        piece(c*.531,base+t,radius+.184,.51,.136,.126,pearl)
      }
      for(const t of [.81,1.54])piece(0,base+t,radius+.166,3.78,.068,.065,0x633925)
      piece(0,base+.061,radius+.173,4.16,.169,.317,pearl)
      piece(0,base+3.037,radius+.218,.302,.27,.146,0xd5ac7c)
    }
    if(j%2===0)panel(x+dx*9.48,3.85,z+dz*9.48,5.24,1.06,'西門紅樓',yaw,'gold')
    for(const [i,p] of roof.entries()){
      const r=p.w/2,h=p.base+p.h
      piece(0,h-p.h/2,r-.106,2*r*tan,p.h,.212,i===3?brick:tile)
      piece(0,h-.03,r,2*r*tan,.075,.09,i===0?gold:0x71828b,i===0)
      const [u,v]=p.rim[j],[q,t]=p.rim[(j+1)%8]
      tri([x,h,z],[q,h,t],[u,h,v],tile)
      if(i<3){
        const next=roof[i+1],high=next.base+next.h
        const [a,b]=next.rim[j],[c,d]=next.rim[(j+1)%8]
        const dye=[0x465156,0x465960,0x364850][(i+j)%3]
        tri([u,h,v],[a,high,b],[q,h,t],dye)
        tri([q,h,t],[a,high,b],[c,high,d],dye)
        const run=hypot(a-u,b-v)
        trackBox((a+u)/2,(h+high)/2+.024,(v+b)/2,.127,.106,hypot(run,high-h),0x7a867c,
          -Math.atan2(high-h,run),Math.atan2(a-u,b-v))
      }
    }
  }
  const edge=z+backing.d/2
  // The forecourt follows the octagon rather than crossing the street.
  for(let j=0;j<8;j++){
    const [u,v]=backing.rim[j],[q,t]=backing.rim[(j+1)%8]
    const edge=(u,v,s,h)=>[x+(u-x)*s,h,z+(v-z)*s]
    for(const [s,r,h,c] of [[1,1.32,.032,0x8b7865],[1,1.098,.039,0x58433b],[1.22,1.24,.044,0xd7b87a]]){
      const a=edge(u,v,s,h),b=edge(q,t,s,h),d=edge(u,v,r,h),e=edge(q,t,r,h)
      tri(a,b,e,c);tri(a,e,d,c)
    }
  }
  for(let k=-4;k<=4;k++)detail(x+k*.665,3.078,canopy.z,.086,.157,canopy.d,0x8d5a42)
  quad(x,39.87,4.75,1.84,.051,0x635851)
  for(let k=-4;k<=4;k++)quad(x+k*.486,39.87,.021,1.819,.058,0x3b3b37)
  for(const b of jambs){
    box(b.x,b.h/2,b.z,b.w,b.h,b.d,brick)
    for(const level of [.18,2.92])box(b.x,level,b.z,b.w+.11,.36,b.d+.06,pearl)
  }
  for(const side of sides){
    const u=x+side*1.1
    box(u,1.55,edge+.072,2.19,3.1,.134,0x5c3026)
    for(let j=-1;j<=1;j++){
      box(u+j*.65,.493,edge+.15,.54,.73,.06,wood)
      for(const t of [1.46,2.48])box(u+j*.65,t,edge+.145,.55,.94,.044,0x364653)
    }
    box(x+side*.131,1.18,edge+.191,.061,.46,.066,0xf3a54c)
    light(u,2.807,edge+.173,1.89,.04,.04,white)
  }
  box(x,canopy.base+canopy.h/2,canopy.z,canopy.w,canopy.h,canopy.d,tile)
  light(x,canopy.base,canopy.z+.91,canopy.w,.041,.067,gold)
  light(x,13.82,z,2.03,.072,2.03,gold)
  // Pavers radiate across the pedestrian forecourt to the live stage.
  for(let j=0;j<17;j++)for(let i=0;i<4;i++){
    const x0=-688+j*5,z0=12+i*4
    const west=[x0,.026,z0],east=[x0+5,.026,z0],a=[x0+5,.026,z0+4],b=[x0,.026,z0+4]
    tri(west,b,a,[0x91705d,0x7a776e,0x436f77,0x805155][(j+2*i)%4])
    tri(west,a,east,(i+j)%2?0x8f8674:0x586978)
  }
  for(const side of sides)quad(-640+side*35,53,20,47,.014,0x8d7265)
}
