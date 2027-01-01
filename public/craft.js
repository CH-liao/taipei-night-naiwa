import {coachForm} from './coach-form.js'
import {wetAt} from './world-coast.js'
import {wreckShell} from './wreck.js'
import {harnessAmount} from './boarding-grips.js'
import * as T from 'three'
import {chinPod,aimBarrel} from './mount-art.js'
import {hardpoints,chainSide} from './mount-data.js'
import {pilotPanel} from './fleet-craft-instruments.js'
import {sportFinish,sportGlass} from './sport-custom.js'
import {ground,water} from './map.js'
import {nightCraft,wingRig,articulate} from './night-craft.js'
import {fleetCraft,passengerLivery} from './fleet-craft-art.js'
import {newCraft} from './fleet-craft-data.js'
import {parts,finish,chrome,carbon,rubber,dark,ice,cyan,red,amber,enamel} from './coach.js'
import {craftSpecs as craftStats,craftPanes,vehiclePose} from './rules.js'

const {sin,cos,PI,abs,max,min}=Math
const tau=2*PI,half=PI/2,sides=[-1,1]
const white=0xe8eff9,brass=0xe5b675,steel=0x4f637d,ink=0x162336
const liveries={
  ufo:0x6088ad,heli:0xff6816,jet:0xb2bed0,boat:0xba1127,hoverbike:0x7c21db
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
  // A continuous swept section shares vertices between adjacent bends.
  // Parallel transport preserves the trim's orientation around the canopy.
  if(points.length<2)return
  let normal
  const rows=points.map(([x,y,z],i)=>{
    const from=points[max(0,i-1)],to=points[min(points.length-1,i+1)]
    const tangent=new T.Vector3(to[0]-from[0],to[1]-from[1],to[2]-from[2]).normalize()
    normal??=abs(tangent.y)<.92?new T.Vector3(0,1,0):new T.Vector3(0,0,1)
    const lateral=new T.Vector3().crossVectors(tangent,normal).normalize()
    normal.crossVectors(lateral,tangent).normalize()
    return circle(5,(u,v)=>[x+(u*width*lateral.x+v*height*normal.x)*.5,
      y+(u*width*lateral.y+v*height*normal.y)*.5,z+(u*width*lateral.z+v*height*normal.z)*.5])
  })
  b.skin(color,rows)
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
    b.skin(seat,sweep(6,t=>{
      const f=2*t-1,u=x+f*.271
      return [[u,y+.036,z+.275],[u,y+.184,z+.224],[u,y+.23+.024*f*f,z-.215],[u,y+.519,z-.345]]
    }))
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
  const rim=[...front.slice(0,13),...back(1.04,1.23,1.724),front[0]]
  b.skin(enamel,[[.23,.08],[.259,.61],[.379,.812],[.603,.961],[.98,1.036],[1.212,1.004],[1.23,1]]
    .map(([y,r])=>rim.map(([x,,z])=>[x*r,y,.3+(z-.3)*r])))
  b.skin(ink,[[.229,.082],[.251,.615],[.373,.821],[.597,.973],[.831,1.019]]
    .map(([y,r])=>rim.map(([x,,z])=>[x*r,y,.3+(z-.3)*r])))
  b.skin(carbon,[[.829,1.019],[.984,1.049],[1.228,1.009]]
    .map(([y,r])=>front.slice(0,13).map(([x,,z])=>[x*r,y,.3+(z-.3)*r])))
  shell(b,enamel,[[-1.479,1.878,.342,.147],[-.748,2.096,.621,.292],[-.128,2.221,.538,.21],[.343,2.23,.091,.096]],12)
  b.skin(enamel,[back(1.04,1.23,1.724),back(1.017,1.537,1.58),back(.945,1.917,1.41),back(.85,2.115,1.163)])
  b.face(ink,[[-1.04,1.23,.3],[-.85,2.115,.3],[.85,2.115,.3],[1.04,1.23,.3]])
  const crown=[...front.slice(-13),...back(.85,2.115,1.298),front.at(-13)]
  b.skin(ink,[[1,0],[1.017,.03],[.877,.11],[.595,.157],[0,.184]].map(([r,h])=>
    crown.map(([x,y,z])=>[x*r,mix(2.115,y,r)+h,.3+(z-.3)*r])))
  edge(b,panes[0],13,ink,.067)
  chain(b,ink,front.filter((_,j)=>j%13===6),.049)
  for(const s of sides){
    const i=s<0?1:2
    edge(b,panes[i],2,ink,.064)
    // Deep black windscreen pillars sweep down to the cheek panels.
    const side=panes[i].points
    b.skin(ink,[side.filter((_,j)=>j%2).map(([x,y,z])=>[x*1.018,y,z]),
      side.filter((_,j)=>j%2).map(([x,y,z],j)=>[x*1.018,y,z-.087-.317*((j-2)/4)**2])])
    chain(b,chrome,[[s*1.049,1.214,2.11],[s*1.049,1.211,.378],[s*.959,1.222,-.557],[s*.721,1.391,-1.03]],.026)
    chain(b,ink,[[s*1.021,.818,2.18],[s*1.042,.87,.127],[s*.974,.993,-.524],[s*.758,1.362,-1.006]],.062)
    chain(b,ink,side.filter((_,j)=>!(j%2)).map(([x,y])=>[x,y,.722]),.057,.035)
    b.add(chrome,s*1.079,1.071,.989,.026,.042,.23)
    b.add(s>0?red:cyan,s*1.078,1.165,1.74,.068,.068,.207)
    for(const z of [-.357,1.524]){
      b.rail(steel,[s*.602,.492,z],[s*1.025,.069,z-.126],.1,.091)
      b.rail(chrome,[s*.697,.415,z],[s*.985,.103,z+.078],.036,.042)
    }
    chain(b,ink,[[s*1.025,.125,-.986],[s*1.025,.055,-.757],[s*1.025,.055,1.97],
      [s*1.025,.138,2.152],[s*1.025,.229,2.28]],.114,.119)
    tube(b,steel,s*.434,1.869,[[-1.624,.139],[-1.414,.24],[-.549,.29],[.019,.225],[.154,.19]])
    tube(b,ink,s*.434,1.869,[[-1.659,.127],[-1.666,0]])
    for(let j=0;j<5;j++)b.add(carbon,s*.91,1.535,-.363-j*.111,.046,.194,.051,-.347)
    tube(b,ink,s*.547,.849,[[2.344,.083],[2.491,.068]])
    tube(b,amber,s*.547,.849,[[2.491,.045],[2.506,0]])
    const flank=(x,y,z)=>[s*x,y,z]
    // Scooped engine vents and an arch of orange sheet metal over the fenestron.
    const scoop=[flank(1.052,1.264,.02),flank(1.012,1.687,-.062),flank(.913,1.783,-.646),
      flank(.821,1.488,-.954),flank(.942,1.289,-.717)]
    b.face(ink,scoop)
    chain(b,chrome,[...scoop,scoop[0]],.023)
    for(let j=0;j<5;j++)b.face(dark,[flank(1.049-j*.024,1.32,-.09-j*.133),
      flank(1.011-j*.023,1.629,-.143-j*.125),flank(1.021-j*.023,1.634,-.101-j*.125)])
    chain(b,ink,[flank(.543,.952,-.953),flank(.344,1.038,-1.47),flank(.119,1.371,-1.79)],.081)
    chain(b,chrome,[flank(1.024,.762,2.072),flank(1.039,.722,1.392),
      flank(1.044,.732,.196),flank(.936,.898,-.535),flank(.768,1.161,-1.084)],.027)
  }
  tube(b,ink,0,.636,[[2.224,.195],[2.48,.122],[2.56,.106],[2.647,.079]])
  tube(b,chrome,0,.636,[[2.647,.081],[2.67,.067]])
  tube(b,amber,0,.636,[[2.671,.063],[2.699,0]])
  // Tapered tail boom, swept stabilizers and a shrouded tail rotor.
  shell(b,enamel,[[-1.79,1.465,.114,.129],[-1.45,1.134,.291,.349],[-.884,1.094,.52,.47]])
  b.skin(enamel,sides.map(s=>[[.06*s,1.838,-2.51],[.06*s,2.173,-2.65],[.06*s,2.146,-2.405],
    [.06*s,1.919,-2.065],[.06*s,1.838,-2.51]]))
  b.skin(enamel,[[0,.548],[-.126,.524],[-.135,.49],[.135,.49],[.126,.524],[0,.548]].map(([x,r])=>
    circle(22,(c,d)=>[x,1.484+r*c,-2.147+r*d])))
  b.skin(ink,[[-.136,.49],[.136,.49]].map(([x,r])=>circle(22,(c,d)=>[x,1.484+r*c,-2.147+r*d])))
  for(const s of sides){
    b.face(enamel,[[s*.056,1.838,-2.51],[s*.056,2.173,-2.65],[s*.056,2.146,-2.405],[s*.056,1.919,-2.065]])
    b.face(ink,[[s*.064,1.937,-2.462],[s*.064,2.16,-2.608],[s*.064,2.151,-2.477]])
  }
  b.add(white,0,2.168,-2.515,.135,.059,.278)
  b.add(red,0,2.217,-2.526,.064,.042,.115)
  b.skin(white,sweep(10,t=>{
    const x=(2*t-1)*1.156,z=-1.66-.158*abs(x)
    return [[x,1.339,z-.196],[x,1.364,z],[x,1.307,z+.259],[x,1.311,z-.196],[x,1.339,z-.196]]
  }))
  ring(b,dark,0,0,[[2.112,.312],[2.386,.278],[2.406,.139],[2.561,.13]])
  ring(b,chrome,0,0,[[2.412,.079],[2.687,.079],[2.689,0]])
  const rotor=parts()
  for(let j=0;j<4;j++){
    const a=j*half
    const point=(r,w,h)=>[r*cos(a)+w*sin(a),h,r*sin(a)-w*cos(a)]
    const blade=(r,w,h)=>[point(r,-w,h-.034),point(r,-w*.6,h+.052),point(r,w,h+.021),point(r,-w,h-.034)]
    rotor.skin(steel,[blade(.08,.067,.014),blade(.457,.123,0),blade(2.86,.136,.012),blade(3.13,.121,.032)])
    rotor.skin(brass,[blade(3.13,.121,.032),blade(craftStats.heli.rotorRadius,.098,.051)])
    rotor.rail(white,point(.529,-.113,.018),point(3.28,-.113,.042),.019,.025)
    rotor.rail(chrome,[0,0,0],point(.481,0,.005),.051,.056)
  }
  part('mainRotor',rotor,[0,2.58,0])
  const anti=parts()
  for(let j=0;j<10;j++){
    const a=j*tau/10
    anti.rail(steel,[0,0,0],[0,.422*cos(a),.422*sin(a)],.069,.061)
    anti.rail(brass,[0,.419*cos(a),.419*sin(a)],[0,.478*cos(a),.478*sin(a)],.064,.065)
  }
  part('tailRotor',anti,[0,1.484,-2.147])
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
    for(const j of [3,7,15,20,23,24])chain(b,steel,row(sections[j],s).map(([x,y,z])=>[x*1.004,y+.005,z]),.012)
    // Long steel intake ramps and swept shoulders continue the blue line into the delta.
    b.skin(enamel,[[.711,.91,.318],[.89,.924,-.268],[1.19,.865,-.96],[1.27,.798,-1.614]].map(
      ([w,h,z])=>[[s*.653,h+.131,z],[s*w,h,z],[s*w,h-.097,z]]))
    chain(b,0x155fd8,[[s*.69,.838,.879],[s*.774,.901,.327],[s*.916,.923,-.252],[s*1.194,.869,-.968]],.03)
    b.face(dark,[[s*.66,.822,1.035],[s*1.046,.754,1.025],[s*.976,.413,.943],[s*.751,.413,.925]])
    b.skin(steel,sections.slice(-3).map(p=>row(p,s)))
    // Small leading-edge splitters wrap the inlet and meet the wing.
    b.skin(steel,[[1.049,.664,.945,.433],[1.043,.721,1.014,.46],[1.019,.779,1.063,.523],
      [.741,.838,1.058,.623],[.497,.862,.998,.633]].map(([z,y,x,l])=>[
        [s*.667,y+.036,z],[s*x,y,z],[s*(x+.023),l,z-.145],[s*.867,l-.038,z-.158]]))
    b.rail(chrome,[s*.674,.824,.992],[s*1.023,.813,1.016],.019)
    for(let j=0;j<4;j++)b.rail(steel,[s*(.744+j*.065),.418,.968],
      [s*(.778+j*.064),.749,1.036],.012)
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
    chain(b,0x135be1,sections.slice(7,-2).map(p=>{
      const [x,y,z]=row(p,s)[2]
      return [x*1.012,y+.01,z]
    }),.036)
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
    b.skin(steel,[lip(.641,.84,.583),lip(.93,1.02,.563),lip(.987,1.005,.54)])
    b.face(rubber,lip(.993,1.019,.54).slice(0,-1))
    b.rail(ink,[s*.681,.71,.999],[s*1.007,.729,.999],.043)
    b.rail(chrome,[s*.619,.812,1.45],[s*.924,.797,.406],.066,.04)
    b.add(ice,s*.232,.777,3.355,.111,.071,.136)
    for(let j=0;j<5;j++)b.rail(steel,[s*.197,1.428,-2.119+.172*j],
      [s*.441,1.405,-2.172+.172*j],.054,.077)
  }
  // Both exhausts share a single low-opacity set of wavering hot-air
  // contours. No second scene pass or screen-space texture is needed.
  const heat=parts()
  for(const s of sides)for(let j=0;j<3;j++){
    const z=-.657*(j+.15)
    heat.skin(ice,sweep(4,t=>{
      const r=.207+.121*t+.047*j
      return circle(9,(u,w)=>[s*.424+u*r,.892+w*r+.057*sin(t*PI),z-.51*t])
    }))
  }
  part('hotAir',heat,[0,0,-4.091])
  // Narrow canopy hoop behind the pilot, leaving both sides visible.
  chain(b,carbon,hood.slice(45,60),.047)
  const gear=parts()
  for(const x of [-.765,.765,0]){
    const z=x?-1.34:2.183,r=x?.219:.194
    gear.rail(steel,[x*.678,.634,z-.163],[x,r,z],.089,.078)
    gear.rail(chrome,[x,r,z],[x*.81,.57,z+.259],.043,.049)
    gear.skin(rubber,[[0,.067],[.84,.058],[1,.036],[1,-.036],[.84,-.058],[0,-.067]].map(([d,w])=>
      circle(14,(a,c)=>[x+w,r+r*d*a,z+r*d*c])))
    gear.add(chrome,x,r,z,.165,.106,.11)
    gear.rail(steel,[x,r+.063,z-.074],[x*.934,r+.216,z-.094],.106)
    gear.rail(ink,[x,r+.087,z+.064],[x*.78,.514,z+.289],.046)
    gear.rail(chrome,[x*.892,.398,z-.147],[x*.834,.573,z-.111],.072)
    for(const s of sides)gear.skin(steel,[[.052,.106],[.071,.095],[.073,.059]].map(([w,d])=>
      circle(12,(a,c)=>[x+w*s,r+d*a,z+d*c])))
  }
  part('landingGear',gear,[0,0,0])
  cockpit(b,'jet')
}

function boat(b,panes,part){
  const spray=parts(),windscreen=panes[0]
  // V-bottom with lifting strakes, a stern swim step and a raised bow deck.
  const sections=[[-3.06,1.065,.698,.383],[-2.881,1.273,.765,.419],[-2.418,1.362,.823,.469],
    [-1.7,1.396,.86,.519],[-.62,1.399,.909,.52],[.482,1.372,.927,.494],[1.212,1.271,.948,.42],
    [1.852,1.053,.984,.218],[2.391,.73,1.011,.018],[2.828,.356,1.043,-.318],
    [3.062,.132,1.054,-.712],[3.191,.003,1.055,-1.047]]
  for(const s of sides){
    const row=(p,levels)=>{
      const [z,w,h,d]=p
      return levels.map(([f,k,l])=>[s*w*f,mix(-d,h,k),z,l])
    }
    b.skin(enamel,sections.map(p=>row(p,[[0,0,.49],[.518,.14,.736],[.674,.173,.63],
      [.795,.312,.83],[.926,.374,.87],[.987,.639,1.02],[1,.92,1.09]])))
    // The red sheer rises aft and fades into a silver chine forward.
    b.skin(white,sections.map((p,j)=>row(p,[[1,.886-.283*min(1,j/5),.91],[1.004,.916,1.08],[1.004,.931,1.03]])))
    b.skin(0xcd1b2a,sections.slice(0,5).map((p,k)=>row(p,[[1.012,.931-.05*k],[1.016,.97-.06*k]])))
    chain(b,chrome,sections.slice(0,6).map(([z,w,h,d],j)=>[s*w*1.007,mix(-d,h,.884-.056*j),z]),.016)
    for(const [finish,rad,offset] of [[ink,.072,.006],[amber,.035,.049]])
      chain(b,finish,sections.slice(7,10).map(([z,w,h,d])=>[s*(w*1.01+offset),mix(-d,h,.832),z]),rad)
    b.skin(enamel,sections.slice(0,7).map(([z,w,h,d],j)=>[[s*w*1.009,mix(-d,h,.562),z],
      [s*w*1.011,mix(-d,h,.924-.057*j),z]]))
    chain(b,chrome,sections.slice(0,7).map(([z,w,h,d],j)=>[s*w*1.011,mix(-d,h,.924-.057*j),z]),.022)
    b.skin(white,sections.map(p=>row(p,[[1,.92],[.992,.982],[.951,1.013],[.868,1],[.839,.964]])))
    b.skin(ink,sections.map(p=>row(p,[[1.001,.871],[1.001,.928]])))
    b.skin(white,sections.slice(6).map(p=>row(p,[[.875,1],[.6,1.025],[0,1.042]])))
    b.skin(white,sections.slice(0,7).map(p=>row(p,[[.84,.964],[.798,.568],[.739,.482]])))
    b.skin(0x975b37,sections.slice(0,7).map(p=>row(p,[[.74,.48],[0,.48]])))
    for(let j=0;j<6;j++){
      const x=(j+.3)*.163*s
      b.rail(0x623a2e,[x,.16,-2.7],[x,.169,.776],.011,.014)
    }
    const guard=sections.slice(6,11).map(([z,w,h])=>[w*s*.932,h+.115,z])
    chain(b,chrome,guard,.029)
    for(const [x,y,z] of guard)b.rail(chrome,[x,y-.133,z],[x,y,z],.025)
    b.add(s<0?cyan:red,1.344*s,.927,.824,.049,.043,.146)
    b.add(white,s*.674,.56,-2.176,.877,.193,.581)
    b.add(0xcd162d,s*.674,.764,-2.49,.861,.317,.143,-.25)
    b.add(chrome,s*.83,.618,-2.866,.337,.186,.593)
    b.face(white,[[s*.907,.127,-3.065],[s*1.049,.167,-3.065],[s*1.078,.678,-3.065],[s*.96,.685,-3.065]])
    b.rail(chrome,[s*1.032,.645,-3.071],[s*.992,.267,-3.071],.024)
    b.skin(ink,sweep(7,t=>[[s*(.439+.379*t),.947,.866],[s*(.439+.379*t),.569,.937],
      [s*(.439+.379*t),.201,1.035]]))
    b.add(steel,s*.461,.233,-3.048,.431,.419,.259,-.16)
    for(let j=0;j<4;j++)b.add(dark,s*.461,.172+.065*j,-3.175,.341,.024,.021)
    spray.skin(ice,sweep(18,t=>{
      const u=1.07+t*1.943+sin(t*33)*.052,h=.074*sin(PI*t)+.011,z=-2.2-t*5.5
      const w=(.09+.23*sin(12*t)**2)*(.16+.84*sin(PI*t))
      return [[s*u,h,z,.57],[s*(u+w*.4),h+sin(15*t)**2*.147,z,1.17],[s*(u+w),h,z,.64]]
    }))
  }
  for(const s of sides)for(let i=0;i<14;i++)spray.skin(ice,sweep(4,t=>{
    const f=i/14,w=.064+.071*abs(sin(11*i)),y=.04+(.357-.14*f)*sin(PI*t)
    const z=-2.39-3.88*f-.476*t,x=s*(1.03+1.52*f+.487*t)
    return [[x,y,z],[x+s*w*sin(PI*t),y+.067,z+.114]]
  }))
  b.face(white,[[-1.061,.698,-3.064],[1.061,.698,-3.064],[.922,.131,-3.064],[0,-.383,-3.064],[-.922,.131,-3.064]])
  edge(b,windscreen,11,ink,.055)
  b.skin(white,[windscreen.points.slice(0,11),windscreen.points.slice(0,11).map(([x,,z])=>[x,.477,z-.048])])
  b.skin(0x771623,sweep(8,t=>{
    const z=mix(1.48,2.751,t),y=1.002+.073*t,w=.527-.356*t
    return [[-w,y,z],[0,y+.032,z],[w,y,z]]
  }))
  for(const s of sides)chain(b,chrome,[[s*.527,1.021,1.48],[s*.171,1.098,2.751],[0,1.098,2.751]],.033)
  b.rail(chrome,[-1.15,.798,-1.57],[-1.115,1.904,-1.786],.048)
  b.rail(chrome,[-1.115,1.856,-1.786],[-.938,.761,-1.858],.029)
  b.add(white,-1.113,1.929,-1.79,.047,.123,.064)
  b.add(red,-1.113,1.983,-1.79,.064,.031,.064)
  const motor=parts()
  motor.skin(ink,[[-.464,.091],[.166,.135],[.666,.174],[.714,.287],[1.377,.315],[1.551,.214],[1.603,0]]
    .map(([y,r])=>circle(16,(x,z)=>[x*r*1.2,y,z*r*.837-.011])))
  ring(motor,chrome,0,.059,[[.813,.345],[.847,.338]])
  motor.add(red,0,1.161,-.266,.27,.045,.031)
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
function saucer(b,part){
  // The stationary cabin is separated from the illuminated drive rim.
  cockpit(b,'ufo')
  ring(b,carbon,0,0,[[.46,.03],[.46,.64],[.48,1.21],[.51,2.03],[.68,2.28]],48)
  ring(b,enamel,0,0,[[.76,2.3],[.87,2.17],[1.06,1.46],[1.1,1.13]],48)
  ring(b,chrome,0,0,[[1.06,1.15],[1.11,1.14],[1.11,1.08]],40)
  ring(b,ink,0,0,[[.68,2.28],[.76,2.3]],48)
  ring(b,cyan,0,0,[[.42,.19],[.42,.54],[.46,.62]],24)
  ring(b,carbon,0,0,[[2.115,.18],[2.14,.13],[2.14,0]],16)
  for(const x of [-.76,.76])for(const z of [-.76,.76]){
    b.rail(steel,[x*.82,.41,z*.82],[x,.07,z],.09)
    b.add(rubber,x,.04,z,.27,.08,.27)
  }
  const rim=parts()
  for(let i=0;i<24;i++){
    const a=i*tau/24,u=sin(a),v=cos(a)
    if(i%3===0){
      // Span the windscreen between ribs, keeping the centre sight clear.
      const q=a+PI/8
      chain(b,steel,sweep(9,t=>[1.15*sin(q)*cos(t*1.44),1.07+1.07*sin(t*1.44),1.15*cos(q)*cos(t*1.44)]),.025)
    }
    b.rail(i%3?carbon:chrome,[1.24*u,1.105,1.24*v],[2.19*u,.86,2.19*v],.035,.026)
    b.rail(i===0?amber:i===12?red:ice,[1.78*u,.982,1.78*v],[2.12*u,.895,2.12*v],.12,.027)
    rim.skin(i%4?cyan:ice,sweep(4,t=>{
      const q=a+t*.192
      return [[2.299*sin(q),.695,2.299*cos(q)],[2.305*sin(q),.75,2.305*cos(q)]]
    }))
  }
  part('driveRim',rim,[0,0,0])
}

function hoverbike(b,part){
  // Single axial turbine with two short pairs of winglets; the launch rails
  // sit beneath the rear wing, clear of the pilot's boots.
  const spin=parts(),exhaust=parts()
  shell(b,carbon,[[-1.027,.494,.176,.118],[-.469,.36,.192,.131],[.026,.32,.215,.16],
    [.528,.344,.251,.203],[1.137,.279,.181,.189],[1.397,.296,.022,.063]])
  const stations=[[-1.293,.956,.047,.022],[-1.074,.966,.255,.043],[-.797,.919,.28,.08],
    [-.467,.593,.257,.116],[-.207,.502,.224,.108],[.094,.501,.172,.089],[.41,.635,.277,.197],
    [.674,.639,.306,.181],[.957,.564,.285,.174],[1.232,.418,.19,.102],[1.392,.337,.027,.047]]
  shell(b,enamel,stations)
  shell(b,carbon,[[-.769,.58,.216,.175],[-.251,.528,.217,.281],[.116,.548,.195,.292],[.621,.538,.258,.196]],12)
  shell(b,rubber,[[-1.047,1.014,.072,.02],[-.819,.991,.196,.046],[-.613,.873,.248,.091],
    [-.362,.791,.225,.073],[-.146,.788,.198,.064],[.231,.772,.178,.081],[.39,.679,.074,.06]],14)
  tube(b,ink,0,.584,[[-1.385,.324],[-1.254,.347],[-.939,.341],[-.68,.227],[-.644,0]],24)
  tube(b,chrome,0,.584,[[-1.399,.318],[-1.393,.341],[-1.311,.352],[-1.309,.331]],24)
  tube(b,amber,0,.584,[[-1.404,.311],[-1.408,.247],[-1.406,.071]],24)
  // Exposed ring of turbine stators visible from either side of the saddle.
  tube(b,steel,0,.584,[[-1.206,.347],[-1.19,.363],[-1.024,.364],[-.991,.345]],24)
  for(let j=0;j<23;j++){
    const a=tau*j/23,p=(offset,z)=>[.366*cos(a+offset),.584+.366*sin(a+offset),z]
    b.face(amber,[p(0,-1.171),p(.12,-1.171),p(.212,-1.033),p(.079,-1.033)])
  }
  tube(b,chrome,0,.584,[[-1.024,.369],[-1.001,.371],[-.98,.347]],24)
  tube(b,chrome,0,.584,[[-1.201,.365],[-1.181,.369]],24)
  for(let j=0;j<17;j++){
    const f=tau*j/17
    spin.face(steel,[[.065*cos(f),.065*sin(f),-.005],[.309*cos(f+.23),.309*sin(f+.23),0],
      [.308*cos(f+.423),.308*sin(f+.423),-.009],[.072*cos(f+.15),.072*sin(f+.15),-.015]])
  }
  tube(spin,chrome,0,0,[[.02,.096],[-.025,.082],[-.029,0]],14)
  part('turbine',spin,[0,.584,-1.407])
  tube(exhaust,amber,0,0,[[-.77,0],[-.219,.141],[0,.261]])
  part('vectorPlume',exhaust,[0,.584,-1.43])
  for(const s of sides){
    const pt=(x,y,z)=>[s*x,y,z]
    // Origami fairings flank the intake and continue into the dorsal ridge.
    b.skin(enamel,[[.289,.297,.707],[.602,.316,.83],[.789,.321,.791],
      [.993,.296,.701],[1.239,.203,.514],[1.393,.047,.383]].map(([z,x,h])=>
      [pt(.013,h+.014,z),pt(x*.417,h+.026,z),pt(x*.862,h-.073*min(1,x/.269),z),pt(x,h-.164*min(1,x/.269),z)]))
    chain(b,ink,[pt(.013,.854,.607),pt(.091,.816,.781),pt(.111,.704,1.002),pt(.029,.397,1.378)],.019)
    b.face(carbon,[pt(.271,.484,.221),pt(.317,.642,.482),pt(.331,.634,.676),
      pt(.306,.474,.735),pt(.251,.347,.391)])
    chain(b,chrome,[pt(.235,.432,-.362),pt(.301,.619,-.835),pt(.347,.609,-1.01)],.054)
    b.rail(chrome,pt(.277,.548,-.446),pt(.35,.41,-.817),.045)
    b.rail(ink,pt(.151,.839,.563),pt(.249,1.167,.411),.057)
    b.add(ice,s*.163,.792,.808,.057,.026,.067,.35)
    for(const z of [-.662,.781]){
      b.skin(enamel,[[.098,.35,.18],[.575,.143,.104],[.639,.12,.091]].map(([x,y,w])=>{
        const at=z-.36*x
        return [pt(x,y,at-w),pt(x,y+.046,at),pt(x,y+.027,at+w),pt(x,y-.028,at),pt(x,y,at-w)]
      }))
      b.rail(cyan,pt(.642,.123,z-.329),pt(.642,.142,z-.139),.031)
    }
    chain(b,enamel,[pt(.161,.841,-1.164),pt(.244,.757,-.524),pt(.213,.659,-.246),pt(.193,.679,.189)],.056)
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
const dust=new T.MeshBasicMaterial({color:0xdfc997,transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide})
const haze=new T.MeshBasicMaterial({color:0xffedd3,transparent:true,opacity:.069,depthWrite:false})
foam.forceSinglePass=fire.forceSinglePass=dust.forceSinglePass=true

// Folded wing tips, turbine vanes and twin seeker rails share one airframe mesh.
function interceptKit(b,kind){
  const delta=kind==='stealth',lift=kind==='vtol'
  const trim=delta?0xf95b36:lift?0xf3b239:0x16cbe9
  for(const side of sides){
    const pt=(x,y,z)=>[side*x,y,z]
    const fin=(x,y,z,c,w)=>[pt(x-w,y,z),pt(x,y+.018,z+c),pt(x+w,y,z),pt(x-w,y,z)]
    if(!lift){
      const x=delta?4.61:3.06,z=delta?-3.27:-2.16,y=delta?.69:.65
      b.skin(carbon,[fin(x,y,z,.68,.081),fin(x+.14,y+.29,z-.12,.43,.044),fin(x+.19,y+.49,z-.21,.24,.021)])
      b.skin(trim,[fin(x+.19,y+.49,z-.21,.24,.021),fin(x+.2,y+.54,z-.22,.19,.012)])
      const edge=delta?[pt(1.34,1.11,.91),pt(2.9,.897,-.79),pt(4.62,.72,-3.11)]:
        [pt(1.12,.815,.56),pt(1.98,.757,-.29),pt(3.04,.695,-1.32)]
      chain(b,ink,edge,.116,.042)
      chain(b,trim,edge.map(([x,y,z])=>[x,y+.025,z]),.044,.019)
      for(let i=0;i<5;i++){
        const h=(delta?1.09:.841)-.012*i,a=(delta?1.39:1.06)+.116*i
        b.rail(carbon,pt(a,h,-.59-.135*i),pt(a+.28,h-.03,-.93-.135*i),.098,.053)
        b.rail(i===0?trim:steel,pt(a,h+.025,-.57-.135*i),pt(a+.28,h,-.91-.135*i),.022)
      }
    }else{
      b.skin(ink,[fin(.64,1.04,-2.6,1.6,.1),fin(.97,1.69,-2.96,.88,.05),fin(1.1,2.06,-3.08,.55,.03)])
      b.skin(trim,[fin(1.1,2.06,-3.08,.55,.03),fin(1.116,2.13,-3.1,.52,.018)])
      b.rail(cyan,pt(.997,1.78,-2.76),pt(.852,1.46,-2.26),.055,.032)
    }
    const x=delta?2.14:lift?.777:1.56,y=delta?.467:lift?.282:.414,z=delta?-1.65:lift?.036:-1.2
    b.add(ink,side*x,y+.134,z,.12,.31,.81)
    tube(b,steel,side*x,y,[[z-.737,.05],[z-.69,.09],[z+.55,.09],[z+.75,.042]],12)
    tube(b,trim,side*x,y,[[z+.38,.093],[z+.48,.093]],12)
    tube(b,ice,side*x,y,[[z+.75,.042],[z+.8,0]],12)
    b.skin(carbon,[fin(x,y+.03,z-.7,.35,.04),fin(x+.155,y+.057,z-.76,.13,.022)])
  }
}

// Two quadrature offsets produce a wave travelling from shoulder to claw.
// Store them once on the shared arm, not in per-frame vertex buffers.
function articulatedArm(data){
  const g=data.finishMesh(),p=g.attributes.position
  g.morphTargetsRelative=true
  g.morphAttributes.position=[0,PI/2].map(offset=>{
    const a=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      const t=max(0,p.getZ(i)/3)
      a[3*i]=.154*t*sin(offset-5.4*t)
      a[3*i+1]=.259*t*cos(offset-5.4*t)
    }
    return new T.BufferAttribute(a,3)
  })
  return g
}

export function buildCraft(kind){
  const frame=parts(),glass=parts(),panes=craftPanes(kind),moving=[]
  let arm
  function part(name,data,position){
    const geometry=name.startsWith('tentacle')?(arm??=articulatedArm(data)):data.finishMesh()
    moving.push({name,geometry,position})
  }
  if(nightCraft[kind])nightCraft[kind](frame,part,panes)
  else if(newCraft[kind])fleetCraft(kind,frame,part,panes)
  if(kind==='heli')helicopter(frame,panes,part)
  if(kind==='jet')jet(frame,panes,part)
  if(kind==='jet'||kind==='stealth'||kind==='vtol')interceptKit(frame,kind)
  if(kind==='boat')boat(frame,panes,part)
  if(kind==='ufo')saucer(frame,part)
  if(kind==='hoverbike')hoverbike(frame,part)
  const s=craftStats[kind],x=-s.seatX,y=s.seatY,z=s.seatZ
  if(kind==='hoverbike'||kind==='jetski'||(kind==='maglev'||kind==='lumen')){
    for(const side of sides)frame.rail(steel,[side*.102,y+.422,z+.521],[side*.104,y+.693,z+.676],.039)
  }else if(kind!=='jetpack'){
    const low=kind==='skycar'||(kind==='catamaran'||kind==='seawolf')
    const width=low?.548:.746
    const dashY=y-(low?.121:0)
    frame.add(carbon,x,dashY+.675,z+.796,width,.314,.124,.356)
    for(const side of sides){
      const u=x+side*width*.407
      frame.add(steel,u,dashY+.71,z+.702,.087,.127,.026,.359)
      for(let j=0;j<3;j++)frame.add(j===0?amber:cyan,u,dashY+.682+j*.033,z+.678+j*.012,.056,.016,.013,.359)
    }
    if(kind!=='boat'&&kind!=='sub'&&kind!=='kraken'){
      // Keep the console under the narrowing windscreen, even with
      // asymmetric pilot positions in the side-by-side seats.
      const span={mirage:.62,b2:.827,stealth:.639,vtol:.594,skycar:1.311,seawolf:1.137,catamaran:1.137,
        heli:1.674,jet:.83,gunship:.821,bizjet:1.591,tandem:1.866}
      frame.add(carbon,0,dashY+.554,z+.866,span[kind]??1.673,.214,.346,.091)
    }
  }
  if(['heli','gunship','tandem','vtol'].includes(kind)){
    const wash=parts()
    for(let j=0;j<16;j++)wash.skin(ice,sweep(5,t=>{
      const angle=(j+.63*t)*tau/7,r=.58+.47*abs(sin(j*7.31))+.19*t,a=cos(angle),b=sin(angle)
      const w=.167*sin(t*PI)**2
      return [[r*a,.021,r*b],[a*(r+w),.34*w+.171*sin(PI*t),b*(r+w)]]
    }))
    // Keep each pressure footprint below its own hub. The two rotors
    // reuse one buffer, including on the tilt-duct aircraft.
    const geometry=wash.finishMesh()
    for(const hub of moving.filter(m=>['mainRotor','aftRotor','liftFan'].includes(m.name))){
      const [x,,z]=hub.position
      moving.push({name:'rotorWash',geometry,position:[x,0,z]})
    }
  }
  for(const pane of panes)glass.panel(white,pane)
  // The hull and exterior weapon supports share a draw call. Keep the
  // index boundary so tools can measure the hull and the pods separately.
  coachForm(frame,kind)
  const hullIndices=frame.count()
  if(hardpoints[kind]&&(!nightCraft[kind]||kind==='mirage')&&kind!=='gunship')chinPod(kind,frame,part)
  const closedFrame=frame.finishMesh()
  closedFrame.userData.hullIndices=hullIndices
  return {closedFrame,closedGlass:panes.length?glass.finishMesh():null,panes,moving}
}

// Scuff the struck side only. A shared clean buffer remains on every
// untouched vehicle, including two clients viewing the same type.
export function hullWear(body,base,spec){
  let key=0,local
  const {w,d}=spec
  const dispose=()=>{
    if(local){body.geometry=base;local.dispose();local=null}
  }
  const update=damage=>{
    const a=damage?.front||0,b=damage?.rear||0,c=damage?.left||0,e=damage?.right||0
    const next=Math.round(a*32)+Math.round(b*32)*64+Math.round(c*32)*4096+Math.round(e*32)*262144
    if(next===key)return
    key=next
    if(!next)return dispose()
    if(!local)body.geometry=local=base.clone()
    const src=base.attributes,dst=local.attributes
    const p=src.position.array,q=dst.position.array,colors=dst.color.array,slots=dst.uv.array
    for(let i=0,j=0;i<p.length;i+=3,j+=2){
      const x=p[i],y=p[i+1],z=p[i+2]
      const length=T.MathUtils.smoothstep(abs(z)/d,.24,.46)*(z<0?b:a)
      const cross=T.MathUtils.smoothstep(abs(x)/w,.26,.46)*(x<0?c:e)
      const amount=max(cross,length),crease=sin(23*x+19*y+9*z)
      q[i]=x-Math.sign(x)*cross*min(.078,w*.041)
      q[i+1]=y+amount*.029*crease
      q[i+2]=z-Math.sign(z)*length*min(.128,d*.053)
      const original=src.uv.array[j]
      const lamp=amount>.47&&original>=128
      const chip=amount>.14&&original>25&&original<51&&abs(sin(3.2*x+26*y+2.8*z))<.34
      slots[j]=lamp?64:chip?12:original
      const level=1-amount*(.59+.21*crease)
      for(let k=i;k<i+3;k++)colors[k]=lamp?9:chip?crease>0?129:28:src.color.array[k]*level
    }
    dst.position.needsUpdate=dst.color.needsUpdate=dst.uv.needsUpdate=true
  }
  return {update,dispose}
}

function clampHarness(amount,worn,dt){
  return min(1,max(0,amount+(worn?2.32:-1.86)*dt))
}

const paints=[null,0xae1636,0x047369,0xfbefe4,0xff963a,0x333f63]
const matte=new Map()
function craftFinish(kind){
  const stock=finish(liveries[kind]??craftStats[kind].tint)
  if(kind!=='stealth'&&kind!=='tandem'&&kind!=='gunship')return stock
  if(!matte.has(kind)){
    const finish=stock.clone()
    finish.reflectivity=kind==='stealth'?.068:.153
    finish.specular.setHex(0x697788)
    finish.shininess=27
    matte.set(kind,finish)
  }
  return matte.get(kind)
}
const burner=fire.clone()
burner.color.setHex(0xff8e34)

// A translucent, depth-tested drive field. The rim, corona and underside
// share a single buffer. Vertex alpha gives the fringe a soft falloff
// without adding a scene light or a full-screen bloom pass.
let saucerField
const litRim=new T.MeshBasicMaterial({color:0xb8ffff,toneMapped:false,fog:false,side:T.DoubleSide})
function driveField(){
  if(!saucerField){
    const points=[],colors=[],indices=[]
    const blue=new T.Color(0x116aff),cyan=new T.Color(0x12efff),white=new T.Color(0xbaffff)
    function strip(profile,lobes=0){
      const start=points.length/3
      let base=start
      for(const [radius,y,color,alpha] of profile){
        for(let i=0;i<96;i++){
          const a=tau*i/96
          points.push(radius*sin(a),y,radius*cos(a))
          colors.push(color.r,color.g,color.b,alpha*(lobes ? .63+.37*cos(a*lobes):1))
          const j=base+i,k=base+(i+1)%96
          if(base!==start)indices.push(j-96,k-96,j,j,k-96,k)
        }
        base+=96
      }
    }
    strip([[1.08,1.15,cyan,0],[1.4,1.1,cyan,.24],[2.18,.91,cyan,.33],[2.32,.8,white,.96],
      [2.39,.77,cyan,.69],[2.62,.74,blue,.22],[3.05,.7,blue,0]],8)
    strip([[2.38,1.25,blue,0],[2.36,.84,cyan,.42],[2.36,.73,white,.9],[2.36,.61,cyan,.45],[2.38,.18,blue,0]])
    strip([[2.36,.72,cyan,.5],[2.11,.39,blue,.14],[1.45,.05,blue,0],[.83,.08,cyan,.5],
      [.58,.09,white,.9],[.69,-.21,cyan,.52],[1.12,-1.57,blue,0]],6)
    saucerField=new T.BufferGeometry()
    saucerField.setAttribute('position',new T.Float32BufferAttribute(points,3))
    saucerField.setAttribute('color',new T.Float32BufferAttribute(colors,4))
    saucerField.setIndex(indices)
  }
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false,fog:false})
  material.forceSinglePass=true
  const field=new T.Mesh(saucerField,material)
  field.name='driveField'
  return field
}

export function makeCraft(kind,variant,model){
  const group=new T.Group(),stock=craftFinish(kind)
  let paint=stock,glass,originalGlass,style=0,kit=0
  const body=new T.Mesh(model.closedFrame,paint)
  const wing=wingRig(group,kind,model)
  const field=(kind==='ufo'||kind==='hive')&&driveField()
  if(kind==='hive'){
    field.scale.set(6.36,3.9,6.36)
    field.material.color.setHex(0xf28aff)
  }
  if(field)group.add(field)
  const wreck=wreckShell(body,kind)
  body.name='coachwork'
  group.add(body)
  const animated=model.moving.map(({name,geometry,position})=>{
    const mat=name==='wake'||name==='bubbles'||name==='waterJets'?foam:name==='hotAir'?haze:name==='packPlume'||name==='vectorPlume'?burner:name.endsWith('Plume')?fire:paint
    const m=new T.Mesh(geometry,mat)
    m.name=name
    m.position.fromArray(position)
    m.userData.base=position
    group.add(m)
    return m
  })

  // Short, translucent angular exposure. Four identical blades otherwise
  // look stationary when a frame advances by exactly a quarter turn.
  let rotorExposure,tailPhase=0
  const hub=kind==='gunship'&&animated.find(m=>m.name==='mainRotor')
  if(hub){
    const veil=new T.MeshBasicMaterial({color:0x748392,opacity:.11,transparent:true,
      side:T.DoubleSide,depthWrite:false})
    veil.forceSinglePass=true
    const sweep=new T.Mesh(new T.RingGeometry(.69,4.114,64),veil)
    rotorExposure=sweep
    sweep.name='rotorExposure'
    // Four tapered exposure arcs trail the blades, all in one existing draw.
    const positions=sweep.geometry.attributes.position
    const tint=[]
    for(let i=0;i<positions.count;i++){
      const phase=Math.atan2(positions.getY(i),positions.getX(i))
      const glow=.43+.57*((1+Math.cos(4*phase+.75))/2)**3
      tint.push(glow,glow,glow)
    }
    sweep.geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3))
    veil.vertexColors=true
    sweep.rotation.x=-half
    sweep.visible=false
    hub.add(sweep)
  }

  // The moving panels share the body paint. Translucent wakes, flames
  // and rotor wash have their own materials and are never painted.
  const panels=animated.filter(m=>m.material===stock&&m.name!=='rotorWash')
  function dress(code,next){
    if(style===code&&kit===next)return
    style=code
    kit=next
    const tint=paints[code]
    paint=sportFinish(tint?finish(tint):stock,kit)
    for(const panel of panels)panel.material=paint
    if(model.closedGlass){
      glass??=group.getObjectByName('glass')
      if(glass){
        originalGlass??=glass.material
        glass.material=sportGlass(originalGlass,kit)
      }
    }
  }
  const wear=hullWear(body,model.closedFrame,craftStats[kind])
  const panel=pilotPanel(group,kind,craftStats[kind])
  let rimSpeed=0,rimAngle=0,rotor=0,gear=0,rolling=0,harness=0,livery
  group.rotation.order='YXZ'
  let baseBodyMat
  group.userData.update=(v,time,dt,distance,seat,clock=time)=>{
    const {pitch,lean}=vehiclePose(v.kind?v:{...v,kind})
    group.rotation.x=pitch
    group.rotation.z=lean
    const alive=v.hp!==0,rpm=alive?min(1,max(0,v.rpm??0)):0
    const speed=abs(v.speed||0)
    if(kind==='hive'){
      const power=alive&&!v.destroyed&&v.grounded===false
      rimSpeed=T.MathUtils.damp(rimSpeed,power?(v.boost>0?7.8:5.4):0,3,dt)
      rimAngle=(rimAngle+rimSpeed*dt)%tau
    }
    if(field){
      field.visible=alive&&!v.destroyed&&v.grounded===false
      if(field.visible){
        field.rotation.y=kind==='hive'?-rimAngle:time*(v.boost>0?1.65:.74)
        field.material.opacity=min(1,.63+.07*sin(time*3.4)+speed*.009+(v.boost>0?.27:0))
      }
    }
    dress((v.style|0)%6,v.kit&131)
    const nextBodyMat=alive?paint:toasted
    if(nextBodyMat!==baseBodyMat){
      body.material=baseBodyMat=nextBodyMat
    }
    if(kind==='bizjet'&&v.airline&&!livery){
      livery=new T.Mesh(passengerLivery(),stock)
      livery.name='airline'
      body.add(livery)
    }
    if(livery)livery.visible=alive&&!!v.airline
    if(!v.destroyed){
      wreck.restore()
      wear.update(v.damage)
    }else wreck.pose(v)
    wing?.(v)
    panel.update(v,time,seat)
    if(kind==='jetpack')harness=v.boarding?harnessAmount(v.boarding.phase):clampHarness(harness,!!v.seats?.[0],dt)
    let advance=rpm*dt*27
    if(hub){
      const pace=min(1,speed/craftStats.gunship.speed)
      // Four identical blades repeat at 90 degrees. Keep the displayed
      // step below 45 degrees even after a dropped frame, without snapping
      // to the nearest quarter turn or changing the simulated engine RPM.
      advance=min(.69,rpm*dt*(15+1.5*pace))
      tailPhase=(tailPhase+min(.72,rpm*dt*21))%tau
      rotorExposure.visible=rpm>.12&&!v.destroyed
      rotorExposure.material.opacity=rpm*rpm*(.21+.08*pace)
    }
    rotor=(rotor+advance)%tau
    rolling=(rolling+(v.speed||0)*dt/((kind==='maglev'||kind==='lumen')?.431:.354))%tau
    const deploy=v.deploy||0,tilt=deploy*half,flicker=.91+.09*sin(time*37)
    for(const m of animated){
      if(v.destroyed){
        if(!m.userData.brokenMount)m.userData.brokenMount={visible:m.visible}
        m.visible=false
        continue
      }
      if(m.userData.brokenMount){
        m.visible=m.userData.brokenMount.visible
        delete m.userData.brokenMount
      }
      if(kind==='kraken'&&(m.name==='abyssIris'||m.name.startsWith('tentacle'))){
        const wake=v.waking?max(0,min(7,7+clock-v.waking)):7
        if(m.name==='abyssIris'){
          const size=(.84+.12*cos(time*2.3))*(.22+.78*min(1,max(0,wake-5.4)))
          m.scale.set(size,size,1)
          m.rotation.z=.38*sin(time*1.4)+.6*(1-size)
          continue
        }
        const j=Number(m.name.at(-1)),base=j*tau/8+PI/8
        const immersion=max(0,min(1,(1-(v.y??0))*.5))
        const phase=time*1.91+sin(time*1.31)*min(.58,speed*.032)*(1-.22*immersion)+j*2.39
        const damaged=v.armDamage?.[j]??0,broken=damaged>=250
        // Fold before approaching the adjacent submarine and retaining pylons.
        const dock=v.y< -34&&Math.abs(v.x+1450)<14&&v.z>114&&v.z<160
        const limit=min(v.armSpace?.[j]??1,dock ? .79+max(0,v.z-145)*.3 : Infinity)
        const loose=min(1,max(0,limit-1)),release=min(1,max(0,wake-.72*j))
        const strike=v.smash&&cos(base+(v.yaw||0)-Math.atan2(v.smash.x-v.x,v.smash.z-v.z))>.707
        const grab=v.gripping&&cos(base)>.9
        const raise=strike?sin(PI*max(0,min(1,(v.smash.at-clock)/.65))):v.shock?max(0,min(1,1-(v.shock-clock)/2.2)):0
        const reach=v.shock||strike?4.77:grab?3.22:3.54-min(2.24,speed*(.054+.043*immersion))
        const spread=broken?.32:min(limit,reach)*(.93+.07*cos(phase))*(.4+.6*release)
        const drag=max(-.12,min(.12,(v.spin||0)*.084))
        m.rotation.set(-.023+.022*sin(phase)-raise*.24-(grab?.13:0),base+loose*(.085*sin(phase*.7)-drag-(grab?.17*Math.sign(sin(base)):0)),.12*cos(phase),'YXZ')
        m.scale.set(1.89,1.23,spread)
        const bend=broken?.04:(.31+.69*loose)*release*(grab?.3:1)
        m.morphTargetInfluences[0]=bend*sin(phase)+(damaged?.052*sin(time*27):0)
        m.morphTargetInfluences[1]=bend*cos(phase)
        continue
      }
      switch(m.name){
        case 'gravityRing':m.rotation.y=time*(v.field?3.4:.58);break
        case 'battery':case 'bore':articulate(m,v);break
        case 'innerRing':case 'outerRing':case 'voidCore':{
          const outer=m.name==='outerRing',pace=Math.min(1,Math.abs(v.speed||0)/66.6667)
          const wake=v.startEnd?min(1,max(0,clock+3-v.startEnd)):v.id==='cclassified'?0:1
          const spin=(.08+.92*wake)*(1+pace+(v.gateActive?4:0))
          m.rotation.y=(m.rotation.y+dt*(outer?-.54:m.name==='innerRing'?1.14:1.8)*spin)%tau
          if(m.name==='voidCore')m.scale.setScalar(.43+.57*wake+(v.gateActive?.032*sin(8*time):0))
          m.rotation.x=-.12*pace
          if(m.name==='voidCore')m.position.y=1.15*(2.78+.12*sin(time*2.7))
          break
        }
        case 'flywheel':m.rotation.y=rimAngle;break
        case 'iris':m.rotation.y=time*1.23;break
        case 'driveRim':
          m.rotation.y=rotor
          m.material=field.visible?litRim:paint
          break
        case 'wheelDoor':
          m.visible=deploy>.04
          m.scale.y=max(.01,deploy)
          m.position.y=.355+.311*(1-deploy)
          break
        case 'roadWheel':
          m.visible=deploy<.94
          m.rotation.order='YXZ'
          m.rotation.x=rolling
          m.rotation.y=m.position.z>0?(v.steer||0)*.37*(1-deploy):0
          break
        case 'magRing':m.rotation.x=rolling;break
        case 'stand':{
          // Draw the support up into the tank as the wearer takes the load.
          const load=harness*harness*(3-2*harness)
          m.position.y=.234*load
          m.scale.y=1-.82*load
          m.scale.x=m.scale.z=1-.53*load
          m.visible=!rpm&&load<1
          break
        }
        case 'aftRotor':m.rotation.y=-rotor;break
        case 'radar':m.rotation.y=alive?time*2.4:0;break
        case 'foldWing':
          // Slide the folded wing aft along its root before crossing the sill.
          m.position.z=-.093
          m.rotation.y=Math.sign(m.position.x)*1.57*(1-deploy)
          m.scale.y=m.scale.z=.118+.882*deploy
          break
        case 'verticalPlume':
          m.visible=alive&&rpm>.04&&deploy>.04
          m.scale.y=rpm*deploy*flicker
          break
        case 'harness':
          m.rotation.y=Math.sign(m.position.x)*.85*(1-harness*harness*(3-2*harness))
          break
        case 'packPlume':
          m.visible=alive&&rpm>.04
          m.scale.y=rpm*flicker
          break
        case 'duct':
        case 'liftFan':
        case 'liftPlume':
          m.position.y=m.userData.base[1]+.32*sin(tilt)**2
          m.rotation.x=tilt
          if(m.name==='liftFan')m.rotation.y=Math.sign(m.position.x)*rotor*2
          if(m.name==='liftPlume'){
            m.visible=alive&&rpm>.04
            m.scale.y=rpm*flicker
          }
          break
        case 'rimBearing':m.rotation.y=v.turret||0;break
        case 'leftChain':
        case 'rightChain':{
          const side=m.name==='leftChain'?-1:1,active=chainSide(v)===side
          // Park the other gun along its own flank. Follow the shortest
          // outside arc around the wing instead of sweeping through the cabin.
          const azimuth=v.turret||0
          const park=side*Math.abs(azimuth)
          const recoil=active?v.recoil||0:0
          const spin=m.userData.spin||0
          m.userData.spin=spin+((recoil>0?54:0)-spin)*min(1,dt*13)
          m.rotation.z=(m.rotation.z+dt*m.userData.spin)%tau
          aimBarrel(m,active?v:{kind,turret:park,elevation:v.elevation,recoil:0},kind,true)
          m.position.x+=(side-1)*hardpoints[kind][0]
          break
        }
        case 'turret':
          aimBarrel(m,v,kind,true)
          break
        case 'tailRamp':m.rotation.x=-deploy*2.01;break
        case 'payload':m.visible=!!v.load&&!v.sling;break
        case 'cabinDoor':m.rotation.z=-deploy*2.52;break
        case 'rudder':m.rotation.y=(v.steer||0)*.59;break
        case 'bubbles':
          m.visible=alive&&rpm>.02&&v.y<water[0].y-2.58
          m.position.y=1.882+time%.367
          m.position.x=.077*sin(time*2.7)
          m.rotation.y=.45*sin(time*1.33)
          m.rotation.x=-.05-speed*.057
          m.scale.y=min(1,max(0,(water[0].y-v.y-2.32)/2.25))
          break
        case 'mainRotor':m.rotation.y=rotor;break
        case 'tailRotor':m.rotation.x=hub?-tailPhase:-rotor*3;break
        case 'landingGear':
          gear=v.gear==null?T.MathUtils.damp(gear,(v.y||0)>2.5?1:0,6,dt):1-v.gear
          m.position.y=v.gearBent&&v.grounded?.046:gear*.475
          m.rotation.z=v.gearBent?.062:0
          m.rotation.x=v.gearBent?.022:0
          m.scale.y=v.gearBent?.79:1
          m.visible=gear<.98
          break
        case 'turbine':m.rotation.z=rotor*2;break
        case 'hotAir':
          m.visible=alive&&rpm>.41&&speed>8
          m.scale.set(1,1+.058*sin(34*time),rpm*(1+.13*sin(25*time)))
          m.rotation.x=.034*sin(time*29)
          break
        case 'vectorPlume':
          m.visible=alive&&speed>5&&rpm>.4
          m.scale.z=rpm*flicker
          break
        case 'outboard':m.rotation.y=(v.steer||0)*.53;break
        case 'elevon':{
          const deflection=kind==='jet'&&abs(v.bank)>.63?-.42*(v.steer||0):(v.bank||0)*.65
          m.rotation.x=(v.pitch||0)*.47+Math.sign(m.position.x)*deflection
          break
        }
        case 'rotorWash':{
          m.visible=false
          if(!alive||rpm<.21||!Number.isFinite(v.x+v.y+v.z))break
          const river=water[0],wet=wetAt(v.x,v.z)
          const floor=wet?river.y:ground(v.x,v.z,v.y)
          const h=v.y-floor
          if(h>7)break
          const vertical=kind==='vtol'?cos(tilt):1
          if(vertical<.08)break
          const span=kind==='vtol'?1.42:kind==='tandem'?3.3:2.8
          const [x,,z]=m.userData.base
          const r=span*(.65+rpm*.29+.104*sin(6*time+z+x)+.057*h)*vertical
          m.visible=true
          m.material=wet?foam:dust
          m.rotation.set(-pitch,time*1.53,-lean,'ZXY')
          const y=cos(pitch)*(.036-h)+sin(pitch)*z
          m.position.set(cos(lean)*x+sin(lean)*y,cos(lean)*y-sin(lean)*x,cos(pitch)*z-sin(pitch)*(.036-h))
          m.scale.set(r,vertical*rpm*1.37*(1-h/7),r)
          break
        }
        case 'waterJets':{
          // Nozzle position is fixed in hull space, even when jumping a crest.
          const power=max(0,(rpm-.44)/.56)
          m.visible=alive&&power>.075&&v.speed>.4
          m.scale.set(1,power*(.92+.08*sin(time*21)),power*(.87+.13*sin(time*16)))
          break
        }
        case 'wake':
          m.visible=alive&&speed>.6
          m.scale.y=min(1.27,speed*.105)*(.87+.13*sin(time*19))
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
  group.userData.dispose=()=>{if(field)field.material.dispose();wreck.restore();wear.dispose();panel?.dispose();for(const m of animated)if(m.isInstancedMesh)m.dispose()}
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
  body.scale.set(1.95,1.95,1).multiplyScalar(1.8)
  plume.scale.set(3,3,2.6)
  plume.position.z=-.481*1.8
  root.add(body,plume)
  root.userData.update=(_v,t)=>{plume.scale.z=2.6+.31*sin(t*48)}
  root.userData.dispose=()=>{}
  return root
}
