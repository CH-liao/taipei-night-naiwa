export const formation={hive:{duration:10,cooldown:23,count:4},mirage:{duration:30,cooldown:10,count:3}}
// Offsets are level in world space even while the pilot banks.
export function formationPoint(v,index){
  const t=Math.min(v.kind==='mirage'?5:10,formation[v.kind].duration-v.wingLeft)
  const f=v.kind==='mirage'?1:Math.min(1,t*2),a=index*Math.PI/2+t*.46+.78
  const drone=v.kind==='hive'
  const x=drone?Math.sin(a)*(10.5+9*f):(index-1)*(11+t*.8)*f
  const z=drone?Math.cos(a)*(10.5+9*f):-(index===1?23:12)*f-t*1.6
  const y=drone?.975+.63*Math.sin(2*a):f*(index===1?4:1.6)
  return {x:v.x+x*Math.cos(v.yaw)+z*Math.sin(v.yaw),y:v.y+y,z:v.z+z*Math.cos(v.yaw)-x*Math.sin(v.yaw)}
}
