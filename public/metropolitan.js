// The server, rain test and sector renderer all take their dimensions from
// these metre footprints. Append only after the original parcel assignment.
const {abs,min,max,floor,round,sin,cos,PI}=Math
export function installStructures(solid,blocks,solids,site){
  const append=(kind,x,z,w,d,h,base,series=0)=>{
    const part=solid(x,z,w,d,h,base,kind)
    part.series=series
    return part
  }
  const links=[]
  for(const left of blocks){
    const {style,z,x,h}=left
    if(style!=='glass'&&style!=='cinema'&&style!=='station')continue
    if(h<15||z< -656)continue
    const right=blocks.find(r=>r.style===style&&r.z===z&&r.x>x)
    if(!right||right.h<15)continue
    const span=right.x-x,cx=(right.x+x)*.5
    if(span<49||span>73||abs(cx+448)<48||abs(cx-96)<24&&abs(z+480)<112)continue
    if(blocks.some(b=>b!==left&&b!==right&&b.x>x&&b.x<right.x&&abs(b.z-z)<b.d*.5+2.6))continue
    const seed=abs(round(cx*.77+z*3.13))
    if(links.some(k=>abs(cx-k.x)<92&&abs(z-k.z)<139))continue
    if(seed%7===0||style==='station'&&abs(cx-96)>97)continue
    const base=style==='glass'?min(13+seed%13,min(h,right.h)-6):8.8+seed%3
    const link=append('skyhall',cx,z,span,style==='glass'?5:4.1,style==='glass'?4.1:3.1,base,seed)
    link.place=style
    links.push(link)
  }
  // A vaulted lantern above the central station, above the original
  // ridged eaves. Segment heights also bound the flight collision tests.
  for(let i=-6;i<=6;i++){
    append('railLight',43+i*2.26,-528,2.26,21.6,.82+11.28*Math.sqrt(1-(i/6.21)**2),12,i+6)
  }
  // Scalloped light wells on the terminal spine, away from A8, the
  // boarding deck and every active rotor stand.
  for(let k=-2;k<=2;k++)for(let j=-4;j<=4;j++){
    const h=.56+(2.86+.62*cos(k*PI))*(.5+.5*cos(j*PI/5))
    append('gateVault',440+k*40+j*4.16,-687,4.16,12.6,h,8,j+4)
  }
  for(const b of solids.slice()){
    const {x,z,w,d,base,style,h}=b
    const seed=abs(round(x*3.7+z*2.43))
    if(style==='transit'){
      // Power and transfer lines above the loading lane, supported on a
      // pair of existing machinery bases, clear of the ring footpaths.
      const target=solids.find(q=>q.z===z&&abs(q.x-x)===41&&(q.style==='works'||q.style==='gantry'))
      if(target){
        const dir=Math.sign(target.x-x),high=6.4+(seed%5)*.46
        append('riser',x+dir*4.7,z,1.82,2,high-h,h,seed)
        if(target.h<high)append('riser',target.x,z,1.82,2,high-target.h,target.h,seed)
        append('trunkLine',x+dir*22.85,z,37.84,1.95,1.146,high,seed)
      }
    }
    if(style==='factory'&&base===8){
      // Two roof-mounted power modules framing a central loading monitor.
      const sign=(seed%2?1:-1)
      append('powerHall',x+sign*8,z-3,14,23,2.38+(seed%4)*1.34,base+h,seed)
      append('thermal',x-sign*11,z+7,6,8,1.9,base+h,seed)
    }
    if(style==='crate'&&w===18&&d===6&&seed%3!==1){
      // Freight inspection carrier on top of a sealed container stack.
      append('picker',x,z,15.4,4.9,2.18,h,seed)
    }
    if(style==='table'&&seed%3!==0){
      // Shared cantina, with a mast entirely inside the existing table.
      append('sailMast',x,z,.12,.12,1.93,.74,seed)
      append('sail',x,z,3.81,4.74,.2,2.67,seed)
    }
  }
  // Recessed parcel terminals, community libraries and riverside charging
  // docks. Stay on dry, usable ground and reserve the whole supply approach.
  const {terrain,crossesRoad,supplySites,regionAt,nearSolid}=site
  // Sheltered drinking fountains and solar shades on the west-bank
  // promenade. Wet conditions change the fascia on both approaches.
  for(let z=-912;z<=384;z+=96){
    const code=round(z/48)
    if(abs(code)%7===3)continue
    // Keep the river jump approach clear. Move this fountain and its
    // seven roof panels together, preserving the full pedestrian apron.
    const x=z===48?-301:-296+3*sin(code*14.3)
    if(regionAt(x,z).tag!=='park'||crossesRoad(x,z,11))continue
    if(nearSolid(x,z,8,5,b=>abs(b.x-x)<b.w*.5+8&&abs(b.z-z)<b.d*.5+5))continue
    if(supplySites.some(p=>abs(p.x-x)<8&&abs(p.z-z)<7))continue
    const seed=abs(round(z/48))
    append('cistern',x,z,1.72,1.64,3.52,0,seed)
    for(let i=-3;i<=3;i++){
      const w=1.99,d=8.3-abs(i)**2*.536
      append('leafRoof',x+i*w,z,w,d,.28,3.479+.106*i*i,seed).rib=i
    }
  }
  const allocated=new Set()
  function annex(x,z,kind,seed){
    const y=terrain(x,z),cx=floor(x/85),cz=floor(z/85),key=cx+cz*128
    // Reserve the hotel approach and the riverside joggers' turnaround.
    if(abs(x+932)<6&&abs(z+655)<5||abs(x+277)<6&&abs(z-221)<5)return
    if(allocated.has(key)||crossesRoad(x,z,6.55)||kind==='industry'&&seed%3===0)return
    if(abs(x+448)<26||abs(x-96)<22&&z< -347||abs(x)>972||abs(z)>973)return
    if(supplySites.some(p=>abs(p.x-x)<8&&abs(p.z-z)<6))return
    if(nearSolid(x,z,4.81,2.11,b=>b.base<y+4.3&&abs(b.x-x)<b.w*.5+4.81&&abs(b.z-z)<b.d*.5+2.11))return
    const ground=[terrain(x-3.9,z-1.44),terrain(x+3.9,z+1.44),terrain(x-3.9,z+1.44),terrain(x+3.9,z-1.44)]
    if(max(...ground)-min(...ground)>1.29)return
    const bottom=min(...ground)-.064
    append('kiosk',x,z,7.4,2.8,max(...ground)-bottom+2.77,bottom,seed).use=kind
    append('kioskCover',x,z,8.76,4.16,.247,max(...ground)+2.77,seed)
    allocated.add(key)
  }
  for(const b of blocks){
    const {style,x,z,d}=b
    if(style!=='home'&&style!=='hills'&&style!=='cinema')continue
    const seed=abs(round(x*.74-z*3.353)),side=seed%2?1:-1
    if(seed%9===2)annex(x,z+(d/2+3.5)*side,style,seed)
  }
  // The kiosk displaced by the dormitories now faces the residential side of the road.
  annex(40,855,'home',17)
  // The residential counter displaced by the new university playing field.
  annex(-70,864,'home',19)
  for(let z=-841;z<950;z+=96){
    const use=regionAt(-286,z).tag
    if(use==='park'&&abs(z)%5<3)annex(-280,z+5,use,abs(z))
  }
  for(const b of solids.slice())if(b.style==='factory'&&b.base===8){
    const use=regionAt(b.x,b.z).tag
    annex(b.x+12.3,b.z+25.2,use,abs(round(b.x*3.7+b.z)))
  }
  // Restore the two factory counters displaced by the east campus.
  annex(732.3,169.2,'industry',31)
  annex(737,266,'industry',32)
}

const cobalt=0x203643,ice=0x9de7eb,milk=0xc9d8d4,bronze=0xcd9559,indigo=0x34597c,charcoal=0x1e2e38
export function structure(b,{box,detail,light,quad,beam,round:drum,board,moving,ribbon,bays}){
  const {style,x,z,base,w,d,h,series:n}=b,roof=base+h,y=base+h*.5
  const sides=[-1,1]
  if(style==='cistern'){
    const tint=n%3===0?0xd0a670:0x5f9596
    drum(x,y,z,1.65,h,1.62,cobalt)
    for(let i=0;i<12;i++){
      const a=i*PI/6
      box(x+.8*cos(a),y,z+.8*sin(a),.156,h,.155,tint)
    }
    for(const s of sides){
      beam(x,2.2,x+s*3.89,3.91,z,.183,milk)
      box(x,2.877,z+s*.934,5.3,.78,.111,indigo)
      board(x,2.877,z+s*1.034,5.125,18,s)
      box(x,1.213,z+s*.79,.679,.868,.174,ice)
      box(x,.887,z+s*.857,.674,.127,.237,0x26617a)
    }
    // A winding strip with shared edges avoids coplanar overlaps on grass.
    quad(x,z,16.3,10,.021,0x868480)
    for(let i=-7;i<=7;i++)quad(x+i*1.073,z,.024,9.95,.029,0x636862)
    const curve=u=>z+Math.sin(u*PI)*(n%4===1?3.38:-2.613)
    for(let i=0;i<24;i++){
      const a=i/24,b=(i+1)/24,u=x+8.15,l=-265-u
      ribbon(u+l*a,curve(a),u+l*b,curve(b),1.64,.025,0xa69279)
      for(const s of sides)ribbon(u+l*a,curve(a)+s*1.575,u+l*b,curve(b)+s*1.575,.063,.029,0xbcb6a4)
    }
    return true
  }
  if(style==='leafRoof'){
    const i=b.rib,tint=n%3===0?0xd0a670:0x5f9596
    box(x,y,z,w,h,d,tint)
    for(const s of sides){
      box(x+s*.46,roof+.047,z,.884,.096,d-.2,0x274c61)
      light(x,base-.036,z+s*(d/2-.117),w,.085,.164,0xf6de9c)
      for(let j=-2;j<=2;j++)detail(x+s*.46,roof+.101,z+d*j/5,.859,.027,.046,0x63868d)
      if(i!==0&&s===Math.sign(i))box(x-s*w/2,base-.11,z,.17,.58,d,0x38505e)
    }
    box(x,base-.211,z,w,.44,.392,milk)
    return true
  }
  if(style==='riser'){
    box(x,y,z,w,h,d,cobalt)
    for(const s of sides){
      box(x+s*.741,y,z,.177,h,d+.047,bronze)
      light(x,y,z+s*1.013,.259,h*.744,.062,ice)
    }
    return true
  }
  if(style==='trunkLine'){
    const ink=n%2?0xffa950:0x70f3da
    box(x,y,z,w,h*.886,d*.75,0x354353)
    for(const s of sides){
      const edge=z+s*.83
      box(x,base+.096,edge,w,.192,.234,bronze)
      box(x,roof-.08,edge,w,.167,.243,milk)
      box(x,y,edge,w,.334,.105,n%2?0x3c756d:0x365569)
      for(let i=0;i<12;i++){
        const u=x-w/2+i*w/12,k=(i%2?.37:-.37)
        beam(u,y-k,u+w/12,y+k,edge+s*.054,.128,0xb3ae92)
        if(i%3===1)box(u,y,z,.163,h+.061,d+.08,milk)
      }
      light(x,y,edge+s*.114,w,.076,.089,s>0?0x3d9aaf:0xd59135)
      moving(x,y,edge+s*.158,1.65,.192,.069,ink,16.66,4.6,n*.811+s*PI/2)
      moving(x,y,edge+s*.158,.81,.116,.077,0xfff8da,16.66,4.6,n*.811+s*PI/2-.145)
    }
    return true
  }
  if(style==='kioskCover'){
    box(x,y,z,w,h,d,indigo)
    for(let k=-4;k<=4;k++){
      box(x+k*.943,roof+.039,z,.894,.083,d-.189,0x284859)
      detail(x+k*.943,roof+.085,z,.028,.013,d-.209,0x6f8993)
    }
    return true
  }
  if(style==='kiosk'){
    const {use}=b,park=use==='park',inn=use==='hills',cargo=use==='industry'||use==='port'
    const tint=inn?0xedb471:park?0x8cc887:cargo?0xe69942:0x80d9d7
    const index={park:18,industry:11,port:14,hills:15,home:16,cinema:13}[use]
    box(x,y,z,w-.11,h,d-.125,inn?0x5e4534:cobalt)
    for(const end of sides){
      const flank=x+end*3.711
      box(flank,y,z,.133,h*.936,2.347,charcoal)
      for(let i=-4;i<=4;i++)box(flank+.079*end,y,z+i*.249,.106,h*.883,.106,inn?bronze:milk)
      light(flank+.12*end,roof-.424,z,.064,.108,2.26,tint)
      const v=z+end*d/2
      board(x,roof-.42,v+.091*end,5.77,index,end)
      box(x,roof-1.531,v,6.69,1.376,.067,0x152635)
      if(cargo||use==='home'){
        for(let i=-4;i<=4;i++)for(let j=0;j<3;j++){
          const u=x+i*.707,t=roof-1.998+j*.45
          box(u,t,v+end*.037,.671,.414,.091,((n+i*7+j*11)%3?0x819294:0xc8cdba))
          light(u-.231,t,v+end*.09,.052,.092,.036,(n+j*9+i)%5?0x77efb1:0xf4b64f)
        }
      }else for(let i=-3;i<=3;i++){
        const u=x+i*.93
        box(u,roof-1.54,v,.847,1.291,.11,park?0x70787a:0x664939)
        light(u,roof-1.29,v+end*.072,.683,.419,.057,i%2?tint:0xdedcc2)
        detail(u,roof-1.819,v+end*.082,.458,.174,.105,charcoal)
        if(inn)for(let j=-2;j<=2;j++)detail(u+j*.15,roof-1.528,v+end*.1,.046,1.347,.072,bronze)
      }
      for(const k of sides){
        box(x+k*3.504,y,v,.32,h,.201,inn?bronze:milk)
        beam(x+k*3.45,roof-.4,x+k*4.18,roof,v,.09,bronze)
      }
      light(x,roof-.032,z+end*1.878,8.45,.052,.101,tint)
      if(!inn)quad(x,z+end*1.823,7.4,.73,.039,0x565f66)
    }
    return true
  }
  if(style==='skyhall'){
    const office=b.place==='glass',film=b.place==='cinema',ink=film?0xff9261:office?ice:0xffdd91
    const span=w/(office?16:14),count=round(w/span)
    if(office){
      bays.glass(x,y,z,w,h-.38,d-.22,0x69cbe5)
      box(x,base+.274,z,w,.548,d,cobalt)
      box(x,roof-.105,z,w,.21,d,cobalt)
      for(const s of sides)light(x,roof-.253,z+s*.95,w,.092,.14,0xffecba)
    }else box(x,y,z,w,h-.24,d-.31,cobalt)
    for(const k of sides){
      const v=z+k*(d/2-.111)
      for(let i=0;i<count;i++){
        const u=x-w/2+(i+.5)*span
        if(!office)box(u,y+.141,v,span-.15,h-.82,.075,[0x487c91,0x2a5767,0x355365,0x638799][(i+n)%4])
        box(u-span*.5,y,v,.096,h,.16,milk)
        if((i+n)%4!==1)light(u,y+.84,v+k*.04,span-.33,.056,.052,ink)
        if(n%3===1){
          box(u,y+.34,v+k*.114,.16,h*.72,.14,bronze)
          box(u,roof-.35,v+k*.115,span,.081,.17,milk)
        }else if(i%2===0||!office){
          const a=h*.43*(i%4<2?1:-1)
          beam(u-span/2,y-a,u+span/2,y+a,v+k*.078,.138,office?milk:bronze)
        }
      }
      box(x,roof-.18,v,w,.36,.32,milk)
      box(x,base+.33,v,w,.65,.32,charcoal)
      light(x,base+.379,v+k*.176,w,.087,.062,ink)
      if(office){
        light(x,roof-.126,v+k*.176,w,.073,.058,0xffbe59)
        moving(x,roof-.126,v+k*.212,2.74,.125,.037,0xfffbef,w*.414,6.7,n+k*PI/2)
      }
      box(x,base+.087,z+k*.82,w,.184,.34,indigo)
      for(let j=-3;j<=3;j++)light(x+j*span,base-.008,z+k*.82,span*.67,.036,.158,0xf4e6c1)
    }
    // Counter-rotating guides run along the fascia without changing
    // clearance, shelter or the glass shell.
    for(const k of sides)moving(x,base+.123,z+k*(d/2+.087),1.98,.088,.087,0xffffff,w*.355,5+k*.41,n+k*PI/2)
    for(const k of sides){
      board(x,y-.09,z+k*(d/2+.25),11.68,film?13:office?12:0,k,.38)
      if(film){
        for(const s of sides)bays.panel(59,x+s*10.2,y,z+k*(d/2+.056),k,0,6.2,2.42,0xffffff)
      }
    }
    return true
  }
  if(style==='railLight'){
    const i=n-6
    bays.glass(x,y,z,w,h,d,0x5cc8df)
    for(const s of sides){
      const a=x+s*(w*.5-.063),v=z+s*(d/2-.072)
      box(a,roof-.1,z,.126,.2,d,milk)
      box(a,y,v,.127,h,.144,milk)
      light(x,roof-.092,v,w,.177,.164,i%3?0x81edff:0xffc473)
      for(const t of [-1,1])light(a,roof-.14,z+t*d*.31,.155,.164,d*.23,ice)
      if(i%2===0)beam(x-w*.47,base+.052,x+w*.47,roof-.17,v,.096,bronze)
      for(let k=1;k<=3;k++)detail(x,base+h*k*.25,v,w,.059,.158,cobalt)
    }
    box(x,base+.131,z,w,.262,d,indigo)
    return true
  }
  if(style==='gateVault'){
    const i=n-4,color=0xb8dae0
    box(x,y,z,w,h,d-.41,0x29485b)
    box(x,roof-.089,z,w-.06,.179,d,indigo)
    for(const k of sides){
      const a=x+k*w*.475,v=z+k*(d/2-.133)
      box(x,y,v,w-.036,h*.976,.16,0x578698)
      box(a,roof-.12,z,.128,.241,d+.15,milk)
      box(a,y,v,.126,h,.24,milk)
      light(x,roof-.245,v+k*.115,w-.075,.132,.095,color)
      for(let level=0;level<3;level++)detail(x,base+.24+level*h*.21,v+k*.09,w,.055,.14,cobalt)
    }
    if(i%2===0)box(x,roof+.025,z,w*.73,.053,d*.94,0x3f7188)
    return true
  }
  if(style==='powerHall'){
    box(x,y,z,w,h,d,0x496071)
    for(const k of sides){
      box(x+k*w*.483,y,z,w*.04,h,d+.22,0xb4babb)
      for(let j=-3;j<=3;j++){
        const v=z+j*3.2
        box(x+k*7,y,v,.14,h*.64,2.82,0x213749)
        detail(x+k*7.08,y+.349,v,.112,.066,2.82,0xefb55b)
      }
      const v=z+k*d/2
      for(let j=-2;j<=2;j++){
        const u=x+j*2.55
        box(u,y,v,2.41,h*.76,.13,0x294557)
        beam(u-1.17,y-h*.39,u+1.17,y+h*.39,v+.065,.17,milk)
      }
      light(x,roof-.2,v,w,.1,.202,0xe69e4b)
    }
    for(let j=-2;j<=2;j++){
      box(x+j*2.7,roof,z,2.61,.061,d-.42,0x234560)
      for(let k=-4;k<=4;k++)detail(x+j*2.7,roof+.034,z+k*2.66,2.6,.014,.047,0x779299)
    }
    return true
  }
  if(style==='thermal'){
    box(x,base+.64,z,w,1.28,d,0x798186)
    for(const t of sides){
      drum(x,y+.44,z+t*1.928,3.68,.91,3.68,0x39474e)
      drum(x,roof,z+t*1.928,3.31,.075,3.31,0x192932)
      for(let j=-4;j<=4;j++)detail(x+j*.336,roof+.067,z+t*1.928,.066,.12,2.6-j*j*.042,0x90a3a3)
    }
    return true
  }
  if(style==='picker'){
    box(x,y,z,w,h,d,0x475963)
    const accent=n%2?0xeaa332:0x71bea8
    for(const k of sides){
      const v=z+k*d/2
      for(let i=-3;i<=3;i++){
        box(x+i*2.18,y,v,2.03,h-.29,.079,charcoal)
        if((i+n)%3)detail(x+i*2.18,y-.22,v+k*.047,1.44,.91,.089,bronze)
      }
      box(x,roof-.184,v,w,.27,.18,accent)
      moving(x,y,v+k*.12,.117,1.61,.141,0x84fdf3,6.88,3+n%3,n*.47)
      light(x+k*7.41,roof,z,.36,.19,4.79,0xffb44d)
    }
    return true
  }
  if(style==='sailMast'){box(x,y,z,w,h,d,cobalt);return true}
  if(style==='sail'){
    const cloth=[0x93322f,0x367279,0xe29049,0xd99b63,0x465068][n%5]
    for(let i=-3;i<=3;i++){
      const u=x+w*i/7
      box(u,y,z,w/7-.012,h,d,i%2?cloth:0xe8d6ae)
      for(const k of sides)detail(u,base-.106,z+k*(d/2-.047),.54,.25,.078,i%2?cloth:0xffebce)
    }
    for(const k of sides){
      beam(x,base-.32,x+k*1.8,base,z,.054,cobalt)
      light(x+k*.73,base-.059,z,.066,.084,d*.8,0xffd793)
    }
    return true
  }
  return false
}
