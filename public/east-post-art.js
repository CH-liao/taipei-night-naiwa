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
      // Keep the name beside the third-person silhouette when looking straight at the model.
      panel(x-side*2.52,y+.62,z+side*2.7,3.62,.82,label,-side*pi/2,'gold')
      for(const n of sides)light(u,y+1.19,z+n*3.92,.22,.05,1.57,c)
      // The aisle runs along Z. Spread sections along that visible axis,
      // with the bright edge toward the visitor instead of behind the body.
      const east=side>0,amber=0xffad42,red=0xff6546
      const part=(a,b,w,h,color,d=.58,f=1,draw=box)=>
        draw(x-side*f,base+b,z+a,d,h,w,color)
      const line=(a,b,w,h,color=c,f=1.42)=>part(a,b,w,h,color,.075,f,light)
      function ring(a,b,r,color,f=1.22,n=20){
        for(let j=0;j<n;j++){
          const angle=j*2*pi/n
          part(a+r*Math.cos(angle),b+r*Math.sin(angle),r*5/n,r*5/n,color,.25,f)
        }
      }
      if(i===0&&!second){
        for(let j=-2;j<=2;j++){
          const damaged=east&&Math.abs(j)<2,h=damaged?(j===0?.55:1.28):2.14-.19*Math.abs(j)
          part(j*1.41,1.09,1.27,2.18,steel,.23,.42)
          line(j*1.41,2.12,1.22,.11,cyan,.58)
          part(j*1.41,h/2,1.12,h,damaged?0x8a482d:0xb66029,.38,1)
          line(j*1.41,h-.09,1.02,.11,damaged?red:amber)
          if(damaged)for(let k=0;k<3;k++)part(j*1.41+(k-1)*.34,h+.08,.22,.16+(j+k+2)%3*.14,orange,.3,1)
        }
      }else if(i===0){
        for(const a of (east?[-1.53,1.53]:[-2.44,0,2.44])){
          const r=east?.96:.78+a*.09
          part(a,.52,.29,1.04,steel)
          if(east)part(a,1.33,2.36,2.04,steel,1,.52)
          ring(a,1.33,r,east?white:orange)
          line(a,1.33,east?.7:.19,east?.7:.19,cyan)
        }
        if(!east)line(0,1.33,6.83,.053,cyan)
      }else if(i===1&&!second){
        for(let j=-1;j<=1;j++){
          const a=j*2.5,h=east?1.85+.66*j:2.23
          for(const b of [.14,h])round(x-side,base+b,z+a,1.48,.24,1.48,steel)
          for(const n of sides){
            part(a+n*.61,h/2,.1,h,white)
            if(east)for(let k=0;k<5;k++)line(a+n*k*.097,h*(.26+k*(n>0?.15:.095)),.19,.18,n>0?cyan:amber)
          }
          if(!east){
            part(a,.49,.78,.61,0x39647d)
            if(!j)for(let k=0;k<4;k++)line(a,.85+k*.27,.51-k*.08,.14,cyan)
          }
        }
      }else if(i===1){
        // Two broadside strands with opposite depth and different light colours.
        for(const a of [-3.64,3.64])part(a,1.26,.22,2.52,steel)
        for(let j=-12;j<=12;j++){
          const a=j*.28,b=j*.46
          if(j%2===0)part(a,1.29,.061,.1+1.76*Math.abs(Math.cos(b)),steel,.1,.88)
          for(const n of sides){
            const marked=east&&n>0&&(j===0||Math.abs(j)===7),r=marked?.46:.215
            line(a,1.29+n*.88*Math.cos(b),r,r,marked?amber:n>0?cyan:white,1.4+n*.36*Math.sin(b))
          }
        }
      }else if(i===2){
        for(let j=-7;j<=7;j++){
          const a=j*.47,h=.42+.15*Math.abs(j)+(east?.19:.3)*Math.cos(j)
          part(a,h/2,.45,h,0x798368,.77,.49)
          const b=second?1.61+(east?.73:-.58)*Math.sin(j*.55):1.27+.13*Math.abs(j)
          if(!second&&!east&&j>0)continue
          line(a,b,.38,.14,!second&&!east&&j===0?red:second&&!east?amber:cyan)
          if(second&&j%3===0)part(a,b-.25,.39,.25,white,.51,1.08)
        }
        if(east&&!second)for(let j=0;j<6;j++)part(j*.74-1.74,.26+(j%2)*.2,.67,.52+(j%2)*.4,orange,.64,1.53)
        if(!east&&!second)for(const n of sides)for(let j=-2;j<=2;j++)line(j*.18,1.27+n*j*.18,.17,.17,red,1.62)
      }else if(!second){
        for(let j=0;j<(east?8:3);j++){
          const a=east?-3.08+1.08*j-.033*j*j:-2.27+2.27*j,h=east?2.3-.11*j:2.56-.67*j
          part(a,1.38,east?.29:1.88,h,steel,.89)
          for(const n of sides)line(a,1.38+n*(h/2-.08),east?.26:1.86,.12,east?amber:cyan,1.51)
        }
        if(!east)for(let j=-3;j<=3;j++)line(j,1.38,.82,.084,white,1.6)
      }else{
        const r=east?.96:1.23
        for(const a of (east?[-1.72,1.72]:[0])){
          ring(a,1.4,r,white,.98,28)
          line(a,1.4,.43,.43,east?amber:cyan)
          for(let j=0;j<9;j++)for(let k=1;k<=3;k++){
            const angle=j*2*pi/9+side*k*.16
            line(a+Math.cos(angle)*k*r*.26,1.4+Math.sin(angle)*k*r*.26,.26,.26,east?amber:cyan)
          }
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
