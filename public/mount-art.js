import {hingeReach,ringHeight,hardpoints,boreLength,auxiliary} from './mount-data.js'
import {red} from "./coach.js"
import {sides,parts,carbon,dark,enamel,amber,steel,cyan,gold,white,disc,Y,loft,hull,tube} from './utility-kit.js'

const olive=0x434b3c,sand=0x948363,black=0x272b28,clay=0x79604b
const {sin,cos,min,max,PI}=Math

// Twin peaks and a split gold line, stamped directly on both cheek plates.
function badge(m,x,y,z,r){
  const mark=(u,v)=>[x,y+r*v,z+u*r]
  for(const u of [-.44,.21]){
    m.face(white,[mark(u-.52,-.32),mark(u,.78),mark(u+.16,.43),mark(u-.21,-.32)])
    m.face(white,[mark(u,.78),mark(u+.52,-.32),mark(u+.21,-.32),mark(u-.16,.43)])
  }
  for(const s of sides)m.face(gold,[mark(s*.08,-.54),mark(s*.88,-.54),mark(s*.828,-.73),mark(s*.08,-.73)])
}

// Use the same immutable streams as the body. None of the bins, appliqué
// tiles, lenses, guards, paint chips or roof vents need separate draw calls.
export function tankKit(m,t,b){
  const [,y,,pin,length]=hardpoints.tank
  disc(m,black,0,1.68,0,2.088,.36,2.088)
  disc(m,steel,0,1.858,0,2.128,.054,2.128)
  disc(m,carbon,0,1.858+ringHeight/2,0,2.03,ringHeight,2.03)
  disc(m,steel,0,1.858+ringHeight,0,2.128,.054,2.128)
  disc(t,olive,0,1.944,0,2.161,.14,2.161)
  for(const j of sides){
    const p=(x,y,z)=>[j*x,y,z]
    // Three slanted blocks over the cheeks. Their lower edges clear the
    // driver's vision blocks even at full traverse, including in reverse.
    for(let i=0;i<3;i++){
      const z=.009+i*.325,x=1.188-.127*i
      const plate=(x0,y0,z0)=>p(x+x0,y0,z+z0)
      const outside=[plate(.17,1.963,0),plate(.044,1.963,.308),plate(-.109,2.394,.274),plate(.039,2.453,0)]
      const inside=outside.map(([u,v,w])=>[u-j*.193,v-.029,w])
      t.skin(black,[outside.concat([outside[0]]),inside.concat([inside[0]])])
      t.face([olive,sand,0x626b4e][i],outside)
      t.rail(steel,plate(.035,2.443,.008),plate(-.109,2.38,.258),.017)
    }
    t.add(black,1.357*j,2.201,-.681,.092,.486,1.334)
    t.add(0x6c7351,1.408*j,2.22,-.688,.027,.374,1.252)
    badge(t,1.423*j,2.226,-.737,.196)
    for(const z of [-1.235,-.142])for(const h of [2.078,2.357])t.add(steel,1.427*j,h,z,.029,.047,.051)
    // Recessed binocular sights, separated by plated bearings and a split hood.
    t.add(black,j*.541,2.39,.514,.32,.262,.538)
    t.add(0x16212b,j*.541,2.391,.798,.287,.202,.041)
    t.add(j>0?0x5899ab:0x933b26,j*.541,2.395,.821,.205,.118,.012)
    t.add(white,j*.563,2.428,.829,.103,.016,.004)
    t.add(olive,j*.541,2.539,.577,.349,.059,.608)
    t.add(black,j*.406,y,pin+.26,.113,.488,.629)
    disc(t,steel,j*.231,y,pin,.27,.462,.27,0,0,Y)
    disc(t,steel,j*.465,y,pin+.161,.266,.032,.266,0,0,Y)
    disc(t,black,j*.495,y,pin+.161,.164,.048,.164,0,0,Y)
    // Armoured locker, air louvers and tied canvas across the bustle.
    t.add(0x33392d,j*.592,2.184,-2.682,1.077,.414,.275)
    for(let i=0;i<3;i++)t.add(olive,j*.592,2.063+i*.094,-2.826,.991,.064,.051,-.209)
    disc(t,0x796c51,j*.629,2.416,-2.382,.279,.911,.279,0,0,Y)
    for(const x of [.303,.899])disc(t,black,j*x,2.416,-2.382,.29,.063,.29,0,0,Y)
    t.rail(steel,p(.148,2.426,-2.714),p(1.087,2.426,-2.714),.03)
    // Segmented skirt flanges, mud splatter and exposed wear on the leading edge.
    for(let i=0;i<9;i++){
      const q=-2.93+i*.665
      m.add(black,j*1.65,.639,q,.04,.085,.637)
      for(let k=0;k<4;k++){
        const h=.035+.072*(.5+.5*sin(i*4+j+k*11)),z=q-.29+.157*k
        m.face(k%2?clay:0x4d4437,[p(1.673,.602,z),p(1.674,.645+h,z+.063),p(1.674,.663,z+.133),p(1.673,.602,z+.151)])
      }
      m.rail(i%3===0?sand:steel,p(1.655,1.396,q-.27),p(1.655,1.396,q+.017),.016)
    }
    tube(m,black,[p(1.034,.994,3.258),p(1.034,1.192,3.228),p(1.476,1.192,3.193),p(1.476,.958,3.229)],.029)
    for(const x of [1.19,1.337])m.rail(steel,p(x,.973,3.244),p(x,1.196,3.225),.023)
    m.add(olive,j*1.345,1.549,-2.366,.524,.196,1.285)
    for(const z of [-2.821,-1.939])m.add(black,j*1.349,1.569,z,.536,.199,.077)
    disc(m,steel,j*1.273,.858,-3.313,.244,.191,.244,Y)
    disc(m,dark,j*1.273,.858,-3.413,.191,.022,.191,Y)
  }
  hull(t,olive,[[-2.649,.967,2.144,2.349],[-1.12,1.025,2.229,2.423],[.318,.84,2.255,2.389]],0,.083)
  // The mantlet follows elevation. The sleeve and brake retract with the bore.
  loft(b,black,[[-.218,0,.282,.249],[.02,0,.38,.319],[.815,0,.29,.278],[.912,0,.212,.212]],0,12)
  for(const z of [1.127,1.26,1.393,1.526,1.659])disc(t,olive,0,y,z,.357,.069,.357,Y)
  for(const z of [1.19,1.293])disc(b,sand,0,0,z,.278,.071,.278,Y)
  loft(b,black,[[length-.448,0,.129,.129],[length-.337,0,.189,.159],[length-.044,0,.189,.159],
    [length,0,.166,.141],[length,0,.105,.105],[length-.12,0,.105,.105]],0,12)
  for(const j of sides)for(let i=0;i<3;i++)b.add(dark,j*.183,0,length-.286+i*.093,.015,.123,.053,.2)
}

export function roofMount({kind,m,moving}){
  const heavy=kind==='apc',[x,y,z,pin,length]=hardpoints[kind]
  const tint=({apc:0x585e49,storm:0x405465,falcon:0x4d6364,tractor:0x443e62})[kind]??0x716d50
  const base=heavy?2.606:2.358
  if(!heavy){
    for(const j of sides){
      m.add(olive,j*.581,2.465,z,.118,.276,1.079)
      m.add(black,j*.524,2.609,z,.199,.053,1.119)
      for(const q of [-.68,-.145])m.add(steel,j*.633,2.519,q,.059,.146,.077)
      m.add(tint,j*.614,1.876,-2.649,.472,.585,.115)
      m.add(black,j*.612,1.881,-2.711,.502,.082,.034)
      for(const k of sides)m.rail(olive,[j*.612,1.883,-2.717],[j*(.611+.188*k),2.11,-2.717],.037)
    }
    m.add(black,0,2.653,z,1.337,.093,.852)
  }else{
    for(const j of sides){
      m.add(black,j*.869,1.73,-3.657,.127,1.306,.07)
      for(let i=0;i<3;i++)m.add(0xebb651,j*.87,1.579+i*.19,-3.697,.114,.067,.013,0,0,j*.47)
    }
  }
  disc(m,carbon,x,(base+y-.183)/2,z,heavy?.665:.542,y-.183-base,heavy?.665:.542)
  disc(m,steel,x,y-.207,z,heavy?.812:.591,.052,heavy?.812:.591)
  const t=moving('turret',[x,y,z]),b=moving('barrel',[0,0,pin],'turret')
  const rail=moving('slide',[0,0,0],'turret')
  const w=heavy?.496:.355
  // A flared bearing links the armoured cheeks to the roof ring.
  disc(t,tint,0,-.265,0,w*2.16,.172,w*2.16)
  for(const s of sides){
    t.add(tint,s*w*.72,-.395,-.03,.144,.365,.589,0,0,s*-.22)
    t.add(steel,s*w*.886,-.36,-.05,.044,.105,.268)
  }
  // Broad rotating receiver, short tapered cheeks and a narrower telescopic
  // guard to the forward trunnion. Leave the pitching end independent.
  hull(t,tint,[[-.56,w*.71,-.168,.009],[-.34,w,-.19,.178],[.22,w,-.176,.155],
    [.54,w*.73,-.135,.12],[.84,w*.48,-.105,.09]],0,.055)
  const sleeve=heavy?.145:.116
  loft(rail,carbon,[[.74,0,sleeve,sleeve],[1,0,sleeve*1.16,sleeve],
    [pin-.37,0,sleeve*.8,sleeve*.8],[pin,0,sleeve,sleeve]],0,10)
  for(const f of [.31,.63,.91])disc(rail,steel,0,0,pin*f,sleeve*2.28,.058,sleeve*2.28,Y)
  for(const s of sides){
    rail.rail(tint,[s*w*.53,-.064,.61],[s*sleeve,-.038,pin-.18],.055,.084)
    rail.add(black,s*.137,0,pin-.082,.057,.172,.228)
    for(let n=0;n<4;n++)t.add(carbon,s*w*.87,.092,.255+n*.06,.058,.066,.024,-.26)
  }
  for(const j of sides){
    const c=j*w
    t.add(black,c,0,-.149,.104,.346,.66)
    t.add(tint,c+j*.07,.018,-.155,.039,.259,.596)
    badge(t,c+j*.091,.019,-.139,.131)
    disc(rail,steel,j*.155,0,pin,.212,.082,.212,0,0,Y)
    if(heavy){
      t.add(black,j*.277,.103,.134,.156,.216,.406)
      for(let i=0;i<2;i++)t.add(i?0x8fbfbf:0x372e24,j*.277,.063+i*.087,.343,.122,.063,.023)
    }else{
      t.rail(olive,[j*.243,0,.287],[j*.343,.244,.246],.046)
      t.add(tint,j*.315,.117,.32,.247,.311,.051,.165,j*.342)
      t.add(steel,j*.315,.291,.319,.254,.044,.048,0,j*.342)
    }
  }
  t.add(carbon,.178,.18,-.274,.169,.229,.276)
  t.add(0x79a0bc,.177,.211,-.119,.123,.086,.04)
  t.add(black,-.34,.286,-.385,.021,.453,.021)
  t.add(amber,-.34,.518,-.385,.029,.049,.029)
  if(kind==='falcon'){
    for(const side of sides){
      const u=side*.19
      b.add(tint,u,0,.128,.298,.281,.44)
      loft(b,carbon,[[.24,0,.113,.109],[.51,0,.088,.088],[1.63,0,.058,.058],
        [1.69,0,.083,.083],[length,0,.083,.083],[length,0,.047,.047],[length-.08,0,.047,.047]],u,10)
      for(const z of [.42,.62,1.18,1.67])disc(b,steel,u,0,z,.18,.046,.18,Y)
      b.add(black,side*.327,0,.123,.227,.126,.203)
      b.add(steel,side*.48,0,.28,.23,.23,1.2)
      b.add(red,side*.48,0,.89,.12,.12,.03)
    }
    return
  }
  if(kind==='tractor'){
    for(let j=0;j<16;j++){
      const a=j*PI/8
      b.add(0xae72ff,.28*cos(a),.28*sin(a),1.22,.084,.12,.21,0,0,a)
      b.add(carbon,.36*cos(a),.36*sin(a),1.12,.09,.16,.43,0,0,a)
    }
  }
  const r=heavy?.078:.042
  loft(b,black,[[-.169,0,.117,.117],[.243,0,.115,.115],[.325,0,r,r],[length,0,r*.71,r*.71]],0,10)
  const guard=heavy?.91:.71
  loft(b,tint,[[.174,0,.126,.124],[.313,0,.123,.12],[guard,0,r*1.64,r*1.62]],0,8)
  for(let i=0;i<2;i++)disc(b,steel,0,0,guard+.032+i*.1,r*2.32,.041,r*2.32,Y)
  for(const s of sides)for(let n=0;n<4;n++){
    const z=.337+n*(guard-.34)/4
    b.add(carbon,s*(.123+(.337-z)*(.123-r*1.64)/(guard-.31)),0,z,.012,.052,.051)
  }
  if(heavy)for(const j of sides)b.add(tint,j*.086,0,.614,.046,.106,.874)
  loft(b,carbon,[[length-.222,0,r,r],[length-.187,0,r*1.34,r*1.34],[length,0,r*1.31,r*1.31],[length,0,.016,.016]],0,10)
  disc(b,dark,0,0,length-.018,r*1.678,.019,r*1.678,Y)
}

// A chin pod on the jets, a compact rail on the bike. Only the short
// traversing assembly moves, keeping its static fairing in the hull batch.
export function chinPod(kind,m,part){
  const [x,y,z,,length]=hardpoints[kind],bike=kind==='hoverbike'||kind==='jetpack'
  const tone=kind==='jet'?0x225e92:kind==='vtol'?0x529d9c:bike?0x713de8:0x565860
  const paired=kind==='jetpack'||['jet','stealth','vtol','mirage'].includes(kind)
  const w=bike?.074:kind==='skycar'?.091:kind==='stealth'?.213:.164
  // A vertical bearing connects the fixed belly to the yaw joint.
  const rise=({heli:.61,tandem:.82,bizjet:.83,ufo:.56,jet:.54,stealth:.61,vtol:.82,mirage:.48,b2:.49})[kind]??(bike?.22:.39)
  if(kind==='voidwalker'){
    m.rail(steel,[0,.897,4.83],[0,.5175,5.313],.1495,.1035)
  }else if(kind==='ufo'){
    // The emitter tracks the outer rim, clear of the cabin in either hemisphere.
    const cradle=parts(),pin=hardpoints[kind][3]
    cradle.rail(carbon,[0,0,2.18],[0,0,pin],.12,.097)
    for(const side of sides)cradle.add(cyan,side*.09,0,2.365,.025,.052,.2)
    part('rimBearing',cradle,[x,y,z])
  }else if(kind==='skycar'){
    m.rail(carbon,[0,.54,2.23],[0,y+.1,2.45],.15,.075)
  }else{
    for(const u of paired?[-x,x]:[x]){
      m.rail(carbon,[u,y+.035,z],[u,y+rise,z],w*.49,paired?w*.44:w*1.12)
      if(paired){
        disc(m,steel,u,y+.18,z,w*.37,.06,w*.37)
        m.add(tone,u,y+rise*.77,z-.14,w*1.2,rise*.48,.36)
        m.add(cyan,u,y+rise*.77,z+.044,w*.85,.042,.014)
      }else disc(m,steel,u,y+.095,z,w*1.17,.075,w*1.17)
    }
  }
  if(kind==='hovercar')m.rail(carbon,[0,.59,1.93],[0,y+.14,z-.03],.14,.075)
  if(kind==='hoverbike')m.rail(steel,[.139,.44,.83],[x,y+rise*.9,z],.087,.068)
  if(kind==='jetpack')for(const u of [-x,x])m.rail(steel,[u,.98,-.16],[u,y+rise*.8,z],.068,.063)
  const t=parts(),r=w*.313
  if(kind==='skycar'){
    const base=parts()
    base.rail(steel,[0,0,0],[0,.09,-.21],.074,.08)
    part('bearing',base,[x,y,z])
  }
  if(kind==='voidwalker'){
    t.add(0xac83ff,0,0,0,.22,.18,.21)
    t.add(carbon,0,0,.07,.86,.13,.16)
    for(const side of sides){
      t.add(0x6945a9,side*.4485,0,length/2,.167,.161,length)
      t.add(cyan,side*.4485,.082,length*.55,.092,.023,length*.8)
    }
    part('turret',t,[x,y,z])
    return
  }
  loft(t,steel,[[-.06,0,w*.661,w*.683],[length*.186,0,w*.627,w*.598],[length*.238,0,r,r],[length-.012,0,r*.84,r*.84]],0,10)
  if(!bike&&kind!=='ufo'&&kind!=='ufo2'){
    // Rounded gimbal under a body-coloured fairing, with two swept lugs.
    disc(t,carbon,0,0,0,w*1.35,w*1.58,w*1.35,0,0,Y)
    for(const side of sides){
      t.add(tone,side*w*.535,0,length*.113,w*.49,w*.86,length*.293)
      t.add(dark,side*w*.795,0,length*.079,w*.052,w*.33,length*.122)
    }
  }
  for(let i=0;i<3;i++)disc(t,carbon,0,0,length*(.321+.113*i),r*2.632,length*.045,r*2.632,Y)
  loft(t,black,[[length*.732,0,r,r],[length*.781,0,r*1.53,r*1.53],[length,0,r*1.41,r*1.41],[length,0,.008,.008]],0,10)
  disc(t,dark,0,0,length-.007,r*1.885,.009,r*1.885,Y)
  if(kind==='vtol'){
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5,u=cos(a)*.065,h=sin(a)*.065
      t.rail(steel,[u,h,.172],[u,h,length*.961],.026)
    }
  }else if(kind==='stealth'||kind==='hovercar'||bike){
    // Flush launcher with an open polygonal lip, leaving the bore centre clear.
    if(bike){
      disc(t,carbon,0,0,.021,.116,.125,.116,0,0,Y)
      for(const s of sides)t.add(tone,s*.051,0,.08,.024,.069,.161)
    }
    const radius=r*1.784
    loft(t,bike?tone:carbon,[[.047,0,w*.653,w*.681],[.153,0,radius,radius],[length,0,radius,radius],
      [length,0,radius*.69,radius*.69],[length-.06,0,radius*.69,radius*.69]],0,8)
    for(const s of sides)t.add(bike?cyan:steel,radius*s,0,length*.63,.015,.025,length*.5)
  }
  if(paired){
    part('leftChain',t,[-x,y,z])
    part('rightChain',t,[x,y,z])
  }else part('turret',t,[x,y,z])
}

// Recoil is measured along the pitched bore, not the hull's forward axis.
// Never change the breech pivot when retracting around a nearby obstacle.
export function aimBarrel(mesh,v,kind,air=false){
  const coax=mesh.name==='coax'
  const [x,y,z,,length]=coax?auxiliary:hardpoints[kind]
  const pin=hingeReach(kind,v.elevation)
  const yaw=air?v.turret||0:0,pitch=v.elevation||0
  const tip=boreLength(v.kind?v:{...v,kind},coax)
  const extension=max(0,min(1,v.extension??1)),back=length*extension-tip
  mesh.rotation.set(-pitch,yaw,mesh.rotation.z,'YXZ')
  const retreat=back*cos(pitch)-(air?pin:0)
  mesh.position.set(x-sin(yaw)*retreat,(air||kind==='tank'?y:0)-back*sin(pitch),(air?z:pin)-cos(yaw)*retreat)
  mesh.scale.z=extension
  mesh.visible=tip>0
}
