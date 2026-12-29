// Median-split, immutable AABB tree. Only leaves retain references. Working
// arrays are released after construction, including on the server.
export function buildWallTree(boxes){
  const n=boxes.length,indices=new Uint32Array(n),scratch=new Uint32Array(n)
  const xs=new Float64Array(n),zs=new Float64Array(n),bounds=new Float64Array(n*6)
  for(let i=0;i<n;i++){
    const b=boxes[i],j=i*6
    indices[i]=i
    xs[i]=b.x;zs[i]=b.z
    bounds[j]=b.x-b.w/2;bounds[j+1]=b.x+b.w/2
    bounds[j+2]=b.z-b.d/2;bounds[j+3]=b.z+b.d/2
    bounds[j+4]=b.base;bounds[j+5]=b.base+b.h
  }
  // Stable ties preserve traversal order at shared faces, including the
  // identity of a destructible post at exactly the same hit distance.
  function sort(lo,hi,axis){
    if(hi-lo<2)return
    const mid=(lo+hi)>>>1
    sort(lo,mid,axis);sort(mid,hi,axis)
    if(axis[indices[mid-1]]<=axis[indices[mid]])return
    let i=lo,j=mid,k=lo
    while(i<mid&&j<hi)scratch[k++]=axis[indices[i]]<=axis[indices[j]]?indices[i++]:indices[j++]
    while(i<mid)scratch[k++]=indices[i++]
    for(let m=lo;m<k;m++)indices[m]=scratch[m]
  }
  function split(lo,hi,sorted){
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,y0=Infinity,y1=-Infinity
    for(let i=lo;i<hi;i++){
      const j=indices[i]*6
      x0=Math.min(x0,bounds[j]);x1=Math.max(x1,bounds[j+1])
      z0=Math.min(z0,bounds[j+2]);z1=Math.max(z1,bounds[j+3])
      y0=Math.min(y0,bounds[j+4]);y1=Math.max(y1,bounds[j+5])
    }
    const node={x:(x0+x1)/2,z:(z0+z1)/2,w:x1-x0,d:z1-z0,base:y0,h:y1-y0}
    if(hi-lo<=8){
      node.leaf=[]
      for(let i=lo;i<hi;i++)node.leaf.push(boxes[indices[i]])
    }else{
      const axis=node.w>node.d?xs:zs,mid=(lo+hi)>>>1
      if(axis!==sorted)sort(lo,hi,axis)
      node.a=split(lo,mid,axis)
      node.b=split(mid,hi,axis)
    }
    return node
  }
  return split(0,n)
}
