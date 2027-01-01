import {coachForm} from './coach-form.js'
import {CylinderGeometry} from 'three'
import {parts,enamel,carbon,chrome,red,dark,ice,amber,rubber,cyan} from './coach.js'
import {roadSpecs} from './rules.js'
import {lowSeat} from './seat-posture.js'
import {spines,gtFender,gtRoof,gtScreen,prototypePanes} from './sport-shell.js'

const {sin,cos,PI,abs,max,sqrt}=Math
const gold=0xe7b352,white=0xfffcf4,sides=[-1,1]
const drum=new CylinderGeometry(.5,.5,1,20)
const sample=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const mix=(a,b,t)=>a+(b-a)*t

// A curved aerofoil with rolled leading edge and thin trailing lip.
function foil(m,color,x0,x1,z,h,chord,rise=0,sweep=0){
  m.skin(color,sample(14,k=>{
    const u=2*k-1,x=mix(x0,x1,k),f=abs(u)**2
    const y=h+rise*f,q=z-sweep*f
    return [[x,y+.012,q-.5*chord],[x,y+.038,q-.122*chord],[x,y+.009,q+.423*chord],
      [x,y-.003,q+.5*chord],[x,y-.021,q+.352*chord],[x,y-.002,q-.488*chord],[x,y+.012,q-.5*chord]]
  }))
}

function cockpit(body,spec,gt,mirrors){
  const {skin,add,face,rail}=body
  const accent=gt?gold:enamel
  const {seatZ:z,seatY:y}=spec
  const point=(x,h,d)=>[x,y+h*.841,z+d+.093-.713*Math.min(h,.657)]
  skin(rubber,[[-.028,.257],[.27,.391],[.53,.376],[.65,.36],[.699,.21],[.909,.205],[.938,.157]]
    .map(([h,w])=>[point(-w,h,-.21),point(-w*.88,h,-.378),point(-w*.64,h,-.366),point(0,h,-.312),
      point(w*.64,h,-.366),point(w*.88,h,-.378),point(w,h,-.21)]))
  for(const s of sides){
    rail(accent,point(.155*s,.637,-.313),point(.198*s,.019,-.269),.059,.024)
    rail(chrome,point(.185*s,.571,-.301),point(.181*s,.538,-.297),.075,.027)
    // Carbon-shell mirrors on stalks, with an inset face toward the driver.
    const x=(gt?.668:.623)*s,start=body.count()
    rail(carbon,[s*.421,.659,.339],[x,.832,.366],.025,.036)
    const rim=(d,w)=>sample(12,t=>[x+.118*w*cos(2*PI*t),.834+.044*w*sin(2*PI*t),.341+d])
    skin(accent,[rim(0,.97),rim(.043,1),rim(.102,.35),rim(.11,0)])
    const lens=body.count()
    face(chrome,rim(-.003,.902).slice(0,-1))
    mirrors.push({side:s,start,lens,end:body.count(),pivot:[s*.421,.659,.339]})
    add(dark,.284*s,y+.496,z+.51,.14,.18,.039)
    const pedal=y+.109+lowSeat(gt?'gt1':'f1').pedal
    add(chrome,s*.18,pedal,z+.802,.089,.113,.016,.54)
    for(let i=-1;i<=1;i++)add(rubber,s*.18,pedal+.019*i,z+.79+.011*i,.086,.008,.009,.54)
    for(let j=0;j<4;j++)add(j%2?amber:cyan,s*(.238+.029*j),y+.516,z+.488,.014,.016,.006)
  }
  add(rubber,0,y-.027,z,.74,.069,.638)
  add(dark,0,y+.453,z+.645,.72,.152,.159)
  rail(carbon,[0,y+.413,z+.537],[0,y+.49,z+.209],.061,.076)
  add(carbon,0,y+.576,z+.394,.288,.128,.048,.357)
  add(0x1d2d3c,0,y+.576,z+.368,.258,.104,.013,.357)
  for(const s of sides)for(let j=0;j<3;j++)add(j===2?red:cyan,.108*s,y+.553+.025*j,z+.343+.009*j,.015,.013,.016)
}

function tub(body,kind){
  const gt=kind==='gt1',spine=spines[kind]
  const section=([z,w,b,y],p)=>[w*p,y-.062*abs(p)**3*(y-b),z]
  for(const s of sides){
    const side=spine.map(row=>{
      const [z,w,b,h]=row,u=w*s
      return [[u*.8,b,z,.6],[u*.947,b+.07*(h-b),z,.75],[u,b+.67*(h-b),z,.89],section(row,s),section(row,s*.939)]
    })
    body.skin(enamel,side)
    for(const path of [spine.slice(0,4),spine.slice(5)]){
      body.skin(enamel,path.map(row=>[section(row,s*.94),section(row,s*.739),section(row,s*.246),section(row,0)]))
      body.skin(gt?gold:white,path.map(row=>[gt?.852:0,gt?.897:.39].map(f=>{
        const [x,y,z]=section(row,s*f)
        return [x,y+.006,z]
      })))
    }
    const c=spine[3],f=spine[5]
    body.skin(carbon,[c,spine[4],f].map(row=>[section(row,s),section(row,s*.865),[s*.349,.205,row[0]]]))
  }
  body.skin(carbon,spine.map(([z,w,b])=>[[-w*.81,b,z],[w*.81,b,z]]))
  for(const row of [spine[0],spine.at(-1)]){
    const [z,w,b]=row
    body.face(enamel,[[-w*.8,b,z],[w*.8,b,z],section(row,1),section(row,0),section(row,-1)])
  }
}

function endurance(body){
  const {skin,face,rail,add,stamp}=body
  skin(enamel,sample(12,k=>sample(16,j=>gtRoof(2*j-1,mix(-.48,.37,k)))))
  skin(carbon,sample(12,k=>sample(16,j=>{
    const f=2*j-1
    return [f*mix(.354,.493,k),mix(gtRoof(f,-.48)[1],.77,k),-.48-1.618*k]
  })))
  // The canopy front and sides share their exact boundary with the glass.
  for(const s of sides){
    skin(gold,sample(16,t=>[gtScreen(s,t),gtScreen(s*.972,t)].map(([x,y,z])=>[x+s*.004,y+.003,z+.006])))
    skin(carbon,sample(10,t=>{
      const [x,y,z]=gtRoof(s,mix(-.48,.37,t))
      return [[x,y+.002,z],[x+s*.008,y-.033,z]]
    }))
    rail(carbon,[s*.353,1.069,-.48],[s*.507,.734,-.66],.044,.053)
    face(enamel,[[s*.507,.734,-.66],[s*.356,1.069,-.48],[s*.432,.769,-1.85]])
    // The gaps between the raised fenders and the tapered nose are open.
    // No opaque body volume spans either duct.
    const strip=(row,f,dy=0)=>{
      const [z,x,w,y]=row
      return [s*(x+w*f),y-(.031+.097*abs(f)**2)*.799+dy,z]
    }
    const sections=gtFender.map(row=>[-1,-.872,-.664,-.331,0,.312,.673,.899,1].map(f=>strip(row,f)))
    skin(enamel,sections)
    skin(gold,gtFender.map(row=>[strip(row,-.816,.007),strip(row,-.74,.007)]))
    skin(gold,gtFender.map(row=>[strip(row,.816,.007),strip(row,.757,.007)]))
    skin(carbon,sections.map((row,i)=>{
      const [x,y,z]=row[0]
      return [[x,y,z],[x+s*.017,y*.6,z],[x+s*.071,.102,z]]
    }))
    const stations=gtFender.map(row=>row[0])
    for(const [z,r] of [[1.52,.35],[-1.47,.367]]){
      stations.push(z-r-.079,z+r+.079)
      for(let i=0;i<=20;i++)stations.push(z+(r+.03)*cos(PI*i/20))
    }
    const lip=stations.sort((a,b)=>a-b).map(z=>{
      const i=max(1,gtFender.findIndex(row=>row[0]>=z-1e-7))
      const a=gtFender[i-1],b=gtFender[i],k=(z-a[0])/(b[0]-a[0])
      const [x,h]=strip(a.map((n,j)=>mix(n,b[j],k)),1)
      const r=z>0?.35:.367,delta=z-(z>0?1.52:-1.47)
      const low=abs(delta)>r+.03001?.105:r+sqrt(max(0,(r+.03)**2-delta*delta))
      return [[x,h,z],[x,mix(low,h,.662),z],[x,low,z],[x-s*.107,low,z]]
    })
    skin(enamel,lip)
    skin(gold,lip.map(([,,[x,y,z]])=>[[x+s*.006,y,z],[x+s*.006,y+.019,z]]))
    // Hollow the forward-facing return of the rear intake and wrap its
    // gold lip around the sill. The tunnel itself is inboard of the wheel.
    const scoop=[[-1.048,.141,1.034],[-.903,.498,1.027],[-.817,.539,1.022],[-.33,.492,1.009],[.032,.433,1.002],[.174,.153,1.004]]
    skin(rubber,scoop.map(([z,y,x])=>[[s*x,y,z],[s*x,.137,z]]))
    skin(gold,scoop.map(([z,y,x])=>[[s*x,y,z],[s*(x+.005),y+.017,z]]))
    skin(carbon,scoop.map(([z,y,x])=>[[s*x,y+.019,z],[s*(x-.067),y+.053,z]]))
    for(let i=0;i<4;i++)rail(carbon,[s*1.021,.164+i*.054,-.878],[s*1.01,.164+i*.062,-.302],.017,.014)
    // Slotted, sloping lamp cassette, each lens in a distinct recess.
    const lens=(k,r,dy)=>{
      const a=k<.364?14:13,f=a===14?k/.364:(k-.364)/.636
      return strip(gtFender[a].map((v,i)=>mix(v,gtFender[a-1][i],f)),r*.374,dy)
    }
    const row=(k,w,d)=>[-w,0,w].map(r=>lens(k,r,d))
    skin(carbon,sample(12,k=>row(k,1.27,.021)))
    for(let i=0;i<4;i++){
      skin(chrome,[0,.09,.186].map(a=>row(.052+.239*i+a,1.015,.032)))
      skin(ice,[0,.081,.159].map(a=>row(.066+.239*i+a,.797,.036)))
    }
    for(const n of [.296,.478]){
      rail(carbon,[s*n,.11,2.43],[s*(n+.13),.363,2.013],.014,.081)
      rail(gold,[s*n,.147,2.43],[s*(n+.13),.4,2.013],.011,.013)
    }
    rail(gold,[s*.982,.118,2.449],[s*1.017,.337,2.193],.021)
    rail(gold,[s*.181,.213,2.431],[s*.219,.248,2.362],.021,.027)
    rail(gold,[s*.219,.248,2.362],[s*.274,.359,2.123],.018,.021)
    rail(gold,[s*.181,.217,2.431],[0,.218,2.432],.021,.037)
    face(carbon,[[s*.982,.118,2.449],[s*1.017,.337,2.193],[s*1.039,.118,2.069]])
    skin(carbon,[[[s*.504,.115,-.89],[s*.948,.116,-.89]],[[s*.41,.123,.86],[s*.951,.125,.86]],
      [[s*.45,.123,1.029],[s*.545,.108,1.029]]])
    skin(dark,[[[s*.51,.14,.519],[s*.928,.166,.519]],[[s*.52,.55,.817],[s*.91,.531,.817]]])
    rail(gold,[s*.502,.535,.804],[s*.975,.536,.804],.017,.016)
    rail(gold,[s*.998,.098,.987],[s*.998,.098,-1.017],.027,.024)
    for(let j=0;j<4;j++)rail(carbon,[s*.56,.734,-1.063-j*.136],[s*.808,.849,-1.083-j*.136],.087,.02)
    const x=s*.986
    face(enamel,[[x,1.262,-2.473],[x,1.236,-2.081],[x,.551,-2.008],[x,.497,-2.417]])
    rail(gold,[x,1.26,-2.47],[x,.495,-2.417],.024,.027)
    rail(carbon,[s*.45,.546,-2.148],[s*.49,1.107,-2.32],.058,.111)
    rail(red,[s*.198,.551,-2.445],[s*.913,.585,-2.433],.033,.045)
    stamp(drum,chrome,s*.399,.462,-2.411,.151,.095,.152,PI/2)
    stamp(drum,dark,s*.399,.462,-2.465,.117,.01,.117,PI/2)
    for(let i=0;i<4;i++)add(carbon,s*(.109+i*.198),.177,-2.19,.024,.193,.551,.199)
  }
  skin(carbon,[[[-1.018,.075,2.049],[1.018,.075,2.049]],[[-1.014,.079,2.463],[1.014,.079,2.463]],
    [[-1.014,.108,2.463],[1.014,.108,2.463]],[[-.971,.129,2.13],[.971,.129,2.13]]])
  skin(gold,[[[-1.016,.11,2.464],[1.016,.11,2.464]],[[-1.016,.119,2.464],[1.016,.119,2.464]]])
  foil(body,carbon,-.987,.987,-2.279,1.079,.325,.038,.018)
  face(enamel,[[0,.744,-2.169],[0,1.055,-1.819],[0,1.151,-1.602],[0,1.127,-.591],[0,.694,-.603]])
  rail(gold,[0,1.153,-1.602],[0,1.057,-1.819],.025,.022)
  rail(gold,[0,1.057,-1.819],[0,.744,-2.169],.024,.019)
  skin(carbon,[[[-.131,1.056,-.369],[-.081,1.13,-.369],[.081,1.13,-.369],[.131,1.056,-.369]],
    [[-.132,.927,-1.432],[-.081,.985,-1.432],[.081,.985,-1.432],[.132,.927,-1.432]]])
  add(rubber,0,.446,-2.361,1.862,.28,.127)
  add(red,0,.36,-2.435,.067,.178,.017)
}

function formula(body){
  const {skin,face,rail,add,stamp}=body
  for(const s of sides){
    for(const [x,r,z] of [[.858,.36,1.66],[.812,.36,-1.8]]){
      for(const y of [.242,.436])for(const q of [-.298,.283]){
        rail(carbon,[s*(z>0?.204:.231),y,z+q],[s*(x-.161),r+(y-.34)*.764,z],.029,.051)
      }
      rail(chrome,[s*.312,.527,z+.168],[s*(x-.198),.233,z+.039],.023)
      rail(rubber,[s*.26,.454,z-.154],[s*(x-.16),.337,z-.022],.028)
      stamp(drum,0x373f51,s*(x-.197),.36,z,.249,.089,.249,0,0,PI/2)
      add(0xbb151b,s*(x-.166),.386,z-.163,.06,.159,.087,.267)
    }
    // Deep sidepod undercut with hollow forward opening, inset cowl,
    // shoulder-white arc and a pinched tail leaving space for the rear tyre.
    const stations=[[-1.77,.447,.475],[-1.36,.542,.518],[-1.03,.702,.586],[-.68,.822,.642],
      [-.21,.87,.671],[.288,.841,.636],[.543,.789,.598]]
    skin(enamel,stations.map(([z,x,y])=>[[s*.242,y,z],[s*x*.742,y+.045,z],[s*x*.907,y+.029,z],
      [s*x,y-.029,z],[s*x*.978,y-.119,z],[s*x*.81,.245,z],[s*x*.869,.107,z]]))
    skin(white,stations.map(([z,x,y],i)=>[[s*x*.777,y+.046,z],[s*x*.913,y+.033,z],
      [s*x*1.005,y-.028,z],[s*x*.986,y-.049-.244*(1-i/6),z]]))
    face(rubber,[[s*.386,.576,.548],[s*.705,.619,.548],[s*.792,.554,.548],[s*.582,.248,.548],[s*.372,.277,.548]])
    rail(white,[s*.783,.558,.56],[s*.589,.239,.566],.057,.037)
    skin(carbon,stations.map(([z,x])=>[[s*.131,.095,z],[s*x*1.025,.095,z],[s*x*1.025,.133,z],[s*x*.978,.165,z]]))
    face(carbon,[[s*.726,1.099,-2.675],[s*.726,.992,-2.113],[s*.726,.354,-2.304],[s*.726,.314,-2.706]])
    face(enamel,[[s*.731,1.09,-2.667],[s*.731,.987,-2.134],[s*.731,.658,-2.207],[s*.731,.822,-2.685]])
    rail(carbon,[s*.113,.387,-2.25],[s*.193,.858,-2.399],.059,.114)
    rail(enamel,[s*.109,.158,2.446],[s*.118,.083,2.39],.047,.143)
    rail(carbon,[s*.424,1.027,-.467],[s*.337,.713,-.487],.058,.071)
    rail(enamel,[s*.372,.726,-.502],[s*.204,1.042,-.727],.165,.147)
    for(let i=0;i<6;i++)rail(rubber,[s*.421,.714,-.604-.064*i],[s*.638,.677,-.604-.064*i],.035,.018)
  }
  const halo=sample(32,k=>{
    const t=PI*k
    return [.431*cos(t),1.03+.088*sin(t),-.455+1.069*sin(t)**.728]
  })
  skin(carbon,halo.map(([x,y,z],i)=>sample(10,k=>{
    const t=PI*i/32,f=.033*cos(k*2*PI)
    return [x+f*cos(t),y+.028*sin(k*2*PI),z+f*sin(t)]
  })))
  rail(carbon,[0,.67,.765],[0,1.119,.611],.025,.049)
  // Tall roll hoop and hollow intake return to the exhaust spine.
  const inlet=(z,h,w,r)=>sample(20,k=>[w*cos(k*2*PI),h+r*sin(k*2*PI),z])
  skin(enamel,[inlet(-.563,1.043,.188,.184),inlet(-.676,1.052,.214,.181),
    inlet(-1.124,.944,.216,.161),inlet(-1.82,.731,.122,.087),inlet(-2.207,.556,.088,.044)])
  skin(white,[inlet(-.562,1.043,.189,.185),inlet(-.558,1.043,.139,.141)])
  face(rubber,inlet(-.563,1.043,.142,.142).slice(0,-1))
  face(enamel,[[0,.657,-2.17],[0,1.117,-1.014],[0,1.227,-.662],[0,.398,-.636]])
  stamp(drum,chrome,0,.518,-2.344,.17,.357,.17,PI/2)
  stamp(drum,dark,0,.518,-2.526,.143,.018,.143,PI/2)
  for(let i=-3;i<=3;i++)add(carbon,i*.152,.217,-2.34,.031,.241,.647,.203)
  add(red,0,.325,-2.684,.082,.18,.031)
  foil(body,carbon,-.72,.72,-2.391,.847,.427,.043)
}

export function frontWing(){
  const m=parts()
  for(const s of sides){
    const x=.981*s
    for(let j=0;j<4;j++){
      const h=.083+j*.044,z=2.571-j*.106
      foil(m,j===0||j===2?carbon:j===1?white:enamel,s*.087,x,z,h,.185,.016+j*.016,-.015)
    }
    m.face(enamel,[[x,.088,2.716],[x,.267,2.633],[x,.306,2.128],[x,.083,2.1]])
    m.rail(white,[x,.264,2.633],[x,.303,2.125],.013,.017)
    m.add(carbon,x,.079,2.386,.084,.026,.656)
  }
  return m.finishMesh()
}

export function activeWing(kind){
  const m=parts(),drs=kind==='f1'
  foil(m,drs?white:enamel,drs?-.709:-.855,drs?.709:.855,0,0,drs?.27:.227,.021)
  if(drs){
    for(const s of sides)m.add(enamel,s*.611,.018,0,.197,.042,.275)
  }else for(const s of sides)m.add(carbon,s*.516,-.122,.024,.032,.252,.078,-.18)
  return m.finishMesh()
}

export function buildPrototype(kind){
  const spec=roadSpecs[kind],body=parts(),glass=parts(),mirrors=[]
  tub(body,kind)
  cockpit(body,spec,kind==='gt1',mirrors)
  if(kind==='f1')formula(body)
  else endurance(body)
  coachForm(body,kind)
  const panes=prototypePanes(kind)
  for(const pane of panes)glass.panel(white,pane)
  return {prototype:true,closedFrame:body.finishMesh(),closedGlass:panes.length?glass.finishMesh():null,
    panes,axles:spec.axles,doors:[],rim:kind,mirrors}
}
