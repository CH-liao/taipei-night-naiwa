// Fixtures share the cell's existing batches. No additional lights or
// scene nodes per appliance. Dimensions are in metres from the counter.
export function foodCart(kit,x,z,cloth,pale,{box,detail,light,brace,round}){
  const {type,front:f,seed,height:h}=kit,edge=x+f*2.07
  const graphite=0x292f35,aluminium=0xb2bcc0,bamboo=0xbb8458
  const side=seed%7<3?-1:1
  const u=x+f*.98
  if(type===0){
    // Basket fryer and extraction hood over a narrow two-wheel cart.
    for(const s of [-1,1]){
      round(edge,.34,z+s*1.64,.69,.154,.69,graphite,true)
      round(edge+f*.078,.34,z+s*1.64,.415,.043,.415,aluminium,true)
      round(edge+f*.111,.34,z+s*1.64,.134,.051,.134,graphite,true)
      detail(u,1.526,z+s*1.297,.53,.072,.53,0xf6ad47)
      brace(u-f*.364,1.643,z+s*1.29,.49,.046,.083,graphite,-f*.63)
    }
    box(u,2.52,z,1.25,.26,3.76,aluminium)
    for(let i=-3;i<=3;i++)detail(u+f*.635,2.54,z+i*.454,.035,.148,.36,graphite)
    light(u,2.37,z,1.04,.04,3.53,0xffdeb2)
  }else if(type===1){
    // Bamboo steamers on a timber noodle shop with a cloth entrance curtain.
    for(const s of [-1,1])for(let i=0;i<3+(s===side?1:0);i++){
      round(u,1.583+i*.136,z+1.27*s,.816,.126,.816,i%2?bamboo:0xe4b076)
    }
    for(let i=-2;i<=2;i++){
      const w=.662,v=z+i*.699
      box(x-f*1.73,2.04,v,.064,1.196,w,i===0?pale:cloth)
      detail(x-f*1.69,1.64,v,.063,.054,w,0xf5bf71)
    }
    for(let i=-2;i<=2;i++)detail(edge,.52,z+i*.991,.067,.858,.86,bamboo)
  }else if(type===2){
    // A split charcoal grill with a flue, radiant bars and a folded wind shield.
    box(u,1.367,z,1.14,.504,2.02,graphite)
    for(let i=-4;i<=4;i++){
      light(u,1.63,z+i*.192,.89,.041,.098,i%3?0xeb612a:0xffcc65)
      detail(u,1.69,z+i*.192+.076,1.18,.052,.039,0x534d46)
    }
    box(u-f*.62,1.78,z,.08,.58,2.44,aluminium)
    for(let i=0;i<4;i++)box(u,2.55+i*.23,z,1.9-i*.36,.247,2.9-i*.65,graphite)
    round(u,3.8,z,.39,.93,.39,aluminium)
    round(u,4.281,z,.578,.116,.578,graphite)
  }else{
    // Tea dispensers, illuminated cooling cabinet and an oversize cup sign.
    for(const s of [-1,1]){
      round(u,1.808,z+s*1.31,.609,.62,.609,s===1?0xc4894b:0x875742)
      round(u,2.139,z+s*1.31,.65,.081,.65,aluminium)
      detail(u+f*.33,1.674,z+s*1.31,.17,.091,.093,graphite)
    }
    box(edge,.54,z,.083,.828,2.81,0x1f4756)
    for(let i=-4;i<=4;i++)detail(edge+f*.056,.532,z+i*.294,.064,.411,.192,i%2?0xf3c48c:0x97b48c)
    light(edge+f*.045,.858,z,.086,.059,2.79,0xd3f7fc)
    round(x+f*.83,h+.838,z+side*1.48,1.08,1.46,1.08,0xeab574)
    round(x+f*.83,h+1.595,z+side*1.48,1.32,.165,1.32,0xfff2e1)
    brace(x+f*1.05,h+1.931,z+side*1.48,.83,.136,.136,0xb5de9f,1.19)
  }
  // Separate cashier's module and tip tray, on alternating sides.
  const v=z+side*2.17
  detail(edge,.91,v,.198,.12,.56,graphite)
  for(let j=0;j<3;j++)light(edge+f*.101,.937,v+j*.094-.094,.029,.036,.042,j===2?0xffc15b:0x80efe4)
}

// The information band faces the taxi lanes, outside the stone piers.
// Its centre is bowed toward approaching passengers; the frame follows it.
export function stationCanopy(x,z,{box,light,detail,brace,quad,board}){
  const steel=0x364654,trim=0xb7c5c1
  for(const end of [-1,1]){
    const v=z+end*21.19
    board(x,4.36,v,10.92,end===1?0:1,end,.852)
    for(const s of [-1,1]){
      const u=x+s*5.88
      box(u,5.094,v-end*.88,.24,3.96,2.25,steel)
      light(u,5.02,v+end*.29,.109,3.524,.043,0xa2ede9)
      brace(x+s*7.2,5.87,v-end*.74,4.4,.25,.329,trim,s*.337)
      for(let i=0;i<11;i++){
        const a=x+s*(i+.5)*.914
        const d=3.96-.019*i*i
        box(a,7.48-.005*i*i,v-end*.684,.875,.132,d,steel)
        detail(a,7.55-.005*i*i,v-end*.684,.788,.042,d*.87,0x365f7b)
        light(a,7.38-.005*i*i,v+end*(d/2-.723),.857,.066,.077,i<6?0xb9fffc:0xfbe6c0)
      }
      for(let i=0;i<9;i++){
        const a=x+s*2.003,b=z+end*(18+i*1.032)
        quad(a,b,.271,.984,.027,0xd8a548)
        for(const k of [-1,1])quad(a+.075*k,b,.027,.876,.03,0x765f42)
      }
    }
    for(let i=-7;i<=7;i++)box(x+i*.708,5.31,v+end*(.715-.014*i*i),.704,.094,.414,trim)
  }
}

export function smartStop(x,z,{box,light,detail,board,quad}){
  for(const s of [-1,1]){
    const u=x+s*6.7
    box(u,1.727,z-.933,.213,2.522,.225,0x2a414e)
    light(u,1.875,z-.799,.105,1.793,.071,0x84eadd)
    box(x+s*4.713,2.571,z-.833,.084,.881,1.798,0x344446)
    for(let i=0;i<5;i++){
      detail(x+s*(i+.5)*1.43,3.106,z,1.348,.064,3.161,0x426c81)
      light(x+s*(i+.5)*1.43,2.921,z+.92,1.01,.047,.193,0xe6f5ec)
    }
  }
  for(let i=-5;i<=5;i++)box(x+i*.72,.654,z,.645,.147,.555,0xab7854)
  for(let i=0;i<3;i++)quad(x-3+i*3,z+2.96,2.73,.163,.031,0x89e8dc)
  board(x,2.394,z+1.39,8,1,1,.342)
}

export function parkingLights(x,y,z,{box,light,quad,detail}){
  // Charging heads sit on existing load-bearing pillars, not in the
  // footprint used to spawn a car. Lane guides follow the ramp grade.
  for(const s of [-1,1]){
    for(const m of [-18,0]){
      const u=x+s*9,v=z+m,t=m?-1:1
      box(u,y+1.2,v+t*.363,.486,1.167,.163,0x293946)
      light(u,y+1.452,v+t*.452,.38,.304,.018,0x7bd8da)
      detail(u+.132,y+1.095,v+t*.461,.082,.129,.084,0xb6c2cb)
      for(let i=0;i<4;i++)quad(u,v+t*(.94+i*.211),.768-i*.144,.067,y+.042,0x6dceb3)
    }
    for(let i=0;i<9;i++){
      const b=7.1+i*3.36
      light(x+s*4.459,y*(36-b)/30+.088,z+b,.095,.084,1.58,0x62c8c6)
    }
  }
}
