// All surfaces here append to the current sector's shared material batches.
// Nothing in a plaza allocates its own scene graph or per-frame callback.
import {prints} from './beiping.js'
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
      panel(x+side*.151,y,z,d-.22,h-.22,a.text,side*PI/2,null)
      detail(x,base+h*(.5+side*.31),z-s*d*.39,.47,.21,.63,stone)
      light(x,base+h*(.5+side*.49),z,.33,.09,d,color)
    }
    light(x,y,z+s*1.15,.32,h,.09,color)
    if(i%2===0)for(let j=0;j<6;j++)light(x,base+.42+j*(h-.84)/5,z+s*1.22,.12,.14,.09,white)
    return
  }
  if(part==='marquee'||part==='poster'){
    const front=z+s*(d/2+.016)
    solid(b,night)
    if(part==='poster'){
      for(let j=-1;j<=1;j++){
        const u=x+j*3.91
        bays.panel(61+(i+j+1)%3,u,y,front,s,0,3.78,h-.38,0xffffff)
        for(const side of sides)light(u+side*1.92,y,front,.042,h-.21,.06,color)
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
    box(x,.7,z,w,.8,d,wood)
    for(const j of sides){
      for(const side of sides)round(x+j*1.11,.19,z+side*.47,.37,.12,.37,night,true)
      box(x+j*1.21,1.69,z,.08,1.3,.08,pearl)
      panel(x,.68,z+j*.72,2.37,.54,i%2?'奶蛙茶鋪':'鹽酥雞',facing(j),null)
    }
    box(x,1.07,z,w,.12,d,steel)
    for(let j=-3;j<=3;j++){
      box(x+j*.425,2.46,z,.423,.29,1.88,j%2?color:pearl)
      detail(x+j*.294,1.23,z+.32,.24,.19,.28,j%2?0xdf8b47:pearl)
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
      light(x,base+.12,v,w,.115,.21,bridge?gold:ice)
      light(x,base+.021,z+side*1.52,w-.21,.058,.13,white)
      detail(x,high+.018,z+side*1.47,w,.036,.12,0xc4a965)
      if(bridge){
        moving(x,base+.12,v+side*.117,1.43,.127,.044,white,16.7,6,side*PI/2)
        panel(x,high+.61,v+side*.09,5.37,.92,'香堤步道',facing(side),null)
      }
    }
    for(let j=1;j<w/2;j+=2.4)for(const side of sides)detail(x+j*side,high+.013,z,.025,.015,3.51,steel)
    return
  }
  if(part==='stairs'){
    const first=a.steps[0],last=a.steps.at(-1),length=a.steps.length*first.d
    const v=(first.z+last.z)/2
    solid(b,stone)
    box(x,.22,z,w,.44,d,steel)
    for(const j of sides){
      light(x+j*.476,y,z,.036,h-.57,.16,gold)
      beam(x,4.86,x+j*2.92,h-.1,z,.18,pearl)
      const u=x+j*(first.w/2-.065)
      k.incline(u,last.h/2+1,v,.146,.122,hypot(length,last.h),stone,-Math.atan(last.h/length))
      k.incline(u,last.h/2+.38,v,.106,.068,hypot(length,last.h),pearl,-Math.atan(last.h/length))
    }
    for(const [index,p] of a.steps.entries()){
      solid(p,index%2?0x8a9498:0x94999b)
      if(index%4===0||p===last){
        for(const j of sides)box(x+j*(first.w/2-.065),p.h+.48,p.z,.105,1.05,.11,steel)
        light(x,p.h-.017,p.z-p.d/2,p.w-.19,.046,.039,white)
      }
    }
    quad(x,first.z-first.d,first.w,.41,.043,0xefaf52)
    return
  }
  if(part==='showcase'){
    const front=z+d/2
    box(x,y,z-d*.5+.052,w,h,.104,night)
    box(x,base+.157,z,w,.314,d,stone)
    solid(a.canopy,steel)
    light(x,base+h+.12,a.canopy.z+1.25,a.canopy.w,.085,.037,gold)
    bays.glass(x,y,front-.029,w,h,.058,ice)
    for(const j of [-1,0,1]){
      const u=x+j*2
      bays.panel(61+(j+1),u,y,z,1,0,1.75,2.46,0xffffff)
      light(u,y+1.523,z+.08,1.92,.04,.16,white)
    }
    for(let j=0;j<4;j++)box(x+(j-1.5)*2.1,y,front,.088,h,.092,pearl)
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
    for(const j of sides)panel(c.x,c.base+c.h/2,z+j*.044,c.w,c.h,a.text,facing(j),null)
    box(c.x,4.441,z,1.12,.063,.079,steel)
    light(c.x,1.639,z,.94,.051,.094,i%2?gold:mint)
    return
  }
  if(part==='tent'){
    for(const p of a.posts)solid(p,pearl)
    solid(a.desk,green);solid(a.board,orange)
    panel(x,1.38,a.board.z+.057,4.86,1.21,prints[0],0,null)
    for(let j=-3;j<=3;j++){
      const u=x+j*.833
      box(u,3.064-.13*abs(j),z,.836,.29,d,j%2?orange:green)
      for(let f=0;f<4;f++)detail(x+j*.59,.913+f*.051,a.desk.z,.45,.047,.4,f%2?pearl:0xf6e4cd)
    }
    box(x,2.58,z+2,5.84,.45,.16,green)
    panel(x,2.578,z+2.09,4.22,.43,'大洋流服務站',0,null)
    light(x,2.36,z+2.08,5.8,.061,.063,gold)
    for(const j of sides){
      box(x+j*2.01,1.43,a.desk.z,.036,1.12,.036,steel)
      box(x+j*1.78,1.818,a.desk.z,.42,.3,.044,orange)
    }
    return
  }
  if(part==='van'){
    box(x,1.27,z,6.27,1.52,d,orange)
    box(x-.86,2.16,z,4.57,.38,d,green)
    box(x+2.21,1.88,z,1.81,.85,2.21,0x234455)
    box(x+2.21,2.33,z,1.85,.08,d,pearl)
    box(x+3.1,.7,z,.176,.37,d,steel)
    solid(a.ad,orange)
    for(const j of sides){
      for(const k of sides){
        const u=x+k*2.01
        for(let n=-2;n<=2;n++){
          box(u,.45+n*.18,z+j*1.047,.93-.089*n*n,.183,.225,night)
          if(abs(n)<2)box(u,.45+n*.156,z+j*1.14,.49-.116*n*n,.16,.067,stone)
        }
      }
      panel(x-.86,1.71,z+j*1.175,4.36,1.16,prints[1],facing(j),null)
      panel(a.ad.x,2.97,z+j*1.163,4.55,1.2,prints[0],facing(j),null)
      light(x+3.148,.96,z+j*.86,.047,.31,.43,white)
      for(let n=0;n<5;n++){
        const r=.28+.1*n
        round(a.horns.x+j*(.146+n*.21),3.97,z,.285,r,r,n===4?pearl:stone,true)
      }
      round(a.horns.x+j*1.111,3.97,z,.039,.54,.54,night,true)
    }
    box(a.horns.x,3.747,z,.241,.317,.284,steel)
  }
}

function redHouse({x,z,backing,roof,jambs,canopy},{box,trackBox,tri,bays,panel,quad,light}){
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
    bays.panel(56,x+dx*radius,4.2,z+dz*radius,dz,-dx,width,8.4,0xd8846b)
    for(const side of sides){
      piece(side*(width/2-.25),4.2,radius,.4,8.4,.28,brick)
      piece(side*(width/2-.25),.46,radius,.56,.93,.46,pearl)
      piece(side*2.79,3.8,radius+.147,.094,6.72,.071,0xffb667,true)
    }
    for(const fy of [3.86,7.44,8.29])piece(0,fy,radius,width+.113,.159,.224,pearl)
    for(const base of j===0?[4.07]:[.19,4.07]){
      piece(0,base+1.28,radius+.084,3.94,2.57,.112,night)
      for(let c=-3;c<=3;c++){
        const t=2.15+.92*cos(c*.51)
        piece(c*.531,base+t/2,radius+.145,.47,t,.049,c%2?0x5b4c3c:0x795a40)
        piece(c*.531,base+t,radius+.184,.51,.136,.126,pearl)
      }
    }
    if(j%2===0)panel(x+dx*9.48,3.85,z+dz*9.48,5.24,1.06,'西門紅樓',yaw,'gold')
    for(const [i,p] of roof.entries()){
      const r=p.w/2,h=p.base+p.h
      piece(0,h-p.h/2,r-.106,2*r*tan,p.h,.212,i===3?brick:tile)
      piece(0,h-.03,r,2*r*tan,.075,.09,i===0?gold:0x71828b,i===0)
      const [u,v]=p.rim[j],[q,t]=p.rim[(j+1)%8]
      tri([x,h,z],[q,h,t],[u,h,v],tile)
    }
  }
  const edge=z+backing.d/2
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
