// Uniforms fit the existing milk-frog rig. Use its head and jacket bones
// for every patch, strap and visor, including the reduced distance mesh.
const white=0xf6f5ea,gold=0xf3bd38,navy=0x203355,ink=0x101c30,teal=0x06aa9c
const sides=[-1,1]
export const uniformDye={
  cabDriver:0x2d5369,busDriver:0x65c4c6,firefighter:0x314051,medic:0xf0f2df,
  engineer:0xf69237,pilot:0x233151,sailor:0x27528a,garageClerk:0x38254a,
  campaigner:0xe86f2c,pressDriver:0xe86f2c,student:0x2b5574,director:0x151929,analyst:0x72c6d2,sonar:0x1b4965,
  security:0x313747,conductor:0x315449,host:0x8e3452,guardPool:0xd73d2c,researcher:0xeaf7fa,attendant:0x307780
}
export function dressCrew(job,{orb,box,disc},near,egg=false){
  const shirt=uniformDye[job]
  if(!shirt)return
  const fire=job==='firefighter',plant=job==='engineer',clinical=job==='medic'
  const cab=job==='cabDriver',bus=job==='busDriver',pilot=job==='pilot'
  const bib=(d,c,x,y,z,w,h,tilt)=>box('torso',c,x*d,y,z,w,h,.019,tilt*d,d*.52)
  if(near&&!egg){
    if(['director','analyst','sonar','researcher','security','conductor','guardPool'].includes(job)){
      const radio=job==='guardPool'||job==='security'
      box('hand-1',ink,0,.066,0,radio?.066:.167,.212,.029)
      box('hand-1',job==='director'?gold:0x52dedd,0,.088,.017,radio?.048:.134,.104,.009)
      if(radio)box('hand-1',ink,.023,.207,0,.012,.115,.012)
      else for(let i=0;i<3;i++)box('hand-1',navy,-.01,.064+.025*i,.023,.096-.016*i,.01,.004)
    }else if(job==='engineer'){
      box('hand1',navy,0,.02,0,.05,.175,.05)
      box('hand1',0xaac4cd,0,.156,0,.03,.12,.031)
      for(const d of sides)box('hand1',0xaac4cd,d*.029,.232,0,.028,.082,.034,-d*.27)
    }
  }
  if(['director','security','analyst','sonar','conductor','host','guardPool'].includes(job)){
    const trim=job==='director'||job==='host'||job==='conductor'?gold:job==='guardPool'?0xffdc46:white
    disc('head',shirt,1.494,.036,.181,.211,.089)
    disc('head',trim,1.475,.034,.2,.209,.019)
    if(job!=='host')orb('head',ink,0,1.458,.19,.171,.018,.13)
    for(const d of sides)bib(d,trim,.147,.97,.306,.032,.215,-.57)
    box('torso',trim,0,.845,.355,.121,.134,.022)
    box('torso',ink,0,.861,.371,.094,.036,.012)
    if(job==='sonar')for(const d of sides)orb('head',navy,d*.224,1.314,.014,.05,.09,.083)
    if(job==='guardPool')for(const d of sides)box('torso',white,0,.87,-.335,d===1?.24:.084,d===1?.084:.24,.032)
  }else if(job==='campaigner'||job==='pressDriver'){
    const cream=0xfff5e1,green=0x1f5b4f
    disc('head',shirt,1.49,.042,.17,.202,.07)
    orb('head',green,0,1.461,.188,.197,.019,.134)
    for(const d of sides)bib(d,green,.151,.969,.306,.044,.196,-.43)
    box('torso',cream,0,.829,.352,.143,.114,.023)
    box('torso',green,0,.846,.368,.117,.026,.012)
    box('torso',cream,0,.86,-.307,.33,.084,.051)
    if(job==='pressDriver')return
    // Two split tails share the moving flag bone at both detail levels.
    box('hand1',cream,0,.19,0,.019,.69,.019)
    box('pennant',shirt,.148,0,0,.308,.17,.013)
    box('pennant',cream,.154,-.047,.002,.313,.032,.017,.09)
    box('pennant',green,.255,.055,.002,.094,.052,.019)
    for(const s of sides){
      const dye=s>0?green:shirt
      box('pennant',dye,.362,s*.048-.014,0,.141,.042,.009,-.19)
      box('pennant',dye,.48,s*.048-.018,0,.117,.035,.008,.16)
      box('pennant',dye,.574,s*.048-.022,0,.09,.025,.007,-.32)
    }
    if(near)box('pennant',cream,.075,.041,.002,.066,.053,.021,.55)
  }else if(job==='student'){
    for(const d of sides)bib(d,ink,.2,.93,.28,.052,.268,-.12)
    box('torso',navy,0,.826,-.342,.445,.45,.215)
    box('torso',0x578698,0,.754,-.47,.364,.204,.092)
    box('torso',gold,0,.829,-.518,.331,.019,.01)
    box('torso',white,0,.952,-.454,.104,.074,.012)
  }else if(job==='researcher'){
    for(const d of sides)bib(d,teal,.15,.968,.309,.035,.172,-.61)
    bib(-1,navy,.196,.891,.31,.104,.094,0)
    bib(-1,teal,.196,.902,.324,.081,.021,0)
    for(const d of sides)box('torso',white,.15*d,.642,.244,.194,.209,.085,0,.38*d)
  }else if(job==='attendant'){
    disc('head',navy,1.506,.04,.178,.2,.068)
    orb('head',shirt,0,1.473,.181,.179,.016,.135)
    for(const d of sides)bib(d,gold,.167,.978,.301,.041,.203,-.55)
    box('torso',white,0,.843,.35,.104,.115,.016)
  }else if(fire||plant){
    // The shallow brim sits above the eyelids and leaves the face exposed.
    const lamp=fire?0xd63a26:0xffb523
    orb('head',lamp,0,1.461,.031,.205,.1,.203)
    disc('head',lamp,1.467,.046,.219,.224,.022)
    disc('head',fire?gold:white,1.478,.046,.213,.216,.01)
    for(const d of sides){
      bib(d,fire?gold:white,.193,.937,.282,.054,.218,-.216)
      box('torso',fire?gold:white,d*.13,.886,-.276,.061,.281,.019,-d*.7,-d*.43)
      if(near)orb('head',fire?0xb22e22:0xe5812c,d*.068,1.498,.031,.019,.064,.151)
    }
    if(fire){
      box('head',gold,0,1.51,.228,.068,.068,.014,Math.PI/4)
      box('head',ink,0,1.51,.237,.042,.042,.008,Math.PI/4)
    }else{
      // Ear defenders and an ID pocket distinct from port high-vis vests.
      for(const d of sides)orb('head',ink,d*.208,1.307,.061,.044,.077,.069)
      bib(-1,navy,.197,.927,.299,.102,.067,0)
      bib(-1,white,.197,.927,.312,.072,.021,0)
    }
  }else if(clinical){
    for(const d of sides)bib(d,teal,.176,.949,.295,.033,.217,-.274)
    disc('head',teal,1.485,.047,.177,.183,.042)
    // A six-point medical star on a contrasting circular badge.
    orb('torso',navy,-.195,.951,.298,.069,.066,.03)
    for(let i=-1;i<=1;i++)box('torso',white,-.195,.951,.328,.019,.098,.012,i*Math.PI/3,-.39)
    box('torso',teal,0,1.069,.28,.103,.022,.024)
  }else if(cab||bus||pilot){
    const band=cab?gold:bus?teal:navy
    disc('head',band,1.529,.043,.198,.183,.095)
    disc('head',bus?navy:ink,1.496,.043,.204,.199,.035)
    orb('head',ink,0,1.477,.195,.173,.013,.135)
    for(const d of sides){
      bib(d,bus?white:band,.137,.991,.303,.045,.15,-.62)
      if(pilot){
        orb('head',ink,d*.212,1.339,.039,.038,.067,.061)
        box('torso',gold,d*.263,.998,.171,.099,.024,.164,-d*.433,d*.22)
        box('head',gold,d*.067,1.536,.233,.112,.021,.014,d*.288,d*.326)
      }
    }
    if(cab){
      for(let i=-3;i<=3;i++)box('head',i%2?ink:white,i*.033,1.526,.244-.0026*i*i,.033,.029,.012,0,i*.169)
    }else if(bus){
      box('head',white,0,1.529,.243,.106,.05,.013)
      box('head',navy,0,1.531,.253,.082,.022,.01)
      for(const d of sides)orb('head',white,d*.032,1.513,.257,.009,.009,.008)
      bib(-1,navy,.18,.927,.319,.107,.065,0)
      bib(-1,white,.18,.927,.331,.086,.029,0)
    }else{
      orb('head',gold,0,1.529,.238,.028,.023,.012)
      box('head',ink,-.212,1.277,.128,.017,.024,.19,0,.165)
    }
  }else if(job==='sailor'){
    disc('head',white,1.503,.046,.193,.171,.089)
    disc('head',navy,1.482,.046,.194,.194,.031)
    for(const d of sides)bib(d,white,.111,1.022,.286,.051,.185,-.731)
    box('torso',0xb93c37,0,.958,.338,.062,.083,.014,.28)
    box('head',gold,0,1.502,.242,.018,.056,.013)
    box('head',gold,0,1.507,.242,.049,.011,.014)
    for(const d of sides)box('head',gold,d*.021,1.481,.242,.045,.014,.012,d*.56)
  }else{
    for(const d of sides)bib(d,white,.109,1.033,.295,.098,.069,-.577)
    box('torso',gold,0,1.002,.317,.079,.071,.025,Math.PI/4)
    bib(1,gold,.191,.969,.291,.099,.027,0)
    if(near)for(const d of sides)box('torso',0xe5dfcf,.181+.027*d,.954,.295,.013,.076,.012,d*.228,.51)
  }
}
