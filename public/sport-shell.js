// Shared geometry in local metres, +Z forward. A central spine and two
// separated wheel pods leave real space above the tunnels and wishbones.
const samples=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const mix=(a,b,k)=>a+(b-a)*k
const {abs,min,max}=Math

export const spines={
  // [z, half width, bottom, crown]
  gt1:[[-2.43,.31,.26,.63],[-2.16,.46,.13,.75],[-1.47,.53,.102,.83],[-.6,.56,.088,.81],
    [.4,.556,.085,.75],[.93,.51,.091,.699],[1.42,.377,.12,.586],[1.81,.305,.157,.478],
    [2.12,.275,.172,.365],[2.36,.219,.194,.253],[2.43,.181,.181,.223]],
  f1:[[-2.41,.106,.23,.495],[-1.78,.192,.15,.627],[-1.16,.323,.096,.746],[-.61,.422,.091,.819],
    [.25,.447,.088,.78],[.61,.395,.101,.735],[1.21,.252,.222,.656],[1.79,.187,.223,.538],
    [2.32,.128,.182,.366],[2.62,.102,.15,.216],[2.706,.091,.14,.163]]
}
export const gtFender=[[-2.405,.742,.284,.59],[-2.17,.753,.277,.752],[-1.72,.791,.239,.842],
  [-1.47,.81,.22,.86],[-1.16,.78,.246,.814],[-.79,.721,.289,.69],[-.41,.747,.251,.592],
  [.308,.745,.245,.562],[.77,.756,.256,.663],[1.14,.782,.244,.801],[1.52,.812,.217,.852],
  [1.818,.795,.228,.809],[2.12,.737,.286,.622],[2.328,.763,.247,.338],[2.42,.803,.212,.158]]
export const gtRoof=(f,z)=>[f*.354,1.13-.046*abs(f)**3-.164*(z+.185)**2,z]
const roofBands=[]
for(let i=0;i<16;i++)for(let j=0;j<12;j++){
  const f=i/8-1,z0=-.48+.85*j/12,z1=z0+.85/12
  const [x0,y]=gtRoof(f,z0),[x1,h]=gtRoof(f+.125,z0)
  roofBands.push({x0,x1,z0,z1,y,dx:(h-y)/(x1-x0),dz:(gtRoof(f,z1)[1]-y)/(z1-z0)})
}
export function gtScreen(f,t){
  const [x,y,z]=gtRoof(f,.37)
  return [mix(x,.493*f,t),mix(y,.615+.087*f*f,t)+.036*Math.sin(Math.PI*t),
    mix(z,1.419-.393*f*f,t)+.065*(1-f*f)*Math.sin(Math.PI*t)]
}
function panel(rows){
  const n=rows[0].length,points=rows.flat().map(p=>p.map(Math.fround)),indices=[]
  for(let i=n;i<points.length;i++)if(i%n)indices.push(i-n-1,i-1,i,i-n-1,i,i-n)
  const bounds=i=>[min(...points.map(p=>p[i])),max(...points.map(p=>p[i]))]
  const [l,r]=bounds(0),[base,top]=bounds(1),[a,b]=bounds(2)
  return {points,indices,box:{x:(l+r)*.5,w:r-l,z:(a+b)*.5,d:b-a,base,h:top-base}}
}
const closed=[panel(samples(10,t=>samples(16,f=>gtScreen(2*f-1,t))))]
for(const s of [-1,1])closed.push(panel(samples(10,t=>samples(10,u=>{
  const [x,y,z]=gtScreen(s,t),ceiling=gtRoof(s,mix(-.48,.37,u))[1]
  return [mix(s*(.354+.152*t),x,u)+s*.04*Math.sin(t*Math.PI)*Math.sin(u*Math.PI),
    mix(mix(ceiling,.771,t),y,u),mix(-.48-.18*t,z,u)]
}))))
const open=[]
export const prototypePanes=kind=>kind==='gt1'?closed:open

// Clip a ray against convex, linearly varying trapezoidal cross-sections.
// The opening above the driver's shoulders stays unobstructed.
export function tracePrototype(o,d,kind){
  let hit=Infinity,lo,hi
  function inside(gap,slope){
    if(abs(slope)<1e-9)return gap>=0
    if(slope>0)lo=max(lo,-gap/slope)
    else hi=min(hi,-gap/slope)
    return lo<=hi
  }
  function span(z0,z1,left,right,bottom,top,dl=0,dr=0,db=0,dt=0){
    lo=0;hi=hit
    const dz=o.z-z0
    if(inside(dz,d.z)&&inside(z1-o.z,-d.z)&&
       inside(o.x-left-dl*dz,d.x-dl*d.z)&&inside(right-o.x+dr*dz,dr*d.z-d.x)&&
       inside(o.y-bottom-db*dz,d.y-db*d.z)&&inside(top-o.y+dt*dz,dt*d.z-d.y))hit=lo
  }
  const gt=kind==='gt1'
  if(abs(o.x*d.z-o.z*d.x)>3)return hit
  const sections=spines[kind]
  for(let i=1;i<sections.length;i++){
    const [a,w,b,h]=sections[i-1],[z,r,l,t]=sections[i],k=1/(z-a)
    span(a,z,-w,w,b,h,(w-r)*k,(r-w)*k,(l-b)*k,(t-h)*k)
  }
  if(gt){
    // The roof is separable in x and z. Clip against its exact sloping
    // stations, including the 14 mm lining and the drop at the outer edge.
    for(const panel of roofBands){
      const {x0,x1,z0,z1,dx,dz,y}=panel
      lo=0;hi=hit
      const h=o.y-y-(o.x-x0)*dx-(o.z-z0)*dz,rate=d.y-d.x*dx-d.z*dz
      if(inside(o.x-x0,d.x)&&inside(x1-o.x,-d.x)&&inside(o.z-z0,d.z)&&
        inside(z1-o.z,-d.z)&&inside(-h,-rate)&&inside(h+.014,rate))hit=lo
    }
    span(-1.99,-.48,-.33,.33,.71,.806,0,0,0,.205)
    span(-2.16,-.59,-.014,.014,.754,.761,0,0,0,.244)
    span(-2.46,-2.135,-.99,.99,1.06,1.15)
    span(-2.44,2.47,-1.016,1.016,.071,.104)
    for(const s of [-1,1])for(let i=1;i<gtFender.length;i++){
      const [a,x,w,h]=gtFender[i-1],[z,u,r,t]=gtFender[i],k=1/(z-a)
      const dx=s*(u-x)*k,dw=(r-w)*k
      span(a,z,s*x-w,s*x+w,.109,h,dx-dw,dx+dw,0,(t-h)*k)
    }
  }else{
    span(-2.704,-2.156,-.719,.719,.855,1.028)
    span(-1.79,-.55,-.15,.15,.54,.653,0,0,0,.445)
    span(-1.464,.58,-.823,.823,.098,.628)
    span(2.131,2.713,-.98,.98,.066,.132)
    span(.586,.772,-.013,.013,.739,1.091,0,0,0,-1.99)
    for(const s of [-1,1]){
      for(const [x,w,z] of [[.858,.32,1.66],[.812,.41,-1.8]]){
        span(z-.355,z+.355,s*x-w/2,s*x+w/2,.012,.706)
      }
      span(-.54,.41,s*.415-.034,s*.415+.034,1.005,1.068,0,0,.08,.08)
      span(1.28,1.965,s*.472-.201,s*.472+.201,.241,.422)
    }
  }
  return hit
}
