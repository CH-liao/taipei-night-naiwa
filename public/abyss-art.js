import {platformExterior,pressureShell} from './site-exteriors.js'
import {chamber,workbench} from './abyss-exhibits.js'
import * as T from 'three'
import {transitStops,cabinFurniture} from './abyss.js'
const {sin,cos,PI}=Math
const navy=0x102338,steel=0x466580,ice=0xb3cbda,teal=0x37e0d2,orange=0xff9848,red=0xfc5661,blue=0x2978b9
const glass=new T.MeshBasicMaterial({color:0x459fb6,transparent:true,depthWrite:false,opacity:.14,side:T.DoubleSide})
export function abyssArt(a,k,motion){
  const {x,y,z,w,d,pieces,label}=a
  const {box,detail,light,panel}=k
  for(const p of pieces){
    if(p[4]===5.8&&p[5]===.18){
      const g=new T.Mesh(k.shared.cube,glass)
      g.position.set(p[0],p[1],p[2]);g.scale.set(p[3],p[4],p[5])
      g.updateMatrix();k.group.add(g)
      // Laminated edges and clamping frames stop at each real hatch.
      const span=p[3],front=p[2]+.14
      for(const h of [y+1.32,y+6.88]){
        detail(p[0],h,front,span,.23,.085,navy)
        detail(p[0],h+.044,front+.05,span,.036,.025,steel)
        for(let j=1;j<span;j+=1.88)detail(p[0]-span/2+j,h,front+.11,.095,.092,.098,ice)
      }
      for(const s of [-1,1]){
        const edge=p[0]+s*(span/2-.23)
        detail(edge,y+4,front,.34,5.8,.16,navy)
        for(let i=0;i<6;i++)detail(edge,y+1.6+i,front+.11,.17,.17,.088,steel)
        for(let i=0;i<4;i++)detail(edge-.21*s,y+6.67-i*.11,front-.042,1.1-i*.23,.091,.027,steel)
      }
    }else box(...p)
  }
  for(const [u,h,v,text] of transitStops)if(h===y&&Math.abs(u-x)<w/2&&Math.abs(v-z)<d/2){
    const offset=y<0?2.88:0
    panel(u+offset,h+3.58,v-1.51,2.46,.47,text)
    for(const side of [-1,1]){
      light(u+side*1.62,h+.037,v,.11,.06,3.45,teal)
      light(u,h+.037,v+side*1.64,3.32,.06,.115,teal)
    }
  }
  if(y>0){
    platformExterior(a,k)
    detail(x+12,y+4.15,z+16,9.4,1.68,.38,navy)
    for(const s of [-1,1]){
      detail(x+12+s*2,y+3.24,z+16,.19,.49,.21,steel)
      panel(x+12,y+4.15,z+16+s*.24,9.28,1.61,label,s<0?PI:0)
    }
    for(let i=0;i<32;i++){
      const t=i*PI/16
      light(x-7+7*sin(t),y+.044,z-6+7*cos(t),1.04,.045,.36,ice,0,t)
    }
    for(const s of [-1,1])detail(x-7+s*2,y+.05,z-6,.76,.05,5,ice)
    detail(x-7,y+.05,z-6,4,.058,.68,ice)
    for(let i=0;i<7;i++)detail(x+15,y+7+i*.74,z-11,4-i*.4,.14,.2,ice)
    light(x+15,y+12,z-11,.21,.22,.21,red)
    detail(x-10,y+9,z+8,15,.8,1.5,orange)
    for(const s of [-1,1])detail(x-4+s*.48,y+6,z+8,.07,6,.07,steel)
    for(let i=0;i<9;i++)detail(x-4+i,y-.45,z-19,.93,.35,5,steel)
    return
  }
  pressureShell(a,k)
  if(z===126){
    light(-1457,y+.067,116,.21,.048,2,orange)
    light(-1459,y+.067,117,4,.048,.21,orange)
    light(-1461,y+.067,121,.21,.048,8,orange)
    panel(x,y+6,z+10.88,10,1.45,label,PI)
    for(const s of [-1,1])for(let j=-9;j<10;j+=3){
      light(x+s*9.36,y+3,z+j,.2,4,.22,teal)
      detail(x+s*8.6,y+6,z+j,1.69,1,.9,orange)
    }
    return
  }
  if(y===-43){
    // Continuous guide line from the release station to the port boarding side.
    const start=Math.max(-1530,x-20),end=Math.min(-1457,x+20)
    if(end>start)light((start+end)/2,y+.067,100,end-start,.048,.21,orange)
    if(x===-1530)light(x,y+.067,97,.21,.048,6,orange)
    if(x===-1450){
      light(-1457,y+.067,108.5,.21,.048,17,orange)
      for(const s of [-1,1])light(x+s*9.1,y+2.04,114.68,.22,4.08,.19,teal)
    }
  }
  const accent=label.includes('故障')||label.includes('封鎖')?red:y===-43?orange:teal
  panel(x,y+6.56,z+2.46,8.8,1.09,label)
  for(let j=-18;j<=18;j+=6){
    if(j||!(y===-19&&(x===-1530||x===-1450||x===-1610)||y===-43&&x===-1610))detail(x+j,y+4.72,z-24.6,.36,9.4,.32,steel)
    if(j||x!==-1530||y===-19)detail(x+j,y+9.44,z,.4,.51,49,steel)
    for(const v of [-12,12])light(x+j,y+9.13,z+v,.21,.12,13,accent)
  }
  for(const side of [-1,1]){
    for(let i=0;i<7;i++){
      const v=z-21+i*7
      detail(x+side*10,y+.017,v,19.92,.02,.062,navy)
      detail(x+side*10,y+8.98,v,18,.25,.37,steel)
      for(let j=0;j<4;j++)detail(x+side*(2.54+j*5),y+.017,v,.05,.022,7,navy)
      detail(x+side*18.84,y+8.41,v,.65,.73,.54,orange)
      light(x+side*18.84,y+7.97,v,.36,.13,.32,accent)
    }
    light(x,y+.046,z+14+side*4,39.94,.05,.13,accent)
    workbench(k,label,x,y,z,side)
  }
  for(let j=0;j<10;j++){
    const u=x-18+j*4
    if(y===-43&&x===-1450&&Math.abs(u-x)<10)continue
    light(u,y+2.41,z+24.6,3.46,.14,.13,accent)
    detail(u,y+4.55,z+24.85,3.76,4,.26,navy)
  }
  const rack=(u,v)=>{for(let j=0;j<6;j++){
    detail(u,y+.48+j*.66,v,3.84,.54,1.87,steel)
    for(let i=0;i<6;i++)light(u+1.34-i*.55,y+.48+j*.66,v+.97,.28,.095,.064,i%3?teal:orange)
  }}
  cabinFurniture(label,(kind,u,v,w,h,d)=>{
    u+=x;v+=z
    if(kind==='rack')rack(u,v)
    if(kind==='chamber')chamber(k,label,u,y,v,u<x?-1:1)
    if(kind==='bed'){
      for(const height of [.51,2.18]){
        detail(u,y+height,v,w,.5,d,ice)
        detail(u,y+height+.44,v-1,2.25,.24,1.1,blue)
        detail(u,y+height+.32,v+1.02,2.4,.16,1.84,u%2?0x298883:steel)
        detail(u,y+height+.42,v+1.55,2.42,.058,.19,ice)
        for(const s of [-1,1])detail(u+s*1.13,y+height+.64,v+.53,.075,.09,2.85,steel)
        light(u+.78,y+height+.69,v-1.85,.53,.069,.08,teal)
      }
      for(const s of [-1,1])for(const r of [-1,1])detail(u+s*1.18,y+1.29,v+r*2,.11,2.58,.11,steel)
    }
    if(kind==='table'){
      detail(u,y+1,v,w,.24,d,orange)
      detail(u,y+.44,v,1,.88,1,steel)
      for(const s of [-1,1]){
        detail(u+s,y+1.16,v,1.38,.07,.97,navy)
        k.round(u+s,y+1.23,v,.68,.11,.68,ice)
        k.round(u+s+.5,y+1.36,v+.24,.23,.41,.23,blue)
        detail(u+s-.54,y+1.24,v,.043,.07,.67,ice)
      }
    }
    if(kind==='bench')detail(u,y+.5,v,w,h,d,navy)
  })
  if(label.includes('核心')||label.includes('反重力')){
    const crown=[]
    for(let j=0;j<36;j++){
      const a=j*PI/18
      crown.push([4*sin(a),1.56*sin(2*a),4*cos(a),.78,.3,.28,j%3?teal:ice,a])
    }
    motion(k,x,y+4,z-6,crown,(m,t)=>{m.rotation.y=t;m.rotation.z=.33*sin(t)})
    light(x,y+4,z-6,2,2,2,0x829aff)
    for(let i=0;i<6;i++)detail(x-9+i*3,y+2+i%3,z-16,1,1,1,steel,.36,i)
  }else if(label.includes('指揮')||label.includes('武器')){
    if(label.includes('水下武器'))return
    for(const j of [-2,2]){
      detail(x+j*6,y+3,z-21,5.62,3.25,.8,navy)
      light(x+j*6,y+3,z-20.56,5.17,2.83,.08,blue)
      for(let n=0;n<9;n++)light(x+j*6+n*.49-2,y+2.68+sin(n),z-20.48,.34,.13,.12,teal)
    }
  }else if(label.includes('列車')||label.includes('全景')||label.includes('水族')){
    const swarm=[]
    for(let j=0;j<28;j++){
      const p=sin(j*3.86)*12,q=cos(j*72)*2.74,r=sin(j)*2,b=.61+j%3*.43,c=j%3?teal:orange
      swarm.push([p,q,r,b,.26,.29,c],[p-b*.56,q+.12,r,.3,.11,.12,c,-.71],[p-b*.56,q-.12,r,.3,.11,.12,c,.71],[p+b*.33,q+.05,r+.16,.08,.08,.07,navy])
    }
    motion(k,x,y+4,z-33,swarm,(m,t)=>{m.position.x=x+8*sin(t*.4);m.position.y=y+4+.67*cos(t)})
    for(let j=0;j<18;j++)detail(x+sin(j)*16,y+.14,z-30,.5,1+j%5,.59,j%3?teal:orange)
  }else if(accent===red){
    for(let j=0;j<20;j++)detail(x+13*sin(j*1.7),y+.67,z-13+cos(j)*6,.8+j%4,1,1.53,steel,j*.12,j)
    for(let j=-3;j<=3;j++)light(x+j*4,y+5.3,z-14,.09,8,.09,red)
  }
}
