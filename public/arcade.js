// Door markers have an unobstructed line of approach from the south.
// Cabinet coordinates are the player positions, not the centres of the boxes.
export const halls=[
  {name:'西門・湯姆夜線電玩城',x:-640,z:75,cx:-640,cz:57},
  {name:'樂園・湯姆夜線電玩城',x:-51,z:-692,cx:-51,cz:-710}
]
export const gameNames=['賽博光線槍','極速霓虹拍拍樂','黃金奶蛙夾娃娃機']
export const arcadeLabels=['湯姆夜線 · 賽博電玩城','NEO ARCADE','兌幣櫃檯','出口　EXIT',...gameNames]
export const cabinets=halls.flatMap((hall,h)=>[-9,3].flatMap((z,r)=>
  [-12,-8,-4,4,8,12].map((x,i)=>({
    x:hall.cx+x,z:hall.cz+z+1.8,y:0,game:(i+r)%3,hall:h,slot:r*6+i
  }))
))

export function installArcade({solid,decor}){
  for(const [h,hall] of halls.entries()){
    const {cx,cz}=hall
    function part(x,z,w,d,base,height,paint,style='arcade'){
      const b=solid(cx+x,cz+z,w,d,height,base,style)
      b.paint=paint
      return b
    }
    function detail(part,x,z,props={}){
      decor.push({kind:'arcade',part,x:cx+x,z:cz+z,y:0,hall:h,...props})
    }
    const blue=0x203645,steel=0x4a5e6b,graphite=0x152532
    part(0,-17.75,42,.5,0,7,blue)
    for(const k of [-1,1]){
      part(k*20.75,.25,.5,35.5,0,7,blue)
      part(k*12.5,17.75,16,.5,0,7,blue)
      part(k*4.25,17.75,.5,.5,0,7,steel)
      for(const dz of [-13,10])part(k*18,dz,.88,.88,0,7,steel)
      // Recessed, fully open sliding door leaves behind the jambs.
      part(k*6.55,17.25,4.1,.36,0,3.8,graphite)
      part(k*12.25,19.45,.52,.52,0,4.24,steel)
    }
    part(0,17.75,8,.5,3.8,3.2,graphite)
    part(0,19.55,31,3.1,4.24,.45,graphite)
    part(0,18.45,31,.9,4.69,3.06,steel)
    part(0,0,42,36,7,.68,steel)
    part(0,0,35,28,7.68,1.32,blue)
    part(0,0,23,21,9,.71,graphite)
    part(0,0,15,13,9.71,.84,steel)
    part(14,10.65,6.5,1.15,0,1.06,steel,'arcadeCounter')
    part(14,10.65,6.5,1.15,3.12,1.12,graphite)
    for(const k of [-1,1])part(14+k*3.15,10.65,.2,.2,1.06,2.06,steel)
    // Resting benches and the two sealed coin changers leave a loop
    // around each bank of machines with 3 m or more for passing traffic.
    for(const k of [-1,1]){
      part(k*9,-16.66,9,1.17,0,.52,steel)
      part(k*9,-17.14,9,.21,.52,.64,blue)
      part(-12+k*1.38,14,2.33,2.13,0,2.86,blue)
    }
    detail('hall',0,0)
    detail('front',0,18)
    detail('counter',14,10.65)
    for(const c of cabinets)if(c.hall===h){
      const x=c.x-cx,z=c.z-cz-1.8
      const shell=part(x,z,2.42,1.9,0,.98,graphite,'cabinet')
      const screen=part(x,z,2.42,1.9,.98,1.65,blue,'cabinet')
      if(c.game===2)screen.hidden=true
      part(x,z,2.42,1.9,2.63,.52,graphite,'cabinet')
      detail('machine',x,z,{game:c.game,shell,screen})
    }
  }
}
