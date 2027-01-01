// Structural props use the same world-space dimensions for solid and rendered geometry.
export function fixtures({id,x,z,w,d},i,y,box,round){
  const steel=0x547286,navy=0x172736
  if(id==='mall'&&i===3){
    for(const s of [-1,1])for(const u of [12,30])for(const v of [-12,10]){
      const cx=x+s*u,cz=z+v
      box(cx,y+.34,cz,9,.68,3,0x9c8172)
      box(cx,y+.69,cz,8.72,.12,2.7,0x4d392d)
      for(const j of [-1,0,1]){
        box(cx+j*2.84,y+1.02,cz,2.73,.57,2.51,j?0x456c42:0x65914f)
        if(!j){
          round(cx,y+2.02,cz,.31,1.65,.31,0x705348)
          round(cx,y+3.33,cz,2.87,1.6,2.87,0x335e46)
          round(cx,y+4.12,cz,1.81,.89,1.81,0x55834c)
        }
      }
      box(cx,y+.29,cz+2.16,5,.58,.66,0xad7947)
    }
  }
  if(id==='atc')for(const side of [-1,1]){
    box(x+side*2.87,y+.47,z-1.74,2.13,.94,1.27,navy)
    box(x+side*2.87,y+1.34,z-1.99,1.82,.81,.18,steel)
  }
  if(id==='medical'&&!i)for(const side of [-1,1])for(let n=0;n<4;n++){
    const u=x+side*3.5,v=z+6+n*1.39
    box(u,y+.31,v,.78,.49,1.19,0x306f88)
    box(u+side*.34,y+.76,v,.116,.57,1.19,0x3b8594)
  }
  if(id==='power'&&y===-6)box(x,y+1.65,z-2.2,4.6,3.3,.94,navy)
  if(id==='prison'&&!i)for(let j=0;j<42;j++)box(x-50+j*.44,y+2,z,.12,4,.16,navy)
  if(id==='ruins'&&!i)for(let j=0;j<18;j++){
    const h=12+Math.sin(j)*5
    box(x+46,y+h*.5,z-36+j*4,.6,h,.6,steel)
    round(x+21+14*Math.cos(j*Math.PI/9),y+3,z+14*Math.sin(j*Math.PI/9),.26,6,.26,0x945b38)
  }
  if(id==='mall'&&i===2)for(let j=0;j<5;j++)for(let u=-8;u<=8;u++)
    box(x+u*1.15,y+.59,z-13+j*2,1,1.18,.6,0x8f324e)
  if(id==='home'&&i===1)for(const s of [-1,1])for(let j=-2;j<=2;j++){
    box(x+s*11,y+.36,z+10*j,4,.72,2,0xad644b)
    box(x+s*11,y+.95,z+10*j-.8,4,.86,.44,0xc98261)
  }
  for(const s of [-1,1]){
    if(id==='inn'&&i===1)for(let j=-2;j<=2;j++)round(x+s*11,y+.45,z+6*j,5,.9,5,0x945b38)
    if(id==='inn'&&i===2)for(let j=-2;j<=2;j++)box(x+s*11,y+.255,z+6*j,4,.51,3,0xf7e8ce)
    if(id==='aquarium')box(x+10*s,y+2.8,z,1,5.6,31,0x164779)
    if(id==='medical'&&(i===1||i===2)){
      for(let j=-2;j<=2;j++)box(x+s*6,y+.57,z+9*j,3.2,1.14,1.3,0xe1e3df)
    }
    if(id==='casino')for(let j=-2;j<=2;j++)round(x+s*11,y+.53,z+6*j,3,1.06,3,navy)
    if(id==='home'&&i===0)for(let j=-2;j<=2;j++){
      for(const l of [-1,1])box(x+s*11+l*2.45,y+2.18,z+10*j,.1,4.36,2,steel)
      box(x+s*11,y+2.18,z+10*j,4.8,4.36,.14,steel)
    }
    if(id==='ruins'&&!i)box(x-23+s*8,y+3,z+26,4,6,16,0x945b38)
    if(id==='prison'&&!i)for(const t of [-1,1])box(x+s*(w/2-4),y+5,z+t*(d/2-4),4,10,4,steel)
    if(id==='power'&&!i)round(x+s*12,y+2,z,3.7,4,3.7,0x8e4729)
    if((id==='ship'||id==='rig')&&!i)box(x+s*(w/2-10),y+12,z-14,1.5,24,1.5,0xffb653)
    if(id==='east'||id==='west'||id==='terminal'){
      for(let j=1;j<=4;j++)box(x+s*j*2.3,y+.65,z+2,.64,1.3,2,steel)
    }
  }
}
