import {coachForm} from './coach-form.js'
import {sportNose} from './sport-nose.js'
import {CylinderGeometry,TorusGeometry} from 'three'
import {roadSpecs as vehicleStats,seatPose,carShell} from './rules.js'
import {parts,section,enamel,chrome,carbon,rubber,dark,ice,blue,red,cyan,amber} from './coach.js'

const {PI,abs,cos,sin,min,max}=Math
const sides=[-1,1],white=0xd5d8e2,gold=0xf5bf54
const drum=new CylinderGeometry(.5,.5,1,14),ring=new TorusGeometry(.191,.021,5,22)
const mix=(a,b,t)=>a+(b-a)*t
const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const across=[-1,-.96,-.83,-.6,-.24,0,.24,.6,.83,.96,1]

function doorArt({body,kind,belt,seatZ,base,x},s){
  const {add,stamp,face,rail,skin}=body
  const level=belt-.269,u=(x-.036)*s
  if(kind==='taxi')rail(chrome,[u,base+.086,seatZ-.497],[u,base+.101,seatZ+.886],.021,.022)
  if(kind==='patrol'){
    const badge=(v,y)=>[u+s*.009,level+y,seatZ+v]
    face(gold,[badge(-.16,.044),badge(0,.133),badge(.16,.044),badge(.131,-.126),badge(0,-.247),badge(-.131,-.126)])
    stamp(drum,0x142955,u+.018*s,level,seatZ,.228,.019,.228,0,0,PI/2)
    for(const k of sides){
      for(let j=0;j<3;j++)rail(0x925410,badge(.049*k,-.106-j*.032),badge(.123*k,-.037-j*.033),.015,.02)
      stamp(drum,gold,u+.028*s,level+.021,seatZ+k*.036,.071,.018,.071,0,0,PI/2)
      stamp(drum,0x16234e,u+.039*s,level+.021,seatZ+k*.036,.032,.014,.032,0,0,PI/2)
    }
    stamp(drum,gold,u+.028*s,level-.021,seatZ,.132,.017,.064,0,0,PI/2)
  }
  if(kind==='rally'){
    const p=(h,z)=>[u+s*.007,h,seatZ+z]
    face(white,[p(belt-.04,-.54),p(belt-.051,-.285),p(base+.11,.345),p(base+.11,-.155),p(belt-.311,-.54)])
    face(white,[p(belt-.051,-.151),p(belt-.061,-.053),p(base+.11,.578),p(base+.11,.479)])
    face(white,[p(base+.245,.413),p(base+.177,.847),p(base+.11,.868),p(base+.11,.578)])
  }
  if(kind==='apex'||kind==='viper'||kind==='gt'){
    const gt=kind==='gt',apex=kind==='apex'
    const point=(h,z,depth=0)=>[s*(x-.027+depth),h,seatZ+z]
    const a=gt?.801:apex?-.752:-.66,b=gt?.376:apex?-.254:-.324
    const h=gt?belt-.218:apex?belt-.037:belt-.108,low=base+(gt?.169:apex?.104:.114)
    const q=[point(h,a),point(h-(apex?.085:.034),b),point(low,b+(gt?.229:apex?.12:.096)),point(low+.021,a+(gt?-.07:apex?.176:.09))]
    face(rubber,q)
    const lip=[...q,q[0]]
    skin(gt?carbon:enamel,lip.map(([u,y,z])=>{
      const v=y>level?1:-1
      return [[u-s*.016,y+v*.038,z,.72],[u+s*.016,y+v*.014,z,1.16],
        [u+s*.018,y,z,.98],[u,y-v*.012,z,.51]]
    }))
    if(gt){
      rail(chrome,point(h-.024,.828,.019),point(h-.046,.328,.021),.023,.028)
    }else{
      for(let j=1;j<4;j++){
        const dz=mix(a,b,j/4)
        rail(apex?0x20202a:0x292d3b,point(h-(apex?.085:.051),dz,.006),point(low+.034,dz+(apex?.149:.086),.006),.01,apex?.024:.019)
      }
      skin(apex?enamel:carbon,sweep(9,t=>{
        const y=low-.022-(apex?.029:.051)*Math.sin(t*PI*.62)
        const z=mix(a+.085,.688,t)
        if(apex)return [point(y-.063,z,-.012),point(y-.051,z,.017),point(y+.016+.057*t,z,.01),point(y+.043+.077*t,z,-.122)]
        return [point(y-.061,z,-.009),point(y-.027,z,.016),point(y,z,.012),point(y+.017,z,-.094)]
      }))
    }
  }else if(kind==='nova'){
    const strand=(k,d=0)=>{
      const y=base+.086+.187*(1-k)**2.4+.041*sin(PI*k)
      return [s*(x-.029-.056*sin(k*PI)),y+d,seatZ-.748+1.427*k]
    }
    skin(carbon,sweep(14,k=>[strand(k),[u,base+.058,seatZ-.748+1.427*k]]))
    skin(cyan,sweep(14,k=>[strand(k,.005),strand(k,.017)]))
  }else if(kind==='sport'){
    rail(kind==='gt'?chrome:enamel,[u,base+.119,seatZ-.472],[u,base+.086,seatZ+.842],.024,.026)
  }
}

function fascia({body,x,z,belt,base,kind,nose,back,at,fast}){
  const {add,rail,stamp,face,skin}=body
  const fy=at(nose).h-.078,ry=at(back).h-.156
  const truck=kind==='suv',ev=kind==='nova',wedge=kind==='apex',race=kind==='viper'
  const gt=kind==='gt',coupe=kind==='sport',rally=kind==='rally'
  const sculpted=ev||wedge||race
  const flank=at(nose).u*.942,rear=at(back).u*.928
  const front=z-.043,tail=-z+.041
  const grille=gt?.524:truck?.584:kind==='taxi'?.468:kind==='patrol'?.451:.406
  const top=fy+(gt||truck?.009:-.052)
  const bottom=base+(gt?.104:.048)
  const strip=(points,color,depth=.026,thickness=.028)=>{
    for(let i=1;i<points.length;i++)rail(color,points[i-1],points[i],thickness,depth)
  }
  const disc=(x,y,z,r,c)=>stamp(drum,c,x,y,z,2*r,.026,2*r,PI/2)
  function projector(x,y,z,r,ringColor){
    const ring=(c,profile)=>skin(c,sweep(16,k=>profile.map(([d,b,light])=>
      [x+r*d*cos(k*2*PI),y+r*d*sin(k*2*PI),z+b,light])))
    ring(0x1d2635,[[1.18,-.017,.42],[1.16,.021,.8],[.92,.027,1.17],[.64,.005,.61]])
    ring(ringColor,[[.961,.028,1],[.816,.029,1]])
    ring(0x496483,[[.63,.005,.7],[.53,.023,1.24]])
    ring(ice,[[.52,.023,.72],[.367,.035,1.21],[0,.04,1.14]])
  }
  const cove=(contour,depth)=>{
    const loop=[...contour,contour[0]]
    const u=contour.reduce((sum,[x])=>sum+x,0)/contour.length
    const v=contour.reduce((sum,[,y])=>sum+y,0)/contour.length
    const outer=loop.map(([x,y,z])=>[u+(x-u)*1.047,v+(y-v)*1.18,z-depth*.86,.66])
    const inside=loop.map(([x,y,z])=>[mix(x,u,.089),mix(y,v,.18),z-depth*.22,.44])
    skin(carbon,[outer,loop,inside])
    face(dark,inside.slice(0,-1))
  }
  const tailTop=ry+.091,tailBottom=ry-.158
  // Wrap the tail lamp panel around both corners and recess the cooling
  // louvres between a painted lower ledge and an overhanging deck lip.
  skin(carbon,across.map(f=>{
    const t=abs(f)**3,p=f*rear*1.023,q=tail+.117*t
    return [[p*.969,tailTop+.071,q+.128],[p,tailTop+.022,q],
      [p*.996,tailBottom-.004,q+.014],[p*.986,tailBottom-.041,q+.106]]
  }))
  skin(enamel,across.map(f=>{
    const t=abs(f)**3,p=f*rear,q=tail+.119*t
    return [[p,tailBottom+.026,q+.019,.61],[p,tailBottom-.036,q-.023,1.16],
      [p*.963,tailBottom-.093,q-.017,1.04],[p*.947,tailBottom-.112,q+.056,.6]]
  }))
  for(const s of sides){
    // Bring the painted bumper out to meet the recess below the light
    // panel. Taper back into the rear fender before its wheel opening.
    const wrap=[
      [s*rear*.64,tail+.008],[s*rear*.91,tail+.011],[s*rear*.999,tail+.016],
      [s*rear*1.044,tail+.051],[s*at(back).u,back],[s*at(back+.054).u,back+.054]]
    skin(enamel,wrap.map(([u,z],i)=>{
      const k=i<3?0:(i-2)/3,q=mix(z,back,k*.36)
      return [[u*.983,tailTop+.064,q+.112],[u,tailTop+.027,q+.045],
        [u*1.003,tailTop,q+.007],[u,tailBottom+.046,q,.83],[u*.998,tailBottom+.008,q-.012,1.12],
        [u*.991,mix(tailBottom,base,.33),q-.01],[u*.981,base+.161,q+.008,.77],
        [u*.942,base+.071,q+.056,.63]]
    }))
    if(fast){
      const p=s*.308,q=s*rear*.937,y=tailBottom-.209
      cove([[p,y+.129,tail-.005],[q,y+.131,tail+.004],
        [q*.883,base+.173,tail+.004],[p*.916,base+.181,tail]],-.14)
      for(let j=0;j<3;j++){
        const h=mix(base+.181,y+.102,(j+1)/4)
        rail(0x3a4050,[p*.986,h,tail+.002],[q*.946,h+.017,tail+.007],.026,.019)
      }
      rail(enamel,[p,y+.152,tail-.009],[p*.72,base+.094,tail-.007],.054,.068)
      rail(red,[q*.72,base+.21,tail-.015],[q*.921,base+.227,tail-.015],.018,.022)
    }
    if(sculpted)continue
    const e=s*flank
    const dam=[[0,0,.004],[.56,.006,.006],[.9,.014,.016],[1.036,.017,.047],
      [1.081,.025,.107],[1.116,.041,.187],[1.122,.053,.279]]
    skin(carbon,dam.map(([f,h,t])=>[[e*f*.925,base+.041+h,z-t-.088],
      [e*f,base+.023+h,z-t],[e*f,base-.007+h,z-t],[e*f*.943,base-.011+h,z-t-.142]]))
    skin(gt||truck?chrome:race?red:enamel,dam.map(([f,h,t])=>
      [[e*f,base+.023+h,z-t-.001],[e*f*.985,base+.042+h,z-t-.037]]))
  }
  if(gt){
    // Deep oval grille and a continuous hex lattice (six shared edges
    // per cell, without creating a mesh or a material for each cell).
    const y=(top+bottom)/2,h=(top-bottom)*.645
    const mouth=(f,d)=>sweep(40,k=>[
      f*.49*cos(k*2*PI),y+h*f*sin(k*2*PI),front+d-.018*cos(k*2*PI)**2])
    skin(chrome,[mouth(1.087,-.021),mouth(1.046,.038),mouth(1,.034)])
    skin(carbon,[mouth(1,.034),mouth(.94,.002)])
    face(rubber,mouth(.94,.002).slice(0,-1))
    for(let j=-2;j<=2;j++)for(let i=-7;i<=7;i++){
      const x=(i+.5*(j&1))*.064,v=j*.045
      if((x/.449)**2+(v/(h-.036))**2>1)continue
      skin(0x96a2af,sweep(6,k=>[1,.849].map(r=>[
        x+.0369*r*sin(k*2*PI),y+v+.03*r*cos(k*2*PI),front+.021-.069*x*x])))
    }
  }else if(!sculpted){
    const outline=[[-grille*.8,top,front],[grille*.8,top,front],[grille,top-.066,front],
      [grille*.7,bottom,front],[-grille*.7,bottom,front],[-grille,top-.066,front]]
    cove(outline,.126)
    if(truck)strip([...outline,outline[0]],chrome,.024,.023)
    if(!truck){
      for(let j=1;j<=3;j++)add(truck?chrome:0x444b62,0,mix(bottom,top,j/4),front+.012,grille*1.61,.023,.017)
    }
  }
  if(!fast)disc(0,top-.063,front+.026,.053,kind==='patrol'?gold:chrome)
  // Each face uses its own lamp geometry and intake layout, not a badge swap.
  for(const s of sides){
    if(!sculpted){
      const edge=s*flank,inset=s*(grille+.059)
      const f=(scale,height=fy)=>[scale*edge,height,front+.018]
      const y=base+.115
      const round=coupe||gt||rally
      const lensTop=fy+(round?.085:.081),lensLow=fy-(round?.125:truck?.318:.097)
      const out=at(nose).u*s
      // Return the headlamp bezels and the ends of the air dam all the
      // way into the front wings, including the view across the nose.
      const next=at(nose-.14),returnColor=enamel
      const turn=[
        [edge*(coupe?.976:.873),front+.01,lensTop-.028],[edge*(coupe?.998:.958),front+.003,lensTop-.01],
        [edge*1.017,front-.016,lensTop+.007],[out*.992,front-.051,lensTop+.024],
        [out*1.011,nose,at(nose).y-.044],[s*next.u,nose-.14,next.y-.042]]
      skin(returnColor,turn.map(([u,q,h])=>[
        [u*.933,h+.022,q-.037],[u*.99,h+.003,q],[u,h-.021,q,1.16],
        [u*.998,h-.123,q,.91],[u*.975,mix(h,base,.56),q,.78],
        [u*.986,base+.109,q,.93],[u*.977,base+.082,q+.01,1.08],[u*.945,base+.05,q,.85]
      ]))
      const start=edge*(round?.513:.425)
      if(!coupe&&rally)skin(carbon,[
        [[start,lensLow,front-.01],[start,lensTop-.052,front-.014],[start,lensTop,nose-.008]],
        [[edge*.796,lensLow,front+.005],[edge*.787,lensTop-.014,front+.002],[edge*.756,lensTop+.014,nose-.009]],
        [[edge*.98,lensLow+.021,front+.008],[edge*.978,lensTop-.015,front+.008],[edge*.948,lensTop+.007,nose+.016]]
      ])
      if(!coupe&&!gt&&rally){
        // Taper the side return of each lens along the adjacent fender.
        // Keep the conductor strip above the dark optical housing.
        for(const shade of [carbon,ice])skin(shade,turn.map(([u,q,h],i)=>{
          const f=i/(turn.length-1),m=1-f
          const dz=shade===carbon?.009:.016
          const z=q+m*dz,x=u+s*f*dz
          const y=h+.015-.04*m
          return [[x,y,z],[x,y-(shade===carbon?.107:.026)*m-.006,z]]
        }))
      }
      if(coupe||rally||truck){
        const outside=fy-(truck?.282:.084)
        skin(carbon,[[[inset,y-.055,front-.071],[edge*.978,y-.062,front-.147]],
          [[inset,y-.042,front],[edge*.957,y-.027,front]],
          [[inset,outside-.041,front],[edge*.967,outside,front]],
          [[inset,outside,front-.101],[edge,outside+.053,front-.157]]])
        if(coupe)for(const k of [1,2,3]){
          const v=mix(y-.038,outside,k/4)
          rail(0x444f67,[inset,v,front+.009],[edge*.948,v+.012,front+.009],.018,.016)
        }
      }
      if(!coupe){
        // The light guide curves back around the corner on the same rail as
        // the body. A single tapered lens encloses the dipped and main beams.
        const led=(t,dy,dz)=>{
          const q=t*t*t
          return [edge*mix(gt?.526:truck?.632:.498,1.076,t),fy-.027+.087*q+dy,
            z-.003-.132*q+dz]
        }
        const border=gt?chrome:truck?0x8a9aab:carbon
        skin(border,sweep(17,t=>{
          const w=.009+.082*sin(PI*t)**.6
          return [led(t,w,-.082),led(t,w,0),led(t,-w,0),led(t,-w,-.06)]
        }))
        skin(dark,sweep(17,t=>{
          const w=.006+.062*sin(PI*t)**.6
          return [led(t,w,.007),led(t,-w,.007)]
        }))
        for(const top of [true,false])skin(top?chrome:ice,sweep(17,t=>{
          const w=(top?1:-1)*(.008+.066*sin(PI*t)**.6)
          return [led(t,w,.01),led(t,w+(top?-.013:.013),.011)]
        }))
        const n=gt?3:2
        for(let j=0;j<n;j++){
          const [u,h,d]=led(.30+.405*j/(n-1),0,.003)
          projector(u,h,d-.009,j===n-1?.042:.034,ice)
        }
      }
      if(coupe||gt||rally){
        if(gt){
          const port=[f(.52,y-.068),f(.711,fy-.129),f(.89,fy-.141),f(.951,y-.056)]
          cove(port,.052)
          skin(enamel,port.concat([port[0]]).map(([u,h,d])=>[[u,h,d],[u*1.043,h+.017,d-.092]]))
        }else if(coupe){
          // A sharply raked oval bezel, deep lens and circular DRL in each
          // front fender. The projector sits below the swept outer surface.
          const lens=(r,d)=>sweep(24,k=>{
            const x=cos(k*2*PI),v=sin(k*2*PI)
            return [edge*.749+x*r*.159,fy+.093+v*r*.144+d,z-.136-v*r*.116+d]
          })
          skin(enamel,[lens(1.191,-.064),lens(1.095,.012),lens(1,.017)])
          skin(carbon,[lens(1,.021),lens(.74,.012),lens(.221,.006)])
          skin(ice,[lens(.905,.027),lens(.796,.027)])
          skin(0x546477,[lens(.624,.009),lens(.391,.041),lens(.246,.048),lens(0,.053)])
          skin(ice,[lens(.31,.046),lens(.27,.052)])
          rail(ice,[edge*.592,y+.089,z-.021],[edge*.982,y+.113,z-.03],.026,.018)
        }else{
          strip([f(.548,fy-.105),f(.943,fy-.101),f(.99,fy+.036)],amber,.016,.019)
        }
      }else if(truck){
        for(const i of [0,1,2,3]){
          const u=s*(.06+i*.128)
          for(let j=0;j<4;j++){
            const h=fy-.132-j*.079,d=front+.027
            const p=u+s*(j%2?.038:0)
            skin(0x667380,[[[p-.042,h,d],[p+.038,h,d]],[[p-.068,h-.028,d],[p+.051,h-.028,d]],
              [[p-.047,h-.038,d],[p+.045,h-.038,d]]])
          }
        }
        add(carbon,edge*.917,base+.196,front,.144,.231,.052)
        rail(ice,f(.972,base+.296),f(.972,base+.119),.017,.023)
        rail(chrome,f(.853,base+.052),f(.581,base+.137),.046,.036)
        for(let j=0;j<4;j++)rail(0x747a83,f(.724,base+.131+j*.045),f(.893,base+.137+j*.045),.018,.011)
      }else{
        const taxi=kind==='taxi',cop=kind==='patrol'
        const stripe=taxi||cop?chrome:ice
        rail(stripe,[s*.058,fy+.014,z-.018],[edge*.545,fy+.011,z-.014],.022,.021)
        if(taxi)for(let j=0;j<3;j++)rail(chrome,[0,fy-.066-.062*j,z-.031],
          [edge*(.571-j*.047),fy-.063-.062*j,z-.029],.018,.012)
        skin(cop?white:enamel,[[f(.514,y+.028),f(.614,fy-.103)],[f(.858,y-.076),f(.968,fy-.074)]])
        const air=[[edge*.573,y+.009,z-.012],[edge*.729,y+(cop?.214:.155),z-.012],
          [edge*.938,y+(cop?.226:.183),z-.017],[edge*.93,y+.008,z-.023]]
        const trim=air.concat([air[0]])
        skin(cop?white:taxi?enamel:chrome,trim.map(([u,h,q])=>[
          [u,h,q],[u*1.013,h+.014,q-.023],[u*1.045,h+.021,q-.088]]))
        cove(air,.043)
        skin(dark,[[air[0],air[1]],[air[3],air[2]]])
        for(let j=0;j<(cop?3:1);j++)rail(j?0x475368:chrome,
          [edge*(.692+.029*j),y+.042+.052*j,z-.014],[edge*.91,y+.051+.053*j,z-.015],.017,.021)
      }
      if(rally)for(const k of [.121,.35]){
        disc(s*k,fy-.142,front,.119,carbon)
        disc(s*k,fy-.142,front+.023,.1,chrome)
        disc(s*k,fy-.142,front+.036,.09,amber)
        disc(s*k,fy-.142,front+.043,.057,ice)
      }
    }
    // Rear signatures: twin circles, chevrons, vertical stacks or a light bar.
    const line=(scale,height=ry)=>[s*rear*scale,height,tail-.018]
    const band=s*rear*.697
    const corner=tail+.126
    skin(carbon,[
      [[s*.366,ry+.094,tail+.042],[band,ry+.101,tail+.079],[s*rear,ry+.096,corner]],
      [[s*.366,ry+.094,tail-.002],[band,ry+.104,tail-.007],[s*rear,ry+.093,tail]],
      [[s*.366,ry-.113,tail-.002],[band,ry-.113,tail-.007],[s*rear,ry-.098,tail]],
      [[s*.366,ry-.124,tail+.052],[band,ry-.123,tail+.091],[s*rear,ry-.107,corner]]
    ])
    if(gt){
      for(const h of [.026,-.024]){
        const curve=sweep(12,k=>[s*rear*(.137+.827*k),ry+h+.035*sin(PI*k),tail-.022+.013*k*k])
        skin(red,curve.map(([x,y,z])=>[[x,y-.012,z],[x,y+.012,z]]))
      }
      rail(chrome,line(.145,ry-.084),line(.918,ry-.072),.018,.015)
      for(let k=0;k<4;k++)add(amber,s*rear*(.742+k*.058),ry-.047,tail-.024,.026,.01,.012)
    }else if(coupe){
      for(const t of [.589,.816]){
        disc(s*rear*t,ry,tail-.02,.094,red)
        disc(s*rear*t,ry,tail-.034,.054,dark)
        disc(s*rear*t,ry,tail-.047,.031,red)
      }
    }else if(wedge){
      strip([line(.15,ry+.054),line(.585,ry-.053),line(.972,ry+.064)],red,.042,.042)
      strip([line(.48,ry+.065),line(.632,ry-.034),line(.97,ry-.081)],red,.021,.024)
    }else if(ev){
      rail(red,line(0,ry+.052),line(.956,ry+.066),.035,.043)
      for(let j=0;j<6;j++)add(red,s*(.841-.077*j),ry-.027,tail-.024,.048,.028,.032)
    }else if(race){
      for(let i=0;i<3;i++)rail(red,line(.49+i*.167,ry-.073),line(.61+i*.167,ry+.068),.042,.059)
    }else if(rally||truck){
      add(dark,s*rear*.9,ry-.067,tail,.156,.41,.052)
      for(let j=0;j<3;j++)add(j===2?amber:red,s*rear*.9,ry+.074-.115*j,tail-.031,.122,.092,.034)
      add(red,band,ry+.033,tail-.02,.333,.054,.03)
    }else{
      add(red,band,ry+.024,tail-.016,.535,.089,.044)
      add(amber,s*rear*.872,ry-.054,tail-.018,.176,.033,.047)
      rail(red,[s*rear*.95,ry+.041,tail-.011],[s*at(back).u,ry+.034,back],.047,.074)
      rail(red,[s*at(back).u,ry+.034,back],[s*at(back+.095).u,ry+.071,back+.095],.023,.038)
    }
    if(!ev){
      const radius=fast?.066:.047
      for(const off of gt||race?[-.082,.082]:[0]){
        const pipe=s*(fast?.686:.736)+off
        stamp(drum,chrome,pipe,base+.095,tail+.064,radius*2,.163,radius*2,PI/2)
        disc(pipe,base+.095,tail-.014,radius*.77,dark)
      }
    }
  }
  if(fast){
    const width=ev?1.69:1.156
    skin(carbon,across.map(f=>{
      const p=f*rear,q=tail+abs(f)**3*.13
      return [[p,base+.253,q+.044],[p,base+.213,q-.017],[p*.955,base+.098,q-.01],[p*.931,base+.039,q+.058]]
    }))
    for(let i=-3;i<=3;i++)add(rubber,i*width*.139,base+.076,tail+.118,.041,.163,.327,.133)
    rail(0x53606d,[-.474,base+.033,tail-.042],[.474,base+.033,tail-.042],.025,.021)
  }
  for(const sign of fast?[-1]:sides){
    const py=sign<0?(fast?base+.309:base+.318):base+.111
    add(carbon,0,py,sign*(z-.076),.472,.155,.141)
    add(sign<0&&kind==='taxi'?0xf6c923:white,0,py,sign*(z-.004),.408,.124,.023)
    const ink=(a,b,c,d)=>{
      const u=a*sign,v=c*sign,h=sign*(z+.011)
      const l=Math.hypot(c-a,d-b),dx=(d-b)*.007/l,dy=(u-v)*.007/l
      face(dark,[[u+dx,py+b+dy,h],[u-dx,py+b-dy,h],[v-dx,py+d-dy,h],[v+dx,py+d+dy,h]])
    }
    ink(-.161,-.041,-.161,.041);ink(-.161,.041,-.115,-.041);ink(-.115,-.041,-.115,.041)
    ink(-.091,.041,-.042,.041);ink(-.066,.041,-.066,-.041);ink(-.012,0,.018,0)
    ink(.051,.022,.071,.041);ink(.071,.041,.071,-.041);ink(.106,.041,.158,.041);ink(.155,.041,.12,-.041)
  }
}

function accessories({body,kind,roof,aTop,cTop,seatZ,x,base,belt,back,nose,at,lid,fast,topY,cap}){
  const {add,rail,skin,face}=body
  const {pillars}=vehicleStats[kind]
  const hood=seatZ+pillars[1],hatch=seatZ+pillars[3]
  const roofStrip=(a,b,color)=>{
    skin(color,sweep(10,k=>{
      const t=mix(cTop,aTop,k)
      return [a,b].map(f=>[f*x*cap,topY(t,f)+.006,t])
    }))
  }
  const contour=(from,to,u,v,c)=>{
    skin(c,sweep(10,t=>{
      const row=lid(mix(from,to,t))
      return [u,v].map(f=>{
        const i=across.findIndex((n,i)=>i>0&&n>=f)
        const a=row[i-1],b=row[i],k=(f-across[i-1])/(across[i]-across[i-1])
        return [mix(a[0],b[0],k),mix(a[1],b[1],k)+.01,a[2]]
      })
    }))
  }
  const spoiler=(width,height,t,depth,tint,endplates)=>{
    const wing=sweep(10,k=>{
      const j=k*2-1,p=j*width/2,h=height+.047*j*j,b=t+.064*(1-j*j)
      return [[p,h+.02,b-depth*.5,.79],[p,h+.024,b-depth*.34,1.11],[p,h,b+depth*.34],[p,h-.017,b+depth*.5,.81],
        [p,h-.049,b+depth*.38,.56],[p,h-.004,b-depth*.5,.62],[p,h+.02,b-depth*.5,.79]]
    })
    skin(tint,wing)
    if(endplates)for(const s of sides){
      const u=s*width*.5
      face(kind==='rally'?white:enamel,[[u,height+.114,t-depth*.54],[u,height+.103,t+depth*.42],
        [u,height-.085,t+depth*.68],[u,height-.104,t-depth*.31]])
      rail(kind==='rally'?white:red,[u,height+.112,t-depth*.539],[u,height+.11,t+depth*.393],.02,.017)
    }
  }
  if(kind==='patrol'){
    add(carbon,0,roof+.048,-.108,1.297,.082,.307)
    const z=vehicleStats.patrol.d/2-.024
    for(const y of [.276,.59])add(rubber,0,y,z-.024,1.08,.054,.075)
    for(const s of sides){
      for(let j=0;j<5;j++)add(s<0?blue:red,s*(.134+j*.108),roof+.118,-.108,.1,.094,.32)
      const bar=[.168,.295,.69,.781].map((y,i)=>[s*.496,y,z-(i===3?.062:.015)])
      for(let j=0;j<3;j++){
        rail(rubber,bar[j],bar[j+1],.098,.096)
        rail(0x838c9b,bar[j].map((v,i)=>i===2?v+.051:v),bar[j+1].map((v,i)=>i===2?v+.051:v),.017,.014)
      }
      add(s<0?blue:red,s*.243,.548,z+.011,.171,.068,.026)
    }
    add(carbon,-.082,belt-.087,seatZ+.567,.377,.292,.062,-.296)
    add(0x345775,-.082,belt-.087,seatZ+.532,.339,.257,.01,-.296)
    for(let i=0;i<4;i++)add(i===0?amber:0x98b9cf,-.081,belt-.012-i*.043,seatZ+.507-.014*i,.281-i*.036,.009,.009)
    add(dark,-.238,belt-.291,seatZ+.499,.083,.187,.079,-.19)
    add(rubber,-.238,belt-.142,seatZ+.518,.017,.139,.019)
  }
  if(kind==='taxi'){
    const h=belt-.137,q=seatZ+.574
    add(carbon,-.086,h,q,.298,.148,.079,-.16)
    add(rubber,-.086,h,q-.043,.264,.087,.014,-.16)
    for(let j=0;j<4;j++){
      const u=-.023-.051*j
      for(const v of [-1,1])add(red,u+v*.013,h,q-.054,.004,.047,.006)
      for(const v of [-1,1])add(red,u,h+.022*v,q-.054,.028,.004,.006)
    }
    add(amber,.016,h,q-.054,.036,.043,.008)
    add(carbon,0,roof+.023,.05,.643,.067,.262)
    add(amber,0,roof+.13,.05,.596,.158,.233)
    // Small double-sided TAXI lettering formed directly in the sign mesh.
    for(const side of sides){
      const p=(u,v)=>[u*side,roof+.13+v,.05+side*.121]
      const stroke=(a,b,c,d)=>rail(dark,p(a,b),p(c,d),.014,.016)
      stroke(-.24,.047,-.146,.047);stroke(-.193,.046,-.193,-.052)
      stroke(-.116,-.05,-.076,.053);stroke(-.076,.053,-.033,-.05);stroke(-.105,-.009,-.047,-.009)
      stroke(.018,-.05,.104,.05);stroke(.018,.05,.104,-.05)
      stroke(.177,-.05,.177,.05);stroke(.14,-.05,.214,-.05);stroke(.14,.05,.214,.05)
    }
  }
  if(kind==='sport'){
    for(const s of sides){
      contour(hood,nose,s*.481,s*.498,0xc84f08)
      contour(hatch,back,s*.428,s*.454,carbon)
      const u=s*(x-.039)
      face(carbon,[[u,belt-.03,seatZ-.593],[u,belt-.169,seatZ-.891],
        [u,base+.21,seatZ-.853],[u,base+.156,seatZ-.712]])
      rail(enamel,[u,belt-.011,seatZ-.581],[u,base+.144,seatZ-.711],.024,.035)
    }
    spoiler(1.625,belt-.046,back+.09,.196,enamel,false)
  }
  if(kind==='apex'||kind==='viper'){
    const track=kind==='viper'
    // Buttresses run from the C posts to a vented engine cover.
    for(const s of sides){
      const u=s*x
      // Anchor the buttress to the curved eave, including its longitudinal
      // drop. A fixed distance below the centre peak floats above the post.
      const e=topY(cTop,1),z=cTop+.04
      skin(track?carbon:enamel,[
        [[u*cap*.91,topY(z,.91)-.035,z],[u*cap,topY(z,1)+.005,z],[u*(cap+.024),topY(z,1)-.044,z]],
        [[u*.682,e-.09,cTop-.16],[u*.768,e-.037,cTop-.16],[u*.815,e-.117,cTop-.16]],
        [[u*.674,belt-.07,hatch],[u*.794,belt+.129,hatch],[u*.915,belt-.054,hatch]],
        [[u*.69,belt-.067,back+.131],[u*.802,belt+.074,back+.131],[u*.888,belt-.091,back+.131]]
      ])
      if(track)contour(hood,nose,s*.023,s*.181,carbon)
      if(track){
        rail(carbon,[s*.458,belt-.132,back+.21],[s*.499,belt+.419,back+.034],.068,.111)
        rail(chrome,[s*.457,belt-.103,back+.106],[s*.499,belt+.376,back+.062],.023,.024)
        roofStrip(s*.025,s*.181,carbon)
        contour(hatch,back,s*.023,s*.181,carbon)
      }
    }
    for(let i=0;i<5;i++){
      const t=mix(back+.093,hatch-.057,i/4)
      add(carbon,0,at(t).h+.041,t,1.17-i*.062,.028,.089,.214)
    }
    if(track)spoiler(2.055,belt+.402,back,.327,carbon,true)
    // Apex's active surface is articulated in sport-instruments.
  }
  if(kind==='rally'){
    // A roof-fed scoop and cantilever hatch wing leave the rear glass clear.
    const scoop=(y,t,w,d)=>{
      const q=[[-w,y,t],[w,y,t],[w*.77,y+.126,t],[ -w*.77,y+.126,t]]
      face(rubber,q)
      skin(enamel,[[q[0],q[3],q[2],q[1]],
        [[-w*.84,y-.026,t-d],[-w*.719,y+.008,t-d],[w*.719,y+.008,t-d],[w*.84,y-.026,t-d]]])
      for(let i=-2;i<=2;i++)add(carbon,i*w*.25,y+.054,t,.014,.112,.02)
    }
    scoop(roof-.026,.475,.34,.717)
    scoop(at(hood+.49).h,hood+.49,.332,.48)
    for(const s of sides){
      rail(carbon,[s*.589,roof-.041,cTop+.096],[s*.629,roof+.064,cTop-.186],.09,.114)
      rail(white,[s*.717,base+.121,cTop+.113],[s*.717,roof-.11,cTop+.127],.047)
      rail(white,[s*.717,base+.121,cTop+.113],[-s*.717,roof-.11,cTop+.127],.047)
    }
    add(chrome,0,base-.004,nose-.084,1.48,.034,.481)
    spoiler(1.878,roof+.052,cTop-.246,.289,carbon,true)
  }
  if(kind==='nova'){
    for(const s of sides){
      contour(hatch,back,s*.65,s*.721,carbon)
      roofStrip(s*.895,s*.92,chrome)
    }
    skin(0x222e49,sweep(10,k=>across.map(f=>{
      const t=mix(cTop,aTop,k)
      return [x*f*.67,topY(t,f*.67/cap)+.006,t]
    })))
  }
  if(kind==='gt'){
    for(const s of sides){
      contour(hood,nose,s*.496,s*.512,chrome)
      contour(hatch,back,s*.513,s*.528,chrome)
    }
  }
  if(fast){
    // Sculpted front wing shoulders and channels. Their centre line stays
    // on the shared lid, while each corner breaks up reflected light.
    const vented=kind==='viper'||kind==='apex',classic=kind==='gt'||kind==='sport'
    const lift=kind==='rally'?.026:vented?.026:classic?.028:.011
    for(const s of sides){
      const rib=(t,f,pad=0)=>{
        const row=lid(mix(hood,nose,t))
        let i=1
        while(i<across.length-1&&across[i]<s*f)i++
        const a=row[i-1],b=row[i],k=(s*f-across[i-1])/(across[i]-across[i-1])
        return [mix(a[0],b[0],k),mix(a[1],b[1],k)+pad,a[2]]
      }
      skin(enamel,sweep(15,t=>{
        const u=Math.sin(PI*t),rise=u*lift
        const k=classic?.62+.12*t:vented?.569+.21*t:.754
        return [[...rib(t,k-.103,-.003),.77],[...rib(t,k,rise*.76),1.02],
          [...rib(t,k+.057,rise),1.15],[...rib(t,.917,rise*.6),1.03],[...rib(t,.987,-.003),.88]]
      }))
      if(kind==='apex'){
        // Creased bonnet flush with both wings. Taper the crease to
        // the same radius at each end so it cannot pierce the fender.
        skin(enamel,sweep(19,t=>{
          const k=.034+.934*t,f=.461-.202*t,w=.065*sin(PI*t)
          const lift=.003+.013*sin(PI*t)
          return [[...rib(k,f-w,.001),.93],[...rib(k,f,lift),1.12],
            [...rib(k,f+.012,lift-.003),.76],[...rib(k,f+w+.009,.001),.94]]
        }))
      }
      if(kind==='viper'){
        const f=.746
        for(let j=0;j<4;j++){
          const t=.186+.113*j,rise=lift*sin(PI*t)+.009
          const a=rib(t,f-.061,rise),b=rib(t-.064,f+.128,rise)
          rail(rubber,a,b,.043,.012)
          rail(0x5c6174,[a[0],a[1]+.011,a[2]],[b[0],b[1]+.011,b[2]],.009,.009)
        }
      }
      if(kind==='rally'){
        const u=s*(x-.022)
        face(white,[[u,belt-.033,seatZ-.565],[s*(x+.006),belt-.031,seatZ-1.229],
          [u,belt-.322,seatZ-.824],[u,belt-.346,seatZ-.565]])
        rail(gold,[u,base+.078,seatZ-.886],[u,base+.076,seatZ-.561],.026,.033)
      }
    }
  }
  if(kind==='suv'){
    for(const t of [cTop+.148,aTop-.189]){
      add(carbon,0,roof+.059,t,1.52,.056,.086)
      for(const s of sides)add(carbon,s*.692,roof-.025,t,.089,.159,.218)
    }
    add(chrome,0,base+.04,nose+.033,1.09,.081,.074)
    add(0x8594a6,0,base+.019,nose-.258,1.56,.084,.67,.09)
    for(const s of sides){
      rail(chrome,[s*.644,base+.128,nose+.131],[s*.396,base+.133,nose+.131],.092,.067)
      add(carbon,s*.256,base+.078,nose+.137,.409,.066,.061)
      for(let j=0;j<6;j++)add(rubber,s*1.021,base+.042,-.925+.354*j,.104,.023,.297)
      rail(chrome,[s*.711,roof+.075,cTop+.132],[s*.711,roof+.075,aTop-.188],.047,.054)
    }
    add(carbon,0,roof-.044,cTop-.088,1.792,.078,.24)
  }
  if(fast&&kind!=='rally'){
    for(const side of sides){
      const u=side*(x-.061)
      rail(carbon,[u,base+.053,seatZ-.705],[u,base+.023,seatZ+.746],.126,.041)
    }
  }
}

export function bodywork(kind){
  const {belt,roof,seatY,seatZ,performance:fast}=vehicleStats[kind]
  const {r,tire,front,rear,base,cap,rim,aTop,aBase,cTop,cBase,x,z,back,nose,rc,
    doorStart,doorEnd,hingeX,quarter,at,inner,topY,eave,lid,roofRow,screen,panes,posts,haunches}=carShell(kind)
  const suv=kind==='suv',rally=kind==='rally',patrol=kind==='patrol',taxi=kind==='taxi'
  const sport=kind==='sport',gt=kind==='gt',apex=kind==='apex',nova=kind==='nova',viper=kind==='viper'
  const wide=rally||suv
  const body=parts(),glass=parts(),{add,stamp,skin,face,rail}=body
  const axles=[],doors=[],rearDoors=[]
  const metallicRoof=nova||apex||viper?0x111423:patrol?white:enamel
  const wingZ=rear*-1
  const stations=new Set([back,cBase,cTop,doorStart,seatZ,doorEnd,aTop,aBase,nose,back+.12,nose-.14])
  if(!fast)stations.add(quarter)
  if(fast&&!rally){
    for(let i=1;i<9;i++)stations.add(mix(aBase,nose,i/9))
    for(let i=1;i<6;i++)stations.add(mix(doorStart,doorEnd,i/6))
  }
  for(const center of [front,wingZ]){
    for(let j=0;j<=14;j++)stations.add(center+rc*cos(PI*j/14))
    for(const side of sides)stations.add(center+side*(rc+.004))
  }
  const cuts=[...stations].sort((a,b)=>a-b)
  const range=(a,b)=>cuts.filter(t=>t>=a&&t<=b)
  function profile(t,side,pad=0){
    const {u,low,y}=at(t)
    if(fast){
      const d=abs(t-(t>0?front:wingZ))
      const swell=max(0,1-d/.89),pinch=max(0,1-abs(t-seatZ)/1.09)
      const hip=swell*(gt?.025:nova?.015:.039)
      const cut=pinch*(apex||viper?.069:gt?.025:rally?.041:.049)
      const arc=gt?.8:nova?.713:.758
      const sidewall=(f,k,h)=>[side*(min(x-.006,k*u)+pad),mix(low,y,f),t,h]
      return [sidewall(0,.901,.44),sidewall(.078,.963,.67),sidewall(.157,.989,.88),
        sidewall(.232,.989-cut*.47,.76),sidewall(.412,.978-cut,.72),
        sidewall(arc-.117,.982+hip*.32-cut*.4,.91),sidewall(arc-.039,.993+hip*.25,1.13),
        sidewall(arc,.997+hip*.29,.92),sidewall(arc+.037,.997+hip*.35,1.04),
        sidewall(.905,.987+hip*.17,1.09),sidewall(.957,.955,.99),
        [side*(.898*u+pad),y,t,.92]]
    }
    // Each road body has its own rocker, door pressings and belt crease.
    const ribs=patrol?[[.951,0,.43],[.981,.083,.58],[.992,.196,.69],[.989,.432,.74],
      [.98,.63,.82],[1,.694,1.09],[.994,.901,1.08],[.957,.962,.98],[.898,1,.96]]:
      taxi?[[.896,0,.49],[.964,.153,.68],[.986,.278,.84],[.996,.546,.93],
      [.981,.66,.71],[.986,.702,1.05],[.984,.849,1.1],[.953,.956,.98],[.898,1,.96]]:
      suv?[[.946,0,.37],[.992,.124,.51],[.996,.251,.67],[.952,.35,.65],
      [.969,.62,.81],[1,.784,1.08],[.998,.898,1.09],[.949,.953,.99],[.898,1,.96]]:
      [[.907,0,.49],[.978,.105,.69],[.984,.26,.8],[.972,.48,.75],
      [.99,.73,.96],[1,.81,1.13],[.985,.915,1.06],[.963,.978,1.03],[.898,1,.96]]
    return ribs
      .map(([k,f,s])=>[side*(k*u+pad),mix(low,y,f),t,s])
  }
  function flank(from,to,side){
    skin(patrol&&to===doorEnd?white:enamel,range(from,to).map(t=>profile(t,side)))
    if(patrol&&to===doorStart){
      skin(white,range(from,to).filter(t=>t>=wingZ).map(t=>profile(t,side,.006)))
    }
  }
  for(const side of sides){
    flank(back,fast?doorStart:quarter,side)
    flank(doorEnd,nose,side)
    // A continuous arch lip and recessed wheel well, including the two
    // vertical returns. The opening is cut into the flank itself.
    for(const center of [front,wingZ]){
      axles.push([side*(x-tire*.55),r,center,tire])
      {
        const caliper=rally?0x3669cc:nova?0x20c7c1:gt?0xd59c48:apex?0xad31fc:fast||patrol?0xe52831:0x778190
        const u=side*(x-tire*.139)
        const arc=(t,rad)=>[u,r+rad*r*sin(t),center-rad*r*cos(t)]
        skin(caliper,sweep(8,k=>{
          const t=mix(-.419,.492,k)
          const [a,h,q]=arc(t,.571)
          return [[a-.029*side,h,q,.68],[a,h,q,1.12],arc(t,.46),arc(t,.347)]
        }))
      }
      const bends=range(center-rc-.0041,center+rc+.0041)
      skin(wide?carbon:enamel,bends.map(t=>{
        const {u,low}=at(t)
        return [[side*u*.89,low,t,.43],[side*(u+.002),low-.004,t,.65],
          [side*(u+.004),low+.028,t,1.12],[side*u*.98,low+.046,t,.92]]
      }))
      skin(rubber,bends.map(t=>{
        const {u,low}=at(t)
        return [[side*u*.902,low+.002,t],[side*(x-tire-.054),max(base,low-(fast&&!rally?.136:0)),t],[side*(x-tire-.054),base,t]]
      }))
      if(rally)add(rubber,side*(x-.16),.22,center-rc-.018,.27,.29,.024,.08)
    }
    const sill=side*(x-.081)
    if(fast&&!rally){
      skin(carbon,sweep(17,t=>{
        const p=side*(x-.014-.042*sin(PI*t)),z=mix(wingZ+rc,front-rc,t),h=base+.039+.075*(1-t)**4
        return [[p*.862,h+.045,z],[p,h,z],[p*1.01,base,z],[p*.776,base-.009,z]]
      }))
      skin(nova?cyan:viper?red:gt?chrome:enamel,sweep(17,t=>{
        const p=side*(x-.013-.042*sin(PI*t)),z=mix(wingZ+rc,front-rc,t),h=base+.039+.075*(1-t)**4
        return [[p,h+.003,z],[p*1.006,h-.007,z]]
      }))
    }else{
      add(carbon,sill,base+.042,(front-rear)/2,.134,.108,front+rear-2*rc)
      add(suv?chrome:enamel,side*(x-.023),base+.04,(front-rear)/2,.045,.028,front+rear-2*rc)
    }
    if(suv)add(chrome,side*(x-.104),.268,0,.205,.064,2.23)
  }
  // Hood and rear deck share the shoulder rail with the outer skin.
  for(const [from,to,end] of [[back,cBase,back],[aBase,nose,nose]]){
    skin(enamel,range(from,to).map(lid))
    if((apex||nova||viper)&&end===nose){
      sportNose({body,kind,nose,lid,base,at,z})
      continue
    }
    const row=lid(end),{u,y,low}=at(end)
    row.unshift([-u,y-.058,end]);row.push([u,y-.058,end])
    const sign=Math.sign(end)
    // Round the plan-view ends and fold the sheet metal back under the
    // lamp brows. The lower valance returns forward around the grille.
    const contour=(f,width,recess,shade)=>row.map(([p,h])=>{
      const edge=abs(p/u)**3
      return [p*width,mix(h,base,f),sign*(z-recess-.097*edge),shade]
    })
    const upper=contour(.051,.997,.103,1.02),brow=contour(.104,.987,.066,1.06)
    const lip=contour(.163,.978,.065,.91),cove=contour(.214,.957,.116,.54)
    const chin=contour(.666,.974,.073,.8),lower=contour(.774,.981,.051,1.14)
    const heel=contour(.955,.943,.103,.56)
    skin(enamel,[row,upper,brow,lip,cove])
    skin(sign<0&&fast?carbon:enamel,[cove,chin,lower,heel])
    skin(carbon,[heel,contour(1,.967,.033,.85),contour(1.038,.972,.026,.54)])
    for(const side of [0,row.length-1]){
      const p=row[side][0]
      skin(enamel,[row,upper,brow,lip,cove,chin,lower,heel].map(edge=>{
        const corner=edge[side]
        return [corner,[p*.947,corner[1],end-sign*.054]]
      }))
    }
  }
  add(rubber,0,fast&&!rally?seatY-.024:seatY-.093,seatZ,1.78,.041,2.24)
  if(!fast){
    const trim=taxi?0x51444a:patrol?0x202735:suv?0x47392e:0x394055
    const [,rearY,z]=vehicleStats[kind].seatOffsets[2]
    skin(trim,sweep(18,t=>{
      const x=1.651*(t-.5),v=.021*cos(t*6*PI)
      return [[x,rearY-.097,z+.342],[x,rearY+.01+v,z+.347],[x,rearY+v,z-.23],
        [x,rearY+.517,z-.32+v],[x,rearY+.648,z-.37],[x,rearY+.63,z-.477]]
    }))
    for(const s of sides){
      const u=s*.445
      stamp(drum,trim,u,rearY+.682,z-.344,.167,.345,.225,0,0,PI/2)
      rail(rubber,[s*.696,rearY+.566,z-.254],[s*.268,rearY+.037,z-.184],.041,.019)
    }
  }
  // A crowned roof with tucked eaves. The windscreen curves across the
  // cabin and slopes at the same hardpoints as the ray tests in rules.js.
  const roofZ=sweep(10,k=>mix(cTop,aTop,k))
  skin(metallicRoof,roofZ.map(roofRow))
  // The dark liner, header and weather seals close the gap between the
  // curved glass and the crown without intruding into the seated headroom.
  skin(dark,roofZ.map(t=>roofRow(t).map(([x,y,z])=>[x,y-.038,z])))
  for(const [upper,lower] of [[aTop,aBase],[cTop,cBase]]){
    const {rim,lip,row}=screen(upper,lower)
    skin(metallicRoof,[rim,row(0)])
    skin(dark,[rim.map(([x,y,z])=>[x,y-.038,z-.005*Math.sign(z)]),row(.016)])
    skin(dark,[row(0),row(.086)])
    skin(carbon,[row(.946),row(1)])
    glass.panel(white,panes[upper===aTop?0:1])
    if(lower===cBase){
      skin(carbon,[lip,lip.map(([x])=>[x,belt-.098,doorStart])])
      add(dark,0,belt-.194,doorStart,1.824,.206,.08)
      add(red,0,belt-.047,cBase+.158,.405,.034,.061)
    }else{
      skin(carbon,[lip,lip.map(([x])=>[x,seatY+(fast&&!rally?.461:.583),seatZ+.641])])
    }
  }
  for(const p of posts)rail(p.paint?metallicRoof:carbon,p.a,p.b,p.w,p.h)
  for(const side of sides){
    skin(nova||apex?enamel:metallicRoof,roofZ.map(t=>{
      const [u,y]=eave(t,side)
      return [[u*.965,y+.01,t],[u,y,t],[u+side*.027,y-.03,t],[u,y-(fast&&!rally?.044:.076),t,.78]]
    }))
    skin(gt||!fast?chrome:carbon,roofZ.map(t=>{
      const [u,y]=eave(t,side)
      return [[u+side*.014,y-(fast&&!rally?.036:.06),t],[u+side*.008,y-(fast&&!rally?.049:.082),t]]
    }))
    // Wrap the rear quarter up from the fender, leaving a smaller triangular
    // rear window instead of a transparent wall behind the front seats.
    body.panel(enamel,haunches[side<0?1:0])
    const pane=side<0?2:4
    if(!fast)rearDoors.push({hingeX:side*hingeX,hingeZ:doorStart,paneIndex:pane,
      glassStart:glass.count(),glassEnd:glass.count()+panes[pane].indices.length})
    glass.panel(white,panes[pane])
    glass.panel(white,panes[pane+1])
    for(const [u,v] of [[cBase,doorStart],[doorEnd,aBase]]){
      skin(carbon,range(u,v).map(t=>{
        const [x,y]=inner(t,side)
        return [[x,y,t],[x,y-.05,t]]
      }))
    }
    // A shoulder bucket and head restraint inside each usable seat.
    const seat=seatPose({kind,x:0,y:0,z:0,yaw:0},side<0?0:1)
    const fabric=gt?0x966248:taxi?0x574754:0x383948
    if(fast){
      const bolsters=gt?0x602e25:nova?0x899ab0:0x222531
      const textile=gt?0xc48459:nova?0xced6db:viper?0x672f3d:0x474857
      // Bucket side wings and a more upright restraint above the inclined
      // shoulder pad. Keep the padded edge in front of the rigid shell.
      const seatBack=(u,h,q)=>rally?[seat.x+u,seatY+h,seatZ+q-.098*h]:
        [seat.x+u,seatY+h*.884,seatZ+q+.233-.76*min(.56,h*.884)-.054*max(0,h-.637)]
      const contour=[[-.07,.29,.084],[.14,.338,.095],[.34,.316,.086],[.46,.334,.086],
        [.58,.337,.072],[.627,.229,.028],[.68,.184,.037],[.848,.19,.067],[.906,.173,.05],[.924,.14,.023]]
      skin(bolsters,contour.map(([h,w,d])=>[
        seatBack(-w*.81,h,-.512),seatBack(-w,h,-.486),seatBack(-w*.945,h,-.423+d*.93),
        seatBack(-w*.72,h,-.411+d),seatBack(-w*.62,h,-.423),seatBack(0,h,-.411),
        seatBack(w*.62,h,-.423),seatBack(w*.72,h,-.411+d),seatBack(w*.945,h,-.423+d*.93),
        seatBack(w,h,-.486),seatBack(w*.81,h,-.512),seatBack(-w*.81,h,-.512)
      ]))
      skin(textile,sweep(12,k=>{
        const h=.534*k,w=.186+.012*sin(k*PI),d=-.406+.011*cos(k*PI*12)
        return [seatBack(-w,h,d),seatBack(0,h,d+.018),seatBack(w,h,d)]
      }))
      skin(textile,sweep(6,k=>sweep(6,l=>{
        const f=2*l-1
        return [seat.x+f*.335,seatY+.044*f**4+(rally?-.028*k:.016*k),seatZ+(rally?-.399+k*.766:-.204+k*.48)]
      })))
      for(const s of sides){
        const edging=gt?0xf6ba87:rally?gold:enamel
        skin(edging,contour.map(([h,w,d])=>[seatBack(w*s*.746,h,-.409+d),seatBack(w*s*.795,h,-.408+d)]))
        if(viper||rally)rail(viper?red:amber,seatBack(.098*s,.57,-.376),seatBack(.196*s,.01,-.32),.043,.019)
      }
      face(textile,[seatBack(-.154,.906,-.523),seatBack(.154,.906,-.523),seatBack(.154,.906,-.394),seatBack(-.154,.906,-.394)])
    }else{
      add(fabric,seat.x,seatY-.044,seatZ,.728,.088,.685)
      add(fabric,seat.x,seatY+.337,seatZ-.49,.722,.828,.115,-.093)
      add(carbon,seat.x,seatY+.78,seatZ-.53,.423,.283,.137,-.07)
      for(const sign of sides){
        add(carbon,seat.x+sign*.331,seatY+.311,seatZ-.431,.092,.736,.143,-.094)
        add(chrome,seat.x+sign*.283,seatY+.346,seatZ-.408,.014,.618,.02,-.094)
      }
    }
    if(suv)rail(chrome,[side*.691,roof+.034,cTop],[side*.691,roof+.034,aTop],.045,.052)
  }
  if(fast&&!rally){
    const station=vehicleStats[kind].seatX??.414
    const tone=gt?0xb67248:nova?0x9baabd:carbon
    const thread=gt?amber:viper?red:cyan
    skin(tone,sweep(16,k=>{
      const f=k*2-1,u=f*.931,y=seatY+.451+.023*(1-f*f)
      return [[u,seatY+.345,seatZ+.549],[u,y-.068,seatZ+.455],[u,y,seatZ+.463],
        [u,y+.007,seatZ+.576],[u,y-.032,seatZ+.754]]
    }))
    // A narrow tunnel leaves the pedal box open for the extended shins.
    add(dark,0,seatY+.111,seatZ+.087,.133,.19,.998)
    // Offset the fascia on the tunnel so the driver's glove can sweep
    // past the dial without covering its scale or the lower soft keys.
    const fascia=-.106
    add(carbon,fascia*.42,seatY+.289,seatZ+.475,.183,.369,.092,.203)
    add(dark,fascia,seatY+.497,seatZ+.416,.263,.151,.045,.256)
    add(0x112133,fascia,seatY+.504,seatZ+.39,.241,.128,.01,.256)
    const display=(x,h,d=0)=>[fascia+.89*x,seatY+.504+h*.9674+.2532*d,seatZ+.39+h*.2532-.9674*d]
    const mark=(color,x,h,w,r)=>face(color,[
      display(x-w,h-r,.008),display(x+w,h-r,.008),display(x+w,h+r,.008),display(x-w,h+r,.008)
    ])
    for(let j=0;j<11;j++){
      const a=.016+.012*cos(j*.76)
      mark(j>8?amber:thread,.04-.014*j,.013+a*.5,.0045,a*.5)
      mark(0x7695ac,.04-.014*j,.002,.004,.001)
    }
    for(let j=0;j<3;j++){
      const u=.031-.061*j
      mark(0x3c5262,u,-.029,.027,.013)
      mark(ice,u,-.029,.009,.0015)
      if(!j)mark(ice,u,-.029,.0015,.009)
      if(j===1)mark(red,u,-.029,.004,.005)
    }
    for(let i=0;i<11;i++){
      const a=3.93-i*.477
      mark(i>8?amber:ice,.092+.03*cos(a),.005+.031*sin(a),.002,.003)
    }
    stamp(drum,carbon,...display(.092,.005,.012),.047,.016,.047,PI/2+.256)
    rail(thread,display(.092,.005,.022),display(.104,.018,.022),.004,.003)
    rail(thread,[-.167,seatY+.411,seatZ+.438],[-.866,seatY+.39,seatZ+.447],.009,.014)
    for(const s of sides){
      for(const j of [0,1,2]){
        const u=s*(.706+j*.055)
        rail(rubber,[u,seatY+.433,seatZ+.446],[u,seatY+.398,seatZ+.446],.028,.012)
      }
      add(chrome,station+s*.18,seatY+.104,seatZ+.791,.082,.119,.018,.54)
      for(let j=0;j<3;j++)add(rubber,station+s*.18,seatY+.081+j*.023,seatZ+.766+j*.014,.076,.009,.009,.54)
    }
    rail(carbon,[station,seatY+.486,seatZ+.223],[station,seatY+.386,seatZ+.607],.063,.066)
    stamp(ring,rubber,station,seatY+.49,seatZ+.209,1,1,1,.361)
    stamp(drum,carbon,station,seatY+.486,seatZ+.218,.084,.033,.084,PI/2+.361)
    add(dark,station,seatY+.536,seatZ+.403,.291,.134,.061,.261)
    for(const x of [station-.105,station+.105]){
      stamp(drum,thread,x,seatY+.503,seatZ+.356,.083,.009,.083,PI/2+.361)
      stamp(drum,0x172334,x,seatY+.506,seatZ+.348,.074,.011,.074,PI/2+.361)
      for(let i=0;i<9;i++){
        const a=i*.51-.47,u=x+.029*cos(a),y=seatY+.506+.026*sin(a),z=seatZ+.339+.01*sin(a)
        face(i>6?red:0xdfecfe,[[u-.002,y-.002,z],[u+.002,y-.002,z],[u+.002,y+.002,z],[u-.002,y+.002,z]])
      }
    }
  }else{
  add(carbon,0,seatY+.522,seatZ+.741,1.876,.126,.362)
  add(dark,0,seatY+.126,seatZ+.13,.14,.278,1.12)
  add(carbon,0,seatY+.238,seatZ+.338,.267,.619,.235,-.39)
  add(cyan,0,seatY+.469,seatZ+.481,.211,.133,.012,-.39)
  add(carbon,.49,seatY+.643,seatZ+.599,.078,.07,.326,.32)
  stamp(ring,rubber,.49,seatY+.71,seatZ+.45,1,1,1,.361)
  stamp(drum,carbon,.49,seatY+.706,seatZ+.461,.083,.04,.083,PI/2+.36)
  for(const u of [.58,.39]){
    stamp(drum,dark,u,seatY+.629,seatZ+.643,.187,.074,.187,PI/2+.37)
    stamp(drum,cyan,u,seatY+.641,seatZ+.604,.135,.009,.135,PI/2+.37)
  }
  // Fleet equipment sits below the windscreen and on the fixed dash,
  // clear of the steering wheel, hands and hinged doors.
  if(taxi||patrol||suv||kind==='sedan'){
    const span=patrol?.42:taxi?.267:suv?.318:.201
    const x=patrol?-.063:taxi?-.145:0, y=seatY+(suv?.628:.594), z=seatZ+.582
    add(carbon,x,y,z,span,patrol?.205:.126,.106,.22)
    add(patrol?0x305c73:taxi?0x362425:0x23424a,x,y+.013,z-.054,span-.033,.084,.008,.22)
    const count=taxi?4:patrol?7:suv?5:3
    for(let i=0;i<count;i++)add(taxi?amber:patrol?cyan:chrome,x+span*((i+.5)/count-.5),y+.014,z-.061,
      span/(count*1.84),taxi?.033:.009*(1+i%4),.007,.22)
    if(patrol)rail(dark,[x-.25,y-.146,z-.055],[x-.228,y+.097,z-.047],.042,.053)
  }
  // Recessed gauge bezels, ticks, double-stitched dash and defrost vents.
  for(const x of [.58,.39]){
    stamp(drum,0x172334,x,seatY+.641,seatZ+.596,.122,.011,.122,PI/2+.37)
    for(let i=0;i<11;i++){
      const a=i*.45-.68
      const u=x+.051*cos(a),y=seatY+.641+.047*sin(a),z=seatZ+.586+.018*sin(a)
      face(i>8?red:0xdfecfe,[[u-.003,y-.004,z],[u+.003,y-.004,z],[u+.003,y+.004,z],[u-.003,y+.004,z]])
    }
  }
  for(const x of [-.68,-.36,.39,.65]){
    for(let j=0;j<3;j++)add(rubber,x,seatY+.587,seatZ+.76+j*.021,.168,.009,.012)
  }
  // The sewn thread and printed dial markings require only their exposed
  // surface. Keep the shared vertex budget for the silhouette and cabins.
  for(let i=0;i<32;i++){
    const u=-.85+i*.021,y=seatY+.539,z=seatZ+.546
    face(fast?gold:chrome,[[u,y,z],[u+.014,y,z],[u+.014,y+.005,z],[u,y+.005,z]])
  }
  if(fast){
    const trim=gt?0xb67248:nova?0x9baabd:carbon
    const light=gt||rally?amber:viper?red:cyan
    skin(trim,sweep(16,k=>{
      const f=k*2-1,u=f*.942,y=seatY+.564+.075*(1-f*f)
      return [[u,seatY+.438,seatZ+.617],[u,y-.048,seatZ+.61],[u,y,seatZ+.634],
        [u,y+.018,seatZ+.694],[u,y-.029,seatZ+.817]]
    }))
    rail(light,[-.179,seatY+.548,seatZ+.6],[-.887,seatY+.51,seatZ+.606],.008,.011)
    for(const s of sides)for(const j of [0,1,2]){
      const x=s*(.706+j*.055)
      rail(rubber,[x,seatY+.553,seatZ+.602],[x,seatY+.521,seatZ+.602],.029,.012)
    }
    add(dark,0,seatY+.613,seatZ+.569,.313,.221,.057,-.16)
    add(0x1b3856,0,seatY+.615,seatZ+.536,.276,.174,.01,-.16)
    for(let j=0;j<8;j++)add(light,(j-3.5)*.029,seatY+.596+.028*sin(j),seatZ+.524,
      .014,.054+.026*cos(j),.009,-.16)
  }

  }
  const context={body,kind,x,z,base,roof,belt,seatZ,cTop,aTop,back,nose,at,lid,fast,topY,cap}
  fascia(context)
  accessories(context)
  // Only the door ranges need separate draws, and only while a door moves.
  // Rear quarters share the fixed section when only the front doors move.
  coachForm(body,kind)
  const rearEnd=body.count()
  const mirrors=[]
  // The inner door cards, armrests and switches share the exterior panel's
  // hinge and draw range. Vary padding and trim with the upholstery.
  function liner(side,from,to,backSeat){
    const inset=fast?.211:.15,u=x-inset
    const h=backSeat?belt-.153:belt-.176,d=to-from
    const trim=gt?0x966248:nova?0x899ab0:taxi?0x574754:viper?0x672f3d:0x383948
    const thread=gt||rally?amber:viper?red:fast?cyan:chrome
    const p=(t,y,w=.021)=>[side*(u-w),y,from+t*d]
    skin(trim,[.018,.19,.72,.979].map(t=>{
      const z=from+d*t,wall=inner(z,side)
      return [[wall[0]-side*.012,wall[1]-.027,z],p(t,h+.05,-.009),
        p(t,h-.162,-.007),p(t,base+.075,-.024)]
    }))
    skin(thread,[.024,.41,.68,.83,.972].map(t=>{
      const y=h+.056+.06*max(0,(t-.68)/.292)
      return [p(t,y,.011),p(t,y+.008,.011)]
    }))
    const sill=backSeat?.112:.051
    skin(carbon,[sill,.21,.49,.643].map(t=>[
      p(t,h+.023,-.018),p(t,h+.023,.066),p(t,h-.048,.057),p(t,h-.079,-.013)
    ]))
    face(rubber,[p(.51,h+.038,.019),p(.68,h+.033,.019),p(.64,h-.021,.019),p(.5,h-.018,.019)])
    face(chrome,[p(.53,h+.018,.023),p(.66,h+.018,.023),p(.648,h+.003,.023),p(.56,h-.006,.023)])
    const count=side>0&&!backSeat?4:1
    for(let j=0;j<count;j++){
      const t=.347+j*.03
      face(rubber,[p(t,h+.026,.022),p(t+.021,h+.026,.022),p(t+.021,h+.03,.055),p(t,h+.03,.055)])
      face(ice,[p(t+.006,h+.031,.043),p(t+.015,h+.031,.043),p(t+.015,h+.031,.047),p(t+.006,h+.031,.047)])
    }
    // Recessed speaker surround and grille at the leading lower corner.
    const mesh=(radius,e)=>sweep(12,k=>p(.781+radius*cos(2*PI*k)/d,h-.146+radius*sin(2*PI*k),e))
    skin(0x636d7e,[mesh(.071,.014),mesh(.063,.018)])
    face(rubber,mesh(.063,.018).slice(0,-1))
    for(let j=-2;j<=2;j++){
      const t=.781+j*.018/d
      face(0x363c4a,[p(t,h-.186),p(t+.005,h-.186),p(t+.005,h-.106),p(t,h-.106)])
    }
  }
  for(const [i,door] of rearDoors.entries()){
    const side=i?1:-1,edge=side*(x-.031)
    door.start=body.count()
    flank(quarter,doorStart,side)
    const seam=[[-.54,base+.081],[-.963,base+.081],[-1.028,base+.261],[-1.107,belt-.166],[-1.107,belt-.025]]
    for(let j=1;j<seam.length;j++){
      const point=([q,y])=>[edge,y,seatZ+q]
      rail(rubber,point(seam[j-1]),point(seam[j]),.012,.015)
    }
    add(taxi||suv?chrome:carbon,edge,belt-.143,seatZ-.981,.046,.04,.179)
    rail(chrome,[edge,belt-.02,quarter],[edge,belt-.02,doorStart],.021,.027)
    rail(carbon,inner(quarter,side),inner(doorStart,side),.057,.037)
    liner(side,quarter,doorStart,true)
    door.end=body.count()
  }
  const shellEnd=body.count(),fixedGlass=glass.count()
  for(const side of sides){
    const start=body.count(),glassStart=glass.count()
    flank(doorStart,doorEnd,side)
    glass.panel(white,panes[side<0?6:7])
    rail(carbon,inner(doorStart,side),inner(doorEnd,side),.079,.041)
    for(const t of [doorStart+.012,doorEnd-.012]){
      const u=at(t).u
      skin(carbon,[[[side*u*.96,base,t],[side*u*.89,base,t]],[[side*u*.941,belt,t],[side*u*.886,belt,t]]])
      skin(rubber,[profile(t-.007,side,.004),profile(t+.007,side,.004)])
    }
    liner(side,doorStart,doorEnd,false)
    if(!apex&&!nova&&!viper)add(gt||taxi?chrome:carbon,side*(x-.032),belt-.144,seatZ-.329,.043,.037,.205)
    const mirrorZ=seatZ+(fast&&!rally?.435:.678),mirrorStart=body.count()
    rail(carbon,[side*(x-.18),belt-.067,mirrorZ],[side*(x-.091),belt+.121,mirrorZ],.037,.046)
    const mirror=(t,size)=>sweep(12,k=>{
      const a=cos(2*PI*k),b=sin(2*PI*k)
      return [side*(x-.104+.107*size*a),belt+.095+(apex?.036:.051)*size*b,mirrorZ+t-(apex?.062:.029)*size*a]
    })
    skin(patrol?white:enamel,[mirror(-.059,.94),mirror(-.027,1),mirror(.056,.85),mirror(.096,.46),mirror(.109,.01)])
    const lens=body.count()
    face(chrome,mirror(-.061,.94).slice(0,-1))
    mirrors.push({side,start:mirrorStart,lens,end:body.count(),pivot:[side*(x-.18),belt-.067,mirrorZ]})
    doorArt(context,side)
    doors.push({hingeX:side*hingeX,hingeZ:doorEnd,start,end:body.count(),glassStart,glassEnd:glass.count()})
  }
  const closedFrame=body.finishMesh(true),closedGlass=glass.finishMesh()
  for(const door of [...doors,...rearDoors]){
    door.panel=section(closedFrame,door.start,door.end)
    door.pane=section(closedGlass,door.glassStart,door.glassEnd)
  }
  return {closedFrame,closedGlass,frame:section(closedFrame,0,shellEnd),windows:section(closedGlass,0,fixedGlass),axles,doors,
    mirrors,rearDoors,rearFrame:fast?null:section(closedFrame,0,rearEnd),
    rim:gt?'mesh':apex?'blade':rim}
}
