const {sin,cos,PI}=Math
const navy=0x102338,steel=0x506980,ice=0xb3cbda,teal=0x37e0d2,orange=0xff9848,red=0xfc5661,blue=0x2978b9

// Each module stays within one of the pressure vessels' shared footprints.
export function chamber(k,label,u,y,v,side){
 const {detail,box,light,round,beam}=k
 const pod=label==='逃生艙',dock=label==='潛艇船塢',clamp=label.includes('章魚')
 const color=pod?orange:dock?ice:clamp?teal:side<0?0xb786ff:0x88fbb6
 for(const h of [.29,5.87])round(u,y+h,v,4.23,.51,4.23,steel)
 for(let j=0;j<12;j++){
  const a=j*PI/6
  for(const h of [.3,5.83])detail(u+1.92*sin(a),y+h,v+1.92*cos(a),.22,.18,.22,ice)
  if(j%3===1)box(u+1.86*sin(a),y+3,v+1.86*cos(a),.22,5.5,.22,navy)
 }
 if(pod){
  round(u,y+3,v,3.6,4.86,3.6,orange)
  for(const h of [1.12,4.94])round(u,y+h,v,3.72,.32,3.72,navy)
  for(const s of [-1,1])beam(u+s*.93,y+4.41,u-s*.93,y+1.47,v+1.75,.12,steel)
  for(let j=0;j<16;j++){
   const a=j*PI/8
   detail(u+.79*sin(a),y+3.34+.79*cos(a),v+1.85,.31,.31,.16,ice)
  }
  box(u,y+3.34,v+1.82,1.25,1.27,.16,navy)
  light(u,y+3.63,v+1.92,.93,.14,.04,teal)
 }else if(dock){
  for(const s of [-1,1]){
   box(u+s*1.31,y+3,v,.4,5.56,2.4,orange)
   for(let j=0;j<9;j++)detail(u+s*1.31,y+.79+j*.56,v+1.22,.68,.095,.26,ice)
  }
  round(u,y+2.25,v,1.56,3.4,1.56,steel)
  for(let j=0;j<6;j++)round(u,y+.87+.47*j,v,1.82,.18,1.82,navy)
  box(u,y+4.54,v,2.81,.36,1,ice)
 }else if(clamp){
  for(let i=0;i<9;i++){
   const a=i*.83+side,r=1.7-.12*i
   round(u+.51*cos(a),y+.89+i*.52,v+.41*sin(a),r,.47,r,navy)
   round(u+.51*cos(a),y+.96+i*.52,v+.41*sin(a),r+.03,.072,r+.03,i%3?teal:orange)
  }
 }else{
  for(let i=0;i<6;i++){
   const h=i%3,r=1.55-.22*h
   round(u,y+3.45+i*.17,v,r,.28,r,color)
   beam(u+.52*cos(i),y+3.4,u+.91*cos(i),y+1.36+.48*sin(i),v+.54*sin(i),.086,color)
  }
  for(let i=0;i<18;i++)detail(u+sin(i*4)*1.26,y+.9+i*.26,v+cos(i)*1.15,.083,.098,.083,ice)
 }
}
export function workbench(k,label,x,y,z,side){
 const {round,box,detail,light,beam,arc}=k
 const u=x+side*14,v=z-11
 if(label.includes('武器')){
  for(let j=-1;j<=1;j++){
   const a=u+j*1.38
   box(a,y+1.46,v,1.18,.32,6,navy)
   for(let n=0;n<5;n++)round(a,y+2,v-1.8+n*.84,.92,.83,.92,n===1?orange:n===3?navy:steel)
   box(a,y+1.96,v,1.01,.82,4.6,steel)
   for(let i=-1;i<=1;i++)box(a,y+1.96,v+i*1.66,1.06,.86,.16,i?orange:ice)
   detail(a,y+1.97,v+2.55,.29,1.13,.54,navy)
   detail(a,y+1.97,v+2.55,1.13,.29,.54,navy)
  }
 }else if(label.includes('指揮')||label.includes('列車')){
  for(let i=-2;i<=2;i++){
   const a=side*(1.57-i*.19),p=u+side*(1.7-1.76*cos(i*.41)),q=v+i*1.25
   arc(p,y+1.52,q,1.39,.41,1.51,navy,a)
   arc(p+side*.44,y+2.23,q,1.33,1.05,.11,navy,a)
   for(let j=0;j<4;j++)light(p+side*.18,y+1.94+j*.17,q,.1,.066,.84-.12*j,j===i?orange:teal)
   for(let j=0;j<3;j++)detail(p-side*.34,y+1.77,q-.34+j*.28,.14,.063,.13,j===0?orange:ice)
  }
 }else if(label.includes('宿舍')){
  for(let i=-1;i<=1;i++){
   const q=v+i*2
   detail(u,y+1.34,q,3.8,.08,1.67,navy)
   for(let j=-1;j<=1;j++)round(u+j*1.15,y+1.58,q,.63,.42,.63,j?ice:blue)
  }
 }else if(/全景|水族|異星/.test(label)){
  for(let i=0;i<13;i++){
   const a=u+1.77*cos(i*5),q=v+2.5*sin(i*4),h=1.8+cos(i)*.39
   beam(a,y+1.3,a+.36,y+h,q,.16,i%2?red:orange)
   beam(a+.36,y+h,a+.13,y+h+.42,q,.12,i%2?orange:teal)
  }
 }else{
  const fault=/故障|封鎖/.test(label)
  for(let j=-1;j<=1;j++){
   const q=v+j*2.13
   round(u,y+1.53,q,1.67,.45,1.67,navy)
   round(u,y+2.17,q,1.07,1.11,1.07,steel)
   round(u,y+2.78,q,1.36,.14,1.36,fault?red:orange)
   for(const s of [-1,1])box(u+s*1.24,y+1.76,q,.35,.83,.35,steel)
   light(u,y+2.19,q+.54,.29,.39,.07,fault?red:teal)
  }
 }
}
// Shared network timestamp, local animation. No remote camera or preview ship.
export function wakeProjection(v,t,eye,{halos,walls,rims,mist}){
 if(v.kind!=='kraken'||eye.y> -32||Math.abs(eye.x+1530)>53||Math.abs(eye.z-94)>51)return
 const awake=!!v.waking,here=v.hp>0&&Math.hypot(v.x+1455,v.z-125)<4
 const x=-1530,y=-39.97,z=88.4
 halos.add(x,y-2.75,z,3.8,1,3.8,0,here?0x54eddb:0xff8452)
 if(!here)return
 const sec=awake?7+t-v.waking:v.released?7:0
 if(sec>=5.5){
   const a=t*.65
   rims.add(x+4.4*sin(a),y-2.58,z+4.4*cos(a),.32,.3,.32,0,0xff3d47)
 }
 const body=awake?0x61c2ff:0x429aaa
 // Inside the ring, thin the whole silhouette as well as the closest joints.
 // The eight floor indicators are independent of the camera.
 const range=Math.hypot(eye.x-x,eye.z-z)
 const silhouette=Math.min(1,Math.max(0,(range-1.7)/2.7))
 const scale=(u,h,v)=>silhouette*Math.min(1,Math.max(0,(Math.hypot(eye.x-u,eye.y-h,eye.z-v)-1.25)/1.7))
 const core=scale(x,y,z)
 if(core>0)mist.add(x,y,z,1.48*core,1.68*core,1.48*core,0,body)
 if(core>0)rims.add(x,y,z+1.2*core,.81*core,.43*core,.32*core,0,sec>5?0x6fffff:0xff7c47)
 for(let i=0;i<8;i++){
  const a=i*PI/4,dx=sin(a),dz=cos(a)
  const release=Math.max(0,Math.min(1,sec-i*.64))
  const c=release>.8?0x63fff2:0xff9743
  for(let j=0;j<6;j++){
   const r=.86+j*(.32+release*.29)
   const u=x+dx*r,h=y-.59-j*.29+release*.48*sin(j+t*4),v=z+dz*r,k=scale(u,h,v)
   if(k>0){
     const radius=(.29-.027*j)*k
     mist.add(u,h,v,radius,radius,(.28+.09*release)*k,a,body)
   }
  }
  rims.add(x+dx*2.7,y-2.58,z+dz*2.7,.68,.11,.18,a,c)
  const len=5.2-4.95*release
  const line=scale(x+dx*2.7,Math.max(y+3.6-len,Math.min(eye.y,y+3.6)),z+dz*2.7)
  if(line>0)walls.add(x+dx*2.7,y+3.6-len/2,z+dz*2.7,.07*line,len,.07*line,a,c)
 }
}
