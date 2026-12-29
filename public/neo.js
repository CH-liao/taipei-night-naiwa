export const neoLabels=[
  '環西快速　↑　北投','環西快速　↑　商港','磁浮轉運　臺北站','南港重工　機甲整備庫',
  '西門映街　未來電影','科技唱片　音樂市集','夜線電競館　西門店'
]

export const outerMarinas=[-940,-740,-600,-384,376,566,744,948].map((z,i)=>({
  x:-105.1,z,name:['關渡','北投','站前','北堤','水岸','南港','貨運','南堤'][i]+'碼頭'
}))
outerMarinas.push({x:-205.4,z:568,west:true,name:'商港北碼頭'},{x:-205.4,z:746,west:true,name:'商港南碼頭'})

// The same metre boxes carry the frame and its collision. Decorative light
// and surface printing live in the corresponding visual sector.
export function installNeo({solid,decor,blocks,solids,terrain,crossesRoad,expressY}){
  const art=(part,x,y,z,extra={})=>decor.push({kind:'neo',part,x,y,z,...extra})
  function build(style,x,z,w,d,h,base,paint){
    const b=solid(x,z,w,d,h,base,style)
    b.paint=paint
    return b
  }
  const steel=0x395462,stone=0x829da2,ink=0x1f333e
  const sides=[-1,1]
  // Each post lands on a joint between two noise barrier sections. Allow
  // extra clearance for the 8:87 approach grade as well as the apron.
  const cx=-448,barriers=solids.filter(b=>b.style==='acoustic')
  for(let z=-720;z<=720;z+=96){
    const y=expressY(z),bottom=y+7.06
    for(const s of sides){
      const x=cx+s*9.9
      const start=Math.max(...barriers.filter(b=>b.x===x&&Math.abs(b.z-z)<=b.d/2).map(b=>b.base+b.h))
      build('railFoot',x,z,.28,.71,bottom-start,start,steel)
      art('railFoot',x,start,z,{height:bottom-start})
    }
    build('railArch',cx,z,20.08,.74,.42,bottom,steel)
    build('railDisplay',cx,z,12.7,.58,2.5,bottom+.42,ink)
    art('railArch',cx,bottom,z)
  }

  // Two uninterrupted drive-through lanes, a service catwalk at each
  // flank and open ends. The south and north entrances have no threshold.
  const x=720,z=240
  for(const s of sides){
    const u=x+s*21
    build('bayWall',u,z,1,44,16,0,steel)
    for(const k of sides){
      build('bayButtress',x+s*18.25,z+k*21.5,4.5,1,16,0,stone)
    }
    for(const dz of [-13,-2,9])build('bayFin',x+s*22.3,z+dz,1.6,1.33,16,0,ink)
    build('bayHeader',x,z+s*21.5,32,1,1,15,ink)
    build('bayWalk',x+s*18.25,z,4.5,42,.48,7.1,stone)
    const v=z+s*14
    build('coolingBase',x+s*28,v,7.6,7.6,2.2,0,ink)
    build('coolingCore',x+s*28,v,6.4,6.4,22,2.2,steel)
    build('coolingCap',x+s*28,v,7,7,1.6,24.2,stone)
    art('cooling',x+s*28,0,v)
  }
  for(let i=-2;i<=2;i++)build('bayTruss',x,z+i*8.23,32,.32,.86,15.14,stone)
  build('bayRoof',x,z,43,44,1.4,16,steel)
  art('garage',x,0,z)

  // Transit pylons align with the bus shelter posts, leaving all paths
  // around the station clear at ground level.
  for(const s of sides){
    build('stationLight',76+s*6.7,-490.95,.88,.88,14,3.16,steel)
  }
  build('stationDisplay',76,-490.95,12.52,.42,4.3,8.8,ink)
  art('station',76,3.16,-490.95)

  // The pier renderer supplies the woodwork, steel and luminaires. Its
  // original 8.8 m post spacing is preserved for boat boarding clearance.
  for(const {x,z} of outerMarinas){
    for(const s of sides)solid(x,z+s*4.4,.19,.19,4,0,'pierPost').hidden=true
    solid(x,z,3.16,8.98,.15,4,'pierSolar').hidden=true
  }

  for(const b of barriers){
    const y=b.base+b.h
    art('strip',b.x,y,b.z,{length:b.d})
    const adjacent=barriers.find(n=>n.x===b.x&&n.z-n.d/2===b.z+b.d/2)
    if(adjacent&&adjacent.base+adjacent.h!==y){
      const next=adjacent.base+adjacent.h
      art('step',b.x,Math.min(next,y),b.z+b.d/2,{height:Math.abs(next-y)})
    }
  }

  // Span the side streets between the two nearest opposing cinema lots.
  // Keep the expressway corridor and every existing skyway unobstructed.
  const cinemas=blocks.filter(b=>b.style==='cinema')
  const occupied=solids.filter(b=>b.style==='skyhall')
  for(const left of cinemas){
    const right=cinemas.find(b=>b.z===left.z&&b.x>left.x)
    if(!right||Math.min(left.h,right.h)<13)continue
    const width=right.x-left.x,x=left.x+width/2,z=left.z
    if(width<49||width>66||Math.abs(x+448)<50||!crossesRoad(x,z,0))continue
    if(cinemas.some(b=>b.x>left.x&&b.x<right.x&&Math.abs(b.z-z)<b.d/2+2))continue
    if(occupied.some(b=>Math.abs(b.x-x)<55&&Math.abs(b.z-z)<31))continue
    const beam=build('filmCable',x,z,width,.22,.24,10.1,ink)
    occupied.push(beam)
    for(const k of sides)build('filmDrop',x+k*6.8,z,.12,.12,.84,9.26,steel)
    build('filmBoard',x,z,15.2,.44,2.54,6.72,ink)
    art('film',x,7.99,z,{variant:occupied.length%3})
  }

  // Illuminated rumble posts sit just beyond the marked shoulders.
  const stud=(x,z)=>{
    if(crossesRoad(x,z,.37)||solids.some(b=>Math.abs(x-b.x)<b.w/2+.5&&Math.abs(z-b.z)<b.d/2+.5))return
    const y=terrain(x,z)
    build('trailLamp',x,z,.28,.28,.85,y-.05,steel)
    art('lamp',x,y,z)
  }
  for(let j=0;j<6;j++){
    const v=578+j*70
    for(const u of [641,943])stud(u,v-7)
    stud(-843,-548-j*70)
  }
  const deck=solids.find(b=>b.style==='lookout')
  if(deck){
    deck.hidden=true
    art('lookout',deck.x,deck.base+deck.h,deck.z,{w:deck.w,d:deck.d,h:deck.h})
  }
}
