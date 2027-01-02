// Clockwise plans in the XZ plane. A cut corner and a round corner share
// one continuous glass perimeter, a roof and real, horizontal terrace ledges.
const {min,max,round,hypot,abs}=Math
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

export function upperVolumes(b,plan,ground,metal,draw,facade){
  const {x,z,w,d,h,base,style}=b
  const {box,light,panel,cap,meta,strut}=draw,office=style==='glass'
  const y=base+ground,span=h-ground,family=plan.profile
  // The plinth and corner supports keep the original street envelope.
  box(x,base+ground/2,z,w-.228,ground,d-.228,metal)
  box(x,y-.103,z,w,.204,d,0x43535c)
  const colors=[0xf3f6ff,0x99bdc8,0xb4c7cb,0xe7dcca,0xc0cfdf]
  function band(outline,bottom,height,id,rows,trim){
    // The parcel edge can pass through air between twin towers or shops.
    // Select an actual flat street-facing strip on a single tier.
    if(facade&&height>=5.3){
      const nx=[0,1,0,-1][plan.front],nz=[1,0,-1,0][plan.front]
      for(let i=0;i<outline.length;i++){
        const [x0,z0]=outline[i],[x1,z1]=outline[(i+1)%outline.length]
        const width=(x1-x0)*nz-(z1-z0)*nx
        if(width<(office?2.9:5)||(x1-x0)*nx+(z1-z0)*nz!==0)continue
        const score=min(width,24)*min(height,14)+(bottom-base)*.1
        if(score<=(facade.score||0))continue
        Object.assign(facade,{score,x:(x0+x1)/2,z:(z0+z1)/2,w:width,h:height,base:bottom})
      }
    }
    if(draw.solid)return draw.solid(outline,bottom,height)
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
          const service=length>4&&pick%17===0
          const tile=length<3?47:service?51:office&&index%7===2?7:
            office&&index%5===1?54+plan.roof%2:style==='cinema'&&index%8===4?56:id
          panel(pick%2?tile:-tile,px,bottom+(row+.5)*pitch,pz,ux,uz,span,pitch,colors[pick%5])
          meta.upperRows++
        }
      }
      // A turned edge returns the parapet around the chamfers, including
      // the less visible rear of the block. No extra instanced material.
      panel(51,(a+u)*.5-uz*.025,bottom+height-.136,(c+v)*.5+ux*.025,
        ux,uz,length,.271,trim)
      // Trace the real tier corners, even on stepped and split crowns.
      // Printed LEDs stay flush to the glass and never span a sky opening.
      if(office&&length>4.8){
        const ink=plan.number%3===0?0xffbe59:0x64f0ff
        light(a,bottom+height*.5,c,.124,height-.16,.124,ink)
        if(height>13&&length>5.8&&(i+plan.number)%4===0){
          const h=min(height*.814,length*2.73,25),width=h*.25
          // Screen and illuminated returns stand clear of fins and planting.
          const inside=(a-b.x)*(-uz)+(c-b.z)*ux<0
          const reach=inside?.021:.79
          const x=(a+u)*.5-uz*reach,z=(c+v)*.5+ux*reach,level=bottom+height*.5
          const flat=abs(ux)>.999||abs(uz)>.999
          if(flat&&!inside)box(x+uz*.41,level,z-ux*.41,abs(ux)>.999?width+.12:.79,h+.16,abs(ux)>.999?.79:width+.12,0x233542)
          panel(60,x,level,z,ux,uz,width,h,0xffffff)
          for(const s of [-1,1])light(x+s*ux*width/2,level,z+s*uz*width/2,.092,h,.092,ink)
        }
      }
    }
    cap(outline,bottom+height,trim)
  }
  // Attach planters to a real flat side of this particular tier. Plans vary
  // in width, depth, position and cut corners. No use of the street envelope.
  function fins(outline,bottom,height,front,green){
    if(draw.solid)return
    const nx=[0,1,0,-1][front],nz=[1,0,-1,0][front]
    for(let i=0;i<outline.length;i++){
      const [x0,z0]=outline[i],[x1,z1]=outline[(i+1)%outline.length]
      const length=(x1-x0)*nz-(z1-z0)*nx
      if(length<2.16||(x1-x0)*nx+(z1-z0)*nz!==0)continue
      const u=(x0+x1)*.5,v=(z0+z1)*.5
      const mount=(fn,a,y,width,h,depth,distance,col)=>
        fn(u+a*nz+nx*distance,y,v-a*nx+nz*distance,nx?depth:width,h,nx?width:depth,col)
      const width=min(4.74,length*.7),a=(plan.number%2?1:-1)*(length-width)*.34
      const edge=green?width*.453:width*.21
      for(const s of [-1,1])mount(box,a+s*edge,bottom+height*.5,.176,height,.39,.146,green?0x54655c:0xc6ccca)
      if(green&&height>2.5){
        const n=min(4,max(1,round(height/7.4)))
        for(let k=0;k<n;k++){
          const y=bottom+(k+.45)*height/n-.68
          mount(box,a,y,width,.33,.64,.258,0x334140)
          mount(box,a,y+.59,width*.88,.93,.36,.3,k%2?0x41634d:0x325c49)
          for(const s of [-1,1])mount(draw.detail,a+s*width*.207,y+.91+s*.155,width*.391,.728,.27,.435,0x64855a)
          meta.planters++
        }
      }else mount(light,a+edge,bottom+height*.5,.057,height*.74,.046,.35,0xb7e0ea)
      return
    }
  }
  if(office){
    const rounded=family===0||family===3,front=plan.front,side=plan.number%2?1:-1
    const podium=min(span*.34,4.5+plan.roof*1.47)
    const tw=w-.14,td=d-.14,r=min(tw,td),top=base+h
    const start=y+podium,rise=top-start
    const tile=[6,48,7,47,48,6][family]
    const podiumR=r*[.22,.08,.26,.33,.175,.118][family]
    const baseLine=rim(x,z,tw,td,podiumR,rounded)
    band(baseLine,y,podium,[47,7,6,48,7,6][family],max(1,round(podium/6)),0xc3bfb2)
    // Projecting piers follow the actual bevels, tying the glazed lobby
    // to the first slab. The change of rhythm reads from the next block.
    for(let i=0;i<baseLine.length;i++){
      const [a,c]=baseLine[i],[u,v]=baseLine[(i+1)%baseLine.length]
      const length=hypot(u-a,v-c)
      if(length<4.8)continue
      const count=1+((i+family)%3),ux=(u-a)/length,uz=(v-c)/length
      for(let k=0;k<count;k++){
        const q=(k+.5)/count
        box(a+(u-a)*q,y+podium*.5,c+(v-c)*q,.395,podium,.395,metal)
      }
      panel(51,(a+u)*.5-uz*.077,y+.389,(c+v)*.5+ux*.077,ux,uz,length,.734,0x9face2)
    }
    meta.podiums++
    if(rounded)meta.curves++
    else meta.chamfers++
    // A tier is closed above and below so its projections have a soffit
    // when viewed looking up. All profiles remain inside the same solid.
    function tier(cx,cz,width,depth,bottom,end,radius,wall,curve=false,overhang=false){
      const outline=rim(cx,cz,width,depth,min(width,depth)*radius,curve)
      if(overhang)cap(outline,bottom,0x425460,true)
      band(outline,bottom,end-bottom,wall,max(1,round((end-bottom)/7.71)),0x9aadb2)
      meta.steps++
      return outline
    }
    function crown(cx,cz,a,b){
      // Trace the final terrace, even on asymmetrical stepped towers.
      if(!draw.solid){
        const tone=[0x69e0ea,0xffcf85,0x9cbbfd][plan.number%3]
        for(const s of [-1,1]){
          light(cx+s*a*.32,top+.045,cz,.09,.1,b*.6,tone)
          light(cx,top+.045,cz+s*b*.3,a*.64,.1,.09,tone)
        }
      }
      if(h>=71){
        // Use the final terrace, including the offset high return of a twin.
        // Only the mast is physical. Its segmented rings project into air.
        const radius=min(a,b)*.32,height=5.8+plan.roof*.95
        if(draw.solid)draw.solid(rim(cx,cz,.46,.46,0,false),top,height)
        else{
          const ink=plan.number%3===0?0xffbe59:0x64f0ff
          box(cx,top+height/2,cz,.46,height,.46,0x31525a)
          light(cx,top+height*.68,cz,.49,height*.64,.49,ink)
          for(let i=0;i<20;i++){
            const t=i*Math.PI/10,rx=Math.cos(t),rz=Math.sin(t)
            light(cx+radius*rx,top+height*.73,cz+radius*rz,
              .1+Math.abs(rz)*radius*.225,i%5?.097:.39,.1+Math.abs(rx)*radius*.225,ink)
          }
        }
      }
      return {x:cx,z:cz,w:a*.846,d:b*.846,base,h,style}
    }
    if(family===1||family===4){
      // The narrow axis of the opening faces the entrance. The two
      // independent returns enclose the slot even at long draw distances.
      const split=family===1,along=front%2===0
      const width=(along?tw:td)*.887,depth=(along?td:tw)*.82
      const gap=width*(split?.161:.199),leaf=(width-gap)*.5
      const cut=start+rise*(split?.09:.605)
      const linkY=split?start+rise*(.44+plan.roof*.04):top-min(5.9,rise*.128)
      function cross(a,c,p,q,low,high,rad,wall,overhang=false){
        return along?tier(x+a,z+c,p,q,low,high,rad,wall,false,overhang):
          tier(x+c,z+a,q,p,low,high,rad,wall,false,overhang)
      }
      if(!split)meta.openCrowns++
      else meta.twins++
      const trunk=cross(0,0,width,depth,start,cut,.11,split?47:6)
      if(!split)fins(trunk,start,cut-start,front,true)
      const offset=(gap+leaf)*.5
      for(const s of [-1,1]){
        const high=split?(s===side?top:top-rise*(.107+.021*plan.roof)):linkY
        const depthRatio=split&&s!==side?.75:.965
        const slab=cross(s*offset,0,leaf,depth*depthRatio,cut,high,.115,s===side?tile:7)
        fins(slab,cut,high-cut,s===side?front:(front+2)%4,split)
      }
      if(split){
        const linkH=min(3.8,rise*.134)
        const a=along?gap+.38:depth*.558,c=along?depth*.558:gap+.38
        const bridgeY=linkY+linkH*.5
        box(x,bridgeY,z,a,linkH,c,0x26485c)
        for(const s of [-1,1]){
          box(x,bridgeY+s*(linkH/2-.098),z,a+.106,.196,c+.106,0xabc6ca)
          panel(7,x+(along?0:s*(a*.5+.01)),bridgeY,z+(along?s*(c*.5+.01):0),
            along?s:0,along?0:-s,gap,linkH-.375,0xabc7da)
          const out=s*(depth*.279+.079)
          for(const leg of [-1,1]){
            const start=leg*gap*.51
            strut(x+(along?start:out),linkY+.067,z+(along?out:start),
              x+(along?0:out),linkY+linkH-.067,z+(along?out:0),.18,0xc6d9dd)
          }
        }
        meta.links++
        return along?crown(x+side*offset,z,leaf,depth):crown(x,z+side*offset,depth,leaf)
      }
      cross(0,0,width,depth*.97,linkY,top,.083,47,true)
      const braceH=min(3.23,(linkY-cut)*.521)
      for(const leg of [-1,1])for(const axis of [-1,1]){
        const start=leg*(gap*.5+.093),finish=leg*gap*.158,out=axis*depth*.271
        strut(x+(along?start:out),linkY-braceH,z+(along?out:start),
          x+(along?finish:out),linkY+.089,z+(along?out:finish),.319,0xf2cc8d)
      }
      return along?crown(x,z,width,depth*.97):crown(x,z,depth*.97,width)
    }

    // Staggered cantilever, stacked planted terraces, folded blade or
    // cylindrical setbacks. Tier intersections are always load bearing.
    const count=family===0?3:family===3?min(6,max(3,round(rise/10))):family===2?3:4
    let bottom=start,result
    for(let i=0;i<count;i++){
      const q=i/(count-1),last=i===count-1
      const end=last?top:start+rise*((i+1)/count)**(family===5?.68:family===2?1.27:1)
      let a,c,ox,oz,rad
      if(family===0){
        a=.912-.22*q;c=.91-.13*q;ox=side*(.5-a/2)*.58;oz=0;rad=.411
        meta.lanterns++
      }else if(family===2){
        a=[.81,.623,.735][i];c=[.78,.745,.846][i]
        ox=side*[-.052,-.165,.095][i];oz=[.055,-.083,.038][i];rad=.151
        if(last){
          // Transfer the projecting edge of the upper block back into
          // the narrower shaft, leaving both side elevations open.
          const foot=x+side*tw*.132,head=x+side*tw*.401
          for(const s of [-1,1]){
            const anchor=z+td*(s*.156-.051)
            strut(foot,bottom-min(7.22,rise*.201),anchor,head,bottom+.152,anchor,.493,0xe0ded3)
          }
          meta.overhangs++
        }
      }else if(family===3){
        a=.941-.414*q;c=.933-.275*q;ox=side*(.936-a)*.455;oz=(.93-c)*.36;rad=.199
        meta.terraces++
      }else{
        a=.901-.386*q;c=.782-.128*q
        ox=side*(.915-a)*.472;oz=-.089+.151*q;rad=.285-.145*q
        meta.blades++
      }
      const cx=x+tw*ox,cz=z+td*oz,t=tw*a,depth=td*c
      const outline=tier(cx,cz,t,depth,bottom,end,rad,i===1&&family!==3?48:tile,rounded,family===2||family===5)
      const orientation=family===3?3-side:front
      fins(outline,bottom,end-bottom,orientation%4,family===3)
      if(family===5||family===0)fins(outline,bottom,end-bottom,(front+2)%4,false)
      if(last)result=crown(cx,cz,t,depth)
      bottom=end
    }
    return result
  }
  // Attached shophouses follow the long street axis. Walls use different
  // depths and parapet heights; each return closes its own narrow roof.
  const along=plan.front%2===0,count=(along?w:d)>20?3:2
  const cinema=style==='cinema',nx=[0,1,0,-1][plan.front],nz=[1,0,-1,0][plan.front]
  for(let i=0;i<count;i++){
    const center=(i+.5)/count-.5,n=(i+family)%count
    const height=span*(1-(.067+.019*plan.roof)*n)
    const inset=.26+min(1.35,span*.061)*n
    const shift=.34*inset*(n%2?1:-1)
    const cx=x+(along?w*center:0)+nx*shift,cz=z+(along?0:d*center)+nz*shift
    const a=along?w/count-.055:w-inset,breadth=along?d-inset:d/count-.055
    const curve=n===0&&(family===1||family===3)
    const radius=curve?min(a,breadth)*.283:n===0?.531:0
    const outline=rim(cx,cz,a,breadth,radius,curve)
    const tile=cinema?[4,50,49,1,0,5][(family+i)%6]:[48,49,0,1,50,3][(family+i)%6]
    const width=along?a:breadth,length=along?breadth:a
    const setback=n===1&&height>10
    if(setback){
      // A short pair of terraces breaks up the rear as well as the street.
      const mid=height*(.41+.065*plan.roof)
      band(outline,y,mid,tile,max(1,round(mid/6.68)),metal)
      const c=rim(cx,cz,along?a-.55:a*.754,along?breadth*.754:breadth-.55,.74,false)
      band(c,y+mid,height-mid,cinema?4:7,max(1,round((height-mid)/6.68)),metal)
      meta.steps++
    }else band(outline,y,height,tile,max(1,round(height/6.68)),metal)
    const scale=setback?.744:curve?.801:.886
    box(cx,y+height+.182,cz,a*scale,.372,breadth*scale,0x535961)
    if((plan.roof+i)%2===0)draw.solar(cx,y+height+.367,cz,a*.62,breadth*.57)
    else box(cx,y+height+.798,cz,a*.541,.877,breadth*.336,metal)
    if(!draw.solid&&!cinema)light(cx,y+height+.39,cz,a*.67,.08,.13,0x8fd7eb)
    if(curve)meta.scallops++
    if(n===0){
      // Deep theatrical proscenium at the front. Stair and louvred
      // service bay stand on the same unit at the opposite end.
      const span=min(width-radius*2-.1,5.24)
      const trim=cinema?0x853147:0x596067
      const level=y+height*.535
      function strip(fn,offset,bottom,run,width,h,d,color){
        fn(cx+nz*offset+nx*run,bottom,cz-nx*offset+nz*run,along?width:d,h,along?d:width,color)
      }
      const front=length*.5
      for(const s of [-1,1]){
        strip(box,s*span*.454,level,front-.037,.238,height*.908,.328,trim)
        if(cinema)strip(light,s*span*.454,level,front+.149,.086,height*.69,.05,0xffb164)
      }
      const lintel=y+height*.934
      strip(box,0,lintel,front-.01,span,.779,.415,trim)
      if(cinema){
        panel(46,cx+nx*(front+.208),lintel,cz+nz*(front+.208),nz,-nx,span*.939,.323,0xffffff)
        // A warm bulb marquee hugs each old shop's own recessed lintel.
        for(let i=-3;i<=3;i++)
          strip(light,i*span*.136,lintel+.331,front+.227,.178,.118,.1,i%2?0xffb768:0xff6f73)
        const ad=61+plan.number%3,ink=[0xffae5a,0x62ebf4,0xff7955][ad-61]
        const ledWidth=min(span*.672,height*.18)
        const bottom=y+height*.063,run=front+.503
        const rows=height>20?2:1,displayH=min(height*.8/rows,ledWidth*4.5)
        for(let k=0;k<rows;k++){
          const level=bottom+displayH*(.5+k)
          strip(box,0,level,run-.269,ledWidth+.065,displayH-.064,.51,0x2e3649)
          panel(61+(ad-61+k)%3,cx+nx*run,level,cz+nz*run,nz,-nx,ledWidth,displayH-.13,0xffffff)
          strip(light,0,level+displayH/2-.062,run,ledWidth,.074,.066,ink)
        }
      }
      const rear=length*.5+.088
      strip(box,0,level,-rear,span*.48,height*.912,.421,0x545964)
      panel(53,cx-nx*(rear+.223),level,cz-nz*(rear+.223),-nz,nx,span*.416,height*.815,0xdedfe2)
      meta.portals++
    }
    meta.rowHouses++
    if(n)meta.steps++
  }
}
