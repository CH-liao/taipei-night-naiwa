// Static geometry goes into the containing sector. No additional point lights.
export function trailArt({part,x,y,z,label,side,pool,yaw,turn},kit){
  const {box,detail,arc,round,light,panel,beam}=kit
  const wood=0x82422b,iron=0x223448,cream=0xffedc2,amber=0xffac39,red=0xd04c39,teal=0x12bcba
  const sides=[-1,1],pi=Math.PI
  if(part==='way'){
    const hot=z<0,tone=hot?amber:teal,at=z+3.5
    // Cross the benches only through their existing opening. Keep the road clear.
    for(let j=0;j<Math.abs(pool-x)-11;j++){
      const u=x+j*side
      box(u,y+.031,at,.965,.06,2.25,hot?(j%2?0xb29d84:0xbfac97):(j%2?0xe7d5b1:0xe8ecdb))
      for(const s of sides)light(u,y+.066,at+s,.76,.018,.062,tone)
      if(j%3===1)for(const s of sides)arc(u,y+.072,at+s*.23,.65,.02,.105,hot?wood:0x00899a,s*side*.7)
    }
    box(x,y+2.88,z,1.62,.28,2.16,hot?wood:teal)
    for(const s of sides){
      round(x,y+2.26,z+s*.91,.31,.84,.31,tone)
      panel(x,y+1.83,z+s*.84,3.9,.85,label,s<0?pi:0,'gold')
      box(x,y+1.83,z+s*.79,4,.97,.07,iron)
    }
    for(const d of sides){
      const v=at+d*1.46
      box(x,y+2,v,.25,4,.25,hot?wood:iron)
      for(let i=0;i<3;i++)detail(x,y+.16+i*.16,v,.29,.062,.29,tone)
      light(x-side*.21,y+3.31,v,.46,.74,.42,tone)
    }
    box(x,y+4.12,at,1.25,.33,4.6,hot?iron:teal)
    box(x,y+4.35,at,.69,.17,4.16,hot?wood:cream)
    panel(x-side*.66,y+3.58,at,3.65,.71,label,-side*pi/2,'green')
    for(let j=-3;j<=3;j++)box(x,y+3.45,at+j*.42,.12,1,.4,hot?j%2?0x963233:0x682737:j%2?cream:teal)
    return
  }
  if(part==='checkpoint'){
    const north=z===-1008
    // The signs sit on the reverse and inside of the existing guarded gate.
    panel(x-10.88,8.65,z,18,1.65,label,pi/2,'gold')
    for(const s of sides){
      const a=z+s*14
      box(x,3.84,a,8,.32,6.72,iron)
      box(x,2.35,a-s*3.04,6.73,1.52,.1,0x316572)
      for(let i=-3;i<=3;i++)detail(x+i,2.35,a-s*3.12,.086,1.55,.16,iron)
      for(const k of [-1,1])box(x,2.35+k*.8,a-s*3.08,7,.13,.2,cream)
      light(x,3.6,a-s*3.2,5.9,.12,.12,amber)
      box(x-3,4.58,a,.16,1.36,.16,iron)
      box(x-3.3,5.1,a,1,.36,.41,cream)
      light(x-3.82,5.09,a,.08,.19,.27,red)
      for(let j=0;j<8;j++)arc(x-23+j*1.6,.068,z+s*5.6,.66,.033,3.7,amber,.32*s)
      panel(x-3.56,1.13,a,5.6,.94,label,-pi/2,'gold')
    }
    for(let i=0;i<2;i++){
      const u=north?1540:1670,v=north?-1008:-624
      const a=i===0?x+8:u-4
      for(const s of sides)arc(a,.069,v+s*.58,1.78,.036,.33,cream,s*.72)
    }
    // Dashes follow the actual garage approach and bunker ramp, never the runway.
    for(let j=0;j<17;j++){
      const u=north?1545:1533+j*8,v=north?-993+j*7.4:-629
      box(u,.071,v,north?.2:4,.032,north?4:.2,amber)
    }
    return
  }
  if(part==='cover'){
    const wide=!turn
    for(const s of sides){
      box(x+(wide?s*1.85:0),y+.73,z+(wide?0:s*1.85),wide?.15:2.18,1.5,wide?2.18:.15,iron)
      detail(x,y+1.2,z+s*(wide?1.06:2.51),wide?4.8:1.98,.13,.04,amber)
    }
    for(let j=-2;j<=2;j++)detail(x+(wide?j:0),y+1.48,z+(wide?0:j),wide?.95:2,.066,wide?2:.95,0x92937b)
    return
  }
  if(part==='route'){
    box(x,y+3,z,yaw===pi?7:.31,1.33,yaw===pi?.31:7,iron)
    panel(x+.18*Math.sin(yaw),y+3,z+.18*Math.cos(yaw),6.93,1.2,label,yaw,'gold')
    return
  }
  if(part==='festival'){
    for(let i=0;i<4;i++)box(x,y+1+i,z,.42,.4,.42,i%2?red:cream)
    const s=z<256?1:-1
    for(let j=0;j<8;j++){
      const u=x+j*1.72
      box(u,y+4.94,z,1.74,.14,3.6,[red,amber,teal,cream][j%4])
      light(u,y+4.25,z+s*1.55,.46,.63,.46,amber)
      detail(u,y+4.67,z+s*1.55,.064,.36,.064,iron)
    }
    box(x+12,2.44,z,.32,4.88,.32,wood)
    panel(x+6,y+4.44,z+s*1.87,8,1.08,label,s>0?0:pi,'red')
    return
  }
  if(part==='tea'||part==='flower'){
    const tea=part==='tea',c=tea?0x45967d:0xc44862
    for(const s of sides)box(x+1.88*s,y+2,z,.16,2,.16,wood)
    for(let i=-4;i<=4;i++){
      box(x+i*.48,y+3.09,z,.48,.21,2.44,i%2?cream:c)
      if(Math.abs(i)<2)continue
      const u=x+.37*i
      round(u,y+1.22,z,.32,.43,.32,tea?0x3a524c:0xc99261)
      if(tea){
        round(u,y+1.46,z,.35,.08,.35,amber)
        detail(u,y+1.24,z+.16,.16,.19,.024,cream)
      }else for(let k=-1;k<=1;k++){
        detail(u+.11*k,y+1.54,z,.025,.41,.035,0x458c45)
        round(u+.11*k,y+1.81-.11*Math.abs(k),z,.19,.2,.21,[amber,cream,red][k+1])
      }
    }
    panel(x,y+2.64,z+1.23,4.54,.83,label,0,'red')
    return
  }
  if(part==='wind'){
    for(let j=0;j<7;j++)box(x,y+.42+j,z,.46,.65,.46,j%2?cream:red)
    if(side<0){
      for(let j=0;j<32;j++){
        const a=j*pi/16,b=(j+1)*pi/16
        beam(x+3.5+2.2*Math.sin(a),y+4+2.2*Math.cos(a),x+3.5+2.2*Math.sin(b),y+4+2.2*Math.cos(b),z,.22,j%4===0?cream:amber)
      }
      for(const s of sides)for(const offset of [-2.19,2.19])box(x+3.5+s*2.85,y+4+offset,z,1.3,.18,.18,iron)
    }
    return
  }
  if(part==='stud'){round(x,y+.01,z,.67,.16,.67,iron);return}
  if(part==='vent'){
    round(x,y+.52,z,2.47,.23,2.23,0x548784)
    round(x,y+.64,z,2.12,.07,1.92,0x70c5bc)
    for(let j=0;j<13;j++){
      const a=j*2*pi/13
      round(x+1.08*Math.cos(a),y+.29,z+.96*Math.sin(a),.65,.8+.21*Math.sin(j*4),.63,j%2?0x706862:0x827e6f)
    }
    round(x,y+.89,z,.62,.46,.62,0x9e563a)
    light(x,y+1.13,z,.39,.044,.39,amber)
    return
  }
  const valley=part==='valley',wing=part==='glide'
  if(valley)box(x,y+1,z,2,2,1.6,iron)
  box(x,y+1.62,z,.27,1.14,.24,iron)
  box(x,y+2.65,z,4.56,.92,.2,iron)
  for(const s of sides)panel(x,y+2.65,z+s*.11,4.5,.88,label,s===1?0:pi,wing?'gold':'blue')
  if(wing||valley){
    round(x,y+3.4,z,.17,6.8,.17,iron)
    for(let j=0;j<6;j++)box(x+.26+j*.46,y+6.62-j*.097,z,.47,.75-j*.08,.7-j*.08,j%2?cream:red)
  }else{
    for(let j=0;j<4;j++)round(x,y+3.2+.22*j,z,1.43-.25*j,.22,1.43-.25*j,j%2?teal:iron)
    light(x,y+4.23,z,.38,.66,.38,cream)
    for(let i=0;i<10;i++)detail(x-.45+i*.1,y+1.14,z,.058,.04,.67,i%2?teal:cream)
  }
}
