import {hatchWidth} from './abyss.js'

// Shallow, batched facade sections. The floor plan determines the height,
// the door recess and the roofline; never place a false street-level entry.
const palette={
  lab:[0x435569,0x93bfcc],mall:[0xfbba63,0xa6bcc9],inn:[0x925439,0xf3ca88],
  east:[0x388dcb,0x80e6f8],west:[0x2e8781,0x7be4c5],casino:[0xaa556d,0xffcd81],
  home:[0x344d61,0xf7af43],power:[0x6a4133,0xd08946],sky:[0x4c618b,0xe1e4ed],
  aquarium:[0x157796,0x53eade],prison:[0x50575b,0xd3874b],
  ship:[0x713e31,0xf0e5c9],rig:[0xb95832,0xffc550]
}
const dark=0x233543,metal=0x526676
export function siteExterior(site,a,k){
  const {id,x,z,w,d,base,floors}=site,{y}=a
  if(!palette[id]||y<base)return
  const [body,trim]=palette[id],above=floors.filter(f=>f.y>y)
  if(!above.length&&site.roof)return
  const height=Math.min(9,...above.map(f=>f.y-y))
  const deck=y===base&&(site.sea||id==='prison')
  const industrial=id==='home'||id==='power'||id==='lab'||id==='rig'
  const ship=id==='ship',hotel=id==='inn'
  for(const [nx,nz] of [[0,-1],[1,0],[-1,0],[0,1]]){
    const span=nx?d:w,n=Math.max(3,Math.round(span/6.8)),step=span/n
    const cx=x+nx*w/2,cz=z+nz*d/2
    function part(u,h,l,r,t,c,o=.08,draw=k.detail){
      draw(cx+nz*u+nx*o,y+h,cz-nx*u+nz*o,nx?t:l,r,nx?l:t,c)
    }
    for(let i=0;i<n;i++){
      const u=(i+.5)*step-span/2
      if(deck){
        if(Math.abs(u)<5+step/2)continue
        part(u,.87,step-.18,.28,.22,body,.09,k.box)
        part(u,1.09,step*.61,.074,.081,trim,.16)
        if(ship||id==='rig'){
          part(u,-.89,step,1.52,.41,dark,.1,k.box)
          for(let j=-1;j<=1;j++)part(u+j*step*.28,-.82,.49,.45,.22,metal,.36)
        }
        continue
      }
      if(nz===1&&y===base)continue
      const tint=(i+a.zone)%3?0x234357:0x375975
      part(u,height-.45,step,.59,.34,body,.12,k.box)
      part(u-step*.48,height*.47,.16,height*.94,.28,hotel?body:metal)
      if(industrial){
        const level=height*.69
        part(u,level,step*.85,1.84,.14,dark,.054,k.box)
        for(let j=0;j<5;j++)part(u,level-.68+j*.34,step*.81,.19,.18,j===1?body:metal,.165)
        if(i%3===0){
          part(u-step*.38,height*.5,.26,height,.25,trim,.19,k.box)
          for(let j=0;j<3;j++)part(u-step*.38,1+j*height*.3,.4,.15,.38,dark,.19)
        }
        if(id==='lab'&&y===base&&nz===-1)part(u,1.1,step*.87,.12,.21,metal)
      }else if(id==='aquarium'||ship||id==='sky'){
        const level=height*.51
        part(u,level,step*.89,height*.55,.15,dark,.066,k.box)
        for(let j=-2;j<=2;j++){
          const wave=id==='aquarium'?Math.sin((i*5+j)*.56)*.64:0
          part(u+j*step*.155,level,step*.142,height*.47,.057,tint,.165)
          part(u+j*step*.155,level+wave,step*.143,.093,.047,trim,.213,j===0?k.light:k.detail)
        }
      }else{
        const high=height*.46
        part(u,high,step*.77,height*.55,.115,dark,.069,k.box)
        for(let j=-1;j<=1;j++){
          part(u+step*.238*j,high,step*.22,height*.49,.068,tint,.168)
          if(hotel||id==='prison')for(const s of [-1,1])part(u+step*(.238*j+s*.053),high,.065,height*.51,.13,body,.24)
        }
        part(u,high-height*.28,step*.84,.16,.42,body,.165,k.box)
        if((i+a.zone)%2===0)part(u,high+height*.26,step*.68,.085,.096,trim,.21,k.light)
      }
    }
  }
  if(!above.length){
    for(const sign of [-1,1]){
      k.box(x+sign*(w/2-.46),y+height+.29,z,.62,.27,d,body)
      k.box(x,y+height+.29,z+sign*(d/2-.41),w,.27,.58,body)
      for(let i=-2;i<=2;i++)k.detail(x+w*i*.17,y+height+.213,z+sign*d*.27,w*.157,.05,d*.23,industrial?metal:dark)
    }
  }
}

export function platformExterior({x,y,z},{box,detail,round,light}){
  const orange=0xe88a38,white=0xc3d6d7
  for(const s of [-1,1]){
    const u=x+18.6*s
    box(u,y-.41,z,.69,.71,34,orange)
    for(let j=-4;j<=4;j++){
      const v=z+j*3.84
      detail(u,y+.96,v,.52,.21,1.68,white)
      detail(u+s*.26,y+.16,v,.28,1.34,.77,dark)
      detail(u+s*.41,y+.17,v,.09,.73,.4,metal)
      if(!(j%2))light(u,y+1.24,v,.39,.073,.46,0x9aecff)
    }
    // Bolt the rescue rings and pressure bottles to the two equipment lockers.
    const p=x+s*12
    for(let j=-1;j<=1;j++){
      const q=p+j*1.01
      box(q,y+1.45,z+14.69,.98,2.69,.15,dark)
      round(q,y+1.25,z+14.54,.37,1.46,.37,0x8bafb1)
      detail(q,y+2.07,z+14.55,.23,.22,.18,orange)
      for(const h of [.89,1.63])detail(q,y+h,z+14.43,.45,.105,.17,metal)
    }
    for(let j=0;j<12;j++){
      const t=j*Math.PI/6
      detail(p+.59*Math.cos(t),y+1.52+.59*Math.sin(t),z+17.36,.29,.29,.22,j%3?orange:white)
    }
    box(p,y+3.11,z+16,4.26,.22,2.86,white)
    // The rails flank the actual well, not the player's path through it.
    detail(x+s*2.29,y+.025,z+9,.2,.043,4.02,orange)
    for(let j=0;j<7;j++)light(x+s*2.26,y+.056,z+7.25+.58*j,.14,.047,.25,0x69ecdc)
  }
  // Twin cylinder and valve stencil at the actual dive suit pickup.
  for(const s of [-1,1]){
    detail(x+s*.26,y+.047,32,.36,.022,1.18,white)
    detail(x+s*.26,y+.047,31.28,.19,.022,.18,orange)
    detail(x+s*.83,y+.047,32,.11,.022,1.94,orange)
  }
  for(let j=0;j<10;j++){
    detail(x-16.65+j*1.46,y+9.6,z+8,.22,1.07,.73,metal)
    detail(x-16.65+j*1.46,y+9.4,z+8,.72,.19,.91,white)
  }
  box(x-10,y+10.14,z+8,15.1,.19,1.12,orange)
  box(x-4,y+8.5,z+8,1.74,.85,1.35,dark)
  box(x-4,y+3.21,z+8,1.32,.59,.68,orange)
  for(let i=0;i<7;i++){
    const t=i*.63
    detail(x-4+.32*Math.sin(t),y+2.64+.32*Math.cos(t),z+8,.176,.2,.18,metal)
  }
  for(let i=0;i<4;i++)detail(x+15,y+2+i*1.42,z-11,.75,.32,.75,orange)
}

export function pressureShell({x,y,z,w},{box,light,detail}){
  const copper=0xa26941
  if(z===126){
    for(const s of [-1,1]){
      for(let j=0;j<6;j++){
        detail(x+s*14,y+.8+j*1.45,137.21,.95,1.22,.17,metal)
        light(x+s*14,y+.9+j*1.45,137.33,.42,.65,.11,0x5fe4df)
      }
    }
    return
  }
  for(const s of [-1,1]){
    const edge=z+s*25
    const gap=hatchWidth(x,y,s)
    box(x,y+8.88,edge+s*.23,w-.1,.33,.32,metal)
    if(!gap)box(x,y+.47,edge+s*.23,w-.1,.33,.32,metal)
    else for(const dir of [-1,1]){
      box(x+dir*(w+gap)/4,y+.47,edge+s*.23,(w-gap)/2-.1,.33,.32,metal)
      light(x+dir*(gap/2+.18),y+.92,edge+s*.44,.19,.69,.09,0x50dbdf)
    }
    for(const sign of [-1,1]){
      const u=x+sign*(w/2-.39)
      box(u,y+4.94,edge+s*.27,.68,9.82,.36,dark)
      for(let j=0;j<6;j++)detail(u,y+.47+j*1.55,edge+s*.492,.77,.138,.134,copper)
      for(let i=0;i<3;i++)detail(u-sign*1.46,y+8.15+i*.35,edge+s*.33,2.17,.19,.19,i===1?0xc6ad4f:metal)
    }
  }
}
