import {curves,disc,tube,ring,sides,Y,carbon,enamel,dark,chrome,ice,amber,steel} from './utility-kit.js'

// The lens and each bezel follow the same trapezoidal aperture. Inset
// projectors and the narrow eyebrow have separate material slots.
export function projectors(m,z,y,x,w,h,rise=0,pitch=0,warm=false){
  for(const j of sides){
    const point=(a,b,c)=>[j*(x+w*(a+b*pitch)),y+h*b+a*rise,z+c-.042*a]
    const bezel=[[.49,.32],[.396,.485],[-.356,.486],[-.5,.337],[-.5,-.326],[-.382,-.5],[.42,-.5],[.491,-.369],[.49,.32]]
    const border=(scale,depth)=>bezel.map(([a,b])=>point(a*scale,b*scale,depth))
    m.skin(carbon,[border(1.15,-.137),border(1.165,.011)])
    m.skin(steel,[border(1.165,.011),border(1,.029)])
    m.face(dark,border(1,.029))
    for(const a of [-.214,.197]){
      const d=Math.min(w*.29,h*.514)
      disc(m,chrome,...point(a,-.048,.035),d*1.31,.035,d*1.31,Y)
      disc(m,warm?0xffdc82:ice,...point(a,-.048,.054),d,.021,d,Y)
      if(warm)disc(m,ice,...point(a,-.048,.074),d*.713,.014,d*.713,Y)
    }
    tube(m,warm?amber:ice,[point(-.396,.297,.044),point(.351,.296,.044),point(.41,.211,.044)],.012)
    tube(m,amber,[point(.392,-.343,.044),point(.309,-.343,.044)],.012)
  }
}

export function grilleShell(m,z,stations){
  const rows=stations.map(([y,w,d])=>[[-w,y,z+d],[-w*.766,y,z+d+.01],[0,y,z+d+.039],
    [w*.766,y,z+d+.01],[w,y,z+d]])
  m.skin(dark,rows)
  for(const [k,row] of rows.entries()){
    const width=k===0||k===rows.length-1?.032:.019
    tube(m,steel,row.map(([x,y,d])=>[x,y,d+.008]),width*1.56,6)
    tube(m,chrome,row.map(([x,y,d])=>[x,y+.009,d+.041]),width,6)
  }
  for(const j of sides){
    const edge=rows.map(row=>row[j<0?0:4])
    tube(m,steel,edge,.031)
    m.skin(carbon,edge.map(([x,y,d])=>[[x,y,d],[x*1.067,y,d-.116]]))
  }
}

export function armature(m,kind){
  for(const j of sides){
    const p=(x,y,z)=>[j*x,y,z]
    if(kind==='armored'){
      for(const z of [1.99,-1.919]){
        const edge=[[-.697,.569],[-.68,.83],[-.493,1.176],[-.371,1.249],[.312,1.249],[.443,1.201],[.641,.894],[.694,.651]]
        m.skin(0x50535e,curves(edge,2).map(([a,b])=>[p(1.041,b,z+a),p(1.179,b-.013,z+a),
          p(1.213,b-.046,z+a),p(1.205,b-.112,z+a),p(1.151,b-.122,z+a)]))
      }
      tube(m,0x696d78,[p(.421,1.863,1.878),p(.577,1.68,2.542),p(.801,1.515,3.068)],.021)
      m.add(enamel,j*1.101,2.159,.306,.103,.671,.479)
      tube(m,carbon,[p(1.147,1.987,.585),p(1.132,2.549,.584),p(1.073,2.551,1.211),
        p(1.13,1.988,1.423),p(1.147,1.987,.585)],.063)
      m.add(dark,j*1.173,1.655,.544,.069,.06,.263)
      m.add(steel,j*1.208,1.669,.543,.021,.023,.171)
      for(const y of [.649,.963])m.add(0x353638,j*.877,y,3.246,.476,.038,.056)
      m.add(amber,j*.921,.797,3.279,.166,.064,.029)
      tube(m,0x353638,[p(.581,.49,3.153),p(.587,.573,3.293),p(.587,1.039,3.293),p(.575,1.126,3.176)],.064)
    }
    if(kind==='semi'){
      tube(m,0x1b2f54,[p(1.061,3.194,2.683),p(1.249,3.156,2.728),p(1.326,2.974,2.723),
        p(1.326,2.295,2.702),p(1.148,2.209,2.716)],.025)
      tube(m,0x9fabbd,curves([p(.607,.549,2.884),p(.691,.966,2.888),p(.886,1.419,2.855),
        p(.944,1.901,2.818),p(1.091,2.054,2.801)]),.023)
      tube(m,0x20396f,curves([p(1.174,1.098,2.696),p(1.192,1.224,2.341),p(1.201,1.292,1.609),
        p(1.202,1.253,.557)]),.036)
      m.add(amber,j*1.194,1.076,2.552,.041,.086,.149)
      for(const y of [.739,.955])m.add(steel,1.211*j,y,.742,.085,.044,.388)
      m.add(0x171f2b,.98*j,.559,2.892,.274,.107,.028)
      m.add(ice,.98*j,.566,2.911,.197,.031,.019)
      tube(m,0x728bd3,[p(.877,3.317,2.261),p(.958,3.674,1.094),p(.958,3.695,.467)],.021)
    }
    if(kind==='firetruck'){
      m.add(dark,j*1.193,1.503,3.517,.073,.377,.141,.134)
      m.add(0x99171f,j*1.224,2.387,2.481,.07,.927,.099)
      for(const y of [.695,.926])m.add(steel,j*1.207,y,1.249,.097,.056,.506)
      m.add(carbon,j*1.328,2.032,3.715,.19,.197,.106,0,-.242*j)
      m.add(chrome,j*1.342,2.032,3.647,.162,.152,.027,0,-.242*j)
      for(const z of [-3.834,-2.995,-1.564,.684]){
        m.add(0x902527,1.224*j,1.825,z,.057,2.019,.067)
        m.add(0xbbc3cc,1.254*j,1.825,z,.029,1.971,.017)
      }
    }
    if(kind==='ambulance'){
      m.add(carbon,j*1.111,.689,.068,.058,.242,2.331)
      m.add(carbon,j*1.113,.689,-2.614,.056,.241,.49)
      m.add(steel,j*1.112,1.303,.511,.041,.069,.207)
      for(const z of [-1.638,-.559]){
        m.face(0xfacf26,[p(1.129,.907,z),p(1.129,.907,z+.512),p(1.129,1.139,z+.281),p(1.129,1.139,z-.231)])
        m.face(0xce1e26,[p(1.129,.907,z+.527),p(1.129,.907,z+.895),p(1.129,1.139,z+.664),p(1.129,1.139,z+.296)])
      }
      m.add(dark,j*.797,.551,2.986,.416,.132,.057)
      m.add(ice,j*.797,.543,3.021,.219,.052,.021)
      for(const z of [-1.705,-.973,-.221]){
        m.add(0x354365,1.087*j,2.685,z,.074,.111,.319)
        m.add(0x094bdb,1.126*j,2.685,z,.037,.074,.222)
      }
    }
  }
  if(kind==='semi'){
    m.add(carbon,0,3.087,2.719,2.264,.138,.131)
    m.add(0x253358,0,3.149,2.756,1.915,.055,.067)
  }
  if(kind==='ambulance'){
    ring(m,steel,0,.858,3.012,.104)
    disc(m,0x1d2d4a,0,.859,3.021,.163,.024,.163,Y)
  }
}
