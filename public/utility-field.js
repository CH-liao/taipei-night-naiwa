import {roofMount} from './mount-art.js'
import {hull,well,disc,tube,steps,curves,oval,ring,outline,cockpit,cabin,grille,shockMount,arch,sides,
  Y,PI,sin,cos,carbon,enamel,dark,chrome,ice,amber,cyan,red,steel} from './utility-kit.js'

function amphibian(ctx){
  const {m,s,moving}=ctx
  cockpit(ctx,0x463a3b)
  outline(ctx)
  hull(m,carbon,[[-2.34,.858,.563,.871],[-1.974,.914,.371,.899],[-.51,.91,.31,.836],
    [1.027,.927,.355,.851],[1.734,.891,.471,.738],[2.325,.639,.685,.799]],0,.115,well(s,-.748,.716))
  // Reinforced V-keel below the forward waterline, between both wheel wells.
  hull(m,0x22252e,[[1.085,.687,.313,.817],[1.72,.689,.348,.812],
    [2.148,.73,.384,.753],[2.313,.633,.571,.768],[2.343,.503,.723,.781]],0,.138)
  for(const j of sides){
    // Raised front and rear wheel ridges run into the door sill.
    for(const z0 of [1.45,-1.51]){
      const ribs=steps(23,t=>{
        const z=z0+.692*cos(t*PI),a=.749+.427*sin(t*PI)**.81
        return [[j*.65,a-.042,z,.72],[j*.775,a+.041,z],[j*.953,a+.022,z],
          [j*1.021,a-.032,z,.84],[j*1.058,a-.092,z,.62]]
      })
      m.skin(enamel,ribs)
      m.skin(carbon,ribs.map(row=>[row[4],[1.055*j,row[4][1]-.081,row[4][2]]]))
    }
    tube(m,0x484447,[[j*1.028,.588,-.88],[j*1.037,.482,.011],[j*1.019,.528,.906]],.014)
    m.skin(0x1b1a23,[[[j*.952,.763,2.081],[j*.728,.447,2.071]],
      [[j*.731,.76,2.262],[j*.527,.516,2.255]],[[j*.423,.775,2.356],[j*.409,.681,2.344]]])
  }
  for(const j of [-2,-1,0,1,2])m.rail(0x13181e,[j*.21,.394,2.023],[j*.219,.667,2.335],.024)
  hull(m,enamel,[[.788,.877,.763,1.121],[1.591,1.017,.853,1.056],[2.076,.982,.742,.903],[2.34,.52,.759,.812]])
  hull(m,enamel,[[-2.337,.865,.793,1.113],[-1.74,1.027,.834,1.204],[-.713,.931,.78,1.053]])
  for(const [x,r,z,t] of s.axles){
    arch(m,carbon,x,r,z,t)
    const j=Math.sign(x)
    m.skin(0x242632,steps(22,t=>[[x+j*.15,.446+.563*sin(PI*t),z+.581*cos(PI*t)],
      [x+j*.13,.809+.344*sin(PI*t),z+.643*cos(PI*t)]]))
  }
  for(const j of sides){
    const p=(x,y,z)=>[x*j,y,z]
    hull(m,enamel,[[-1.135,.121,.845,1.101],[-.632,.089,.664,1.067],[.73,.114,.756,1.064],[1.162,.091,.9,1.106]],.881*j)
    m.face(carbon,[p(1.021,.664,-.899),p(1.023,.944,-.747),p(1.021,.904,-.28),p(1.021,.742,.721)])
    m.add(dark,.984*j,.991,-.459,.037,.035,.141)
    tube(m,carbon,[p(.89,1.03,-1.555),p(.738,1.892,-.795),p(.661,1.931,-.719),p(0,1.932,-.719)],.048)
    tube(m,carbon,[p(.868,1.067,-.741),p(.738,1.88,-.754)],.042)
    tube(m,steel,[p(.829,1.165,.367),p(1.035,1.248,.367)],.022)
    oval(m,dark,j*1.034,1.262,.363,.204,.116,.149)
    const light=curves([[.343,.817,2.316],[.504,.873,2.261],[.815,.992,2.076],[.973,1.07,1.939]])
    m.skin(0x202537,light.map(([x,y,z],i)=>{
      const t=sin(i*PI/(light.length-1))
      return [p(x-.065*t,y+.076*t,z-.061*t),p(x,y+.029,z+.026),p(x+.071*t,y-.046*t,z+.051*t)]
    }))
    tube(m,ice,light.map(([x,y,z],i)=>[j*(x+.006),y-.012,z+.051,.005+.011*sin(i*PI/(light.length-1))]))
    for(const i of [5,7,9]){
      const [x,y,z]=light[i]
      disc(m,0x90aecd,x*j,y+.021,z+.016,.051,.025,.051,Y)
      disc(m,ice,x*j,y+.021,z+.033,.035,.011,.035,Y)
    }
    m.skin(carbon,[[p(.393,1.112,1.211),p(.577,1.112,1.211)],
      [p(.31,1.076,1.589),p(.477,1.076,1.589)],[p(.237,.978,1.911),p(.326,.977,1.911)]])
    for(let i=0;i<4;i++)m.add(0x344152,(.475-.016*i)*j,1.113-i*.006,1.271+i*.08,.12,.021,.018,.093)
    m.add(steel,j*.961,1.111,-.666,.044,.053,.028)
    m.add(red,.636*j,.998,-2.341,.31,.056,.017)
    // Stern impellers spin when the hull is afloat.
    disc(m,dark,.39*j,.617,-2.303,.369,.151,.369,Y)
    ring(m,steel,.39*j,.617,-2.381,.169)
    const prop=moving(j===1?'jetA':'jetB',[.39*j,.617,-2.397])
    for(let k=0;k<4;k++)prop.add(chrome,.085*cos(k*Y),.085*sin(k*Y),0,.157,.052,.027,.26,0,k*Y)
  }
  grille(m,2.328,.747,.791,.066,2,0x292d38)
}
function hovercar(ctx){
  const {m,s,moving}=ctx
  cockpit(ctx,0x966440)
  outline(ctx,.016)
  // The shoulders flow into the nose around an uninterrupted lower diffuser.
  // The crown, flanks and recessed skirts are different curves on each ring.
  const spine=curves([
    [-2.41,.51,.488,.786,.791],[-2.338,.866,.442,.861,.925],[-2.056,1.064,.355,.943,1.035],
    [-1.525,1.113,.307,1.012,1.145],[-1.027,1.081,.317,.939,1.027],
    [-.414,1.033,.352,.928,.945],[.155,1.03,.353,.938,.948],[.708,1.061,.326,.931,1.014],
    [1.246,1.113,.299,.937,1.093],[1.661,1.094,.314,.914,1.025],[1.964,1.014,.343,.774,.859],
    [2.22,.815,.376,.632,.676],[2.354,.534,.417,.546,.568],[2.41,.212,.446,.506,.516]])
  hull(m,dark,spine.map(([z,w,b])=>[z,w*.97,b-.055,b+.095]),0,.042)
  hull(m,enamel,[[-1.71,.721,.421,.942],[-.69,.899,.383,.926],[.683,.914,.377,.932],
    [1.332,.746,.413,.924],[1.776,.596,.526,.917]],0,.044,well(s,-1.357,1.31))
  const glow=moving('magneticRail',[0,0,0])
  // The seats sit below the side skirt. A second pressed floor encloses
  // the rails, even at the lowest point of the suspension travel.
  hull(m,dark,[[-1.607,.472,.221,.391],[-.638,.842,.113,.182],[.458,.842,.119,.193],[1.391,.432,.242,.394]],0,.096)
  m.add(0x20263c,0,.819,.993,1.579,.175,.508,-.065)
  for(const j of sides){
    const p=(x,y,z,b=1)=>[x*j,y,z,b]
    const skin=spine.map(([z,w,b,h,a])=>{
      const outer=w*(.956+.049*Math.exp(-4*z*z))
      return [p(0,h,z,.42),p(w*.34,h-.011,z,.62),p(w*.585,h-.009,z,.51),
        p(w*.78,a-.026,z,.77),p(w*.88,a,z),p(w*.956,a-.024,z,.73),
        p(w*.989,a-.076,z,.57),p(outer,a-.119,z,.46),p(outer-.029,b+.104,z,.35),
        p(w*.975,b+.088,z,.57),p(w*.977,b+.026,z,.32),p(w*.913,b-.026,z,.25)]
    })
    // Split at the window sill so the passenger cell remains open.
    m.skin(enamel,skin.slice(0,14).map(r=>r.slice(0,6)))
    m.skin(enamel,skin.slice(36).map(r=>r.slice(0,6)))
    m.skin(enamel,skin.slice(13,37).map(r=>{
      const z=r[4][2],t=Math.min(.999,Math.max(.001,(z-.018)/3.32+.482))
      const inner=.928*(.394+.606*sin(PI*t)**.74)
      return [p(inner-.015,.913,z,.61),p(inner,.935,z,.7),...r.slice(4,6)]
    }))
    m.skin(enamel,skin.map(r=>r.slice(5,8)))
    m.skin(dark,skin.map(r=>r.slice(7)))
    for(const row of [skin[0],skin.at(-1)])m.face(dark,[...row,p(0,row.at(-1)[1],row[0][2])])
    // Recess the luminous diffuser under the footwell between the pods.
    // Terminate both strips at the front pod, clear of the chin
    // turret's swept arc even when aimed up and fully sideways.
    const emitter=spine.filter(([z])=>z<=2.22).map(([z,w,b])=>{
      const sill=Math.max(0,1-Math.pow((z-.06)/.704,4))**2
      return p(w*.977-.19*sill,b-.011-.258*sill,z).slice(0,3)
    })
    tube(m,steel,emitter.map(([x,y,z])=>[x-j*.013,y+.024,z]),.019)
    tube(glow,cyan,emitter,.016)
    // Each magnetic pod is convex with a dark reveal, a bright upper crease,
    // sapphire midtone and a second recessed emitter at its lower edge.
    for(const [z0,z1,top] of [[-2.296,-.754,1.061],[.619,2.162,1.021]]){
      const pod=steps(26,t=>{
        const f=sin(PI*t)**.82,z=z0+(z1-z0)*t
        const x=1.011+.101*f-(z>1.74?.245*(z-1.74):0)
        const lo=.41-.042*f,hi=lo+(top-lo)*f
        return [p(x-.116,hi+.047,z,.72),p(x-.051,hi+.061,z),p(x-.03,hi+.034,z),
          p(x-.009,hi,z,.76),p(x+.006,lo+(hi-lo)*.86,z,.96),
          p(x+.016,lo+(hi-lo)*.38,z,.28),p(x+.004,lo,z,.17),p(x-.087,lo-.019,z,.34)]
      })
      m.skin(enamel,pod.map(r=>r.slice(0,2)))
      m.skin(dark,pod.map(r=>r.slice(1,4)))
      m.skin(enamel,pod.map(r=>r.slice(3)))
      tube(m,0x8255de,pod.map(r=>r[3].slice(0,3)),.008)
      tube(glow,cyan,pod.slice(3,-3).map(r=>[r[6][0]+j*.009,r[6][1]+.048,r[6][2]]),.013)
    }
    const sill=curves([[1.081,.906,-1.197],[1.081,.738,-.785],[1.014,.63,-.19],[.997,.51,.623]])
    m.skin(enamel,sill.map(([x,y,z])=>[p(x,y,z),p(x-.022,.469,z,.58),p(1.009,.431,z,.31)]))
    tube(m,0x2355b0,sill.map(([x,y,z])=>p(x,y,z).slice(0,3)),.009)
    m.skin(0x2a449b,skin.slice(36,-2).map(r=>[r[2],r[3],r[4]].map(([x,y,z],i)=>[x,y+.005,z,i===1?.86:.51])))
    const lens=curves([[.104,.493,2.421],[.376,.533,2.396],[.738,.633,2.264],[.939,.758,2.091],[1.019,.802,1.986]])
    m.skin(dark,lens.map(([x,y,z],i)=>{
      const t=i/(lens.length-1)
      return [p(x,y+.029,z),p(x,y-.023,z+.013),p(x-.159*t**4,.447,z-.016+.115*t**3)]
    }))
    m.skin(enamel,lens.map(([x,y,z],i)=>{
      const t=i/(lens.length-1)
      return [p(x,y+.028,z,.73),p(x-.118*t,y+.051,z-.13,.54),p(x-.122*t,y-.142,z-.139,.37)]
    }))
    tube(m,ice,lens.map(([x,y,z],i)=>[j*x,y+.021,z+.019,.008+.014*sin(i*PI/(lens.length-1))]))
    tube(m,red,curves([p(.091,.746,-2.419),p(.524,.762,-2.419),p(.871,.792,-2.349)]).map(q=>q.slice(0,3)),.016)
  }
  glow.add(cyan,0,.435,2.41,.418,.03,.016)
  glow.add(cyan,0,.477,-2.41,1.005,.03,.016)
}
export function buggy(ctx){
  const {m}=ctx
  cockpit(ctx)
  hull(m,carbon,[[-1.743,.306,.52,.69],[-.937,.699,.415,.638],[.677,.768,.443,.655],[1.874,.253,.585,.681]])
  for(const j of sides){
    const p=(x,y,z)=>[x*j,y,z]
    for(const line of [
      [[.322,.563,-1.828],[.733,1.306,-.935],[.716,1.912,-.49],[.691,1.954,-.356],[.696,1.934,.338],[.731,1.891,.436],[.547,1.037,1.112],[.32,.863,1.805],[.293,.516,1.857]],
      [[.322,.563,-1.828],[.764,.478,-.761],[.79,.488,.762],[.293,.516,1.857]],
      [[.733,1.306,-.935],[.79,.488,.762]],[[.764,.478,-.761],[.786,1.135,-.681],[.716,1.912,-.49]],
      [[.786,1.135,-.681],[.547,1.037,1.112]],[[.764,.478,-.761],[.547,1.037,1.112]]
    ])tube(m,enamel,line.map(a=>p(...a)),.039)
    for(const [x,,z] of ctx.s.axles){
      if(x*j<0)continue
      const b=shockMount(x,z)
      for(const dy of [-.076,.086])for(const dz of [-.356,.356])
        tube(m,steel,[p(.277,.529+dy,z+dz),p(.845,.481+dy,z)],.031)
      tube(m,carbon,[p(.842,.466,z),p(.906,.634,z-.067),p(.91,.682,z+.022)],.041)
      tube(m,carbon,[b,p(.217,b[1]-.063,b[2])],.034)
      tube(m,carbon,[p(.1,.521,z),b,p(.465,.713,z*.515)],.04)
    }
    tube(m,carbon,[p(.294,.854,-1.467),p(.405,1.394,-1.405),p(.405,1.392,-1.038),p(.246,.912,-.917)],.059)
    for(const z of [-1.055,-1.367])m.add(carbon,j*.406,1.186,z,.146,.465,.048)
    for(let i=0;i<3;i++){
      disc(m,steel,j*.406,1.037+i*.154,-1.162,.132,.744,.132,Y)
      disc(m,carbon,j*.406,1.037+i*.154,-1.528,.095,.047,.095,Y)
    }
  }
  for(const [w,h,z] of [[.696,1.934,.338],[.716,1.912,-.49],[.32,.863,1.805],[.733,1.306,-.935]])
    tube(m,enamel,[[-w,h,z],[w,h,z]],.042)
  m.add(carbon,0,2.018,.374,1.202,.162,.153)
  for(let i=-4;i<=4;i++){
    m.add(steel,i*.124,2.019,.457,.098,.101,.02)
    disc(m,ice,i*.124,2.019,.471,.075,.023,.075,Y)
  }
  for(const j of sides)tube(m,dark,[[j*.45,1.923,.329],[j*.45,2.104,.319],[j*.443,2.116,.448]],.019)
  m.add(steel,0,.553,1.855,.561,.344,.056,-.299)
  for(let j=-1;j<=1;j++)disc(m,dark,j*.157,.572,1.897,.091,.014,.091,Y)
  for(const j of sides){
    m.add(carbon,j*.277,.807,1.862,.239,.184,.115)
    m.add(steel,j*.277,.807,1.925,.184,.125,.023)
    for(const k of sides)for(const l of sides)
      m.add(ice,j*.277+.039*k,.807+.028*l,1.943,.059,.038,.019)
    const x=j*.412
    for(const k of sides){
      tube(m,0x342f30,[[x+k*.152,1.403,-.36],[x+k*.212,1.27,-.241],
        [x+k*.254,.735,-.161],[x+k*.257,.645,.189]],.064)
      m.add(0xaf8862,x+k*.117,1.138,-.249,.125,.089,.032,.126)
      m.add(dark,x+k*.117,1.138,-.227,.087,.049,.025,.126)
    }
  }
  for(let i=-2;i<=2;i++)m.add(carbon,i*.104,.838,-1.294,.089,.376,.617)
  m.add(red,0,.752,-1.826,.429,.047,.069)
}
function military(ctx){
  if(ctx.kind==='storm'){
    const {m,moving}=ctx
    for(const side of sides){
      const x=side*.94
      // The skirt splits around both doors. Recess the transfer bay to
      // the actual running tube so the boots can plant before swinging in.
      for(const sign of sides){
        const end=sign>0?1.16:1.84
        m.add(carbon,side*1.24,.47,sign*(2.83+end)/2,.8,.94,2.83-end)
        m.add(steel,side*1.34,.96,sign*(2.72+end)/2,.37,.09,2.72-end)
        for(let i=0;i<3;i++)m.add(dark,side*1.64,.48,sign*(end+(i+.5)*(2.83-end)/3),.04,.79,.08)
      }
      m.add(carbon,side*.96,.207,-.34,.3,.414,3)
      for(let i=-4;i<=3;i++)m.add(steel,side*1.055,.429,i*.256,.115,.03,.04)
      const blades=moving('fan'+side,[x,1.98,-2.81])
      for(let j=0;j<16;j++){
        const a=j*PI/8
        m.add(steel,x+.67*cos(a),1.98+.67*sin(a),-2.81,.11,.28,.34,0,0,a)
        if(j%2===0)blades.add(carbon,.36*cos(a),.36*sin(a),0,.52,.14,.06,0,0,a)
      }
    }
    ctx.m.add(dark,0,.19,0,1.9,.38,5.92)
  }
  if(ctx.kind==='falcon'||ctx.kind==='tractor'){
    const shade=ctx.kind==='falcon'?0x81dad7:0xa561ff
    for(const j of sides){
      ctx.m.add(carbon,j*1.052,1.15,-1.59,.154,.6,1.72)
      for(let i=0;i<7;i++)ctx.m.add(shade,j*1.135,1.2,-2.23+.21*i,.026,.28,.094,-.29)
    }
  }
  roofMount(ctx)
  const {m,s}=ctx
  cockpit(ctx,0x484634)
  cabin(ctx)
  const chassis={
    military:[[-2.61,.991,.569,1.417],[-1.015,1.026,.494,1.433],[1.23,1.02,.527,1.427],[2.49,.943,.634,1.334]],
    storm:[[-2.61,.872,.68,1.119],[-1.871,1.01,.51,1.346],[-1.07,1.016,.496,1.433],[1.21,1.017,.53,1.427],[2.19,.97,.67,1.371],[2.493,.881,.81,1.316]],
    falcon:[[-2.61,.896,.715,1.24],[-2.21,1.052,.507,1.493],[-1.01,1.026,.495,1.433],[1.22,1.021,.535,1.427],[2.134,1.003,.614,1.409],[2.49,.937,.677,1.34]],
    tractor:[[-2.61,1.021,.474,1.518],[-1.38,1.051,.423,1.492],[-1.014,1.026,.489,1.433],[1.23,1.02,.527,1.427],[1.86,1.028,.441,1.437],[2.49,.98,.597,1.339]]
  }
  hull(m,enamel,chassis[ctx.kind],0,.115,well(s,-1.227,1.173))
  const canvasBed=ctx.kind==='military'
  if(canvasBed)hull(m,0x797351,steps(20,t=>[-2.624+t*1.333,.964+.024*sin(8*t*PI),1.421,2.166+.019*sin(t*PI*8),2.281]),0,.174)
  else if(ctx.kind==='falcon'){
    hull(m,carbon,[[-2.61,.776,1.23,1.762],[-2.41,.921,1.276,2.12],[-1.75,.98,1.386,2.329],[-1.28,.904,1.421,2.057]],0,.13)
    for(let i=0;i<7;i++)m.add(steel,0,2.149+i*.026,-2.28+i*.077,1.52,.051,.036)
  }else if(ctx.kind==='tractor'){
    hull(m,dark,[[-2.61,.901,1.39,1.732],[-2.2,1.018,1.37,1.997],[-1.33,.914,1.42,2.088]],0,.084)
    for(const j of sides)for(let i=0;i<4;i++)disc(m,i%2?0x985cdd:steel,j*.478,1.98,-2.22+i*.245,.39,.19,.39,Y)
  }else{
    hull(m,steel,[[-2.615,.828,1.106,1.437],[-1.976,.91,1.276,1.742],[-1.31,.902,1.433,1.942]],0,.161)
    for(const j of sides)tube(m,carbon,[[j*.924,2.57,-2.69],[j*.67,1.754,-1.52],[j*.79,1.39,-1.21]],.064)
  }
  for(const [x,r,z,t] of s.axles)arch(m,carbon,x,r,z,t)
  for(const j of sides){
    const p=(x,y,z)=>[j*x,y,z]
    if(canvasBed)for(let i=0;i<=4;i++)tube(m,0x474936,[p(.684,2.212,-1.3-i*.313),p(.987,2.031,-1.3-i*.313),p(.993,1.387,-1.3-i*.313)],.015)
    for(const z of [-1.081,.968]){
      m.add(dark,j*1.03,1.017,z,.02,.776,.016)
      m.add(steel,j*1.039,.879,z,.035,.08,.081)
    }
    tube(m,dark,[p(1.02,.478,-1.073),p(1.11,.444,-.852),p(1.11,.444,.887),p(1.02,.478,1.061)],.048)
    hull(m,enamel,[[1.293,.248,1.138,1.455],[1.552,.267,1.104,1.501],
      [2.131,.276,1.035,1.524],[2.432,.262,.898,1.512],[2.526,.236,.872,1.489]],.716*j,.06)
    hull(m,enamel,[[1.261,.468,1.315,1.469],[1.744,.454,1.313,1.494],[2.44,.439,1.22,1.457]],0,.036)
    for(const z of [-1.641,1.602]){
      const line=[[.665,.505],[.634,.729],[.518,.985],[.437,1.072],[-.359,1.072],[-.494,1.024],[-.599,.783],[-.658,.505]]
      m.skin(0x33333b,curves(line,3).map(([a,b])=>[p(.966,b,z+a),p(1.061,b+.015,z+a),
        p(1.101,b-.026,z+a),p(1.081,b-.08,z+a)]))
    }
    if(canvasBed)for(let n=0;n<4;n++){
      const z=-1.298-.313*n
      const canvas=steps(8,t=>steps(7,u=>p(.99+.032*sin(u*PI)+.012*sin((t+u)*PI*2),
        1.473+t*.578,z-.313*u+.038*sin(t*PI)*sin(u*PI))))
      m.skin(0x756e4d,canvas)
      tube(m,0x3c392b,[p(1.026,1.521,z),p(1.04,1.34,z-.066),p(1.03,1.199,z-.066)],.017)
    }
    m.add(0x394031,j*.716,1.317,2.503,.465,.429,.076)
    disc(m,dark,j*.716,1.316,2.56,.357,.126,.357,Y)
    disc(m,chrome,j*.716,1.316,2.627,.271,.021,.271,Y)
    disc(m,0xf1c278,j*.716,1.316,2.642,.219,.011,.219,Y)
    disc(m,ice,j*.716,1.316,2.655,.142,.021,.142,Y)
    ring(m,0xa2906a,j*.716,1.316,2.66,.117)
    m.add(amber,.995*j,1.365,2.228,.029,.048,.085)
    disc(m,amber,j*.895,1.154,2.589,.074,.052,.074,Y)
    disc(m,amber,j*.895,1.471,2.571,.066,.048,.066,Y)
    m.add(0x434530,j*.963,.774,1.247,.081,.225,.101)
    tube(m,dark,[p(.501,.703,2.6),p(.501,1.499,2.648),p(.908,1.499,2.648),p(.939,.87,2.632)],.026)
    m.add(carbon,.461*j,.739,2.692,.157,.143,.123)
    disc(m,steel,.461*j,.729,2.764,.077,.053,.077,Y)
    ring(m,0xe42314,j*.461,.619,2.745,.084)
    tube(m,carbon,[p(.838,2.23,-1.094),p(.838,2.461,-1.094),p(.838,2.461,.789),p(.838,2.23,.789)],.028)
    m.add(red,j*.858,1.071,-2.628,.154,.215,.035)
  }
  for(const j of sides){
    for(let k=0;k<4;k++)m.add(carbon,j*.714,1.433-.007*k,1.435+k*.089,.215,.022,.031)
    for(const y of [1.189,1.318,1.447])m.add(dark,j*.712,y,2.648,.425,.016,.015)
    m.add(steel,j*.612,.927,-2.639,.069,.441,.071)
    m.add(carbon,j*.611,1.197,-2.634,.132,.088,.061)
    for(let i=0;i<4;i++)m.add(0x35392d,.988*j,1.409,-1.414-i*.321,.036,.134,.059)
  }
  m.add(0x37392b,0,1.321,-2.637,1.851,.069,.086)
  m.add(0x313539,0,.709,-2.632,2.037,.145,.127)
  for(const y of [1.16,1.322,1.484]){
    disc(m,steel,0,y,2.603,.054,.077,.054,Y)
  }
  tube(m,carbon,[[.283,.819,2.621],[.283,1.312,2.621],[.283,2.383,2.562]],.016)
  grille(m,2.528,1.163,.987,.611,7,carbon)
  for(const j of sides){
    m.add(0x353734,.435*j,1.157,2.598,.028,.615,.033)
    for(const dz of [-.463,.23,.671])m.add(carbon,.838*j,2.401,dz,.049,.136,.04)
  }
  m.add(carbon,0,.745,2.584,2.046,.217,.177)
  disc(m,steel,0,.807,2.634,.171,.421,.171,0,0,Y)
  for(let i=0;i<6;i++)m.add(dark,0,2.315,-1.059+i*.369,1.699,.046,.051)
  for(const x of [-.21,.33]){
    disc(m,0x786348,x,2.441,-.427,.234,1.281,.234,Y)
    for(const z of [-.807,-.133])disc(m,0x353126,x,2.441,z,.244,.059,.244,Y)
    for(const r of [.038,.071,.091])ring(m,0x514835,x,2.441,.214,r)
  }
}
export const field={amphibian,hovercar,buggy,military}
