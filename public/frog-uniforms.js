// Uniforms fit the existing milk-frog rig. Use its head and jacket bones
// for every patch, strap and visor, including the reduced distance mesh.
const white=0xf6f5ea,gold=0xf3bd38,navy=0x203355,ink=0x101c30,teal=0x06aa9c
const sides=[-1,1]
export const uniformDye={
  cabDriver:0x2d5369,busDriver:0x65c4c6,firefighter:0x314051,medic:0xf0f2df,
  engineer:0xf69237,pilot:0x233151,sailor:0x27528a,garageClerk:0x38254a
}
export function dressCrew(job,{orb,box,disc},near){
  const shirt=uniformDye[job]
  if(!shirt)return
  const fire=job==='firefighter',plant=job==='engineer',clinical=job==='medic'
  const cab=job==='cabDriver',bus=job==='busDriver',pilot=job==='pilot'
  const bib=(d,c,x,y,z,w,h,tilt)=>box('torso',c,x*d,y,z,w,h,.019,tilt*d,d*.52)
  if(fire||plant){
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
