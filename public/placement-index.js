// Temporary broad phase for placement, after the map's rollback passes.
// Footprints are immutable here, but each accepted prop appends a solid.
// Read that tail on the next query so a new neighbour cannot be missed.
export function placementIndex(solids){
  const cells=new Map()
  let count=0
  const cell=n=>Math.floor(n/24)
  // The 4 km world spans fewer than 256 columns, including negative x.
  const key=(i,j)=>j*256+i
  return (x,z,rx,rz,check)=>{
    while(count<solids.length){
      const b=solids[count],u=b.w/2,v=b.d/2
      const left=cell(b.x-u),right=cell(b.x+u),bottom=cell(b.z+v)
      for(let j=cell(b.z-v);j<=bottom;j++)for(let i=left;i<=right;i++){
        const k=key(i,j),list=cells.get(k)
        if(list)list.push(count)
        else cells.set(k,[count])
      }
      count++
    }
    // Round outward at tile seams. Only the caller's exact predicate
    // determines contact, including height, clearance and strict edges.
    const left=cell(x-rx-1e-7),right=cell(x+rx+1e-7)
    const top=cell(z-rz-1e-7),bottom=cell(z+rz+1e-7)
    if(left===right&&top===bottom){
      const list=cells.get(key(left,top))
      if(list)for(const i of list)if(check(solids[i]))return true
      return false
    }
    // Preserve Array.some order and test each multi-cell solid only once.
    const candidates=[]
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      const list=cells.get(key(i,j))
      if(list)for(const id of list)candidates.push(id)
    }
    candidates.sort((a,b)=>a-b)
    for(let i=0;i<candidates.length;i++){
      const id=candidates[i]
      if(id!==candidates[i-1]&&check(solids[id]))return true
    }
    return false
  }
}
