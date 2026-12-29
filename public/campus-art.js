import {drawTech} from './tech-campus-art.js'
import {schools as S,track,gateNotices} from './campus.js'

const {PI,sin,cos,atan2,hypot,ceil}=Math
const gold=0xffca72,cyan=0x75edff,red=0xa14a31,stone=0xdcc6a3,iron=0x243946
const sides=[-1,1]

// Tiled, single-atlas elevations. The slabs retain their complete collision
// envelope and the reveals stay just outside each face.
function facade({b,tile,label,side},{bays,box,light,panel}){
  const {x,z,w,d,h,base}=b,brick=tile===56
  const top=base+h,tint=brick?0xffede1:0xf1ffff
  for(const [a,c,length,offset] of [[1,0,w,d/2],[0,-1,d,w/2],[-1,0,w,d/2],[0,1,d,w/2]]){
    const cols=ceil(length/16),width=length/cols,rows=ceil(h/11),height=h/rows
    for(let i=0;i<cols;i++){
      const u=(i+.5)*width-length/2
      for(let j=0;j<rows;j++)bays.panel(tile,x+a*u-c*(offset+.028),base+(j+.5)*height,
        z+c*u+a*(offset+.028),a,c,width,height,tint)
    }
  }
  for(const s of sides){
    for(const t of sides){
      box(x+s*(w/2-.04),base+h/2,z+t*(d/2-.04),.25,h,.25,brick?stone:iron)
      if(!brick)light(x+s*w/2,base+h/2,z+t*(d/2+.1),.115,h,.09,t===s?gold:cyan)
    }
    box(x,top-.34,z+s*d/2,w,.52,.22,brick?stone:iron)
    light(x,top-.62,z+s*(d/2+.15),w-.2,.066,.059,brick?gold:cyan)
  }
  if(label&&side!==-2){
    const y=base+(brick?6.54:Math.min(h*.58,8))
    panel(x,y,z+side*(d/2+.09),Math.min(w-1,label.length*1.58),2.1,label,side<0?PI:0,label===S.post?'green':brick?'red':'blue')
  }
  // Arched recesses in the old colleges. Columns and canopy are physical.
  if(brick&&side!==-2)for(let j=-2;j<=2;j++){
    const u=x+j*w*.21
    for(const k of [0,1])box(u,k?4.2:.24,z+side*8.8,.73,.47,.76,stone)
    if(j===2)break
    const cx=u+.105*w
    for(let i=0;i<8;i++){
      const a=i*PI/8,t=a+PI/8
      bays.panel(56,cx+.082*w*cos(a),3.11+.87*sin(a),z+side*7.08,side,0,.34,.26,0xffd5a0)
      box(cx+.082*w*(cos(a)+cos(t))/2,3.11+.87*(sin(a)+sin(t))/2,z+side*8.8,
        .082*w*(cos(a)-cos(t))+.05,.2,.3,stone)
    }
  }
}

function crown({x,z,h},{round,tri,quad}){
  round(x,.24,z,.73,.48,.73,0x695849)
  round(x,h-.61,z,.69,1.8,.69,0x62773e)
  for(let k=0;k<18;k++)round(x,h-1.42-.484*k,z,.69-.011*k,.05,.69-.011*k,0x695749)
  for(const s of sides){
    quad(x+s*.69,z,.17,1.54,.026,0x85755f)
    quad(x,z+s*.69,1.22,.17,.026,0x85755f)
  }
  quad(x,z,1.22,1.22,.025,0x51402c)
  // Stagger two crowns of arching, split leaves around the trunk.
  for(let i=0;i<13;i++){
    const a=i*2.4+x*.4,c=cos(a),s=sin(a),low=i<7
    const end=(low?3.85:3.19)+.37*cos(z+i),tip=(low?-2.13:.35)+.59*sin(i*7+x)
    const vertex=(t,u,dip=0)=>{
      const curl=.44*sin(a*5+z)*t*t+u
      return [x+c*t*end-s*curl,h+tip*t+1.56*sin(PI*t)-dip+.18*u*sin(t*5+a),z+s*t*end+c*curl]
    }
    const top=low?0x446c36:0x6c9044
    const face=(a,b,c,tint)=>{tri(a,b,c,tint);tri(a,c,b,low?0x244b31:0x3c6b38)}
    for(let j=0;j<11;j++){
      const t=j/11,r=(j+1)/11,w=.055+.48*sin((t+.04)*PI)
      const mid=vertex(t,0),next=vertex(r,0)
      for(const side of sides){
        const tip=r+.044+.027*sin(a+j*4+side)
        const drop=w*(.73+.32*cos(i*j+side))
        const wing=vertex(r,side*w*.31,.067)
        face(mid,next,wing,top)
        const outside=vertex(tip,side*w,drop)
        face(mid,wing,outside,j%3===0?0x527f39:top)
        face(mid,outside,vertex(tip-.059,side*w*.95,drop+.048),low?0x52752c:0x819543)
      }
    }
  }
}

function stadium({x,z},{quad,tri,light}){
  const {r,straight}=track,end=straight/2
  const grass=0x468457,clay=0xaf4d37,verge=0x45664c
  // Each fill owns its part of a single surface. The two end fans share
  // vertices with the inner rim of the track, including at the straights.
  const y=.03,inside=r-8
  quad(x,z,2*inside,straight,y,grass)
  for(const s of sides){
    quad(x+s*(r-4),z,8,straight,y,clay)
    const centre=[x,y,z+s*end]
    for(let j=0;j<32;j++){
      const a=PI*j/32,b=PI*(j+1)/32
      const p=(angle,d,y)=>[x+s*d*cos(angle),y,z+s*(end+d*sin(angle))]
      const A=p(a,r,y),B=p(b,r,y),C=p(a,inside,y),D=p(b,inside,y)
      tri(centre,D,C,grass)
      tri(A,C,D,clay);tri(A,D,B,clay)
      // The surrounding lawn has a rectangular cut-out. Close each
      // corner up to the exact same polygon used for the outermost lane.
      tri([x+s*(j<16?r:-r),y,z+s*(end+r)],A,B,verge)
      for(let i=0;i<=6;i++){
        const radius=r-i*8/6
        const u=p(a,radius,.045),v=p(b,radius,.045),w=p(a,radius-.095,.045),t=p(b,radius-.095,.045)
        const color=i?0xf3d8b3:cyan
        tri(u,w,t,color);tri(u,t,v,color)
      }
    }
    for(let i=0;i<=6;i++)quad(x+s*(r-i*8/6),z,.09,straight,.045,0xffdfb9)
    light(x+s*r,.054,z,.11,.032,straight,cyan)
    quad(x+s*(r-4),z+s*7,8,.22,.06,0xf8e7d8)
    for(let j=0;j<6;j++)quad(x+s*(r-.7-j*8/6),z+s*(9+j),1.1,.2,.06,0xffce9d)
    for(let i=0;i<17;i++){
      const u=x+s*(r-.53-i%6*8/6+.21*sin(i*4)),v=z+s*(11.7+4.25*sin(i*2.3))
      quad(u,v,.082,.19+.07*sin(u),.048+i*.0001,i%3?0x9c4735:0xc26c50)
    }
    quad(x+s*7,z,.1,31,.055,0xc6e4b1)
    quad(x,z+s*15.5,14,.1,.055,0xc6e4b1)
    quad(x,z+s*11,8,.1,.055,0xc6e4b1)
    for(const k of sides)quad(x+k*4,z+s*13.25,.1,4.5,.055,0xc6e4b1)
  }
  quad(x,z,14,.12,.055,0xc6e4b1)
}

// Ribbed, stepped skylights use the exact polygon rings from the collision
// index. The short facet spans are one texture batch, including the caps.
function glassDrum({b},{bays,tri,arc}){
  const {x,z,base,h,rim}=b
  for(let i=0;i<rim.length;i++){
    const [a,c]=rim[i],[u,v]=rim[(i+1)%rim.length]
    const width=hypot(u-a,v-c),cx=(a+u)/2,cz=(c+v)/2
    bays.panel(54,cx,base+h/2,cz,(a-u)/width,(c-v)/width,width,h,0x8cddf1)
    tri([x,base+h,z],[u,base+h,v],[a,base+h,c],0x5098aa)
    arc(cx,base+h,cz,width+.02,.09,.14,0x9cd8dd,-atan2(v-c,u-a))
  }
}

export function drawCampus(o,kit){
  const {part,x,z}=o
  const {quad,round,box,panel,light,arc,incline,bays,moving}=kit
  if(o.tech&&part!=='gates'&&part!=='track'&&part!=='flood')return drawTech(o,kit)
  if(part==='hall')return facade(o,kit)
  if(part==='palm')return crown(o,kit)
  if(part==='drum')return glassDrum(o,kit)
  if(part==='track')return stadium(o,kit)
  if(part==='gates'){
    for(const s of sides){
      if(o.tech){
        panel(x,10.65,z+2.05*s,24,2.1,S.ntust,s<0?PI:0,'blue')
        light(x,9.48,z+2.04*s,29,.11,.08,cyan)
        moving(x,11.89,z+2.07*s,5,.115,.09,gold,11,4,s)
        for(const k of sides){
          light(x+k*11.75,4.6,z+2.05*s,.19,9.2,.12,cyan)
          const u=x+k*8.8
          // Guard window, stone plinth, louvres and barrier reader.
          if(s<0){
            // Keep all of the desk, duty log, monitor and radio inside the
            // collision footprint. Two open sliding windows reveal them.
            box(u,.65,z,3.3,1.3,4,stone)
            box(u,3,z,3.3,.2,4,iron)
            for(const t of sides){
              box(u+t*1.57,2.09,z,.16,1.63,4,0x475f69)
              box(u+t*.48,1.38,z+t*1.6,1.95,.09,.7,0x957150)
              box(u+t*.63,1.55,z+t*1.65,.064,.28,.12,iron)
              box(u+t*.63,1.82,z+t*1.65,.69,.42,.08,iron)
              light(u+t*.63,1.82,z+t*1.696,.59,.33,.016,t===k?0x739fab:0x86af97)
              for(let j=0;j<3;j++)kit.detail(u+t*.69,1.92-.077*j,z+t*1.708,.29-.06*j,.022,.009,0xd8f7ec)
              kit.detail(u,1.45,z+t*1.72,.42,.059,.29,0xe9dfca)
              kit.detail(u+t*1.12,1.54,z+t*1.58,.12,.25,.11,iron)
              kit.detail(u+t*1.12,1.76,z+t*1.58,.027,.19,.027,iron)
              light(u,2.86,z+t*1.32,1.8,.046,.14,0xffedbd)
            }
          }
          const front=z+s*1.87
          panel(u+.14,.94,z+s*2.005,1.4,.37,gateNotices[(k>0?2:0)+(s>0?1:0)],s<0?PI:0,'ink')
          box(u,.23,z+s*1.961,3.3,.46,.11,0x555b5b)
          box(u,2.1,front,.077,1.58,.15,iron)
          for(const t of sides){
            if(t!==s)box(u+t*.75,2.12,front+s*.083,1.4,1.35,.036,0x405e6b)
            kit.detail(u+t*.75,2.61,front+s*.107,1.38,.28,.038,0x73919b)
            kit.detail(u+t*1.24,2.08,front+s*.116,.036,1.28,.055,0xb0c0c2)
            kit.detail(u+t*.75,1.43,front+s*.111,1.38,.087,.042,0x314047)
            box(u+t*1.53,1.61,front,.15,2.93,.17,0x585954)
            for(let i=0;i<3;i++)kit.detail(u+t*1.53,.33+i*.24,front+s*.11,.15,.105,.028,gold)
          }
          box(u,1.34,front+s*.09,3.18,.09,.26,stone)
          box(u,2.92,front,3.32,.13,.16,iron)
          for(let j=0;j<6;j++)kit.detail(u+1.22,.58+.1*j,z+s*1.986,.67,.044,.072,iron)
          box(u-.96,.92,z+s*2,.56,.49,.04,0x395768)
          for(const j of [-1,0,1])kit.detail(u-.96,.93+.095*j,z+s*2.023,.38,.029,.03,0xe0ddd1)
          box(x+k*6.6,1.18,z-1+s*.19,.37,.35,.105,iron)
          light(x+k*6.6,1.2,z-1+s*.252,.19,.073,.021,0x78fcba)
          for(let i=0;i<6;i++)kit.detail(x+k*12,.72+1.43*i,z+s*2.018,2.45,.031,.035,0x1e2b33)
          light(u,3.09,z+s*2.24,3.46,.09,.1,gold)
          for(let j=0;j<4;j++)box(x+k*(4.2+.62*j),1.04,z-1+s*.084,.27,.17,.04,red)
        }
      }else{
        panel(x+s*1.74,7.95,z,17,1.86,S.ntu,s*PI/2,'red')
        light(x+s*1.75,6.87,z,.09,.14,23,gold)
        for(const k of sides){
          box(x,6.72,z+k*10,3.45,.49,3.54,stone)
          box(x,.43,z+k*10,3.34,.86,3.34,0x796d5e)
          for(let i=0;i<6;i++){
            const a=(i+.5)*PI/12
            incline(x+s*1.57,4.22+2.5*sin(a),z+k*(5.95+2.5*cos(a)),.2,.28,.69,stone,-k*(PI/2-a))
          }
        }
      }
    }
  }
  if(part==='paving'){
    for(const [x0,x1] of [[-68,87],[105,180]])for(const s of sides){
      const length=x1-x0,c=(x0+x1)/2
      quad(c,516+s*10,length,6,.001,0xa89c88)
      light(c,.032,516+s*7.69,length,.024,.13,s===1?gold:cyan)
      for(let j=x0+4;j<x1;j+=8){
        quad(j,516+s*10,.075,5.8,.012,0x6b6259)
        const edge=516+s*7.32
        quad(j+.6,edge,1.11,.38,.018,iron)
        for(let t=-4;t<=4;t++)quad(j+.6+t*.117,edge,.043,.34,.021,0x747068)
      }
      for(let j=x0+11;j<x1;j+=37){
        round(j,.012,516+s*8.86,.73,.025,.73,iron)
        round(j,.027,516+s*8.86,.632,.009,.632,0x5a5953)
        for(let n=-2;n<=2;n++)quad(j,516+s*8.86+n*.086,.48-.035*n*n,.026,.034,iron)
      }
    }
    panel(-71.25,5.5,506,3.07,.88,S.palms,PI/2,'gold')
    quad(30,534,16,11,.014,0xb79770)
  }
  if(part==='bell'){
    panel(x,4.77,z-2.43,3,.48,S.bell,PI,'gold')
    round(x,4.14,z,.11,.8,.11,iron)
    for(let j=0;j<7;j++)round(x,3.78-j*.216,z,.9+.014*j*j,.232,.9+.014*j*j,j===6?0xd6ab4e:0x90642c)
    round(x,2.23,z,.22,.38,.22,0x6b4d30)
    for(let i=0;i<20;i++){
      const a=i*PI/10
      arc(x+1.4*cos(a),2.8,z+1.4*sin(a),.445,.038,.038,gold,PI/2-a)
    }
  }
  if(part==='library'){
    // Brick threshold at the end of Palm Avenue and paired lawns flanking
    // the library steps. Slim joints and stone borders use the street batch.
    quad(183,516,14,32,-.019,0xcfb996)
    quad(188,516,4,32,.012,0x9f8975)
    for(let j=-5;j<=5;j++)quad(188,516+j*3,4,.09,.017,0x775745)
    for(const s of sides){
      const v=516+s*22
      quad(189.5,v,31,14,-.038,0x9e8065)
      for(let i=0;i<5;i++)quad(177.9+i*5.8,v,5.8,12,-.035,i%2?0x457956:0x477551)
      quad(169,516+s*15.6,22,5,-.036,0x4d7652)
      quad(189.5,v+s*4.8,29,.16,-.029,0x839b66)
      for(let i=0;i<9;i++)quad(189.5,516+s*(14.5+i*.4),31,.072,-.023,0xada283)
    }
    panel(x-20.16,13.6,z,25,3,S.library,-PI/2,'red')
    for(let i=-2;i<=2;i++){
      const u=z+i*5
      box(205.92,4.83,u,.11,5.82,4.01,iron)
      // Recessed glazed entry, transom and a pair of brass pull handles.
      bays.panel(54,205.85,4.85,u,0,1,3.84,5.61,0xb8d3d8)
      for(const t of sides){
        box(205.8,4.79,u+t*1.47,.135,5.67,.13,0x83664c)
        kit.detail(205.67,3.22,u+t*.16,.12,.83,.051,0xd2b064)
        kit.detail(205.74,3.11,u+t*.79,.065,.155,1.43,0xcdb893)
      }
      box(205.8,4.79,u,.115,5.67,.082,0x58483a)
      box(205.8,5.03,u,.13,.23,3.96,0x745c42)
      light(205.78,7.39,u,.11,.12,3.51,0xffddb0)
      for(const s of sides)light(205.81,4.67,u+1.97*s,.08,5.5,.12,gold)
      for(let j=0;j<12;j++){
        const a=(j+.5)*PI/12
        incline(202.61,7.25+1.5*sin(a),u+2.37*cos(a),.29,.29,.65,stone,-atan2(1.5*cos(a),-2.37*sin(a)))
      }
    }
    for(const s of sides){
      for(let i=0;i<12;i++)light(190.07+i,.16*(i+1)+.01,z+s*12.7,.11,.05,2.4,gold)
      for(let i=0;i<5;i++)box(205.94,11.5,z+s*(16+i*3),.4,22,.39,stone)
    }
  }
  if(part==='crossing'){
    const {a,b,d,w,wood,thickness:h}=o
    const angle=-atan2(b-a,d),length=hypot(b-a,d),y=(a+b)/2
    incline(x,y-h/2,z,w,h*cos(angle),length+.006,wood?0x8c6245:iron,angle)
    for(const s of sides){
      const u=x+s*(w/2-.09)
      incline(u,y+.54,z,.18,1.08*cos(angle),length,wood?0x8e4234:0x6295a7,angle)
      incline(u,y+1.08,z,.19,.054,length,wood?gold:cyan,angle)
      const n=ceil(d/2)
      for(let i=0;i<n;i++){
        const t=(i+.5)/n
        light(u-s*.109,a+t*(b-a)+.86,z+d*(t-.5),.034,.071,d/n*.76,wood?gold:cyan)
      }
    }
    if(wood)for(let i=0;i<4;i++)incline(x,a+(b-a)*i/4+.01,z+d*(i/4-.5),w-.36,.025,.043,0x524538,angle)
  }
  if(part==='bridge')for(const s of sides){
    panel(x+s*3.84,6.49,z,10,.94,S.bridge,s*PI/2,'blue')
    light(x+s*3.84,5.65,z,.07,.11,24,cyan)
    for(let j=-1;j<=1;j++)light(x+j*2,5.3,z+s*5,1.5,.06,.24,0xffe6bd)
  }

  if(part==='lake'){
    // Shallow pond above a recessed bed. Specular streaks break up the
    // water, leaving the timber landing and its lower faces visible.
    bays.glass(x,-.14,z,63.8,.3,41.8,0x5bb5ba)
    quad(x,z,63.81,41.79,-.13,0x246d78)
    for(let i=0;i<45;i++){
      const a=x+29*cos(i*19.37),b=z+19*sin(i*11.23)
      if(Math.abs(a-x)>5)quad(a,b,1.7+sin(i),.12,-.103,0x82b6ad)
    }
    for(const s of sides){
      for(let j=0;j<12;j++)quad(x+s*17.2,z+21.24+j*.28,29.5,.25,.013,0x9e7250)
      for(let j=0;j<5;j++)light(x,4.77+j*.42,z+s*(5.7-j*.95),11.4-j*1.9,.043,.09,gold)
      for(const t of sides)light(x+s*3.7,3.92,z+t*3.7,.61,.34,.61,0xffaa49)
    }
    panel(x,4.6,z+5.76,3.9,.54,S.lake,0,'red')
  }
  if(part==='stream'){
    quad(x,z,o.w,o.d,.012,0x387c81)
    for(const s of sides)quad(x,z+s*1.2,o.w,.09,.026,0x8ac8c6)
    for(let i=0;i<12;i++)quad(x+o.w*(i/12-.45),z+.89*cos(i),3,.11,.029,0x86b7ad)
  }
  if(part==='cafe'){
    panel(x,4.16,z-3.55,10,.8,S.cafe,PI,'green')
    panel(61,1.52,577.79,4.41,1.55,S.direction,PI,'blue')
    box(x,2.06,z-3.55,9,2,.12,iron)
    light(x,3.61,z-6.49,13,.095,.06,gold)
    for(let i=-3;i<=3;i++)round(x+1.07*i,1.18,z-4,.21,.42,.21,0xeabb70)
  }
  if(part==='flood'){
    for(let i=-2;i<=2;i++)for(let j=0;j<2;j++)light(x+.94*i,15.64+j*.91,z+.39*o.side,.74,.69,.1,0xfff2d8)
  }
}
