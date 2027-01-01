// Address-level detailing in the same solid batches as the facade. Work in
// frontage coordinates so returns, end caps and plumbing face the street.
export function elevation({x,z},type){
  let k=Math.imul(Math.round(x*100),0x85ebca6b)^Math.imul(Math.round(z*100),0x27d4eb2d)
  k=Math.imul(k^k>>>16,0x7feb352d)
  const id=(k^k>>>15)>>>0
  return {side:id&1?1:-1,rhythm:2+(id>>>1)%4,span:.22+(id>>>5)%21*.011,
    edge:.19+(id>>>10)%10*.012,finish:(id>>>14)%5,wear:(id>>>18)%5,
    shape:(id>>>22)%3+(type==='brick'?0:type==='tower'?3:6)}
}

const stone=[0xbfb4a1,0xd6c1a5,0x92837c,0x948779,0xb79c80]
const metal=[0x668287,0x556577,0x467577,0x9ba4a4,0x626c71]
export function frontage(b,type,put,fine=put){
  const {h,w,base=0}=b
  if(h<5.3||w<(type==='tower'?2.9:5))return
  const {side,rhythm:n,edge,span,finish,shape,wear}=elevation(b,type)
  const d=Math.min(7,w*span)
  const a=side*Math.min(w*edge,(w-d)*.5-.21),top=h+base
  const trim=(type==='tower'?metal:stone)[finish]
  const shade=0x303d45,brass=0xba9056
  const y=top-.55
  // A deep shadow under every head. A second skin above street level leaves
  // the door aperture, storefront signs and collision footprint unchanged.
  put(a,y-.26,d+.09,.12,.14,shade,.066)
  if(shape<3){
    // Stepped brick cornice with glazed tile keys or a pair of returns.
    for(let j=0;j<2+shape;j++){
      const width=d*(1-j*.18)
      put(a,y+j*.195,width,.23,.28,0x834637,.095)
      put(a,y+.118+j*.195,width+.08,.065,.33,trim,.115)
    }
    for(let j=0;j<n;j++)fine(a+d*((j+.5)/n-.5),y,.155,.22,.094,brass,.25)
  }else if(shape<6){
    // Projecting sun blades terminate in a deep brow or a stepped crown.
    const len=Math.min(h*.49,14)
    for(let j=0;j<n;j++){
      const u=j/(n-1),drop=len*(shape===3?1:shape===4?.59+.41*u:1-.55*Math.abs(2*u-1))
      const l=a+(u-.5)*d
      put(l,top-drop/2,.13,drop,.43,trim,.162)
      fine(l+side*.044,top-drop/2,.035,drop,.027,0xd2e3de,.382)
    }
    put(a,top-.14,d+.3,.18,.48,shade,.219)
  }else{
    // Apartment service balconies with a slatted screen and wall-set cooler.
    const depth=shape===6?.38:shape===7?.52:.64
    put(a,y-.07,d+.14,.16,depth+.06,trim,depth*.45)
    put(a,y+.4,d,.072,.063,shade,depth-.04)
    for(let j=0;j<=n;j++)fine(a+(j/n-.5)*d,y+.175,.042,.46,.043,shade,depth-.04)
    const u=a+side*(d*.5-.37)
    fine(u,y+.234,.57,.43,.27,0xc2c4b9,.135)
    for(let j=-1;j<=1;j++)fine(u,y+.235+j*.087,.439,.043,.021,shade,.278)
  }
  const pipe=-side*(w*.5-.24-edge)
  const len=h-3.7
  fine(pipe,top-len/2,.083,len,.091,trim,.064)
  for(let j=0;j<2;j++)fine(pipe,top-len*(.18+j*.67),.163,.083,.126,shade,.065)
  for(let j=0;j<wear;j++){
    const stain=.11+.089*((j*7+finish)%4)
    fine(pipe+side*(.082+j*.057),top-.35-stain/2,.054,stain,.017,0x766a57,.012)
  }
}
