// World-space velocity, m/s. Use room time for both the obscuring volume
// and the smaller, cosmetic trails. Underground plumes stay local.
export function airflow(x,y,z,time,rain=0){
  if(y< -1)return {x:0,z:0}
  const phase=x*.004+z*.0021+time*.026
  const speed=(x< -1104?1.3:y>36?1:.57)*(1+rain*.86)
  return {x:speed*Math.cos(phase),z:speed*Math.sin(phase+.41)}
}
