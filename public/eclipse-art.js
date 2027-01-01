import {relayPad} from './abyss.js'
import {workshops} from './eclipse-workshops.js'
import {rangePlot} from './flight-range.js'
import {installation,blastDoor} from './eclipse-exhibits.js'
import {researchRooms} from './eclipse-rooms.js'
import {craneBaseX,consoles,areas,labRows} from './eclipse.js'
const {sin,cos,PI}=Math
const plates={
  lift:'母艦升降台',
  south:'南出口 · 空間滑軌  ↑',
  project:'PROJECT VOIDWALKER',
  restricted:'最高機密 · 空間穿梭實驗機庫',
  authorized:'AUTHORIZED PERSONNEL ONLY',
  cargo:'AREA-77 · 空降貨梯',
  eclipse:'AREA-77   /   PROJECT ECLIPSE',
  mine:'封存 · 運輸井',
  vent:'排水維修道',
  abyss:'ABYSS-07  ⇄  AREA-77',
  alpha:'A-01　溶甲引擎',beta:'A-02　重力武器',secret:'B2　原型機庫',power:'備用電源　←　反物質核心',
  safety:'B4 · 最高機密   /   VOIDWALKER'
}
export const labSigns=[...Object.values(plates),...areas.flatMap(a=>a.slice(1)),...consoles.map(q=>q[4])]
const shell=0x1e2540,gold=0xe9b559,blue=0x54cff8,metal=0x526680,uv=0xaa7aff
// Mount the launch diagrams on the actual bulkheads, clear of the flight
// corridor (24 m wide, 14 m high). All pieces use the sector's shared batches.
function vaultLining({x,y,z},{box,detail,light,panel,beam}){
 const north=z-33.32,south=z+33.32
 const inset=0x10162a,rail=0x384763
 for(const side of [-1,1]){
   const u=x+side*21.5
   for(const [face,dir] of [[north,1],[south,-1]]){
     const front=face+dir*.15
     box(u,y+8,face,17,15.7,.19,rail)
     box(u,y+8,front,15.9,14.52,.15,inset)
     for(const offset of [-7.45,7.45]){
       box(u+offset,y+8,front+dir*.11,.39,14.4,.16,metal)
       for(let i=0;i<5;i++)light(u+offset,y+2+i*2.9,front+dir*.21,.16,1.85,.07,i===0?gold:blue)
     }
     for(let j=0;j<3;j++){
       const p=u+(j-1)*4.51
       box(p,y+4.36,front+dir*.08,4.22,6.4,.12,rail)
       for(let i=0;i<6;i++)detail(p,y+2+i*.72,front+dir*.18,3.25,.33,.12,inset)
       light(p,y+6.93,front+dir*.17,3.16,.085,.06,j===1?gold:uv)
     }
     // Leave the outside edges clear of the diagonal gantry columns
     // as seen from the pilot's chase camera.
     panel(u-side*1.15,y+12.65,front+dir*.13,9.5,1.13,side<0?plates.safety:plates.project,dir<0?PI:0,'gold')
     for(let j=0;j<3;j++){
       const tip=u+side*(1.4+j*1.57)
       for(const s of [-1,1])beam(tip,y+9.63,tip+side*1.15,y+9.63+s*.86,front+dir*.21,.21,gold)
     }
   }
   // The west wall contains the access door. Keep that central bay clear.
   for(const dz of [-23,-12,0,12,23]){
     if(side<0&&!dz)continue
     const p=x+side*31.22
     box(p,y+9,z+dz,.21,17.8,9.5,rail)
     box(p-side*.16,y+9,z+dz,.2,16.65,8.56,inset)
     for(let j=-2;j<=2;j++){
       const h=3+2*Math.cos(j*1.6+dz)
       light(p-side*.28,y+4+h/2,z+dz+j*1.14,.09,h,.48,j?blue:gold)
     }
     if(!dz)panel(p-side*.29,y+12,z,7.8,1.04,plates.safety,-side*PI/2)
     else for(let i=0;i<4;i++)detail(p-side*.28,y+10+i*.71,z+dz,.08,.31,6.6,metal)
   }
   light(x+side*12.12,y+7,south-.08,.18,13.9,.12,blue)
   for(let j=0;j<7;j++)light(x+side*12.23,y+.97+2*j,south-.16,.38,.44,.08,gold)
 }
 box(x,y+16.03,south,24.1,3.74,.28,rail)
 panel(x,y+16.03,south-.18,19,2.14,plates.south,PI,'gold')
 light(x,y+14.21,south-.16,24,.12,.09,blue)
 // Orthographic phase-coil diagram opposite the pilot, aligned with the core.
 box(x,y+8.3,north,24.8,16.5,.18,inset)
 for(let i=0;i<32;i++){
   const a=PI*i/16,b=a+PI/16
   for(const r of [3.3,4.75]){
     if(r>4&&i%8===7)continue
     beam(x+r*cos(a),y+7+r*sin(a),x+r*cos(b),y+7+r*sin(b),north+.16,.19,r>4?metal:uv)
   }
   if(i%4===0)light(x+4.11*cos(a),y+7+4.11*sin(a),north+.22,.57,.57,.08,gold)
 }
 for(const s of [-1,1])for(let i=0;i<6;i++)light(x+s*(6+i),y+7,north+.16,.28,5.9-i*.86,.09,i===0?gold:blue)
 panel(x,y+13.63,north+.18,18,1.55,plates.restricted,0,'gold')
}
function orbit(k,motion,x,y,z,r,i){
 const points=[]
 for(let j=0;j<48;j++){
  const a=j*PI/24
  points.push([r*sin(a),r*cos(a),0,r*.128,j%4?.27:.64,.35,j%4?metal:i%2?uv:gold,-a])
 }
 motion(k,x,y,z,points,(m,t)=>{
  m.rotation.set(1+i*.24,.36*sin(t*.4+i),t*(i%2?.33:-.26))
 })
}
export function labArt(a,k,motion){
 const {round,box,light,panel}=k,{x,y,z,id}=a
 if(id==='tube'){
  for(let j=-36;j<=36;j+=6)for(const s of [-1,1]){
   box(x+s*11.45,y+6,z+j,.76,12,.42,metal)
   light(x+s*10.99,y+5,z+j,.1,.42,3,blue)
   light(x+s*5,y+.06,z+j,.31,.08,3.9,gold)
  }
  panel(x,y+9,z+39.3,16,1.4,plates.south,PI)
  return
 }
 const vault=id==='vault'
 for(const [op,u,h,v,text] of consoles){
  if(h!==y||vault!==(u>=1596&&h===-65)||(id==='prototype')!==(op==='returnLab'))continue
  const c=y===-65?gold:blue
  box(u,h+.55,v-1.39,1.75,1.1,.47,shell)
  light(u,h+1.03,v-1.12,1.54,.13,.07,c)
  const width=op==='wake'?2.48:Math.min(4.6,1.16+text.length*.25)
  const gate=op==='testA'||op==='testB'
  const board=gate?u+(op==='testA'?-3.65:3.65):op==='sim'?u+2.85:u
  const frame=!gate&&k.beginFrame?.()
  box(board,h+(gate?3.42:2.02),v-1.39,width+.2,.63,.15,shell)
  panel(board,h+(gate?3.42:2.02),v-1.28,width,.46,text,0,undefined,0,op)
  if(gate)box(board,h+3.42,v-1.5,3.48,.12,.16,metal)
    if(op==='sim')box(u+1.42,h+1.67,v-1.39,3,.1,.1,metal)
  for(const s of [-1,1])box(u+s*(gate?1.98:.72),h+(gate?2.29:1.44),v-1.39,.09,gate?4.58:.72,.09,metal)
  if(frame)frame(board,h+2.02,v-1.32,width)
  for(const s of [-1,1])light(u+s*1.25,h+.052,v,.07,.062,2.72,c)
 }
 if(id==='prototype'){
  for(const s of [-1,1]){
   panel(x,y+6.5,z+s*36,13,1.65,s>0?plates.alpha:plates.beta,s>0?PI:0)
   for(let j=0;j<32;j++){
    const a=j*PI/16
    k.arc(x+7*sin(a),y+.055,z+22*s+7*cos(a),1.2,.055,.22,j%4?blue:gold,a)
   }
   for(let j=-3;j<=3;j++){
    light(x+18*s,y+11.7,z+j*10,.29,.1,7,blue)
    light(x+10*s,y+.055,z+j*10,.15,.1,7,uv)
    box(x+18*s,y+4,z+j*10,1.1,8,.72,metal)
    box(x+16*s,y+8,z+j*10,5,.68,.72,metal)
    light(x+14*s,y+7.63,z+j*10,1,.17,.72,gold)
   }
  }
  panel(x,y+5,z-.6,12,1.45,plates.secret,PI)
  panel(x,y+5,z+.6,12,1.45,plates.secret)
  return
 }
 if(vault){
  vaultLining(a,k)
  panel(1600,-59.4,-1448,7,1,plates.project)
  panel(1600,-60.6,-1448,7,1,plates.restricted)
  panel(1600,-61.8,-1448,7,1,plates.authorized)
  for(let j=0;j<48;j++){
   const a=j*PI/24,dx=sin(a),dz=cos(a)
   for(const h of [7,19]){
    if(h===7&&(j<4||j>44))continue
    box(x+28*dx,y+h,z+28*dz,4.12,.54,3.15,metal)
    light(x+26.37*dx,y+h,z+26.37*dz,3.44,.14,.15,j%3?uv:gold,a)
   }
   if(j%3===0&&j!==0&&j!==36)box(x+29*dx,y+17,z+29*dz,1.1,34,1.1,shell)
   light(x+9*dx,y+.06,z+9*dz,1.07,.1,.19,j%4?uv:gold,a)
  }
  for(const s of [-1,1]){
   for(let j=0;j<7;j++){
    const h=-28+j*4
    light(x+15.9*s,h,z,.07,.21,31,uv)
    light(x,h,z+15.9*s,31,.21,.07,blue)
   }
   light(x-19,y+.06,z+s*1.8,23,.07,.13,gold)
   for(let j=0;j<3;j++){
    const v=z+(j-1)*11,baseX=craneBaseX(s,j)
    round(baseX,y+1.5,v,2.8,3,2.8,shell)
    box(baseX,y+5,v,1.1,5,1.2,metal)
    light(baseX,y+7,v,1.14,.36,1.25,gold)
   }
  }
  return
 }
 if(y===-65){
   blastDoor(k,motion)
   // Face the approach from the release console, not the blocked centre line.
   box(1573,y+2.15,-1440.93,5.47,.94,.09,shell)
   panel(1573,y+2.15,-1440.87,5.35,.82,'沿南側繞行   →   機庫',0,'gold')
   const strips=[]
   for(let j=0;j<6;j++)strips.push([j*.83,0,0,.69,.092,.054,0x6ed7e5])
   motion(k,1570.9,y+1.57,-1440.85,strips,(m,t)=>{
     m.visible=k.shared.lab?.vaultEnd>t
     m.scale.x=.4+.6*Math.min(1,Math.max(0,t-k.shared.lab?.vaultAt||0))
   })
 }
 if(y<0)researchRooms(a,k,motion,plates)
 if(y>=0)workshops(y,k.box,k)
 if(y===7)rangePlot(k,motion)
 if(y===0){
   const parts=[]
   for(let j=0;j<24;j++){
     const a=j*PI/12
     parts.push([sin(a)*1.8,.1*cos(2*a),cos(a)*1.8,.51,.25,.42,j%3?metal:blue,a])
   }
   parts.push([0,0,0,2.6,.55,2.6,uv],[0,.36,0,1.4,.62,1.4,blue])
   motion(k,1577,y+2.6,-1416,parts,(m,t)=>{
     const remaining=k.shared.lab?.line-t
     const active=remaining>0
     const stage=active?14-remaining:0
     m.position.x=1577+Math.min(10,stage*.83)
     m.position.y=y+2.42+(stage>10?.98*Math.sin((stage-10)*.77):0)
     m.rotation.y=t*(active?2:.2)
     m.scale.setScalar(stage<4?.4:stage<7?.6:stage<10?.78:1)
   })
   for(let j=0;j<22;j++){
     const u=1576+j*.57
     round(u,1.83,-1416,.49,.15,2.8,metal)
     light(u,1.9,-1414.51,.3,.053,.16,j%4?blue:gold)
   }
   for(let j=0;j<3;j++){
     const u=1577.4+j*4.2
     box(u,5.84,-1416,1.4,1.42,3.14,metal)
     const gripper=[[0,0,0,.3,2.46,.3,shell],[0,-1.21,0,1.45,.36,.46,gold]]
     for(const s of [-1,1])gripper.push([.66*s,-1.56,0,.16,.63,.22,blue])
     motion(k,u,5.8,-1416,gripper,(m,t)=>{
       const d=14-(k.shared.lab?.line-t)-j*5
       m.position.y=5.8-(d>=0&&d<3?Math.sin(d*PI/3):0)
     })
   }
 }
 if(y<0)for(const s of [-1,1]){
   for(let i=0;i<9;i++){
    const v=z-36+i*9
    box(x+34*s,y+3.1,v,1.6,6.2,.65,shell)
    light(x+33.11*s,y+3.1,v,.11,5.7,.22,y===-65?gold:blue)
    light(x+s*19,y+(y===-16?7.35:5.86),v,25,.14,.19,blue)
   }
   light(x+6*s,y+.05,z,.13,.056,74,y===-65?gold:uv)
  }
 const tier=areas.find(([h])=>h===y)
 if(tier){
  for(let i=0;i<4;i++){
   const [u,row]=labRows[i]
   const front=i<2?1:-1
   panel(u,y+4.64,row+front*1.01,5.6,.79,tier[i+1],front>0?0:PI)
   box(u,y+4.64,row+front*.91,5.78,.91,.1,shell)
   if(y<0)for(let j=-2;j<=2;j++)installation(k,motion,tier[i+1],u,y,row,j)
  }
 }
 if(y<0){
   for(const s of [-1,1])for(const sign of [-1,1]){
     const u=x+s*19,v=z+sign*8
     for(const edge of [-1,1]){
       light(u,y+2.8,v+edge*.29,23,.08,.06,sign>0?blue:uv)
       light(u,y+.26,v+edge*.29,23,.046,.06,gold)
     }
     for(let j=-3;j<=3;j++)box(u+j*3.2,y+2.1,v,.26,4.2,.66,metal)
   }
   if(y===-16)panel(x,y+3.4,z-16,10,1.27,plates.power)
 }
 if(y===22){
  for(let j=0;j<3;j++)orbit(k,motion,x,y+13,z,6+2.5*j,j)
  round(x,y+13,z,4,4,4,uv)
  for(let i=0;i<28;i++)light(x+10*sin(i*PI/14),y+.08,z+10*cos(i*PI/14),.47,.13,.47,blue)
  panel(x,y+2.8,z-2,6,.8,plates.cargo)
 }
 if(y===0){
  panel(x,y+6,z+40.4,23,1.63,plates.eclipse)
  for(const s of [-1,1]){
   box(x+s*25,11,z+40,1.6,22,1.5,shell)
   light(x+s*25,11,z+40.8,.32,21.8,.13,uv)
  }
  for(const [u,v,t] of [[1516,-1444,plates.mine],[1560,-1393,plates.vent]]){
   for(const s of [-1,1])box(u+2.9*s,1.9,v,.5,3.8,.66,shell)
   panel(u,4.2,v,6.9,1.2,t)
   light(u,.07,v,5.8,.08,1.7,blue)
  }
 }
 if(y===-26){
  // Keep the entire rotating aperture above the player and off the partition.
  const {x:u,z:v}=relayPad
  orbit(k,motion,u,y+4.1,v,1.84,1)
  for(let i=0;i<32;i++){
    const a=PI*i/16
    light(u+1.8*sin(a),y+.058,v+1.8*cos(a),.22,.035,.22,i%4?uv:blue)
  }
  for(const s of [-1,1])panel(u,y+5.67,v+s*.1,5,.72,plates.abyss,s<0?PI:0)
 }
 if(y===-65)panel(x,y+5,z+34,15,1.54,plates.safety,PI)
}
