import {arena,rampY,arenaLabels} from './arena.js'

const {PI,cos,sin}=Math
const {x:X,z:Z,pit,rim,gate,y:floor,deck}=arena
const cyan=0x6ceaf4,amber=0xffb75e,pearl=0xe8fffa,slate=0x1b3241,ink=0x193041
const sides=[-1,1]

// The shop coordinate is a metre south of the centre of its existing
// 10 x 9 m shell. Keep the serving counter and south doorway unchanged.
function campusStore({x,z,name},{box,detail,light,bays,panel}){
  const cream=0xe5d7b2,teal=0x23665e,bronze=0x543f32
  for(const side of [0,1,-1]){
    const nx=side,nz=side?0:-1,w=side?9:10
    const X=x+nx*5,Z=z-1+nz*4.5
    const part=(draw,u,y,out,width,h,d,c)=>draw(X+nz*u+nx*out,y,Z-nx*u+nz*out,
      side?d:width,h,side?width:d,c)
    // A green enamel fascia wraps the brick returns above the display
    // windows. The north sign is readable from the gate across the lawn.
    part(box,0,3.43,.065,w,.98,.066,teal)
    part(light,0,2.951,.098,w-.11,.052,.031,0xffce87)
    panel(X+nx*.117,3.43,Z+nz*.117,side?5.35:6.24,.863,name,side?side*PI/2:PI,'green')
    for(const k of sides){
      part(box,k*(w/2-.112),1.47,.051,.206,2.94,.04,bronze)
      part(light,k*(w/2-.112),2.48,.08,.058,.54,.027,cream)
    }
    if(side<0){
      // Keep the western service pipes and outdoor AC units in place.
      for(const y of [5.67,9,12.33]){
        bays.panel(45,X-.066,y,Z,0,1,3.72,1.94,0xffedce)
        part(light,0,y+.841,.088,3.43,.073,.022,0xffdc95)
        part(box,0,y-1.02,.11,3.83,.135,.126,cream)
      }
      continue
    }
    // Lit shelves at ground level are mounted on the solid rear wall;
    // they never introduce glass, a second entrance or a change of depth.
    if(!side){
      part(box,0,1.42,.049,9.65,2.76,.026,0x31534d)
      for(let i=-1;i<=1;i++){
        const u=i*3.12
        bays.panel(45,X-u,1.64,Z-.071,-1,0,2.96,2.11,0xffe1aa)
        part(light,u,2.642,.079,2.88,.056,.016,0xffedbf)
        part(box,u,.558,.077,3.04,.113,.046,cream)
        for(let j=0;j<6;j++){
          const h=.22+.078*((j+i+2)%3)
          part(detail,u+(j-2.5)*.421,.63+h/2,.082,.34,h,.016,[teal,amber,0xdb7753][j%3])
        }
      }
    }
    for(let i=0;i<2;i++)bays.panel(56,X+nx*.063,6.5+i*5,Z+nz*.063,nz,-nx,w,4.993,0xfff9ed)
    for(let i=0;i<4;i++){
      const y=5.25+2.5*i,step=w/5
      part(box,0,y-1.16,.093,w,.154,.119,cream)
      for(let k=-2;k<=2;k++){
        if((i+k+side+3)%3===0)continue
        const u=k*step
        part(light,u,y+.676,.077,step*.54,.088,.019,(i+k)%2?0xffd28e:0xe6ebe2)
        if((i+k+side+3)%3===1){
          part(light,u,y+.16,.078,step*.542,.824,.018,0xdca868)
          part(detail,u,y+.16,.097,.061,.835,.023,bronze)
          part(detail,u,y+.16,.096,step*.56,.059,.024,bronze)
        }
      }
    }
    for(let j=0;j<=5;j++)part(box,(w-.14)*(j/5-.5),8.91,.087,.138,9.97,.093,0xc49472)
    part(box,0,13.83,.114,w,.32,.18,teal)
    part(light,0,13.68,.199,w-.2,.054,.018,0xf1cd89)
  }
}

// Geometry is emitted into the existing unit-cube, paving, glass, glow
// and lettering batches. Each feature is an independent streaming unit.
export function drawArena(a,{box,quad,detail,light,round,moving,bays,panel}){
  const {x,z,s,part}=a
  const tint=s>0?amber:cyan
  if(part==='shop'){
    if(a.shop.id==='gongguan')campusStore(a.shop,{box,detail,light,bays,panel})
    panel(x,3.52,z+4.33,10,1.24,a.shop.name,0,a.shop.type==='arms'?'gold':'green')
    for(const k of sides)light(x+4.88*k,3.52,z+4.34,.07,1.12,.055,pearl)
    return
  }
  if(part==='rail'){
    const {w,d,h}=a.rail
    bays.glass(x,deck+h/2,z,w,h,d,0x87d9e6)
    light(x,deck+h-.04,z,w+.017,.08,d+.017,cyan)
    box(x,deck+.09,z,w+.022,.18,d+.022,slate)
    const along=w>d,n=Math.ceil(Math.max(w,d)/3.4)
    for(let i=0;i<=n;i++){
      const t=i/n-.5
      detail(x+(along?t*(w-.085):0),deck+.56,z+(along?0:t*(d-.085)),.085,.8,.085,0x426778)
    }
    return
  }
  if(part==='floor'){
    quad(x,z,pit*2,arena.end*2,floor+.006,0x263c49)
    for(let i=-4;i<=4;i++){
      quad(x+i*4,z,.043,38,floor+.011,0x55747e)
      quad(x,z+i*4,pit*2,.043,floor+.012,0x55747e)
    }
    // Broken concentric rings, marked with golden five-metre divisions.
    for(let i=0;i<72;i++){
      const angle=i*PI/36,dx=cos(angle),dz=sin(angle)
      const r=i%6===0?8.65:8.42
      light(x+r*dx,floor+.026,z+r*dz,.183,.033,.183,i%6===0?amber:cyan)
      if(i%3===0)light(x+4.65*dx,floor+.022,z+4.65*dz,.28,.027,.28,pearl)
    }
    for(const k of sides){
      light(x,floor+.034,z+k*17.54,34,.037,.124,k>0?amber:cyan)
      light(x+k*16.95,floor+.032,z,.124,.036,35,k>0?amber:cyan)
    }
    return
  }
  if(part==='ramp'){
    const road=(u)=>rampY(u-X)+.008
    for(let j=pit;j<rim;j++){
      const u=X+s*(j+.5)
      quad(u,z,1,gate*2,road,j%4===0?0x394d55:0x394854)
      quad(u,z,1,.118,u=>road(u)+.009,0xe1ebcb)
      for(const k of sides){
        quad(u,z+k*(gate-.73),1,.33,u=>road(u)+.011,tint)
        if(j%2===0)quad(u,z+k*(gate-1.24),.67,.31,u=>road(u)+.01,0xd5d7c6)
        if(j%3===0)light(u,road(u)+.054,z+k*(gate-.54),.28,.09,.26,tint)
      }
    }
    for(const k of sides){
      light(x+s*.24,1.062,z+k*10.24,16.52,.049,.31,tint)
      light(X+s*pit,.54,z+k*20,.09,.104,20,tint)
      for(let j=1;j<=4;j++){
        const u=X+s*(pit+j*3.42)
        box(u,.25,z+k*10.001,.18,1.34,.074,ink)
        light(u,.54,z+k*9.951,.114,.63,.022,pearl)
      }
    }
    return
  }
  if(part==='cover'){
    const {k,h}=a
    for(const n of sides){
      bays.panel(57,x,floor+h/2,z+n*1.16,n,0,4.98,h-.035,0xb4c5c8)
      light(x,floor+h-.13,z+n*1.175,4.75,.082,.043,tint)
      box(x+n*2.43,floor+h/2,z,.18,h+.023,2.35,ink)
      for(let j=-1;j<=1;j++)detail(x+n*2.535,floor+.41,z+j*.45,.041,.44,.23,tint)
    }
    light(x+s*2,floor+1.15,z+k*1.9,.95,.038,1.41,tint)
    return
  }
  if(part==='gate'){
    const yaw=s*PI/2
    panel(x+s*.73,9.67,z,19.45,2.28,arenaLabels[0],yaw,'ink')
    panel(x-s*.73,9.67,z,10.6,2.21,arenaLabels[s>0?1:2],-yaw,s>0?'gold':'blue')
    light(x,10.95,z,1.46,.14,24.62,tint)
    for(const k of sides){
      light(x+s*.77,4.6,z+11.45*k,.088,7.21,.32,tint)
      for(let j=0;j<4;j++)box(x,1.06+j*.38,z+11.45*k,1.6,.14,1.73,ink)
      light(x,8.41,z+6*k,.34,.075,9,pearl)
    }
    return
  }
  if(part==='gallery'){
    for(let i=0;i<a.stepCount;i+=2){
      const u=X+s*((i+1)*a.tread-a.run/2),v=floor+(i+1)*a.rise
      for(const k of sides)light(u,v+1.09,z+k*2.42,a.tread*2,.052,.174,tint)
      light(u-s*a.tread*.96,v+.008,z,.052,.025,4.23,tint)
    }
    const h=floor+1.39
    const dx=X-s*19.55
    panel(dx,h,Z-s*13.61,1.18,.54,arenaLabels[3],s>0?PI:0,'blue')
    for(const k of sides){
      const u=X+k*19.55
      for(const dz of [13,27]){
        light(u-k*.61,1.2,Z-s*dz,.07,6.82,.18,k>0?amber:cyan)
      }
      light(u,deck-.48,Z-s*14,1.24,.082,10.6,pearl)
    }
    box(X,deck-.32,Z-s*23.96,34,.151,.092,slate)
    moving(X,deck-.26,Z-s*23.88,2.64,.112,.06,tint,14,7.6,s)
    return
  }
  if(part==='marquee'){
    for(const k of sides){
      const yaw=k>0?0:PI
      panel(x,10.97,z+k*.59,24.7,3.4,arenaLabels[0],yaw,'ink')
      light(x,9.15,z+k*.55,25,.094,.11,tint)
      moving(x,12.84,z+k*.55,4.66,.14,.15,tint,10,4.2,s+k)
      light(x+11*k,4.71,z+s*.59,.19,8.96,.08,tint)
    }
    return
  }
  if(part==='score'){
    round(x,floor+.31,z,3.16,.38,3.16,ink)
    for(let j=0;j<4;j++){
      const yaw=j*PI/2,u=sin(yaw),v=cos(yaw)
      panel(x+u*2.08,floor+9.91,z+v*2.08,3.88,1.94,arenaLabels[4],yaw,'ink')
      light(x+u*.919,floor+4.73,z+v*.919,.23,7.77,.23,j%2?cyan:amber)
    }
    for(let j=0;j<3;j++)for(let i=0;i<24;i++){
      const t=i*PI/12,r=2.68+j*.37
      light(x+cos(t)*r,floor+11.38+j*.41,z+sin(t)*r,.208,.088,.208,j===1?pearl:i<12?amber:cyan)
    }
    return
  }
  if(part==='service'){
    for(const k of sides){
      const u=x+22*k
      panel(u,10.24,z+16.58,22.83,2.11,arenaLabels[5],0,'gold')
      for(const a of sides){
        light(u+a*11,4.18,z+16.59,.19,8.13,.12,amber)
        light(u+a*7,8.44,z-2,.29,.12,35,pearl)
        quad(u+a*8,z-2,.145,47,.026,0xffbe66)
      }
      for(let j=0;j<9;j++){
        quad(u,z-17+j*4,14.95,.097,.012,0x98a5ae)
        for(const t of sides)quad(u+t*6,z-17+j*4,1.72,.42,.023,0xfab966)
      }
      for(let j=0;j<4;j++)bays.panel(j%2?58:57,x+32.415*k,1.7,z-15+j*8.7,0,k,8.64,3.32,0xf4eacb)
    }
    quad(x,z,19,44,.008,0x394f5b)
    for(let i=0;i<6;i++)quad(x,z+i*2,6.3,.58,.018,0xc8e6de)
    for(const k of sides)light(x+6*k,.035,z,.13,.062,44,cyan)
  }
}
