import {stuntLabels,stuntSurface,stuntWidth,stuntEdge} from './stunts.js'

const {PI,cos,sin,min}=Math
const hues=[0x70efff,0xffc86a,0x73efbe]

export function drawStunts(o,{quad,trackBox,light,panel,moving}){
  const {part,x,z,id}=o,c=hues[id]
  if(part==='entry'){
    for(const s of [-1,1]){
      panel(x+s*.36,8.2,z,17,1.74,s===o.lane.dir?stuntLabels[0]:stuntLabels[id+1],s*PI/2,'blue')
      light(x+s*.36,7.26,z,.08,.1,22.2,c)
      light(x,3.6,z+s*10.79,.19,7.2,.1,c)
    }
    return
  }
  if(part==='ring'){
    // The checkpoint is a projected light field, with no solid hoop
    // across the flight path. Its projector pads lie flush with the track.
    const r=4.25
    for(let i=0;i<32;i++){
      const a=i*PI/16,u=4.7+r*sin(a),v=z+r*cos(a)
      trackBox(x,u,v,.1,.096,.79,c,-a-PI/2,0,true)
      if(i%4===0)moving(x,u,v,.27,.24,.24,c,.54,1.75,i*.18)
      else light(x,u,v,.22,.167,.167,c)
    }
    for(const s of [-1,1]){
      const b=z+s*4.1
      light(x,(stuntSurface(x,b)??0)+.044,b,.9,.054,.35,c)
    }
    return
  }
  // Keep the edges of each texel band on the analytic shoulder breaks.
  // Each landing strip takes a separate streaming slice.
  const start=x-6,end=min(start+12,174)
  const level=(a,b)=>(stuntSurface(a,b)??0)+.015
  const stripe=(a,b)=>level(a,b)+.023
  for(let i=start;i<end;i++){
    const a=i+.5
    quad(a,z,1,2*stuntWidth,level,0x374454)
    for(const s of [-1,1]){
      quad(a,z+s*(stuntWidth+stuntEdge)/2,1,stuntEdge-stuntWidth,level,0x2c3743)
      quad(a,z+s*4,1,.14,stripe,c)
      if(i%4===0)light(a,level(a,z)+.064,z+s*3.84,.6,.078,.15,c)
      if(i%8<4)quad(a,z+s*3.58,1,.098,stripe,0xf2edde)
    }
  }
  if(end-start===12)for(const s of [-1,1]){
    for(let k=0;k<5;k++)quad(x+k*.3*o.lane.dir,z+s*(1.33-k*.28),.39,.37,stripe,c)
  }
}
