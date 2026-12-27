// Median-split, immutable AABB tree. A leaf references the original walls;
// the drawing, ballistic and camera models never carry separate copies.
export function buildWallTree(boxes){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,y0=Infinity,y1=-Infinity
  for(const b of boxes){
    x0=Math.min(x0,b.x-b.w/2);x1=Math.max(x1,b.x+b.w/2)
    z0=Math.min(z0,b.z-b.d/2);z1=Math.max(z1,b.z+b.d/2)
    y0=Math.min(y0,b.base);y1=Math.max(y1,b.base+b.h)
  }
  const node={x:(x0+x1)/2,z:(z0+z1)/2,w:x1-x0,d:z1-z0,base:y0,h:y1-y0}
  if(boxes.length<=8)node.leaf=boxes
  else{
    const k=node.w>node.d?'x':'z',mid=boxes.length>>1
    boxes.sort((a,b)=>a[k]-b[k])
    node.a=buildWallTree(boxes.slice(0,mid))
    node.b=buildWallTree(boxes.slice(mid))
  }
  return node
}
