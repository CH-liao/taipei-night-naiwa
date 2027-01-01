// Evaluate the same two travelling waves at both ends and both chines.
// Resolve height and slope in hull space without allocating four vectors.
export function swell(v,s,scale){
  const {sin,cos,min,atan}=Math
  const span=min(5,s.d*.38),beam=min(2.6,s.w*.42)
  const a=sin(v.yaw),b=cos(v.yaw)
  const phase=v.swell||0
  const wave=(x,z)=>sin(z*.394+x*.16+phase)+.41*sin(z*.72-x*.36-phase*2)
  const bow=wave(v.x+a*span,v.z+b*span),stern=wave(v.x-a*span,v.z-b*span)
  const port=wave(v.x-b*beam,v.z+a*beam),starboard=wave(v.x+b*beam,v.z-a*beam)
  return {heave:(bow+stern+port+starboard)*scale*.25,
    pitch:atan((bow-stern)*scale/(2*span)),bank:atan((starboard-port)*scale/(2*beam))}
}
