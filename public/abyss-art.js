import {platformExterior,pressureShell} from './site-exteriors.js'
import {chamber,workbench} from './abyss-exhibits.js'
import * as T from 'three'
import {boardingDock,seabed,transitStops,cabinFurniture,deckStations,lockGate} from './abyss.js'
const {sin,cos,PI}=Math
const navy=0x102338,steel=0x466580,ice=0xb3cbda,teal=0x37e0d2,orange=0xff9848,red=0xfc5661,blue=0x2978b9
const glass=new T.MeshBasicMaterial({color:0x459fb6,transparent:true,depthWrite:false,opacity:.14,side:T.DoubleSide})
function deckStation({x,y,z,w,h,d,label},{box,detail,round,light,panel}){
  const dive=z===32,accent=dive?orange:teal
  box(x,y+h/2,z,w,h,d,navy)
  for(const level of [.12,2.08,2.63])box(x,y+level,z,w+.04,.14,d+.05,steel)
  for(const s of [-1,1]){
    const front=z+s*.48
    panel(x,y+2.36,front,1.68,.37,label,s<0?PI:0)
    light(x,y+2.67,front,1.51,.048,.048,accent)
    if(dive){
      for(const offset of [-.51,0,.51]){
        round(x+offset,y+1,z+s*.46,.34,1.37,.34,ice)
        for(const level of [.54,1.43])detail(x+offset,y+level,z+s*.62,.37,.11,.07,orange)
        detail(x+offset,y+1.79,front,.15,.22,.18,steel)
        detail(x+offset,y+1.91,front,.29,.07,.17,red)
      }
    }else{
      detail(x,y+1.34,front,1.5,1.16,.07,steel)
      detail(x,y+1.34,z+s*.53,1.39,1.04,.06,navy)
      for(let i=0;i<3;i++){
        light(x-.22,y+1.64-.31*i,z+s*.58,.89,.07,.04,i?blue:teal)
        light(x+.48,y+1.64-.31*i,z+s*.58,.13,.12,.04,i?ice:orange)
      }
      for(let j=0;j<4;j++)detail(x,y+.33+.09*j,front,1.34,.04,.07,steel)
    }
    detail(x+s*.85,y+1.13,z,.11,1.91,.98,steel)
    for(let j=0;j<3;j++)light(x-1.28-j*.19,y+.05,z+s*.61,.1,.04,.32,accent)
  }
}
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
    if(y<0){
      const centre=u+(v===105&&u===-1530?4:2.88)
      box(centre,h+3.58,v-1.58,2.58,.58,.1,navy)
      for(const s of [-1,1])detail(centre+s*1.11,h+6.85,v-1.58,.05,6.04,.05,steel)
      panel(centre,h+3.58,v-1.51,2.46,.47,text,0,undefined,0,text)
      panel(centre,h+3.58,v-1.65,2.46,.47,text,PI,undefined,0,text)
    }
    for(const side of [-1,1]){
      light(u+side*1.62,h+.037,v,.11,.06,3.45,teal)
      light(u,h+.037,v+side*1.64,3.32,.06,.115,teal)
    }
  }
  if(y>0){
    platformExterior(a,k)
    for(const station of deckStations)deckStation(station,k)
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
    const edge=boardingDock.z-boardingDock.d/2
    for(let i=-4;i<=4;i++){
      detail(x+i,y+.009,boardingDock.z,.93,.018,boardingDock.d,i%2?0x435974:0x394f68)
      if(i)detail(x+i,y+.024,edge+.1,.86,.014,.13,orange)
    }
    for(const s of [-1,1]){
      detail(x+s*.61,y-.45,edge-.07,.08,2.16,.1,orange)
      detail(x+s*.61,y+.59,edge+.21,.08,.08,.62,orange)
      detail(x+s*.61,y+.3,edge+.49,.08,.6,.08,steel)
      light(x+s*.9,y+.044,edge+.53,.14,.046,.69,ice)
    }
    for(let j=0;j<5;j++)detail(x,y-.08-j*.32,edge-.08,1.2,.064,.13,ice)
    return
  }
  pressureShell(a,k)
  if(z===126){
    light(-1457,y+.067,116,.21,.048,2,orange)
    light(-1459,y+.067,117,4,.048,.21,orange)
    light(-1461,y+.067,121,.21,.048,8,orange)
    // Paired moored beacons continue the lock lights into open water.
    // A short amber cap on the seaward end gives a heading in both directions.
    for(const side of [-1,1])for(let i=0;i<5;i++){
      const u=x+side*(10+i),v=z+18+i*12,h=y+3.3+i*.43,bed=seabed(u,v)
      detail(u,(bed+h)/2,v,.065,h-bed,.065,steel)
      detail(u,h-.46,v,.64,.8,.84,navy)
      light(u,h,v,.52,.27,.76,teal)
      light(u,h+.29,v+.25,.27,.31,.24,orange)
    }
    const lip=lockGate.z-lockGate.d/2
    // Keep the centre of the lock clear for hulls and their chase cameras.
    for(const side of [-1,1])panel(x+side*10.66,y+8.12,lip-.28,5.4,.76,label,PI)
    light(x,y+.03,lip-.5,26.8,.03,.15,orange)
    for(const s of [-1,1])for(let j=-9;j<10;j+=3){
      light(x+s*13.28,y+3,z+j,.2,4,.22,teal)
      detail(x+s*12.72,y+6,z+j,1.69,1,.9,orange)
    }
    return
  }
  if(y===-43){
    // Continuous guide line from the release station to the port boarding side.
    const start=Math.max(-1530,x-20),end=Math.min(-1457,x+20)
    if(end>start)light((start+end)/2,y+.067,100,end-start,.048,.21,orange)
    if(x===-1530){
      light(x,y+.067,97,.21,.048,6,orange)
      for(const s of [-1,1]){
        light(x+s*2.31,y+.063,94,2.68,.037,.093,teal)
        light(x+s*3.63,y+.063,93.41,.086,.037,1.25,teal)
      }
    }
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
  const rack=(u,v)=>{
    if(label==='指揮中心'||label==='水下武器測試'){
      box(u,y+2.025,v,3.84,4.05,1.87,navy)
      for(const side of [-1,1]){
        const face=v+.96*side
        if(label==='指揮中心'){
          for(let j=0;j<24;j++)detail(u+1.55*sin(j*PI/12),y+2+1.55*cos(j*PI/12),face,.11,.11,.08,teal)
          for(let j=0;j<8;j++)light(u+1.04*sin(j*PI/4),y+2+1.04*cos(j*PI/4),face,.15,.15,.1,ice)
          k.beam(u,y+2,u+1.28,y+2.87,face,.055,teal)
        }else{
          for(let j=0;j<4;j++)for(const s of [-1,1]){
            const r=1.56-.39*j,c=j%2?ice:orange
            detail(u+r*s,y+2,face,.09,2*r,.09,c)
            detail(u,y+2+r*s,face,2*r,.09,.09,c)
          }
          light(u,y+2,face,.28,.28,.13,red)
        }
      }
      return
    }
    for(let j=0;j<6;j++){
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
  if(label==='核融合核心'){
    // Concentric magnetic coils, with the coolant feed returning overhead.
    for(const s of [-1,1]){
      const u=x+14*s
      for(let j=-1;j<=1;j++){
        box(u+j,y+5.6,z-11,.44,7.15,.44,steel)
        for(let i=0;i<4;i++)detail(u+j,y+3.6+i*1.48,z-11,.63,.25,.63,i===2?orange:navy)
        box(x+7*s,y+8.55+j*.33,z-11,14,.27,.32,steel)
      }
    }
    const coils=[]
    for(let i=0;i<24;i++){
      const a=i*PI/12
      coils.push([2.42*sin(a),2.42*cos(a),0,.59,.47,1.96,i%3?steel:orange,-a],
        [2.05*sin(a),2.05*cos(a),0,.49,.14,1.15,teal,-a])
    }
    motion(k,x,y+6.85,z-11,coils,(m,t)=>{m.rotation.z=t*.27})
    k.round(x,y+6.85,z-11,3.15,3.45,3.15,blue)
    for(let j=-3;j<=3;j++)light(x,y+6.85+j*.45,z-11,3.19-.13*j*j,.1,3.19-.13*j*j,teal)
  }else if(label.includes('反重力')){
    const crown=[]
    for(let j=0;j<36;j++){
      const a=j*PI/18
      crown.push([4*sin(a),1.56*sin(2*a),4*cos(a),.78,.3,.28,j%3?teal:ice,a])
    }
    motion(k,x,y+4,z-6,crown,(m,t)=>{m.rotation.y=t;m.rotation.z=.33*sin(t)})
    light(x,y+4,z-6,2,2,2,0x829aff)
    const samples=[]
    for(let i=-3;i<=3;i++)samples.push([i*2.8,.58*cos(i*3),sin(i),.68,.68,.68,i%2?steel:teal,i*.4])
    motion(k,x,y+3,z-16,samples,(m,t)=>{m.position.y=y+3+sin(t)*.83;m.rotation.z=.11*cos(t)})
  }else if(label==='水下武器測試'){
    for(const s of [-1,1]){
      detail(x+s*1.63,y+.045,z-14,.13,.06,17,orange)
      for(let j=0;j<8;j++)light(x+s*2,y+.075,z-7-j*2,.36,.04,.09,teal)
    }
  }else if(label==='秘密武器庫'){
    for(const j of [-2,2]){
      detail(x+j*6,y+3,z-21,5.62,3.25,.8,navy)
      light(x+j*6,y+3,z-20.56,5.17,2.83,.08,blue)
      for(let n=0;n<9;n++)light(x+j*6+n*.49-2,y+2.68+sin(n),z-20.48,.34,.13,.12,teal)
    }
  }else if(label.includes('列車')||label.includes('全景')||label.includes('水族')){
    if(label==='海底列車'){
      for(const s of [-1,1]){
        detail(x,y+.032,78+s*2.12,39,.04,.24,orange)
        for(let i=-9;i<=9;i++)detail(x+i*2,y+.046,78+s*2.52,1.14,.04,.34,ice)
        box(x,y+6.19,78+s*2.63,39,.39,.28,steel)
        for(let i=-2;i<=2;i++)light(x+i*7,y+5.94,78+s*2.63,4.3,.109,.23,teal)
      }
    }else if(label==='全景海底隧道'){
      for(let i=-2;i<=2;i++)for(const s of [-1,1]){
        k.beam(x+i*7,y+8.82,x+i*7+s*3.35,y+5.65,z-24.58,.23,steel)
        light(x+i*7+s*3.35,y+4.72,z-24.58,.11,1.8,.14,ice)
      }
    }
    const swarm=[]
    for(let j=0;j<28;j++){
      const p=sin(j*3.86)*12,q=cos(j*72)*2.74,r=sin(j)*2,b=.61+j%3*.43,c=j%3?teal:orange
      swarm.push([p,q,r,b,.26,.29,c],[p-b*.56,q+.12,r,.3,.11,.12,c,-.71],[p-b*.56,q-.12,r,.3,.11,.12,c,.71],[p+b*.33,q+.05,r+.16,.08,.08,.07,navy])
    }
    motion(k,x,y+4,z-33,swarm,(m,t)=>{m.position.x=x+8*sin(t*.4);m.position.y=y+4+.67*cos(t)})
    for(let j=0;j<18;j++)detail(x+sin(j)*16,y+.14,z-30,.5,1+j%5,.59,j%3?teal:orange)
  }else if(label==='封鎖區'){
    // Welded shutters mounted against the pressure glass, not an exit.
    for(let j=-5;j<=5;j++)box(x+1.12*j,y+4.05,z-24.82,1.05,5.93,.12,navy)
    for(const s of [-1,1]){
      k.beam(x-6,y+4+s*2.8,x+6,y+4-s*2.8,z-24.69,.28,orange)
      light(x+6.32*s,y+4,z-24.68,.17,5.93,.09,red)
    }
  }else if(label==='故障分艙'){
    for(const s of [-1,1]){
      box(x+s*8.4,y+7.68,z-24,14,.66,.66,steel)
      for(let i=0;i<6;i++)detail(x+s*(1.58+i*2.6),y+7.68,z-24,.26,.86,.86,orange)
      k.beam(x+s*1.4,y+7.67,x+s*.41,y+7.37,z-24,.37,steel)
      for(let i=0;i<7;i++)detail(x+s*(.55+i*.28),y+.016,z-22+i*.31,.21,.023,2.36,blue)
    }
  }else if(label==='潛艇船塢'){
    for(const s of [-1,1]){
      box(x+7*s,y+7.66,z-16,1.15,1,15,steel)
      for(let i=-2;i<=2;i++)detail(x+7*s,y+8.56,z-16+i*3,.29,1.92,.36,navy)
      k.beam(x+7*s,y+7.86,x+2*s,y+6.11,z-19,.41,orange)
      light(x+s*2,y+5.96,z-19,.62,.18,.46,ice)
    }
  }
}
