import {drawCorridor} from './campus-corridor.js'
import {drawLake} from './ntu-lake.js'
import {drawTech} from './tech-campus-art.js'
import {schools as S,track,gateNotices} from './campus.js'

const {PI,sin,cos,atan2,hypot,ceil}=Math
const gold=0xffca72,cyan=0x75edff,red=0xa14a31,stone=0xdcc6a3,iron=0x243946
const sides=[-1,1]
const slateRoof=0x48645c

// Tiled, single-atlas elevations. The slabs retain their complete collision
// envelope and the reveals stay just outside each face.
function facade({b,tile,label,side},{bays,box,light,panel,beam,detail}){
  const {x,z,w,d,h,base}=b,brick=tile===56
  const top=base+h,tint=brick?0xffede1:0xf1ffff
  if(brick&&w>6&&h>4&&side){
    const az=z+side*(d/2+.128)
    for(const sign of sides){
      const u=x+sign*(w/2-.62)
      for(let k=0;k<7;k++)detail(u,.26+k*.46,az,.58,.103,.18,k%2?stone:0xb78c67)
      detail(u,3.26,az,.85,.2,.3,stone)
      light(u,3.09,az+side*.16,.37,.079,.074,gold)
    }
  }
  if(b.ntuLibrary){
    // Separate the four lower library levels with horizontal stone belts.
    for(let i=1;i<=4;i++)for(const s of sides){
      const y=i*h/4-.161
      box(x,y,z+s*(d/2+.087),w,.235,.225,stone)
      box(x+s*(w/2+.087),y,z,.225,.235,d,stone)
    }
  }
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
  if(b.collegeRoof){
    const historic=b.collegeRoof.length>0,front=z+side*d/2
    const timber=label===S.history?0x674537:0x734c41
    const fascia=historic?0xdcbf92:0xbdb19d
    if(historic){
      for(const [i,r] of b.collegeRoof.entries()){
        box(x,r.base+r.h/2,z,r.w,r.h,r.d,i%2?0x344e50:0x3e5956)
        for(const s of sides)detail(x,r.base+.05,z+s*r.d/2,r.w,.102,.061,0x243c3e)
      }
      for(const s of sides){
        box(x,h-.19,z+s*(d/2+.091),w+.39,.226,.29,timber)
        box(x,h-.54,z+s*d/2,w,.31,.23,fascia)
        for(let i=0,n=ceil(w/1.48);i<n;i++)
          detail(x+w*((i+.5)/n-.5),h-.334,z+s*(d/2+.158),.186,.39,.51,timber)
      }
      const gable=label===S.arts||label===S.history||label===S.admin
      if(gable)for(const s of sides){
        beam(x,h+2.68,x+5.45*s,h-.3,front+side*.13,.36,fascia)
        for(let i=0;i<8;i++){
          const y=h+.295*i
          box(x+s*(4.45-.54*i)*.5,y,front,.01+4.47-.54*i,.312,.221,0x98563f)
        }
        detail(x+s*.51,h+.97,front+side*.125,.81,.84,.134,0x35473e)
        for(let i=0;i<5;i++)detail(x+s*.51,h+.61+i*.17,front+side*.22,.85,.045,.086,stone)
      }
    }else{
      for(let j=0;j<=4;j++){
        const u=x+(j-2)*w*.242
        box(u,h*.5,front+side*.136,.49,h,.312,fascia)
      }
      for(let j=0;j<3;j++)box(x,h-1.12-j*3,front+side*.18,w,.206,.58,fascia)
      for(const s of sides)for(let j=0;j<5;j++)
        detail(x+s*w*.28,h+.34+.236*j,z+1.53,3.86,.07,.118,iron)
    }
    for(const s of sides){
      box(x+s*(w/2-.46),h*.5,front+side*.126,.153,h,.148,0x4e5046)
      box(x,.32,z+s*d/2,w,.64,.086,0x63594d)
      const u=x+s*.329*w
      bays.panel(45,u,1.872,front+side*.065,side,0,2.36,3.12,0xa3bcc4)
      box(u,1.83,front+side*.102,.081,3.13,.075,timber)
      for(const t of sides){
        detail(u+.23*t,1.36,front+side*.16,.054,.58,.053,0xe4bc69)
        box(u+1.22*t,1.88,front+side*.12,.102,3.38,.082,timber)
      }
    }
  }
  if(label&&side!==-2){
    const y=base+(brick?6.54:Math.min(h*.58,8))
    panel(x,y,z+side*(d/2+.57),Math.min(w-1,label.length*1.58),2.1,label,side<0?PI:0,label===S.post?'green':brick?'red':'blue')
  }
  // Arched recesses in the old colleges. Columns and canopy are physical.
  if(brick&&side!==-2)for(let j=-2;j<=2;j++){
    const u=x+j*w*.21
    for(const k of [0,1])box(u,k?4.2:.24,z+side*(d/2+1.8),.73,.47,.76,stone)
    if(j===2)break
    const cx=u+.105*w,r=.105*w-.213,v=z+side*(d/2+1.8)
    for(let i=0;i<12;i++){
      const a=i*PI/12,t=a+PI/12
      beam(cx+r*cos(a),3.12+1.085*sin(a),cx+r*cos(t),3.12+1.085*sin(t),v,.247,stone)
    }
    box(cx,4.254,v,.379,.387,.329,0xbd996d)
    for(const dir of sides){
      detail(cx+dir*(r+.212),3.114,v,.696,.206,.694,0xbf946e)
      detail(cx+dir*(r+.212),1.759,v+side*.288,.143,2.45,.055,0xe7cd9e)
    }
    light(cx,4.434,z+side*7.861,.776,.067,.431,0xffd197)
  }
}

function crown({x,z,h,radius,beds,s},{round,tri,quad,detail,box,light}){
  // Root flare, gently swollen grey shaft, ring scars and green crownshaft.
  const bark=0xbcb69e
  round(x,.29,z,.61,.58,.61,0x836955)
  round(x,1.08,z,.48,1,.48,0xc1a375)
  round(x,2.07,z,.476,1.01,.476,0xc4b392)
  round(x,h*.5+.4,z,.485,h-4.3,.485,bark)
  round(x,h-.82,z,.53,1.88,.53,0x728446)
  for(let k=0;k<10;k++){
    const y=.82+(k/9)**1.43*(h-2.7)
    round(x,y,z,.502,.053,.502,k%3?0x928d78:0x82796b)
  }
  quad(x,z,1.02,1.15,.029,0x504637)
  for(const side of sides){
    detail(x+side*.465,.072,z,.093,.092,1.074,0x857c6e)
    detail(x,.072,z+side*.494,.924,.088,.085,0x857c6e)
    // Recessed warm uplights, in the existing luminous batch.
    box(x+side*.31,.134,z-s*.24,.23,.174,.19,iron)
    light(x+side*.31,.229,z-s*.24,.161,.027,.124,0xffdc98)
  }
  // Low stone edging stays rectangular. The azaleas above it are separate
  // irregular mounds, with outward-pointing leaves and cupped flowers.
  for(const p of beds){
    box(p.x,.064,p.z,p.w,.128,p.d,0x857862)
    quad(p.x,p.z,p.w-.098,p.d-.117,.131,0x493d2c)
    for(let j=0;j<4;j++){
      const seed=p.x*11.13+j*2.404+s,level=.459+.052*sin(seed)
      const u=p.x+(j-1.5)*.621+.029*cos(seed),v=p.z+.075*sin(seed*4)
      const top=[u,level,v],root=[u,.078,v]
      const ring=i=>{
        const a=seed+i*PI/3
        return [u+.413*cos(a),level*.65+.048*sin(a*3+seed),v+.391*sin(a)]
      }
      for(let i=0;i<6;i++){
        const a=ring(i),b=ring(i+1)
        tri(top,b,a,[0x547a35,0x366735,0x447c3a][(i+j)%3])
        tri(root,a,b,i%2?0x234832:0x315b35)
      }
      for(let i=0;i<4;i++){
        const t=seed+i*1.61,c=cos(t),q=sin(t),stem=[u+.094*c,level-.041,v+.088*q]
        const point=[u+.386*c,level+.102*cos(seed+i*3),v+.37*q]
        const edge=[u+.225*c+.107*q,level+.033,v+.225*q-.107*c]
        tri(stem,point,edge,0x77a443)
        tri(stem,edge,point,0x36562a)
      }
      for(const sign of sides){
        const a=seed*4+sign,dx=u+.112*cos(a),dy=level-.041+.038*sin(a),dz=v+sign*.188
        const centre=[dx,dy,dz],r=.106+.025*cos(seed+sign*3)
        const petal=t=>[dx+r*cos(t),dy+r*(.481-sign*.81*sin(t)),dz+r*sin(t)]
        const colour=[0xee6392,0xec3962,0xfba5b6,0xf8dbd4][(j+(sign>0?1:0))%4]
        for(let n=0;n<5;n++){
          const t=a+2*PI*n/5
          tri(centre,petal(t+.513),petal(t-.513),n===1?0xffb4c7:colour)
        }
        tri([dx-.027,dy+.018,dz-.016],[dx,dy+.02,dz+.023],[dx+.025,dy+.02,dz-.014],0xffdf8f)
      }
    }
  }
  // Three offset whorls. Adjacent leaflets share a curved central seam
  // but split at the outer edge. Each leaf has a darker underside.
  for(let i=0;i<15;i++){
    const tier=Math.floor(i/5),a=i*2*PI/5+tier*.419+x*.197+z*.47+.085*sin(i*7+x)
    const dx=cos(a),dz=sin(a),span=radius-[.042,.102,.488][tier]+.016*sin(3*a)
    const drop=[-1.424,-.487,.663][tier]+.128*sin(a*3.7)
    const camber=[.879,1.029,.979][tier]
    const upper=[0x427638,0x629343,0x81a844][tier],lower=[0x2c593c,0x426936,0x5f8239][tier]
    function vertex(t,u=0,dip=0){
      const curve=u+.174*sin(a+2)*t*t
      return [x+dx*t*span-dz*curve,h+t*drop+camber*sin(PI*t)-dip,z+dz*t*span+dx*curve]
    }
    const tip=vertex(1)
    for(const side of sides){
      function face(p,q,r,tint){
        tri(p,q,r,side>0?lower:tint)
        tri(p,r,q,side>0?tint:lower)
      }
      let mid=vertex(0),outer=vertex(.056,.116*side,.074)
      for(let j=0;j<5;j++){
        const t=(j+1)*.173,next=vertex(t)
        const width=.116+.766*sin(PI*(t-.038))+.057*cos(a*2+j)
        const dip=width*(.443+.166*sin(a+side+j*1.86))
        const blade=vertex(t+.082,.995*width*side,dip)
        face(mid,next,blade,upper)
        face(mid,blade,outer,(i+j)%3?upper:0x749738)
        outer=vertex(t+.089,side*width*.534,dip*.704)
        mid=next
      }
      face(mid,tip,outer,upper)
    }
  }
}

function gatehouse({gates},{box,detail,light,round,panel,quad}){
  const bronze=0x375755,ashlar=0x897967
  for(const {wall,piers,lodge,side} of gates){
    const {x,z,w,d}=wall,front=x-w/2
    quad(x+1,z,7.21,11.86,.018,0x7b6e5e)
    box(x,.393,z,w,.786,d,ashlar)
    box(x,1.684,z,w,1.801,d,0x8b452e)
    box(x,2.667,z,w+.122,.206,d+.088,stone)
    for(const dir of sides){
      const u=x+dir*(w/2+.008)
      for(let row=0;row<4;row++)for(let j=-4;j<=4;j++){
        const v=z+j*.748+(row%2?.174:-.174)
        detail(u,.101+row*.192,v,.061,.181,.736,(row+j)%2?0x9a8d76:0xb0a18a)
      }
      for(let row=0;row<13;row++)detail(u,.834+row*.138,z,.037,.015,d-.07,0x613426)
    }
    box(front-.057,1.713,z,.121,1.443,6.72,0x70624b)
    panel(front-.132,1.891,z,6.44,.856,S.ntu,-PI/2,null)
    panel(front-.135,1.242,z,6.44,.381,S.ntuEnglish,-PI/2,null)
    light(front-.142,2.413,z,.116,.051,6.69,0xffd79c)
    const u=lodge.x
    box(u,.497,z,lodge.w,.994,lodge.d,ashlar)
    box(u,1.859,z,lodge.w-.136,1.73,lodge.d-.117,0x274047)
    box(u,2.934,z,lodge.w,.452,lodge.d,red)
    for(const t of sides){
      box(u,1.06,z+t*lodge.d/2,lodge.w+.056,.153,.142,stone)
      box(u,2.593,z+t*lodge.d/2,lodge.w,.139,.132,bronze)
      for(let j=-2;j<=2;j++)box(u+j*.783,1.845,z+t*lodge.d/2,.098,1.58,.113,bronze)
      for(let j=-2;j<=2;j++)box(u+t*lodge.w/2,1.845,z+j*1.178,.085,1.74,.109,bronze)
    }
    panel(u+lodge.w/2+.032,2.922,z,3.18,.438,S.palms,PI/2,null)
    for(const {p,lamp} of piers){
      const {x,z,h,w}=p
      box(x,h/2,z,w,h,w,0x8e5037)
      box(x,.556,z,w+.05,1.112,w+.05,ashlar)
      for(let j=0;j<5;j++){
        const y=.134+j*.207
        for(const t of sides){
          detail(x+t*w*.5,y,z,.084,.192,w,j%2?0xb3a28b:0xaa9780)
          detail(x,y,z+t*w*.5,w,.192,.084,j%2?0x938572:0xa49179)
        }
      }
      for(let j=0;j<13;j++)for(const t of sides){
        const y=1.29+(h-1.88)*(j+.56)/13
        detail(x+t*w*.5,y,z,.033,.022,w,0x6b3929)
        detail(x,y,z+t*w*.5,w,.022,.033,0x6b3929)
      }
      for(const y of [1.148,h-.579,h-.111])box(x,y,z,w+.102,.184,w+.102,stone)
      box(x,h-.347,z,w+.017,.283,w+.017,ashlar)
      const r=lamp.w
      round(x,h+.104,z,r,.208,r,bronze)
      round(x,h+.296,z,.37,.199,.37,bronze)
      light(x,h+.769,z,.493,.772,.493,0xffe1a6)
      for(const a of sides)for(const b of sides)
        box(x+a*.256,h+.76,z+b*.256,.046,.829,.046,bronze)
      for(const y of [.393,.703,1.124])box(x,h+y,z,.583,.049,.583,bronze)
      for(let j=0;j<3;j++)round(x,h+1.181+j*.081,z,r-j*.231,.088,r-j*.231,bronze)
      light(x,h+1.399,z,.117,.044,.117,gold)
      quad(x,z-side*.77,w+.11,w+.411,.026,0x685b4e)
    }
  }
}

function bellGarden({s,bed,trunk,shade},{box,round,detail,beam,tri,light}){
  const {x,z}=bed
  box(x,.191,z,bed.w,.382,bed.d,0x948270)
  box(x,.379,z,1.57,.019,3.08,0x41452d)
  round(x,trunk.base+trunk.h/2,z,trunk.w,trunk.h,trunk.d,0x6f5744)
  for(const side of sides){
    beam(x,shade.base-.93,x+side*.919,shade.base+.78,z,.137,0x745637)
    light(x+side*.36,.396,z,.124,.035,.178,0xffd38b)
    for(let j=-3;j<=3;j++){
      detail(x+j*.193,.547,z+side*1.013,.223,.359,.798,j%2?0x46653b:0x57743b)
      detail(x+j*.193,.752,z+side*1.054,.128,.121,.186,j%2?0xe36786:0xffcbcc)
    }
  }
  for(let i=0;i<9;i++){
    const a=i*2.4+s,reach=i===8?0:1.041,r=i===8?1.361:1.13
    const u=x+reach*cos(a),v=z+reach*sin(a)
    const y=shade.base+(i===8?2.28:1.18+.284*sin(a*4))
    const at=t=>[u+r*cos(t),y+.239*cos(3*t+a),v+r*sin(t)]
    for(let j=0;j<9;j++){
      const first=at(a+j*2*PI/9),next=at(a+(j+1)*2*PI/9)
      tri([u,y+1.08,v],next,first,(i+j)%3?0x567c42:0x67964e)
      tri([u,y-.897,v],first,next,j%2?0x355834:0x294931)
    }
  }
}

function stadium({x,z},{quad,tri,light}){
  const {r,straight}=track,end=straight/2
  const grass=0x468457,clay=0xaf4d37,verge=0x45664c
  // Each fill owns its part of a single surface. The two end fans share
  // vertices with the inner rim of the track, including at the straights.
  const y=.03,inside=r-8
  quad(x,z,straight,2*inside,y,grass)
  for(const s of sides){
    quad(x,z-s*(r-4),straight,8,y,clay)
    const centre=[x+s*end,y,z]
    for(let j=0;j<32;j++){
      const a=PI*j/32,b=PI*(j+1)/32
      const p=(angle,d,y)=>[x+s*(end+d*sin(angle)),y,z-s*d*cos(angle)]
      const A=p(a,r,y),B=p(b,r,y),C=p(a,inside,y),D=p(b,inside,y)
      tri(centre,D,C,grass)
      tri(A,C,D,clay);tri(A,D,B,clay)
      // The surrounding lawn has a rectangular cut-out. Close each
      // corner up to the exact same polygon used for the outermost lane.
      tri([x+s*(end+r),y,z-s*(j<16?r:-r)],A,B,verge)
      for(let i=0;i<=6;i++){
        const radius=r-i*8/6
        const u=p(a,radius,.045),v=p(b,radius,.045),w=p(a,radius-.095,.045),t=p(b,radius-.095,.045)
        const color=i?0xf3d8b3:cyan
        tri(u,w,t,color);tri(u,t,v,color)
      }
    }
    for(let i=0;i<=6;i++)quad(x,z-s*(r-i*8/6-.0475),straight,.095,.045,0xffdfb9)
    light(x,.054,z-s*(r-.055),straight,.032,.11,cyan)
    quad(x+s*17,z-s*(r-4),.22,8,.06,0xf8e7d8)
    for(let j=0;j<6;j++)quad(x+s*(19+j),z-s*(r-.7-j*8/6),.2,1.1,.06,0xffce9d)
    for(let i=0;i<17;i++){
      const u=x+s*(21.7+4.25*sin(i*2.3)),v=z-s*(r-.53-i%6*8/6+.21*sin(i*4))
      quad(u,v,.19+.07*sin(v),.082,.048+i*.0001,i%3?0x9c4735:0xc26c50)
    }
    quad(x,z+s*10,straight,.1,.055,0xc6e4b1)
    quad(x+s*end,z,.1,20,.055,0xc6e4b1)
    quad(x+s*(end-7),z,.1,12,.055,0xc6e4b1)
    quad(x+s*(end-5),z,.24,.24,.055,0xc6e4b1)
    for(const k of sides)quad(x+s*(end-3.5),z+k*6,7,.1,.055,0xc6e4b1)
  }
  quad(x,z,.12,20,.055,0xc6e4b1)
  quad(x,z,.28,.28,.056,0xc6e4b1)
  for(let i=0;i<36;i++){
    const point=(j,r)=>[x+r*cos(j*PI/18),.055,z+r*sin(j*PI/18)]
    const a=point(i,4),b=point(i,3.89),c=point(i+1,3.89),d=point(i+1,4)
    tri(a,b,c,0xc6e4b1);tri(a,c,d,0xc6e4b1)
  }
}

// A window on a west-facing masonry wall. The glazing is a fan of
// triangles, with a recessed sill and stone voussoirs around the reveal.
function archWindow(k,x,z,base,spring,r,shade){
  const {box,detail,incline,tri}=k
  const h=spring-base,step=PI/16
  const at=t=>[x,spring+r*sin(t),z+r*cos(t)]
  box(x+.064,base+h/2,z,.128,h,2*r,shade)
  for(let j=0;j<16;j++){
    const a=j*step,b=a+step,t=(a+b)*.5
    tri([x,spring,z],at(a),at(b),shade)
    incline(x-.079,spring+r*sin(t),z+r*cos(t),.29,.232,2*r*sin(step/2)+.076,
      j===7||j===8?0xe9ce9c:stone,PI/2-t)
  }
  for(const side of sides){
    box(x-.084,base+h/2,z+side*r,.28,h,.219,stone)
    box(x-.088,spring,z+side*r,.31,.24,.36,stone)
    for(let n=1;n<=2;n++){
      const offset=r*n*.32,height=h+Math.sqrt(r*r-offset*offset)
      box(x-.043,base+height/2,z+side*offset,.087,height,.084,iron)
    }
  }
  box(x-.085,base-.1,z,.374,.216,2*r+.59,stone)
  box(x-.038,base+(h+r)/2,z,.109,h+r,.121,iron)
  for(let j=1;j<=4;j++)box(x-.079,base+h*j/4,z,.144,.102,2*r,iron)
  for(let j=0;j<3;j++){
    const u=base+.686+j*h*.25
    detail(x-.062,u,z,.056,.18,r*1.88,0x819397)
  }
}

function clockTower({tower:b,spire,tip},{box,tri,detail,light,incline}){
  const {x,z,w,base,h}=b,front=x-w/2-.08
  const roof=spire[0],apex=[x,tip.base,z],r=roof.w/2
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>[x+s*r,roof.base,z+t*r])
  for(let j=0;j<4;j++)tri(corners[j],apex,corners[(j+1)%4],j%2?0x406053:0x4a675c)
  for(const side of sides){
    for(const dir of sides)box(x+side*4.674,base+h/2,z+dir*4.674,.464,h,.464,stone)
    for(const y of [24.43,28.79,35.27]){
      box(x,y,z+side*w/2,w,.252,.314,stone)
      box(x+side*w/2,y,z,.314,.252,w,stone)
    }
    for(let n=-1;n<=1;n++){
      const v=z+2.31*n
      box(x+side*(w/2+.047),26.613,v,.134,3.16,1.333,iron)
      for(let i=0;i<8;i++)detail(x+side*(w/2+.126),25.36+i*.359,v,.113,.096,1.263,0x8e795c)
      box(x+2.31*n,26.613,z+side*(w/2+.046),1.342,3.16,.113,iron)
      box(x+2.31*n,31.781,z+side*(w/2+.047),1.317,4.823,.128,0x3b4b4f)
    }
  }
  // Raised numeral batons and two bronze hands at the north clock.
  const y=32.02
  for(let j=0;j<36;j++){
    const a=j*PI/18,b=a+PI/18
    const p=t=>[front-.02,y+2.51*sin(t),z+2.51*cos(t)]
    tri([front-.02,y,z],p(a),p(b),0xf2dfb6)
    incline(front-.08,y+2.53*sin(a),z+2.53*cos(a),.28,.156,.481,iron,PI/2-a)
    if(j%3===0)incline(front-.16,y+2.098*sin(a),z+2.098*cos(a),.092,.126,j%9===0?.49:.309,iron,-a)
  }
  for(const [t,len] of [[.54,1.928],[2.603,1.347]])
    incline(front-.232,y+len*.5*sin(t),z+len*.5*cos(t),.111,.184,len,iron,-t)
  box(front-.293,y,z,.153,.263,.263,0x906341)
  light(x,35.542,z,w+.273,.096,w+.273,0xffda92)
}

function library(o,k){
  const {z,steps,columns,canopy,portal,fifth,wings,gable,tip,tower}=o
  const {quad,box,panel,bays,light,detail,tri,incline}=k
  // Paved apron, paths to the flanking gardens and readable stair nosings.
  quad(185,z,10,32,.009,0xb5a084)
  for(let i=-5;i<=5;i++)quad(185,z+i*3,10,.062,.017,0x897967)
  for(let i=0;i<5;i++)quad(181+i*2,z,.051,32,.024,0x897967)
  for(const side of sides){
    const v=z+side*26.4
    quad(190.5,v,31,24,.016,0x998973)
    for(let i=0;i<5;i++)quad(178.74+i*5.872,v,5.872,21,.023,i%2?0x547850:0x507649)
    for(const t of sides)quad(190.5,v+t*10.49,29.23,.153,.027,0xd2bd96)
    quad(190.5,v,30.6,1.61,.031,0xb09d82)
    quad(190.5,v,.084,21,.033,0xd2bd96)
    for(const p of steps)light(p.x-.471,p.h+.008,z+side*12.73,.063,.031,2.4,0xf6cd86)
  }
  for(const p of steps){
    detail(p.x-.477,p.h-.024,z,.051,.051,p.d-.32,0xe6cda9)
    detail(p.x-.311,p.h+.008,z,.052,.014,p.d-.53,0x7c6c58)
  }
  for(const p of columns){
    for(const t of [.255,6.75])box(p.x,p.base+t,p.z,1.034,.494,1.034,0xb49067)
    detail(p.x-.432,p.base+3.52,p.z,.041,5.971,.213,0xe4d5b8)
  }
  for(let i=-2;i<=2;i++){
    const u=z+i*5
    box(205.923,4.83,u,.128,5.82,4.01,iron)
    bays.panel(54,205.85,4.85,u,0,1,3.84,5.61,0xb8d3d8)
    for(const t of sides){
      box(205.8,4.79,u+t*1.47,.135,5.67,.13,0x83664c)
      detail(205.67,3.22,u+t*.16,.12,.83,.051,0xd2b064)
      detail(205.74,3.11,u+t*.79,.065,.155,1.43,0xcdb893)
    }
    box(205.8,4.79,u,.115,5.67,.082,0x58483a)
    box(205.8,5.03,u,.13,.23,3.96,0x745c42)
    light(204.213,canopy.base-.072,u,.197,.09,3.28,0xffdeb0)
    for(let j=0;j<12;j++){
      const a=(j+.5)*PI/12
      incline(202.61,7.25+1.5*sin(a),u+2.37*cos(a),.29,.29,.65,stone,-atan2(1.5*cos(a),-2.37*sin(a)))
    }
  }
  // Five bays in the western gable, with a central oculus and two shorter
  // projections at the ends of the reading rooms.
  const front=portal.x-portal.w/2
  for(const level of [.75,9.72,11.42,23.69])box(front-.041,level,z,.361,.286,34.18,stone)
  box(front-.174,10.575,z,.213,1.459,9.716,0xb99564)
  panel(front-.296,10.575,z,9.513,1.327,S.library,-PI/2,null)
  for(let i=-2;i<=2;i++){
    const v=z+6.23*i
    archWindow(k,front-.167,v,12.11,19.774,2.477,i%2?0x40545b:0x344952)
    for(const side of sides){
      const u=v+side*2.941
      box(front-.12,17.58,u,.406,11.916,.26,0xc49a6b)
      light(front-.324,21.8,u,.057,2.367,.099,0xfbd19a)
    }
  }
  for(let i=-12;i<=12;i++)if(Math.abs(i)>4)detail(front-.113,10.6,z+i*1.29,.22,.784,.123,0xb9784b)
  for(const b of wings){
    for(let j=-1;j<=1;j++){
      const v=b.z+j*4.48
      archWindow(k,207.844,v,5.217,15.347,1.793,j?0x38515a:0x58666a)
      box(207.871,2.621,v,.198,3.47,3.376,0x4b595b)
      detail(207.728,2.614,v,.128,3.48,.113,stone)
    }
    for(const y of [.671,4.814,18.885])box(207.92,y,b.z,.385,.224,15.187,stone)
  }
  // Narrow window bays in the setback of the fifth-floor reading rooms.
  const fy=fifth.base+2.4
  for(const s of sides){
    box(fifth.x,23.85,fifth.z+s*39,fifth.w+.29,.278,.288,stone)
    box(fifth.x+s*30,23.85,fifth.z,.288,.278,fifth.d+.29,stone)
    for(let j=-7;j<=7;j++){
      const u=fifth.x+j*3.81
      box(u,fy,z+s*39.053,2.48,2.863,.104,0x384d51)
      detail(u,fy,z+s*39.148,.089,2.889,.093,0xad947a)
      box(u,fy-1.49,z+s*39.115,2.821,.131,.25,stone)
    }
    for(let j=-9;j<=9;j++){
      if(s<0&&Math.abs(j)<5)continue
      box(fifth.x+s*30.062,fy,z+j*4,.129,2.865,2.524,0x455756)
      detail(fifth.x+s*30.148,fy,z+j*4,.086,2.901,.098,0xc1ab8d)
    }
  }
  const roof=gable[0],ridge=gable.at(-1),rise=ridge.base+ridge.h-roof.base
  for(let j=1;j<17;j++)detail(front-.023,24+j*rise/17,z,.043,.029,roof.d*(1-j/17),0x753e2e)
  for(const s of sides){
    const u=roof.x+s*roof.w/2
    tri([u,24,z+s*17],[u,24,z-s*17],[u,24+rise,z],red)
    const angle=s*atan2(rise,17)
    incline(roof.x,24+rise/2,z+s*8.5,36.33,.239,hypot(17,rise)+.38,slateRoof,angle)
    incline(front-.167,24+rise/2,z+s*8.5,.478,.376,hypot(17,rise)+.557,stone,angle)
  }
  for(let i=0;i<32;i++){
    const a=i*PI/16,b=a+PI/16
    const p=t=>[front-.106,26+1.403*sin(t),z+1.403*cos(t)]
    tri([front-.106,26,z],p(a),p(b),0x395864)
    incline(front-.191,26+1.4*sin(a),z+1.4*cos(a),.212,.139,.311,stone,PI/2-a)
  }
  box(front-.204,26,z,.109,.098,2.74,stone)
  box(front-.204,26,z,.109,2.74,.098,stone)
  box(roof.x,24+rise,z,36.31,.317,.331,slateRoof)
  for(let i=0;i<7;i++)detail(246+i*3.66,24.069,z,.133,.124,73,0x87685b)
  clockTower(o,k)
  light(tip.x,tip.base+tip.h,tip.z,.24,.107,.24,0xff7452)
}

export function drawCampus(o,kit){
  if(drawLake(o,kit))return
  if(['campusGreen','gongguan','crop','glasshouse','athletics','bridgeLanding'].includes(o.part))return drawCorridor(o,kit)
  const {part,x,z}=o
  const {quad,round,box,panel,light,arc,incline,bays,moving}=kit
  if(o.tech&&part!=='gates'&&part!=='track'&&part!=='flood')return drawTech(o,kit)
  if(part==='square'){
    const {x,z,label,u,v}=o,{box,quad,round,panel,light,detail}=kit
    const avenue=x===96||x===-50,pond=x===205
    box(u,1.33,v,3.48,.91,.22,0x21473f)
    for(const s of sides){
      box(u+1.44*s,.48,v,.11,.96,.11,0x6f6349)
      panel(u,1.36,v+.12*s,3.3,.49,label,s>0?0:PI,'green')
    }
    light(u,1.86,v,3.7,.08,.36,0xffe1ad)
    if(avenue)return
    if(pond){
      for(let i=0;i<15;i++){
        const t=i/14
        quad(x-1+5*t,z+1.45*Math.sin(t*6),1.2,4,.03+i*.0003,0x428278)
        for(const s of sides)round(x-1+5*t,.11,z+1.45*Math.sin(t*6)+s*2,.52,.29,.66,0x766f5d)
      }
      return
    }
    quad(x,z,12,7,.02,0xc2af96)
    for(const s of sides){
      for(let j=-5;j<6;j++)quad(x+j,z,.026,7,.023,0x9b8d78)
      for(let j=0;j<3;j++)detail(x+s*4.7,.47,z+(j-1)*.2,1.87,.14,.19,0x91593c)
      box(x+s*4.7,.23,z,1.43,.44,.4,0x817e74)
    }
    return
  }
  if(part==='collegeTrim'){
    const {x,z,b:{w,d,h},side:s,style,code}=o
    const {box,detail,light,quad}=kit
    const v=z+s*(d/2+.24),glass=style==='glass'
    quad(x,v+s*2.05,w*.9,4,.023,0xbbaa91)
    if(style==='brick'||style==='stone'){
      for(const k of sides){
        box(x+k*(w/2-.65),h*.5,v,1.13,h,.42,style==='brick'?0xb77a56:0xd2c5ac)
        for(let i=1;i<5;i++)detail(x+k*(w/2-.65),i*1.57,v+s*.24,1.17,.18,.13,stone)
      }
    }else{
      for(let i=-2;i<=2;i++)box(x+i*w*.214,h*.5,v,.32,h,.59,glass?0x457589:stone)
      for(let i=0;i<h-3;i+=3.4)box(x,h-i,v,w,.21,.67,0xd2d3cb)
      box(x,1.66,v,5.1,3.32,.23,0x254054)
      for(const k of sides)box(x+k*1.12,1.59,v+s*.18,2.06,3,.09,0x6995a6)
      light(x,4.22,v+s*1.54,w*.75,.08,.13,0xffe29a)
    }
    if(style==='arena')for(let j=-5;j<=5;j++)
      box(x,h+.3+(25-j*j)*.08,z+j*1.3,w+.5,.61,1.32,0x778d96)
    if(code==='M5'||code==='M50')for(const t of sides)
      for(let i=0;i<5;i++)detail(x+t*(w/2-2),1+i*1.54,v+s*.35,1.5,.15,.41,0xd9c29b)
    return
  }
  if(part==='hall')return facade(o,kit)
  if(part==='palm')return crown(o,kit)
  if(part==='track')return stadium(o,kit)
  if(part==='gates'&&!o.tech)return gatehouse(o,kit)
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
      }
    }
  }
  if(part==='paving'){
    for(const [x0,x1] of [[-68,88],[104,180]])for(const s of sides){
      const length=x1-x0,c=(x0+x1)/2
      quad(c,516+s*11.23,length,6.43,.001,0xa79981)
      quad(c,516+s*8.19,length,.314,.007,0xc6bcaa)
      quad(c,516+s*8.41,length,.061,.009,0x4b5053)
      quad(c,516+s*10.31,length,.23,.008,0xceb264)
      for(const dz of [10.21,10.41,11.97,13.46])quad(c,516+s*dz,length,.037,.014,0x635d53)
      for(let j=x0+2;j<x1;j+=2)quad(j,516+s*11.89,.034,5.03,.012,0x756b5c)
      for(let j=x0+6;j<x1;j+=16){
        const edge=516+s*8.229
        quad(j,edge,1.11,.33,.018,iron)
        for(let t=-4;t<=4;t++)quad(j+t*.117,edge,.043,.294,.021,0x747068)
      }
    }
    quad(30,534,16,11,.014,0xb79770)
    for(let i=-4;i<=4;i++)quad(30,534+i*1.22,16,.037,.02,0x886c5e)
    for(let i=-6;i<=6;i++)quad(30+i*1.22,534,.037,11,.023,0x816459)
    for(const side of sides)quad(30+side*6.47,534,.167,10.6,.028,0xd1b386)
    for(const tree of o.grove)bellGarden(tree,kit)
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
  if(part==='library')return library(o,kit)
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
