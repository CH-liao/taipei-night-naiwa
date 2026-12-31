import {enamel,carbon,dark,steel,chrome,ice,red,amber,white,hull,well,cockpit,cabin,outline,
  tube,disc,oval,steps,sides,Y,PI,sin,cos,grille} from './utility-kit.js'

import {hardpoints,fangPort} from './mount-data.js'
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
  const t=moving('turret',hardpoints.salvo.slice(0,3))
  disc(t,steel,0,-1.97,0,1.72,1.02,1.72)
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
  hull(m,enamel,[[-4.2,1.575,2.82,3.51],[-.825,1.6245,2.16,3.6075],[1.275,1.6245,2.16,3.6075],
    [1.86,1.635,2.85,3.6075],[4.065,1.539,2.835,3.5205]],0,.105,well(s,-.669,1.5075))
  cockpit(ctx);cabin(ctx)
  m.add(carbon,0,3.5595,-2.61,2.805,.105,3.2025)
  m.add(dark,0,2.895,4.1025,3.285,.36,.3555)
  // Armoured prow, recessed amber light bar and twin braced exhaust stacks.
  m.add(carbon,0,2.64,4.11,3.435,.57,.39)
  m.add(steel,0,2.355,4.02,2.43,.195,.42,-.28)
  for(let i=-4;i<=4;i++)m.add(i%2?orange:dark,i*.3405,2.64,4.32,.1935,.48,.0525,0,0,-.32)
  m.add(dark,0,4.98,1.125,2.595,.27,.225)
  for(let i=-4;i<=4;i++)m.add(amber,i*.27,4.98,1.2555,.2025,.135,.0675)
  for(const j of sides){
    tube(m,steel,[[j*1.275,2.955,-3.72],[j*1.545,4.005,-3.615],[j*1.545,4.95,-3.78]],.174)
    disc(m,carbon,j*1.545,4.995,-3.78,.1875,.18,.1875)
    for(let i=0;i<4;i++)m.add(steel,j*1.5675,4.095+i*.18,-3.645-i*.033,.3765,.0465,.366)
    tube(m,dark,[[j*1.74,2.655,4.02],[j*1.65,3.66,4.14],[j*.645,3.735,4.215]],.1035)
    for(let i=0;i<5;i++)m.add(carbon,j*1.035,3.624,2.25+.279*i,.585,.1185,.1575,.22)
    m.rail(orange,[j*1.83,1.965,-.78],[j*1.83,1.965,.975],.1125)
  }
  grille(m,4.0965,3.2535,1.74,.564,4,carbon)
  m.add(orange,0,2.7255,4.341,.405,.255,.1155)
  for(const z of [-2.7405,2.739]){
    disc(m,dark,0,1.3875,z,.3315,4.137,.3315,0,0,Y)
    oval(m,carbon,0,1.3875,z,1.041,.8265,.732)
    for(const j of sides){
      m.rail(dark,[0,1.41,z],[j*1.14,2.4885,0],.2025)
      m.rail(carbon,[j*1.374,1.41,z],[j*.8865,2.199,0],.18)
      m.rail(steel,[j*1.3365,1.41,z],[j*1.059,2.919,z*.826],.213)
      tube(m,chrome,steps(56,t=>[j*(1.32-.2355*t)+.183*cos(14*PI*t),1.5915+1.176*t,z*(1-.159*t)+.183*sin(14*PI*t)]),.0495,5)
    }
  }
  for(const j of sides){
    m.add(carbon,j*.4455,3.6105,2.9835,.489,.051,2.118,.039)
    m.add(dark,j*.4455,4.9935,.2295,.489,.0405,1.9725)
    m.add(dark,j*1.188,3.258,4.08,.6765,.39,.096)
    for(const y of [3.192,3.348])m.add(ice,j*1.188,y,4.137,.54,.0765,.0315)
    m.add(red,j*1.341,3.1395,-4.212,.2475,.48,.057)
    m.add(carbon,j*1.4715,3.6495,-2.5275,.324,.3495,3.2775)
    stencil(m,j*1.644,3.228,-2.322,.558,6)
    tube(m,dark,[[j*1.3815,3.6135,-3.75],[j*1.3365,4.881,-1.011],[-j*1.3365,4.881,-1.011]],.1125)
    tube(m,carbon,[[j*1.0365,2.274,0],[j*1.8255,1.9695,-.8295],[j*1.8255,1.9695,1.041],[j*1.0365,2.274,0]],.099)
    tube(m,carbon,[[j*1.056,2.91,4.2465],[j*.9285,3.594,4.269],[0,3.594,4.269]],.1005)
  }
  disc(m,carbon,0,5.055,-.525,1.335,.252,1.335)
  const t=moving('turret',[0,5.52,-.525])
  disc(t,steel,0,-.93,0,.66,1.74,.66)
  t.add(dark,0,-.1305,0,1.035,.5295,1.095)
  t.add(olive,.6705,.039,0,.39,.525,.885)
  const span=hardpoints.mammoth[3]
  hull(t,olive,[[.24,.247,-.171,.162],[.64,.205,-.133,.118],[span,.111,-.104,.092]],0,.036)
  for(const j of sides){
    t.rail(carbon,[j*.41,-.09,.187],[j*.14,-.034,span],.086)
    disc(t,steel,j*.164,0,span,.316,.109,.316,0,0,Y)
    for(let n=0;n<4;n++)t.add(steel,j*.498,.057,-.252+n*.122,.058,.207,.052,-.25)
  }
  const gun=moving('cradle',[0,0,span],'turret')
  for(const [z,w,d,c] of [[.0405,.435,.6975,carbon],[.7695,.2445,1.011,steel],[1.6305,.18,1.0215,dark],[2.115,.2865,.3285,carbon],[2.265,.1845,.03,dark]])
    disc(gun,c,0,0,z,w,d,w,Y)
}

function fangTurret({m,moving}){
  const [x,y,z,,length]=hardpoints.fang
  // Stationary bearing, rotating breech and independently recoiling tubes.
  disc(m,carbon,x,1.738,z,.47,.267,.47)
  disc(m,steel,x,1.866,z,.76,.074,.76)
  const turret=moving('turret',[x,y,z])
  disc(turret,dark,0,-.21,0,.86,.143,.86)
  hull(turret,enamel,[[-.45,.24,-.19,.034],[-.24,.42,-.206,.127],[.04,.408,-.186,.08],[.31,.195,-.134,.025]],0,.046)
  turret.add(carbon,0,.106,-.112,.294,.128,.327)
  turret.add(ice,0,.108,.056,.197,.048,.012)
  for(const side of sides){
    const u=side*fangPort
    turret.add(carbon,u,-.012,-.301,.255,.237,.392)
    turret.add(red,u,.004,-.504,.176,.043,.022)
    disc(turret,steel,side*.442,0,0,.219,.089,.219,0,0,Y)
    const tube=moving(side<0?'leftBore':'rightBore',[u,0,0],'turret')
    disc(tube,carbon,0,0,.221,.198,.504,.198,Y)
    disc(tube,steel,0,0,length/2+.126,.112,length-.388,.112,Y)
    hull(tube,carbon,[[.134,.121,-.104,.099],[.351,.113,-.102,.09],[.802,.083,-.078,.068]],0,.028)
    tube.add(enamel,0,.083,.466,.086,.034,.551,.067)
    for(let i=0;i<4;i++)tube.add(dark,side*(.111-i*.006),0,.388+i*.084,.013,.078,.043,-.27)
    disc(tube,steel,0,0,length-.193,.146,.042,.146,Y)
    for(const d of [.22,.33,.44])disc(tube,dark,0,0,d,.221,.052,.221,Y)
    disc(tube,carbon,0,0,length-.091,.172,.18,.172,Y)
    disc(tube,dark,0,0,length-.005,.111,.01,.111,Y)
  }
}
function fang(ctx){
  fangTurret(ctx)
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
    disc(m,steel,j*.648,.434,-2.451,.265,.117,.265,Y)
    disc(m,dark,j*.648,.434,-2.51,.197,.028,.197,Y)
    m.rail(chrome,[0,.794,2.076],[j*.082,.825,2.041],.034)
  }
  for(let i=0;i<6;i++)m.add(carbon,0,1.086+i*.066,-1.741+i*.145,1.416-i*.036,.058,.169,-.24)
}
export const nightRoad={salvo,mammoth,fang}
