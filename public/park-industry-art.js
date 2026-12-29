import * as T from 'three'

const {PI,sin,cos}=Math,turn=PI*2,sides=[-1,1]
const steel=0x455667,ink=0x1f2b42,metal=0xa0b2bc,frame=0x353055
const cyan=0x65f5ff,pink=0xff659e,gold=0xffca66,ivory=0xffedc9,green=0x71ffd4
const paints=[0xb6473b,0x2d668d,0xe38730,0x317961],pearls=[cyan,pink,gold,green]

// Articulated objects use the same simulation clock as the trains. The
// static parts continue through the ordinary streamed district batches.
function movingBatch(kit,name,count,material,x,z,r,color,update){
  const mesh=new T.InstancedMesh(kit.shared.cube,material,count)
  const bounds=new T.Sphere(new T.Vector3(x,3,z),r)
  mesh.name=name
  mesh.boundingSphere=bounds
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const tint=new T.Color()
  for(let i=0;i<count;i++)mesh.setColorAt(i,tint.setHex(color(i)))
  function tick(t,view,rear){
    if(view&&!view.intersectsSphere(bounds)&&!rear?.intersectsSphere(bounds))return
    update(mesh,t)
    mesh.instanceMatrix.needsUpdate=true
  }
  tick(0)
  kit.group.add(mesh)
  kit.animate(tick)
}

function carousel({x,z,b,crown,rails,text},kit){
  const {round,arc,trackBox,light,quad,box}=kit
  quad(x,z,21,21,-.021,0x36455b)
  round(x,b.h/2,z,b.w,b.h,b.d,frame)
  for(const [i,p] of crown.entries()){
    round(x,p.base+p.h/2,z,p.w,p.h,p.d,i%2?0x883050:0x493d80)
  }
  for(let i=0;i<24;i++){
    const a=i*turn/24,u=sin(a),v=cos(a),c=pearls[i%4]
    // Gold leaf rim, scalloped valance and radial light ribs.
    for(const y of [.31,1.14,4.92,5.68]){
      trackBox(x+7.79*u,y,z+7.79*v,2.068,.1,.2,y>4?gold:c,0,a,true)
    }
    arc(x+7.71*u,5.31,z+7.71*v,1.55,.52,.22,i%2?0x753d78:0xc14b63,a)
    light(x+7.83*u,5.31,z+7.83*v,.25,.25,.25,c)
    trackBox(x+4*u,6.78,z+4*v,.113,.105,7.98,c,.346,a,true)
    arc(x+7.7*u,.71,z+7.7*v,.11,.79,.28,0xc8934e,a)
    trackBox(x+1.39*u,3,z+1.39*v,.12,3.71,.11,i%3?gold:cyan,0,a,true)
  }
  for(const s of sides){
    box(x,5.31,z+s*7.73,6.2,.93,.6,frame)
    kit.panel(x,5.31,z+s*8.04,6.14,.85,text,s<0?PI:0)
  }
  for(const p of rails){
    arc(p.x,2,p.z,p.span,.12,.16,0xc8934e,p.angle)
    trackBox(p.x,1.46,p.z,p.span,.085,.11,cyan,0,p.angle,true)
    for(const d of [-1.86,0,1.86])arc(p.x+d*cos(p.angle),1.55,p.z-d*sin(p.angle),.093,.84,.12,frame,p.angle)
  }
  // Horses face the tangent. Keep the brass rods plumb while the saddles
  // oscillate in opposite phases, independent of frame rate.
  const horses=10,parts=[],body=new T.Matrix4(),tmp=new T.Matrix4(),size=new T.Vector3()
  function part(x,y,z,w,h,d,tint,angle=0){
    const m=new T.Matrix4().makeRotationZ(angle).scale(size.set(w,h,d)).setPosition(x,y,z)
    parts.push({m,tint})
  }
  part(0,0,0,1.61,.59,.49)
  part(.65,.48,0,.42,1,.43,undefined,-.41)
  part(1.02,.87,0,.77,.35,.4,undefined,-.26)
  part(.79,1.13,0,.19,.32,.31,ink,-.16)
  part(.49,.65,0,.18,.86,.46,0x685097,-.4)
  part(1.22,.78,0,.08,.39,.42,0xc63e61,-.26)
  part(-.94,-.24,0,.29,1.01,.23,0x685097,-.48)
  part(-.08,.26,0,.73,.21,.62,0xb72755)
  part(-.08,.39,0,.61,.11,.5,0x614234)
  for(const s of sides){
    part(.93,.93,s*.206,.093,.094,.025,ink)
    for(const k of sides){
      const angle=k*s*.57
      part(k*.58,-.5,s*.18,.19,.82,.17,undefined,angle)
      part(k*.58+.39*sin(angle),-.85,s*.18,.25,.18,.19,ink,angle)
    }
  }
  const stride=parts.length+1
  movingBatch(kit,'neon-carousel',horses*stride,kit.shared.wall,x,z,7.5,i=>{
    const coat=[ivory,0xf4b25a,0x98daef,0xf798ac,0xa1e3c6][Math.floor(i/stride)%5]
    return i%stride===0?gold:parts[i%stride-1].tint??coat
  },(mesh,t)=>{
    for(let i=0;i<horses;i++){
      const a=turn*(i/horses+t/22),r=i%2?5.78:3.99
      const u=x+r*sin(a),v=z+r*cos(a)
      const y=2.69+.36*sin(t*1.93+i*PI)
      body.makeRotationY(a).setPosition(u,y,v)
      mesh.setMatrixAt(i*stride,tmp.makeScale(.061,3.74,.061).setPosition(u,3.02,v))
      for(let j=0;j<parts.length;j++)mesh.setMatrixAt(i*stride+j+1,tmp.multiplyMatrices(body,parts[j].m))
    }
  })
}

function fountain({x,z,b},kit){
  const {round,trackBox,arc,quad}=kit
  quad(x,z,28,21,-.024,0x45536d)
  round(x,.345,z,b.w,b.h,b.d,0xc7c2bf)
  round(x,.656,z,14.1,.086,14.1,0x267eaa)
  for(let i=0;i<24;i++){
    const a=turn*i/24,u=sin(a),v=cos(a)
    arc(x+8.9*u,.001,z+8.9*v,.42,.04,2.3,i%2?0x928e9f:0xb7ad95,a)
    trackBox(x+7.45*u,.63,z+7.45*v,1.9,.134,.31,i%2?cyan:ivory,0,a,true)
  }
  const m=new T.Matrix4()
  movingBatch(kit,'pulse-fountain',37,kit.shared.glow,x,z,7.1,
    i=>i===36?ivory:i<24?cyan:i%2?pink:gold,(mesh,t)=>{
      for(let i=0;i<37;i++){
        const a=i*turn/(i<24?24:12),r=i===36?0:i<24?5.8:3.2
        const h=i===36?4.58+1.3*cos(t*3):.75+(i<24?1.56:2.83)*(.5+.5*sin(t*3-3*a))**2
        const d=i===36?.42:.116
        mesh.setMatrixAt(i,m.makeScale(d,h,d).setPosition(x+r*sin(a),.69+h/2,z+r*cos(a)))
      }
    })
}

// Move the warning lens in and out of its opaque hood. This uses the
// existing sector clock and a single emissive batch at all distances.
function beacon(x,y,z,{box,moving}){
  box(x-.125,y,z,.47,.32,.42,ink)
  box(x+.03,y-.12,z,.69,.09,.32,steel)
  moving(x,y,z,.2,.24,.24,0xff462c,.277,1.58,x+z)
}

function plant(a,kit){
  const {part,b,x,z,text,feet}=a,{box,round,beam,detail,panel,light,quad}=kit
  const {w,h,d,base}=b,y=base+h/2,top=base+h
  if(part==='container'){
    box(x,y,z,w,h,d,paints[a.color])
    for(const s of sides){
      const v=z+s*d/2,u=x+s*w/2
      for(let j=-6;j<=6;j++)detail(x+j*.574,y,v,.101,h-.2,.098,0x41505d)
      for(const k of sides){
        box(x,y+k*(h/2-.07),v,w,.14,.16,steel)
        detail(u,y,z+k*.72,.12,2.34,.085,metal)
        detail(u,y,z+k*1.44,.14,2.34,.085,metal)
        detail(x+k*3.45,base+.34,v,.31,.133,.12,ivory)
      }
    }
    return
  }
  if(part==='gantry'||part==='pipe'){
    const pipe=part==='pipe',paint=pipe?steel:0xef9d29
    for(const p of feet){
      box(p.x,p.h/2,z,p.w,p.h,p.d,paint)
      for(let i=0;i<4;i++)detail(p.x,.32+i*.34,z,p.w+.04,.13,p.d+.04,i%2?ink:gold)
    }
    if(pipe){
      for(const s of sides){
        round(x,y,z+.5*s,w,.63,.63,s>0?metal:0x3a8996,true)
        for(const k of sides)box(x,y+k*.96,z+s*1.15,w,.28,.28,steel)
        for(let i=0;i<12;i++){
          const x0=x-w/2+i*w/12
          beam(x0,y+(i%2?.96:-.96),x0+w/12,y+(i%2?-.96:.96),z+s*1.15,.136,0x9a805b)
        }
      }
      light(x,base+.06,z,w,.115,.29,cyan)
      for(let i=-2;i<=2;i++)box(x+i*6,base+.28,z,.26,.23,d,metal)
    }else{
      box(x,y,z,w,h,d,paint)
      for(const s of sides){
        box(x,y,z+s*1.6,w-.12,.56,.05,0x30343e)
        light(x,y,z+s*1.638,w-.41,.098,.06,gold)
        detail(x+.83*s,base-.65,z,.062,1.3,.062,steel)
      }
      box(x,base-1.425,z,2.53,.25,.75,0xcd6133)
      beacon(x+3.72,top+.16,z,kit)
    }
    return
  }
  if(a.shell){
    round(x,y,z,w,h,d,steel)
    const gas=part==='gasTank'
    for(const [i,p] of a.shell.entries()){
      round(x,p.base+p.h/2,z,p.w,p.h,p.d,gas?(i===5||i===6?0x327e96:0xaac3c5):0x738c98)
    }
    if(!gas)for(const u of [1.03,4.63,7.92])round(x,u,z,6.13,.21,6.13,u>7?gold:steel)
    for(const f of a.rails){
      for(const u of [.35,.97])box(x,u,f.z,f.w,.09,f.d,0xe6a93c)
      for(let i=-2;i<=2;i++)detail(x+i*1.84,.54,f.z,.09,1.08,.11,0xb0782e)
    }
    for(const s of sides){
      round(x+s*3.42,2.525,z,.24,3.35,.24,steel)
      light(x+s*3.42,2.525,z+.117,.11,3.27,.04,cyan)
      round(x+s*3.12,4.2,z,.82,.25,.25,metal,true)
    }
    round(x,a.rig[2].base+.205,z,1.41,.41,1.41,steel)
    beacon(x,8.58,z,kit)
    return
  }
  if(part==='mast'){
    round(x,y,z,w,h,d,steel)
    box(x,8.195,z,2.52,.29,.76,ink)
    for(const s of sides)light(x+s*.73,8.02,z,.85,.13,.59,ivory)
    return
  }
  if(part==='charger'){
    box(x,y,z,w,h,d,steel)
    quad(x,z,w,6,.01,0x455859)
    for(const p of feet){
      box(p.x,p.h/2,z,p.w,p.h,p.d,ink)
      box(p.x,1.15,z,.71,1.98,.85,0x9cb8b8)
      light(p.x,1.58,z+.429,.53,.42,.045,green)
      quad(p.x,z,.14,6,.023,green)
    }
    for(let i=-3;i<=3;i++)for(const s of sides)box(x+i*1.1,top,z+s*1.28,1.035,.12,2.48,0x21486d)
    panel(x,y,z+d/2+.015,2.4,.39,text)
    return
  }
  const server=part==='server'
  box(x,y,z,w,h,d,server?ink:0x858786)
  for(const s of sides){
    const v=z+s*d/2
    box(x,2.08,v,w-.24,1.72,.09,server?steel:0x284961)
    if(server){
      for(let i=-9;i<=9;i++){
        detail(x+i*.39,2.08,v+s*.068,.15,1.93,.134,ink)
        if(i%2===0)light(x+i*.39,2.05,v+s*.144,.046,1.56,.071,cyan)
      }
    }else{
      for(const k of sides)box(x+k*1.06,2.08,v,.1,1.76,.23,ivory)
      box(x+s*w/2,2,z,.12,1.76,3.32,0x376078)
    }
    box(x,top-.1,v,w,.2,.22,steel)
    panel(x,top-.571,v+s*.062,server?4.23:2.56,.72,text,s<0?PI:0)
  }
}

function stall({x,z,text,part,i=0},kit){
  const {box,round,light,detail,panel}=kit
  const ticket=part==='ticket',tone=ticket?gold:pearls[(i+1)%4]
  const w=ticket?4.7:4.2,d=ticket?3.2:2.86,h=ticket?3.9:3.6
  box(x,.55,z,w,1.1,d,frame)
  box(x,1.13,z,w,.12,d,ivory)
  box(x,1.93,z-d/2+.09,w,1.48,.18,0x394d65)
  box(x,h-.46,z,w,.92,d,frame)
  for(const s of sides){
    const v=z+s*(d/2+.03)
    panel(x,h-.46,v,w-.39,.72,text,s>0?0:PI)
    for(const k of sides)box(x+k*(w/2-.08),1.94,z+s*(d/2-.08),.14,1.8,.14,steel)
    light(x,.89,v,w,.072,.066,tone)
    light(x,h-.07,v,w,.09,.09,tone)
    box(x+s*w/2,2.08,z,.095,1.21,d-.36,0x31556b)
  }
  for(let j=-4;j<=4;j++)box(x+j*w/9,h,z,w/9,.158,d,j%2?tone:ivory)
  // Booth windows, a balloon rack and distinct counters for the foods.
  if(ticket){
    for(const s of sides){
      box(x+s*1.12,1.98,z+1.44,2.12,1.25,.09,0x2f5564)
      light(x+s*1.12,1.4,z+1.5,.83,.19,.15,gold)
      round(x+s*1.12,1.86,z+1.51,.36,.35,.09,steel)
    }
  }else if(i===2||i===1||i===5){
    for(let j=-2;j<=2;j++){
      const u=x+j*.63,m=2.25+.17*(j%2)
      detail(u,(m+1.19)/2,z,.043,m-1.19,.043,ivory)
      round(u,m,z,.59,.73,.59,pearls[(j+i+4)%4])
      light(u-.109,m+.13,z+.27,.09,.19,.04,ivory)
    }
  }else{
    for(let j=-3;j<=3;j++){
      const u=x+j*.46
      box(u,1.46,z+.53,.4,.55,.4,i===3?pearls[(j+4)%4]:0xcd4050)
      if(i===3){
        detail(u,1.5,z+.53,.055,.59,.438,gold)
        detail(u,1.5,z+.53,.437,.058,.438,gold)
      }else{
        for(const s of sides)detail(u+s*.094,1.46,z+.735,.074,.53,.03,ivory)
        round(u,1.74,z+.53,.47,.18,.47,gold)
      }
    }
  }
}

export function drawParkIndustry(a,kit){
  if(a.zone==='industry')return plant(a,kit)
  const {x,z,part,b,i}=a,{box,quad,detail,light,tri,round}=kit
  if(part==='carousel')return carousel(a,kit)
  if(part==='fountain')return fountain(a,kit)
  if(part==='stall'||part==='ticket')return stall(a,kit)
  if(part==='arch'){
    for(const [i,p] of a.segments.entries()){
      const u=p.x,y=p.base+p.h/2
      box(u,y,z,p.w,p.h,p.d,frame)
      for(const s of sides){
        light(u,y,z+s*.593,.91,p.h-.21,.065,pearls[Math.min(i,15-i)%4])
        light(u,p.base+p.h,z+s*.48,p.w,.116,.31,gold)
      }
    }
    return
  }
  if(part==='walkway'){
    const {w,d}=a,across=w>d,run=across?w:d,width=across?d:w
    const band=(s,t,length,depth,y,c)=>quad(x+(across?t:s),z+(across?s:t),across?length:depth,across?depth:length,y,c)
    const y=across?-.043:-.036
    band(0,0,run,width,y,across?0x53687d:0x655b72)
    for(const s of sides){
      band(s*(width/2-.36),0,run,.68,y+.001,0x40495d)
      band(s*(width/2-.66),0,run,.09,y+.002,across?0x97d5db:0xd698a7)
      for(let p=3;p<run;p+=6)band(s*(width/2-.27),p-run/2,1.72,.14,y+.003,0xe4c384)
    }
    return
  }
  if(part==='paving'){
    quad(x,z,4.9,8.6,-.016,i%2?0x5a486d:0x3d5268)
    // Eight-point terrazzo stars. The central asphalt and lane markings
    // remain clear between the two bands of paving.
    for(let k=0;k<16;k++){
      const point=j=>{
        const a=j*PI/8,r=j%2?.8:j%4?1.43:2.17
        return [x+r*cos(a),.022,z+r*sin(a)]
      }
      tri([x,.022,z],point(k+1),point(k),k%2?ivory:pearls[i%4])
    }
    for(const s of sides)quad(x+s*2.34,z,.11,8.6,.019,pearls[i%4])
  }else if(part==='guide'){
    round(x,.94,z,.46,1.88,.46,ink)
    for(const y of [.19,1.31,1.62])light(x,y,z,.423,.1,.423,pearls[i%4])
  }else if(part==='fence'){
    for(let k=-3;k<=3;k++)box(x+1.48*k,.6,z,.12,1.2,.18,frame)
    for(const y of [.23,1.13])light(x,y,z,b.w,.093,.15,y<1?pink:cyan)
  }else if(part==='bench'){
    for(const s of sides)box(x+s*1.47,.216,z,.18,.43,.7,steel)
    for(const v of [-.21,0,.21])box(x,.48,z+v,3.6,.11,.19,0xad7252)
    box(x,.75,z-.32,3.6,.5,.094,0xc58857)
    light(x,.39,z+.32,3.46,.052,.07,gold)
  }else if(part==='garden'){
    box(x,.315,z,b.w,b.h,b.d,frame)
    box(x,.67,z,b.w-.13,.37,.99,0x387158)
    for(let j=-3;j<=3;j++)detail(x+j*.32,.91+.06*(j%2),z+sin(j*4)*.25,.195,.19,.23,j%2?0xf4ac8e:0xe087c2)
  }
}
