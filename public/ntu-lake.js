// NTU Visitor Center, 醉月湖: one large and two small ponds, the
// island pavilion, arched crossing and the old southern irrigation channel.
// Compress their shorelines into the existing city block, keeping its roads.
const {PI,cos,sin,abs,hypot,atan2,min,max,floor}=Math
const turn=2*PI,sides=[-1,1]
export const lake={x:50,z:399,x0:12,x1:84,z0:352,z1:422,water:-.13,bridgeStart:403,bridgeEnd:418,width:4.8}
const {x:cx,z:cz,water,bridgeStart,bridgeEnd}=lake
const cut=Math.SQRT2-1
const level=.18,wood=0x965e41,red=0x96392e,slate=0x34454a,stone=0xbcb29e,lamp=0xffc47b
// The sector crossing splits a timber arch into sixteen straight spans.
// Sample the exact same facets for feet, wheels and handrail positions.
const arch=Array.from({length:17},(_,i)=>level*(1-i/16)+.81*sin(PI*i/16))
export function moonHeight(z){
  if(z>=bridgeEnd)return 0
  const t=max(0,(z-bridgeStart)*16/(bridgeEnd-bridgeStart)),i=min(15,floor(t))
  return arch[i]+(arch[i+1]-arch[i])*(t-i)
}

// Each spoke carries a section of the bank, the submerged shelf, the bed
// and (on the main pond) the island. The four additional rays land exactly
// on the corners of the terrain cut. No hidden rectangular water sheets.
const basins=[]
const columns=Math.ceil((lake.x1-lake.x0)/4),rows=Math.ceil((lake.z1-lake.z0)/4)
const bins=Array.from({length:columns*rows},()=>[])
const bin=(x,z)=>min(columns-1,max(0,floor((x-lake.x0)/4)))+columns*min(rows-1,max(0,floor((z-lake.z0)/4)))
function bed(a,b,c){
  if(!a[1]&&!b[1]&&!c[1])return
  const u=b[0]-a[0],v=b[2]-a[2],s=c[0]-a[0],t=c[2]-a[2],det=u*t-v*s
  if(abs(det)<1e-8)return
  const face={a,b,c,u,v,s,t,det}
  const start=bin(min(a[0],b[0],c[0]),min(a[2],b[2],c[2]))
  const end=bin(max(a[0],b[0],c[0]),max(a[2],b[2],c[2]))
  for(let row=floor(start/columns);row<=floor(end/columns);row++){
    for(let i=start%columns;i<=end%columns;i++)bins[row*columns+i].push(face)
  }
}
function basin(name,x,z,rx,north,south,x0,z0,x1,z1,steps){
  const main=name==='main',canal=name==='canal'
  const azimuths=Array.from({length:steps},(_,i)=>turn*i/steps)
  for(const u of [x0,x1])for(const v of [z0,z1]){
    const a=atan2((v-z)/(v<z?north:south),(u-x)/rx)
    azimuths.push(a<0?a+turn:a)
  }
  const spokes=azimuths.sort((a,b)=>a-b).map(a=>{
    const u=rx*cos(a),v=(sin(a)<0?north:south)*sin(a)
    const boundary=min(((u>=0?x1:x0)-x)/u,abs(v)<1e-10?Infinity:((v>0?z1:z0)-z)/v)
    const shape=canal?1:.94+.055*sin(3*a+x)+.046*cos(5*a+z)+.028*sin(8*a)
    const station=(r,h,bend=0)=>[x+u*r,h,z+v*r+(canal?.51*bend*sin(u*r*.104):0)]
    const shore=(r,h)=>station(r*shape,h,1)
    const row=[]
    if(main){
      const rim=1/hypot(u/6.24,v/5.44)*(1+.038*cos(5*a))
      row.push(station(0,0),station(rim,0),station(rim*1.082,water),station(rim*1.24,-.79))
    }else row.push(station(0,canal?-.44:-.76))
    row.push(shore(.8,canal?-.32:-.76),shore(.935,canal?-.21:-.41),shore(1,water),
      shore(1.049,0),shore(1.088,0),station(boundary,0))
    return row
  })
  const colors=main?[0x829359,0x95856a,0x4c8474]:[]
  colors.push(0x235e60,0x316d65,0x498273,0x96846a,0x718451,0x687e4f)
  // Share vertices between faces and meet the surrounding terrain at
  // its exact render elevation to avoid a hairline gap at oblique angles.
  const faces=[],points=new Map()
  function point(p){
    if(!points.has(p)){
      const [x,h,z]=p,edge=x<lake.x0+.001||x>lake.x1-.001||z<lake.z0+.001||z>lake.z1-.001
      points.set(p,[x,h<0?water:edge?-.054:-.018,z])
    }
    return points.get(p)
  }
  function add(a,b,c,color){
    if(a[0]===b[0]&&a[2]===b[2])return
    bed(a,b,c)
    faces.push([point(a),point(b),point(c),color])
  }
  for(let i=0;i<spokes.length;i++){
    const a=spokes[i],b=spokes[(i+1)%spokes.length]
    for(let j=0;j<a.length-1;j++){
      add(a[j],b[j],a[j+1],colors[j])
      add(b[j],b[j+1],a[j+1],colors[j])
    }
  }
  basins.push({name,x,z,faces,spokes})
}
basin('west',31,367,12.1,9.45,8,12,352,47,378,32)
basin('east',63,367,13.8,9.2,8.1,47,352,84,378,36)
basin('main',cx,cz,27.4,17.6,10.73,12,378,84,412,72)
basin('canal',48,414.82,29,1.42,1.42,12,412,84,422,60)

function bottom(x,z){
  for(const {a,b,c,u,v,s,t,det} of bins[bin(x,z)]){
    const dx=x-a[0],dz=z-a[2],p=(dx*t-dz*s)/det,q=(dz*u-dx*v)/det
    if(p>=-1e-7&&q>=-1e-7&&p+q<=1.0000001)return a[1]+p*(b[1]-a[1])+q*(c[1]-a[1])
  }
  return 0
}
export function lakeSurface(x,z){
  if(x<lake.x0||x>lake.x1||z<lake.z0||z>lake.z1)return
  const u=abs(x-cx),v=abs(z-cz)
  if(u<=lake.width/2&&z>=bridgeStart&&z<=bridgeEnd)return moonHeight(z)
  if(max(u,v)<=4&&u+v<=4*Math.SQRT2)return level
  return bottom(x,z)
}

function octagon(r){
  return [[-cut,1],[cut,1],[1,cut],[1,-cut],[cut,-1],[-cut,-1],[-1,-cut],[-1,cut]]
    .map(([u,v])=>[cx+u*r,cz+v*r])
}
const roof=[[4.71,3.76],[4.71,4.04],[3.84,4.35],[2.91,4.75],[2.16,5.1],
  [2.16,5.52],[2.73,5.64],[1.98,5.95],[1.26,6.3],[.52,6.77],[.16,7.19]]
const trees=[[16,361],[27,355],[40,357],[47,369],[57,355],[77,358],[80,369],
  [17,375],[35,376],[53,375],[76,378],[22,385],[32,384],[66,382],[78,390],
  [17,396],[19,404],[24,409],[34,410.5],[69,409],[79,405],[15,417],[80,417]]
const benches=[[22,377],[62,377],[34,381],[72,384],[26,411],[66,411]]
export function installLake({build,feature,crossing,brick,cream}){
  function fixed(x,z,w,d,h,y,tint,style){
    const b=build(x,z,w,d,h,y,tint,style)
    b.hidden=true
    return b
  }
  function tier(r,y,h,tint,style){
    const b=fixed(cx,cz,2*r,2*r,h,y,tint,style)
    b.rim=octagon(r)
    b.cuts=b.rim.map(([x,z],i)=>{
      const [u,v]=b.rim[(i+1)%8],d=hypot(u-x,v-z),nx=(z-v)/d,nz=(u-x)/d
      return {nx,nz,k:x*nx+z*nz}
    })
    return b
  }
  crossing(cx,bridgeStart,bridgeEnd,lake.width,moonHeight,.32,true)
  const b=tier(4,0,level,stone,'step')
  const posts=octagon(3.18).map(([x,z])=>fixed(x,z,.34,.34,roof[0][1]-level,level,brick))
  const crown=roof.slice(1).map(([r,y],i)=>tier((roof[i][0]+r)/2,roof[i][1],y-roof[i][1],slate))
  feature('lake',cx,cz,{b,posts,crown})
  for(const [i,basin] of basins.entries()){
    // Yield between stretches of shoreline in the existing sector budget.
    for(let offset=0;offset<basin.faces.length;offset+=224){
      feature('lakeBank',basin.x,basin.z,{i,offset})
    }
  }
  for(const [i,[x,z]] of trees.entries()){
    const h=3.15+.44*cos(x+z),b=fixed(x,z,.42,.42,h,0,wood)
    feature('lakeTree',x,z,{b,i})
  }
  for(const [x,z] of benches)feature('lakeBench',x,z,{b:fixed(x,z,2.9,.7,.91,0,cream)})
}


// A timber or stone member spanning two world points.
function beam({trackBox},a,b,w,h,c){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
  trackBox((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,w,h,hypot(dx,dy,dz),c,
    -atan2(dy,hypot(dx,dz)),atan2(dx,dz))
}
function pavilion({posts},kit){
  const {tri,round,box,light,panel}=kit
  const ring=(r,y)=>octagon(r).map(([x,z])=>[x,y,z])
  function strip(a,b,c){
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      tri(a[i],a[j],b[j],c)
      tri(a[i],b[j],b[i],c)
    }
  }
  const base=ring(4,level),ceiling=ring(roof[0][0],roof[0][1])
  strip(ring(4,-.015),base,0x807766)
  strip(base,ring(3.79,level),0x544d42)
  strip(ring(3.79,level),ring(3.71,level),stone)
  strip(ring(3.71,level),ring(1.62,level),0xaa987a)
  strip(ring(1.62,level),ring(1.48,level),0x745545)
  const inlay=ring(1.48,level)
  for(let i=0;i<8;i++){
    const j=(i+1)%8,{x,z}=posts[i]
    tri(inlay[i],inlay[j],[cx,level,cz],i%2?0xbeac90:stone)
    tri(ceiling[j],ceiling[i],[cx,3.76,cz],0x573529)
    round(x,1.97,z,.34,3.58,.34,red)
    for(const [y,r,h,c] of [[.34,.52,.32,stone],[.56,.42,.12,slate],[3.24,.42,.12,lamp],[3.51,.56,.4,wood]]){
      round(x,y,z,r,h,r,c)
    }
    const end=posts[j]
    beam(kit,[x,3.56,z],[end.x,3.56,end.z],.29,.38,0x61342b)
    beam(kit,[x,3.34,z],[end.x,3.34,end.z],.19,.063,lamp)
    // Knee braces and lanterns suspended under the roof corners.
    for(const p of [posts[(i+7)%8],end]){
      beam(kit,[x,2.85,z],[x+(p.x-x)*.29,3.38,z+(p.z-z)*.29],.113,.13,red)
    }
    const u=cx+(x-cx)*1.28,v=cz+(z-cz)*1.28
    box(u,3.48,v,.042,.56,.042,slate)
    round(u,3.02,v,.35,.54,.35,0xc55231)
    light(u,3.03,v,.299,.397,.299,lamp)
    for(const k of sides)round(u,3.02+k*.27,v,.25,.08,.25,0x5b392d)
  }
  // Two tiled tiers, swept hip ridges, exposed end grain and a finial.
  for(let j=1;j<roof.length;j++){
    const a=ring(...roof[j-1]),b=ring(...roof[j])
    strip(a,b,[0x75452e,0x245951,0x2a655c,0x346a5e,0x91392f,0x654432,0x25584b,0x315f51,0x386156,0x896131][j-1])
    for(let i=0;i<8;i++){
      const k=(i+1)%8
      beam(kit,a[i],b[i],.139,.131,j===1?wood:slate)
      if(j===1||j===6){
        beam(kit,b[i],b[k],.146,.12,0x273b3e)
        beam(kit,a[i],a[k],.096,.081,0xc89b5c)
        const [x,y,z]=b[i]
        beam(kit,[x,y,z],[x+.38*(x-cx)/roof[j][0],y+.29,z+.38*(z-cz)/roof[j][0]],.13,.11,slate)
      }
    }
  }
  round(cx,7.21,cz,.367,.277,.367,0xb99054)
  for(const s of sides){
    box(cx,3.48,cz+s*3.38,2.35,.59,.11,0x412a21)
    panel(cx,3.48,cz+s*3.448,2.24,.489,'醉月湖',s===1?0:PI,'red')
  }
}
function timber({x,z,a,b,d,w,thickness},kit){
  const {box,round,light,incline}=kit
  const pitch=-atan2(b-a,d),length=hypot(b-a,d),rise=b-a
  incline(x,(a+b-thickness)/2,z,w,thickness*cos(pitch),length,0x573a2c,pitch)
  for(let i=0;i<4;i++){
    const t=(i+.5)/4
    incline(x,a+rise*t-.028,z+(t-.5)*d,w-.07,.069,length/4-.011,i%2?0x9d724e:0xaf855e,pitch)
  }
  for(const k of sides){
    const u=x+k*(w/2-.09),v=z-d/2
    for(const [h,r,c] of [[.16,.132,wood],[.49,.061,red],[.74,.061,red],[1.022,.116,red]]){
      incline(u,(a+b)/2+h,z,r,r*cos(pitch),length,c,pitch)
    }
    box(u,a+.55,v,.158,1.1,.158,red)
    round(u,a+1.119,v,.201,.089,.201,slate)
    for(let j=1;j<4;j++)box(u,a+rise*j/4+.563,v+d*j/4,.05,.77,.05,wood)
    if(z>bridgeEnd-1)box(u,b+.544,z+d/2,.174,1.088,.174,red)
    if(Math.round((v-bridgeStart)/d)%3===0)light(u-.088*k,a+.82,v,.074,.143,.127,lamp)
  }
}


// Closed, uneven foliage lobes. The upper whorl turns between the lower
// branches and leans with the growing tip. All faces share the sector
// surface, so a grove adds no material, per-tree mesh or draw call.
function foliage(tri,x,y,z,w,h,d,phase){
  const low=[x,y-h*.76,z],high=[x+.27*w*sin(phase),y+h,z+.23*d*cos(phase)]
  const skirt=[],top=[]
  for(let i=0;i<7;i++){
    const a=phase+i*turn/7,k=sin(phase*5+i*7.3),r=1+.16*k+.08*cos(9*a)
    skirt.push([x+w*r*sin(a),y-h*(.21+.28*cos(4.3*a)),z+d*r*cos(a)])
    top.push([x+w*(.76-.19*k)*sin(a+.38),y+h*(.51+.21*sin(3.4*a)),z+d*(.78+.11*k)*cos(a+.38)])
  }
  for(let i=0;i<7;i++){
    const j=(i+1)%7
    tri(skirt[j],skirt[i],low,i%2?0x304d33:0x365b39)
    tri(skirt[i],skirt[j],top[i],i%3?0x45683b:0x537443)
    tri(top[i],skirt[j],top[j],i%2?0x50783f:0x608646)
    tri(top[i],top[j],high,sin(i+phase)>.33?0x82a14f:0x6d9347)
  }
}

// The tip of a willow bough turns downward under its own weight.
// A tapered, folded shoot carries individual narrow leaves on both sides.
function willowShoot(tri,x,y,z,a,length,phase){
  const u=sin(a),v=cos(a),bend=.24*sin(phase)
  const shoot=t=>{
    const r=.42*t*(2-t),s=t*bend+.06*sin(phase+6*t)
    return [x+r*u+s*v,y-length*t,z+r*v-s*u]
  }
  const tip=shoot(1),middle=shoot(.39),start=shoot(0)
  const ring=(p,r)=>[-1,0,1].map(k=>[
    p[0]+r*sin(a+k*turn/3),p[1],p[2]+r*cos(a+k*turn/3)])
  const head=ring(start,.107),fold=ring(middle,.078)
  for(let i=0;i<3;i++){
    const j=(i+1)%3
    tri(head[i],fold[i],head[j],0x557b3f)
    tri(head[j],fold[i],fold[j],0x638d46)
    tri(fold[i],tip,fold[j],0x72974c)
  }
  for(let i=0;i<5;i++){
    const t=.11+i*.164,k=i%2?1:-1
    // Attach each blade to the rendered segment, including at the bend.
    const a=t<.39?start:middle,b=t<.39?middle:tip,f=t<.39?t/.39:(t-.39)/.61
    const px=a[0]+(b[0]-a[0])*f,py=y-length*t,pz=a[2]+(b[2]-a[2])*f
    const span=k*(.154+.068*sin(phase+i)),fall=length*(.198+.032*cos(i+phase))
    const p=[px,py,pz],q=[px+v*span,py-fall*.33,pz-u*span]
    const r=[px+.086*u+.78*span*v,py-fall,pz+.086*v-.78*span*u]
    tri(p,q,r,k>0?0x88a853:0x688b40)
    tri(r,q,p,0x567938)
  }
}
function willow({x,z,i,b},kit){
  const {round,tri}=kit
  round(x,b.h/2,z,b.w,b.h,b.d,0x5e5040)
  round(x,.22,z,.587,.44,.574,0x645242)
  round(x,-.009,z,1.68,.012,1.38,0x424935)
  const phase=x*.57+z*.43,lean=sin(phase)*.43
  foliage(tri,x+lean,b.h+1.32,z-.19,1.73,1.24,1.49,phase)
  for(let j=0;j<6;j++){
    const a=j*turn/6+phase+.13*sin(j*9),s=sin(a),c=cos(a)
    const r=1.53+.37*cos(j+phase),h=b.h+.91+.51*sin(phase+4*j)
    const u=x+r*s+lean*.33,v=z+r*c
    const fork=[x+.71*s,b.h+.045,z+.71*c]
    beam(kit,[x,b.h*.68,z],fork,.171,.15,0x584430)
    beam(kit,fork,[u,h,v],.108,.112,0x71543b)
    foliage(tri,u,h,v,1.29+.18*s,.97+.17*c,1.22-.21*s,a)
    const spread=(i+j)%3===0?1.5:1
    for(let k=-spread;k<=spread;k++){
      const q=a+.92*k/spread,t=q*13+i
      const len=min(h-1.26,(i%3===0?1.33:1.91)+.61*sin(t)+.23*cos(t*8))
      willowShoot(tri,u+.71*sin(q),h+.07,v+.71*cos(q),q,len,t)
    }
  }
}
function bank({i,offset},kit){
  const {faces,name,spokes}=basins[i],{arc,round,tri,quad,detail}=kit
  for(let j=offset;j<min(offset+224,faces.length);j++)tri(...faces[j])
  if(offset)return
  const canal=name==='canal'
  for(let j=0;j<spokes.length;j+=2){
    const line=spokes[j],[x,y,z]=line.at(-4)
    if(abs(x-cx)<3&&z>=403)continue
    const next=spokes[(j+1)%spokes.length].at(-4)
    const angle=atan2(z-next[2],next[0]-x)
    const c=cos(angle),s=sin(angle),r=.318+.106*cos(j*5)
    arc(x,y+.058,z,r*1.82,r*.61,r,j%3?0x756e5c:0x8a826d,angle)
    if(j%6===0){
      const [u,,v]=line.at(-5)
      // Cluster floating leaves on the shallow water side of the bank.
      if(!canal)for(let k=1;k<=3;k++){
        const a=u+.53*k*c-.19*s,b=v-.53*k*s-.19*c
        if(lakeSurface(a,b)<water-.06){
          round(a,water+.014+.001*k,b,.33,.014,.28,k%2?0x72914d:0x4e834f)
          detail(a,water+.031,b,.022,.012,.21,0xa9bb74)
        }
      }
      round(u,water+.017,v,.35,.018,.36,0x699446)
      round(u-.31,water+.019,v+.22,.282,.017,.279,0x597835)
      detail(u-.09,water+.085,v+.12,.096,.127,.162,0xf7cbb2)
    }else for(let k=-2;k<=2;k++){
      const h=.26+.52*abs(sin(j+k*7)),a=x+.134*k*c,b=z-.134*k*s
      detail(a,y+h/2,b,.064,h,.08,k%2?0x677e3e:0x4e692e)
      if(k===1)detail(a,y+h,b,.078,.166,.081,0xab8756)
    }
    if(!canal&&j%4===0){
      const [u,,v]=line.at(-6)
      for(let k=0;k<3;k++)quad(u+k*.22,v+k*.167,1.17-k*.29,.031,water+.017,0x749e8d)
    }
  }
  if(name==='main'){
    // The north promenade threads the two smaller ponds and the main
    // one. The south boardwalk meets the bridge at the actual abutment.
    quad(48,378.41,72,2.62,-.009,0xa7987c)
    quad(48,420,72,4,-.009,0x946a49)
    for(let j=0;j<16;j++)quad(48,418.095+j*.249,72,.219,-.002,j%3?0xad855f:0x9a7254)
    for(const s of sides){
      quad(48,378.41+s*1.208,72,.161,-.002,0x75674e)
      quad(48,420+s*1.87,72,.11,.002,0x614538)
    }
    for(let j=0;j<24;j++)quad(13.5+j*3,378.41,.043,2.19,-.003,0x807763)
    for(let j=0;j<12;j++){
      const x=15+j*6
      if(abs(x-cx)<3)continue
      quad(x,418.27,1.37,.105,.003,0xe2b773)
    }
  }
}
function bench({x,z},kit){
  const {box,detail,quad}=kit
  quad(x,z,3.07,.96,-.006,0x414838)
  for(const k of sides){
    box(x+k*1.115,.222,z,.13,.444,.67,slate)
    box(x+k*1.115,.66,z-.29,.084,.49,.116,slate)
    detail(x+k*1.115,.671,z,.137,.067,.66,slate)
  }
  for(let j=0;j<4;j++)box(x,.456,z-.234+j*.156,2.89,.086,.143,wood)
  for(let j=0;j<2;j++)box(x,.659+j*.16,z-.25,2.89,.139,.119,wood)
}
export function drawLake(o,kit){
  switch(o.part){
    case 'lake':pavilion(o,kit);break
    case 'lakeBank':bank(o,kit);break
    case 'lakeTree':willow(o,kit);break
    case 'lakeBench':bench(o,kit);break
    case 'crossing':
      if(!o.wood||o.x!==cx)return false
      timber(o,kit)
      break
    default:return false
  }
  return true
}

// The atlas and the heading-up radar use the same shoreline vertices as
// the sloping bed. The caller has already set the world transform.
const pavilionPlan=octagon(4)
export function lakeMap(c){
  const saved=c.fillStyle
  function outline(lines,index,fill){
    c.fillStyle=fill
    c.beginPath()
    for(let i=0;i<lines.length;i++){
      const p=index==null?lines[i]:lines[i].at(index)
      const x=p[0],z=p[p.length-1]
      if(i)c.lineTo(x,z)
      else c.moveTo(x,z)
    }
    c.fill()
  }
  for(const basin of basins){
    outline(basin.spokes,-4,'#246588')
    if(basin.name==='main')outline(basin.spokes,2,'#4a8058')
  }
  outline(pavilionPlan,null,'#bc8754')
  c.fillStyle='#c89b65'
  c.fillRect(cx-lake.width/2,bridgeStart,lake.width,bridgeEnd-bridgeStart)
  c.fillStyle=saved
}
