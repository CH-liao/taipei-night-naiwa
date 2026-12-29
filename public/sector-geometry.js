import * as T from 'three'

// Stream indexed normals and bounds in chunks. Large station platforms,
// foliage and sports meshes used to finish in one uninterruptible pass.
export function* surfaceGeometry(g,packed=false){
  const p=g.attributes.position.array,idx=g.index.array
  const normals=new Float32Array(p.length)
  for(let start=0;start<idx.length;start+=6144){
    const end=Math.min(idx.length,start+6144)
    for(let i=start;i<end;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
      const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2]
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
      const x=dy*w-dz*v,y=dz*u-dx*w,z=dx*v-dy*u
      normals[a]+=x;normals[a+1]+=y;normals[a+2]+=z
      normals[b]+=x;normals[b+1]+=y;normals[b+2]+=z
      normals[c]+=x;normals[c+1]+=y;normals[c+2]+=z
    }
    yield
  }
  const out=packed?new Int8Array(p.length):normals
  const box=new T.Box3(),point=new T.Vector3()
  for(let start=0;start<p.length;start+=6144){
    const end=Math.min(start+6144,p.length)
    for(let i=start;i<end;i+=3){
      box.expandByPoint(point.fromArray(p,i))
      const x=normals[i],y=normals[i+1],z=normals[i+2]
      const scale=(packed?127:1)/(Math.sqrt(x*x+y*y+z*z)||1)
      out[i]=packed?Math.round(x*scale):x*scale
      out[i+1]=packed?Math.round(y*scale):y*scale
      out[i+2]=packed?Math.round(z*scale):z*scale
    }
    yield
  }
  g.setAttribute('normal',new T.BufferAttribute(out,3,packed))
  const centre=box.getCenter(new T.Vector3())
  let radius2=0
  for(let i=0;i<p.length;i+=3){
    radius2=Math.max(radius2,point.fromArray(p,i).distanceToSquared(centre))
    if(i%12288===0)yield
  }
  g.boundingSphere=new T.Sphere(centre,Math.sqrt(radius2))
}
