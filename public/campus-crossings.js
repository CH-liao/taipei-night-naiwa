// These three at-grade crossings also cut the streamed road markings.
// The western service path runs below a bridge and is deliberately absent.
export const campusCrossings={
  east:{x:166,z:840,across:true,road:13,walk:5.2},
  north:{x:72,z:564,across:true,road:10,walk:4.4},
  south:{x:56,z:673,across:false,road:9,walk:3.6}
}

export function crosswalk(quad,{x,z,across,road,walk}){
  // Along the road, across the carriageway. Match the city's zebra bars.
  const stripe=(a,b,w,d,h,color)=>across?quad(x+a,z+b,w,d,h,color):quad(x+b,z+a,d,w,h,color)
  const n=Math.round(road/.85),pitch=road/n
  for(let i=0;i<n;i++)stripe(0,(i-(n-1)/2)*pitch,walk,pitch*.54,.056,0xdcd9c8)
  for(const s of [-1,1]){
    stripe(s*(walk/2+.92),(across?-s:s)*road/4,.22,road*.42,.054,0xf7f3df)
    // A textured warning strip on the pavement, separate from the asphalt.
    stripe(0,s*(road/2+.44),walk,.48,.022,0xd7aa54)
    for(let j=-3;j<=3;j++)stripe(j*walk/7,s*(road/2+.44),.043,.48,.026,0xa57a3e)
  }
}

// Left, top, right, bottom in world coordinates, shared with the atlas.
export const bridgePaving={
  north:[[68.2,569,75.8,572],[64,554,75.8,559],[64,535.42,68,554]],
  // Rails end at z=676. Both turns precede the hall at z=681. The east
  // return connects to the existing walk just beside the cycle racks.
  south:[[64.2,676,79.4,679.6],[76.2,674,77,676],[64.2,675,68.2,676],
    [60.5,671,68.2,675],[49.5,671,51.5,675]]
}

// A separate landing at each ramp foot keeps the paving in the same
// streamed sector as the crossing. The tactile route turns before the
// lamp north of Zhoushan Road and the hall beside the south landing.
export function bridgeLanding(quad,north){
  for(const [l,t,r,b] of north?bridgePaving.north:bridgePaving.south){
    const w=r-l,d=b-t,x=(l+r)/2,z=(t+b)/2
    quad(x,z,w,d,-.008,0xb8aa93)
    const horizontal=w>d,n=Math.ceil(Math.max(w,d)/2.45)
    for(let j=1;j<n;j++){
      const p=j/n-.5
      quad(x+(horizontal?w*p:0),z+(horizontal?0:d*p),horizontal?.044:w,horizontal?d:.044,-.003,0x82786a)
    }
  }
  const guide=(x,z,w,d)=>quad(x,z,w,d,.007,0xc69543)
  if(north){
    guide(72,570.84,.32,2.32)
    guide(72,557.32,.32,2)
    guide(69,556.16,6.32,.32)
    guide(66,545.71,.32,20.58)
  }else{
    guide(72,676.82,.32,1.64)
    guide(72,677.8,11.92,.32)
    guide(77.8,676.22,.32,2.84)
    guide(66.2,675.4,.32,4.48)
    guide(63.77,673,5.18,.32)
    guide(50.16,673,1.32,.32)
  }
  crosswalk(quad,north?campusCrossings.north:campusCrossings.south)
}
