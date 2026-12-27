import {hull,well,loft,disc,tube,steps,oval,ring,outline,cockpit,cabin,grille,lamps,arch,emergency,sides,
  Y,PI,sin,cos,carbon,enamel,dark,chrome,rubber,ice,amber,cyan,red,steel,gold,white} from './utility-kit.js'
import {linkage} from './utility-kinematics.js'

const camo=[0x515640,0x97815c,0x30343a,0x616346,0x606c43,0x33352c]
function plates(m,x,y,h,start,end,n){
  const dz=(end-start)/n
  for(const j of sides)for(let i=0;i<n;i++){
    const z=start+dz*i,shade=(i+(j<0?1:3))%camo.length
    const at=(a,b)=>[j*x,y+b*h,z+a*dz]
    m.face(camo[shade],[at(0,0),at(.994,0),at(.994,1),at(0,1)])
    if(i%3!==2)m.face(camo[(shade+2)%camo.length],[[j*(x+.005),y,z+.062],[j*(x+.005),y+h,z+dz*.72],[j*(x+.005),y+h,z+.01]])
    for(const dy of [.072,h-.064])disc(m,steel,j*x,y+dy,z+.068,.047,.032,.047,0,0,Y)
  }
}
function tank(ctx){
  const {m,s,moving}=ctx
  cockpit(ctx)
  outline(ctx,.041)
  hull(m,enamel,[[-3.328,1.446,.61,1.414],[-2.579,1.593,.429,1.436],[1.531,1.59,.411,1.43],
    [2.571,1.552,.541,1.271],[3.358,1.387,.837,1.001]],0,.218,well(s,1.131,2.246))
  plates(m,1.635,.657,.748,-3.252,2.735,9)
  for(const j of sides){
    m.add(0x474e3b,j*.54,1.372,2.23,.829,.123,.072)
    m.add(enamel,j*.54,1.857,1.706,.789,.079,.985,.078)
    for(const k of sides)m.add(0x474e3b,j*.54+k*.357,1.619,1.713,.074,.466,.895)
    m.add(0x555b45,j*1.314,1.435,.026,.614,.058,5.765)
    hull(m,0x51553c,[[2.71,.329,1.337,1.455],[3.171,.396,.918,1.064]],j*1.263,.034)
    m.add(0x403f35,j*1.311,1.41,2.681,.56,.104,.143)
    for(let i=0;i<4;i++)m.add(0x353b2e,j*1.32,1.468,1.592+i*.137,.45,.028,.069)
    ring(m,steel,j*.682,.778,3.307,.119)
    m.add(red,1.159*j,1.108,-3.333,.191,.086,.037)
    ring(m,steel,j*.995,.694,-3.343,.118)
    for(let i=0;i<5;i++)m.add(carbon,j*.516,.866+i*.076,-3.347,.898,.042,.047)
    for(let i=0;i<8;i++)m.add(dark,j*.796,1.458,-3.04+i*.098,.629,.023,.054)
  }
  lamps(m,3.143,1.049,1.255,.316,.083)
  disc(m,carbon,0,1.474,-.442,2.288,.19,2.288)
  const t=moving('turret',[0,0,0])
  hull(t,enamel,[[-2.657,1.125,1.626,2.163],[-1.421,1.335,1.534,2.271],
    [.425,1.163,1.598,2.302],[1.254,.548,1.75,2.002]],0,.214)
  plates(t,1.313,1.686,.54,-2.267,.19,5)
  for(const j of sides){
    disc(t,0x424636,j*.623,2.298,-.793,.758,.088,.758)
    for(let i=0;i<6;i++)t.add(carbon,j*1.357,2.055,-2.501+i*.196,.069,.309,.06)
    for(let i=0;i<3;i++){
      disc(t,0x434835,j*(1.089-.077*i),2.033+i*.009,.489+.161*i,.119,.407,.119,.811,0,-.572*j)
      disc(t,carbon,j*(1.161-.077*i),2.164+i*.009,.612+.161*i,.096,.027,.096,.811,0,-.572*j)
    }
    t.add(steel,j*1.357,2.214,-2.057,.072,.051,1.053)
    t.add(0x2b2a21,j*.962,2.691,-1.986,.029,.923,.028)
    t.add(0x454b36,j*.962,2.328,-1.986,.094,.199,.094)
  }
  t.add(0x383c32,.226,2.516,-.475,.592,.421,.567)
  t.add(0x171f33,.238,2.538,-.185,.301,.193,.03)
  t.add(steel,.231,2.777,-.472,.51,.082,.471)
  disc(t,dark,.419,2.607,.561,.079,1.657,.079,Y)
  const barrel=moving('barrel',[0,1.938,.517],'turret')
  loft(barrel,0x454930,[[0,0,.324,.324],[.744,0,.272,.272],[.81,0,.163,.163],[2.15,0,.155,.155],
    [2.39,0,.192,.192],[2.943,0,.192,.192],[3.143,0,.131,.131],[5.268,0,.122,.122]])
  for(const z of [.81,2.42,2.937,3.897,5.213])disc(barrel,0x30342e,0,0,z,z<3?.415:.272,.083,z<3?.415:.272,Y)
  ring(barrel,steel,0,0,5.265,.123)
  disc(barrel,dark,0,0,5.264,.228,.02,.228,Y)
}
function apc(ctx){
  const {m,s,moving}=ctx
  cockpit(ctx,0x535440)
  cabin(ctx)
  hull(m,enamel,[[-3.594,1.208,.667,1.871],[-2.996,1.414,.492,1.927],[2.081,1.414,.459,1.918],
    [2.941,1.273,.792,1.817],[3.615,1.118,1.076,1.449]],0,.28,well(s,-3.498,2.865))
  m.add(0x646642,0,2.417,-1.064,2.379,.121,4.981)
  for(const j of sides)m.add(0x646642,j*1.137,2.107,-1.064,.129,.615,4.967)
  plates(m,1.419,1.136,.755,-3.414,2.261,8)
  plates(m,1.214,1.891,.478,-3.297,1.413,7)
  for(const [x,r,z,t] of s.axles)arch(m,enamel,x,r,z,t*.93,.038)
  for(const j of sides){
    for(let i=0;i<5;i++)m.add(carbon,j*1.237,1.943+i*.073,-2.618,.036,.048,.879)
    for(const z of [-2.278,-.954,.382])disc(m,carbon,j*.642,2.499,z,.741,.106,.741)
    ring(m,0xd19431,j*.705,.947,3.449,.113)
    m.add(dark,j*.571,2.545,1.772,.383,.148,.289)
    m.add(0x15334a,j*.571,2.553,1.924,.35,.083,.035)
    m.add(carbon,j*.811,2.635,-2.509,.028,.592,.027)
    m.add(0x4a5038,j*.811,2.498,-2.509,.105,.157,.103)
    m.add(amber,j*1.109,1.603,3.122,.159,.071,.1)
    m.rail(0x373d32,[j*.489,1.835,2.602],[j*.063,1.81,2.647],.052)
    m.rail(0x333a2e,[j*.939,1.821,2.577],[j*.807,2.278,2.263],.061)
  }
  m.add(0x515744,0,2.566,-.673,.679,.313,.848)
  hull(m,0x444a38,[[2.245,.91,.461,1.082],[3.042,.995,.58,1.142],[3.555,1.039,.937,1.162]],0,.118)
  grille(m,3.607,1.25,.885,.224,4,0x525440)
  for(let i=0;i<7;i++)m.add(0x414432,0,1.539+i*.038,3.483-.071*i,1.076,.036,.058,.479)
  lamps(m,3.561,1.321,.87,.353,.162)
  const ramp=moving('ramp',[0,.617,-3.641])
  ramp.add(0x454735,0,.888,0,1.847,1.741,.12)
  for(let i=0;i<8;i++)ramp.add(steel,0,.156+.196*i,-.069,1.721,.044,.043)
  for(const j of sides)m.add(red,1.032*j,1.391,-3.615,.16,.401,.045)
}
function truckBase(ctx){
  const {m,s,kind}=ctx,h=s.d/2
  for(const j of sides){
    m.add(carbon,.674*j,.618,0,.173,.438,s.d-.209)
    m.add(red,j*(s.w/2-.204),.732,-h,.286,.143,.049)
    const step={semi:.735,armored:.765,firetruck:1.268,ambulance:.863}[kind]
    m.add(steel,j*(s.w/2-.033),.539,step,.148,.081,.752)
    for(let i=0;i<6;i++)m.add(dark,j*(s.w/2-.033),.584,step-.304+i*.122,.149,.012,.031)
  }
  m.add(dark,0,.877,0,s.w*.726,.231,s.d-.303)
  m.add(carbon,0,.496,-h+.037,s.w*.97,.172,.188)
  for(const [x,r,z,t] of s.axles)arch(m,kind==='semi'?carbon:enamel,x,r,z,t,.061)
  cockpit(ctx)
  cabin(ctx)
}
function armored(ctx){
  const {m,moving,s}=ctx
  truckBase(ctx)
  hull(m,enamel,[[-2.519,1.169,.689,1.849],[1.834,1.151,.557,1.858],[2.747,1.065,.612,1.607],[3.123,.954,.712,1.47]],0,.115,well(s,.096,1.734))
  hull(m,enamel,[[-2.519,1.176,1.812,2.874],[.126,1.176,1.812,2.874]],0,.122)
  // Leave a recessed, lined vault behind the opening doors.
  hull(m,enamel,[[-3.165,1.176,2.715,2.874],[-2.517,1.176,2.715,2.874]],0,.122)
  m.add(carbon,0,1.874,-2.534,2.259,1.683,.034)
  m.add(steel,0,.999,-2.835,2.264,.098,.637)
  m.add(enamel,0,.814,-2.84,2.312,.299,.61)
  m.add(ice,0,2.688,-2.81,.839,.023,.113)
  const cash=moving('cash',[0,1.053,-2.876])
  for(const j of sides){
    m.add(enamel,j*1.111,1.827,-2.84,.113,1.816,.631)
    m.add(steel,j*.991,1.837,-2.85,.027,1.567,.072)
    for(let i=0;i<3;i++){
      const x=j*.478,y=.221+i*.457
      cash.add(i===2?0x516165:0x3b4b51,x,y,0,.906,.427,.482)
      cash.add(steel,x,y+.113,0,.918,.023,.495)
      cash.add(amber,x+.238,y-.043,-.244,.181,.082,.012)
      cash.add(dark,x,y-.01,-.251,.246,.123,.036)
      cash.add(chrome,x,y+.024,-.273,.182,.029,.025)
      for(const u of sides)cash.add(chrome,x+.365*u,y+.098,-.253,.063,.132,.029)
    }
  }
  m.rail(carbon,[0,1.836,1.887],[0,2.662,1.394],.075)
  grille(m,3.096,1.179,1.341,.691,5,carbon)
  lamps(m,3.109,1.339,.881,.358,.094)
  lamps(m,3.117,.768,.864,.182,.079,amber)
  m.add(carbon,0,.703,3.143,2.346,.371,.183)
  for(const j of sides){
    const x=j*1.192
    m.add(chrome,.653*j,.894,3.255,.143,.793,.131)
    m.add(amber,.931*j,2.722,1.342,.234,.081,.09)
    m.add(gold,x,.983,.064,.037,.087,2.818)
    m.add(carbon,j*1.161,1.487,.235,.048,.723,.034)
    m.add(steel,j*1.154,1.629,1.479,.069,.321,.059)
    for(let k=0;k<5;k++)m.add(dark,j*1.192,2.059+k*.098,-2.418,.031,.061,.808)
    tube(m,carbon,[[x,1.852,.119],[x,1.852,1.489],[j*1.046,2.675,1.256],[j*1.046,2.675,.119]],.035)
    m.rail(gold,[x,.983,-1.334],[x,1.56,-1.894],.041,.113)
    m.add(gold,x,1.579,-2.539,.035,.122,1.332)
    for(const z of [-1.259,-.104]){
      m.add(carbon,x,1.703,z,.066,2.043,.031)
      for(let i=0;i<3;i++)m.add(chrome,x,1.078+i*.721,z,.106,.143,.131)
    }
    for(let i=0;i<7;i++)disc(m,steel,x,2.682,-3.018+i*.475,.067,.039,.067,0,0,Y)
    m.add(chrome,x,1.75,-.331,.11,.071,.253)
    const door=moving(j<0?'vaultA':'vaultB',[j*1.112,.712,-3.191])
    door.add(0x454854,-j*.532,1.023,0,1.059,2.011,.074)
    door.add(chrome,-j*.849,1.018,-.057,.071,1.308,.052)
  }
}
function semi(ctx){
  const {m,s,moving}=ctx
  truckBase(ctx)
  hull(m,enamel,[[.302,1.193,.589,2.122],[2.576,1.194,.482,2.146],[2.806,1.113,.486,2.094]],0,.115,well(s,.431,2.78))
  hull(m,enamel,[[.284,1.19,3.05,3.666],[1.042,1.164,3.046,3.679],[2.539,1.026,3.062,3.229]],0,.157)
  m.add(enamel,0,2.596,.368,2.252,1.113,.144)
  grille(m,2.818,1.477,1.592,.868,4,chrome)
  grille(m,2.829,.767,1.233,.412,3,chrome)
  lamps(m,2.813,.786,.93,.354,.244)
  disc(m,dark,0,1.117,s.trailer.pin,1.362,.101,1.158)
  m.add(0x153263,0,1.105,2.859,2.251,.089,.077)
  m.add(chrome,0,.517,2.834,2.193,.091,.148)
  disc(m,steel,0,1.52,2.903,.223,.069,.223,Y)
  ring(m,chrome,0,1.52,2.941,.103)
  for(const j of sides){
    m.add(chrome,j*.858,1.556,2.827,.047,.818,.056)
    tube(m,0x19305a,[[j*1.192,1.298,.529],[j*1.192,2.106,.529],[j*1.192,2.106,2.563]],.016)
    m.add(amber,j*.973,3.147,2.679,.189,.066,.08)
    m.add(chrome,j*1.05,.781,.069,.35,.491,.876)
    m.add(dark,j*1.196,1.477,1.005,.028,1.24,.025)
    m.add(dark,j*1.195,1.879,1.327,.036,.093,.264)
    m.add(chrome,j*1.218,1.892,1.339,.022,.027,.173)
    m.add(steel,j*1.235,.872,.225,.034,.09,.248)
    m.add(0x1646af,j*1.168,2.592,.866,.049,.908,.691)
    m.add(0x112644,j*1.2,2.534,.817,.021,.677,.497)
    m.add(0x0d192d,j*1.087,.612,2.808,.271,.117,.086)
    m.rail(steel,[j*.658,.907,2.91],[j*1.075,1.001,2.891],.032)
    for(let i=0;i<3;i++)m.add(0x183b77,j*1.196,3.15+i*.078,.711,.052,.026,.705)
    for(const z of [-.136,.309])m.add(carbon,j*1.236,.761,z,.015,.493,.058)
  }
  const trailer=moving('trailer',[0,0,s.trailer.pin])
  const {z,d,w}=s.trailer
  const orange=0xd54e0f
  trailer.add(carbon,0,1.121,z,w-.24,.252,d)
  hull(trailer,orange,[[z-d/2,w/2-.042,1.29,3.85],[z+d/2,w/2-.042,1.29,3.85]],0,.065)
  for(const j of sides){
    const x=w/2*j
    for(let i=0;i<37;i++)trailer.add(0xe85b1b,x,2.568,z-4.023+i*.223,.077,2.441,.117)
    for(const y of [1.261,3.847])trailer.add(orange,x,y,z,.121,.125,d)
    for(let i=0;i<15;i++)trailer.add(i%2?red:white,x,1.144,z-4.004+i*.565,.137,.066,.477)
    for(const y of [.395,.772]){
      trailer.add(chrome,x,y,-3.226,.061,.119,2.221)
      for(const q of [-4.05,-3.325,-2.6])trailer.add(0xbc331a,x+j*.031,y,q,.025,.098,.395)
    }
    for(const q of [-4.31,-2.144])trailer.add(chrome,x,.614,q,.059,.743,.069)
    trailer.add(red,.921*j,.977,z-d/2,.437,.224,.091)
    trailer.add(0xbc420e,.599*j,2.568,z-d/2,1.17,2.349,.055)
    for(let i=0;i<2;i++)trailer.add(chrome,j*(.237+i*.714),2.582,z-d/2-.038,.053,2.522,.053)
  }
}

function bus(ctx){
  const {m,s,moving}=ctx,green=0x038558,lime=0x85c744,yellow=0xfabc2f
  cockpit(ctx,0x234678,[-2.74,-3.809,-4.775].flatMap(z=>[[.649,.739,z],[-.649,.739,z]]))
  cabin(ctx)
  hull(m,enamel,[[-5.402,1.087,.269,1.285],[-5.267,1.219,.241,1.285],[5.147,1.219,.241,1.285],[5.396,1.079,.269,1.285]],0,.135,well(s,-5.231,5.151))
  hull(m,enamel,[[-5.376,1.085,2.636,2.889],[-5.091,1.188,2.644,3.027],[5.141,1.188,2.644,3.027],[5.359,1.077,2.644,2.89]])
  hull(m,0xe2e2de,[[-3.251,.895,3.017,3.141],[1.561,.895,3.018,3.141],[1.903,.802,3.009,3.038]])
  m.add(dark,0,2.772,5.352,2.092,.361,.042)
  // Route 307, emissive seven-segment digits visible without a canvas texture.
  const bars=[[0,1,0],[1,.5,1],[1,-.5,1],[0,-1,0],[-1,-.5,1],[-1,.5,1],[0,0,0]]
  for(const [i,mask] of [79,63,7].entries())for(const [k,[x,y,r]] of bars.entries())if(mask&(1<<k))
    m.add(amber,(i-1)*.253+x*.087,2.778+y*.123,5.382,r?.023:.128,r?.109:.026,.026)
  for(const [x,r,z,t] of s.axles)arch(m,carbon,x,r,z,t,.043)
  for(const j of sides){
    const p=(a,y,z)=>[j*a,y,z]
    for(const [y,c] of [[.24,green],[.491,lime]])for(const stripe of [
      [[-5.221,.478],[-3.694,.443]], [[-2.49,.399],[-.245,.279],[1.391,.126],[2.482,.015]], [[3.686,.015],[4.937,.014]]
    ])m.skin(c,stripe.map(([z,f])=>
        [p(1.223,y+f,z),p(1.223,y+f+(c===green?.249:.089),z)]))
    for(const z of [-4.671,-3.712,-2.551,-1.441,-.025,1.378,2.681,3.944,4.993]){
      m.add(carbon,j*1.166,1.948,z,.084,1.399,.084)
      if(z<3.93)m.add(yellow,j*.384,1.548,z,.043,2.015,.043)
    }
    m.add(yellow,j*.381,2.528,-.067,.045,.045,9.628)
    m.add(0xffedb7,j*.658,2.649,-.034,.108,.047,9.925)
    for(let k=0;k<16;k++){
      const z=-4.592+k*.599
      m.add(dark,.384*j,2.441,z,.029,.19,.021)
      tube(m,yellow,[[j*.384,2.361,z],[j*.384,2.216,z-.082],[j*.384,2.216,z+.082],[j*.384,2.361,z]],.014,5)
    }
    m.add(red,j*.926,.759,-5.414,.216,.377,.046)
    m.face(green,[p(.164,.572,5.429),p(.501,.731,5.429),p(1.093,.918,5.429),p(1.096,.539,5.429)])
    m.rail(steel,p(.262,1.062,5.427),p(1.079,1.233,5.373),.035)
    m.add(ice,.973*j,.398,5.452,.115,.069,.029)
  }
  m.add(green,0,.393,5.415,2.196,.316,.059)
  grille(m,5.418,.771,.956,.19,4,steel)
  m.add(white,0,.452,5.459,.459,.118,.023)
  lamps(m,5.381,.722,.827,.383,.211)
  for(const [name,z] of [['doorFront',4.501],['doorRear',-.548]]){
    const door=moving(name,[-1.259,0,z])
    for(const q of [-.526,0,.526])door.add(carbon,0,1.447,q,.072,2.422,.045)
    for(const y of [.283,1.264,2.599])door.add(carbon,0,y,0,.071,.078,1.092)
    door.add(dark,0,.743,0,.056,.851,1.056)
    door.add(yellow,0,.246,0,.078,.059,1.088)
  }
}
function firetruck(ctx){
  const {m,moving,s}=ctx
  truckBase(ctx)
  hull(m,enamel,[[.883,1.197,.449,1.926],[3.563,1.208,.452,1.925],[3.833,1.127,.437,1.892]],0,.115,well(s,.954,3.711))
  hull(m,enamel,[[-3.913,1.176,.53,3.056],[.807,1.178,.526,3.057]],0,.115,well(s,.954,3.711))
  m.add(enamel,0,2.432,.895,2.337,1.088,.106)
  grille(m,3.848,1.344,1.709,.664,4,chrome)
  lamps(m,3.832,.781,.858,.443,.209)
  emergency(ctx,3.183,3.164,.934)
  m.add(0x98150f,0,.578,3.864,2.23,.257,.134)
  m.add(carbon,0,.568,3.943,.842,.179,.067)
  m.add(steel,0,.516,3.992,.489,.068,.065)
  for(const j of sides){
    m.add(ice,j*.869,.563,3.938,.24,.066,.033)
    m.add(steel,j*.841,1.268,3.897,.069,.709,.066,-.001,-.036,j*.201)
    m.add(dark,j*1.217,1.363,2.476,.027,1.136,.026)
    m.add(carbon,j*1.226,1.83,2.701,.039,.07,.213)
  }
  for(const j of sides){
    for(const [z,width] of [[-3.419,.785],[-2.286,1.342],[-.454,2.156]]){
      const bottom=z===-2.286?1.215:.742
      const top=2.819
      m.add(chrome,j*1.201,(top+bottom)/2,z,.052,top-bottom,width)
      for(let y=bottom+.075;y<top;y+=.102)m.add(steel,1.232*j,y,z,.019,.014,width)
      m.add(dark,1.233*j,bottom+.148,z,.071,.088,.511)
      if(bottom<1)m.add(0xf9d336,j*1.204,.591,z,.059,.082,width)
    }
    for(let k=0;k<3;k++){
      const z=1.165+.681*k
      m.face(0xf9dd2b,[[j*1.213,1.422,z],[j*1.213,1.422,z+.371],[j*1.213,1.714,z+.648],[j*1.213,1.714,z+.276]])
    }
    disc(m,steel,j*.969,3.141,-1.175,.208,3.708,.208,Y)
    m.add(red,j*1.201,2.932,-3.557,.076,.109,.286)
    for(let k=0;k<3;k++)disc(m,chrome,j*(.294+.229*k),1.737,-3.932,.192,.146,.192,Y)
  }
  disc(m,carbon,0,3.087,-2.948,1.088,.226,1.088)
  const ladder=moving('ladder',[0,3.245,-2.977])
  const extension=moving('extension',[0,0,0],'ladder')
  for(const [stage,w,y] of [[ladder,.582,0],[extension,.462,.161]]){
    for(const j of sides){
      for(const h of [y-.071,y+.074])stage.add(chrome,j*w,h,3.095,.084,.071,6.344)
      for(let i=0;i<13;i++)stage.add(steel,j*w,y,i*.495,.056,.177,.054)
    }
    for(let i=0;i<18;i++)stage.add(steel,0,y,.354*i,w*2,.052,.073)
  }
  disc(m,chrome,0,.844,3.926,.18,.193,.18,Y)
  const stream=moving('stream',[0,.844,4.019])
  for(let j=-1;j<=1;j++)tube(stream,ice,steps(19,t=>[j*.079*t,1.031*t-1.834*t*t+.059*j*t,4.981*t,.036+.047*t]),.032,6)
}
function ambulance(ctx){
  const {m,moving,s}=ctx
  truckBase(ctx)
  hull(m,enamel,[[-2.907,1.09,.423,1.461],[2.324,1.073,.421,1.469],[2.907,1.004,.453,1.137]],0,.115,well(s,-2.898,2.226))
  for(const j of sides)m.add(enamel,j*1.034,2.047,-1.331,.102,1.297,3.162)
  m.add(enamel,0,2.708,-1.331,2.113,.103,3.166)
  hull(m,enamel,[[.178,1.091,2.287,2.763],[1.102,1.043,2.285,2.703],[1.738,.973,2.251,2.364]])
  grille(m,2.908,.833,1.49,.51,5,carbon)
  lamps(m,2.887,1.046,.814,.394,.137)
  emergency(ctx,2.797,1.126,.749)
  m.add(carbon,0,.479,2.907,2.036,.14,.114)
  m.add(steel,0,.323,-2.962,1.852,.079,.224)
  for(const j of sides){
    const x=j*1.103
    m.add(0xdf2025,x,1.274,-.221,.041,.249,5.328)
    m.add(0xf9bc1b,x,.998,-.897,.037,.112,3.814)
    m.add(steel,x,1.537,.207,.046,1.935,.017)
    m.face(0xe22a21,[[x,1.135,-.386],[x,1.162,.094],[x,.861,.489],[x,.861,.059]])
    m.face(0xe52322,[[j*.517,1.447,2.412],[j*.811,1.447,2.412],[j*.959,1.239,2.775],[j*.865,1.239,2.775]])
    m.add(steel,j*.716,.572,2.979,.443,.06,.041)
    m.add(steel,x,1.628,-2.008,.041,1.788,.021)
    m.add(0x334256,x,1.483,-.127,.061,.078,.176)
    for(let k=0;k<3;k++){
      const z=-2.816+k*.19
      m.face(0xe32a25,[[x,1.562,z],[x,1.562,z+.125],[x,2.452,z+.298],[x,2.452,z+.173]])
    }
    m.add(red,.943*j,.811,-2.967,.145,.334,.042)
    for(let i=0;i<3;i++)m.add(0x0d56bd,x,2.022,-1.085,.036,.223,.966,i*PI/3)
    m.add(white,x+j*.022,2.014,-1.082,.023,.588,.062)
    for(const z of [-2.48,-.413])m.add(red,x,2.596,z,.039,.097,.293)
    m.add(red,.417*j,.884,2.967,.252,.081,.058)
    const door=moving(j===1?'medicalDoor':'medicalRight',[j*1.022,.424,-2.963])
    door.add(enamel,-j*.511,1.055,0,1.011,2.226,.088)
    door.add(0x233144,-j*.511,1.541,-.056,.812,.675,.03)
    door.add(0xe3252b,-j*.511,.828,-.061,1.014,.192,.025)
    door.add(chrome,-j*.861,.981,-.075,.13,.068,.076)
  }
  const bed=moving('stretcher',[-.292,.691,-1.226])
  bed.add(chrome,0,0,0,.756,.064,1.987)
  bed.add(0xe97418,0,.069,0,.679,.086,1.973)
  bed.add(white,0,.162,.777,.544,.108,.372)
  for(const j of sides){
    bed.add(chrome,.34*j,.156,0,.041,.068,1.875)
    for(const k of sides)bed.rail(steel,[.279*j,0,.561*k],[.279*j,-.338,-.563*k],.033)
  }
}
function excavator(ctx){
  const {m,moving,s}=ctx
  const base=moving('undercarriage',[0,0,0])
  base.add(0x383939,0,.543,0,2.186,.456,4.31)
  disc(base,carbon,0,.877,0,1.94,.294,1.94)
  hull(m,enamel,[[-2.527,1.147,1.003,1.643],[-2.169,1.397,1.006,1.774],[1.391,1.306,1.012,1.424]])
  hull(m,enamel,[[-2.482,1.171,1.601,2.25],[-1.882,1.322,1.591,2.376],[-.43,1.306,1.593,2.321]])
  m.add(dark,-.262,2.407,-1.547,1.79,.111,1.273)
  hull(m,0x282a2e,[[-.418,.613,1.387,1.766],[1.332,.602,1.374,1.764]],.724,.075,well(s,-.325,1.298))
  cockpit(ctx)
  cabin(ctx)
  for(const j of sides){
    for(let i=0;i<7;i++)m.add(carbon,j*1.347,1.809+i*.059,-1.381,.052,.026,1.363)
    m.add(ice,.724+j*.435,3.127,1.174,.169,.084,.061)
    tube(m,carbon,[[1.302*j,2.338,-2.067],[1.302*j,2.812,-2.057],[1.302*j,2.81,-.776],[1.302*j,2.332,-.673]],.028)
  }
  disc(m,carbon,-.951,2.702,-1.963,.15,.78,.15)
  m.add(steel,1.354,1.04,.412,.195,.074,1.147)
  tube(m,carbon,[[1.342,1.063,-.188],[1.342,2.186,-.185],[1.362,2.197,.107],[1.362,1.412,.107]],.023)
  for(const j of sides){
    m.add(red,.904*j,1.865,-2.515,.218,.09,.041)
    for(let i=0;i<5;i++){
      const x=j*(.077+i*.182)
      m.face(carbon,[[x,1.173,-2.538],[x+j*.093,1.173,-2.538],[x+j*.235,1.455,-2.538],[x+j*.142,1.455,-2.538]])
    }
  }
  const {x,y,z,upper,lower,tipY,tipZ}=linkage
  const boom=moving('boom',[x,y,z]),elbow=moving('elbow',[0,0,upper],'boom')
  const bucket=moving('bucket',[0,0,lower],'elbow')
  hull(boom,enamel,[[-.107,.208,-.171,.171],[.769,.238,-.267,.364],[1.183,.22,-.155,.382],[upper,.163,-.134,.148]])
  hull(elbow,enamel,[[-.542,.134,-.119,.097],[.163,.168,-.19,.184],[1.746,.145,-.145,.132],[lower,.108,-.107,.11]])
  for(const [arm,d] of [[boom,upper],[elbow,lower]]){
    disc(arm,steel,0,0,0,.317,.54,.317,0,0,Y)
    for(const j of sides){
      disc(arm,dark,.28*j,0,0,.198,.044,.198,0,0,Y)
      disc(arm,steel,.302*j,0,0,.113,.023,.113,0,0,Y)
      tube(arm,carbon,[[j*.126,.176,-.081],[j*.132,.083,-.077],[j*.182,.04,.087]],.025)
      tube(arm,carbon,[[j*.134,.189,d-.146],[j*.164,.166,d-.041],[j*.125,.093,d-.023]],.025)
      for(const q of [.794,.911])arm.add(steel,j*.151,.425,q,.071,.07,.046)
      tube(arm,carbon,[[j*.126,.176,-.081],[j*.157,.411,.731],[j*.154,.441,1.066],[j*.134,.189,d-.146]],.024)
    }
  }
  for(const [a,name] of [['ram','piston'],['foldRam','foldRod'],['bucketRam','bucketRod']]){
    const shell=moving(a,[0,0,0]),rod=moving(name,[0,0,0])
    disc(shell,carbon,0,0,.5,.128,1,.128,Y)
    disc(rod,chrome,0,0,.5,.078,1,.078,Y)
  }
  const scoop=[[-.176,.052],[-.464,-.053],[-.73,-.223],[-.805,-.494],[-.659,-.721],[-.253,-.798],[.289,-.794],[tipZ,tipY]]
  bucket.skin(0x574837,scoop.map(([q,h])=>[[-.552,h,q],[.552,h,q]]))
  for(const j of sides){
    bucket.face(0x625344,scoop.map(([q,h])=>[j*.552,h,q]))
    tube(bucket,steel,scoop.map(([q,h])=>[j*.552,h,q]),.026)
  }
  disc(bucket,steel,0,0,0,.201,.487,.201,0,0,Y)
  for(let i=-2;i<=2;i++){
    bucket.add(steel,i*.223,tipY,tipZ-.036,.123,.084,.175)
    tube(bucket,0x433d31,scoop.slice(1,-1).map(([q,h])=>[i*.225,h-.018,q-.023]),.031)
  }
}
export const heavy={tank,apc,armored,semi,bus,firetruck,ambulance,excavator}
