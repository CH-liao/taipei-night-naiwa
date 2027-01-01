import {scenic} from './scenic-roads.js'
import {regionRoads} from './world-regions.js'

// Narrow phase uses a segment, not its bounding rectangle. A tyre can leave
// the shoulder halfway around a hairpin while the other three stay on it.
const grid=new Map(),cell=n=>Math.floor(n/24)
function put(x,z,u,v,r){
  const dx=u-x,dz=v-z
  const edge={x,z,dx,dz,inv:1/(dx*dx+dz*dz||1),r2:r*r}
  for(let i=cell(Math.min(x,u)-r);i<=cell(Math.max(x,u)+r);i++)
    for(let j=cell(Math.min(z,v)-r);j<=cell(Math.max(z,v)+r);j++){
      const key=i*512+j
      if(!grid.has(key))grid.set(key,[])
      grid.get(key).push(edge)
    }
}
for(const path of scenic)for(let i=1;i<path.length;i++)
  put(path[i-1].x,path[i-1].z,path[i].x,path[i].z,5)
for(const r of regionRoads)put(r.x1,r.z1,r.x2,r.z2,r.w/2)
export function paved(x,z){
  const list=grid.get(cell(x)*512+cell(z))
  if(list)for(const e of list){
    const a=x-e.x,b=z-e.z,t=Math.min(1,Math.max(0,(a*e.dx+b*e.dz)*e.inv))
    if((a-t*e.dx)**2+(b-t*e.dz)**2<=e.r2)return true
  }
  return false
}
