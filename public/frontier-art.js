import {terrain} from './world-regions.js'
import {landscape} from './district-upgrade.js'
export const landTint=(x,z)=>x<-1104?0x677c5b:z>=1112&&x< -204?0xcaa878:x<-1080?0x869195:
  x>576&&z>528||x< -576&&z< -480?0x456446:z>1000?0x647f58:z< -1000&&x>200?0x556664:0x686e70
// Static geometry goes into the sector's existing material batches. Fine
// trim disappears with the close pass, silhouettes stay in the main pass.
export function frontierArt(a,{box,light,detail,beam,round,arc,incline,panel,quad,tri}){
  const {x,y,z,part,w,d,h,label}=a
  const steel=0x455464,ink=0x24323d,cream=0xd6cab2,ice=0x81dfee,amber=0xffbc67
  const sides=[-1,1],top=y+h,face=z+d/2
  switch(part){
    case 'switchback':
      for(const [p,q,r,t,c] of a.strips){tri(p,q,r,c);tri(p,r,t,c)}
      return
    case 'marker':
      detail(x,y+.4,z,.255,.69,.255,cream)
      detail(x,y+.695,z,.265,.16,.265,ink)
      light(x,y+.84,z,.29,.19,.29,amber)
      return
    case 'cedar':{
      const shades=[0x235441,0x356342,0x346047,0x416e4c,0x215344,0x284934]
      for(let layer=0;layer<3;layer++){
        const broad=a.seed%4===0
        const radius=h*(broad?[.25,.35,.24][layer]:.245-layer*.043),v=y+h*(broad?.32+layer*.12:.21+.189*layer)
        const drift=radius*.12*Math.sin(a.seed*3+layer),points=[],twigs=[]
        const p=[x+drift,v+h*.43,z+drift*.68]
        // Broken whorls, uneven branch tips and a shaded underside.
        for(let j=0;j<10;j++){
          const t=a.seed+j*Math.PI/5+layer*1.87
          const r=radius*(j%2?.71:1.1)*(.97+.17*Math.cos(t*3+a.seed))
          const dx=r*Math.sin(t),dz=r*Math.cos(t)
          points.push([x+dx,v+h*(.035*Math.sin(j*8+layer)+(j%2?.021:-.036)),z+dz])
          twigs.push([x+dx*.61+drift,v+h*(.152+.053*Math.sin(t*3)),z+dz*.61])
        }
        for(let j=0;j<10;j++){
          const k=(j+1)%10,c=shades[(a.seed+layer+j%3)%6]
          tri(points[j],points[k],twigs[j],c)
          tri(twigs[j],points[k],twigs[k],shades[(a.seed+j+3)%6])
          tri(twigs[j],twigs[k],p,c)
          tri(points[k],points[j],[x,v+h*.061,z],0x193c31)
        }
      }
      return
    }
    case 'silo':
      round(x,4,z,7.6,8,7.6,0xb3b8b4)
      for(const level of [1,5.4,7.9])round(x,level,z,7.84,.4,7.84,0x7a5250)
      round(x,8.6,z,3,1.25,3,steel)
      for(const s of sides)box(x+.48*s,4.26,z+3.94,.09,8.5,.16,amber)
      for(let j=1;j<14;j++)detail(x,j*.61,z+4,.97,.075,.12,cream)
      return
    case 'garden':
      for(const b of a.beds){
        const {x:u,y:v,z:t,w:span}=b
        box(u,v+.48,t,span,1.14,2,0x674134)
        box(u,v+.98,t,span+.08,.14,2.12,0x976744)
        for(let i=-2;i<=2;i++){
          const h=.83+.13*Math.sin(u+i*4)
          const px=u+i*span*.19
          box(px,v+1+h*.38,t,span*.21,h*.76,1.94,i%2?0x507d4c:0x446b43)
          for(let j=-1;j<=1;j++){
            const leaf=h*(.81+.18*Math.cos(px+j*6.8))
            round(px+j*span*.036,v+1+leaf*.68,t+j*.55,span*.169,.53,.93,j===1?0x638355:0x557745)
          }
          detail(px,v+.47,t+1.01,span*.18,.77,.053,0x885843)
        }
      }
      for(let j=0;j<8;j++)for(let i=-1;i<=1;i++)
        quad(x+i*2,face+j+.5,1.986,.986,(u,v)=>terrain(u,v)+.018,(j+i)%2?0xb99b7c:0xb19375)
      return
    case 'loading':
      for(let i=-2;i<=2;i++){
        quad(x+i*9,z+d/2+9,.18,15,.017,0xe5d4af)
        for(const s of sides)box(x+i*9+s,1.1,z+d/2+.74,.2,2.2,.2,0xdba329)
      }
      return
    case 'hardstand':
      quad(x,z,73,46,.003,0x6f7777)
      for(const s of sides){
        quad(x+s*33,z,.35,42,.012,0xcfc89c)
        quad(x,z+s*21,66,.32,.012,0xd1c897)
        for(let i=-3;i<=3;i++)light(x+i*10,.13,z+s*19,.32,.22,.32,ice)
      }
      quad(x+7,z,31,.32,.018,0xe3b847)
      quad(x+22,z+18,.32,36,.018,0xe3b847)
      return
    case 'threshold':
      for(let j=-3;j<=3;j++){
        light(x+j*1.9,.22,z,.54,.28,.57,j%2?0xffae52:0xfff6c0)
        quad(x+j*2,z+a.s*2,1.31,2.9,.033,0xdddcbc)
      }
      return
    case 'taxi':
      for(const s of sides)for(let i=0;i<6;i++)quad(x+s*(1.65+i*1.24),z,.55,5,.04,0xffc553)
      return
    case 'floodlight':
      box(x,16.5,z,5,.3,.76,steel)
      for(let i=-2;i<=2;i++){
        box(x+i,17,z,.92,1.28,.65,ink)
        for(const s of sides)light(x+i,17,z+.34*s,.74,.93,.12,0xffecac)
      }
      return
    case 'walk':
      box(x,.025,z,27,.09,5,0x936747)
      for(const s of sides)box(x,.08,z+2.46*s,27,.1,.15,0xdcb581)
      for(let i=-12;i<=12;i++)detail(x+i,.075,z,.03,.016,4.82,0x5c4139)
      light(x,.23,z+2,.29,.46,.29,amber)
      return
    case 'deadEnd':
      for(const s of sides){
        box(x,1.47,z+s*3,.12,2.94,.12,steel)
        light(x-.08,1.5,z+s*3,.08,.55,.24,amber)
      }
      panel(x-.12,2.5,z,7.2,1.24,label,-Math.PI/2,'gold')
      for(let i=-2;i<=2;i++)quad(x-4+i*.82,z,.35,10,.044,0xe5bb4c)
      return
    case 'spire':
      for(let i=0;i<8;i++){
        const v=y-i*h-.25
        for(const s of sides){
          light(x+s*(w/2+.12),v,z,.08,.125,w+.24,0x64e9dc)
          light(x,v,z+s*(w/2+.12),w+.24,.125,.08,0x64e9dc)
        }
      }
      light(x,y+22,z,.35,.35,.35,0xff5145)
      return
    case 'cargo':
      for(const s of sides){
        for(let i=-5;i<=5;i++)detail(x+i,y+1.32,z+s*1.29,.08,2.38,.06,steel)
        detail(x+s*6,y+1.3,z,.1,2.55,.12,cream)
        for(const k of [-1,1])light(x+k*5.63,y+2.42,z+s*1.31,.26,.14,.08,amber)
      }
      return
    case 'radar':
      for(const s of sides){
        beam(x+s*5,0,x+s*2,13,z,.49,cream)
        beam(x+s*4,2,x-s*2,11,z,.27,steel)
      }
      round(x,13,z,9,.63,9,steel)
      for(let i=-3;i<=3;i++){
        box(x,18+i,z+i*i*.14,18-Math.abs(i)*1.42,.75,.56,0x96a499)
        detail(x,18+i,z+i*i*.14+.31,17-Math.abs(i)*1.42,.079,.05,ice)
      }
      box(x,16,z,1,6,1,steel)
      light(x,22,z,.52,.45,.52,0xff5834)
      return
    case 'greenway':
      for(const s of sides){
        quad(x+s*2,z,.13,96,.021,0xf3ce81)
        for(let i=-3;i<=3;i++){
          quad(x,z+i*13,.13,6,.021,cream)
          light(x+s*2.2,.058,z+i*13,.17,.08,.32,ice)
        }
      }
      return
    case 'lamp':
      beam(x,y+6,x,y+6.5,z,.21,steel)
      box(x,y+6.35,z-1.54,.26,.26,3.4,steel)
      light(x,y+6.16,z-2.6,.52,.18,1.42,0xffdda8)
      return
    case 'court':
      quad(x,z,92,59,.006,0x965440)
      quad(x,z,83,49,.01,0x386350)
      for(const s of sides){
        quad(x+s*39,z,.24,44,.022,cream)
        quad(x,z+s*22,78,.24,.022,cream)
        quad(x+s*27,z,.23,24,.023,cream)
        for(const k of sides){
          quad(x+s*33,z+k*12,12,.22,.022,cream)
          box(x+39*s,1.32,z+k*3,.16,2.64,.16,cream)
          box(x+43*s,6,z+25*k,.23,12,.23,steel)
          light(x+43*s,12,z+25*k,3,.88,.46,0xffedd7)
        }
        box(x+39*s,2.6,z,.16,.16,6,cream)
      }
      quad(x,z,.19,44,.022,cream)
      for(let i=0;i<26;i++){
        const t=i*Math.PI/13
        arc(x+7*Math.sin(t),.035,z+7*Math.cos(t),1.77,.03,.15,cream,t)
      }
      return
    case 'library':
      for(const s of sides){
        for(let i=-3;i<=3;i++){
          const u=x+s*18,v=z+i*9
          box(u,y+.32,v,7,.64,6.5,0x986849)
          box(u,y+.71,v,6.6,.17,6.1,0x547055)
          for(let n=-1;n<=1;n++)detail(u+n*1.85,y+.84,v,.15,.12,5.8,0xbda77b)
        }
        light(x,y+.1,z+s*40,57,.1,.15,amber)
      }
      return
    case 'solar':
      for(const s of sides)for(let i=0;i<3;i++){
        const u=x+s*w*.24,v=z-d*.21+i*d*.21
        incline(u,y+.46,v,w*.29,.14,d*.15,0x284b66,.12)
        detail(u,y+.38,v+d*.068,w*.29,.12,.11,0xb9d5d3)
      }
      return
    case 'plant':
      for(const s of sides)box(x+w*.18*s,y+.7,z,2,1.4,d*.65,steel)
      return
    case 'bore':
      for(const s of sides){
        box(x+s*9.88,y+1.32,z,.18,.5,88,0xb38c45)
        box(x+s*9.88,y+4.3,z,.18,.28,88,0x31606b)
        for(let i=-40;i<=40;i+=8){
          light(x+s*5.2,y+7.06,z+i,.32,.1,5.2,0xffe7bd)
          light(x+s*9.72,y+.81,z+i,.21,.18,.52,ice)
        }
      }
      return
    case 'gantry':
      for(const s of sides){
        box(x+s*11.5,y+3.65,z,.42,7.3,.46,steel)
        panel(x,y+6.66,z+s*.33,12,1.85,label,s<0?Math.PI:0,'green')
      }
      box(x,y+6.67,z,23.5,.4,.58,steel)
      return
    case 'hangar':
      for(const s of sides){
        beam(x+s*29,17,x,21,z-24,.66,cream)
        box(x+s*28,7,z-24,1.23,14,.6,0xcd893d)
        light(x+s*27,9,z-24,.24,12,.2,amber)
        for(let i=-18;i<=18;i+=9)light(x+s*14,15.87,z+i,18,.15,.24,0xd1f4ff)
      }
      for(let i=-24;i<=24;i+=8)box(x+i,17.3,z,.23,.56,49,steel)
      for(const s of sides){
        box(x+28*s,13,z,1.45,1.3,48,0xc7934d)
        for(let j=-20;j<=20;j+=5){
          box(x+28.7*s,9,z+j,.28,12,.25,0x879995)
          box(x+27.2*s,2,z+j,.34,4,.66,0x91703b)
        }
        for(let j=0;j<4;j++)box(x+s*(9+j*4.5),4.5,z+22.25,4.2,7,.36,0x364854)
        light(x+27*s,16.95,z-24,.45,.22,.36,0xff453c)
        quad(x+25*s,z-32,.29,17,.047,0xf8c74d)
      }
      box(x,17.94,z-24,13,3.6,.4,ink)
      panel(x,17.9,z-24.27,12,3,label,Math.PI,'gold')
      quad(x,z,52,46,.014,0x69737b)
      for(const s of sides)quad(x+s*16,z,.22,46,.024,0xf2bc52)
      return
    case 'plane':
    case 'liner':{
      const jet=part==='plane',n=jet ? .7 : 1,c=jet?0x6a7e85:0xe6e7dc
      const stripe=jet?0xba602e:[0x3184a5,0xac455b,0x3e9993][a.index%3]
      const Y=3*n
      // The gate already has the glazed terminal and canopy batches.
      // Use a stepped fuselage there to avoid another cylindrical batch.
      const tube=jet?round:(u,v,t,b,e,f,color)=>box(u,v,t,b,e,f,color)
      tube(x,Y,z,28*n,3.2*n,2.7*n,c,true)
      if(!jet)box(x,Y,z,27.4,2.22,3.2,c)
      box(x+14*n,Y,z,3*n,2*n,2.3*n,c)
      box(x+12*n,Y+.91*n,z,3*n,1*n,2.9*n,ink)
      box(x-12*n,Y+3*n,z,4*n,6*n,.53*n,stripe)
      beam(x-10*n,Y+6*n,x-6*n,Y+n,z,.65*n,stripe)
      for(const s of sides){
        arc(x-n,Y-.31*n,z+s*6*n,5*n,.51*n,12*n,c,-s*.32)
        arc(x-11*n,Y+n,z+s*3*n,2.6*n,.31*n,6*n,c,-s*.33)
        light(x-3*n,Y,z+s*11.5*n,.43*n,.24*n,.36*n,s>0?0xff4937:0x65ffa8)
        tube(x+n,1.57*n,z+s*6*n,4*n,1.7*n,1.7*n,steel,true)
        tube(x+3.08*n,1.57*n,z+s*6*n,.18*n,1.36*n,1.36*n,ink,true)
        box(x,.8*n,z+s*2*n,1.27*n,1.6*n,.52*n,ink)
        box(x,1.925*n,z+s*2*n,.34*n,.65*n,.34*n,steel)
        if(!jet){
          box(x,Y,z+s*1.58,25,.27,.08,stripe)
          for(let i=-9;i<10;i++)detail(x+i,Y+.42,z+s*1.56,.52,.43,.08,ink)
        }
      }
      box(x+10*n,.78*n,z,.65*n,1.56*n,.57*n,ink)
      return
    }
    case 'seaWall':
      box(x+.27,-.44,z,.55,.87,a.length,0x65707a)
      for(let i=-48;i<=48;i+=12){
        box(x+.86,.012,z+i,1.2,.036,9,0xd7b458)
        light(x+1,.05,z+i,.54,.06,.33,ice)
      }
      return
    case 'sandbank':
      box(x,-.49,a.shoreZ-1,60,.86,2,0xb29368)
      for(let i=-2;i<=2;i++)detail(x+i*12,-.17,a.shoreZ-.13,10,.3,.38,0xd2bb85)
      return
    case 'islet':
      box(x,-.5,z,w,.89,d,0x5b6059)
      for(const s of sides)for(let j=-2;j<=2;j++){
        const u=x+s*35,v=z+j*21
        round(u,1.25,v,5,2.6,5,0x68766a)
        round(u-3*s,1,v+3,3,2.1,3,0x51665b)
      }
      return
    case 'quay':
      box(x+.8,-.19,z,4.62,.4,15,0x8a6849)
      for(const s of sides){
        box(x+1.5,1.85,z+6*s,.2,3.7,.2,cream)
        light(x+1.5,3.8,z+6*s,.44,.33,.44,amber)
        round(x-.8,.23,z+s*5,.48,.47,.48,ink)
      }
      panel(x+1.51,3,z,7,1.55,label,-Math.PI/2)
      return
    case 'crane':
      for(const s of sides){
        beam(x,31,x-18,23,z+s,.21,cream)
        beam(x,31,x+11,23,z+s,.19,cream)
        box(x-14,18,z+s,.11,9,.11,ink)
        for(let i=0;i<5;i++)beam(x-1.8,1+4*i,x+1.8,5+4*i,z+s*2.52,.26,0xf8af4b)
      }
      box(x,27,z,1,9,1,0xee8b3c)
      light(x,31.7,z,.42,.32,.42,0xff4834)
      box(x-14,13.5,z,2,.5,3,0xffb13b)
      box(x+10,20.8,z,5,3,4,steel)
      box(x-3,20,z,3,3,3,0x386379)
      return
    case 'beacon':
      for(const k of [6,16,26])box(x,k,z,9.1,3,9.1,0xb54d35)
      round(x,33.4,z,15,1,15,ink)
      light(x,36,z,5.4,4,5.4,0xffe89a)
      round(x,38,z,9,1,9,0x913832)
      for(const s of sides){
        box(x+s*3,36,z,.25,4,.25,steel)
        for(let j=0;j<4;j++){
          box(x,5+j*7,z+4.53*s,1.1,2,.21,ink)
          light(x,5+j*7,z+4.67*s,.8,1.3,.1,amber)
        }
        box(x+s*4.56,12,z,.11,24,.19,steel)
      }
      for(let i=0;i<16;i++){
        const t=i*Math.PI/8
        box(x+7*Math.cos(t),34.3,z+7*Math.sin(t),.13,1.32,.13,steel)
        arc(x+6.9*Math.cos(t),34.86,z+6.9*Math.sin(t),.14,.11,2.8,steel,-t)
      }
      return
    case 'trail':
      box(x,y-.3,z,.16,1.98,.16,0x725746)
      light(x,y+.75,z,.23,.21,.23,amber)
      return
    case 'lookout':
      for(const s of sides){
        box(x+6*s,y+4.34,z,.5,.53,7,0x815638)
        for(const k of sides)light(x+5.4*s,y+3.86,z+2.4*k,.46,.74,.46,0xffbd68)
        beam(x+6*s,y+4.6,x,y+6,z,.4,cream)
      }
      for(const s of sides)incline(x,y+5.2,z+s*2,14,.37,4.5,0x91472c,s*.36)
      light(x,y+4.4,z,11,.16,.22,amber)
      return
    case 'beach':
      for(let i=-3;i<=3;i++){
        const u=x+i*12,v=z+i%2*9
        round(u,1.4,v,.13,2.8,.13,cream)
        round(u,2.8,v,4.6,.4,4.6,i%2?0xdd6551:0x27a7ad)
        round(u,3.12,v,2.5,.26,2.5,cream)
        for(const s of sides)box(u+1.48*s,.24,v+1,1,.43,2,cream)
      }
      return
  }
  if(!['tower','mill','lodge','terminal','loft','depot'].includes(part))
    return landscape(a,{box,light,detail,beam,round,arc,incline,panel,quad,tri})
  const tower=part==='tower',mill=part==='mill',inn=part==='lodge',terminal=part==='terminal'
  const trim=inn||mill?amber:ice
  // Continuous wrapped glazing, vertical mullions and an entrance canopy.
  const n=part==='depot'||mill?1:Math.max(1,Math.floor(h/4))
  for(const s of sides){
    for(let i=0;i<n;i++){
      const level=top-2.2-i*3.85
      box(x,level,z+s*d*.5,w*.95,1.85,.24,0x213949)
      box(x+s*w*.5,level,z,.24,1.85,d*.95,0x213949)
      if((i+Math.floor(x))%3===0)light(x,level-.78,z+s*(d*.5+.14),w*.92,.12,.1,trim)
    }
    for(let j=-4;j<=4;j++){
      detail(x+j*w*.113,y+h*.5,z+s*(d*.5+.21),.35,h,.26,cream)
      detail(x+s*(w*.5+.2),y+h*.5,z+j*d*.113,.23,h,.35,steel)
    }
    box(x,top,z+s*d*.5,w+1,.54,.82,cream)
  }
  const door=a.doorY??y,port=inn?Math.min(3.65,top-door-1.67):4
  const width=inn?Math.min(11,w*.62):12
  const nameH=inn?1.12:2.1
  box(x,door+port/2,face+.23,width*.67,port,.41,ink)
  box(x,door+port+.1,face+1,width,.25,2.3,steel)
  light(x,door+port,face+2.12,width-.6,.14,.09,trim)
  const boardWidth=Math.min(15,w*.7,Math.max(3.6,[...label].length*nameH*1.32))
  const ledge=part==='loft'?1.19:.55
  box(x,door+port+.33+nameH/2,face+ledge/2,boardWidth+.19,nameH+.16,ledge,steel)
  panel(x,door+port+.33+nameH/2,face+ledge+.023,boardWidth,nameH,label,0,inn?'gold':'blue')
  if(inn){
    for(const s of sides){
      incline(x,top+1,z+s*d*.25,w+2,.42,d*.55,0x593835,s*Math.atan(4/d))
      const count=Math.max(1,Math.floor(w/8))
      for(let j=0;j<count;j++){
        const u=x+s*(width*.36+j*(w*.48-width*.36)/count)
        box(u,door+port-.12,face+.47,.13,.14,1.09,steel)
        detail(u,door+port-.32,face+.9,.053,.38,.053,ink)
        light(u,door+port-.92,face+.9,.55,.84,.47,0xff8954)
        detail(u,door+port-1.4,face+.9,.45,.12,.39,ink)
      }
      for(let i=1;i<=4;i++)detail(x+s*i*.64,door+port*.46,face+.47,.095,port*.89,.097,0x835338)
    }
    // Lower timber lattice with a central door split and brass pulls.
    for(const s of sides){
      for(let j=0;j<8;j++)detail(x+s*(.26+.38*j),door+port*.48,face+.515,.046,port*.92,.066,0x90613c)
      for(let j=0;j<4;j++)detail(x+s*1.65,door+port*(.13+.23*j),face+.54,3.24,.06,.073,0x79422b)
      detail(x+s*.21,door+1.2,face+.61,.052,.62,.076,0xe6c183)
    }
    box(x,top+2,z,w+2,.4,.5,0x302f33)
    box(x,y-1.5,z,w,3,d,0x665344)
  }else if(part==='loft'){
    for(const s of sides)for(let j=1;j<n;j++){
      const u=x+w*.31*s,r=top-j*3.85-3.21
      box(u,r,face+.51,6.8,.25,1.12,cream)
      detail(u,r+.96,face+1.06,6.75,.073,.074,steel)
      for(let k=-4;k<=4;k++)detail(u+.82*k,r+.54,face+1.06,.062,.88,.067,steel)
      if((j+x+s)%3===0){
        detail(u,r+1.98,face+.64,4,.05,.053,ink)
        for(let k=-1;k<=1;k++)detail(u+k,r+1.53,face+.64,.81,.86,.06,k?0x58768b:cream)
      }
    }
    for(let j=-1;j<=1;j++){
      box(x+7*j,top+.53,z,5.6,1.12,4,steel)
      for(let i=-3;i<=3;i++)detail(x+7*j+i*.68,top+1.12,z,.38,.07,3.6,ink)
    }
  }else if(tower){
    box(x,top+1.52,z,w*1.14,3,d*1.14,0x225267)
    box(x,top+3.2,z,w*1.16,.42,d*1.16,cream)
    round(x,top+6,z,.42,6,.42,steel)
    light(x,top+9,z,.42,.46,.42,0xff484b)
    for(const s of sides)light(x+s*(w*.5+.36),y+h*.54,z,.23,h*.91,.25,ice)
  }else if(mill){
    for(const s of sides){
      const u=x+s*(w/2+.32)
      for(let i=0;i<3;i++)box(u,y+5.6+i*.53,z,.38,.34,d,i===1?0xbb6841:steel)
      for(let i=-3;i<=3;i++)detail(u,y+6.14,z+i*d*.144,.55,1.92,.28,ink)
    }
    for(const s of sides){
      round(x+18*s,top+9,z,4.5,19,4.5,0xb76c52)
      for(let j=0;j<3;j++)round(x+18*s,top+9+4*j,z,4.58,1.8,4.58,cream)
      light(x+18*s,top+18.8,z,.64,.54,.64,0xff6844)
      for(let i=0;i<4;i++){
        const u=x-24+i*16,v=z+s*d*.5
        beam(u-8,top,u,top+5,v,.65,amber)
        beam(u,top+5,u+8,top,v,.65,steel)
        tri([u-8*s,top,v],[u+8*s,top,v],[u,top+5,v],0x56636b)
        box(u,top+1.4,v+.12*s,8,1.5,.18,0x294857)
        const p=[u,top+5,z-d/2],q=[u,top+5,z+d/2],r=[u+8*s,top,z+d/2],t=[u+8*s,top,z-d/2]
        if(s>0){tri(p,q,r,0x5b6266);tri(p,r,t,0x5b6266)}
        else{tri(q,p,t,0x657a83);tri(q,t,r,0x657a83)}
      }
    }
  }else if(terminal){
    for(let i=-4;i<=4;i++){
      box(x,top+.53,z+i*13,w+5,1,12,0xd5dedc)
      light(x-37,top+.54,z+i*13,.18,.46,11,ice)
    }
    for(let j=-6;j<=6;j++){
      box(x-w*.5-.31,6,z+j*9,.64,12,.71,0xa3b2bc)
      if(j%2===0)light(x-w*.5-.66,6,z+j*9,.05,10,.13,ice)
    }
    box(x-w*.5-4,4.42,z,8,.5,98,0x818991)
    for(let j=-4;j<=4;j++){
      box(x-w*.5-7,.5*4.2,z+j*11,.54,4.2,.54,steel)
      light(x-w*.5-6,4.11,z+j*11,.42,.12,8.9,0xffe2b5)
    }
    box(x-w*.5-.73,8,z,.25,4.5,30,ink)
    panel(x-w*.5-.89,8,z,28,4,label,-Math.PI/2)
  }else if(part==='depot'){
    const harbor=label.includes('船塢')||label.includes('貨棧')
    for(const s of sides){
      const u=x+s*w*.31
      box(u,y+3.66,face+.31,w*.19,7.32,.52,ink)
      for(let i=0;i<14;i++)detail(u,y+.27+i*.503,face+.61,w*.18,.45,.14,harbor?0x35627a:0x89989e)
      for(const t of sides){
        box(u+t*w*.093,y+1.08,face+.65,.38,2.16,.34,ink)
        for(let j=0;j<4;j++)detail(u+t*w*.093,y+.4+j*.46,face+.84,.38,.19,.04,amber)
      }
      box(u,y+7.49,face+.59,w*.206,.42,1.36,steel)
      light(u,y+7.33,face+1.27,w*.12,.12,.057,harbor?ice:amber)
    }
    for(let j=-3;j<=3;j++)box(x+j*w*.14,top+.34,z,.36,.74,d,steel)
  }
}