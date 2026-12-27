// Clockwise plans in the XZ plane. A cut corner and a round corner share
// one continuous glass perimeter, a roof and real, horizontal terrace ledges.
const {min,max,round,hypot}=Math
const arc=[[0,1],[.5,.8660254],[.8660254,.5],[1,0]]
function rim(x,z,w,d,r,rounded){
  const points=[],a=w/2,c=d/2
  if(!r)return [[x-a,z+c],[x+a,z+c],[x+a,z-c],[x-a,z-c]]
  for(let j=0;j<4;j++){
    const sx=j<2?1:-1,sz=j===0||j===3?1:-1
    for(let n=0;n<4;n+=rounded?1:3){
      const v=arc[j%2?3-n:n]
      points.push([x+sx*(a-r+r*v[0]),z+sz*(c-r+r*v[1])])
    }
  }
  return points
}

export function upperVolumes(b,plan,ground,metal,draw){
  const {x,z,w,d,h,base,style}=b
  const {box,light,panel,cap,meta}=draw,office=style==='glass'
  const y=base+ground,span=h-ground,family=plan.profile
  // The plinth and corner supports keep the original street envelope.
  box(x,base+ground/2,z,w-.228,ground,d-.228,metal)
  box(x,y-.103,z,w,.204,d,0x43535c)
  const colors=[0xf3f6ff,0x99bdc8,0xb4c7cb,0xe7dcca,0xc0cfdf]
  function band(outline,bottom,height,id,rows,trim){
    const pitch=height/rows
    for(let i=0;i<outline.length;i++){
      const [a,c]=outline[i],[u,v]=outline[(i+1)%outline.length]
      const length=hypot(u-a,v-c),ux=(u-a)/length,uz=(v-c)/length
      const count=max(1,round(length/(office?12:10)))
      const span=length/count
      for(let n=0;n<count;n++){
        const px=a+ux*span*(n+.5),pz=c+uz*span*(n+.5)
        const index=plan.number+n*17+i*11
        for(let row=0;row<rows;row++){
          const pick=index+row*7
          const tile=length<3?47:pick%13===0?51:id
          panel(pick%2?tile:-tile,px,bottom+(row+.5)*pitch,pz,ux,uz,span,pitch,colors[pick%5])
          meta.upperRows++
        }
      }
      // A turned edge returns the parapet around the chamfers, including
      // the less visible rear of the block. No extra instanced material.
      panel(51,(a+u)*.5-uz*.025,bottom+height-.136,(c+v)*.5+ux*.025,
        ux,uz,length,.271,trim)
    }
    cap(outline,bottom+height,trim)
  }
  if(office){
    const rounded=family===0||family===3,cut=family===2||family===4
    const podium=min(span*.34,4.5+plan.roof*1.47)
    const tw=w-.14,td=d-.14,r=min(tw,td)
    band(rim(x,z,tw,td,r*(rounded?.19:.127),rounded),y,podium,47,1,0xc3bfb2)
    meta.podiums++
    if(rounded)meta.curves++
    else meta.chamfers++
    const steps=span>39?3:2
    let start=y+podium,crown
    for(let i=0;i<steps;i++){
      const last=i+1===steps
      const stop=last?base+h:start+(base+h-start)/(steps-i)*1.21
      const q=i/(steps-1),inset=r*(.044+.044*q)
      const sx=cut?.71:rounded?.94:.82,sz=family===1?.72:.935
      const t=tw*sx-inset,depth=td*sz-inset
      const cx=x+(family%2?1:-1)*(tw-t)*.27,cz=z+(family===1?(td-depth)*.295:0)
      const radius=min(t,depth)*(rounded?.247:cut?.135:.056)
      const outline=rim(cx,cz,t,depth,radius,rounded)
      if(last)crown={x:cx,z:cz,w:t*.872,d:depth*.872,base,h}
      band(outline,start,stop-start,[6,48,7,47,48,6][family],max(1,round((stop-start)/7.71)),0xa4b3b6)
      if(rounded||i===0)for(const s of [-1,1])
        light(cx+s*(t/2-radius),start+.14,cz+depth*.5,.16,.126,.157,0x96cbe9)
      meta.steps++
      start=stop
    }
    // A vertical escape core with a glazed link traverses the setback.
    const side=family%2?-1:1,cx=x+side*tw*.424
    const top=y+span*(.76+.035*(family%4))
    const coreZ=z+(plan.roof%2?1:-1)*d*.17
    const length=top-y-podium
    box(cx,y+podium+length*.5,coreZ,tw*.128,length,d*.26,metal)
    panel(51,cx+side*tw*.065,y+podium+length*.5,coreZ,0,-side,d*.182,length,0xd4d4cd)
    for(let n=0;n<2;n++){
      const a=y+podium+length*(.26+n*.42)
      box(cx-side*tw*.108,a,coreZ,tw*.24,1.85,d*.224,0x2d4c60)
      box(cx-side*tw*.108,a+.955,coreZ,tw*.25,.102,d*.234,0x8f9ca3)
    }
    return crown
  }
  // Attached shophouses follow the long street axis. Walls use different
  // depths and parapet heights; each return closes its own narrow roof.
  const along=plan.front%2===0,count=(along?w:d)>20?3:2
  for(let i=0;i<count;i++){
    const center=(i+.5)/count-.5,n=(i+family)%count
    const height=span*(1-.107*n)
    const inset=.26+min(.93,span*.04)*n
    const cx=x+(along?w*center:0),cz=z+(along?0:d*center)
    const a=along?w/count-.055:w-inset,breadth=along?d-inset:d/count-.055
    const outline=rim(cx,cz,a,breadth,n===0?.531:0,false)
    const tile=style==='cinema'?[4,50,49,1,0,5][(family+i)%6]:[48,49,0,1,50,3][(family+i)%6]
    band(outline,y,height,tile,max(1,round(height/6.68)),metal)
    box(cx,y+height+.19,cz,a*.917,.372,breadth*.85,0x535961)
    if((plan.roof+i)%2===0)draw.solar(cx,y+height+.38,cz,a*.62,breadth*.57)
    else box(cx,y+height+.797,cz,a*.541,.877,breadth*.336,metal)
    meta.rowHouses++
    if(n)meta.steps++
  }
}
