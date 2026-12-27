import * as T from 'three'
import {parts,finish,enamel,rubber,chrome,carbon,dark,ice,amber,red,cyan} from './coach.js'
import {gate,deck,ramp,rampHeight,fuselage,wing,stabilizer,fin,turbines,engine,trucks,trailers} from './airliner.js'

const {PI,sin,cos,sqrt,abs}=Math
const sides=[-1,1],jade=0x00a89c,ocean=0x006578,navy=0x092847,cream=0xfffaef
const gold=0xf2a527,metal=0x8294ac,windowBlue=0x163653,black=0x0d1c2d
const arc=(n,fn,a=0,z=2*PI)=>Array.from({length:n+1},(_,i)=>fn(a+i*(z-a)/n))
const axial=(b,c,stations,y,z,n=28)=>b.skin(c,stations.map(([x,r])=>arc(n,t=>[x,y+r*cos(t),z+r*sin(t)])))
const bridge=(b,c,points,r)=>{for(let i=1;i<points.length;i++)b.rail(c,points[i-1],points[i],r)}
function sample(stations,x){
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i]
    if(x<=b[0])return a.map((u,j)=>u+(b[j]-u)*(x-a[0])/(b[0]-a[0]))
  }
  return stations.at(-1)
}
function flank(x,y,s,bias=.018){
  const [,m,r,h]=sample(fuselage,x)
  return [x,y,s*(bias+r*sqrt(Math.max(0,1-((y-m)/h)**2)))]
}

function tube(b){
  // Loft in sections so both the exterior and interior have a real open
  // doorway. Cross-section angles are measured from the belly towards +Z.
  const low=Math.acos((4.4-deck)/2.34),high=Math.acos((4.4-6.19)/2.34)
  const ring=([x,y,r,h],start,end,n)=>arc(n,t=>[x,y-h*cos(t),r*sin(t)],start,end)
  const sections=[[0,low,11],[low,high,10],[high,2*PI,30]]
  for(const [start,end,n] of sections){
    const rows=fuselage.map(row=>ring(row,start,end,n))
    const coat=start===0?navy:enamel
    if(start===low){
      b.skin(coat,rows.slice(0,6))
      b.skin(coat,rows.slice(6))
    }else b.skin(coat,rows)
  }
  // A dark keel meeting both sides at the same waterline.
  b.skin(navy,fuselage.map(([x,y,r,h])=>ring([x,y,r+.012,h+.012],-low,0,11)))
  for(const [x,y,r,h] of [fuselage[0],fuselage.at(-1)])b.face(metal,arc(24,t=>[x,y+h*cos(t),r*sin(t)]))
  for(const s of sides){
    const sweep=[[-19,5.51,.32],[-17.5,5.19,.66],[-15.2,4.24,.99],[-12.8,4.05,.91],[-8,4.05,.67],
      [0,4.04,.49],[8,4,.31],[12.8,3.98,.25],[15.2,3.98,.25],[16.5,3.97,.23],[17.55,3.94,.2],[18.74,3.85,.15],[19.92,3.77,.04]]
    for(const [c,p,q] of [[ocean,0,.53],[jade,.53,1],[gold,1,1.12]]){
      const bands=sweep.map(([x,y,d])=>[flank(x,y+p*d,s,.036),flank(x,y+q*d,s,.036)])
      if(s>0){
        b.skin(c,bands.slice(0,8))
        b.skin(c,bands.slice(8))
      }else b.skin(c,bands)
    }
    for(let row=0;row<28;row++){
      const x=-12.15+row*.9
      const oval=(r,f)=>arc(12,t=>flank(x+.173*r*cos(t),5.19+.28*r*sin(t),s,f))
      b.skin(metal,[oval(1.14,.025),oval(.98,.04)])
      b.skin(windowBlue,[oval(.98,.04),oval(.74,.029)])
      b.face(row%5===0?0x405574:0x19314c,oval(.74,.029))
      b.rail(0x91c5ce,flank(x-.112,5.32,s,.044),flank(x+.097,5.33,s,.044),.026)
      const a=flank(x,5.17,s,-.07)
      b.add(0x829eae,...a,.38,.45,.045)
    }
    // Four angled, individually rimmed windscreens around the radome.
    const wind=(t,h,f)=>{
      const x=19.32+.84*h-2.45*t*t
      const [,m,r,u]=sample(fuselage,x),a=1.19*t
      return [x,m+(u+f)*cos(a),s*(r+f)*sin(a)]
    }
    for(const [a,d] of [[.008,.56],[.59,.96]]){
      for(const [c,margin,f] of [[metal,0,.054],[windowBlue,.032,.068],[0x518193,.77,.078]]){
        const bottom=c===0x518193?.21:1-margin
        const top=c===0x518193?.13:margin
        b.skin(c,arc(10,t=>[wind(t,top,f),wind(t,bottom,f)],a+(c===metal?0:.01),d-(c===metal?0:.01)))
      }
    }
    // Lettering is geometry so it stays crisp without an external atlas.
    const marks=[[[0,0],[0,1],[.42,.47],[.84,1],[.84,0]],[[1.19,0],[1.19,1]],
      [[1.54,0],[1.54,1],[2.19,1],[2.29,.74],[2.19,.51],[1.55,.51]],[[1.91,.51],[2.31,0]],
      [[2.54,0],[2.95,1],[3.38,0]],[[2.7,.39],[3.21,.39]]]
    for(const line of marks)bridge(b,navy,line.map(([x,y])=>flank(9.22+s*(x-1.68)*1.63,5.62+y*.65,s,.062)),.093)
    // Secondary exit and forward door surrounds.
    for(const x of [-11.4,14]){
      const open=s>0&&x===14,r=open?1.2:.68
      const edge=(x,y)=>flank(x,y,s,.05)
      for(const a of [-r,r])bridge(b,metal,arc(10,y=>edge(x+a,y),4.02,6.14),.063)
      b.rail(metal,edge(x-r,6.14),edge(x+r,6.14),.059)
      if(!open){
        b.rail(metal,edge(x-r,4.02),edge(x+r,4.02),.053)
        b.rail(gold,edge(x-.28,4.74),edge(x+.19,4.74),.075)
      }
    }
  }
  for(const x of [-10,-4,6.1])b.add(metal,x,6.84,0,.71,.24,.086,0,0,.16)
  b.add(red,-.7,6.85,0,.25,.18,.25)
  b.add(red,1,1.98,0,.18,.12,.21)
}

function foils(b){
  for(const s of sides){
    for(const surface of [wing,stabilizer]){
      const blade=surface===wing
      const p=([span,back,nose,y,r],t,h)=>[back+t*(nose-back),y+h*r,s*span]
      const skin=(c,rows)=>b.skin(c,surface.map(row=>rows.map(([t,h])=>p(row,t,h))))
      skin(blade?0xbfcbd6:enamel,[[0,0],[.12,.51],[.64,1],[.87,.74],[.959,.45],[1,0],
        [.94,-.55],[.58,-.68],[0,0]])
      skin(chrome,[[.946,.52],[1.008,0],[.956,-.52]])
      skin(metal,[[.015,.12],[.18,.71]])
      skin(0x455c70,[[.182,.71],[.195,.723]])
      if(!blade)continue
      for(const n of [3,4]){
        const a=sample(surface,n+.42)
        b.add(ocean,...p(a,.43,1.09),.64,.037,.11)
      }
      for(const span of [3.7,6,8,10.5,12.5,14.3]){
        const a=sample(surface,span),[x,y,z]=p(a,0,0)
        b.rail(0x526576,p(a,0,.07),p(a,.88,.84),.033)
        axial(b,metal,[[x-.86,.05],[x-.37,.174],[x+.78,.16],[x+1.62,.045]],y-.129,z,10)
      }
      for(const [color,from,to] of [[jade,16.85,17.54],[gold,17.02,17.11]]){
        b.skin(color,[from,to].map(t=>{
          const [z,x1,x2,y]=sample(surface,t)
          return [[x1,y,s*(z+.068)],[x2,y,s*(z+.068)]]
        }))
      }
      b.add(s<0?red:cyan,-10.89,6.91,s*17.54,1.22,.12,.114)
      b.add(ice,-8.52,4.77,s*16.85,.23,.16,.12)
    }
    const mark=(y,t,r)=>{
      const [,a,d,h]=sample(fin,y)
      return [a+(d-a)*t,y,s*(h*(1-t)+r)]
    }
    const key=[5.64,7.76,11.97,12.33]
    b.skin(navy,key.map(y=>[mark(y,0,0),mark(y,1,0)]))
    b.skin(jade,[[5.65,1],[7.76,.97],[11.97,.29],[12.33,.12]].map(([y,p])=>[mark(y,0,.021),mark(y,p,.021)]))
    for(const [color,rows] of [
      [cream,[[6.12,.73,.9],[7.76,.44,.76],[9.88,.21,.36],[11.61,.04,.058]]],
      [gold,[[6.33,.016,.58],[7.76,.015,.35],[9.8,.02,.06]]]
    ])b.skin(color,rows.map(([y,a,d])=>[mark(y,a,.039),mark(y,d,.039)]))
    b.rail(metal,mark(5.89,.23,.049),mark(12.17,.15,.049),.045)
  }
  b.skin(navy,fin.map(([y,tail,,h])=>[[tail,y,-h],[tail,y,h]]))
  b.add(ice,-20.89,12.27,0,.158,.139,.215)
}

function fan(b,s){
  const y=engine.y,z=s*engine.z
  const ring=(c,rows)=>axial(b,c,rows,y,z,32)
  ring(jade,turbines)
  ring(chrome,[[3.25,1.445],[3.51,1.36],[3.58,1.26],[3.52,1.176]])
  ring(dark,[[3.52,1.178],[2.92,1.134],[2.84,.06]])
  ring(ocean,[[-.42,1.17],[.37,1.42],[.49,1.432]])
  ring(gold,[[.425,1.433],[.53,1.436]])
  ring(metal,[[-2.91,.548],[-2.64,.668],[-2.28,.911],[-1.98,.975]])
  ring(carbon,[[-2.92,.551],[-2.57,.47],[-2.53,.094]])
  ring(metal,[[-3.2,.04],[-2.63,.294],[-2.56,.273]])
  ring(chrome,[[2.81,.266],[3.25,.23],[3.42,.02]])
  const q=(x,t,r)=>[x,y+r*cos(t),z+r*sin(t)]
  for(let j=0;j<23;j++){
    const t=2*PI*j/23
    b.skin(0x647583,[[q(3.11,t,.22),q(3.04,t+.28,.22)],[q(3.16,t-.14,.65),q(3.01,t+.079,.65)],
      [q(3.18,t-.35,1.129),q(2.97,t-.123,1.129)]])
  }
  for(let j=0;j<14;j++){
    const t=j*PI*2/14
    b.face(metal,[q(-2.72,t,.24),q(-2.85,t+.21,.52),q(-2.71,t+.43,.52)])
  }
  for(const side of sides){
    const d=z+side*.19
    b.face(metal,[[-2.15,3.5,d],[.54,3.63,d],[1.55,3.16,d],[-1.21,2.87,d]])
  }
}

function gears(b){
  for(const [x,z,r] of [[12.335,0,.445],[-3.31,2.53,.592],[-3.31,-2.53,.592]]){
    const main=!!z
    b.rail(chrome,[x,r,z],[x,main?2.93:2.19,z],main?.227:.167)
    b.rail(metal,[x,r+.51,z],[x-.83,main?2.87:2.25,z*.71],.17)
    b.rail(dark,[x-.64,r,z],[x+.64,r,z],.18)
    for(const s of sides){
      b.rail(cream,[x-.61,main?2.61:1.8,z+s*.32],[x+.67,main?2.61:1.8,z+s*.32],.162)
      for(const d of main?[-.54,.54]:[0])wheel(b,x+d,r,z+s*.247,r,.312)
    }
  }
}
function wheel(b,x,y,z,r,w){
  const ring=(c,rows)=>b.skin(c,rows.map(([q,h])=>arc(16,t=>[x+r*h*cos(t),y+r*h*sin(t),z+w*q])))
  ring(rubber,[[-.5,.48],[-.5,.89],[-.32,1],[.32,1],[.5,.89],[.5,.48]])
  for(const s of sides){
    ring(metal,[[s*.505,.53],[s*.45,.37],[s*.47,0]])
    ring(chrome,[[s*.466,.26],[s*.58,.24],[s*.59,0]])
  }
}

function cabin(b){
  b.add(0x365261,1.2,deck-.05,0,28,.1,4.23)
  b.add(0x344053,1.2,deck+.012,0,28,.02,1.27)
  b.add(cream,.75,6.44,0,27.1,.075,1.82)
  for(let row=0;row<16;row++){
    const x=-11.24+row*1.49
    b.add(metal,x-.712,6.4,0,.028,.015,1.8)
    for(const s of sides){
      b.add(ice,x,6.391,s*.71,1.35,.016,.108)
      b.add(0x507077,x-.14,6.38,s*.83,.27,.021,.086)
    }
  }
  for(const x of [-12.79,15.19]){
    b.add(cream,x,5.14,0,.062,2.28,2.32)
    b.add(navy,x+(x>0?-.04:.04),5.09,0,.038,2.2,.96)
    b.add(cyan,x,6.251,0,.21,.071,.364)
  }
  for(const s of sides){
    // Fit the overhead bins inside the tapered shell at the top
    // outer corner, clear of the painted name and the passenger windows.
    b.add(metal,-.03,6.112,s*1.071,25.44,.316,.384)
    b.add(ice,-.03,6.04,s*.86,25.44,.048,.047)
    b.add(gold,-.03,deck+.029,s*.541,25.76,.013,.036)
    for(let i=0;i<16;i++){
      const x=-11.24+i*1.49
      b.add(cream,x,6.126,s*.888,1.455,.246,.095,0,0,0)
      b.add(metal,x,6.085,s*.827,.182,.03,.02)
      b.add(dark,x,deck+.219,s*1.27,.14,.435,1.09)
      for(const z of [.991,1.572]){
        b.add(0x1c3e5a,x,deck+.437,s*z,.535,.119,.533)
        b.add(i%3?navy:0x345570,x-.22,deck+.78,s*z,.124,.818,.548,0,0,.106)
        b.add(0x99d9cd,x-.239,deck+1.064,s*z,.139,.172,.348,0,0,.106)
      }
      for(const z of [.692,1.289,1.86])b.add(0x3a5161,x,deck+.638,s*z,.485,.058,.067)
    }
  }
}

function service(b){
  for(const [index,v] of trucks.entries()){
    const {x,z,width:w,length:d,height:h}=v,small=index===1
    const cab=x-d/2+(small?.75:.935),cc=small?gold:cream
    b.add(carbon,x,.41,z,d,.386,w)
    b.add(cc,x,.796,z,d,.586,w*.971)
    b.add(windowBlue,cab,h*.576,z,small?1.26:1.64,h*.46,w*.944)
    b.add(cc,cab,small?1.592:2.48,z,small?1.41:1.82,.15,w)
    b.add(amber,cab,small?1.695:2.61,z,.263,.152,.282)
    for(const s of sides){
      const far=z+s*w*.485
      for(const sign of sides){
        wheel(b,x+sign*d*.321,small?.282:.39,far,small?.282:.39,.165)
        b.add(cc,cab+sign*(small?.595:.825),small?1.299:1.711,far,
          .085,small?.522:1.561,.067)
      }
      b.add(ice,x-d*.506,.768,z+s*w*.35,.097,.19,.331)
      b.add(red,x+d*.504,.6,z+s*w*.384,.092,.188,.22)
      b.add(ocean,x,.91,far,d*.97,.111,.039)
    }
    if(!small){
      b.add(cream,x+.975,2.08,z,3.71,2.055,w)
      for(const s of sides){
        const far=z+s*(w*.5+.008)
        b.add(jade,x+.958,1.655,far,3.716,.35,.068)
        b.add(gold,x+.958,1.94,far,3.716,.081,.068)
        for(let i=0;i<8;i++)b.add(0x92a3aa,x-.773+i*.493,2.487,far,.027,1.094,.046)
      }
      // Lift gate and frame on the galley van.
      for(const s of sides)b.add(metal,x+d/2,1.894,z+s*.992,.192,2.427,.139)
      b.add(metal,x+d/2,1.093,z,.249,.135,2.177)
    }
  }
  for(const [k,x] of trailers.entries()){
    const z=8.5
    b.add(metal,x-.9,.357,z,1.59,.091,.095)
    b.add(0x455666,x,.42,z,2.372,.182,1.52)
    for(const s of sides){
      for(const side of sides){
        wheel(b,x+side*.861,.211,z+s*.69,.211,.123)
        b.add(metal,x+side*1.121,.889,z+s*.706,.064,1.036,.064)
      }
      for(const h of [.594,1.09,1.41])b.add(metal,x,h,z+s*.706,2.32,.048,.058)
      b.add(gold,x,.43,z+s*.778,1.533,.086,.049)
    }
    for(let i=0;i<5;i++){
      const at=x-.84+i*.42,y=.56+(i%3)*.067
      b.add([0xb75e3e,0x154265,0x5b345f,0x006c68,0xbc9135][(k+i)%5],at,.49+y/2,z,.376,y,1.27)
      b.add(0x303543,at,.505+y,z,.18,.045,.071)
    }
  }
  // Chocks and retroreflective cones at the working end of the stand.
  for(const [x,z] of [[11.76,.22],[12.92,-.22],[-4.55,2.52],[-2.03,-2.52]])b.add(gold,x,.083,z,.29,.165,.327)
  for(const [x,z] of [[9.31,-7.66],[16.92,-7.66],[-4.3,9.58],[-17.43,9.58]]){
    b.add(rubber,x,.047,z,.412,.096,.394)
    for(const [c,y,r] of [[0xf1641d,.095,.155],[cream,.27,.102],[0xf1641d,.432,.062]])
      b.skin(c,[[y,r],[y+.17,r-.04]].map(([h,w])=>arc(8,t=>[x+cos(t)*w,h,z+sin(t)*w])))
  }
}

function jetway(b){
  const add=(c,x,y,z,...rest)=>b.add(c,x-gate.x,y,z-gate.z,...rest)
  const beam=(c,a,d,r)=>b.rail(c,[a[0]-gate.x,a[1],a[2]-gate.z],[d[0]-gate.x,d[1],d[2]-gate.z],r)
  const steel=0x536472
  add(steel,324.3,3.855,-689.05,19.4,.29,2.9)
  add(cream,324.3,6.64,-689.05,19.4,.22,2.9)
  add(metal,324.3,6.396,-689.05,19.4,.086,2.79)
  add(ice,324.3,6.335,-689.05,19.4,.045,.115)
  add(cream,314.708,5.274,-689.05,.193,2.54,2.86)
  for(const [start,end,z] of [[314.64,321.6,-687.67],[324.4,334,-687.67],[317.2,334,-690.43]]){
    const n=Math.ceil((end-start)/1.37),w=(end-start)/n,side=z<-689?-1:1
    for(let i=0;i<n;i++){
      const x=start+(i+.5)*w
      add(0x286171,x,5.397,z,w,1.628,.102)
      add(0x7ca5ad,x,5.397,z,w*.946,1.38,.108)
      add(steel,x-w/2,5.474,z,.095,2.16,.17)
      if(i%2===0)beam(cream,[x-w/2,4.72,z+side*.098],[x+w/2,6.11,z+side*.098],.087)
    }
    add(cream,(start+end)/2,4.33,z,end-start,.671,.151)
    add(cream,(start+end)/2,6.311,z,end-start,.391,.187)
    add(jade,(start+end)/2,4.52,z,end-start,.193,.188)
  }
  for(const x of [315.3,327,332]){
    add(steel,x,1.855,-689.05,.5,3.71,.5)
    add(gold,x,.256,-689.05,.76,.51,.76)
    for(const s of sides)beam(metal,[x,2.33,-689.05],[x+s*1.26,3.844,-689.05],.2)
  }
  // Pleated weather seal, terminating at the open port side.
  add(steel,316,3.855,-691.03,2.4,.29,1.927)
  for(let n=0;n<9;n++){
    const z=-690.405-n*.18
    add(n%2?carbon:steel,316,6.372,z,2.59,.364,.203)
    for(const s of sides)add(n%2?carbon:steel,316+1.221*s,5.12,z,.129,2.24,.203)
  }
  const {x,foot,top,width}=ramp
  const span=Math.hypot(deck,foot-top),pitch=Math.atan2(deck,foot-top)
  add(0x424f5b,x,deck/2-.082,(foot+top)/2,width,.151,span,pitch)
  for(let j=0;j<33;j++){
    const z=foot+(top-foot)*j/32,y=rampHeight(z)
    add(j%8===0?gold:metal,x,y+.012,z,width-.156,.024,.058,pitch)
    if(j%4===0)for(const s of sides)add(metal,x+s*width/2,(y+1.16)/2,z,.094,y+1.16,.091)
  }
  for(const s of sides){
    const u=x+s*width/2
    for(const y of [.22,.69,1.16])beam(y===1.16?gold:steel,[u,y,foot],[u,deck+y,top],.079)
    b.face(steel,[[u-gate.x,0,foot-gate.z],[u-gate.x,deck,top-gate.z],[u-gate.x,0,top-gate.z]])
    beam(cyan,[u,.095,foot],[u,deck+.095,top],.041)
  }
}

// Bake contact shadows into the apron pavement's existing street batch.
// No depth-sorted transparency over wet paint or extra material pass.
function apronShadow({xyz,rgb,index,groundUV}){
  const left=-23,top=-17,cols=111,rows=63
  const shades=new Float32Array(cols*rows).fill(1)
  function shade(x,z,w,d,a){
    for(let j=Math.max(0,Math.floor(2*(z-d-top)));j<rows&&j<2*(z+d-top);j++){
      const dz=(top+j*.5-z)/d
      for(let i=Math.max(0,Math.floor(2*(x-w-left)));i<cols&&i<2*(x+w-left);i++){
        const dx=(left+i*.5-x)/w
        const t=Math.max(0,1-dx*dx-dz*dz)
        shades[i+j*cols]*=1-a*t*t*(3-2*t)
      }
    }
  }
  shade(.46,.3,23,3.52,.39)
  shade(12.3,0,1.35,1,.68)
  for(const s of sides){
    shade(-3.35,s*2.54,1.78,1.12,.61)
    shade(1,s*7,4.84,2,.42)
    for(const [u,back,nose] of wing.slice(1,5))shade((back+nose)/2,u*s,(nose-back)/2+1.67,4.55,.22)
    shade(-18,s*3.72,3.64,3.5,.26)
  }
  for(const v of trucks)shade(v.x,v.z,v.length/2+.77,v.width/2+.43,.6)
  for(const x of trailers)shade(x,8.5,1.68,1.06,.47)
  shade(22,4.44,12.63,2.84,.29)
  const tint=new T.Color(0x777d81)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const n=xyz.length/3,c=shades[i+j*cols]
    const x=gate.x+left+i*.5,z=gate.z+top+j*.5
    xyz.push(x,0,z)
    groundUV.push(x/10,z/10)
    rgb.push(tint.r*c,tint.g*c,tint.b*c)
    if(j&&i)index.push(n-cols-1,n-1,n,n-cols-1,n,n-cols)
  }
}

// Keep the one immutable flight display for the lifetime of this tab.
// Split its loft, engines, seating and ground service across the lobby's
// frame budget. Crossing a sector boundary never rebuilds the cabin.
let shell
export function* prepareAirliner(){
  if(!shell){
    const b=parts()
    tube(b); yield
    foils(b); yield
    for(const s of sides){fan(b,s);yield}
    gears(b);cabin(b);yield
    service(b);yield
    jetway(b);yield
    if(!shell){
      shell=b.finishMesh()
      shell.computeBoundingSphere()
      shell.userData.permanentGate=true
    }
  }
  const preview=new T.Group()
  preview.add(new T.Mesh(shell,finish(0xf5f7ff)))
  yield preview
}
export function drawAirliner(group,light,quad,sign,street){
  const {x,z}=gate
  if(!shell)for(const _ of prepareAirliner()){ /* standalone sector viewer */ }
  const aircraft=new T.Mesh(shell,finish(0xf5f7ff))
  aircraft.name='airliner-A8'
  aircraft.position.set(x,0,z)
  group.add(aircraft)
  apronShadow(street)
  for(const s of sides){
    light(x-11,6.927,z+17.585*s,.64,.089,.098,s<0?0xff2840:0x54ffaa)
    light(x+1.69,.041,z+8.94*s,.16,.07,.32,0xffcf43)
    quad(x-1,z+9.82*s,36,.11,.009,0xe3a830)
    for(let j=0;j<18;j++)quad(x-19.6+j*2,z+9.38*s,1.17,.087,.008,0xffecb6)
  }
  quad(x+1.1,z,46,.132,.006,0xf3b946)
  quad(x+12.3,z,.148,4.7,.009,0xf3b946)
  sign(ramp.x,6.993,ramp.top+.142,3.69,.81,gate.label,1)
}
