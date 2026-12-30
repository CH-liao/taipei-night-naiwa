import {enamel,carbon,dark,steel,chrome,ice,red,amber,white,hull,well,cockpit,cabin,outline,
  tube,disc,oval,steps,sides,Y,PI,sin,cos,grille} from './utility-kit.js'

import {cabSupports} from './cab-supports.js'

// Permanent load-bearing bodywork between the axles, batched with the hull.
function cabSills(m,kind){
  for(const j of sides)for(const [x,y,w,z,d] of cabSupports[kind]){
    m.add(carbon,j*x,y-.052,z,w,.104,d)
    m.add(steel,j*x,y-.009,z,w-.018,.018,d-.036)
    m.rail(dark,[j*(x-.055),y-.077,z],[j*.83,y+.19,z],.108)
  }
}
const olive=0x454b38,orange=0xff6019
// Stencils are part of the static vertex buffer, including the eyes and counters.
export function stencil(m,x,y,z,size,digit,c=white){
  const sign=Math.sign(x),u=size*.1
  const ink=(a,b,w,h)=>m.add(c,x,y+b*u,z+sign*a*u,u*.14,h*u,w*u)
  for(const [i,n] of [0,digit].entries()){
    const a=i? -4:3
    const bars=['abcdef','bc','abdeg','','','acdfg','acdefg'][n]
    for(const [j,k] of [4,0,-4].entries())if(bars.includes('agd'[j]))ink(a,k,5,1.3)
    for(const [j,k] of [2,-2].entries())for(const s of sides)
      if(bars.includes((s===1?'fe':'bc')[j]))ink(a+s*1.91,k,1.26,3.72)
  }
  ink(14,0,9,4)
  ink(14,-2.6,6,1.3)
  for(const s of sides){
    ink(14+s*2.8,2.6,3,2.5)
    m.add(dark,x+sign*u*.08,y+2.5*u,z+sign*(14+s*2.8)*u,.08*u,1.3*u,1.2*u)
  }
}

function salvo(ctx){
  const {m,s,moving}=ctx
  cabSills(m,'salvo')
  hull(m,enamel,[[-4,1.25,.68,1.47],[1.54,1.25,.65,1.47],[1.85,1.18,.7,1.92],
    [3.92,1.18,.68,1.92],[4.06,1.06,.89,1.78]],0,.1,well(s,1.92,3.51))
  cockpit(ctx);cabin(ctx)
  m.rail(olive,[0,1.92,4.01],[0,2.99,3.7],.086)
  grille(m,4.076,1.42,1.23,.57,6,olive)
  m.add(carbon,0,.765,3.98,2.54,.42,.32)
  m.add(carbon,0,.79,-3.99,2.58,.5,.25)
  m.add(olive,0,1.58,-1.24,2.61,.22,5.59)
  m.add(enamel,0,1.9,1.05,2.36,.82,.97)
  for(const j of sides){
    for(let k=0;k<6;k++)m.add(dark,j*1.19,1.7+k*.09,1.14,.03,.04,.6)
    m.add(olive,j*1.19,1.91,.834,.054,.84,.294,.29)
    m.add(olive,j*.9,1.33,4.018,.534,.452,.139)
    for(const i of sides)disc(m,i<0?ice:amber,j*(.894+i*.113),1.34,4.1,.152,.03,.152,Y)
    m.add(amber,j*.947,3.112,3.57,.189,.073,.113)
    m.add(red,j*1.04,.85,-4.13,.27,.139,.029)
    tube(m,orange,[[j*.74,.77,4.14],[j*.74,.525,4.17],[j*.52,.525,4.17],[j*.52,.77,4.14]],.044)
    m.add(dark,j*1.219,.831,-.183,.18,.61,1.04)

    stencil(m,j*1.32,1.6,-2.28,.195,2)
  }
  disc(m,dark,0,1.72,-1.76,2.39,.23,2.39)
  const t=moving('turret',[0,3.34,-1.76])
  disc(t,olive,0,-1.39,0,2.24,.274,2.24)
  for(const j of sides){
    hull(t,enamel,[[-1.15,.094,-1.34,-1.13],[-.28,.094,-1.34,.191],[.24,.094,-1.34,.191],[1.11,.094,-1.34,-1.15]],j*1.176,.05)
    disc(t,steel,j*1.254,0,0,.4,.12,.4,0,0,Y)
  }
  const pod=moving('cradle',[0,0,0],'turret')
  hull(pod,olive,[[-2.14,1.036,-.84,.84],[2.08,1.036,-.84,.84]],0,.081)
  for(let i=0;i<4;i++){
    const z=-1.91+i*1.26
    pod.add(enamel,0,0,z,2.139,1.774,.145)
    for(const j of sides)if(i<3)pod.add(i%2?0x656a45:0x353931,j*1.047,0,z+.48,.025,1.49,.54,.29)
  }
  for(let i=0;i<12;i++){
    const x=(i%4-1.5)*.49,y=(Math.floor(i/4)-1)*.526
    disc(pod,steel,x,y,2.098,.465,.111,.465,Y)
    disc(pod,carbon,x,y,2.16,.401,.032,.401,Y)
    disc(pod,0x080b11,x,y,2.175,.315,.03,.315,Y)
    disc(pod,dark,x,y,-2.15,.428,.045,.428,Y)
  }
}

function mammoth(ctx){
  const {m,s,moving}=ctx
  cabSills(m,'mammoth')
  hull(m,enamel,[[-2.8,1.05,1.88,2.34],[-.55,1.083,1.44,2.405],[.85,1.083,1.44,2.405],
    [1.24,1.09,1.9,2.405],[2.71,1.026,1.89,2.347]],0,.07,well(s,-.446,1.005))
  cockpit(ctx);cabin(ctx)
  m.add(carbon,0,2.373,-1.74,1.87,.07,2.135)
  m.add(dark,0,1.93,2.735,2.19,.24,.237)
  // Armoured prow, recessed amber light bar and twin braced exhaust stacks.
  m.add(carbon,0,1.76,2.74,2.29,.38,.26)
  m.add(steel,0,1.57,2.68,1.62,.13,.28,-.28)
  for(let i=-4;i<=4;i++)m.add(i%2?orange:dark,i*.227,1.76,2.88,.129,.32,.035,0,0,-.32)
  m.add(dark,0,3.32,.75,1.73,.18,.15)
  for(let i=-4;i<=4;i++)m.add(amber,i*.18,3.32,.837,.135,.09,.045)
  for(const j of sides){
    tube(m,steel,[[j*.85,1.97,-2.48],[j*1.03,2.67,-2.41],[j*1.03,3.3,-2.52]],.116)
    disc(m,carbon,j*1.03,3.33,-2.52,.125,.12,.125)
    for(let i=0;i<4;i++)m.add(steel,j*1.045,2.73+i*.12,-2.43-i*.022,.251,.031,.244)
    tube(m,dark,[[j*1.16,1.77,2.68],[j*1.1,2.44,2.76],[j*.43,2.49,2.81]],.069)
    for(let i=0;i<5;i++)m.add(carbon,j*.69,2.416,1.5+.186*i,.39,.079,.105,.22)
    m.rail(orange,[j*1.22,1.31,-.52],[j*1.22,1.31,.65],.075)
  }
  grille(m,2.731,2.169,1.16,.376,4,carbon)
  m.add(orange,0,1.817,2.894,.27,.17,.077)
  for(const z of [-1.827,1.826]){
    disc(m,dark,0,.925,z,.221,2.758,.221,0,0,Y)
    oval(m,carbon,0,.925,z,.694,.551,.488)
    for(const j of sides){
      m.rail(dark,[0,.94,z],[j*.76,1.659,0],.135)
      m.rail(carbon,[j*.916,.94,z],[j*.591,1.466,0],.12)
      m.rail(steel,[j*.891,.94,z],[j*.706,1.946,z*.826],.142)
      tube(m,chrome,steps(56,t=>[j*(.88-.157*t)+.122*cos(14*PI*t),1.061+.784*t,z*(1-.159*t)+.122*sin(14*PI*t)]),.033,5)
    }
  }
  for(const j of sides){
    m.add(carbon,j*.297,2.407,1.989,.326,.034,1.412,.039)
    m.add(dark,j*.297,3.329,.153,.326,.027,1.315)
    m.add(dark,j*.792,2.172,2.72,.451,.26,.064)
    for(const y of [2.128,2.232])m.add(ice,j*.792,y,2.758,.36,.051,.021)
    m.add(red,j*.894,2.093,-2.808,.165,.32,.038)
    m.add(carbon,j*.981,2.433,-1.685,.216,.233,2.185)
    stencil(m,j*1.096,2.152,-1.548,.372,6)
    tube(m,dark,[[j*.921,2.409,-2.5],[j*.891,3.254,-.674],[-j*.891,3.254,-.674]],.075)
    tube(m,carbon,[[j*.691,1.516,0],[j*1.217,1.313,-.553],[j*1.217,1.313,.694],[j*.691,1.516,0]],.066)
    tube(m,carbon,[[j*.704,1.94,2.831],[j*.619,2.396,2.846],[0,2.396,2.846]],.067)
  }
  disc(m,carbon,0,3.37,-.35,.89,.168,.89)
  const t=moving('turret',[0,3.68,-.35])
  disc(t,steel,0,-.62,0,.44,1.16,.44)
  t.add(dark,0,-.087,0,.69,.353,.73)
  t.add(olive,.447,.026,0,.26,.35,.59)
  const gun=moving('cradle',[0,0,.32],'turret')
  for(const [z,w,d,c] of [[.027,.29,.465,carbon],[.513,.163,.674,steel],[1.087,.12,.681,dark],[1.41,.191,.219,carbon],[1.51,.123,.02,dark]])
    disc(gun,c,0,0,z,w,d,w,Y)
}

function fang(ctx){
  const {m,s}=ctx
  hull(m,enamel,[[-2.41,.991,.242,.858],[-1.61,1.119,.159,1.117],[-.752,1.096,.148,1.013],
    [.744,1.038,.148,.99],[1.592,1.112,.17,.924],[2.283,1.04,.183,.684],[2.414,.747,.198,.538]],0,.122,well(s,-.776,.789))
  cockpit(ctx,0x482335);outline(ctx,.023)
  hull(m,carbon,[[1.032,.512,.863,1.008],[1.641,.657,.823,.95],[2.39,.398,.539,.618]],0,.044)
  m.add(carbon,0,.218,2.255,2.039,.1,.292)
  m.add(dark,0,.435,2.402,.993,.236,.059)
  m.add(carbon,0,.492,-2.399,1.871,.452,.147)
  m.add(red,0,.766,-2.426,1.924,.042,.04)
  m.add(carbon,0,1.246,-2.147,2.139,.07,.284,-.12)
  for(const j of sides){
    m.add(carbon,j*.625,1.078,-2.126,.078,.347,.152,-.32)
    m.add(enamel,j*1.045,1.238,-2.128,.055,.18,.377,-.128)
    m.add(carbon,j*1.059,.257,0,.102,.151,2.167)
    m.add(dark,j*1.084,.568,-.714,.073,.521,.673,.31)
    for(let k=0;k<4;k++)m.add(steel,j*1.124,.405+k*.109,-.763+k*.039,.036,.042,.511,-.08)
    m.rail(carbon,[j*.897,.974,.535],[j*1.087,1.132,.414],.048)
    oval(m,enamel,j*1.087,1.144,.414,.242,.118,.209)
    m.add(dark,j*.807,.521,2.312,.373,.222,.061,0,j*-.176)
    m.rail(ice,[j*.594,.632,2.389],[j*.986,.736,2.219],.044)
    m.rail(ice,[j*.796,.668,2.314],[j*1.035,.799,1.977],.038)
    m.add(amber,j*1.051,.67,2.154,.024,.057,.127)
    disc(m,steel,j*.807,.508,2.372,.164,.098,.164,Y)
    const barrel=ctx.moving(j<0?'leftBore':'rightBore',[j*.807,.508,2.425])
    disc(barrel,carbon,0,0,.031,.102,.086,.102,Y)
    disc(barrel,dark,0,0,.075,.066,.014,.066,Y)
    disc(m,steel,j*.648,.434,-2.451,.265,.117,.265,Y)
    disc(m,dark,j*.648,.434,-2.51,.197,.028,.197,Y)
    m.rail(chrome,[0,.794,2.076],[j*.082,.825,2.041],.034)
  }
  for(let i=0;i<6;i++)m.add(carbon,0,1.086+i*.066,-1.741+i*.145,1.416-i*.036,.058,.169,-.24)
}
export const nightRoad={salvo,mammoth,fang}
