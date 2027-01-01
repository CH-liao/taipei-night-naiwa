// Decorations are emitted into the normal sector's near/far and lamp batches.
export function postArt({part,x,y,z,w,d,h,label,i,side},{box,detail,light,round,panel,beam,arc}){
  const black=0x182934,steel=0x435864,orange=0xf8ae41,white=0xd6dcd2,cyan=0x77e1ee
  const sides=[-1,1],pi=Math.PI
  switch(part){
    case 'wall':
      box(x,7.48,z,w+.44,.24,d+.44,black)
      for(const u of [-.36,0,.36]){
        const a=x+w*u,b=z+d*u
        box(a,3.6,b,w>d?1:w+1,7.3,w>d?d+1:1,steel)
        light(a,7.71,b,.3,.21,.3,orange)
        detail(a,8.16,b,.1,1.34,.1,black)
      }
      for(const v of [7.96,8.42])detail(x,v,z,w>d?w:.06,.052,w>d?.06:d,steel)
      break
    case 'tower':
      box(x,20.7,z,11,.42,11,white)
      for(const s of sides){
        for(const n of [-3,0,3]){
          box(x+n,18.3,z+5.01*s,2.7,2.1,.1,0x5da4ad)
          box(x+5.01*s,18.3,z+n,.1,2.1,2.7,0x5da4ad)
        }
        light(x+5*s,21.1,z,.35,.36,.35,0xff5432)
      }
      round(x,23,z,.26,6,.26,steel)
      light(x,26,z,.33,.48,.33,orange)
      break
    case 'gate':
      panel(x-3.09,8.77,z,21,2,label,-pi/2,'gold')
      for(const s of sides){
        box(x+10,2.35,z+s*14,.24,1.48,5.5,0x397287)
        light(x-3.2,7.3,z+s*9,.5,.46,.6,0xfb5a30)
        for(let j=-3;j<=3;j++)detail(x-3.04,1.74+j*.44,z+s*13,.12,.19,5.96,j%2?black:orange)
        for(let j=0;j<7;j++)light(x+2+j*3,.09,z+s*6,.53,.08,.14,orange)
      }
      break
    case 'command':
      for(const s of sides){
        for(let k=4;k<h-1;k+=3.6){
          box(x,k,z+s*19.09,56,2,.21,black)
          box(x+s*29.09,k,z,.21,2,36,black)
          for(let j=-25;j<27;j+=4)detail(x+j,k,z+s*19.21,3.4,1.67,.08,(j+k)%3>1?0x80a8aa:0x396079)
        }
        box(x+s*27,h/2,z+19.39,2,h,.9,white)
        round(x+s*14,h+1.1,z,4,2,4,steel)
      }
      box(x,3,z+19.3,14,6,.81,steel)
      box(x,6,z+20.2,18,.45,3.9,black)
      panel(x,7.6,z+19.65,19,2.6,label)
      light(x,5.7,z+22,13,.09,.07,cyan)
      round(x,h+3,z,1,6,1,black)
      box(x,h+6,z,13,3,.9,white)
      for(let k=-6;k<=6;k++)detail(x+k,h+6,z+.5,.07,3,.1,steel)
      light(x,h+7.8,z,.4,.26,.4,0xff5454)
      break
    case 'hangar':
      panel(x+25.59,16.75,z,16,1.98,label,pi/2,'gold')
      for(let k=-24;k<=24;k+=6){
        box(x,17.26,z+k,51,.53,.21,steel)
        light(x,15.85,z+k,28,.18,.23,0xe9ffe1)
      }
      for(const s of sides){
        box(x+24,7.8,z+s*26.4,1.2,15.9,1.2,orange)
        for(let k=-20;k<=20;k+=5)detail(x+k,8,z+s*26.24,.39,16,.49,steel)
      }
      break
    case 'pad':
      round(x,.03,z,32,.06,32,0x334647)
      for(const s of sides)box(x+s*3,.074,z,1.6,.024,11,white)
      box(x,.074,z,6,.024,1.5,white)
      for(let j=0;j<24;j++)light(x+14*Math.sin(j*pi/12),.13,z+14*Math.cos(j*pi/12),.27,.15,.27,orange)
      break
    case 'garage':
      for(let k=-7;k<=7;k+=2)box(x+k,8.81,z,.16,.27,19,black)
      panel(x,8.6,z+9.61,10,1.4,label,0,'green')
      light(x,7.72,z+6,10,.19,.21,white)
      break
    case 'portal':
      for(const s of sides){
        box(x+s*7.5,2.3,z,1,5,1,black)
        for(let j=0;j<8;j++)light(x+s*7,.68,z-4*j,.28,.17,1.62,orange)
      }
      box(x,5,z,16,1.82,1,black)
      panel(x,5,z+.53,14,1.54,label,0,'gold')
      break
    case 'vault':{
      const c=[orange,cyan,0xe58e70,0x9affa0][i]
      panel(x,y+3.95,z+.62,11,1.33,label,0,'gold')
      // From the ramp the four door heads are out of sight. Repeat the
      // labels on the central partition in the same order as the rooms.
      const u=1670+(i-1.5)*4.55,dir=i<2?-1:1
      box(u,y+2.48,z+.55,4.5,2.26,.1,black)
      panel(u,y+2.76,z+.62,4.25,1.03,label,0,'gold')
      light(u,y+1.91,z+.64,2.38,.11,.08,c)
      for(const s of sides)for(let j=0;j<5;j++)
        light(u+dir*(1.34-.11*j),y+1.91+s*.081*j,z+.64,.18,.13,.08,c)
      for(const s of sides){
        light(x+s*5.1,y+1.8,z+.52,.14,3.6,.16,c)
        for(let j=0;j<7;j++){
          light(x+s*12,-1.21,z-j*8,14,.09,.48,white)
          light(x+s*21,-5.81,z-j*8,.11,.09,6.5,c)
        }
      }
      // Floor guides run beside the central vehicle lane, with branches to each rack.
      for(const s of sides){
        const u=x+s*8.6,b=x+s*12
        box(u,y+.011,-741,.18,.018,48,steel)
        for(let j=0;j<12;j++){
          detail(u+s*.54,y+.015,-719-j*4,j%3===0?.99:.52,.021,.14,c)
          if(j===4||j===8)for(let k=0;k<5;k++)
            light(u+s*(1.19+k*.75),y+.016,j===4?-736:-753,.54,.021,.16,c)
        }
        // Wall silhouettes: plate stack, helix, convoy route, turbine gauge.
        box(b,y+2.44,-769.4,14.8,4.56,.12,black)
        for(let j=-5;j<=5;j++){
          const a=b+j*1.18,h=y+2.38
          if(i===0){
            const r=1.5-.14*Math.abs(j)
            box(a,h,-769.18,.94,r*2,.29,steel)
            light(a,h+r-.24,-769,.74,.14,.06,c)
          }else if(i===1){
            const r=Math.sin(j*.72)
            detail(a,h,-769.18,.09,.1+Math.abs(r)*2.76,.22,steel)
            for(const n of sides)light(a,h+n*1.38*r,-769,.53,.32,.13,n<0?white:c)
          }else if(i===2){
            const r=Math.sin(j*.7+s)
            box(a,h-1,-769.18,.86,1+.69*r,.25,steel)
            light(a,h+.63*r,-769,.95,.17,.09,c)
            if(j%3===0)light(a,h+.63*r+.53,-769,.22,1.2,.09,white)
          }else{
            const r=1.8+1.51*Math.cos(j*.58)
            box(a,h,-769.16,.76,3.6,.32,steel)
            light(a,h-1.68+r/2,-768.97,.38,r,.06,c)
          }
        }
      }
      for(const k of [-15,0,15])light(x+k,-1.24,z+15,10,.12,.55,c)
      break
    }
    case 'console':{
      const c=[orange,cyan,0xe58e70,0x9affa0][i]
      box(x,y+.47,z,8,.94,2.4,black)
      box(x,y+2.62,z-1.05,8,3.86,.3,steel)
      box(x,y+2.3,z-.85,7.65,2.58,.12,black)
      panel(x,y+4,z+.03,6.7,.94,label,0,'gold')
      for(const s of sides){
        box(x+s*3.73,y+2.58,z,.52,3.76,2.4,steel)
        light(x+s*3.73,y+2.32,z+1.22,.14,2.48,.04,c)
        for(let j=0;j<7;j++)detail(x+s*(.42+.42*j),y+.56,z+1.22,.3,.13,.04,j%2?steel:c)
      }
      for(let j=1;j<=8;j++)light(x,y+.027,z+1.5+j*5.8,.2,.032,1.1,c)
      if(i===0){
        for(const s of sides)for(let j=0;j<3;j++)box(x+s*(1.31+.14*j),y+1.41+j*.67,z,.61,.56,.82,steel)
        box(x,y+2.17,z,1.8,2.22,.62,steel)
      }else if(i===1){
        for(const h of [1,3.34])round(x,y+h,z,2.2,.16,2.2,steel)
        for(let j=0;j<16;j++){
          const a=j*.44
          for(const s of sides)box(x+s*.78*Math.cos(a),y+1.18+j*.13,z+s*.67*Math.sin(a),.18,.115,.16,cyan)
        }
      }else if(i===2){
        for(let j=-5;j<=5;j++){
          const h=.6+Math.cos(j*1.7)*.34
          box(x+j*.59,y+1.18+h/2,z-.44,.54,h,.46,0x787858)
        }
        for(let j=-3;j<=3;j++)detail(x+j*.82,y+2.4,z-.71,.025,2.22,.05,steel)
      }else{
        for(let j=0;j<32;j++){
          const a=j*pi/16
          box(x+1.21*Math.sin(a),y+2.24+1.21*Math.cos(a),z,.24,.24,.86,steel)
        }
        for(const s of sides)for(let j=0;j<6;j++)box(x+s*(1.8+.27*j),y+2.17,z,.17,1.5,.75,steel)
      }
      break
    }
    case 'rack':{
      const c=[orange,cyan,0xe58e70,0x9affa0][i],u=x-side*2.35
      const base=y+1.18,second=z===-753
      panel(x-side*2.52,y+.62,z,4.62,.87,label,-side*pi/2,'gold')
      for(const n of sides)light(u,y+1.19,z+n*3.92,.22,.05,1.57,c)
      // Replace the repeated central prop inside each existing plinth.
      if(i===0){
        box(x,base+.12,z,4.3,.24,1.52,black)
        for(let j=-2;j<=2;j++){
          const a=x+.82*j
          if(second){
            round(a,base+.48,z,.56,.52,.56,steel)
            round(a,base+.78,z,.41,.1,.41,j%2?cyan:white)
          }else{
            box(a,base+.61,z,.31,.79,1.23,steel)
            light(a,base+1.04,z,.32,.07,1.18,c)
          }
        }
      }else if(i===1){
        for(let j=-1;j<=1;j++){
          const a=x+j*1.38
          round(a,base+.32,z,1.12,.64,1.12,steel)
          round(a,base+.68,z,.92,.08,.92,cyan)
          for(let k=0;k<7;k++){
            const b=k*.93
            detail(a+.28*Math.cos(b),base+.88+k*.18,z+.28*Math.sin(b),.32,.17,.25,second?white:0x517ec1)
          }
        }
      }else if(i===2){
        box(x,base+.12,z,4.35,.24,1.65,0x5f7057)
        for(let j=-4;j<=4;j++){
          const a=x+j*.46
          light(a,base+.27,z+.43*Math.sin(j*.77),.32,.055,.18,c)
          if(j%2===0)box(a,base+.37,z+(second?-.56:.56),.38,.23,.24,black)
        }
      }else{
        for(let j=-5;j<=5;j++){
          const a=x+j*.39
          box(a,base+.75,z,.31,1.47,second?.46:1.21,j%2?steel:black)
          light(a,base+1.53,z,.27,.12,.71,c)
        }
        for(const n of sides)box(x,base+.38,z+n*.76,4.42,.17,.17,orange)
      }
      for(let j=-4;j<=4;j+=2){
        if(!j)continue
        // Alternate cutaways with the existing reference display on each plinth.
        if(Math.abs(j)===2){
          const h=y+1.15,b=z+j
          if(i===0){
            for(const k of [-1,0,1]){
              round(x+k*.84,h+.88,b,.48,1.76,.48,steel)
              round(x+k*.84,h+1.8,b,.47,.19,.47,orange)
              round(x+k*.84,h+2.06,b,.28,.34,.28,black)
            }
          }else if(i===1){
            for(const s of sides)box(x+s*1.45,h+1.17,b,.24,2.34,.9,steel)
            for(let k=-3;k<=3;k++){
              const a=k*1.1
              light(x+.61*Math.sin(a),h+1.15+k*.26,b+.38*Math.cos(a),.31,.19,.3,cyan)
              detail(x,h+1.15+k*.26,b,2.6,.04,.06,white)
            }
          }else if(i===2){
            box(x,h+.62,b,2.9,.36,1.15,0x848159)
            for(const s of sides)for(const k of [-1,0,1])box(x+k*1.25,h+.95,b+s*.39,.18,.64,.18,black)
            box(x,h+1.33,b,3.02,.14,1.29,0x77886b)
            box(x-.42,h+1.44,b,.93,.09,.76,white)
          }else{
            for(let k=-5;k<=5;k++){
              round(x,h+1.17+k*.19,b,k%2?1.45:1.67,.15,1.45,k%2?steel:orange)
            }
            for(const s of sides)light(x+s*1.19,h+1.16,b,.19,2.29,.19,cyan)
          }
          continue
        }
        if(i===0){
          box(x,y+1.82,z+j,3.7,.47,1,steel)
          detail(x,y+2.13,z+j,3.2,.21,.22,black)
          detail(x+1,y+2.26,z+j,.36,.26,.29,orange)
        }else if(i===1){
          round(x,y+2.2,z+j,1.38,2,1.38,0x277385)
          for(const k of [1.3,3.21])round(x,y+k,z+j,1.6,.2,1.6,cyan)
        }else if(i===2){
          box(x,y+1.55,z+j,2.8,.5,1.38,0x58643a)
          box(x,y+2,z+j,1.3,.62,1.15,0x83966c)
          box(x+1.12,y+2,z+j,2,.15,.18,black)
        }else{
          box(x,y+2.1,z+j,3,1.7,1.1,steel)
          light(x,y+2.24,z+j+.58,2.42,.91,.08,0x56b69c)
        }
      }
      break
    }
    case 'supply':
      for(let k=-5;k<=5;k+=2)detail(x+k,1.75,z+2.55,.12,3.5,.1,black)
      break
    case 'yard':
      for(const s of sides){
        box(x+s*28,9,z,1.4,18,1.6,orange)
        box(x+s*28,1,z,2.7,2,6,steel)
        light(x+s*28,20,z,.31,.5,.31,0xff7335)
        for(let k=-27;k<=27;k+=6)beam(x+k,17,x+k+3,19,z+s*.77,.25,orange)
      }
      for(const k of [17,19])box(x,k,z,60,.54,2.4,orange)
      box(x-9,16,z,5,2,3,steel)
      for(const u of [-12,-6])box(x+u,12,z,.075,7,.075,black)
      box(x-9,8.5,z,8,.64,2,orange)
      for(let j=-27;j<=27;j+=6)for(const s of sides)detail(x+j,.062,z+6*s,3,.02,.16,white)
      break
    case 'grove':
      for(let k=0;k<6;k++){
        const a=x+Math.cos(k*4)*4,b=z+Math.sin(k*4)*4
        round(a,y+1.7,b,.43,3.4,.43,0x604935)
        round(a,y+4+k%3,b,3.3,3.65,3.3,k%2?0x316249:0x4e7a47)
      }
      break
  }
}
