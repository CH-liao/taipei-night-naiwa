import {streetLabels} from './street-detail.js'

const {PI,sin,cos}=Math,black=0x1c2730,steel=0x596874,silver=0xb8c4c4
const snow=0xe9ebe0,amber=0xffb537,teal=0x178075,wood=0xb57445,cyan=0x8aebff
const enamel=[0xc94b3b,0x62879e,0xe6e0cd,0x214659,0x5e4353,0xe9a02d]
const sides=[-1,1]

// All models use a local frontage along +Z. Keep the same quarter turn as
// their wall volumes. The only material changes are existing sector batches.
export function drawStreet(a,kit){
  const {part,x,z,face,key,bikes}=a,swap=Math.abs(face)===2,s=Math.sign(face)
  const yaw=swap?s*PI/2:s<0?PI:0
  let facing=1,offset=0
  const X=(u,v)=>x+s*(swap?facing*v+offset:u),Z=(u,v)=>z+s*(swap?-u:facing*v+offset)
  const emit=fn=>(u,y,v,w,h,d,c)=>fn(X(u,v),y,Z(u,v),swap?d:w,h,swap?w:d,c)
  const box=emit(kit.box),trim=emit(kit.detail),glow=emit(kit.light)
  const pane=emit(kit.bays.glass)
  const sign=(u,y,v,w,h,i)=>kit.panel(X(u,v),y,Z(u,v),w,h,streetLabels[i],yaw,null)
  const pad=(u,v,w,d,c,y=.022)=>kit.quad(X(u,v),Z(u,v),swap?d:w,swap?w:d,y,c)
  function strut(u,v,y,end,top,width,c){
    kit.trackBox(X(u,(v+end)/2),(y+top)/2,Z(u,(v+end)/2),width,width,
      Math.hypot(end-v,top-y),c,-Math.atan2(top-y,end-v),yaw+(facing<0?PI:0))
  }
  function slats(u,v,w){
    box(u,.45,v,w,.14,.55,wood)
    for(const j of sides)box(u+j*w*.39,.21,v,.09,.42,.47,black)
    for(const i of [-1,0,1])trim(u,.53,v+i*.17,w,.028,.136,0xe5a76e)
  }
  if(part==='shelter'){
    pad(0,0,5.65,2.35,0x899194)
    pane(0,1.36,-.91,5.05,2.72,.1,0x88c2c4)
    pane(-2.43,1.36,0,.1,2.72,1.69,0x8faeb2)
    for(const i of [-1,0,1])box(i*2.46,1.36,-.91,.13,2.72,.15,steel)
    box(-2.43,1.36,.78,.13,2.72,.14,steel)
    box(0,2.83,0,5.4,.21,2.1,black)
    glow(0,2.72,.64,5.1,.05,.13,0xffebbc)
    glow(0,2.84,1.06,5.32,.058,.023,amber)
    sign(.3,2.37,-.8,3.8,.58,a.zone==='ntust'?2:1)
    box(-1.88,1.39,-.82,1,.99,.07,snow)
    for(let i=0;i<6;i++)trim(-1.92,1.75-.14*i,-.77,.78,.058,.045,[teal,steel,amber][i%3])
    for(const t of sides)trim(.42,.97+t*.08,-.83,3.97,.046,.03,silver)
    slats(.34,-.36,3.92)
  }
  if(bikes){
    const rented=part==='station'
    pad(0,0,rented?6.6:9,2.5,0x555e64)
    if(rented){
      box(-2.91,1,0,.44,2.05,.43,snow)
      trim(-2.91,1.33,.22,.36,.46,.03,black)
      glow(-2.91,1.37,.24,.31,.23,.03,cyan)
      box(-2.91,1.94,0,.51,.23,.49,amber)
      sign(-2.91,1.75,.26,.54,.17,0)
    }else{
      for(const t of sides)box(t*4.16,1.245,-.84,.11,2.49,.14,steel)
      box(0,2.58,0,8.8,.18,2.6,0x436175)
      for(let i=-5;i<=5;i++)trim(i*.82,2.68,0,.031,.04,2.6,silver)
      glow(0,2.48,1,8.3,.056,.064,0xffeab7)
      sign(0,2.39,1.31,2,.2,a.zone==='ntu'?3:5)
    }
    for(let i=0;i<bikes;i++){
      const u=(i-(bikes-1)/2)*.81,k=(key+i*17)%37
      const c=rented?amber:enamel[k%enamel.length],saddle=rented?.9:.82+(k%6)*.039
      if(!rented)sign(u,2.57,1.313,.51,.135,9+i)
      pad(u+.398,0,.041,2.01,snow,.028)
      if(rented){
        box(u,.46,-.78,.18,.92,.28,snow)
        box(u,.8,-.78,.2,.21,.31,amber)
        glow(u,.95,-.78,.074,.05,.11,0x88ff91)
      }
      facing=rented||k%3!==0?1:-1
      offset=rented?0:sin(k*7)*.064
      // Open rims on both wheels leave daylight through the parked rows.
      for(const t of sides){
        const v=t*.54
        for(let j=0;j<10;j++){
          const b=PI*j/5,e=b+PI/5
          strut(u,v+.303*cos(b),.31+.303*sin(b),v+.303*cos(e),.31+.303*sin(e),.041,black)
        }
        trim(u,.31,v,.115,.065,.065,silver)
        trim(u,.31,v,.012,.58,.012,silver)
        trim(u,.31,v,.012,.012,.58,silver)
      }
      strut(u,-.54,.31,-.36,.99,.045,steel)
      strut(u,.54,.31,.17,.84,.052,c)
      strut(u,.54,.31,.07,.32,.05,steel)
      strut(u,.08,.32,.17,saddle-.03,.056,k%4===0?0x95603d:steel)
      strut(u,.08,.32,-.4,.72,.075,c)
      strut(u,.17,.75,-.41,.68,.06,c)
      box(u,saddle,.2,.195,.088,.255,!rented&&k%4===1?0x955735:black)
      box(u,1,-.36,.57,.056,.064,black)
      trim(u,.28,.064,.31,.04,.087,silver)
      for(const side of sides){
        trim(u+side*.232,1.01,-.355,.117,.065,.072,steel)
        trim(u+side*.16,.29,.064,.079,.048,.109,black)
      }
      trim(u,.71,.61,.091,.068,.067,0xd83b29)
      trim(u,.73,.49,.162,.046,.35,steel)
      if(!rented&&k%4===2){
        trim(u+.13,.564,.52,.164,.34,.312,k%8===2?wood:teal)
        trim(u+.13,.72,.52,.176,.056,.325,black)
        trim(u+.21,.56,.52,.022,.25,.053,silver)
      }
      if(!rented&&k%3===1){
        for(const side of sides)trim(u+side*.086,.42,.38,.025,.32,.025,silver)
        trim(u,.267,.38,.205,.054,.055,amber)
        trim(u,.584,.38,.19,.028,.029,steel)
      }
      if(rented||k%3===0){
        trim(u,.68,-.59,.37,.038,.29,black)
        for(const side of sides){
          trim(u+side*.183,.79,-.59,.032,.205,.29,steel)
          trim(u,.785,-.59+side*.139,.37,.196,.024,0x697272)
        }
        trim(u,.883,-.724,.38,.039,.031,silver)
      }
      facing=1;offset=0
    }
  }
  if(part==='scooters'){
    pad(0,0,5.55,2.2,0x4e5152)
    for(let i=-2;i<=2;i++){
      const u=i*1.01,c=enamel[(i+key+2)%enamel.length]
      pad(u+.5,0,.044,2,snow,.028)
      for(const j of sides){
        const v=j*.61
        for(let k=0;k<4;k++)kit.trackBox(X(u,v),.255,Z(u,v),.165,.22,.456,black,k*PI/4,yaw)
        trim(u,.255,v,.177,.19,.19,steel)
        strut(u+j*.26,-.49,.97,-.54,1.26,.035,black)
        trim(u+j*.26,1.27,-.54,.15,.1,.064,silver)
      }
      box(u,.37,.01,.41,.12,1.14,black)
      box(u,.58,.45,.58,.39,.86,c)
      box(u,.807,.41,.58,.128,.83,black)
      strut(u,-.38,.39,-.55,.98,.33,c)
      box(u,1,-.53,.54,.22,.31,c)
      box(u,.99,-.52,.76,.064,.077,black)
      trim(u,1,-.697,.31,.14,.035,snow)
      trim(u,.65,.89,.39,.122,.06,0xb5352f)
      trim(u,.48,.9,.27,.152,.033,snow)
    }
  }
  if(part==='rest'){
    slats(-.39,0,2.56)
    for(const i of sides)box(-.39+i*.99,.62,-.29,.08,.59,.08,black)
    for(const i of [0,1])box(-.39,.692+i*.17,-.29,2.56,.131,.074,wood)
    box(1.42,.51,0,.56,1.03,.56,teal)
    trim(1.42,.78,.28,.42,.19,.038,black)
    box(1.42,1.016,0,.58,.067,.58,silver)
    trim(1.42,.57,.29,.52,.054,.028,snow)
  }
  if(part==='power'){
    box(0,.75,0,1.7,1.51,.92,0x658e77)
    box(0,1.47,0,1.76,.115,.95,0x315e46)
    trim(0,.97,.47,1.66,.68,.04,0xd0e3c4)
    for(let i=-4;i<=4;i++){
      const h=.3+(i*i+key)%5*.092
      trim(i*.18,.56+h/2,.496,.18,h,.021,i%2?teal:0x69a656)
    }
    for(let i=0;i<4;i++)trim(0,.22+i*.074,.47,1.48,.037,.054,black)
    trim(0,.76,.52,.028,1.35,.024,steel)
    trim(.56,1.21,.512,.18,.15,.022,amber)
  }
  if(part==='vending'){
    box(0,.99,0,1.22,1.98,.92,key%2?0xcc4138:0x237c92)
    glow(0,1.37,.47,1.07,.96,.03,0xc3f5ff)
    for(let i=-3;i<=3;i++)for(let j=0;j<3;j++)
      trim(i*.144,1.07+.303*j,.503,.098,.192,.048,enamel[(i+3+j+key)%6])
    box(-.12,.29,.47,.73,.23,.041,black)
    glow(.4,.69,.47,.14,.12,.03,amber)
    sign(-.1,.685,.475,.76,.18,8)
  }
  if(part==='lamp'){
    box(0,2.56,0,.21,5.12,.21,steel)
    trim(0,.28,0,.33,.56,.33,black)
    box(0,5.28,0,.86,.1,.86,black)
    glow(0,5.16,0,.72,.14,.72,0xffdf97)
    glow(0,1.27,0,.22,.056,.22,0x94e2d8)
  }
  if(part==='bollards')for(const i of [-1,0,1]){
    box(i*1.5,.44,0,.19,.88,.19,steel)
    glow(i*1.5,.73,0,.202,.085,.202,amber)
  }
  if(part==='flowers'){
    box(0,.25,0,3.6,.52,1.2,0x87786b)
    box(0,.499,0,3.39,.128,1,0x3e6739)
    for(let i=-4;i<=4;i++){
      const y=.61+.08*sin(key+i)
      box(i*.37,y,0,.41,.31,.83,i%2?0x558049:0x365f3c)
      for(const t of sides){
        const top=y+.18+.084*sin(i*7+t)
        trim(i*.37,top,t*.29,.123,.105,.114,[0xffb170,0xeb6384,0xffeed4][(i+key+4)%3])
        trim(i*.37+.087,top-.081,t*.343,.225,.126,.182,i%3===1?0x6a994f:0x477439)
        trim(i*.37-.091,top-.114,t*.108,.165,.184,.24,i%3===1?0x487240:0x78a346)
      }
    }
  }
  if(part==='guide'||part==='board'){
    const board=part==='board',w=board?2.5:1.12,h=board?1.35:1.84
    for(const i of sides)box(i*(w/2-.12),.34,0,.09,.68,.11,steel)
    box(0,.67+h/2,0,w,h,board?.35:.39,board?wood:black)
    glow(0,.56+h,.204,w-.06,.044,.042,cyan)
    sign(0,.37+h,.207,w-.09,.32,board?6:key%2?4:5)
    if(board){
      for(let i=-2;i<=2;i++)trim(i*.441,1.14+.08*sin(key+i),.19,.376,.62,.03,i%2?snow:0xffcb83)
    }else{
      trim(0,1.35,.204,.91,1.07,.03,0xd6e3d1)
      for(let i=-1;i<=1;i++)for(const t of sides)
        trim(t*.22,1.33+.33*i,.229,.28,.205,.021,t*i===1?0xd2774c:teal)
    }
  }
}
