// Work inside the physical equipment racks from site-layout. The broad wall
// displays and maintenance details use the sector's existing geometry batches.
const {PI,sin,cos,abs}=Math
const metal=0x577083,dark=0x121d31,brass=0xe8a843,cyan=0x71eff6,uv=0x9a6aff,red=0xfa5340,white=0xd5edec
function dial(k,x,y,z,r,ink,n=24){
 for(let j=0;j<n;j++){
  const a=j*2*PI/n
  k.brace(x+r*sin(a),y+r*cos(a),z,r*6/n,j%3?.06:.16,.07,j%3?ink:white,-a)
 }
}
export function instrumentWall(k,x,y,z,sign,tone,room){
 const {box,detail,light,beam}=k
 const face=z-sign*.13
 box(x,y+2,z,10,2.58,.1,dark)
 if(room==='時間扭曲'){
  for(let j=-2;j<=2;j++){
   const u=x+j*1.89,a=j*1.36
   dial(k,u,y+2,face,.77,white,12)
   beam(u,y+2,u+.55*sin(a),y+2+.55*cos(a),face,.07,tone)
   beam(u,y+2,u-.28,y+2.18,face,.066,cyan)
  }
 }else if(/控制|雷射|重力|傳送|核心/.test(room)){
  for(let i=0;i<3;i++){
   const u=x-3.15+i*3.15
   dial(k,u,y+2,face,.91,tone)
   dial(k,u,y+2,face,.51,metal,12)
   beam(u,y+2,u+cos(i*2)*.81,y+2+sin(i*2)*.81,face,.08,white)
   for(let j=0;j<4;j++)light(u+1.2,y+1.45+j*.36,face,.16,.18,.1,j>i?tone:red)
  }
 }else if(/實驗|時間|生物|供能|折疊/.test(room)){
  for(let j=0;j<32;j++){
   const a=j*.43,b=a+.43,u=x-4.64+j*.29
   for(const s of [-1,1])beam(u,y+2+s*sin(a),u+.29,y+2+s*sin(b),face,.058,s>0?tone:cyan)
   if(j%2===0)detail(u,y+2,face,.043,.1+1.8*abs(sin(a)),.05,metal)
  }
 }else{
  for(let j=-3;j<=3;j++){
   const u=x+j*1.29
   detail(u,y+2,face,1.18,2.22,.14,metal)
   for(let i=0;i<3;i++)detail(u,y+2.74-i*.11,face-sign*.08,.75,.045,.07,dark)
   light(u+.35,y+1.86,face-sign*.08,.13,.34,.07,j===-2?red:tone)
  }
 }
}
function organism(k,motion,x,y,z,n){
 const tint=[0xffbe56,0xbbff9a,0x78e9ff][n]
 const parts=[[0,0,0,.83,.99,.71,tint],[0,.35,0,.63,.58,.54,tint],[0,-.03,.19,.62,.69,.4,0xffefbf],[0,.21,.36,.17,.03,.077,dark]]
 for(const s of [-1,1]){
  parts.push([.16*s,.34,.244,.16,.19,.083,0xf1ffeb],[.16*s,.34,.295,.105,.14,.07,dark],[.138*s,.38,.33,.03,.034,.025,white])
  if(n===1)parts.push([.33*s,.46,0,.34,.35,.16,tint,s*.78],[.34*s,.47,.09,.21,.24,.06,0xf6939a])
  if(n>0)parts.push([.34*s,0,0,.16,.52,.16,tint,s*.31],[.19*s,-.42,.1,.24,.2,.38,tint])
  if(n===2)parts.push([.2*s,.5,.06,.22,.19,.36,tint])
 }
 motion(k,x,y+2.32,z,parts,(m,t)=>{
  const remaining=(k.shared.lab?.bio||0)-t,active=remaining>0
  const stage=active?Math.min(1,(25-remaining)/2,remaining/2):0
  const coords=k.shared.lab?.specimens
  const tx=x+stage*((coords?.[2*n]??x)-x),tz=z+stage*((coords?.[2*n+1]??z)-z)
  const f=active?Math.min(1,Math.max(0,(t-(m.userData.last??t-.2))*15)):1
  m.userData.last=t
  if(stage>0)m.rotation.y=Math.atan2(tx-m.position.x,tz-m.position.z)
  m.position.x+=(tx-m.position.x)*f
  m.position.z+=(tz-m.position.z)*f
  m.scale.setScalar(n===2?1+.42*stage:1)
  m.position.y=y+2.3+sin(t+n)*.16+stage*(abs(sin(t*4+n))*(n===0?1.36:.48)-1.57)
  if(!active)m.rotation.y=0
  m.visible=n!==1||!active||sin(t*2)>.05
 },k.shared.lantern)
}
export function installation(k,motion,room,u,y,z,j){
 const {box,detail,light,round,beam}=k,x=u+j*3.1
 const hot=/失敗|雷射|裝甲/.test(room),tone=hot?red:y===-65?brass:y===-26?uv:cyan
 box(x,y+.54,z,2.1,1.08,1.62,dark)
 detail(x,y+.56,z+.82,1.82,.76,.06,metal)
 for(let n=0;n<3;n++)detail(x-.38,y+.42+.14*n,z+.86,.76,.055,.05,dark)
 light(x+.64,y+.69,z+.86,.19,.13,.06,tone)
 if(y===-16){
  for(const h of [1.18,3.76])round(x,y+h,z,1.72,.23,1.72,metal)
  for(const s of [-1,1]){
   box(x+s*.76,y+2.48,z,.11,2.49,.24,dark)
   light(x+s*.75,y+2.49,z+.13,.051,2.16,.04,tone)
   box(x+s*.36,y+4.87,z,.13,2.04,.13,s>0?metal:tone)
  }
  if(room==='生物培養'&&abs(j)<2){
   organism(k,motion,x,y,z,j+1)
   for(let n=0;n<9;n++)detail(x+sin(n*8)*.57,y+1.32+n*.26,z-.28,.07,.09,.07,white)
  }else if(room==='失敗實驗'){
   for(let n=-1;n<=1;n++)beam(x+n*.23-.2,y+2.89,x+n*.23+.26,y+2.21,z+.62,.04,red)
   for(let i=0;i<4;i++)round(x+sin(j+i)*.58,y+.022,z+1.16+i*.53,1.2-i*.2,.03,.89,0x3d8469)
  }else if(room==='重力反轉'){
   const bits=[[0,0,0,.83,.52,.56,metal,.27],[0,.1,0,.59,.12,.66,brass,.27],[.36,.53,0,.21,.35,.28,dark,-.3]]
   motion(k,x,y+2,z,bits,(m,t)=>{
    const off=k.shared.lab?.backup>t
    const g=off?0:k.shared.lab?.gravity||0
    const lift=[0,.32+.85*abs(sin(t+j)),2.95,1.62+.25*cos(t+j),1.48*(1+sin(t*Math.PI/3))][g]
    m.position.y=y+1.47+lift
    m.rotation.y=g?t+j:0
   })
  }else{
   round(x,y+2.42,z,.86,2.5,.86,dark)
   for(let n=0;n<7;n++)round(x,y+1.49+n*.32,z,1.37,.095,1.37,n%3?metal:tone)
  }
  return
 }
 // All bench silhouettes fit the shared 1.9 × 1.43 pressure frame.
 const h=y+1.8
 if(room==='機甲裝配'){
   box(x,h,z,.42,.59,.21,dark)
   for(const s of [-1,1]){
     beam(x,h+.23,x+s*.54,h+.31,z,.14,metal)
     box(x+s*.53,h+.23,z,.35,.23,.22,brass)
     beam(x+s*.5,h+.24,x+s*.73,h-.29,z,.16,metal)
     beam(x+s*.12,h-.17,x+s*.31,h-.64,z,.18,metal)
     for(const f of [-1,1])light(x+s*.51,h+.22,z+f*.12,.18,.07,.04,cyan)
   }
   box(x,h+.52,z,.28,.25,.21,metal)
 }else if(room==='裝甲測試'){
   for(let i=-1;i<=1;i++){
     const u=x+.57*i
     box(u,h,z,.51,1.39,.21,[metal,brass,white][i+1])
     for(const f of [-1,1])for(let n=0;n<3-i;n++){
       const b=h+.4*sin(j+n*2)
       detail(u,b,z+f*.12,.22,.19,.039,dark)
       beam(u,b,u+.21,b+.17,z+f*.14,.029,dark)
     }
   }
 }else if(room==='時間扭曲'){
   box(x,h,z,1.88,1.4,.14,dark)
   for(const f of [-1,1])for(const s of [-1,1]){
     const u=x+.46*s,v=z+f*.096
     dial(k,u,h,v,.39,cyan,12)
     for(const [a,r,c]of [[.274,.2,white],[.288,.31,white],[s*f>0?28/60:21/60,.35,brass]])
       beam(u,h,u+f*r*sin(a*2*PI),h+r*cos(a*2*PI),v+.04*f,.039,c)
   }
 }else if(room==='空間折疊'){
   for(let i=-3;i<=3;i++){
     const t=i*.19
     for(const s of [-1,1])beam(x+s*.86,h+t,x,h-t*.39,z,.035,s>0?cyan:uv)
     box(x+i*.28,h,z,.041,.12+abs(i)*.34,.08,metal)
   }
 }else if(room==='深淵傳送'){
   for(let i=-7;i<=7;i++){
     const echo=Math.exp(-i*i*.064)
     light(x+i*.104,h,z,.061,.09+echo*(.8+.42*cos(i*4)),.15,i===0?brass:cyan)
   }
   for(const side of [-1,1])for(let i=-3;i<=3;i++)
     detail(x+side*.87,h+i*.19,z,i%3?.07:.16,.042,.19,white)
 }else if(room==='雙向蟲洞'){
   for(const s of [-1,1]){
     const u=x+s*.48
     box(u,h-.55,z,.19,.31,.18,metal)
     dial(k,u,h,z,.44,s>0?brass:0x4b8bff,18)
     light(u,h+.42,z,.22,.072,.08,s>0?brass:cyan)
   }
 }else if(room==='虛空供能'){
   for(const i of [-1,0,1]){
     const u=x+i*.54
     box(u,h,z,.28,1.27,.2,metal)
     light(u,h,z,.091,1.13,.23,uv)
     for(const s of [-1,1])box(u,h+.49*s,z,.41,.14,.26,brass)
   }
 }else if(room==='實驗機庫'){
   for(const s of [-1,1]){
     box(x+s*.81,h,z,.14,1.38,.19,metal)
     beam(x+s*.81,h+.53,x+s*.28,h+.06,z,.11,brass)
   }
   box(x,h+.59,z,1.69,.14,.18,metal)
   dial(k,x,h-.17,z,.37,uv,14)
 }else if(room==='武器庫'){
  for(const s of [-1,1])box(x+s*.83,y+1.8,z,.13,1.5,.19,metal)
  for(let i=0;i<2;i++){
   const h=y+1.46+i*.66
   box(x-.2,h,z,1.13,.27,.21,dark)
   detail(x+.58,h,z,.58,.105,.16,metal)
   detail(x-.15,h-.17,z,.19,.34,.18,brass)
   light(x,h+.11,z+.12,.63,.058,.04,tone)
  }
 }else if(room==='文明收藏'){
  const h=1.06+.17*cos(j*4)
  box(x,y+1.13+h/2,z,.98,h,.21,room==='文明收藏'?0x685148:dark)
  for(let i=0;i<5;i++)beam(x-.34,y+1.22+i*.15,x+.3,y+1.22+i*.15+.13*sin(j+i),z+.12,.044,tone)
  for(const s of [-1,1])box(x+s*.62,y+1.71,z,.14,1.3,.17,metal)
 }else if(hot){
  box(x,y+1.81,z,1.85,1.43,.21,metal)
  dial(k,x,y+1.82,z+.12,.6,white,16)
  for(let i=0;i<6;i++)detail(x+.42*sin(i*4+j),y+1.84+.34*cos(i+j),z+.13,.11,.12,.08,dark)
 }else{
  box(x,y+1.81,z,1.9,1.43,.21,dark)
  for(let i=0;i<12;i++){
   const t=i*.43+j
   light(x+(i-5.5)*.135,y+1.8+sin(t)*.39,z+.127,.106,.085,.045,i%3?tone:white)
  }
  for(let i=0;i<6;i++)detail(x-.41+i*.16,y+1.106,z+.41,.12,.046,.14,white)
 }
}
export function blastDoor(k,motion){
 const {box,light}=k
 // A continuous path from the desk, around both rows of equipment.
 for(const s of [-1,1]){
  light(1582.35,-64.93,-1418+s*.59,20.7,.06,.085,brass)
  light(1592.7+s*.59,-64.93,-1429.25,.085,.06,22.5,brass)
  light(1596.35,-64.93,-1440.5+s*.59,7.3,.06,.085,brass)
  const plates=[[0,2.45,0,.49,4.9,2.5,dark],[0,2.43,.97*s,.53,4.75,.21,brass]]
  for(let j=0;j<6;j++)plates.push([0,.43+j*.79,0,.52,.59,1.5,metal],[0,.43+j*.79,-s*1.14,.56,.28,.19,j%2?brass:cyan])
  motion(k,1595.5,-65,-1440.5,plates,(m,t)=>{
   const lab=k.shared.lab
   const slide=lab?.vaultEnd>t?Math.min(1,Math.max(0,(t-lab.vaultAt)/.85)):0
   m.position.z=-1440.5+s*(1.25+slide*2.54)
  })
  box(1595.5,-62.5,-1440.5+s*2.79,1.8,5,.58,metal)
 }
 box(1595.5,-59.78,-1440.5,1.8,.45,6.1,dark)
 light(1594.56,-59.78,-1440.5,.08,.19,4.4,brass)
}
