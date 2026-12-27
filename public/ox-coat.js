import * as T from 'three'

// One seamless 2K nap shared by the hands, head, torso and all limbs.
// Comb a field of short, tapered strokes over finer grain. The small
// variations in red are also the height input for Three's bump shading.
function comb(){
  const n=2048,mask=n-1
  const data=new Uint8Array(n*n*4),nap=new Uint8Array(n*n)
  let seed=3337
  const u=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  nap.fill(128)
  for(let i=0;i<208000;i++){
    const a=u()*n,b=u()*n,len=13+(u()*28|0)
    const slope=.46*Math.sin(.03067961576*a+.009203884*b)+u()*.43-.207
    const bend=u()*.26-.13,tone=u()*170-85
    for(let j=0;j<len;j++){
      const w=j/len,x=n+a+j*(slope+bend*w),row=((b-j)&mask)*n
      const k=row+(x&mask),l=row+((x+1)&mask),f=x-(x|0)
      const s=tone*4*w*(1-w)
      nap[k]=Math.min(255,Math.max(0,nap[k]+s*(1-f)))
      nap[l]=Math.min(255,Math.max(0,nap[l]+s*f))
      if(i<54000){
        const left=row+((x-1)&mask),right=row+((x+2)&mask)
        nap[left]=Math.min(255,Math.max(0,nap[left]+s*.61))
        nap[right]=Math.min(255,Math.max(0,nap[right]+s*.41))
      }
    }
  }
  for(let i=0;i<nap.length;i++){
    const a=(nap[i]-128)*.00225+u()*.097-.043,j=4*i
    data[j]=Math.min(255,210+151*a)
    data[j+1]=Math.max(37,102+149*a)
    data[j+2]=Math.max(3,11+31*a)
    data[j+3]=255
  }
  return data
}

let preparing,fur
function install(data){
  fur.map.image.data=data
  fur.map.needsUpdate=true
}

// Start before building the environment. The worker has no fetches,
// imports or account data. Single-threaded hosts use the identical comb.
export function prepareNap(){
  if(fur||preparing||typeof Worker==='undefined')return preparing
  preparing=new Promise(resolve=>{
    let url,job,timer,done=false
    function end(pixels){
      if(done)return
      done=true
      clearTimeout(timer)
      job?.terminate()
      if(url)URL.revokeObjectURL(url)
      install(pixels||comb())
      resolve()
    }
    try{
      const code='const bytes=('+comb.toString()+')();postMessage(bytes,[bytes.buffer])'
      url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
      job=new Worker(url)
      job.onmessage=e=>end(e.data)
      job.onerror=e=>{e.preventDefault();end()}
      timer=setTimeout(end,1650)
    }catch{queueMicrotask(()=>end())}
  })
  oxFur()
  return preparing
}

export function oxFur(){
  if(fur)return fur
  const map=new T.DataTexture(null,2048,2048)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter
  fur=new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:.00134,
    roughness:.936,metalness:0,color:0xffd88f,emissive:0x351903})
  fur.color.multiplyScalar(1.34)
  fur.name='ox-golden-nap'
  if(!preparing)install(comb())
  return fur
}

// Fur along the silhouette comes from the same indexed surface and binds
// to the same bones. Roots sit just below the skin, tips lean along grain.
export function fibres(g,number,scalp=false){
  const {position:p,color:c,uv,normal:n}=g.attributes
  const base=g.index.array,limit=scalp?68*44*6:base.length
  const a=Array.from(p.array),h=Array.from(n.array),b=Array.from(c.array),v=Array.from(uv.array)
  const tris=Array.from(base)
  let seed=42
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  for(let j=0;j<number;j++){
    const i=base[3*Math.floor(rng()*limit/3)+(rng()*3|0)]
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i)
    if(scalp&&(z>.071&&y<.116||y>.188||y<-.18)||Math.abs(ny)>.86)continue
    const angle=rng()-.5,tip=.002+.005*rng(),length=.007+.014*rng(),w=.0015+.003*rng()
    const tone=.74+rng()*.35,first=a.length/3
    const k=.011*(rng()-.5)
    for(let l=-1;l<=1;l++){
      const width=k+(l?l*w:angle*length),out=l?-.0016:tip
      const fall=l?0:length,lum=l?tone*.86:tone*1.22
      a.push(x+width*nz+nx*(out+ny*fall),y+out*ny-fall*(1-ny*ny),z-width*nx+nz*(out+ny*fall))
      h.push(nx,ny,nz)
      v.push(uv.getX(i)+width,uv.getY(i)-fall)
      b.push(c.getX(i)*lum,c.getY(i)*lum,c.getZ(i)*lum)
    }
    tris.push(first,first+1,first+2)
  }
  for(const [name,values] of Object.entries({position:a,normal:h,color:b,uv:v})){
    g.setAttribute(name,new T.Float32BufferAttribute(values,name==='uv'?2:3))
  }
  for(const morph of g.morphAttributes.position??[]){
    const data=new Float32Array(a.length);data.set(morph.array)
    morph.array=data;morph.count=a.length/3
  }
  g.setIndex(tris)
  return g
}
