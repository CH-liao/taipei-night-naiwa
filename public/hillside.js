// Sample once while building the world. The solid and all four elevations use
// one foundation; neither server queries nor client frames rescan the roads.
const axes=[[0,1],[1,0],[0,-1],[-1,0]]
export function elevations(x,z,w,d,h,terrain,roads,spa=false){
  const top=terrain(x,z)+h
  let base=Infinity,best=Infinity,front=0
  const sides=axes.map(([nx,nz],i)=>{
    const span=nx?d:w,depth=nx?w:d,count=span>=18?5:3
    const a=x+nx*depth/2,b=z+nz*depth/2
    const grade=(u,t=.2)=>terrain(a+nz*u+nx*t,b-nx*u+nz*t)
    const floor=grade(0),width=span/count
    let nearest=500
    for(const r of roads){
      const dx=Math.max(r.x1,Math.min(r.x2,a))-a,dz=Math.max(r.z1,Math.min(r.z2,b))-b
      if(dx*nx+dz*nz>0)nearest=Math.min(nearest,Math.hypot(dx,dz)+.62*Math.abs(dx*nz-dz*nx))
    }
    const bays=Array.from({length:count},(_,j)=>{
      const u=(j-(count-1)/2)*width
      const heights=[grade(u),grade(u-width/2),grade(u+width/2)]
      base=Math.min(base,...heights,grade(u-width/2,0),grade(u+width/2,0))
      return {u,low:Math.min(...heights),high:Math.max(...heights)}
    })
    const score=(spa?i*500:nearest)+Math.abs(grade(-1)-grade(1))*25+Math.abs(grade(0,2)-floor)*15+Math.max(0,3.75+floor-top)*1000
    if(score<best){front=i;best=score}
    return {a,b,nx,nz,width,span,bays,floor}
  })
  return {base:base-.12,top,front,sides}
}

const iron=0x303843,cedar=0x74432f,linen=0xe4d6ba
const markets=['海味食堂','山城茶屋','花市','風鈴舖']
function showcase(type,put,u,y,w,seed){
  put(u,y+.78,w,.13,.33,cedar)
  for(let j=0;j<4;j++){
    const x=u+(j-1.5)*w*.206
    if(type===0){
      put(x,y+.9,.37,.09,.27,0xc2d8df)
      put(x,y+1,.29,.095,.16,j%2?0xff926e:0x90b4c4)
      put(x+.14,y+1.03,.062,.125,.11,iron)
    }else if(type===1){
      for(let k=0;k<2;k++){
        put(x,y+.97+k*.61,.26,.25,.18,[0x627e4a,0xcf9852,0x804b37][(seed+j+k)%3])
        put(x,y+1.115+k*.61,.27,.05,.2,linen)
      }
    }else if(type===2){
      put(x,y+.98,.29,.24,.24,0xba613e)
      put(x,y+1.27,.22,.4,.13,0x41845c)
      for(const s of [-1,1])put(x+s*.077,y+1.47+.08*s,.155,.16,.12,[0xffc14f,0xed89ab,0xfff0c7][(seed+j)%3])
    }else{
      const t=y+1.55+.19*(j%2)
      put(x,t,.025,1.03,.035,iron)
      put(x,t+.18,.26,.19,.212,j%2?0x68c6c3:0xee9a51)
      put(x,t-.38,.11,.32,.045,linen)
    }
  }
  if(type===1)put(u,y+1.38,w,.068,.28,cedar)
}

export function hillsideArt(a,k){
  const {x,z,w,d,label,facade:{sides,front,top}}=a
  const seed=Math.abs(Math.imul(x,397)^Math.imul(z,113))
  const shop=markets.indexOf(label),coast=label==='海風旅舍'||label==='更衣室'
  const spa=label==='石泉湯屋',trim=coast?linen:cedar
  const accent=shop>=0?[0xb2453d,0x547045,0xab627e,0x337997][shop]:coast?0x28758a:spa?0x503e32:[0x514146,0x763f32,0x43504b][seed%3]
  for(const [i,f] of sides.entries()){
    const {nx,nz,span,width}=f
    const at=(u,t)=>[f.a+nz*u+nx*t,f.b-nx*u+nz*t]
    function piece(u,y,l,h,d,c,t=.12,draw=k.detail){
      const [x,z]=at(u,t)
      draw(x,y,z,nx?d:l,h,nx?l:d,c)
    }
    const fill=(u,y,l,h,d,c)=>piece(u,y,l,h,d,c,.231)
    for(const [j,{u,low,high}] of f.bays.entries()){
      const door=i===front&&u===0
      const grade=door?f.floor:high,bottom=grade+.04
      const footing=Math.min(top-.21,high+.24)
      if(footing>low)piece(u,(low+footing)/2,width,footing-low+.18,.098,0x625d58,.026,k.box)
      const floors=Math.max(1,Math.floor((top-bottom+.32)/3))
      const rise=(top-bottom)/floors
      for(let r=0;r<floors;r++){
        const y=bottom+rise*r
        if(rise<1.74)continue
        const [px,pz]=at(u,.063)
        if(door&&!r){
          piece(0,y+1.14,1.83,2.36,.18,iron,.105,k.box)
          for(const side of [-1,1]){
            piece(side*.41,y+1.16,.76,2.17,.081,spa?cedar:0x235362,.218,k.box)
            piece(side*.088,y+1.04,.055,.48,.058,0xdeaa67,.293)
            piece(side*.94,y+1.16,.13,2.39,.22,trim)
          }
          const [sx,sz]=at(0,.43)
          const height=Math.min(.92,top-y-2.55)
          piece(0,y+2.41,Math.min(span-.36,5.4),.14,1.04,accent,.52,k.box)
          k.panel(sx,y+2.5+height*.5,sz,Math.min(span*.75,Math.max(3.18,height*5.7)),height,label,i*Math.PI/2,coast?'blue':'gold')
          piece(0,y+2.31,1.8,.043,.09,0xffce83,.27,k.light)
          continue
        }
        const store=shop>=0&&i===front&&!r
        const g=Math.min(2.8,rise-.22)
        if(!store){
          const tile=spa?35:coast?49:((seed+j+r+i)%3===0?41:50)
          k.bays.panel(tile,px,y+rise*.52,pz,nz,-nx,width-.14,g,(j+r+seed)%5===0?0xbebaba:0xfff2d8)
        }else{
          piece(u,y+1.41,width-.07,2.06,.14,0x183442,.081,k.box)
          showcase(shop,fill,u,y,width-.2,seed)
          for(let l=-2;l<=2;l++)piece(u+l*width/5,y+2.41,width/5,.18,.83,l%2?linen:accent,.45,k.box)
        }
        piece(u,y+(store?.49:rise*.52-g/2),width,.117,.24,trim)
        piece(u-width*.48,y+rise*.5,.097,rise,.104,trim)
        if(r&&coast&&i===front){
          piece(u,y+.14,width,.178,.75,linen,.38,k.box)
          piece(u,y+1.01,width,.077,.072,iron,.69,k.box)
          for(let l=-2;l<=2;l++)piece(u+l*width/5,y+.58,.064,.87,.055,iron,.69)
        }
      }
    }
    const h=top-f.bays[0].high
    if(h>1)piece(-span*.5+.16,top-h/2,.135,h,.15,iron,.158)
    piece(0,top-.08,span+.42,.185,.24,accent,.12,k.box)
  }
  if(coast||shop>=0){
    k.box(x,top+.09,z,w+.58,.19,d+.54,linen)
    if(coast)for(let j=-1;j<=1;j++)k.box(x+j*w*.22,top+.23,z,w*.21,.09,d*.44,0x274363)
    else for(let j=-2;j<=2;j++)k.detail(x+j*1.4,top+.2,z,.087,.109,d+.48,accent)
  }else{
    const pitch=.235+(seed%3)*.043
    for(const s of [-1,1]){
      k.incline(x,top+.13+d*Math.tan(pitch)/4,z+s*d*.25,w+.81,.22,(d/2+.51)/Math.cos(pitch),accent,s*pitch)
      k.tri([x+s*w/2,top,z-s*d/2],[x+s*w/2,top,z+s*d/2],[x+s*w/2,top+d*Math.tan(pitch)/2+.12,z],cedar)
    }
    k.box(x,top+.2+d*Math.tan(pitch)/2,z,w+.95,.19,.29,iron)
  }
}
