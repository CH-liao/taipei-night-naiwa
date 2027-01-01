// The grid remains the trunk network. These shortcuts use sampled curves
// shared by steering, the minimap, paving and foliage exclusion.
function curve(knots){
  const road=[]
  for(let i=1;i<knots.length;i++){
    const a=knots[i-2]??knots[0],b=knots[i-1],c=knots[i],d=knots[i+1]??c
    const n=Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/3)
    for(let j=0;j<n;j++){
      const t=j/n
      const at=k=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*(b[k]-c[k])+d[k]-a[k])))
      road.push({x:at(0),z:at(1)})
    }
  }
  road.push({x:knots.at(-1)[0],z:knots.at(-1)[1]})
  return road
}
export const scenic=[
  curve([[1008,578],[1092,606],[1268,610],[1310,645],[1268,677],[1170,678],[1122,664],[1082,686],[1088,706],[1170,749],[1312,780],[1376,858]]),
  curve([[1008,1120],[1116,1148],[1250,1144],[1305,1176],[1234,1205],[1220,1227],[1285,1230],[1376,1248]]),
  curve([[-960,-1408],[-936,-1361],[-927,-1246],[-927,-1180],[-862,-1162],[-832,-1120]])
]
export function nearScenic(x,z,r=11){
  if(x< -980||x> -810&&x<990||x>1400||z>1270||z< -1430)return false
  return scenic.some(road=>road.some(p=>Math.abs(x-p.x)<r&&Math.abs(z-p.z)<r))
}
export function layScenic(art,height,add,crossesRoad){
  for(const road of scenic){
    const joints=road.map(({x,z},i)=>{
      const a=road[i-1]??road[i],b=road[i+1]??road[i]
      const angle=Math.atan2(b.z-a.z,b.x-a.x)
      return t=>{
        const u=x-t*Math.sin(angle),v=z+t*Math.cos(angle)
        return [u,height(u,v)+.16,v]
      }
    })
    for(let i=1;i<road.length;i++){
      const {x,z}=road[i]
      const bands=[[-5.6,-5,0x877865],[-5,-4.65,0x343938],[-4.65,-4.5,0xffedc8],[-4.5,-.09,0x353b42],[-.09,.09,i%4<2?0xf3b849:0x353b42],[.09,4.5,0x353b42],[4.5,4.65,0xffedc8],[4.65,5,0x343938],[5,5.6,0x877865]]
      const strips=bands.map(([a,b,c])=>[joints[i-1](a),joints[i-1](b),joints[i](b),joints[i](a),c])
      // Follow the actual edge normals through hairpins. Leave the
      // shoulder flush and both lanes clear for overtaking.
      for(const side of [-1,1]){
        const u=side*5.63,v=side*6.06
        strips.push([joints[i-1](u),joints[i-1](v),joints[i](v),joints[i](u),i%5?0x484a43:0x373834])
      }
      art('switchback',x,z,0,{strips})
      if(i%5===0&&i>8&&i<road.length-8){
        const [u,y,v]=joints[i](6.1)
        if(crossesRoad(u,v,1.5))continue
        add(u,v,.24,.24,1,y-.22,0x85847d)
        art('marker',u,v,y)
      }
    }
  }
}
