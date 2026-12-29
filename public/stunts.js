// The two launch lanes oppose each other. No collider spans the runway:
// their grades are part of terrain contact, including the shoulder bevels.
const {abs,min,max,sin,PI}=Math
export const stuntLanes=[
  {z:-754,lip:58,dir:1,height:2.16,run:20,coast:26},
  {z:-708,lip:116,dir:-1,height:1.8,run:17,coast:21},
  {z:-731,dir:1,lip:null}
]
export const stuntLabels=['極限光軌  •  STUNT PARK','曲面飛跳台  01','反向飛跳台  02','連續波浪坡']
export const stuntEdge=10.8,stuntWidth=4.25
export const jumpGravity=15.8
export const inStuntPark=(x,z)=>x>=0&&x<=174&&z>=-765&&z<=-697

export function laneLevel(lane,x){
  if(lane.lip==null){
    const t=x-17
    return t>0&&t<140?1.16*sin(PI*t/28)**2:0
  }
  const d=(x-lane.lip)*lane.dir
  if(d<=-lane.run||d>=lane.coast)return 0
  const f=1+(d<0?d/lane.run:-d/lane.coast)
  return lane.height*f*f
}

export function stuntSurface(x,z){
  if(!inStuntPark(x,z))return
  for(const lane of stuntLanes){
    const offset=abs(z-lane.z)
    if(offset<=stuntEdge){
      const bevel=min(1,(stuntEdge-offset)/(stuntEdge-stuntWidth))
      return laneLevel(lane,x)*bevel
    }
  }
}

// Compute the actual lip crossing time inside this step. Sampling a grade
// difference would launch a frame early or late at different frame rates.
export function takeoff(old,v){
  for(const lane of stuntLanes){
    const {lip,z,dir,height,run}=lane
    if(lip==null||(v.x-old.x)*dir<=0||(old.x-lip)*dir>0||(v.x-lip)*dir<=0)continue
    const t=(lip-old.x)/(v.x-old.x),at=old.z+(v.z-old.z)*t
    if(abs(at-z)<=stuntWidth)return {x:lip,z:at,t,height,slope:2*height/run}
  }
}

export function installStunts({solid,decor}){
  const fixture=(x,z,w,d,h,y,paint)=>Object.assign(solid(x,z,w,d,h,y,'stunts'),{paint})
  for(const [id,lane] of stuntLanes.entries()){
    const {z,lip,dir}=lane
    // Short strips keep work interruptible during incremental streaming.
    for(let x=0;x<174;x+=12)decor.push({kind:'stunts',part:'road',lane,x:x+6,z,y:0,id})
    const x=dir===1?8:166
    for(const s of [-1,1])fixture(x,z+s*10.95,.48,.25,7.2,0,0x294454)
    fixture(x,z,.65,22.2,1.94,7.2,0x1f3645)
    decor.push({kind:'stunts',part:'entry',x,z,y:7.2,id,lane})
    if(lip!=null)decor.push({kind:'stunts',part:'ring',x:lip+dir*19,z,y:4.7,id})
  }
}
