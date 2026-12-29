import {techNames as S} from './tech-campus.js'

const {PI,sin,cos,ceil,abs,min,max,hypot}=Math
const both=[-1,1],iron=0x203644,stone=0xe0cdb0,white=0xe1ece5,gunmetal=0x506373
const gold=0xffc475,blue=0x7de2f7,amber=0xff914a,slate=0x39617b

// Wall types vary per school, with separate relief work and floor spacing.
// The opaque inner shells and stepped rooflines are the simulation solids.
const cladding={
  glass:[54,0xb0dcef,0x9aa6ab,blue],terrace:[55,0xfff5e7,0x923d32,gold],
  gallery:[47,0xc5e2f5,0xd9cfb9,0xffde98],tower:[54,0xdbfcff,0x3c6879,blue],
  engine:[55,0xa9c6de,0x435f7b,blue],civic:[48,0xffe8ba,stone,gold],
  diner:[45,0xffc798,0x994524,amber],forum:[49,0xffebda,0xb4603d,gold],
  green:[54,0xa5d7be,0x487559,0xd8ffbb],dorm:[50,0xffd6ae,0xac6c50,gold],
  theatre:[49,0xd8d0c5,0x926241,gold],vault:[54,0x8ec5d3,0x498295,blue],
  fins:[54,0xd2dadd,0xb5aea0,0xffe5a8]
}
// Walls below the steel vault are solid acoustic panels with just one
// clerestory band. All four elevations meet at the same heavy corner piers.
function gymEnvelope({x,z,w,d,h},{box,beam,detail,light,bays,panel}){
  const chalk=0xe4d9bc,oxide=0xb0593c,spruce=0x235b59
  for(const s of both){
    const face=z+s*d/2,edge=x+s*w/2
    box(x,5.2,face,w,10.4,.19,chalk)
    box(edge,5.2,z,.19,10.4,d,chalk)
    box(x,1.9,face,w,3.8,.27,oxide)
    box(edge,1.9,z,.27,3.8,d,oxide)
    // Recessed high windows and uninterrupted ventilation rails.
    for(let i=-2;i<=2;i++){
      bays.panel(47,x+i*w/5,12.18,face+s*.068,s,0,w/5,3.56,0xd1f6e9)
      bays.panel(47,edge+s*.068,12.18,z+i*d/5,0,-s,d/5,3.56,0xc6ecd9)
    }
    for(const [y,t,c] of [[4,.38,spruce],[10.34,.51,oxide],[14.9,2.03,spruce]]){
      box(x,y,face,w,t,.38,c)
      box(edge,y,z,.38,t,d,c)
    }
    for(let i=0;i<5;i++){
      const u=x+w*(i-2)/5,v=z+d*(i-2)/5
      // The low louvres flank the main lobby on the north side.
      if(s>0||abs(i-2)>1){
        box(u,6.7,face+s*.126,5.85,2.34,.11,iron)
        for(let k=-2;k<=2;k++)detail(u,6.7+.41*k,face+s*.21,5.84,.12,.12,gunmetal)
      }
      box(edge+s*.14,6.7,v,.11,2.34,3.96,iron)
      for(let k=-2;k<=2;k++)detail(edge+s*.21,6.7+.41*k,v,.12,.12,3.94,gunmetal)
    }
    for(let i=0;i<=5;i++){
      const u=x+w*(i/5-.5),v=z+d*(i/5-.5)
      box(edge+s*.04,h/2,v,.34,h,.57,white)
      if(s>0||abs(u-x)>9)box(u,h/2,face+s*.04,.57,h,.34,white)
      box(u,12.92,face+s*.22,.41,6.16,.39,white)
      light(edge+s*.233,4.48,v,.06,.2,.4,gold)
    }
    // Follow the same 20 arch samples as the roof. Paired half-bays
    // carry the pitched gable chord directly to the eaves.
    for(let i=0;i<10;i++){
      const l=x+w*(i/10-.5),r=l+w*.1,m=(l+r)/2
      const cap=h+4.2*sin(PI*(i+.5)/10)
      beam(l,h-.27,m,cap,face+s*.21,.19,chalk)
      beam(m,cap,r,h-.27,face+s*.21,.19,chalk)
    }
    light(x,h-.52,face+s*.27,w,.12,.07,gold)
    light(edge+s*.27,h-.52,z,.07,.12,d,gold)
  }
  panel(x,8.86,z+d/2+.29,12,1.94,S.gym,0,'gold')
}

// The International Building has a cool aluminium screen on three sides.
// TR instead wraps each smaller floorplate in warm horizontal spandrels.
function towerReturn(id,b,floors,{box,light,panel}){
  const {x,z,w,d,h,base}=b,back=z+d/2,mid=base+h/2
  if(id==='ib'){
    for(let k=-6;k<=6;k++){
      const u=x+k*3.1
      box(u,mid,back+.08,k%3===0?.54:.16,h,.28,k%3===0?0x577886:0xaac0c5)
    }
    for(const s of both){
      const edge=x+s*w/2
      box(edge,mid,z-d*.31,.29,h,5.6,0x3d5462)
      for(let k=-4;k<=4;k++)box(edge+s*.09,mid,z+k*3.35,.26,h,.18,0x94afb5)
      light(edge+s*.24,mid,z-d*.37,.081,h,.17,blue)
    }
    panel(x,37,back+.32,13,2.37,S.ib,0,'blue')
  }else{
    for(const s of both){
      const edge=x+s*w/2
      box(edge,mid,z+d*.32,.31,h,3.7,0xb77749)
      box(x+s*w*.34,mid,back,1.77,h,.32,0xd2a679)
      light(x+s*w*.34,mid,back+.17,.13,h,.07,gold)
    }
    if(!base)panel(x,10,back+.29,15,2.42,S.tr,0,'gold')
  }
  for(let i=1;i<=floors;i++){
    const y=base+h*i/floors-.5,deep=id==='ib'
    const width=deep?.18:.66,shade=deep?0x647c89:0xdac9ad
    box(x,y,back,w,width,.37,shade)
    for(const s of both)box(x+s*w/2,y,z,.37,width,d,shade)
  }
}
// 47..50 are the atlas's two-storey ribbon, slit, fin and loggia
// windows. Alternate handedness and pane temperature across adjoining bays.
const teachingWindows={t1:48,t2:47,t3:49,t4:2}
const teachingTrim={t1:0xbdb3a1,t2:0x74979e,t3:0xac7352,t4:0xebe2c7}
const windowHues=[0xfff6e9,0xd6e1e8,0xf5efe2,0xb5c9d8,0xffe9c8]
function academicBays(o,b,floors,{box,detail,light,bays}){
  const {x,z,w,d,h,base}=b,{id,design,side}=o
  const dorm=design==='dorm',ad=id==='ad',front=z+side*d/2
  const tile=teachingWindows[id]??cladding[design][0],trim=teachingTrim[id]??cladding[design][2],rise=h/floors
  const count=ceil(w/(dorm?10.7:12))
  for(const [a,c,length,offset] of [[1,0,w,d/2],[0,-1,d,w/2],[-1,0,w,d/2],[0,1,d,w/2]]){
    if(id==='ad'&&c<0&&!base)continue
    const n=c?ceil(d/10):count,span=length/n
    for(let i=0;i<n;i++){
      const u=(i+.5)*span-length/2
      const X=x+a*u-c*(offset+.031),Z=z+c*u+a*(offset+.031)
      for(let j=0;j<floors;){
        const single=!j&&floors%2,levels=single?1:2
        const k=Math.floor(abs(i*7+j*3+x+z+a*3+c))
        const pane=single?(dorm?39:45):dorm&&c?3:tile
        bays.panel(k%2?-pane:pane,X,base+(j+levels/2)*rise,Z,a,c,span,levels*rise,
          windowHues[k%windowHues.length])
        j+=levels
      }
    }
  }
  for(const s of both){
    const face=z+s*d/2,edge=x+s*w/2
    box(x,base+.32,face,w,.64,.22,gunmetal)
    box(edge,base+.32,z,.22,.64,d,gunmetal)
    for(let i=1;i<floors;i++){
      const y=base+i*rise
      box(edge,y,z,.32,.23,d,trim)
      if(ad||s!==side)box(x,y,face,w,.22,.4,trim)
    }
    // Painted downpipes run outside the balconies and terminate in shoes.
    const pipe=x+s*(w/2-.64)
    detail(pipe,base+h/2,front+side*.2,.11,h,.1,gunmetal)
    detail(pipe,base+.38,front+side*.21,.15,.68,.15,iron)
    for(let i=1;i<floors;i++)detail(pipe,base+i*rise+.2,front+side*.2,.17,.11,.15,stone)
  }
  if(!ad){
    // Masonry stair core on the back, with stair landings visible at
    // half-storey intervals and glazed end walls at the balcony returns.
    const core=x+(x<0?-1:1)*w*.26,back=z-side*d/2
    box(core,h/2,back-side*.08,4.36,h,.32,trim)
    for(let j=0;j<floors;j++){
      const y=rise*(j+.58)
      bays.panel(45,core,y,back-side*.25,-side,0,3.27,1.74,j%3?0x9db6bd:0xffd49c)
      detail(core,y-.92,back-side*.23,3.51,.12,.19,stone)
    }
    for(const s of both){
      box(x+s*w/2,h/2,z+d*.26,.32,h,.59,trim)
      if(dorm)for(let i=1;i<floors;i+=2){
        const y=i*rise+.86
        box(x+s*(w/2+.09),y,z-d*.2,.33,.77,1.24,white)
        detail(x+s*(w/2+.261),y,z-d*.2,.049,.58,.87,gunmetal)
      }
    }
  }
  if(ad){
    for(let i=-3;i<=3;i++){
      const v=x+i*(w-1)/6
      box(v,base+h/2,front-.04,.54,h,.46,stone)
      box(v,base+h-.39,front-.18,.82,.53,.43,white)
      if(!base&&i){
        box(v,.46,front-.12,.78,.92,.39,gunmetal)
        detail(v,2.23,front-.25,.19,.58,.11,iron)
        light(v,2.31,front-.33,.15,.28,.089,gold)
      }
    }
    if(!base){
      const z0=front-o.awning.d+.44
      for(const s of both){
        const u=x+s*(o.awning.w/2-.5)
        box(u,.35,z0,.63,.7,.63,gunmetal)
        box(u,5.23,z0,.82,.5,.82,stone)
        for(let i=-1;i<=1;i++)detail(u+i*.14,2.87,z0-.25,.032,4.27,.047,0x806b54)
      }
      box(x,5.92,front-1.6,17.26,.16,3.51,stone)
      for(let i=-3;i<=3;i++)detail(x+i*2.55,5.34,front-1.58,.16,.31,3.15,stone)
    }
  }
}

function elevations(o,kit){
  const {bays,box,detail,light,beam}=kit
  if(o.id==='gym')return gymEnvelope(o,kit)
  const {design,id,side}=o
  const [tile,tint,trim,lamp]=cladding[design]
  for(const b of o.volumes){
    const {x,z,w,d,h,base}=b
    const floors=max(1,Math.round(h/(id==='tr'?4:3.55)))
    const top=base+h,front=z+side*d/2
    if(design==='dorm'||design==='gallery'||design==='civic')academicBays(o,b,floors,kit)
    else for(const [a,c,length,offset] of [[1,0,w,d/2],[0,-1,d,w/2],[-1,0,w,d/2],[0,1,d,w/2]]){
      if(id==='lib'&&c>0)continue
      const cols=ceil(length/13),span=length/cols,rows=ceil(floors/2)
      for(let i=0;i<cols;i++){
        const u=(i+.5)*span-length/2
        for(let j=0;j<rows;j++){
          const variant=abs(Math.round(x+z)+i+3*j+c*2-a)
          const shade=variant%5===0?0xffe3bf:variant%7===0?0x8eacb8:tint
          bays.panel(variant%2?-tile:tile,x+a*u-c*(offset+.02),base+(j+.5)*h/rows,
            z+c*u+a*(offset+.02),a,c,span,h/rows,shade)
        }
      }
    }
    for(const s of both){
      box(x,top-.22,z+s*d/2,w+.26,.44,.3,trim)
      box(x+s*w/2,top-.22,z,.3,.44,d,trim)
      light(x,top-.49,z+s*(d/2+.17),w,.07,.06,lamp)
      box(x+s*w/2,base+h/2,z,.2,h,1.1,trim)
      for(const t of both)box(x+s*(w/2-.1),base+h/2,z+t*(d/2-.1),.42,h,.42,trim)
    }
    if(id==='ib'||id==='tr')towerReturn(id,b,floors,kit)
    if(id==='rb'){
      // Red zig-zag braces climb the cream setback shoulders.
      const n=ceil(w/6)
      for(let i=0;i<n;i++){
        const l=x-w/2+i*w/n,r=l+w/n
        beam(l,base+(i%2?.3:h-.3),r,base+(i%2?h-.3:.3),front-.17,.37,trim)
      }
      box(x,top+.42,front,w,.84,.18,stone)
      for(let k=1;k<floors;k++)box(x,base+h*k/floors,front,w,.37,.22,stone)
    }else if(['glass','tower','fins','green'].includes(design)){
      const n=ceil(w/(design==='fins'?1.7:3))
      for(let i=1;i<n;i++){
        const dx=(i/n-.5)*w,v=front+side*.17
        const depth=design==='fins'?.52+.34*cos(2*PI*dx/w):.41
        const lintel=!base&&abs(dx)<8?5.8:0
        box(x+dx,base+(h+lintel)/2,v,design==='green'?.48:.18,h-lintel,depth,trim)
        if(design==='green')for(let j=1;j<floors;j++){
          box(x+dx,base+h*j/floors,v+side*.26,1.1,.51,.4,0x406d46)
          detail(x+dx,base+h*j/floors+.34,v+side*.27,.84,.31,.26,0x83a957)
        }
      }
      for(let j=1;j<floors;j++)box(x,base+h*j/floors,front,w,.17,.41,trim)
      if(design==='tower')for(const s of both){
        light(x+s*(w/2+.18),base+h/2,z-d*.41,.16,h,.28,lamp)
        light(x+s*(w/2+.18),base+h/2,z+d*.41,.16,h,.28,gold)
      }
    }else if(design==='gallery'||design==='dorm'){
      for(let i=2;i<floors;i++){
        const y=base+h*i/floors
        box(x,y,front+side*.38,w,.19,.84,stone)
        box(x,y+.34,front+side*.79,w,.48,.11,trim)
        detail(x,y+.84,front+side*.79,w,.062,.095,gunmetal)
        for(let k=0;k<13;k++)detail(x+(k-6)*(w-.36)/12,y+.82,front+side*.79,.055,.59,.08,iron)
        detail(x,y+1.13,front+side*.8,w,.09,.13,iron)
        if(design==='dorm')for(let j=-2;j<=2;j++){
          if((x+i+2*j)%4===0)continue
          const u=x+5.64*j
          detail(u,y+1.26,front+side*.33,1.02,.62,.46,white)
          detail(u+.13,y+1.26,front+side*.57,.49,.42,.07,gunmetal)
          detail(u-.42,y+1.78,front+side*.15,.071,.87,.077,0xb09472)
          detail(u-.26,y+2.18,front+side*.15,.34,.073,.078,stone)
          for(let k=-1;k<=1;k++)detail(u+.13,y+1.26+.115*k,front+side*.61,.49,.032,.039,white)
        }
      }
      const n=ceil(w/(design==='dorm'?2.85:5))
      for(let j=0;j<=n;j++)box(x+(j/n-.5)*(w-.3),base+h*.63,front+side*.7,.19,h*.74,.21,trim)
    }else if(design==='engine'){
      // Projecting alternating structural bays and horizontal brise-soleil.
      for(const s of both){
        box(x+s*w*.34,base+h/2,front+side*.18,1.52,h,.46,s>0?white:trim)
        for(let k=0;k<4;k++)box(x+s*w/2,base+h/2,z+d*(k-1.5)/4,.42,h,.36,white)
      }
      for(let i=1;i<floors;i++)box(x,base+h*i/floors,front+side*.12,w,.22,.49,trim)
      if(id==='ee')for(const s of both)light(x+s*(w/2-.84),h/2,front+side*.36,.31,h,.09,blue)
    }
  }
}
// A shallow display case with an opaque shop interior, visible stock,
// then the actual glazing and the front frame. Fine wares share the
// near-detail batch. The whole storefront remains legible from the road.
function counter(kit,x,z,s,w,name,color,theme){
  const {box,round,panel,light,bays,detail}=kit
  const mail=name===S.post,shop=name===S.store,coffee=name===S.coffee
  const waffle=name===S.waffle,tea=name===S.tea
  const wood=waffle?0x7e4123:coffee?0x764126:mail?0x1c684e:shop?0x19756b:0xa1633b
  const frame=shop||mail?white:wood,top=waffle?2.55:2.8
  const signHeight=waffle?.73:name===S.third?.72:1.04,signY=top+signHeight/2+.04
  const depth=waffle?.11:.39
  const at=r=>z+s*(depth+r)
  const yaw=s<0?PI:0,items=[0xd05034,0xffc757,0xebdfbe,0x498673,0x946343]
  box(x,top/2,at(-.12),w,top,.24,wood)
  const tile=shop?8:mail?10:coffee?45:tea?15:13
  const rooms=w>12?2:1
  for(let i=0;i<rooms;i++){
    const u=x+w*((i+.5)/rooms-.5)
    bays.panel(tile,u,top*.51,at(.018),s,0,w/rooms-.07,top-.11,0xffe9c6)
  }
  const windows=shop||mail?4:3,pitch=w/windows
  for(let i=0;i<windows;i++){
    const u=x-w*.5+pitch*(i+.5)
    if(!waffle&&(mail||shop||!i)){
      bays.glass(u,top*.55,at(.24),pitch-.1,top*.81,.028,0x8cbcc4)
    }
    light(u,top-.16,at(.155),pitch-.26,.055,.14,shop||mail?0xdafff2:0xffdb91)
  }
  for(let i=0;i<=windows;i++)box(x-w*.5+i*pitch,top/2,at(.21),.1,top,.14,frame)
  box(x,.23,at(.135),w,.46,.29,wood)
  box(x,signY,at(.1),w+.12,signHeight+.1,.41,iron)
  panel(x,signY,at(.32),w-.13,signHeight,name,yaw,theme)
  light(x,top+.016,at(.302),w,.086,.067,color)
  for(const t of both)light(x+t*(w/2-.05),signY,at(.315),.074,signHeight,.045,color)
  if(shop){
    // Aisles behind the refrigerator doors, each with price strips.
    for(const t of both)for(let j=0;j<4;j++){
      const px=x+t*w*.33,py=.51+j*.42
      detail(px,py,at(.12),w*.29,.057,.17,white)
      for(let i=-3;i<=3;i++){
        const h=.17+.038*((i+j+3)%4)
        detail(px+i*.377,py+h/2+.04,at(.11),.27,h,.126,items[(i+3+j*3)%5])
        detail(px+i*.377,py-.012,at(.216),.125,.071,.018,0xffd067)
      }
    }
    for(const t of both){
      box(x+t*.88,1.45,at(.271),.058,2.67,.053,iron)
      detail(x+t*.127,1.18,at(.31),.045,.58,.06,white)
    }
    light(x,2.16,at(.275),w,.093,.023,color)
    return
  }
  box(x,.56,at(.15),w-.21,.89,.32,wood)
  box(x,1.027,at(.195),w-.08,.103,.39,stone)
  if(mail){
    // Counter windows, a scale and numbered parcel cubbies.
    for(let i=-1;i<=1;i++){
      const X=x+i*pitch
      detail(X,1.27,at(.154),.72,.32,.12,gunmetal)
      detail(X,1.28,at(.221),.59,.227,.024,0x9bdacb)
      detail(X+.81,1.14,at(.26),.58,.105,.24,white)
      detail(X,2.36,at(.28),.78,.21,.045,0x1a584b)
    }
    for(const t of both){
      const u=x+t*w*.421
      for(let i=0;i<3;i++)for(let j=0;j<2;j++){
        const py=1.24+i*.37,px=u+(j-.5)*.69
        detail(px,py,at(.1),.64,.33,.13,0xd0bc94)
        detail(px+.11,py,at(.18),.233,.065,.055,iron)
      }
    }
    return
  }
  // Chalkboard, pick-up hatch, pendants, coffee machine or food trays.
  const board=x+s*w*.29,bw=min(w*.29,2.54)
  box(board,1.89,at(.064),bw,1.22,.092,0x203632)
  for(let j=0;j<5;j++){
    const y=2.32-j*.207
    detail(board-s*bw*.129,y,at(.117),bw*(j%2?.42:.53),.043,.016,j?white:gold)
    detail(board+s*bw*.317,y,at(.117),bw*.13,.053,.016,0xfac980)
  }
  for(const t of both){
    const u=x+t*w*.195
    detail(u,top-.23,at(.29),.024,.44,.024,iron)
    round(u,top-.448,at(.29),.34,.17,.34,wood)
    light(u,top-.538,at(.29),.205,.069,.19,0xffdc89)
  }
  if(coffee||tea){
    const px=x-s*w*.31
    detail(px,1.43,at(.176),1.29,.67,.253,coffee?gunmetal:0x42a398)
    for(const t of both){
      detail(px+t*.31,1.42,at(.32),.43,.34,.067,iron)
      round(px+t*.31,1.84,at(.192),.34,.25,.34,coffee?0x4b281c:0xd79451)
    }
    for(let i=-2;i<=2;i++){
      const u=x+i*.32
      round(u,1.229,at(.23),.201,.313,.201,i%2?white:0xe2b06c)
      detail(u,1.406,at(.238),.213,.034,.21,white)
      if(tea)detail(u,1.484,at(.238),.022,.21,.022,iron)
    }
  }else for(let i=-2;i<=2;i++){
    const u=x+i*w*.09
    detail(u,1.112,at(.184),w*.08,.062,.31,white)
    if(waffle){
      round(u,1.196,at(.18),.293,.108,.293,0xc17b29)
      for(let j=-1;j<=1;j++)detail(u+j*.067,1.256,at(.18),.017,.013,.224,0x89501b)
    }else{
      detail(u,1.193,at(.15),w*.069,.103,.22,items[i+2])
      detail(u,1.166,at(.32),.229,.146,.027,white)
    }
  }
}

function entrance(o,kit){
  const {x,z,w,d,h,id,design,label,side,awning}=o
  const {box,light,detail,panel,bays,quad}=kit
  const [,,trim,lamp]=cladding[design],face=z+side*d/2,yaw=side<0?PI:0
  const labelY=id==='ib'?37:id==='t4'?13.4:min(o.b.h-1.56,9.7)
  const labelW=min(w-.8,max(8,label.length*1.62))
  const depth=design==='gallery'||design==='dorm'?1.02:.64
  if(id!=='third'){
    box(x,labelY,face+side*(depth/2),labelW+.2,2.06,depth,iron)
    panel(x,labelY,face+side*(depth+.03),labelW,1.9,label,yaw,'blue')
    for(const s of both){
      detail(x+s*(labelW/2+.06),labelY,face+side*depth,.117,2.05,.092,trim)
      detail(x,labelY+s*.99,face+side*depth,labelW,.09,.116,trim)
    }
  }
  if(id==='au'){
    panel(x-w/2-.06,6,z,9,1.5,label,-PI/2,'gold')
    for(let i=0;i<5;i++)box(x-w/2-.16,1.78+i*1.8,z,.37,.27,10-i,trim)
    return
  }
  const apronZ=face+side*3
  quad(x,apronZ,w,6,-.029,0x9d725e)
  quad(x,apronZ,awning.w+.4,6,-.026,0xb1a696)
  for(let i=-1;i<=1;i++)quad(x+i*awning.w*.33,apronZ,.065,6,-.024,0x806d58)
  const level=awning.base,threshold=id==='ib'||id==='ad'?.64:0
  const width=awning.w-1.9,n=ceil(width/5.25)
  const wall=id==='ib'||id==='lib'||id==='ia'?7.25:level
  const door=2.73,head=threshold+door
  if(id!=='third'){
    box(x,wall/2,face+side*.12,width,wall,.187,iron)
    for(let i=0;i<n;i++){
      const u=x+width*((i+.5)/n-.5)
      bays.panel(i%2?-45:45,u,wall/2,face+side*.227,side,0,width/n-.12,wall-.15,
        id==='s'||id==='ad'?0xffdbb5:0xbad3df)
      box(u-width/n*.5,wall*.5,face+side*.233,.092,wall,.11,trim)
      detail(u,level-.37,face+side*.287,width/n-.28,.15,.09,white)
    }
    // Vestibule includes a lit transom, paired handles, push rails,
    // brushed kick plates and a recessed entry reader.
    const entrance=face+side*.37
    box(x,threshold+door/2,entrance,3.36,door,.089,iron)
    bays.panel(45,x,threshold+door/2,entrance+side*.054,side,0,3.22,door-.12,0x92b9c2)
    bays.glass(x,threshold+door/2,entrance+side*.085,3.22,door-.135,.028,0x46768a)
    box(x,head+.042,entrance,3.68,.17,.29,trim)
    light(x,head-.084,entrance+side*.16,3.19,.068,.032,lamp)
    for(const s of both){
      box(x+s*1.68,(level+threshold)/2,entrance,.13,level-threshold,.2,trim)
      detail(x+s*.829,threshold+.185,entrance+side*.121,1.53,.277,.026,gunmetal)
      detail(x+s*.826,threshold+1.13,entrance+side*.114,1.58,.086,.038,white)
      detail(x+s*.138,threshold+1.17,entrance+side*.186,.057,.69,.055,stone)
      for(const t of both)detail(x+s*.138,threshold+1.17+t*.3,entrance+side*.14,.062,.06,.12,iron)
    }
    box(x,threshold+door/2,entrance+side*.125,.073,door,.065,iron)
    detail(x+1.836,threshold+1.43,entrance,.25,.384,.118,iron)
    light(x+1.836,threshold+1.484,entrance+side*.071,.143,.105,.025,0x86e6c2)
  }
  light(x,level-.04,face+side*awning.d,awning.w,.14,.11,lamp)
  for(let j=-1;j<=1;j++)light(x+width*j*.34,level-.06,awning.z,width*.22,.08,.35,0xffeac2)
  if(id==='ib'||id==='ad')for(let i=0;i<4;i++)light(x,.16*(i+1)-.04,face-3.22+.8*i,10.9,.049,.04,gold)
  if(id==='tr'){
    panel(x-w/2-.3,11,z,22,2.62,S.tr,-PI/2,'blue')
    for(let i=0;i<4;i++)light(x,h+2+i*1.68,z+2.8,3-i*.65,.13,3-i*.65,blue)
    light(x,h+9.83,z+2.8,.62,.36,.62,0xff5341)
  }
  if(id==='t4'||id==='ee')panel(x,id==='t4'?11.36:7,face+side*(depth+.04),id==='t4'?12:18,1.46,id==='t4'?S.cs:S.ai,yaw,'ink')
  const storefront=(u,width,name,color,theme)=>counter(kit,u,face,side,width,name,color,theme)
  if(id==='third')storefront(x,w-.9,S.third,amber,'gold')
  if(id==='tr')storefront(x-11.85,8.4,S.coffee,0xf1842e,'gold')
  if(id==='s'){
    storefront(x-11.5,15,S.canteen,amber,'gold')
    storefront(x+12,14,S.post,0x5dce9e,'green')
  }
  if(id==='d3'){
    storefront(x-9.8,10.3,S.store,0x91ea9e,'green')
    storefront(x+9.8,9.5,S.tea,0xffb44c,'gold')
  }
}
function equipment(o,{box,light,detail,round,incline,beam,bays,tri}){
  const {part,x,z,b}=o
  const {w,d,h,base}=b
  if(part==='plant'){
    for(const s of both){
      const u=x+s*w*.25
      for(let j=0;j<4;j++)detail(u,base+.33+.34*j,z+2.04,w*.42,.14,.15,iron)
      round(u,base+1.86,z,1.72,.18,1.72,iron)
      round(u,base+1.98,z,.66,.16,.66,gunmetal)
      if(o.solar)for(let i=0;i<2;i++){
        const a=x+s*(5.1+i*3.7)
        box(a,base+.29,z-5,.17,.58,.17,gunmetal)
        incline(a,base+.61,z-5,3.55,.21,6,0x224878,-.17)
        for(let j=0;j<4;j++)box(a,base+.67+.25*j,z-7.22+j*1.46,3.48,.08,.1,white)
      }
    }
  }
  if(part==='flight')for(let i=0;i<6;i++){
    const v=z-2.48*(i%2?1:-1)
    incline(x+1.78,1.86+3.55*i,z,.28,.32,10.48,stone,(i%2?1:-1)*.34)
    box(x+1.81,3.55+i*3.55,v,.35,.18,4.48,white)
  }
  if(part==='roofRib'){
    const l=x-w/2,r=x+w/2,a=base+o.a+.3,c=base+o.c+.3
    const n=z-d/2,s=z+d/2
    // Fold the roof skin across the same section samples as the trusses,
    // with capped gables and a ridge running front to back at each joint.
    tri([l,a,n],[l,a,s],[r,c,s],0xb9c9c9)
    tri([l,a,n],[r,c,s],[r,c,n],0xb9c9c9)
    for(const v of [n,s]){
      const left=v===s?l:r,right=v===s?r:l
      const h0=v===s?a:c,h1=v===s?c:a
      tri([left,base,v],[right,base,v],[right,h1,v],0x8299a6)
      tri([left,base,v],[right,h1,v],[left,h0,v],0x8299a6)
      beam(l,a-.14,r,c-.14,v,.3,white)
    }
    box(l,a,z,.11,.12,d,iron)
    if(o.end)box(r-.05,c/2+base/2,z,.1,c-base,d,0x8299a6)
  }
  if(part==='skyLink'){
    bays.glass(x,base+h/2,z,w,h,d,0x679fae)
    for(const s of both){
      box(x,base+h/2+s*(h/2-.2),z,w,.4,d,iron)
      light(x,base+.38,z+s*d/2,w,.08,.11,blue)
      light(x+s*w/2,base+.38,z,.11,.08,d,blue)
      const along=d===4,n=ceil((along?w:d)/2)
      for(let i=0;i<n;i++){
        const a=(i+.5)/n-.5
        box(x+w*(along?a:s*.5),base+h/2,z+d*(along?s*.5:a),.14,h,.16,white)
      }
    }
  }
}

// Arc strips share the immutable street buffer. Reverse winding at the
// inner edge so a single-sided ground material reads from above.
function ring({tri},x,z,r,width,color,start=0,end=PI*2,y=.061){
  const n=ceil((end-start)*6)
  for(let i=0;i<n;i++){
    const a=start+i*(end-start)/n,b=start+(i+1)*(end-start)/n
    const p=(t,d)=>[x+d*cos(t),y,z+d*sin(t)]
    tri(p(a,r),p(a,r-width),p(b,r),color)
    tri(p(a,r-width),p(b,r-width),p(b,r),color)
  }
}
function court(o,kit){
  const {x,z,w,d,id}=o,{quad,panel}=kit
  const tennis=id==='tennis',basket=id==='basketball'
  const line=(a,v,u,h)=>quad(x+a,z+v,u,h,.064,white)
  quad(x,z,w,d,.024,tennis?0x2d877f:0xb95747)
  quad(x,z,w-.86,d-.86,.033,tennis?0x3269a2:0x307390)
  for(const s of both){
    line(s*(w/2-.45),0,.09,d-.9)
    line(0,s*(d/2-.45),w-.9,.09)
    if(tennis){
      line(s*(w/2-1.71),0,.08,d-.9)
      line(0,s*6.4,w-3.42,.09)
    }
    if(basket){
      const v=s*(d/2-3.4)
      quad(x,z+v,4.75,5.8,.043,0xaa594b)
      for(const t of both)line(t*2.38,v,.09,5.8)
      line(0,s*(d/2-6.3),4.8,.11)
      ring(kit,x,z+s*(d/2-6.3),1.84,.11,white)
      ring(kit,x,z+s*(d/2-2),6.32,.12,white,s>0?PI:0,s>0?2*PI:PI)
      for(const t of both)line(t*6.26,s*(d/2-1.22),.12,1.58)
    }
    if(id==='volleyball')line(s*3,0,.092,d-.89)
  }
  if(basket)ring(kit,x,z,1.88,.11,white)
  if(id==='volleyball'){
    line(0,0,.11,d-.92)
    panel(x,2.27,z+d/2+.34,3.6,.62,S.volleyball,0,'gold')
  }else{
    line(0,0,w-.88,.1)
    if(tennis){
      line(0,0,.11,12.8)
      panel(x+3.31,2.46,z+d/2+.06,3.72,.73,S.tennis,0,'green')
    }
  }
}
function net({x,z,b,tint},{box,detail,bays}){
  const {w,d,h}=b,along=w>d,len=along?w:d,n=ceil(len/3.25)
  for(let i=0;i<=n;i++){
    const offset=(i/n-.5)*(len-.09)
    box(x+(along?offset:0),h/2,z+(along?0:offset),.11,h,.11,tint)
  }
  const v=h===2.42?1.38:.05
  bays.glass(x,(v+h)/2,z,w,h-v,d,0x9daead)
  box(x,h-.03,z,w,.07,d,h<3?white:iron)
  for(let i=1;i<=4;i++)detail(x,v+(h-v)*i/5,z,along?w:.035,.021,along?.035:d,tint)
  for(let i=1;i<n*6;i++){
    const offset=(i/(n*6)-.5)*len
    detail(x+(along?offset:0),v+(h-v)/2,z+(along?0:offset),.021,h-v,.021,tint)
  }
}
function sports(o,kit){
  const {x,z,part,side}=o,{quad,box,arc,detail,light,panel,bays}=kit
  if(part==='court')return court(o,kit)
  if(part==='net')return net(o,kit)
  if(part==='hoop'){
    const rim=z-side*.37
    for(let i=0;i<12;i++){
      const a=i*PI/6,u=x+.24*cos(a),v=rim+.24*sin(a)
      arc(u,3.05,v,.135,.04,.045,0xef6a24,PI/2-a)
      if(i%2===0)detail(u,2.89,v,.027,.32,.027,white)
    }
    for(const s of both){
      detail(x+s*.28,3.33,z-side*.095,.052,.44,.03,0xc8562e)
      detail(x,3.33+s*.21,z-side*.095,.61,.052,.03,0xc8562e)
    }
    if(side>0)panel(x,3.39,z+.1,1.81,.58,S.basketball,0,'red')
  }
  if(part==='pool'){
    const {w,d}=o
    quad(x,z,w+4,d+3,.018,0xccb897)
    box(x,.22,z,w,.44,d,0x1e77b7)
    bays.glass(x,.51,z,w,.06,d,0x5be4ff)
    for(const s of both){
      box(x+w*s*.5,.27,z,.21,.54,d,white)
      light(x,.49,z+d*s*.5,w,.08,.15,blue)
    }
    for(let i=-2;i<=2;i++){
      quad(x,z+i*3,23,.14,.46,0x93e6f7)
      for(const s of both)quad(x+s*11.45,z+i*3,.14,1.34,.46,white)
      if(i===2)continue
      for(let j=-4;j<=4;j++)box(x+j*2.76,.55,z+1.5+i*3,2.74,.074,.12,abs(j)>2?amber:white)
    }
    panel(x,.69,z+9.12,7,.84,S.pool,0,'blue')
  }
  if(part==='rostrum'){
    for(let i=0;i<6;i++)light(169.02-i,.2*(i+1)-.04,z,.065,.067,16,i%2?blue:gold)
    for(const s of both){
      panel(x+s*3.54,5.85,z,10,.92,S.field,s*PI/2,'red')
      panel(x,5.9,z+s*8.56,4.35,.77,S.rostrum,s<0?PI:0,'gold')
    }
    for(let j=1;j<5;j++)box(x-3.5+j*1.4,5.58,z,.13,.24,17,gunmetal)
    box(164.84,9.89,651,2.71,1.79,.05,0xa83134)
    box(164.16,10.34,651,1.36,.9,.07,0x163865)
    for(const s of both)for(let j=0;j<6;j++){
      const a=j*PI/6
      if(!j)box(164.16,10.34,651+s*.046,.35,.35,.019,white)
      detail(164.16+.18*cos(2*a),10.34+.18*sin(2*a),651+s*.055,.102,.102,.04,white)
    }
  }
}

// The triangular jet cross-section follows the local tangent of each
// ballistic arc. Submit it once with the sector, including the splash rings.
function spray({tri,light,arc},x,z,a,height){
  const u=cos(a),v=sin(a),r0=5.62,travel=-2.34
  let previous
  for(let i=0;i<=8;i++){
    const t=i/8,r=r0+travel*t,y=.494+4*height*t*(1-t)
    const dy=4*height*(1-2*t),width=.063+.012*t
    const slope=width/hypot(dy,travel)
    const next=[]
    for(let j=0;j<3;j++){
      const angle=2*PI*j/3,offset=width*cos(angle),k=slope*sin(angle)
      next.push([x+u*(r-k*dy)-v*offset,y+k*travel,z+v*(r-k*dy)+u*offset])
    }
    if(previous)for(let j=0;j<3;j++){
      const k=(j+1)%3,c=j===0?0x7bcae2:0xc1f5ff
      tri(previous[j],next[j],previous[k],c)
      tri(previous[k],next[j],next[k],c)
    }
    if(i===4||i===7)light(x+u*r,y,z+v*r,.082,.096,.082,0xc9fcff)
    previous=next
  }
  const cx=x+u*(r0+travel),cz=z+v*(r0+travel)
  for(let i=0;i<10;i++){
    const t=a+PI*i/5
    arc(cx+.37*cos(t),.498,cz+.37*sin(t),.23,.018,.047,0x9cdadb,PI/2-t)
  }
  light(cx,.53,cz,.21,.13,.21,blue)
}

function fountain({x,z,b},kit){
  const {round,arc,light,tri,panel}=kit
  round(x,.22,z,13.22,.44,13.22,0x307a93)
  round(x,1.32,z,1.72,1.8,1.72,stone)
  round(x,2.12,z,4.7,.25,4.7,0x71bccc)
  round(x,2.84,z,.66,1.43,.66,0x83e5ff)
  round(x,3.44,z,2.61,.19,2.61,0x71bccc)
  light(x,4.34,z,.35,1.64,.35,0xbeffff)
  for(let i=0;i<24;i++){
    const a=(i+.5)*PI/12,u=cos(a),v=sin(a)
    const [x0,z0]=b.rim[i],[x1,z1]=b.rim[(i+1)%24]
    arc(x+u*6.58,.31,z+v*6.58,hypot(x1-x0,z1-z0)+.02,.62,.72,stone,PI/2-a)
    arc(x+u*6.58,.63,z+v*6.58,1.66,.06,.8,0xefdec6,PI/2-a)
    // Radial blue-green pools fit the stone polygon exactly. The specular
    // paving material catches highlights without an extra transparent mesh.
    const inner=[x+.58*(x0-x),.481,z+.58*(z0-z)]
    const next=[x+.58*(x1-x),.481,z+.58*(z1-z)]
    tri([x,.48,z],next,inner,0x3489aa)
    tri(inner,next,[x0,.481,z0],0x50adba)
    tri(next,[x1,.481,z1],[x0,.481,z0],0x50adba)
    if(i%3===0){
      round(x+u*5.62,.5,z+v*5.62,.25,.13,.25,iron)
      spray(kit,x,z,a,i%2?1.69:2.34)
    }
    for(let j=0;j<2;j++){
      const r=j?1.19:2.24
      light(x+u*r,j?2.89:1.35,z+v*r,.06,j?1.19:1.61,.06,i%3?0x6eb8d5:blue)
    }
    if(i%4!==0){
      const r=4.52+.36*cos(3*a)
      arc(x+u*r,.49,z+v*r,.64+.22*sin(i),.017,.049,0x9bdee1,PI/2-a)
    }
    tri([x,.021,z],[x+12*cos(a+PI/24),.021,z+12*sin(a+PI/24)],
      [x+12*cos(a-PI/24),.021,z+12*sin(a-PI/24)],i%2?0xc9b594:0x9f7660)
  }
  for(const s of both)panel(x,.31,z+s*7.04,3.35,.52,S.fountain,s<0?PI:0,'blue')
}
function plaza({part,x,z,w,d},kit){
  const {quad,box,panel,detail,round,light,incline}=kit
  if(part==='lawn'){
    const n=ceil(d/7)
    for(let i=0;i<n;i++){
      const grass=[0x47694b,0x45664c,0x46694e,0x45684c][i%4]
      quad(x,z+d*((i+.5)/n-.5),w,d/n,-.045,grass)
    }
  }
  if(part==='plaza'){
    quad(20,653,31,44,.009,0xceba9d)
    for(let i=-3;i<=3;i++)quad(20+4*i,653,.11,44,.014,0x806854)
    for(let j=0;j<=10;j++)quad(20,633+j*4,31,.11,.015,0x977359)
    for(const s of both){
      quad(20+s*10,665,5,13,.019,0x486e46)
      light(20+s*7.4,.025,665,.12,.032,13,0xffdea5)
    }
    quad(166,727,52,12,.019,0xbfa27e)
    for(let i=-6;i<=6;i++)quad(166+i*4,727,.07,12,.022,0x9b7963)
  }
  if(part==='promenade'){
    const across=w>d,len=across?w:d
    quad(x,z,w,d,-.019,0xb17b66)
    quad(x,z,w-(across?0:1.12),d-(across?1.12:0),-.016,0xbab09e)
    for(let i=-len/2;i<len/2;i+=4)quad(x+(across?i:0),z+(across?0:i),
      across?.06:w,across?d:.06,-.013,0x807468)
    for(const s of both){
      const offset=s*(min(w,d)/2+2)
      quad(x+(across?0:offset),z+(across?offset:0),across?w:3.6,across?3.6:d,-.035,0x436e4e)
    }
  }
  if(part==='parking'){
    quad(x,z,6.5,24,.01,0x374047)
    for(let i=0;i<12;i++)quad(x,z-11+i*1.9,6,.13,.02,0x806d5b)
    light(x,3,z+11.92,6.4,.19,.1,0xffda91)
    box(x,1.37,z+11.91,6.25,2.76,.12,0x151820)
  }
  if(part==='rearGate')for(const s of both){
    panel(x,5.22,z+s*1.06,9,1.06,S.back,s<0?PI:0,'blue')
    light(x,4.63,z+s*1.08,12,.11,.1,blue)
  }
  if(part==='kiosk'){
    for(const s of both){
      incline(x,3.77,z+s*1.23,6.96,.24,2.74,0x733f2c,.42*s)
      for(let i=0;i<8;i++)detail(x,.22+i*.32,z+2.02*s,5.96,.08,.091,0xca8851)
      counter(kit,x,z+s*2,s,5.16,S.waffle,gold,'gold')
      const end=x+s*3
      // Horizontal cedar siding with a framed side hatch below the gable.
      for(let j=0;j<11;j++)detail(end+s*.032,.14+j*.268,z,.069,.237,4.01,j%3?0x935431:0x81472b)
      for(const t of both){
        box(end+s*.064,1.52,z+t*1.86,.19,3.02,.15,0x603522)
        box(end+s*.106,1.91,z+t*1.03,.1,1.44,.099,0x4d2c1e)
        incline(end+s*.09,3.59,z+t*1.16,.16,.21,2.59,0x5d3222,.42*t)
      }
      box(end+s*.081,1.9,z,.072,1.26,2.04,0x345057)
      for(const j of [-1,0,1])detail(end+s*.133,1.94,z+j*.51,.056,1.35,.053,0xab7853)
      detail(end+s*.15,2.29,z,.058,.067,2.04,0xb78557)
      box(end+s*.123,1.24,z,.211,.12,2.24,0x653821)
      box(end+s*.125,2.65,z,.211,.12,2.24,0x653821)
      light(end+s*.133,2.56,z,.034,.036,2.03,gold)
    }
  }
  if(part==='parasol'){
    const dye=x>0?0xde6837:0x249082
    round(x,2.48,z,3.31,.18,3.31,dye)
    round(x,2.64,z,2.47,.15,2.47,white)
    round(x,2.77,z,1.41,.14,1.41,dye)
    for(const s of both)detail(x+s*.49,.94,z,.15,.28,.15,white)
  }
}

export function drawTech(o,kit){
  switch(o.part){
    case 'techHall':elevations(o,kit);entrance(o,kit);break
    case 'flight':case 'skyLink':case 'plant':case 'roofRib':return equipment(o,kit)
    case 'court':case 'net':case 'pool':case 'hoop':case 'rostrum':return sports(o,kit)
    case 'fountain':return fountain(o,kit)
    default:return plaza(o,kit)
  }
}
