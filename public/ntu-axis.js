// Campus metre coordinates preserve the existing route and walking solver.
// The game shortens the avenue and moves the gatehouse outside the central
// driving corridor. The masonry, lamps and four separate piers stay solid.
const {cos,sin,PI}=Math
const brick=0x995038,stone=0xc8b491,slate=0x4c5e62
const sides=[-1,1]
export const palmPositions=Array.from({length:30},(_,i)=>i*8-64)
  .filter(x=>x!==96).map(x=>x+Math.sign(x-96)*Math.max(0,3-Math.abs(x-96)/8))
export function installAxis({build,feature,hall,stairs,schools}){
  const hidden=(...args)=>Object.assign(build(...args),{hidden:true})
  const gates=[]
  for(const side of sides){
    const wall=hidden(-73,516+side*14.5,1.6,7.2,2.77)
    const lodge=hidden(-70.54,wall.z,3.32,4.85,3.16)
    const eave=build(-70.43,lodge.z,3.54,5.32,.28,3.16,slate)
    const piers=[]
    for(const [v,size,h] of [[9.65,2.5,4.12],[19.1,2,3.29]]){
      const p=hidden(-73,516+side*v,size,size,h)
      const lamp=hidden(p.x,p.z,.87,.87,1.42,h)
      piers.push({p,lamp})
    }
    gates.push({wall,piers,lodge,eave,side})
  }
  feature('gates',-73,516,{gates})

  // Axis markers at 8 m centres. The last two bays on each approach
  // tighten to 7 m so even the crowns sit clear of the full cross street.
  // Two radial volumes follow the drooping skirt and upper fan.
  function foliage(x,z,r,base,h,n=8){
    const b=hidden(x,z,2*r,2*r,h,base)
    b.cuts=[];b.rim=[]
    for(let i=0;i<n;i++){
      const t=i*2*PI/n,nx=cos(t+PI/n),nz=sin(t+PI/n)
      b.rim.push([x+r*cos(t),z+r*sin(t)])
      b.cuts.push({nx,nz,k:x*nx+z*nz+r*cos(PI/n)})
    }
    return b
  }
  for(const s of sides)for(const x of palmPositions){
    const z=516+9*s,h=16.8+1.31*sin(x*.21+s)+.39*cos(x*.458+s)
    const b=hidden(x,z,.48,.48,h)
    const radius=3.79+.093*cos(x+s)
    const skirt=foliage(x,z,radius/cos(PI/16),h-1.91,2.59,16)
    const fan=foliage(x,z,3.59,h+.68,.83,16)
    const beds=sides.map(t=>hidden(x+1.74*t,z,2.67,.93,.48))
    feature('palm',x,z,{s,b,h,radius,skirt,fan,beds})
  }
  // Two smaller shade trees frame Fu Bell while leaving the centreline
  // to the bell and the surrounding photo walk open.
  const grove=sides.map(s=>{
    const x=30+s*4.93,z=534.27,h=3.16+.18*s
    return {s,bed:hidden(x,z,1.82,3.31,.38),trunk:hidden(x,z,.393,.393,h-.38,.38),
      shade:foliage(x,z,2.36,h,3.39)}
  })
  feature('paving',30,516,{grove})

  // Four floors below a recessed fifth floor. The central western gable
  // projects 4 m beyond the reading rooms. The tower is on the north wing.
  const b=hall(241,516,62,84,19.2,56,schools.library,-2)
  b.ntuLibrary=true
  const fifth=build(240,516,60,78,4.8,b.h,brick)
  const portal=build(208,516,4,34,24,0,brick)
  const wings=sides.map(s=>build(209,516+32.5*s,2,15,19.2,0,brick))
  const gable=[]
  for(let i=0;i<9;i++)gable.push(hidden(224,516,36,34-3.7*i,.56,24+i*.56))
  const tower=build(220,487,9.6,9.6,11.6,24,brick)
  const cornice=build(220,487,10.18,10.18,.56,35.6,stone)
  const spire=[]
  for(let i=0;i<9;i++)spire.push(hidden(220,487,10.18-i*1.1,10.18-i*1.1,.64,36.16+.64*i))
  const tip=build(220,487,.24,.24,1.39,41.92,slate)

  const {start,end,count,d,rise,z}=stairs,top=count*rise,steps=[]
  for(let i=0;i<count;i++)steps.push(build(start+i+.5,z,1,d,(i+1)*rise,0,stone,'step'))
  const width=end-start-count,landing=build(end-width/2,z,width,d,top,0,stone,'step')
  const columns=[]
  for(let i=-3;i<=3;i++)if(i)columns.push(build(203,z+(i-Math.sign(i)*.5)*5,.84,.84,7,top,stone))
  const canopy=build(landing.x,z,width,d,.8,top+7,brick)
  feature('library',239,z,{b,top,steps,landing,columns,canopy,portal,wings,fifth,gable,tower,cornice,spire,tip})
}
