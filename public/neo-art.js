import {neoLabels} from './neo.js'
const aqua=0x64f0ff,amber=0xffbe59,cream=0xffedc7,metal=0x92afbc,ink=0x21333b
const sides=[-1,1]
export function drawNeo(a,kit){
  const {x,y,z,part}=a,{box,light,detail,quad,beam,round,board,moving,panel,bays}=kit
  if(part==='strip'||part==='step'){
    if(part==='strip')light(x,y-.035,z,.296,.088,a.length,aqua)
    else light(x,y+a.height/2,z,.296,a.height,.092,aqua)
  }else if(part==='railFoot'){
    light(x,y+a.height/2,z,.296,a.height,.166,amber)
    for(const s of sides)for(let i=0;i<3;i++)light(x,y+.18+i*.287,z+s*.366,.28,.116,.041,aqua)
  }else if(part==='railArch'){
    for(const s of sides){
      const u=x+s*9.9
      beam(u,y+.224,x+s*6.36,y+2.84,z,.32,metal)
      beam(u,y+.224,x+s*6.36,y+1.83,z,.12,metal)
      for(let k=1;k<=6;k++){
        const t=k/7
        light(u-s*t*3.54,y+.2+2.62*t,z,.28,.167,.387,k%3?aqua:amber)
      }
      const v=z+s*.302
      panel(x,y+2.16,v,12.36,1.195,neoLabels[s===1?0:1],s===1?0:Math.PI,'ink')
      board(x,y+.944,v+s*.016,9.24,7,s,.55)
      light(x,y+.21,z+s*.375,19.78,.09,.04,aqua)
      moving(x,y+.21,z+s*.412,1.5,.133,.042,cream,9,2.87,s*Math.PI/2+z/48)
      light(x+s*6.21,y+1.663,z,.102,2.42,.65,amber)
    }
  }else if(part==='film'){
    const ink=[0xff9164,0x75efdc,0xffcd60][a.variant]
    for(const s of sides){
      panel(x,y,z+s*.236,14.95,2.24,neoLabels[4+(a.variant+(s<0?1:0))%3],
        s===1?0:Math.PI,['red','blue','ink'][a.variant])
      light(x,y+s*1.22,z,15.2,.11,.487,ink)
      moving(x,y+s*1.22,z,.77,.115,.5,cream,7.1,3.8,s*1.58)
      light(x+s*6.8,y+1.692,z,.153,.696,.15,amber)
    }
    for(let i=-5;i<=5;i++)light(x+i*1.42,y+2.261,z,.266,.29,.26,i%2?ink:cream)
  }else if(part==='station'){
    for(const s of sides){
      const u=x+s*6.7
      light(u,y+6.6,z,.89,13.2,.31,aqua)
      light(u,y+13.56,z,.896,.874,.896,amber)
      for(let k=0;k<6;k++)box(u,y+1.9+k*1.75,z,.974,.142,.985,metal)
      const v=z+s*.23
      panel(x,12.29,v,12.16,1.36,neoLabels[2],s===1?0:Math.PI,'blue')
      board(x,10.93,v,11.63,0,s,.665)
      board(x,9.584,v,11.63,1,s,.665)
      light(x,11.526,v,12.38,.061,.06,amber)
      moving(x,8.87,v,1.02,.12,.049,aqua,5.62,3.76,s*Math.PI/2)
    }
  }else if(part==='garage'){
    quad(x,z,43,44,.007,0x45565d)
    for(const s of sides){
      const u=x+s*20.489
      const edge=z+s*22.016
      for(let n=-2;n<=2;n++){
        const v=z+n*8.23
        // Separate wall controls from the large upper ventilation grilles.
        bays.panel(n%2?57:58,u,3.59,v,0,s,8.22,6.86,0xffffff)
        bays.panel(57,u,11.72,v,0,s,8.22,8,0xd0e5e8)
        bays.panel(54,x+s*21.511,11.72,v,0,-s,8.22,8,0xffffff)
        light(x+s*8.2,15.108,v,12.8,.112,.342,cream)
        quad(x+s*7.21,v,.15,5.83,.023,0xf2d35e)
        for(let j=0;j<4;j++)quad(x+s*(8.1+j*.44),v,.24,4.9,.021,j%2?0xedb944:ink)
      }
      light(x+s*16,7.34,z,.094,.111,42,aqua)
      for(const height of [2.8,12.39])light(u,height,z,.094,.111,42,aqua)
      panel(x,15.48,edge,14.2,.92,neoLabels[3],s===1?0:Math.PI,'gold')
      for(const k of sides){
        const vx=x+k*18.25
        bays.panel(57,vx,8,edge,s,0,4.46,15.9,0xefefef)
        light(x+k*16.07,7.62,edge,.21,15,.19,aqua)
        for(let i=0;i<6;i++)detail(vx,1.08+i*.58,edge+s*.076,4.15,.26,.078,i%2?amber:ink)
        moving(x+k*11,15.5,edge+s*.075,.68,.19,.081,amber,3.46,2.36,k+s)
      }
      for(let k=0;k<3;k++){
        const u=x+s*(4.2+k*6.33)
        bays.panel(52,u,17.419,z,1,0,5.8,38,0xb6c9d7,0)
      }
    }
    quad(x,z,.12,43.9,.016,0xf7eece)
    for(const s of sides)for(const k of sides)quad(x+s*3.5,z+k*16,6.76,.17,.021,0xf1df91)
  }else if(part==='cooling'){
    for(const s of sides){
      for(let i=0;i<3;i++){
        const level=5.9+7.3*i
        bays.panel(57,x,level,z+s*3.217,s,0,6.32,7.3,0xbbcdda)
        bays.panel(57,x+s*3.217,level,z,0,-s,6.32,7.3,0xbbcdda)
      }
      for(const level of [3.12,9.61,16.6,23.4]){
        light(x,level,z+s*3.293,6.747,.196,.255,aqua)
        light(x+s*3.293,level,z,.255,.196,6.747,aqua)
        moving(x,level,z+s*3.446,.58,.241,.081,cream,2.96,2.61,level+s)
      }
    }
    round(x,25.823,z,5.98,.064,5.98,ink)
    for(let i=-6;i<=6;i++)detail(x+i*.41,25.87,z,.104,.051,5.49-.083*i*i,metal)
    for(let k=0;k<18;k++){
      const t=k*Math.PI/9
      light(x+3.153*Math.cos(t),25.88,z+3.153*Math.sin(t),.558,.135,.56,k%3?aqua:amber)
    }
  }else if(part==='lamp'){
    light(x,y+.64,z,.292,.18,.292,0xffd790)
    detail(x,y+.412,z,.289,.042,.289,0xe1d4bb)
  }else if(part==='lookout'){
    bays.glass(x,y-a.h*.5,z,a.w,a.h,a.d,0x77cdc6)
    for(let i=-3;i<=3;i++)box(x+2*i,y-.137,z,.125,.25,a.d,metal)
    for(const s of sides){
      light(x+s*(a.w/2-.08),y-.013,z,.151,.109,a.d,amber)
      light(x,y-.013,z+s*(a.d/2-.08),a.w,.109,.151,amber)
    }
  }else if(part==='pier'){
    const bank=a.west?1:-1
    // Slim solar fins sit on the existing beam. Leave the entire length
    // between the mooring posts clear for disembarking or summoning boats.
    for(const s of sides){
      light(x+bank*1.855,.036,z+s*2.69,.091,.06,5.32,aqua)
      box(x+s*.793,4.07,z,1.57,.139,8.98,ink)
      bays.panel(52,x+s*.793,4.15,z,1,0,1.49,8.83,0xffffff,0)
      light(x+s*1.53,4.02,z,.042,.092,8.94,0xffdf90)
    }
  }
}
