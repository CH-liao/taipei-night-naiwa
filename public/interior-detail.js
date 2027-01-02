// Keep the existing cover, stair and elevator clearances. All the fittings
// use the sector's near batch, with no per-room scene graph or frame work.
const porcelain=0xe0e2dd,linen=0xb7d3d9,oak=0x946544,steel=0x71838b,
  graphite=0x1a2832,brass=0xd1a863,led=0x83f7cd
export function fitCounter({id,zone:i},k,x,y,z){
  const at=(u,v,w,a,b,c,t,fn=k.detail)=>fn(x+u,y+.44+v,z+w,a,b,c,t)
  const metal=id==='medical'||id==='east'||id==='west'||id==='ship'
  const top=metal?porcelain:id==='inn'||id==='home'?oak:graphite
  at(0,.035,0,3.42,.07,1.42,top)
  at(0,-.78,0,3.405,.15,1.405,graphite)
  const station=Math.round(Math.abs(x+3*z))%4
  if(id==='medical'&&!i&&station%2===0){
    // Pharmacy pigeonholes and the light strip above the existing counter.
    for(let j=-1;j<=1;j++){
      at(0,.14+(j+1)*.33,-.48,3.18,.045,.41,porcelain)
      for(let n=-3;n<=3;n++)at(n*.39,.284+(j+1)*.33,-.49,.32,.22,.29,
        [0xbfe4ed,0x649890,0xf2f1e0,0xcf895f][(n+j+4)%4])
    }
    at(0,1.16,-.48,3.19,.1,.42,steel)
    at(0,1.1,-.29,3.11,.035,.06,led,k.light)
  }else if(id==='mall'&&i===2){
    // Seating banks face the projection wall, contained in the authored bays.
    for(let n=-1;n<=1;n++){
      at(n*.96,.09,0,.91,.12,.91,0x662d49)
      at(n*.96,.39,.49,.91,.75,.19,0x832e50)
      at(n*.96+.44,.185,0,.08,.23,.95,graphite)
    }
  }else if(id==='sky'||id==='casino'&&i<2){
    const felt=id==='sky'?0x1e3048:0x1b694f
    at(0,.084,0,3.18,.053,1.22,felt)
    for(const s of [-1,1])at(0,.13,s*.61,3.23,.11,.071,brass)
    for(let j=-3;j<=3;j++){
      if(id==='sky'){
        at(.39*j,.117,.32*Math.sin(j*x),.042,.015,.043,j%2?led:porcelain,k.light)
        at(.39*j,.12,-.53,.011,.019,.12,steel)
      }else{
        at(.38*j,.14,-.32,.21,.034,.31,porcelain)
        at(.38*j,.17,.28,.13,.052+.03*(j+3),.13,j%2?0xe46348:brass)
      }
    }
  }else if(id==='medical'&&i>0||id==='rig'&&i===1||id==='ship'&&i===1||id==='inn'&&i===2||id==='home'&&i===1){
    at(0,.15,0,3.11,.16,1.26,porcelain)
    at(-1.13,.29,0,.53,.14,1.01,porcelain)
    at(.37,.265,0,2.24,.085,1.31,id==='inn'?0xab714e:linen)
    at(1.25,.314,0,.18,.024,1.32,metal?0x369498:brass)
    if(id==='medical'){
      for(const s of [-1,1])at(s*1.59,.26,0,.07,.44,1.26,steel)
      at(-1.58,.74,-.54,.036,1.32,.036,steel)
      at(-1.47,1.19,-.54,.16,.33,.09,linen)
    }
  }else if(id==='inn'||id==='mall'&&i===1||id==='tower'&&i===3||id==='casino'&&i===2){
    for(const side of [-1,1]){
      at(side*.89,.09,0,1.17,.045,.77,oak)
      at(side*.76,.14,0,.54,.07,.46,porcelain)
      at(side*1.27,.2,-.19,.16,.18,.16,brass)
      for(const n of [0,1])at(side*.8,.13,.29+n*.044,.51,.023,.022,graphite)
    }
  }else if(id==='west'||id==='east'||id==='mall'||id==='tower'&&i===1){
    for(const s of [-1,1])at(s*1.56,.36,-.34,.065,.66,.08,steel)
    at(0,.68,-.28,3.18,.06,.57,top)
    at(0,.637,-.031,3.06,.023,.035,0xffedc6,k.light)
    for(let j=-2;j<=2;j++){
      const t=(j+Math.floor(x))%2?0x956051:0x487e85
      at(.59*j,.27,-.15,.46,.41,.42,t)
      at(.59*j,.23,.07,.3,.13,.023,porcelain)
      at(.59*j,.76,-.24,.35,.11,.29,brass)
    }
  }else if(id==='ruins'||id==='ship'&&i===3){
    for(let j=-2;j<=2;j++){
      at(.59*j,.23,.12,.48,.32,.78,j%2?0x764439:steel)
      at(.59*j,.41,.12,.12,.06,.47,graphite)
    }
  }else{
    at(-.61,.26,-.21,.12,.4,.09,steel)
    at(-.61,.62,-.21,1.09,.664,.09,graphite)
    at(-.61,.63,-.158,.96,.54,.024,0x2c5363)
    for(let j=0;j<3;j++)at(-.71+j*.06,.48+j*.13,-.14,.61-j*.1,.027,.016,led,k.light)
    at(-.6,.095,.26,.85,.046,.29,steel)
    at(.82,.13,0,.49,.13,.6,porcelain)
    at(.86,.22,.04,.49,.045,.59,linen)
    if(id==='medical')for(const n of [0,1])at(1.1,-.39,.71,n?.11:.47,n?.47:.11,.028,0xe84151)
  }
}
export function wallTrim(a,k,accent){
  for(const [x,y,z,w,h,d] of a.pieces){
    if(h<4||d!==.4||w<5||z<=a.z||Math.abs(y-h/2-a.y)>.05)continue
    // Broken wall runs retain the width of the doorway and open shafts.
    const face=z-.22
    k.detail(x,a.y+.14,face,w,.28,.06,0x374652)
    k.detail(x,a.y+1,face,w,.09,.055,accent)
    k.detail(x,a.y+3.15,face-.08,w,.13,.25,graphite)
    for(let j=-w/2+2.4;j<w/2-1;j+=6){
      k.light(x+j,a.y+3.07,face-.11,2.28,.052,.132,a.id==='inn'?0xffdb9c:0xc2e2eb)
      k.detail(x+j,a.y+2.61,face,.83,.27,.07,steel)
      for(let n=-1;n<=1;n++)k.detail(x+j,a.y+2.61+n*.073,face-.044,.74,.028,.015,graphite)
    }
  }
}

// Add a soffit only under an actual occupied storey. Atriums, outdoor
// decks and maintenance shafts keep their open volumes.
export function roomFinish(a,site,{box,detail,light},accent){
  const {x,y,z,d,id}=a
  const w=id==='tower'&&y>10?19:a.w,depth=id==='tower'&&y>10?19:d
  const above=Math.min(...site.floors.filter(f=>f.y>y).map(f=>f.y-y))
  if(id==='lab'||site.roof&&above===Infinity||site.sea&&y===site.base||id==='prison'&&y===0||id==='ruins'&&y===site.base)return
  const warm=id==='inn'||id==='home'||id==='casino'
  const metro=!!site.metro,garage=a.label.includes('車庫')||a.label.includes('停車')
  const top=y+Math.min(above,id==='tower'?5.2:site.existing?6.8:8.98)-.49
  // Inward-facing reveals in reused city shells. Leave glazing open
  // between the jambs, and the complete lift and street routes clear.
  if((id==='tower'||id==='medical'||id==='atc'||id==='terminal'||id==='command')&&y>=0){
    const hospital=id==='medical',trim=hospital?0xb8cfce:id==='tower'?0x8e7452:0x4d616d
    if(hospital&&above>8)box(x,top,z,w-.68,.14,depth-.72,0xc5d0ce)
    for(const s of [-1,1]){
      const edge=x+s*(w*.5-.32)
      for(const v of [.45,top-y-.38]){
        box(edge,y+v,z,.16,.74,depth-.63,trim)
        detail(edge-s*.055,y+v+.37,z,.21,.042,depth-.59,steel)
      }
      const count=Math.ceil(depth/3.1)
      for(let j=0;j<count;j++){
        const v=z-depth*.5+(j+.5)*depth/count
        detail(edge,(top+y)*.5,v,.117,top-y,.125,graphite)
        if(hospital||id==='command')for(let t=0;t<6;t++)
          detail(edge-s*.056,top-.93-.102*t,v,.058,.059,depth/count-.09,porcelain)
      }
      // North service wall and kick plate, with a clear central axis.
      const run=w*.5-1.03
      box(x+s*run*.5,y+.47,z-depth/2+.34,run,.94,.16,trim)
      detail(x+s*run*.5,y+1.01,z-depth/2+.34,run,.065,.23,steel)
    }
  }
  if(id==='tower'&&y>=0){
    box(x,top,z,w-.7,.16,depth-.7,0x42596a)
    for(const s of [-1,1])for(let n=-2;n<=2;n++){
      const u=x+s*(w/2-.55),v=z+n*3.6
      detail(u,y+2.27,v,.21,4.56,.19,steel)
      light(u-.12*s,y+2.2,v,.04,2.84,.079,0x9ed6da)
    }
  }
  // Run services above the walkable space and retain the original
  // collision footprint of the display counters.
  if(garage||metro||id==='power'||id==='command'||id==='ship'){
    for(const s of [-1,1]){
      const u=x+s*Math.min(7.3,w*.27)
      box(u,top-.35,z,.68,.35,depth-.92,0x647581)
      for(let n=-depth/2+2;n<depth/2-1;n+=4.5){
        detail(u,top-.36,z+n,.734,.387,.12,graphite)
        detail(u+s*.73,top-.35,z+n,.08,.46,.075,steel)
      }
      for(let j=0;j<2;j++)
        detail(u+s*(.66+j*.16),top-.61,z,.117,.117,depth-.95,j?0x993e34:0xc5ae67)
    }
  }
  if(metro||id==='medical'||id==='tower'||id==='mall'||id==='terminal'){
    const rail=Math.min(3.82,top-y-1.05)
    for(const s of [-1,1]){
      const v=z+s*depth*.245
      if(id==='mall'&&a.zone===1)continue
      for(const t of [-1,1])detail(x+t*1.7,y+(top-y+rail)*.5,v,.039,top-y-rail,.039,steel)
      box(x,y+rail,v,4.26,.61,.15,graphite)
      light(x,y+rail-.264,v,4.21,.061,.17,accent)
      for(const t of [-1,1]){
        for(let i=0;i<3;i++)light(x+t*(-1.56+i*.13),y+rail+.04,v+.084*t,.061,.259-i*.066,.023,porcelain)
        detail(x+t*.3,y+rail+.109,v+.084*t,1.56,.079,.019,porcelain)
        detail(x+t*.07,y+rail-.046,v+.084*t,1.09,.054,.019,steel)
      }
    }
  }
  const ceiling=warm?0x594339:garage?0x313941:0x445463
  if(y<site.base&&y+above===site.base&&!site.sea)
    box(x,y+above-.16,z,w-.12,.28,depth-.12,ceiling)
  if(id==='mall'&&y===0)return
  for(const s of [-1,1]){
    const u=x+s*Math.min(w*.24,9)
    // Existing towers can have an open observation deck. No floating
    // light rails where the next storey is too far above the room.
    const mounted=id==='tower'||!site.existing||above<=8
    if(mounted)box(u,top,z,.69,.112,depth-.86,ceiling)
    if(mounted)for(let j=-depth/2+3;j<depth/2-1.7;j+=6){
      detail(u,top-.084,z+j,.55,.079,3.23,0x28333a)
      light(u,top-.13,z+j,.37,.037,3.08,warm?0xffdc95:0xd2efff)
    }
    if(garage){
      // Suspended bay identifiers and hazard bands stay clear of roof racks.
      for(let j=4;j<depth-3;j+=11.4){
        const ex=x+s*(w*.5-3.42),ez=z-depth*.5+j
        detail(ex,top-.31,ez,2.4,.43,.13,graphite)
        for(let n=-2;n<=2;n++)detail(ex+.43*n,top-.31,ez,.21,.39,.153,n%2?0xfdaf31:porcelain)
        light(ex,top-.55,ez,1.94,.056,.13,led)
      }
      for(let j=1.6;j<depth-1.6;j+=2.85)box(x+s*(w*.5-3.42),y+.026,z-depth*.5+j,5.38,.017,.096,0xe9d7aa)
    }else if(!(id==='mall'&&y===7)){
      const step=metro?2.6:1.95
      box(x+s*step,y+.022,z,.186,.014,depth-1.2,metro?0xe5b543:warm?0xbb854a:0x365660)
      detail(x+s*(step-.15),y+.024,z,.031,.016,depth-1.2,accent)
      if(metro)for(let i=-depth/2+1;i<depth/2-1;i+=.59)
        detail(x+s*step,y+.036,z+i,.162,.015,.05,0x907139)
    }
    // The jambs remain on the existing wall line, not across doors.
    for(let n=-depth/2+2;n<depth/2-1;n+=5.5){
      if(metro&&Math.abs(n)<6||site.existing&&y>=site.base)continue
      const edge=x+s*(w/2-.45)
      detail(edge,(y+top)/2,z+n,.18,top-y,.36,ceiling)
      detail(edge-s*.11,y+2.24,z+n,.066,2.86,.15,warm?0xcf9961:0x91a7aa)
      light(edge-s*.15,y+2.24,z+n,.023,1.83,.076,warm?0xffde98:accent)
    }
  }
}
