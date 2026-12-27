// Fixtures share the cell's existing batches. No additional lights or
// scene nodes per appliance. Dimensions are in metres from the counter.
export function foodCart(kit,x,z,cloth,pale,{box,detail,brace,round}){
  const {type,front:f,seed,height:h,counter}=kit,edge=x+f*2.07
  const graphite=0x292f35,aluminium=0xb2bcc0,bamboo=0xbb8458
  const side=seed%7<3?-1:1
  // A narrow prep cabinet, open from both ends of the booth. Its back
  // carries the awning and leaves the centre of the service lane clear.
  const {x:rail,d:width}=kit.rack
  box(rail-f*.22,1.29,z,.08,2.58,width,graphite)
  box(rail,.47,z,.52,.94,width,type%2?bamboo:aluminium)
  box(rail-f*.17,1.63,z,.044,1.32,width-.14,type===3?0x557e81:0x715248)
  for(const s of [-1,1]){
    box(rail,1.79,z+s*1.94,.52,1.74,.08,graphite)
    box(rail,2.39,z+s*1.01,.47,.31,1.92,cloth)
    detail(rail+f*.243,2.26,z+s*1.01,.026,.044,1.91,pale)
    for(const y of [1,1.63,2.213])box(rail,y,z+s*.96,.52,.067,1.92,aluminium)
    for(let i=0;i<5;i++){
      const d=z+s*(.316+i*.336),full=(seed+i*3+s)%7
      if(full===0)continue
      const y=i%2?1.662:1.033,h=.19+full*.036
      const tint=[pale,0xdaa45f,0xbd694b,0x6c9494][(seed+i+(s+1))%4]
      detail(rail+f*.039,y+h/2,d,.314,h,.243,tint)
      detail(rail+f*.194,y+.12,d,.025,.067,.162,0xffe7be)
      detail(rail+f*.039,y+h,d,.316,.046,.256,cloth)
    }
  }
  const u=counter.x-f*.188
  if(type===0){
    // Basket fryer and extraction hood over a narrow two-wheel cart.
    for(const s of [-1,1]){
      round(edge,.34,z+s*1.64,.69,.154,.69,graphite,true)
      round(edge+f*.078,.34,z+s*1.64,.415,.043,.415,aluminium,true)
      round(edge+f*.111,.34,z+s*1.64,.134,.051,.134,graphite,true)
      box(u,.883,z+s*1.44,.49,.244,.95,aluminium)
      detail(u,1.006,z+s*1.44,.403,.072,.8,0xf6ad47)
      brace(u-f*.332,1.126,z+s*1.44,.41,.046,.083,graphite,-f*.63)
      for(let j=-2;j<=2;j++)detail(u,1.059,z+s*1.44+j*.139,.401,.031,.027,0x695344)
    }
    box(u,2.52,z,1.25,.26,3.76,aluminium)
    for(let i=-3;i<=3;i++)detail(u+f*.635,2.54,z+i*.454,.035,.148,.36,graphite)
    detail(u,2.37,z,1.04,.04,3.53,0x777270)
  }else if(type===1){
    // Bamboo steamers on a timber noodle shop with a cloth entrance curtain.
    for(const s of [-1,1])for(let i=0;i<3+(s===side?1:0);i++){
      round(u,.823+i*.126,z+1.43*s,.516,.126,.516,i%2?bamboo:0xe4b076)
    }
    for(let i=-2;i<=2;i++){
      const w=.662,v=z+i*.699
      box(x-f*1.73,2.298,v,.064,.674,w,i===0?pale:cloth)
      detail(x-f*1.69,2.079,v,.063,.054,w,0xf5bf71)
    }
    for(let i=-2;i<=2;i++)detail(edge-f*.053,.39,z+i*.991,.067,.61,.86,bamboo)
  }else if(type===2){
    // A split charcoal grill with a flue, radiant bars and a folded wind shield.
    for(const s of [-1,1]){
      const v=z+s*1.44
      box(u,.862,v,.495,.204,1.03,graphite)
      for(let i=-3;i<=3;i++){
        detail(u,.973,v+i*.13,.412,.041,.086,i%3?0xbc5426:0xf78d3e)
        detail(u,1.011,v+i*.13+.063,.489,.036,.029,0x534d46)
      }
      box(u-f*.247,1.023,v,.036,.351,1.036,aluminium)
    }
    for(let i=0;i<4;i++)box(u,2.55+i*.23,z,1.9-i*.36,.247,2.9-i*.65,graphite)
    round(u,3.8,z,.39,.93,.39,aluminium)
    round(u,4.281,z,.578,.116,.578,graphite)
  }else{
    // Tea dispensers, cooling cabinet and an oversize cup sign.
    for(const s of [-1,1]){
      round(u,1.07,z+s*1.53,.464,.62,.464,s===1?0xc4894b:0x875742)
      round(u,1.411,z+s*1.53,.485,.081,.485,aluminium)
      detail(u+f*.257,1.28,z+s*1.53,.17,.091,.093,graphite)
    }
    for(const s of [-1,1]){
      box(edge-f*.062,.39,z+s*1.749,.083,.58,1.27,0x1f4756)
      for(let i=-1;i<=1;i++)detail(edge,.388,z+s*1.749+i*.315,.064,.374,.192,i%2?0xf3c48c:0x97b48c)
    }
    round(x+f*.83,h+.838,z+side*1.48,1.08,1.46,1.08,0xeab574)
    round(x+f*.83,h+1.595,z+side*1.48,1.32,.165,1.32,0xfff2e1)
    brace(x+f*1.05,h+1.931,z+side*1.48,.83,.136,.136,0xb5de9f,1.19)
  }
  // Separate cashier's module and tip tray, on alternating sides.
  const v=z+side*2.17
  detail(edge-f*.176,.82,v,.198,.12,.348,graphite)
  for(let j=0;j<3;j++)detail(edge-f*.078,.844,v+j*.094-.094,.029,.036,.042,j===2?0xffc15b:0x80efe4)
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
