import { parts, enamel, chrome, carbon, rubber, dark, red, ice, amber, cyan } from './coach.js'
import { newCraft, cabins } from './fleet-craft-data.js'

// Lofted frames and machinery share coach's packed vertex and finish tables.
// +Z is the nose. Only actuated parts get a separate draw, and the compiled
// geometry is cached by kind and shared by garage and road instances.
const {PI,sin,cos,abs,min,max}=Math
const tau=2*PI,sides=[-1,1],white=0xeceff6,steel=0x69758a,brass=0xe4ac57,navy=0x0c2140
const sweep=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const loop=(n,fn)=>sweep(n,k=>fn(cos(k*tau),sin(k*tau),k))
function path(b,c,pts,r=.027){
  for(let j=1;j<pts.length;j++)b.rail(c,pts[j-1],pts[j],r)
}
function loft(b,c,rows,n=16,x=0){
  b.skin(c,rows.map(([z,y,w,h])=>loop(n,(a,d)=>[x+w*a,y+h*d,z])))
}
const axial=(b,c,x,y,rows,n)=>loft(b,c,rows.map(([z,r])=>[z,y,r,r]),n,x)
const vertical=(b,c,x,z,rows,n=16)=>b.skin(c,rows.map(([y,r])=>loop(n,(a,d)=>[x+a*r,y,z+d*r])))
const transverse=(b,c,y,z,rows,n=16)=>b.skin(c,rows.map(([x,r])=>loop(n,(a,d)=>[x,y+r*a,z+r*d])))
function fairing(b,c,profiles){
  // A chine, two shoulders and a hollow cockpit sill for faceted fuselages.
  for(const s of sides)b.skin(c,profiles.map(([z,w,keel,top,hole=0])=>{
    const h=top-keel
    return [[0,keel,z,.59],[w*s*.68,keel+.08*h,z,.63],[w*s,keel+.47*h,z,.78],
      [w*s*.965,keel+.79*h,z,1],[w*s*.8,top,z,1.14],[s*hole,top,z]]
  }))
}
function seat(b,x,y,z,paint,drive=false){
  b.skin(carbon,sweep(8,k=>{
    const f=k*2-1,u=x+f*.33,q=f*f
    return [[u,y-.14,z+.311],[u,y-.034,z+.35],[u,y+.069*q,z+.232],[u,y+.078*q,z-.254],
      [u,y+.62-.093*q,z-.403+.072*q],[u,y+.74-.134*q,z-.508+.07*q],[u,y-.144,z-.482],[u,y-.14,z+.311]]
  }))
  b.skin(paint,sweep(8,t=>{
    const f=t*2-1,u=x+.292*f,q=f*f
    return [[u,y+.074*q,z+.31],[u,y+.01+.091*q,z-.196],[u,y+.128,z-.261+.092*q],
      [u,y+.575,z-.35+.093*q],[u,y+.61,z-.413]]
  }))
  b.add(paint,x,y+.745,z-.432,.345,.226,.122,-.093)
  for(const s of sides)b.rail(brass,[x+s*.228,y+.544,z-.31],[x+s*.21,y+.554,z-.411],.024)
  if(!drive)return
  b.add(carbon,x,y+.438,z+.664,.732,.26,.223,-.24)
  b.add(0x132b3a,x,y+.469,z+.547,.568,.208,.029,-.24)
  for(let j=0;j<11;j++)b.add(j===7?amber:cyan,x+(j-5)*.044,y+.478+.021*sin(j*.64),z+.512,.022,.036+.029*cos(j*.64),.015,-.24)
  b.add(0x47705b,x,y+.413,z+.51,.48,.017,.01)
  b.rail(chrome,[x,y-.046,z+.394],[x,y+.417,z+.329],.043)
  b.add(rubber,x,y+.435,z+.336,.412,.053,.066)
  for(const s of sides)b.add(dark,x+s*.198,y+.481,z+.334,.063,.157,.072,-.22)
  b.add(red,x+.193,y+.558,z+.319,.05,.019,.051)
}
function handlebars(b,y,z){
  for(const s of sides){
    b.rail(chrome,[0,y-.228,z],[.253*s,y,z-.158],.041)
    b.add(rubber,.312*s,y,z-.158,.208,.063,.058)
    b.rail(chrome,[.215*s,y-.03,z-.131],[.408*s,y-.078,z-.088],.011)
    b.add(s<0?red:cyan,.19*s,y+.019,z-.163,.028,.028,.049)
  }
  b.add(carbon,0,y-.052,z-.121,.241,.146,.074,-.51)
  b.add(cyan,0,y-.05,z-.168,.18,.081,.01,-.51)
}
function surround(b,panes,kind){
  if(!panes.length)return
  if(cabins[kind]){
    for(let j=0;j<cabins[kind].length;j++){
      const [w,y,h,back,z,rake,bow]=cabins[kind][j]
      const pts=panes[j*3].points
      for(const row of [0,65])path(b,carbon,pts.slice(row,row+13),.054)
      for(const offset of [0,6,12])b.rail(carbon,pts[offset],pts[65+offset],.063)
      for(const s of sides){
        for(const f of [0,1])b.rail(carbon,[s*w*(1-.2*f),y+h*f,back+.166*f],[s*w*(1-.2*f),y+h*f,z-rake*f],.055)
        for(const f of kind==='yacht'?[0,.22,.51,.76]:[0]){
          const at=back+(z-back)*f
          b.rail(carbon,[w*s,y,at],[w*.8*s,y+h,at+.166*(1-f)-rake*f],.078)
        }
      }
      b.skin(enamel,sweep(12,k=>{
        const f=k*2-1,x=f*w*.803,top=y+h+.029
        return [[x,top,back+.158],[x,top+.103*(1-f*f),z-rake-.32],[x,top,z-rake+bow*(1-f*f)]]
      }))
    }
  }else if(kind!=='sub'){
    const pts=panes[0].points
    for(const edge of [0,16])path(b,carbon,pts.filter((_,j)=>j%17===edge),.047)
    path(b,kind==='stealth'?brass:carbon,pts.slice(5*17,6*17),.043)
    if(kind==='skycar'||kind==='catamaran'){
      for(const edge of [0,16])path(b,chrome,pts.filter((_,j)=>j%17===edge).slice(1,-1).map(([x,y,z])=>[x*1.026,y+.006,z]),.016)
    }
  }
}
function wheel(b,x,y,z,r,w){
  transverse(b,rubber,y,z,[[-w,0],[-w,r*.77],[-w*.68,r],[w*.68,r],[w,r*.77],[w,0]].map(([u,r])=>[u+x,r]),20)
  transverse(b,chrome,y,z,[[x-w-.014,0],[x-w-.01,r*.55],[x+w+.01,r*.55],[x+w+.014,0]])
}
function landing(kind,b,part){
  const s=newCraft[kind],p=s.runway?parts():b
  const width=s.w*(s.runway?.15:kind==='gunship'?.232:.425)
  for(const end of [-1,1]){
    const z=s.d*(end>0?.31:-.213)
    const r=kind==='stealth'?.183:kind==='bizjet'?.238:.245
    for(const x of s.runway&&end>0?[0]:[-width,width]){
      p.rail(steel,[x*.653,.824,z-.169],[x,r,z],.108)
      p.rail(chrome,[x*.8,.703,z+.323],[x,r,z],.062)
      wheel(p,x,r,z,r,.073)
      if(kind==='bizjet')wheel(p,x+.172,r,z,r,.073)
    }
  }
  if(p!==b)part('landingGear',p,[0,0,0])
}
function wing(b,c,side,stations){
  b.skin(c,stations.map(([x,y,tail,tip,thickness=.12])=>{
    const z=tail+(tip-tail)*.72,u=x*side
    return [[u,y,tail,.68],[u,y+thickness*.8,(z+tail)/2,.98],[u,y+thickness,z,1.14],
      [u,y+.01,tip],[u,y-thickness*.59,z,.71],[u,y-.028,tail,.53],[u,y,tail,.68]]
  }))
}
function fin(b,c,s,stations){
  b.skin(c,stations.map(([x,y,back,nose])=>[[x*s-.037,y,back],[x*s,y,nose],
    [x*s+.037,y,back],[x*s-.037,y,back]]))
}
function turbine(b,x,y,z,r){
  axial(b,chrome,x,y,[[z-.29*r,1.1*r],[z,1.075*r],[z+.011,r],[z-.13*r,.881*r]],24)
  axial(b,dark,x,y,[[z-.139*r,r],[z-.14*r,0]],24)
  for(let j=0;j<18;j++){
    const a=j*tau/18
    const pt=(t,f)=>[x+f*r*cos(t),y+f*r*sin(t),z-.08*r]
    b.face(steel,[pt(a,.11),pt(a+.29,.956),pt(a+.426,.956),pt(a+.19,.12)])
  }
  axial(b,chrome,x,y,[[z-.096*r,.23*r],[z+.012*r,.16*r],[z+.055*r,0]])
}
function rotor(part,x,y,z,r,back=false){
  const m=parts()
  const count=back?3:4
  for(let j=0;j<count;j++){
    const a=tau*j/count
    const pt=(d,w,t)=>[r*d*cos(a)+w*sin(a),t,r*d*sin(a)-w*cos(a)]
    const row=(d,w)=>[pt(d,-w,0),pt(d,-w*.4,.037),pt(d,w,.005),pt(d,-w,0)]
    m.skin(carbon,[row(.04,.071),row(.19,.12),row(.92,.119)])
    m.skin(amber,[row(.92,.119),row(.953,.115)])
    m.skin(steel,[row(.953,.115),row(1,.096)])
    m.rail(chrome,[0,0,0],pt(.16,0,.041),.049)
  }
  vertical(m,carbon,0,0,[[-.17,.089],[0,.166],[.128,.149],[.14,0]])
  part(back?'aftRotor':'mainRotor',m,[x,y,z])
}
function wake(part,width,length){
  const spray=parts()
  for(const s of sides)spray.skin(ice,sweep(24,t=>{
    const x=width*(.31+.49*t)+.46*t,z=-length*t,h=sin(PI*t)*(.083+.14*sin(t*24)**2)
    return [[s*x,.031,z],[s*(x+.18),h+.031,z],[s*(x+.4),.021,z]]
  }))
  part('wake',spray,[0,0,-length*.42])
}


function stealth(b,part){
  fairing(b,enamel,[[-3.94,.753,.54,1.076],[-1.61,1.24,.263,1.328],[-.46,1.094,.24,1.02],
    [.388,.983,.22,1.02,.449],[1.69,.91,.248,1.02,.553],[2.66,.737,.414,1.02,.457],
    [3.39,.52,.578,1.02],[4.284,.008,.722,.733]])
  for(const s of sides){
    const edge=[[.48,.804,-3.77,3.586,.22],[.942,.886,-3.82,2.931,.355],
      [1.56,.78,-3.701,1.729,.208],[2.992,.741,-3.423,-.295,.129],[4.894,.666,-3.299,-2.939,.061]]
    wing(b,enamel,s,edge)
    wing(b,carbon,s,[[.758,.65,-4.16,.873,.151],[1.563,.628,-3.671,.098,.135],[2.049,.612,-3.41,-.78,.09]])
    for(let i=1;i<edge.length;i++){
      const [x,y,z,t,w]=edge[i-1],[u,v,l,q,h]=edge[i]
      b.face(i%2?0x4b515e:0x2f3543,[[s*x,y+w+.006,z+.72*(t-z)],[s*u,v+h+.006,l+.72*(q-l)],[s*u,v+.024,q]])
      b.rail(i%2?steel:amber,[s*x,y+.017,t],[s*u,v+.017,q],.028)
      b.rail(steel,[s*x,y+.027,t],[s*x,y+w+.013,z+.72*(t-z)],.018)
    }
    fin(b,carbon,s,[[1.199,.899,-3.831,-1.881],[1.777,2.223,-4.133,-3.302],[1.826,2.341,-4.182,-3.563]])
    b.rail(chrome,[s*1.292,.978,-2.008],[s*1.825,2.33,-3.56],.03)
    const duct=[[.739,.974,-.18],[1.294,.945,-.56],[1.18,1.172,-.672],[.84,1.207,-.22]]
    b.face(dark,duct.map(([x,y,z])=>[x*s,y,z]))
    b.skin(steel,[duct.map(([x,y,z])=>[x*s,y,z]),duct.map(([x,y,z])=>[x*s,y-.018,z-1.686])])
    b.add(rubber,s*.961,.819,-3.958,.943,.244,.229)
    b.add(amber,s*.961,.84,-4.082,.733,.049,.028)
    const plume=parts()
    plume.skin(ice,[[0,.362],[-.32,.27],[-.832,0]].map(([z,w])=>loop(10,(x,y)=>[x*w,y*w*.21,z])))
    part('jetPlume',plume,[s*.961,.84,-4.09])
    const flap=parts()
    wing(flap,carbon,s,[[0,0,-.44,0,.024],[1.748,-.046,-.225,0,.019]])
    part('elevon',flap,[s*1.675,.778,-3.47])
  }
  landing('stealth',b,part)
}
function gunship(b,part){
  fairing(b,enamel,[[-2.436,.186,1.32,1.897],[-1.932,.713,.81,2.63],[-.544,.784,.429,2.777],
    [-.496,.743,.433,1.831,.534],[1.286,.748,.401,1.83,.53],[1.423,.691,.416,1.253,.501],
    [3.413,.693,.627,1.253,.515],[4.121,.525,.802,1.321],[4.548,.194,.944,1.159]])
  loft(b,enamel,[[-4.561,2.22,.122,.18],[-3.62,2.083,.166,.225],[-1.331,1.769,.482,.451]],10)
  fin(b,enamel,1,[[0,2.087,-4.564,-3.693],[0,3.136,-4.568,-4.202]])
  b.add(red,0,3.166,-4.411,.129,.041,.192)
  const blade=parts()
  for(let j=0;j<4;j++){
    const a=j*PI/2
    blade.rail(carbon,[0,0,0],[0,.617*cos(a),.617*sin(a)],.085)
    blade.rail(amber,[0,.551*cos(a),.551*sin(a)],[0,.607*cos(a),.607*sin(a)],.09)
  }
  part('tailRotor',blade,[.169,2.479,-4.217])
  vertical(b,steel,0,-.37,[[2.73,.408],[2.882,.401],[2.945,.127],[3.13,.125]])
  rotor(part,0,3.189,-.37,4.114)
  for(const s of sides){
    wing(b,enamel,s,[[.517,1.498,-1.54,.099],[1.99,1.273,-1.17,-.472],[2.293,1.249,-1.133,-.643]])
    b.add(s>0?red:ice,s*2.26,1.297,-.74,.07,.061,.187)
    loft(b,enamel,[[-2.619,2.13,.259,.23],[-1.96,2.179,.376,.352],[-.471,2.15,.375,.364],[-.264,2.136,.338,.252]],8,s*.751)
    axial(b,rubber,s*.751,2.137,[[-.258,.272],[-.232,0]])
    for(const x of [1.26,1.885]){
      b.add(steel,s*x,1.187,-.796,.117,.471,.276)
      axial(b,x>1.4?carbon:enamel,s*x,.962,[[-1.993,.174],[-1.626,.235],[.053,.22],[.277,.186],[.311,0]],10)
      axial(b,dark,s*x,.962,[[.303,.091],[.328,0]],10)
    }
    for(let j=0;j<5;j++)b.rail(steel,[s*.691,.831,1.51+j*.346],[s*.678,1.078,1.542+j*.346],.025)
  }
  axial(b,carbon,0,.729,[[3.874,.22],[4.038,.322],[4.314,.32],[4.49,.18],[4.51,0]])
  axial(b,navy,0,.79,[[4.482,.139],[4.532,.099],[4.534,0]])
  const turret=parts()
  axial(turret,steel,0,0,[[-.279,.119],[.323,.104],[.361,.043],[1.663,.041],[1.664,0]])
  turret.add(carbon,0,.214,.026,.15,.416,.236)
  part('turret',turret,[0,.272,2.901])
  landing('gunship',b,part)
}

// Portholes are cut into the cabin wall. A ring of eight patches joins
// each oval to its rectangular cell without a solid plate behind the glass.
function passengerTube(b,panes,biz,part){
  const x=biz?1.084:1.474,h=biz?1.965:1.987,top=biz?2.73:2.984
  const a=biz?-3.013:-3.541,z=biz?2.623:2.697,lower=biz?1.37:1.166
  const count=biz?7:5
  for(const s of sides){
    let front=biz?1.657:z
    for(let j=0;j<count;j++){
      const pane=panes[3+(s<0?0:count)+j],p=pane.points
      const centre=pane.box.z,back=j===count-1?a:centre-(biz?.3175:.5765)
      // A piecewise-linear ray from the window to all four edges also
      // inserts the corners of the cell, leaving no gap at the seams.
      const point=t=>[s*x,h+.247*sin(t),centre+(biz?.151:.241)*cos(t)]
      const ring=[],wall=[]
      const cornerAngles=[]
      for(const y of [lower,top-.238])for(const d of [front,back]){
        const t=Math.atan2((y-h)/.247,(d-centre)/(biz?.151:.241))
        cornerAngles.push((tau+t)%tau)
      }
      for(const f of [...sweep(15,t=>t*tau),...cornerAngles].sort((l,r)=>l-r)){
        const u=point(f),dy=u[1]-h,dz=u[2]-centre
        const t=min(abs(dy)>1e-8?((dy<0?lower:top-.238)-h)/dy:Infinity,abs(dz)>1e-8?((dz<0?back:front)-centre)/dz:Infinity)
        ring.push(u)
        wall.push([s*x,h+t*dy,centre+t*dz])
      }
      b.skin(enamel,[wall,ring])
      b.skin(biz?brass:carbon,[p,p.map(([u,y,d])=>[u+s*.022,h+(y-h)*1.15,centre+(d-centre)*1.15])])
      front=back
    }
    b.skin(enamel,[a,z].map(d=>[[s*x,top-.238,d],[s*x*.826,top-.052,d],[0,top,d]]))
    b.skin(biz?navy:enamel,[a,z].map(d=>[[s*x,lower,d],[s*x*.981,.817,d],[s*x*.708,.456,d],[0,.394,d]]))
    b.rail(biz?brass:steel,[s*x,lower,a],[s*x,lower,z],.049)
    if(biz){
      const p=s>0?parts():b,u=s>0?0:s*x,y=s>0?0:lower,d=s>0?0:1.657
      p.add(enamel,u,y+.557,d+.484,.046,1.115,.966)
      path(p,steel,[[u+s*.032,y,d],[u+s*.032,y+1.113,d],[u+s*.032,y+1.113,d+.966],[u+s*.032,y,d+.966]],.024)
      if(s>0){
        for(let j=0;j<4;j++)p.add(carbon,-.054,.175+j*.238,.469,.074,.067,.79)
        part('cabinDoor',p,[x,lower,1.657])
      }
    }else{
      loft(b,enamel,[[-4.66,.971,.241,.259],[-4.16,.958,.426,.427],[2.438,.933,.419,.461],[2.984,1.063,.218,.264]],8,s*1.367)
      for(let j=0;j<8;j++)b.rail(0x3d432f,[s*(x+.017),lower,a+j*.788],[s*(x+.017),top-.25,a+j*.788],.023)
    }
  }
  b.add(biz?0x9b6544:steel,0,biz?.842:.674,-.296,x*1.781,.054,6.75)
}
function bizjet(b,part,panes){
  passengerTube(b,panes,true,part)
  fairing(b,enamel,[[2.615,1.094,.451,1.69,.942],[4.178,1.06,.532,1.692,.962],
    [4.951,.941,.578,1.694],[5.686,.61,.656,1.487],[6.518,.293,.801,1.111],[6.774,.019,.932,.968]])
  loft(b,enamel,[[-6.767,2.095,.026,.094],[-5.97,1.923,.434,.521],[-4.857,1.795,.795,.821],[-3.014,1.593,1.12,1.132]])
  fin(b,navy,1,[[0,2.151,-6.489,-4.099],[0,4.156,-6.638,-5.72]])
  for(const s of sides){
    wing(b,enamel,s,[[.827,.824,-2.179,1.08],[2.261,.776,-2.623,-.089],[5.501,1.057,-3.923,-3.26]])
    wing(b,navy,s,[[.83,.792,-2.26,.045],[5.51,1.021,-3.93,-3.366]])
    fin(b,navy,s,[[5.452,1.047,-3.922,-3.233],[5.574,1.796,-4.221,-3.99]])
    b.rail(brass,[s*5.468,1.112,-3.293],[s*5.566,1.74,-3.968],.047)
    b.add(s>0?red:cyan,s*5.575,1.81,-4.132,.064,.051,.197)
    wing(b,enamel,s,[[0,4.176,-6.73,-5.631],[2.054,4.027,-6.772,-6.412]])
    b.rail(brass,[s*.055,2.373,-4.412],[s*.055,4.152,-5.843],.064)
    wing(b,steel,s,[[.71,2.22,-4.58,-3.068],[1.618,2.197,-4.567,-3.616]])
    axial(b,navy,s*1.666,2.187,[[-5.395,.281],[-4.661,.455],[-3.439,.537],[-3.204,.5]],22)
    axial(b,chrome,s*1.666,2.187,[[-5.446,.257],[-5.428,.31],[-5.213,.35]])
    turbine(b,s*1.666,2.187,-3.178,.469)
    path(b,brass,[[s*1.093,1.37,-3.01],[s*.93,1.43,-4.112],[s*.432,1.839,-5.923]],.037)
    path(b,brass,[[s*1.086,1.37,2.628],[s*1.053,1.35,4.149],[s*.918,1.214,5.034],[s*.402,1.02,6.354]],.034)
    const flap=parts()
    wing(flap,steel,s,[[0,0,-.232,0,.029],[2.738,.21,-1.243,-1.077,.031]])
    part('elevon',flap,[s*2.021,.811,-2.544])
  }
  landing('bizjet',b,part)
}
function tandem(b,part,panes){
  passengerTube(b,panes,false,part)
  fairing(b,enamel,[[2.693,1.441,.484,1.32,1.226],[4.689,1.45,.514,1.32,1.183],
    [5.339,1.28,.556,1.322],[5.766,.842,.739,1.399]])
  b.face(carbon,[[-.842,.739,5.766],[.842,.739,5.766],[.842,1.399,5.766],[-.842,1.399,5.766]])
  for(const s of sides){
    b.skin(enamel,[[-3.539,1.48,.517,2.86],[-4.669,1.417,.847,3.14],[-5.82,1.192,1.35,2.984]].map(([z,x,h,k])=>
      [[s*x,h,z],[s*x,k-.39,z],[s*x*.77,k,z],[0,k+.1,z]]))
    b.face(0xf4ac19,[[s*1.533,1.121,-3.178],[s*1.515,1.122,-3.748],[s*1.454,2.946,-4.836],[s*1.478,2.913,-4.153]])
    axial(b,carbon,s*1.139,2.94,[[-5.736,.269],[-5.239,.302],[-3.931,.312],[-3.717,.264]])
    axial(b,brass,s*1.139,2.94,[[-4.387,.32],[-4.284,.32]])
    axial(b,dark,s*1.139,2.94,[[-3.717,.266],[-3.704,0]])
    b.add(amber,s*.611,.83,5.779,.205,.095,.043)
  }
  for(const [z,y] of [[3.053,3.545],[-4.398,4.201]]){
    loft(b,enamel,[[z-1.12,2.942,.57,.313],[z-.44,(y+2.76)/2,.786,(y-2.84)/2],
      [z+.446,(y+2.76)/2,.712,(y-2.84)/2],[z+1.019,2.933,.376,.203]],9)
    vertical(b,steel,0,z,[[y-.549,.17],[y,.121]])
    rotor(part,0,y,z,3.697,z<0)
  }
  const hatch=parts()
  hatch.add(enamel,0,.812,.02,2.438,1.638,.124)
  for(let i=0;i<6;i++)hatch.add(steel,0,.102+i*.245,.097,2.26,.04,.02)
  part('tailRamp',hatch,[0,.847,-5.668])
  const crate=parts()
  crate.add(0x775132,0,.768,0,1.55,1.49,1.6)
  for(const s of sides)crate.add(steel,s*.49,.768,0,.09,1.525,1.63)
  part('payload',crate,[0,.73,-3.632])
  landing('tandem',b,part)
}


function vtol(b,part){
  fairing(b,enamel,[[-3.12,.45,.563,1.021],[-2.42,.717,.353,1.469],[-1.163,.846,.29,1.02],
    [-.34,.985,.182,1.02,.522],[.85,.873,.09,1.02,.574],[1.956,.743,.231,1.02,.453],
    [2.667,.55,.32,1.02],[3.122,.271,.492,.708]])
  for(const s of sides){
    wing(b,steel,s,[[.789,.834,-1.9,.917,.249],[1.491,1.031,-1.174,.27,.153]])
    b.face(carbon,[[.742*s,.367,1.88],[.681*s,.921,1.952],[.291*s,.631,3.116],[.229*s,.494,3.099]])
    path(b,cyan,[[s*.289,.669,3.118],[s*.537,.771,2.651],[s*.752,.906,2.055]],.058)
    path(b,chrome,[[s*.83,.477,1.909],[s*.948,.419,.322],[s*.786,.557,-1.61]],.071)
    for(let j=0;j<5;j++)b.rail(carbon,[s*.873,.69,.79-j*.139],[s*.943,.424,.697-j*.152],.039)
    const duct=parts(),fan=parts(),plume=parts()
    vertical(duct,enamel,0,0,[[-.342,1.076],[-.191,1.324],[.127,1.343],[.263,1.242],[.252,1.11],[.149,1.094],[-.34,1.076]],32)
    vertical(duct,dark,0,0,[[-.351,1.081],[-.321,1.194],[-.208,1.305],[-.148,1.327]],32)
    vertical(duct,cyan,0,0,[[-.139,1.338],[-.095,1.341]],32)
    vertical(duct,chrome,0,0,[[.187,1.085],[.227,1.108],[.229,1.141]],32)
    for(let j=0;j<11;j++){
      const a=j*tau/11
      const p=(r,d,h)=>[r*sin(a+d),h,r*cos(a+d)]
      fan.skin(carbon,[[p(.12,0,.061),p(.12,.34,.141)],[p(.739,.156,.024),p(.739,.43,.14)],
        [p(1.073,.254,.059),p(1.073,.491,.126)]])
    }
    vertical(fan,steel,0,0,[[-.131,.241],[.134,.248],[.205,.156],[.245,0]])
    vertical(plume,ice,0,0,[[-.251,.994],[-.73,.691],[-1.191,.276],[-1.73,0]])
    for(const [key,p] of [['duct',duct],['liftFan',fan],['liftPlume',plume]])part(key,p,[s*2.449,1.109,-.491])
    b.rail(rubber,[s*.53,.075,-1.58],[s*.533,.075,1.71],.151)
  }
  b.face(dark,[[-.271,.492,3.122],[.271,.492,3.122],[.271,.708,3.122],[-.271,.708,3.122]])
}
function skycar(b,part){
  const profiles=[[-2.384,.821,.194,.663],[-2.158,1.009,.125,.773],[-1.58,1.077,.122,.769],
    [-1.011,1.035,.11,.769,.792],[.012,1.029,.091,.769,.986],[.849,1.016,.095,.769,.826],
    [1.55,1.071,.109,.769],[2.037,1.02,.124,.538],[2.38,.596,.154,.314]]
  fairing(b,enamel,profiles)
  for(const s of sides){
    const pt=(x,y,z)=>[s*x,y,z]
    const winglet=parts()
    wing(winglet,enamel,s,[[0,0,-.47,.171,.121],[1.423,.184,-.934,-.47,.079],[2.396,.32,-1.196,-1.076,.049]])
    wing(winglet,carbon,s,[[0,.021,-.47,.068,.116],[2.354,.332,-1.196,-1.121,.047]])
    winglet.add(red,s*2.368,.361,-1.121,.081,.064,.175)
    part('foldWing',winglet,[s*.844,.683,.282])
    b.face(carbon,[pt(.429,.244,2.379),pt(.689,.427,2.306),pt(.946,.481,2.101),pt(.869,.182,2.221)])
    path(b,ice,[pt(.386,.35,2.388),pt(.708,.429,2.306),pt(.969,.463,2.096)],.047)
    path(b,carbon,[pt(.05,.141,2.379),pt(.787,.117,2.32),pt(1.046,.129,2.017),pt(1.06,.112,1.82)],.079)
    b.face(dark,[pt(1.067,.665,-1.198),pt(1.046,.543,-.061),pt(1.041,.19,-.742),pt(1.089,.181,-1.067)])
    b.rail(red,pt(.134,.622,-2.387),pt(.782,.61,-2.392),.047)
    for(const z of [-1.526,1.539]){
      // Outboard wheel faces are visible outside the nacelle lip.
      const x=s*.947,tyre=parts(),exhaust=parts()
      wheel(tyre,0,0,0,.354,.151)
      transverse(tyre,carbon,0,0,[[s*.161,.294],[s*.167,0]],24)
      for(let j=0;j<8;j++){
        const a=j*PI/4
        tyre.rail(steel,[s*.169,0,0],[s*.173,.258*cos(a),.258*sin(a)],.023)
      }
      part('roadWheel',tyre,[x,.355,z])
      for(const [r,c] of [[.399,enamel],[.374,carbon]]){
        b.skin(c,[s*1.034,s*1.11].map(u=>sweep(20,t=>[u,.347+r*sin(PI*t),z+r*cos(PI*t)])))
      }
      vertical(b,steel,s*.711,z,[[.032,.208],[.073,.24],[.133,.246]])
      vertical(b,cyan,s*.711,z,[[.027,.19],[.048,.215]])
      vertical(exhaust,ice,0,0,[[0,.179],[-.494,.109],[-1.12,0]])
      part('verticalPlume',exhaust,[s*.711,.035,z])
    }
  }
  b.face(carbon,[[-.821,.194,-2.384],[.821,.194,-2.384],[.821,.663,-2.384],[-.821,.663,-2.384]])
  b.face(enamel,[[-.596,.154,2.38],[.596,.154,2.38],[.596,.314,2.38],[-.596,.314,2.38]])
}
function jetpack(b,part){
  vertical(b,carbon,0,-.279,[[.202,.209],[.384,.236],[.764,.281],[1.334,.267],[1.516,.231],[1.542,0]])
  for(const s of sides){
    const x=s*.367,z=-.101,p=parts()
    vertical(b,enamel,x,z,[[.279,.114],[.452,.137],[1.285,.139],[1.428,.11],[1.531,.074],[1.537,0]],24)
    vertical(b,chrome,x,z,[[.224,.091],[.252,.128],[.275,.123],[.368,.129]])
    vertical(b,dark,x,z,[[1.435,.109],[1.527,.094],[1.553,.042],[1.556,0]])
    for(const [h,c] of [[.401,brass],[.577,steel],[1.096,0xfc7519],[1.292,chrome]])
      vertical(b,c,x,z,[[h,.141],[h+.042,.144]])
    b.add(rubber,x,.804,z+.139,.094,.288,.017)
    for(let i=0;i<5;i++)b.add(steel,x,.697+.039*i,z+.151,.074,.017,.012)
    const strap=[[s*.172,.354,-.211],[s*.133,.954,-.222],[s*.153,1.414,-.128],
      [s*.197,1.433,.134],[s*.167,1.291,.289],[s*.117,.889,.308],[s*.195,.586,.241],[s*.202,.439,-.132]]
    b.skin(rubber,strap.map(([u,y,d])=>[[u-.047,y,d],[u,y+.014,d+.009],[u+.047,y,d]]))
    path(b,steel,strap.map(([u,y,d])=>[u-.037,y,d]),.011)
    for(const [u,y,d] of [strap[4],strap[5]]){
      b.add(chrome,u,y,d,.129,.103,.044)
      b.add(carbon,u,y,d+.026,.086,.061,.014)
    }
    path(b,carbon,[[s*.229,.76,-.162],[s*.25,.218,-.126],[s*.252,.097,.254],
      [s*.272,.16,.41],[s*.266,.626,.439],[s*.297,.718,.482]],.039)
    b.rail(rubber,[s*.268,.483,.462],[s*.308,.759,.5],.079)
    b.add(red,s*.308,.749,.5,.059,.039,.068)
    vertical(b,amber,x,z,[[.207,.111],[.214,.128],[.216,0]])
    vertical(p,ice,0,0,[[0,.107],[-.26,.083],[-.865,0]])
    part('packPlume',p,[x,.211,z])
  }
  b.add(steel,0,.947,.308,.291,.071,.037)
  b.add(chrome,0,.941,.334,.114,.092,.043)
  const stand=parts()
  vertical(stand,steel,0,-.243,[[0,.289],[.042,.279],[.056,.061],[.284,.054]])
  part('stand',stand,[0,0,0])
}
function maglev(b,part){
  for(const s of sides){
    const z=s*.953,m=parts()
    transverse(m,carbon,0,0,[[-.11,.32],[-.11,.391],[-.079,.431],[.079,.431],[.11,.391],[.11,.32],[.067,.311],[-.067,.311],[-.11,.32]],44)
    for(const side of sides){
      transverse(m,cyan,0,0,[[side*.101,.323],[side*.119,.336],[side*.119,.369],[side*.101,.383]],44)
      transverse(m,chrome,0,0,[[side*.087,.401],[side*.091,.413]],44)
      for(let j=0;j<5;j++){
        const a=tau*j/5
        m.rail(dark,[side*.122,.323*cos(a),.323*sin(a)],[side*.122,.388*cos(a),.388*sin(a)],.014)
      }
    }
    part('magRing',m,[0,.431,z])
  }
  loft(b,rubber,[[-.891,.77,.146,.031],[-.617,.669,.192,.117],[-.372,.367,.227,.201],
    [.163,.366,.206,.254],[.519,.618,.184,.218],[.723,.84,.11,.049]])
  loft(b,enamel,[[.095,.587,.179,.045],[.362,.803,.239,.19],[.553,.949,.311,.197],
    [.794,1.024,.28,.166],[1.164,.931,.215,.094],[1.302,.857,.021,.024]])
  loft(b,carbon,[[-1.009,.912,.061,.023],[-.827,.894,.224,.083],[-.463,.717,.211,.109],
    [-.14,.613,.192,.077],[.11,.686,.151,.061],[.293,.83,.145,.053]])
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    path(b,enamel,[p(.197,.165,-.324),p(.237,.286,.266),p(.251,.715,.661),p(.174,.819,.932)],.073)
    path(b,chrome,[p(.168,.448,-.518),p(.277,.49,-.14),p(.297,.504,.289),p(.247,.77,.731)],.049)
    path(b,cyan,[p(.206,.404,.158),p(.24,.402,.319),p(.229,.286,.221)],.024)
    b.face(enamel,[p(.168,.298,-.626),p(.212,.301,.275),p(.197,.149,-.021),p(.154,.162,-.523)])
    b.rail(steel,p(.164,.57,-.174),p(.126,.703,-.766),.072)
    for(let j=0;j<6;j++)b.add(steel,s*.214,.298+j*.041,.016,.038,.018,.193)
    path(b,cyan,[p(.013,.847,1.331),p(.213,.915,1.153),p(.247,1.039,.943)],.038)
    b.add(red,s*.154,.841,-.938,.121,.033,.057)
  }
  handlebars(b,1.283,.469)
}


function jetski(b,part){
  fairing(b,rubber,[[-1.57,.406,-.094,.234],[-1.292,.573,-.238,.273],[-.529,.577,-.289,.286],
    [.276,.612,-.273,.341],[.951,.494,-.096,.392],[1.42,.206,.079,.412],[1.599,.019,.294,.367]])
  loft(b,carbon,[[-1.378,.359,.357,.133],[-1.033,.456,.397,.289],[-.516,.44,.247,.229],
    [.163,.459,.212,.29],[.543,.571,.408,.381],[.991,.548,.371,.231],[1.488,.412,.066,.096]])
  loft(b,rubber,[[-1.278,.638,.239,.056],[-.986,.749,.301,.117],[-.521,.713,.239,.092],
    [-.19,.617,.192,.081],[.133,.631,.169,.067],[.31,.759,.131,.11]])
  fairing(b,enamel,[[.149,.187,.527,.736],[.425,.472,.461,1.084],[.649,.417,.44,.986],
    [.933,.339,.432,.801],[1.285,.223,.387,.548],[1.514,.056,.353,.402]])
  for(const s of sides){
    const p=(x,y,z)=>[s*x,y,z]
    path(b,steel,[p(.468,.208,-1.52),p(.585,.29,-.613),p(.614,.314,.26),p(.456,.389,1.049),p(.174,.408,1.443)],.029)
    path(b,enamel,[p(.289,.478,-1.231),p(.287,.484,-.734),p(.36,.29,-.314),p(.468,.33,.326),p(.394,.566,.881)],.085)
    b.face(carbon,[p(.425,.579,.654),p(.415,.792,.764),p(.333,.609,1.138),p(.179,.469,1.41)])
    path(b,ice,[p(.18,.486,1.407),p(.347,.59,1.132),p(.431,.728,.787)],.031)
    b.add(carbon,.323*s,.94,.619,.158,.071,.15)
    for(let i=0;i<7;i++)b.rail(steel,p(.331,.301,-.958+i*.138),p(.519,.3,-.912+i*.138),.012)
  }
  handlebars(b,1.325,.523)
  const jet=parts()
  axial(jet,steel,0,0,[[0,.094],[-.183,.108],[-.192,.081],[-.211,0]])
  part('rudder',jet,[0,.046,-1.383])
  wake(part,1.21,3.19)
}
function yacht(b,part){
  const teak=0xb47648
  const rows=[[-8.528,1.82,.489],[-8.122,2.419,1.136],[-6.84,2.62,1.281],[-4.73,2.683,1.362],
    [-.91,2.694,1.408],[1.759,2.633,1.448],[4.24,2.525,1.546],[5.673,2.261,1.683],
    [6.728,1.829,1.804],[7.754,1.161,1.914],[8.335,.701,1.973],[8.775,.022,2.017]]
  for(const s of sides){
    b.skin(enamel,rows.map(([z,w,h])=>[[0,-.867,z-.31*(h-1),.58],[w*s*.777,-.424,z-.269,.71],
      [s*w*.96,.045,z-.141,.81],[s*w,h*.896,z],[s*w*.993,h,z],[s*w*.926,h,z]]))
    b.skin(teak,rows.map(([z,w,h])=>[[s*w*.926,h,z],[0,h,z]]))
    b.skin(navy,rows.slice(2,9).map(([z,w,h])=>[[s*w*1.011,h*.697,z],[s*w*1.003,h*.394,z]]))
    for(const h of [.866,.3])path(b,chrome,rows.map(([z,w,y])=>[s*w*1.003,h*y,z]),.024)
    for(const [z,w,y] of rows.slice(1)){
      b.rail(chrome,[s*w*.968,y,z],[s*w*.968,y+.573,z],.029)
      b.add(amber,s*w*1.008,.363,z,.048,.046,.139)
    }
    for(const h of [.571,.285])path(b,chrome,rows.slice(1).map(([z,w,y])=>[s*w*.968,y+h,z]),.037)
    for(let j=0;j<9;j++){
      const x=s*(j+.4)*.243
      b.rail(0x704b36,[x,1.363,-4.68],[x,1.453,1.72],.016)
      b.rail(0x704b36,[x,1.451,1.72],[x,1.551,4.241],.016)
    }
    for(const [w,y,h,back,z,rake] of cabins.yacht){
      const stations=[[back-1.218,.896],[back,1],[z-.699,1],[z,.986],[z+.579,.576],[z+.749,.02]]
      b.skin(enamel,stations.map(([d,f])=>[[s*w*f,y-.594,d],[s*w*f*1.011,y,d],[s*w*f*.946,y,d]]))
      b.skin(enamel,stations.map(([d,f])=>[[s*w*f*.806,y+h-.04,d-rake*.5],[s*w*f*1.087,y+h+.05,d-rake*.43],
        [s*w*f*1.022,y+h+.138,d-rake*.48],[0,y+h+.167,d-rake*.48]]))
      b.rail(amber,[s*w*.78,y+h-.117,back+.22],[s*w*.78,y+h-.117,z-rake],.029)
      b.rail(chrome,[s*w*.84,y-.41,back-1.042],[s*w*.84,y+h-.024,back],.122)
    }
    b.add(enamel,s*1.978,.904,-7.54,.327,.628,1.901,.37)
    vertical(b,chrome,s*.917,-1.921,[[4.998,.092],[5.289,.122],[5.344,.297]])
    vertical(b,enamel,s*.917,-1.921,sweep(9,t=>[5.313+.375*sin(t*PI/2),.326*cos(t*PI/2)]))
  }
  for(let j=0;j<8;j++){
    b.add(teak,0,.419+j*.122,-8.447+j*.224,3.488,.113,.244)
    b.add(amber,0,.429+j*.122,-8.57+j*.224,3.073,.022,.017)
  }
  b.add(white,0,3.082,-1,3.508,.174,6.076)
  b.add(teak,0,1.694,-.51,.683,.19,1.147)
  vertical(b,chrome,0,-1.889,[[4.928,.19],[5.414,.122],[6.842,.029]])
  b.add(red,0,6.85,-1.889,.074,.086,.074)
  const radar=parts()
  radar.add(white,0,0,0,1.612,.106,.183)
  radar.add(dark,0,.061,0,.379,.137,.137)
  part('radar',radar,[0,6.143,-1.889])
  wake(part,5.4,17.6)
}
function catamaran(b,part){
  for(const s of sides){
    const rows=[[-4.052,.391,.341],[-3.72,.563,.638],[-2.994,.569,.714],
      [-.348,.566,.821],[1.284,.509,.827],[2.416,.42,.713],[3.269,.263,.583],[4.081,.006,.325]]
    b.skin(enamel,rows.map(([z,w,h])=>{
      const p=(r,y)=>[s*(1.263+w*r),y,z]
      const bottom=h-.943*min(1,(4.08-z)*.67)
      return [p(-1,h*.721),p(-.738,bottom+.124),p(-.121,bottom-.11),p(.783,bottom),p(1,h*.693),
        p(.737,h*.917),p(.249,h),p(-.423,h*.938),p(-1,h*.721)]
    }))
    const orange=0xff6c07
    b.skin(orange,rows.map(([z,w,h])=>[[s*(1.266+w),h*.424,z],[s*(1.267+w),h*.723,z]]))
    b.skin(orange,rows.map(([z,w,h])=>[[s*(1.263+w*.128),h*1.008,z],[s*(1.263+w*.385),h*1.002,z]]))
    path(b,white,rows.map(([z,w,h])=>[s*(1.263+w*.43),h*.994,z]),.019)
    b.face(orange,[[s*.815,.719,-3.349],[s*1.726,.685,-3.64],[s*.963,.821,-.421]])
    axial(b,steel,s*1.283,.21,[[-4.087,.142],[-3.761,.195],[-3.66,.226]])
    axial(b,carbon,s*1.283,.21,[[-4.088,.127],[-4.09,0]])
  }
  fairing(b,enamel,[[-3.97,1.226,.142,.61],[-2.114,1.283,.111,.837],[-1.17,1.263,.138,.837,.724],
    [-.236,1.262,.182,.837,.862],[.61,1.274,.222,.837,.693],[1.54,1.281,.323,.837],[2.163,1.163,.447,.616]])
  b.add(carbon,0,.817,-3.24,2.314,.068,.412,-.071)
  for(const s of sides)b.add(0xff6012,s*.963,.728,-3.257,.059,.208,.546)
  wake(part,3.68,8.2)
}
function sub(b,part){
  axial(b,enamel,0,1.02,[[-2.71,.252],[-2.344,.59],[-1.418,.903],[-.47,1.086],[1.43,1.141],[1.621,1.112]],28)
  // Hollow forward pressure vessel. Cut the tube away around the seats.
  axial(b,carbon,0,1.02,[[1.421,1.151],[1.564,1.151],[1.667,1.129],[1.67,1.067]],28)
  axial(b,chrome,0,1.02,[[1.628,1.136],[1.69,1.114],[1.684,1.076]],28)
  for(const [d,r] of [[-.816,1.04],[-1.551,.901],[-2.267,.667]])axial(b,dark,0,1.02,[[d-.073,r],[d,r+.035],[d+.052,r+.027]],24)
  b.add(dark,0,.231,.702,1.538,.138,1.957)
  for(const s of sides){
    const x=1.52*s
    axial(b,enamel,x,.428,[[-1.986,.187],[-1.842,.287],[.54,.292],[.862,.251],[.868,.193]],20)
    for(const d of [-1.707,-.891,.232])axial(b,carbon,x,.428,[[d-.047,.293],[d+.073,.305]])
    turbine(b,x,.428,.903,.237)
    axial(b,cyan,x,.428,[[.916,.062],[.938,0]])
    b.rail(steel,[s*.753,.477,.443],[x,.428,.45],.146)
    b.rail(steel,[s*.695,.49,-1.277],[x,.428,-1.266],.106)
    b.rail(carbon,[s*.756,-.239,-1.913],[s*.756,-.239,1.849],.116)
    for(const d of [-1.326,1.34])b.rail(carbon,[s*.741,-.258,d],[s*.633,.326,d],.101)
    path(b,carbon,[[s*.636,.294,1.621],[s*1.219,.484,1.476],[s*1.191,1.554,1.391],
      [s*.654,1.818,1.43],[s*.635,2.344,1.514],[s*.631,2.349,.249],[s*.551,1.831,-.222]],.085)
    for(const [y,u] of [[.067,.764],[2.307,.607]]){
      b.add(dark,s*u,y,1.851,.471,.229,.429)
      b.add(chrome,s*u,y,2.073,.429,.193,.047)
      for(let j=-1;j<=1;j++)b.add(ice,s*u+j*.121,y,2.11,.097,.131,.034)
    }
    const prop=parts()
    for(let j=0;j<6;j++)prop.rail(steel,[0,0,0],[.213*cos(j*PI/3),.213*sin(j*PI/3),.047],.054)
    part('turbine',prop,[x,.428,-1.992])
  }
  vertical(b,carbon,0,.398,[[2.044,.417],[2.239,.449],[2.303,.393],[2.331,0]])
  b.add(steel,0,2.414,.397,.437,.171,.333)
  b.add(cyan,0,2.502,.407,.091,.081,.089)
  const gas=parts()
  for(let j=0;j<25;j++){
    const r=.017+.021*(j%4)/3
    vertical(gas,ice,.307*sin(31*j),.261*cos(19*j),[[j*.089,0],[j*.089+r,r],[j*.089+2*r,0]],6)
  }
  part('bubbles',gas,[0,2.166,-1.348])
}
const designs={stealth,gunship,bizjet,tandem,vtol,skycar,jetpack,maglev,jetski,yacht,catamaran,sub}
export function fleetCraft(kind,b,part,panes){
  designs[kind](b,part,panes)
  surround(b,panes,kind)
  if(kind==='maglev'||kind==='jetski'||kind==='jetpack')return
  const colors={skycar:0xb87742,yacht:0xd7b787,sub:0xcaa567,bizjet:0xf1dab5,catamaran:0xf16c1a}
  for(const [index,p] of newCraft[kind].seatOffsets.entries())seat(b,...p,colors[kind]??0x454b42,index===0||kind==='gunship')
}

