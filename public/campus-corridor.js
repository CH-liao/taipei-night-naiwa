import {bridgeLanding,campusCrossings} from './campus-crossings.js'

// Keep the diagonal branch out of the orthogonal traffic graph. Its two
// junctions are already connected through Zhoushan and Keelung roads.
export function installCorridor({build,feature,schools}){
  for(const crossing of [campusCrossings.north,campusCrossings.south])
    feature('bridgeLanding',crossing.x,crossing.z,{north:crossing===campusCrossings.north})
  for(const [l,r] of [[-87,0],[0,88],[104,182],[182,280]])for(const [a,b] of [[441,501.5],[530.5,557],[571,615]]){
    feature('campusGreen',(l+r)/2,(a+b)/2,{w:r-l,d:b-a})
  }
  const sign=build(-62,583,4,.2,1.17,2.21,0x2c5644)
  build(-63.7,583,.13,.14,2.21)
  feature('gongguan',-66,594,{b:sign,label:schools.avenue})
  for(const x of [128,165,194,226,258])feature('crop',x,581,{w:x===128?31:26})
  for(const x of [136,166,193,223,252])feature('crop',x,606,{w:x===136?28:24})
  for(const x of [129,162,195]){
    const b=build(x,598,28,8,3.5,0,0x647c6b)
    b.hidden=true
    feature('glasshouse',x,598,{b,label:schools.farm})
  }
  feature('athletics',-48,387)
  for(const end of [-1,1])for(const s of [-1,1]){
    const z=387+end*19.2
    build(-48+s*4.47*.6,z,.12,.12,2.46,0,0xf7f4de)
    if(s>0)build(-48,z,9.06*.6,.12,.12,2.46,0xf7f4de)
  }
}

const sides=[-1,1]
// Three sprint lanes fit each side of the existing pitch. Orient both
// numbers and direction paint toward the finish on the opposite straight.
function sprintLanes(x,z,s,quad,tri){
  const chalk=0xfff3db
  const paint=(u,v,a,b,c=chalk,y=.026)=>quad(x+s*u,z+s*(25+v),a,b,y,c)
  // Recessed drains, end aprons and a contrasting short run-out.
  for(const edge of sides){
    paint(0,edge*2.81,67.4,.43,0xb8a68e,-.003)
    paint(0,edge*2.62,67.4,.114,0x383e3f,.01)
    paint(edge*32.785,0,1.57,5.1,0x804537,.002)
    paint(edge*33.625,0,.11,5.46,0x393e3b,.01)
    for(let j=-4;j<=4;j++)paint(edge*33.625,j*.58,.084,.284,0x8d8e81,.016)
  }
  for(let i=0;i<4;i++)paint(0,(i-1.5)*1.7,64,.082,chalk,.017)
  paint(-30,0,.148,5.1)
  paint(30,0,.182,5.1)
  for(let lane=1;lane<=3;lane++){
    const v=(lane-2)*1.7
    paint(0,v,64,1.7,lane===2?0xb0533d:0xa24736,.002)
    // Painted digits are geometry on the paving pass. No glyph texture
    // or separate draw is needed at either quality or viewing distance.
    if(lane===1){
      paint(-31,v,1.31,.135)
      paint(-30.48,v-.152,.13,.266)
      paint(-31.62,v,.13,.672)
    }else{
      for(const p of [-.607,0,.607])paint(-31+p,v,.124,.862)
      paint(-30.697,v+.377,.49,.119)
      paint(-31.303,v+(lane===2?-.377:.377),.49,.119)
    }
    for(let j=0;j<6;j++)paint(30.28+j%2*.28,v+(j-2.5)*.28,.28,.28)
    for(const k of [-20,-10,0,10,20])paint(k,v+.584,.106,.4,0xffc972)
    const at=(u,d)=>[x+s*u,.027,z+s*(25+v+d)]
    tri(at(-28.43,-.349),at(-28.43,.349),at(-27.68,0),chalk)
  }
}
export function drawCorridor({part,x,z,w,d,b,label,north},{box,tri,quad,light,panel,detail,bays,round}){
  if(part==='bridgeLanding')return bridgeLanding(quad,north)
  if(part==='campusGreen'){
    const count=Math.ceil(d/6)
    for(let j=0;j<count;j++)quad(x,z+d*((j+.5)/count-.5),w,d/count,-.034,j%3?0x5a7947:0x607f4b)
    if(z<500){
      quad(x,471,w,3.4,-.017,0xa99881)
      if(x<180)quad(x,498,w,6.97,-.017,0xa49580)
      if(x===44)for(const k of [26,47,66])quad(k,482,2.63,38,-.014,0xc2b699)
    }else if(z<560){
      quad(x,533,w,4.84,-.017,0xb9a788)
      if(x===44)quad(30,540,9,4,-.014,0xb9a788)
    }else if(x>100){
      quad(x,591.9,w,2.35,-.016,0x97836a)
    }
  }
  if(part==='gongguan'){
    panel(b.x,2.8,b.z+.108,3.96,1.1,label,0,'green')
    panel(b.x,2.8,b.z-.108,3.96,1.1,label,Math.PI,'green')
    const strip=(l,r,start,end,y,color)=>{
      const p=(u,t)=>[x+t+u*.707107,y,z+t-u*.707107]
      const a=p(l,start),c=p(r,end)
      tri(a,p(l,end),c,color);tri(a,c,p(r,start),color)
    }
    strip(-6,6,-28,28,.03,0x45494a)
    for(const s of sides){
      strip(s*5.4-.07,s*5.4+.07,-19,19,.06,0xe2dcca)
      strip(s*.18-.064,s*.18+.064,-19,19,.06,0xe5b558)
      strip(s*7.3-1.29,s*7.3+1.29,-17,17,.038,0x9f9484)
      for(let i=-17;i<=17;i+=2)strip(s*7.3-1.27,s*7.3+1.27,i,i+.032,.046,0x716556)
    }
  }
  if(part==='crop'){
    const d=z<590?13:10
    quad(x,z,w,d,.002,0x77553c)
    for(let i=-4;i<=4;i++){
      const v=z+d*i/9
      quad(x,v,w-.5,d/13,.014,0x4b3e2c)
      for(let j=0;j<6;j++){
        const u=x+w*((j+.5)/6-.5)
        const n=Math.round(u+v*3)
        const h=.21+.081*Math.cos(n)
        detail(u,h/2,v,w/6-.14,h,d/18,n%4?0x547638:0x829845)
        detail(u,h+.01,v,w/6-.29,.07,d/28,n%3?0x77963f:0x90a34e)
      }
    }
  }
  if(part==='glasshouse'){
    box(x,1.2,z,27.99,2.4,7.99,0x597569)
    for(const s of sides){
      for(let i=-3;i<=3;i++)bays.panel(45,x+4*i,1.5,z+3.98*s,s,0,3.98,1.8,0xb9d3b9)
      for(let i=-7;i<=7;i++)box(x+i*1.99,1.28,z+3.96*s,.067,2.56,.08,0xd9d9bd)
      for(let i=0;i<6;i++){
        const h=3.49-i*.16
        box(x,(h+2.4)/2,z+s*(i+.5)*.665,28,h-2.4,.665,i%2?0xa5b9a7:0x96b2a2)
      }
      light(x,2.34,z+s*4,27.9,.059,.035,0xf1dfb5)
      panel(x,2.03,z+s*4.02,5.4,.96,label,s<0?Math.PI:0,'green')
    }
  }
  if(part==='athletics'){
    // Rotate the sprint markings and goals as a unit. Complete each
    // straight with three concentric terracotta lanes and four white lines.
    quad(x,z,41,76,-.018,0x547841)
    for(const s of sides)for(let i=0;i<48;i++){
      const p=(j,r)=>[x+s*r*Math.cos(j*Math.PI/48),.008,z+s*(20.04+r*Math.sin(j*Math.PI/48))]
      function stripe(r,n,y,c){
        const [a,b,k,l]=[p(i,r),p(i,r+n),p(i+1,r+n),p(i+1,r)]
        for(const q of [a,b,k,l])q[1]=y
        tri(a,k,b,c);tri(a,l,k,c)
      }
      for(let j=0;j<3;j++)stripe(13.47+j*1.02,1.02,.008,j===1?0xb0533d:0xa24736)
      for(let j=0;j<=3;j++)stripe(13.44+j*1.02,.065,.019,0xfff3db)
    }
    pitch(x,z,{
      quad:(u,v,w,d,y,c)=>quad(x-(v-z)*.6,z+(u-x)*.6,d*.6,w*.6,y,c),
      box:(u,y,v,w,h,d,c)=>box(x-(v-z)*.6,y,z+(u-x)*.6,d*.6,h,w*.6,c),
      tri:(a,b,k,c)=>tri(...[a,b,k].map(([u,y,v])=>[x-(v-z)*.6,y,z+(u-x)*.6]),c)
    })
  }
}

function pitch(x,z,{quad,box,tri}){
    for(let i=-5;i<=5;i++)quad(x+64*i/11,z,64/11,38,.001,i%2?0x638749:0x597d45)
    quad(x,z,.135,38,.014,0xe7dbbc)
    quad(x,z,.28,.28,.022,0xfff4da)
    for(const s of sides){
      quad(x+31.95*s,z,.095,38,.015,0xfaf0d2)
      quad(x,z+19*s,64,.095,.015,0xfaf0d2)
      quad(x+s*26,z,.105,24,.015,0xfaf0d2)
      for(const t of sides)quad(x+s*29,z+t*12,6,.112,.015,0xfaf0d2)
      sprintLanes(x,z,s,quad,tri)
      // Mark the goal mouth and keeper's box without filling the aperture
      // with an opaque net. The original posts and crossbar remain solid.
      quad(x+s*29.56,z,.122,12.7,.022,0xfff4da)
      quad(x+s*24,z,.28,.28,.021,0xfff4da)
      for(const k of sides){
        quad(x+s*30.78,z+6.35*k,2.44,.124,.022,0xfff4da)
        const u=x+s*32,v=z+k*4.47,paint=s===1?0x178c88:0xcf503a
        for(const y of [.194,.46,2.23])box(u,y,v,.135,.137,.135,paint)
        box(u,2.52,v-k*.277,.135,.135,.438,paint)
        quad(u,v,.39,.39,.024,0xd9d7bd)
      }
    }
    for(let i=0;i<40;i++){
      const a=i*Math.PI/20
      const p=(j,r)=>[x+r*Math.sin(j),.023,z+r*Math.cos(j)]
      const b=a+Math.PI/20
      tri(p(a,6),p(a,6.13),p(b,6.13),0xffedcf)
      tri(p(a,6),p(b,6.13),p(b,6),0xffedcf)
    }
}
