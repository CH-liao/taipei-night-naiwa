// Keep the east-west landing corridor at z=-7 clear on both sides of
// the Dadaocheng river road. The light, support and collider share the
// same mounting point at this corner, including the overhead bracket.
export function signalLocation(x,z,side){
  const pier=x===-96&&z===0&&side===-1
  return {px:x+side*6.85,pz:pier?-7.65:z+side*6.85,qz:z-side*6.85}
}

// The unbatched collision catalogue stays resident even as render sectors
// are released. Match the pole, signal head and gantry meshes individually.
// Do not close the opening between the two supports with a solid rectangle.
export function roadFixtures(wall,roads,decor,trees){
  // city.js draws the trunks as vertical cylinders of diameter 0.38 m.
  for(const row of trees.values())for(const trunk of row)trunk.round=true
  const signals=[]
  let current
  function solid(style,x,z,w,d,h,base){
    const rect=wall(x,z,w,d,h,base)
    rect.style=style
    if(current)rect.signal=current.id
  }
  // city.js junctions, streetscape.js pedestrian displays.
  for(const x of roads)for(const z of roads)for(const s of [-1,1]){
    const {px:u,pz:v,qz:q}=signalLocation(x,z,s)
    const post=z=>{
      current={x:u,y:0,z,id:'s'+signals.length,kind:'signal'}
      signals.push(current)
      solid('signalPost',u,z,.13,.13,5.04,0)
    }
    post(v)
    solid('signalHead',u,v,.4,.4,.58,2.31)
    solid('signalHead',u,v,.52,.52,.52,2.9)
    solid('signalHead',u-1.65*s,v,3.3,.1,.1,4.89)
    solid('signalHead',u-3.2*s,v,1.12,.37,.43,4.635)
    solid('signalHead',u-1.48*s,v,1.79,.084,.609,4.2655)
    post(q)
    solid('signalHead',u,q+1.65*s,.1,3.3,.1,4.89)
    solid('signalHead',u,q+3.2*s,.37,1.12,.43,4.635)
    current=null
  }
  // world-sectors.js. A suspended sign has no ground-level collision.
  for(const {kind,label,x,y,z} of decor){
    if(kind!=='sign')continue
    if(label==='環西快速　↑　北投'){
      for(const s of [-1,1])solid('roadSign',x+s*9.7,z,.22,.22,5.8,7.73)
      solid('roadSign',x,z,19.5,.36,.23,14.225)
    }else if(label==='地下道　↓　車站'){
      for(const s of [-1,1])solid('roadSign',x+s*8.1,z,.27,.32,3.9,-.02)
      solid('roadSign',x,z,16.4,.4,.31,y+1.155)
    }else if(label==='象山　觀景臺'){
      for(const s of [-1,1])solid('roadSign',x+s*4,z,.24,.22,3.2,77)
    }
  }
  return signals
}
