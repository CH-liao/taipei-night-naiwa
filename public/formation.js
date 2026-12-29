export const formation={hive:{duration:10,cooldown:18,count:4},mirage:{duration:5,cooldown:20,count:3}}
// Offsets are level in world space even while the pilot banks.
export function formationPoint(v,index){
  const t=formation[v.kind].duration-v.wingLeft
  const f=Math.min(1,t*2),a=index*Math.PI/2+t*.46+.78
  const drone=v.kind==='hive'
  const x=drone?Math.sin(a)*(7+6*f):(index-1)*(8+t*2)*f
  const z=drone?Math.cos(a)*(7+6*f):-(index===1?23:12)*f-t*1.6
  const y=drone?.65+.42*Math.sin(2*a):f*(index===1?4:1.6)
  return {x:v.x+x*Math.cos(v.yaw)+z*Math.sin(v.yaw),y:v.y+y,z:v.z+z*Math.cos(v.yaw)-x*Math.sin(v.yaw)}
}
