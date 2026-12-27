import * as T from 'three'
import {fleetCraft} from './fleet-craft-art.js'
import {newCraft} from './fleet-craft-data.js'
import {parts,finish,chrome,carbon,rubber,dark,ice,cyan,red,amber,enamel} from './coach.js'
import {craftSpecs as craftStats,craftPanes,vehiclePose} from './rules.js'

const {sin,cos,PI,abs,max,min}=Math
const tau=2*PI,half=PI/2,sides=[-1,1]
const white=0xe8eff9,brass=0xe5b675,steel=0x4f637d,ink=0x162336
const liveries={
  heli:0xff6816,jet:0xb2bed0,boat:0xba1127,hoverbike:0x7c21db
}
const sweep=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const circle=(n,fn)=>sweep(n,t=>fn(cos(t*tau),sin(t*tau)))
const mix=(a,b,t)=>a+(b-a)*t
const shell=(b,color,profiles,n=18)=>b.skin(color,profiles.map(([z,y,w,h])=>
  circle(n,(a,q)=>[w*a,y+h*q,z])))
const tube=(b,color,x,y,profile,n=18)=>b.skin(color,profile.map(([z,r])=>
  circle(n,(a,q)=>[x+a*r,y+q*r,z])))
const ring=(b,color,x,z,profile,n=20)=>b.skin(color,profile.map(([y,r])=>
  circle(n,(a,q)=>[x+a*r,y,z+q*r])))
function chain(b,color,points,width,height=width){
  for(let i=1;i<points.length;i++)b.rail(color,points[i-1],points[i],width,height)
}
function edge(b,pane,columns,color=carbon,width=.042){
  const {points}=pane
  const last=points.length-columns
  for(const start of [0,last])chain(b,color,points.slice(start,start+columns),width)
  for(const offset of [0,columns-1])chain(b,color,points.filter((_,i)=>i%columns===offset),width)
}
function cockpit(b,kind){
  const {seatX,seatY:y,seatZ:z,seats}=craftStats[kind]
  const boat=kind==='boat',jet=kind==='jet'
  const trim=boat?0x8a1626:carbon,seat=boat?0xe32941:jet?0x536151:0xc28753
  for(let i=0;i<seats;i++){
    const x=seatX*(i?1:-1)
    b.skin(trim,sweep(10,k=>{
      const f=k*2-1,q=f*f
      const u=x+f*.327
      return [[u,y-.128,z+.328],[u,y-.063,z+.365],[u,y+.045*q,z+.293],
        [u,y+.058*q,z-.303],[u,y+.096,z-.403+.063*q],[u,y+.562,z-.457+.084*q],
        [u,y+.679-.088*q,z-.502],[u,y+.653-.085*q,z-.59],[u,y-.123,z-.492]]
    }))
    b.skin(seat,sweep(7,k=>{
      const h=.107+k*.453,d=z-.385-k*.045
      return [[x-.256,y+h,d],[x,y+h,d+.034],[x+.256,y+h,d]]
    }))
    b.add(boat?seat:ink,x,y+.736,z-.479,.331,.211,.127,-.09)
    if(boat&&i)continue
    b.add(carbon,x,y+.423,z+.71,.715,.221,.264,-.205)
    b.add(dark,x,y+.505,z+.58,.516,.229,.055,-.205)
    b.add(0x19445b,x,y+.511,z+.552,.451,.183,.015,-.205)
    for(let j=0;j<7;j++)b.add(j===4?amber:cyan,x+(j-3)*.055,y+.499+.025*sin(j),z+.54,.031,.026+.016*cos(j),.012)
    if(boat){
      tube(b,chrome,x,y+.551,[[z+.386,.177],[z+.435,.173],[z+.435,.146],[z+.386,.147],[z+.386,.177]])
      for(let j=0;j<3;j++)b.rail(chrome,[x,y+.551,z+.419],
        [x+.159*sin(j*tau/3),y+.551+.159*cos(j*tau/3),z+.399],.021,.023)
    }else{
      b.rail(dark,[x,y-.09,z+.343],[x,y+.439,z+.464],.052,.061)
      b.add(rubber,x,y+.497,z+.456,.152,.159,.083,-.172)
      b.add(red,x,y+.577,z+.432,.048,.023,.036)
    }
  }
}

function helicopter(b,panes,part){
  // The lower cabin, roof and windscreen share their boundary vertices.
  const front=panes[0].points
  const back=(w,h,d)=>sweep(16,t=>[w*cos(PI*t),h,.3-d*sin(PI*t)])
  const rim=[...front.slice(0,13),...back(1.04,1.23,2.13),front[0]]
  b.skin(enamel,[[.23,.08],[.259,.61],[.379,.812],[.603,.961],[.98,1.036],[1.212,1.004],[1.23,1]]
    .map(([y,r])=>rim.map(([x,,z])=>[x*r,y,.3+(z-.3)*r])))
  b.skin(carbon,[[.737,.998],[.89,1.024],[.948,1.036]]
    .map(([y,r])=>rim.map(([x,,z])=>[x*r,y-.073*(z-.3),.3+(z-.3)*r])))
  b.skin(enamel,[back(1.04,1.23,2.13),back(1.017,1.537,1.84),back(.945,1.917,1.592),back(.85,2.115,1.298)])
  b.face(ink,[[-1.04,1.23,.3],[-.85,2.115,.3],[.85,2.115,.3],[1.04,1.23,.3]])
  const crown=[...front.slice(-13),...back(.85,2.115,1.298),front.at(-13)]
  b.skin(ink,[[1,0],[1.017,.03],[.877,.11],[.595,.157],[0,.184]].map(([r,h])=>
    crown.map(([x,y,z])=>[x*r,mix(2.115,y,r)+h,.3+(z-.3)*r])))
  edge(b,panes[0],13,ink,.067)
  chain(b,ink,front.filter((_,j)=>j%13===6),.049)
  for(const s of sides){
    const i=s<0?1:2
    edge(b,panes[i],2,enamel,.043)
    b.rail(ink,[s*1.046,1.23,.721],[s*.858,2.116,.722],.057,.035)
    b.add(chrome,s*1.079,1.071,.989,.026,.042,.23)
    b.add(s>0?red:cyan,s*1.078,1.165,1.74,.068,.068,.207)
    for(const z of [-.357,1.932]){
      b.rail(steel,[s*.602,.492,z],[s*1.025,.069,z-.126],.1,.091)
      b.rail(chrome,[s*.697,.415,z],[s*.985,.103,z+.078],.036,.042)
    }
    chain(b,ink,[[s*1.025,.125,-.986],[s*1.025,.055,-.757],[s*1.025,.055,2.516],
      [s*1.025,.138,2.831],[s*1.025,.229,2.964]],.104,.107)
    tube(b,steel,s*.434,1.869,[[-1.624,.139],[-1.414,.24],[-.549,.29],[.019,.225],[.154,.19]])
    tube(b,ink,s*.434,1.869,[[-1.659,.127],[-1.666,0]])
    for(let j=0;j<5;j++)b.add(carbon,s*.91,1.535,-.363-j*.111,.046,.194,.051,-.347)
    tube(b,ink,s*.547,.849,[[2.991,.118],[3.139,.11]])
    tube(b,ice,s*.547,.849,[[3.139,.097],[3.159,0]])
  }
  tube(b,steel,0,.636,[[2.933,.203],[3.243,.185],[3.341,.122]])
  tube(b,ink,0,.636,[[3.341,.121],[3.362,.098]])
  tube(b,ice,0,.636,[[3.363,.094],[3.384,0]])
  // Tapered tail boom, swept stabilizers and a shrouded tail rotor.
  shell(b,enamel,[[-2.43,1.465,.114,.129],[-1.766,1.134,.291,.349],[-.884,1.094,.52,.47]])
  b.skin(enamel,sides.map(s=>[[.06*s,1.838,-3.228],[.06*s,2.173,-3.368],[.06*s,2.146,-3.123],
    [.06*s,1.919,-2.783],[.06*s,1.838,-3.228]]))
  b.skin(enamel,[[0,.548],[-.126,.524],[-.135,.49],[.135,.49],[.126,.524],[0,.548]].map(([x,r])=>
    circle(22,(c,d)=>[x,1.484+r*c,-2.865+r*d])))
  b.skin(ink,[[-.136,.49],[.136,.49]].map(([x,r])=>circle(22,(c,d)=>[x,1.484+r*c,-2.865+r*d])))
  b.add(white,0,2.168,-3.233,.135,.059,.278)
  b.add(red,0,2.217,-3.244,.064,.042,.115)
  b.skin(white,sweep(10,t=>{
    const x=(2*t-1)*1.156,z=-2.357-.158*abs(x)
    return [[x,1.339,z-.196],[x,1.364,z],[x,1.307,z+.259],[x,1.311,z-.196],[x,1.339,z-.196]]
  }))
  ring(b,dark,0,0,[[2.112,.312],[2.386,.278],[2.406,.139],[2.561,.13]])
  ring(b,chrome,0,0,[[2.412,.079],[2.687,.079],[2.689,0]])
  const rotor=parts()
  for(let j=0;j<4;j++){
    const a=j*half
    const point=(r,w,h)=>[r*cos(a)+w*sin(a),h,r*sin(a)-w*cos(a)]
    const blade=(r,w,h)=>[point(r,-w,h-.034),point(r,-w*.6,h+.052),point(r,w,h+.021),point(r,-w,h-.034)]
    rotor.skin(steel,[blade(.08,.067,.014),blade(.457,.123,0),blade(2.836,.136,.012),blade(3.111,.121,.032)])
    rotor.skin(brass,[blade(3.111,.121,.032),blade(3.38,.098,.051)])
    rotor.rail(white,point(.529,-.113,.018),point(3.21,-.113,.042),.019,.025)
    rotor.rail(chrome,[0,0,0],point(.481,0,.005),.051,.056)
  }
  part('mainRotor',rotor,[0,2.58,0])
  const anti=parts()
  for(let j=0;j<10;j++){
    const a=j*tau/10
    anti.rail(steel,[0,0,0],[0,.422*cos(a),.422*sin(a)],.069,.061)
    anti.rail(brass,[0,.419*cos(a),.419*sin(a)],[0,.478*cos(a),.478*sin(a)],.064,.065)
  }
  part('tailRotor',anti,[0,1.484,-2.865])
  cockpit(b,'heli')
}

function jet(b,panes,part){
  const glass=panes[0],hood=glass.points
  const sections=[[-3.839,.769,.774,1.346],[-2.953,.865,.786,1.459],[-1.606,.897,.71,1.399],
    [-.698,.817,.694,1.228]]
  for(let i=0;i<19;i++){
    const [x,,z]=hood[i*15]
    sections.push([z,.705-.256*(i/18)**2,.688,1.13,abs(x)])
  }
  sections.push([3.278,.397,.749,1.046],[3.487,.331,.787,.998],[3.843,.163,.846,.944],[4.09,.003,.879,.879])
  const row=([z,w,h,top,frame=0],s)=>{
    const taper=min(1,(4.09-z)/1.043)
    return [[frame*s,top,z],[s*max(w*.8,frame),top-.039*taper,z],
      [s*w,h+.127*taper,z],[s*w*.946,h-.131*taper,z],[s*.633*w,h-.29*taper,z],[0,h-.377*taper,z]]
  }
  for(const s of sides){
    b.skin(enamel,sections.slice(0,-2).map(p=>row(p,s)))
    b.skin(ink,sections.slice(-3).map(p=>row(p,s)))
    chain(b,ink,hood.filter((_,j)=>j%15===(s<0?0:14)),.049)
    // Leading edge extensions flow into swept, two-surface cranked wings.
    const rib=(u,z0,z1,h)=>{
      const x=u*s,t=mix(z0,z1,.695)
      return [[x,h,z0,.67],[x,h+.053,mix(z0,z1,.11),.96],[x,h+.091,t,1.085],
        [x,h+.021,z1,1.13],[x,h-.035,t,.62],[x,h-.031,z0,.58],[x,h,z0,.67]]
    }
    b.skin(enamel,[rib(.51,-2.377,2.018,.736),rib(.991,-2.357,.964,.713),
      rib(1.695,-2.294,.188,.681),rib(3.15,-2.187,-1.257,.613),rib(3.284,-2.14,-1.364,.597)])
    b.skin(steel,[rib(.576,-3.875,-2.263,.838),rib(1.43,-3.729,-2.731,.793),rib(1.886,-3.658,-3.171,.745)])
    b.rail(ink,[s*.944,.786,-2.009],[s*3.237,.687,-1.884],.027,.026)
    b.rail(ink,[s*2.14,.75,-.471],[s*2.156,.697,-2.235],.017,.021)
    b.skin(ink,[rib(2.704,-2.214,-.883,.646),rib(2.806,-2.207,-.966,.642)])
    b.face(brass,[[s*1.637,.778,-.689],[s*2.289,.756,-1.328],[s*1.948,.764,-1.213],[s*1.465,.797,-.623]])
    b.rail(steel,[s*.995,.784,.986],[s*3.246,.659,-1.361],.043,.032)
    const flap=parts()
    flap.skin(enamel,[[.02,.04],[2.13,-.14]].map(([x,y])=>[[s*x,y,0],[s*x,y-.035,-.255],[s*x,y-.058,0],[s*x,y,0]]))
    part('elevon',flap,[s*.952,.782,-2.071])
    // Blue navigation stripe running from the nose to the intake shoulder.
    chain(b,0x235fd3,sections.slice(14,-2).map(p=>{
      const [x,y,z]=row(p,s)[2]
      return [x*1.008,y+.01,z]
    }),.023)
    b.face(brass,[[s*2.992,.697,-2.074],[s*3.233,.673,-2.071],[s*3.234,.701,-1.408],[s*2.99,.721,-1.176]])
    b.add(s<0?cyan:red,3.268*s,.658,-1.543,.06,.049,.191)
    // Canted fins and separate intake lips around each nacelle.
    const fin=(x,y,z,w)=>[[s*(x-.03),y,z],[s*x,y,z+w],[s*(x+.03),y,z],[s*(x-.03),y,z]]
    b.skin(enamel,[fin(.631,1.083,-3.698,1.967),fin(.937,2.066,-3.791,.931),fin(.991,2.222,-3.842,.806)])
    b.skin(steel,[fin(.991,2.222,-3.842,.806),fin(1.016,2.288,-3.859,.758)])
    for(let j=0;j<3;j++){
      const k=.031*j
      b.rail(white,[s*(.855+k),1.694+.09*j,-3.533],[s*(.822+k),1.596+.09*j,-3.061],.034,.046)
    }
    const x=s*.424,y=.892
    tube(b,steel,x,y,[[-4.066,.297],[-3.863,.342],[-3.126,.371],[-2.89,.367]])
    tube(b,carbon,x,y,[[-4.078,.298],[-4.086,.255],[-3.913,.208],[-3.891,0]])
    tube(b,amber,x,y,[[-4.065,.242],[-4.068,.216]])
    for(let j=0;j<12;j++){
      const a=tau*j/12
      b.rail(ink,[x+.299*cos(a),y+.299*sin(a),-4.072],
        [x+.347*cos(a),y+.347*sin(a),-3.862],.019,.032)
    }
    const nozzle=parts()
    tube(nozzle,cyan,0,0,[[-.7,0],[-.245,.144],[0,.204]])
    part('jetPlume',nozzle,[x,y,-4.092])
    const lip=(z,w,h)=>[[s*.542,h+.306,z],[s*w,h+.245,z],[s*(w+.053),h-.146,z-.181],
      [s*.589,h-.193,z-.158],[s*.542,h+.306,z]]
    b.skin(steel,[lip(-2.571,.887,.642),lip(-.551,.936,.578),lip(.504,.893,.556),lip(.642,.837,.583)])
    b.skin(ink,[lip(.652,.837,.583),lip(.452,.783,.582)])
    b.face(rubber,lip(.447,.788,.583).slice(0,-1))
    b.rail(chrome,[s*.619,.812,1.45],[s*.924,.797,.406],.066,.04)
    b.add(ice,s*.232,.777,3.355,.111,.071,.136)
    for(let j=0;j<5;j++)b.rail(steel,[s*.197,1.428,-2.119+.172*j],
      [s*.441,1.405,-2.172+.172*j],.054,.077)
  }
  // Narrow canopy hoop behind the pilot, leaving both sides visible.
  chain(b,carbon,hood.slice(45,60),.047)
  const gear=parts()
  for(const x of [-.765,.765,0]){
    const z=x?-1.34:2.183,r=x?.183:.14
    gear.rail(steel,[x*.678,.634,z-.163],[x,r,z],.089,.078)
    gear.rail(chrome,[x,r,z],[x*.81,.57,z+.259],.043,.049)
    gear.skin(rubber,[[0,.067],[.84,.058],[1,.036],[1,-.036],[.84,-.058],[0,-.067]].map(([d,w])=>
      circle(14,(a,c)=>[x+w,r+r*d*a,z+r*d*c])))
    gear.add(chrome,x,r,z,.165,.078,.07)
  }
  part('landingGear',gear,[0,0,0])
  cockpit(b,'jet')
}

function boat(b,panes,part){
  const spray=parts(),windscreen=panes[0]
  // V-bottom with lifting strakes, a stern swim step and a raised bow deck.
  const sections=[[-3.06,1.065,.698,.383],[-2.881,1.273,.765,.419],[-2.418,1.362,.823,.469],
    [-1.7,1.396,.86,.519],[-.62,1.399,.909,.52],[.482,1.372,.927,.494],[1.212,1.271,.948,.42],
    [1.852,1.063,.989,.273],[2.391,.754,1.052,.096],[2.828,.394,1.104,-.123],
    [3.138,.067,1.149,-.662],[3.191,.003,1.163,-1.047]]
  for(const s of sides){
    const row=(p,levels)=>{
      const [z,w,h,d]=p
      return levels.map(([f,k,l])=>[s*w*f,mix(-d,h,k),z,l])
    }
    b.skin(enamel,sections.map(p=>row(p,[[0,0,.49],[.518,.14,.736],[.674,.173,.63],
      [.795,.312,.83],[.926,.374,.87],[.987,.639,1.02],[1,.92,1.09]])))
    b.skin(white,sections.map(p=>row(p,[[.994,.611,.91],[1.001,.817,1.08],[1.002,.921,1.03]])))
    chain(b,amber,sections.slice(7,10).map(([z,w,h,d])=>[s*w*1.01,mix(-d,h,.832),z]),.028)
    b.skin(white,sections.map(p=>row(p,[[1,.92],[.992,.982],[.951,1.013],[.868,1],[.839,.964]])))
    b.skin(ink,sections.map(p=>row(p,[[1.001,.871],[1.001,.928]])))
    b.skin(white,sections.slice(6).map(p=>row(p,[[.875,1],[.6,1.025],[0,1.042]])))
    b.skin(white,sections.slice(0,7).map(p=>row(p,[[.84,.964],[.798,.568],[.739,.482]])))
    b.skin(0x975b37,sections.slice(0,7).map(p=>row(p,[[.74,.48],[0,.48]])))
    for(let j=0;j<6;j++){
      const x=(j+.3)*.163*s
      b.rail(0x623a2e,[x,.16,-2.7],[x,.169,.776],.011,.014)
    }
    const guard=sections.slice(6,11).map(([z,w,h])=>[w*s*.932,h+.174,z])
    chain(b,chrome,guard,.029)
    for(const [x,y,z] of guard)b.rail(chrome,[x,y-.19,z],[x,y,z],.025)
    b.add(s<0?cyan:red,1.344*s,.927,.824,.049,.043,.146)
    b.add(white,s*.674,.56,-2.176,.877,.193,.581)
    b.add(0xcd162d,s*.674,.764,-2.49,.861,.317,.143,-.25)
    b.add(chrome,s*.83,.618,-2.866,.337,.186,.593)
    b.skin(ink,sweep(7,t=>[[s*(.439+.379*t),.947,.866],[s*(.439+.379*t),.569,.937],
      [s*(.439+.379*t),.201,1.035]]))
    b.add(steel,s*.461,.233,-3.048,.431,.419,.259,-.16)
    for(let j=0;j<4;j++)b.add(dark,s*.461,.172+.065*j,-3.175,.341,.024,.021)
    spray.skin(ice,sweep(18,t=>{
      const u=1.07+t*1.943+sin(t*33)*.052,h=.074*sin(PI*t)+.011,z=-2.2-t*5.5
      return [[s*u,h,z,.57],[s*(u+.182),h+sin(15*t)**2*.147,z,1.17],[s*(u+.35),h,z,.64]]
    }))
  }
  b.face(white,[[-1.061,.698,-3.064],[1.061,.698,-3.064],[.922,.131,-3.064],[0,-.383,-3.064],[-.922,.131,-3.064]])
  edge(b,windscreen,11,chrome,.031)
  b.skin(white,[windscreen.points.slice(0,11),windscreen.points.slice(0,11).map(([x,,z])=>[x,.477,z-.048])])
  b.skin(0x83492d,sweep(8,t=>{
    const z=mix(1.48,2.751,t),y=.994+.135*t,w=.527-.288*t
    return [[-w,y,z],[0,y+.032,z],[w,y,z]]
  }))
  b.add(chrome,0,1.028,1.989,.051,.066,.919,-.091)
  b.rail(chrome,[-1.15,.798,-1.57],[-1.115,1.904,-1.786],.048)
  b.rail(chrome,[-1.115,1.856,-1.786],[-.938,.761,-1.858],.029)
  b.add(white,-1.113,1.929,-1.79,.047,.123,.064)
  b.add(red,-1.113,1.983,-1.79,.064,.031,.064)
  const motor=parts()
  motor.skin(ink,[[-.464,.091],[.166,.135],[.666,.174],[.714,.287],[1.22,.252],[1.335,.186],[1.377,0]]
    .map(([y,r])=>circle(16,(x,z)=>[x*r,y,z*r*.65])))
  ring(motor,chrome,0,0,[[.819,.287],[.853,.28]])
  motor.add(red,0,1.161,-.168,.27,.045,.031)
  motor.add(steel,0,-.283,.187,.092,.084,.314)
  part('outboard',motor,[0,0,-2.947])
  part('wake',spray,[0,0,0])
  cockpit(b,'boat')
}

// Identical compact finned bodies are used on the rack and in flight.
function boltBody(b,x,y,z,scale=1){
  const band=(color,profile)=>tube(b,color,x,y,profile.map(([t,r])=>[t*scale+z,r*scale]),12)
  band(white,[[-.493,.047],[-.429,.067],[.29,.067],[.411,.039],[.461,.026]])
  band(ink,[[.459,.026],[.497,.007],[.5,0]])
  band(amber,[[.179,.069],[.213,.069]])
  band(chrome,[[-.498,.025],[-.499,.058],[-.409,.072]])
  band(cyan,[[-.5,.026],[-.493,0]])
  for(let j=0;j<4;j++){
    const a=j*half+PI/4
    const f=(u,t)=>[x+u*scale*cos(a),y+u*scale*sin(a),z+t*scale]
    b.face(steel,[f(.051,-.441),f(.181,-.474),f(.157,-.38),f(.062,-.231)])
    b.face(dark,[f(.062,.082),f(.121,.07),f(.059,.171)])
  }
}
function hoverbike(b,part){
  // Single axial turbine with two short pairs of winglets; the launch rails
  // sit beneath the rear wing, clear of the pilot's boots.
  const spin=parts(),exhaust=parts()
  shell(b,carbon,[[-1.027,.494,.176,.118],[-.469,.36,.192,.131],[.026,.32,.215,.16],
    [.528,.344,.251,.203],[1.137,.279,.181,.189],[1.397,.296,.022,.063]])
  const stations=[[-1.293,.956,.047,.022],[-1.074,.966,.255,.043],[-.797,.919,.28,.08],
    [-.467,.593,.257,.116],[-.207,.502,.224,.108],[.094,.501,.172,.089],[.41,.635,.277,.136],
    [.674,.639,.306,.181],[.957,.564,.285,.174],[1.232,.418,.19,.102],[1.392,.337,.027,.047]]
  shell(b,enamel,stations)
  shell(b,rubber,[[-1.047,1.014,.072,.02],[-.819,.991,.196,.046],[-.613,.798,.248,.102],
    [-.362,.614,.225,.068],[-.146,.579,.186,.046],[.231,.596,.145,.067],[.39,.642,.074,.028]],14)
  tube(b,ink,0,.584,[[-1.385,.324],[-1.254,.347],[-.939,.341],[-.68,.227],[-.644,0]],24)
  tube(b,chrome,0,.584,[[-1.399,.318],[-1.393,.341],[-1.311,.352],[-1.309,.331]],24)
  tube(b,amber,0,.584,[[-1.404,.311],[-1.408,.247],[-1.406,.071]],24)
  for(let j=0;j<17;j++){
    const f=tau*j/17
    spin.face(steel,[[.065*cos(f),.065*sin(f),.02],[.309*cos(f+.23),.309*sin(f+.23),0],
      [.308*cos(f+.423),.308*sin(f+.423),.01],[.072*cos(f+.15),.072*sin(f+.15),.02]])
  }
  tube(spin,chrome,0,0,[[.02,.096],[-.025,.082],[-.029,0]],14)
  part('turbine',spin,[0,.584,-1.407])
  tube(exhaust,amber,0,0,[[-.77,0],[-.219,.141],[0,.261]])
  part('vectorPlume',exhaust,[0,.584,-1.43])
  for(const s of sides){
    const pt=(x,y,z)=>[s*x,y,z]
    for(const z of [-.662,.781]){
      b.skin(enamel,[[.098,.35,.18],[.575,.143,.104],[.639,.12,.091]].map(([x,y,w])=>{
        const at=z-.36*x
        return [pt(x,y,at-w),pt(x,y+.046,at),pt(x,y+.027,at+w),pt(x,y-.028,at),pt(x,y,at-w)]
      }))
      b.rail(cyan,pt(.642,.123,z-.329),pt(.642,.142,z-.139),.031)
    }
    b.rail(chrome,pt(.144,.285,-.181),pt(.321,.304,-.837),.059)
    b.rail(ink,pt(.29,.25,-.443),pt(.377,.25,-.689),.128)
    boltBody(b,s*.378,.251,-.669,.614)
    chain(b,cyan,[pt(.009,.341,1.411),pt(.189,.38,1.247),pt(.293,.516,.989)],.039)
    chain(b,steel,[pt(.046,.692,.687),pt(.096,.829,.562),pt(.169,1.213,.411),pt(.295,1.225,.413)],.048)
    b.rail(rubber,pt(.201,1.221,.413),pt(.414,1.221,.417),.064)
    b.rail(chrome,pt(.212,1.191,.456),pt(.437,1.146,.518),.012)
    b.rail(steel,pt(.203,.37,.321),pt(.344,.26,.068),.055)
    b.add(chrome,s*.317,.278,.064,.129,.061,.229)
    for(let j=0;j<5;j++)b.rail(ink,pt(.241,.38+j*.039,.633+j*.024),pt(.297,.389+j*.041,.819+j*.023),.022)
  }
  b.add(ink,0,.942,.516,.265,.159,.061,-.47)
  b.add(cyan,0,.955,.483,.218,.09,.014,-.47)
  for(const z of [-.457,.47])b.add(carbon,0,.109,z,.26,.218,.232)
  b.rail(ink,[-.096,1.223,.429],[.117,1.282,.464],.029)
}

const toasted=new T.MeshLambertMaterial({color:0x272431})
const fire=new T.MeshBasicMaterial({color:0x62e7ff,transparent:true,opacity:.81,
  blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false})
const foam=new T.MeshBasicMaterial({color:0xd5f6ff,transparent:true,opacity:.47,
  blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false})
foam.forceSinglePass=fire.forceSinglePass=true

export function buildCraft(kind){
  const frame=parts(),glass=parts(),panes=craftPanes(kind),moving=[]
  function part(name,data,position){
    moving.push({name,geometry:data.finishMesh(),position})
  }
  if(newCraft[kind])fleetCraft(kind,frame,part,panes)
  if(kind==='heli')helicopter(frame,panes,part)
  if(kind==='jet')jet(frame,panes,part)
  if(kind==='boat')boat(frame,panes,part)
  if(kind==='hoverbike')hoverbike(frame,part)
  for(const pane of panes)glass.panel(white,pane)
  return {closedFrame:frame.finishMesh(),closedGlass:panes.length?glass.finishMesh():null,panes,moving}
}

export function makeCraft(kind,variant,model){
  const group=new T.Group(),paint=finish(liveries[kind]??craftStats[kind].tint)
  const body=new T.Mesh(model.closedFrame,paint)
  body.name='coachwork'
  group.add(body)
  const animated=model.moving.map(({name,geometry,position})=>{
    const mat=name==='wake'||name==='bubbles'?foam:name.endsWith('Plume')?fire:paint
    const m=new T.Mesh(geometry,mat)
    m.name=name
    m.position.fromArray(position)
    m.userData.base=position
    group.add(m)
    return m
  })

  let rotor=0,gear=0,rolling=0
  group.rotation.order='YXZ'
  group.userData.update=(v,time,dt)=>{
    const {pitch,lean}=vehiclePose(v.kind?v:{...v,kind})
    group.rotation.x=pitch
    group.rotation.z=lean
    const alive=v.hp!==0,rpm=alive?min(1,max(0,v.rpm??(v.seats?.[0]?1:0))):0
    const speed=abs(v.speed||0)
    body.material=alive?paint:toasted
    rotor=(rotor+rpm*dt*27)%tau
    rolling=(rolling+(v.speed||0)*dt/(kind==='maglev'?.431:.354))%tau
    const deploy=v.deploy||0,tilt=deploy*1.28,flicker=.91+.09*sin(time*37)
    for(const m of animated){
      switch(m.name){
        case 'roadWheel':
          m.rotation.order='YXZ'
          m.rotation.x=rolling
          m.rotation.y=m.position.z>0?(v.steer||0)*.37*(1-deploy):0
          break
        case 'magRing':m.rotation.x=rolling;break
        case 'stand':m.visible=!rpm&&!v.seats?.[0];break
        case 'aftRotor':m.rotation.y=-rotor;break
        case 'radar':m.rotation.y=alive?time*2.4:0;break
        case 'foldWing':m.rotation.y=Math.sign(m.position.x)*1.57*(1-deploy);break
        case 'verticalPlume':
          m.visible=alive&&rpm>.04&&deploy>.04
          m.scale.y=rpm*deploy*flicker
          break
        case 'packPlume':
          m.visible=alive&&rpm>.04
          m.scale.y=rpm*flicker
          break
        case 'duct':m.rotation.x=tilt;break
        case 'liftFan':
          m.rotation.order='XYZ'
          m.rotation.x=tilt
          m.rotation.y=Math.sign(m.position.x)*rotor*2
          break
        case 'liftPlume':
          m.rotation.x=tilt
          m.visible=alive&&rpm>.04
          m.scale.y=rpm*flicker
          break
        case 'turret':m.rotation.y=v.turret??(v.steer||0)*.36;break
        case 'tailRamp':m.rotation.x=-deploy*2.01;break
        case 'payload':m.visible=!!v.load;break
        case 'cabinDoor':m.rotation.z=-deploy*2.52;break
        case 'rudder':m.rotation.y=(v.steer||0)*.59;break
        case 'bubbles':
          m.visible=alive&&rpm>.02&&v.y< -1.5
          m.position.y=2.172+time%.63
          m.position.x=.167*sin(time*2.7)
          m.scale.y=min(1,max(0,(-v.y-2.64)/2.25))
          break
        case 'mainRotor':m.rotation.y=rotor;break
        case 'tailRotor':m.rotation.x=-rotor*3;break
        case 'landingGear':
          gear=v.gear==null?T.MathUtils.damp(gear,(v.y||0)>2.5?1:0,6,dt):1-v.gear
          m.position.y=gear*.475
          m.visible=gear<.98
          break
        case 'turbine':m.rotation.z=rotor*2;break
        case 'outboard':m.rotation.y=(v.steer||0)*.53;break
        case 'elevon':m.rotation.x=(v.pitch||0)*.47+Math.sign(m.position.x)*(v.bank||0)*.65;break
        case 'wake':
          m.visible=alive&&speed>.6
          m.scale.z=min(1.34,.33+speed*.057)
          m.position.z=kind==='boat'?2.2*m.scale.z-2.2:m.userData.base[2]
          m.position.y=.022*sin(time*14)+(kind==='boat'?0:-.52-(v.y??-.52))
          m.rotation.set(-pitch,0,-lean)
          break
        default:
          m.visible=rpm>.04
          m.scale.z=rpm*(.629+min(1.2,speed*.021)+.15*sin(time*46))
      }
    }
  }
  group.userData.dispose=()=>{for(const m of animated)if(m.isInstancedMesh)m.dispose()}
  group.userData.update({kind,hp:craftStats[kind].hp},0,0)
  return group
}

let bolt
export function makeBolt(){
  if(!bolt){
    const model=parts(),thrust=parts()
    boltBody(model,0,0,0)
    tube(thrust,cyan,0,0,[[0,.056],[-.143,.085],[-.58,.043],[-.93,0]],10)
    bolt={body:model.finishMesh(),plume:thrust.finishMesh()}
  }
  const root=new T.Group(),body=new T.Mesh(bolt.body,finish(white)),plume=new T.Mesh(bolt.plume,fire)
  body.name='bolt'
  plume.name='plume'
  plume.position.z=-.481
  root.add(body,plume)
  root.userData.update=(_v,t)=>{plume.scale.z=1+.171*sin(t*48)}
  root.userData.dispose=()=>{}
  return root
}
