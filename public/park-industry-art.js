import * as T from 'three'
import {parkPrints as print,fountainPhase} from './park-industry.js'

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
  // Only the decorative carousel and the fountain use this path.
  // Passenger rides keep their exact simulation transforms every frame.
  let last=-Infinity
  function tick(t,view,rear,eye,pressure){
    if(view&&!view.intersectsSphere(bounds)&&!rear?.intersectsSphere(bounds)){
      last=-Infinity
      return
    }
    if(eye&&eye.distanceToSquared(bounds.center)>90*90&&Math.abs(t-last)<(pressure?.125:.08))return
    last=t
    update(mesh,t)
    mesh.instanceMatrix.needsUpdate=true
  }
  tick(0)
  kit.group.add(mesh)
  kit.animate(tick)
}

// Cast stone rings, granite setts, brass inlay and a drain surrounding
// each attraction. Contact darkens beneath the overhang.
function court(x,z,warm,{round,arc,trackBox}){
  const trim=warm?0x69413e:0x274f61
  const rings=[[25.2,0x4a5055],[24.6,trim],[22.9,warm?0xb89c78:0x879c9e],
    [18.3,warm?0x856d59:0x586f74],[17.1,0x393f46],[16.7,0x232c35],[16.4,0x494945],[16.15,0x202831]]
  for(const [i,[d,c]] of rings.entries())round(x,-.024+i*.004,z,d,.008,d,c)
  for(let j=0;j<12;j++){
    const a=(j+.5)*turn/12,u=sin(a),v=cos(a)
    for(let k=-2;k<=2;k++){
      const dx=k*1.22
      arc(x+11.46*u+dx*v,-.008,z+11.46*v-dx*u,1.17,.016,.56,k===0?0xe0c49a:k%2?0x60626b:trim,a)
    }
    for(const k of [-1,0,1]){
      arc(x+9.96*u+1.705*k*v,-.004,z+9.96*v-1.705*k*u,.049,.017,2.22,0x4e5057,a)
      arc(x+8.159*u+1.39*k*v,.009,z+8.159*v-1.39*k*u,1.25,.018,.127,0x17212a,a)
    }
    trackBox(x+11.45*u,.004,z+11.45*v,.93,.018,.072,warm?0xffbe68:0x8cdded,0,a,true)
  }
}

function guardArt(rails,{arc,trackBox},warm){
  for(const p of rails){
    const {x,z,span,base,h,angle}=p,top=base+h
    const bronze=warm?0xb18649:0x778789,baluster=warm?0x443650:0x324b53
    // Crown rail, lower rub strip and a centre ribbon on paired posts.
    arc(x,top-.066,z,span+.024,.132,.226,bronze,angle)
    arc(x,base+.109,z,span,.16,.174,baluster,angle)
    arc(x,base+h*.56,z,span,.07,.106,baluster,angle)
    trackBox(x,top-.159,z,span,.042,.155,warm?0xffdf99:0x8ce9ee,0,angle,true)
    for(let i=0;i<10;i++){
      const d=span*(i/10-.5),u=x+d*cos(angle),v=z-d*sin(angle)
      if(i%5===0){
        arc(u,base+h/2,v,.146,h,.28,bronze,angle)
        arc(u,base+.17,v,.213,.34,.331,baluster,angle)
      }else arc(u,base+h/2,v,.039,h-.18,.059,baluster,angle)
    }
  }
}

function carousel({x,z,b,crown,rails,text},kit){
  const {round,arc,trackBox,light,quad,box}=kit
  court(x,z,true,kit)
  round(x,b.h/2,z,b.w,b.h,b.d,0x52353e)
  round(x,1.13,z,15.2,.058,15.2,0xac7147)
  for(const [d,c] of [[13,0x663835],[12.76,0xb58456],[7.32,0x71413c],[7.11,0x9d6b46]]){
    round(x,1.16+(14-d)*.002,z,d,.016,d,c)
  }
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
    // Tapered canopy panels with exposed rafters and marquee bulbs.
    for(let j=0;j<3;j++){
      const r=2.39+2.17*j
      trackBox(x+r*u,8.49-.34*r,z+r*v,r*.286,.13,2.376,i%2?0x9d354a:0xe0b97c,.328,a)
    }
    const q=a+PI/24
    trackBox(x+4*sin(q),7.22,z+4*cos(q),.072,.075,7.84,i%3?gold:c,.328,q,true)
    arc(x+4.37*u,4.81,z+4.37*v,.15,.19,6.1,0x6b4734,a)
    for(const k of sides)light(x+7.65*u+k*.62*v,4.795,z+7.65*v-k*.62*u,.113,.174,.113,ivory)
    arc(x+4.33*u,1.182,z+4.33*v,.039,.014,5.85,0x755439,a)
    arc(x+7.7*u,.71,z+7.7*v,.11,.79,.28,0xc8934e,a)
    trackBox(x+1.39*u,3,z+1.39*v,.12,3.71,.11,i%3?gold:cyan,0,a,true)
  }
  for(const s of sides){
    box(x,5.31,z+s*7.73,6.2,.93,.6,frame)
    kit.panel(x,5.31,z+s*8.04,6.14,.85,text,s<0?PI:0)
  }
  guardArt(rails,kit,true)
  // Horses face the tangent. Keep the brass rods plumb while the saddles
  // oscillate in opposite phases, independent of frame rate.
  const horses=10,parts=[],body=new T.Matrix4(),tmp=new T.Matrix4(),size=new T.Vector3()
  function part(x,y,z,w,h,d,tint,angle=0){
    const m=new T.Matrix4().makeRotationZ(angle).scale(size.set(w,h,d)).setPosition(x,y,z)
    parts.push({m,tint})
  }
  // Shape the chest and flank with overlapping inclined facets.
  function segment(ax,ay,bx,by,z,w,d,c){
    part((ax+bx)/2,(ay+by)/2,z,Math.hypot(bx-ax,by-ay)+.048,w,d,c,Math.atan2(by-ay,bx-ax))
  }
  part(0,0,0,1.26,.524,.476)
  part(-.09,-.155,0,.97,.272,.416,undefined,.09)
  part(-.51,.01,0,.58,.64,.52,undefined,-.17)
  part(.53,.035,0,.49,.65,.5,undefined,.28)
  part(-.05,.145,0,.68,.37,.539,0xc99244)
  part(.65,.48,0,.42,1,.43,undefined,-.41)
  part(.903,.944,0,.411,.379,.366,undefined,-.421)
  part(1.134,.845,0,.45,.289,.318,undefined,-.379)
  part(1.314,.768,0,.153,.247,.271,0xb68268,-.38)
  part(.75,1.09,0,.195,.175,.351,0x503541,-.39)
  part(.49,.65,0,.18,.86,.46,0x685097,-.4)
  part(1.22,.78,0,.08,.39,.42,0xc63e61,-.26)
  segment(-.67,.182,-1.03,-.11,0,.218,.193,0x503541)
  segment(-1.03,-.11,-1.21,-.48,0,.245,.178,0x58304a)
  segment(-1.21,-.48,-1.43,-.57,0,.151,.138,0x58304a)
  part(-.08,.26,0,.73,.21,.62,0xb72755)
  part(-.08,.39,0,.61,.11,.5,0x614234)
  for(const s of sides){
    part(.79,1.193,s*.133,.091,.251,.086,undefined,-.118)
    part(.964,1.012,s*.181,.072,.074,.026,ink)
    segment(1.202,.765,.375,.475,s*.245,.037,.031,0x674031)
    segment(-.04,.21,-.04,-.21,s*.286,.041,.046,0x91642f)
    part(-.04,-.21,s*.284,.16,.049,.047,gold)
    // Offset the knees and hocks on alternate sides of the gallop.
    for(const k of sides){
      const forward=k>0&&s>0,dx=k<0?s*.105:s*.195
      const knee=k*.565+dx,hoof=knee+(k<0?-.242:forward?-.25:.129)
      const y=forward?-.302:-.49,tip=forward?-.589:-.866
      segment(k*.524,-.133,knee,y,s*.17,.175,.153)
      segment(knee,y,hoof,tip,s*.17,.104,.118)
      part(hoof,tip-.025,s*.17,.205,.129,.153,ink,forward?-.24:.08)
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

function walkway(quad,x,z,w,d){
  const across=w>d,run=across?w:d,width=across?d:w
  const band=(s,t,length,depth,y,c)=>quad(x+(across?t:s),z+(across?s:t),across?length:depth,across?depth:length,y,c)
  const y=(across?-.043:-.036)+(x===-30||x===121?.004:0)
  band(0,0,run,width,y,across?0x968978:0x888883)
  for(let j=1;j<run/2;j++)band(0,2*j-run/2,.046,width-1.35,y+.001,0x5d5b57)
  for(const s of sides)for(const k of [1,2]){
    band(s*(width-1.36)*k/5,0,run,.046,y+.002,0x62635f)
  }
  for(const s of sides){
    band(s*(width/2-.36),0,run,.68,y+.001,0x40495d)
    band(s*(width/2-.66),0,run,.09,y+.002,across?0x97d5db:0xd698a7)
    for(let p=3;p<run;p+=6)band(s*(width/2-.27),p-run/2,1.72,.14,y+.003,0xe4c384)
  }
}

function fountain({x,z,b,rails},kit){
  const {round,trackBox,arc,quad}=kit
  // Continue the west entrance to the wheel apron beside the fountain.
  // Its inner edge stays 12.7 m from the centre, outside the 12.6 m kerb.
  walkway(quad,x-15.5,z-9.8,5.6,10)
  court(x,z,false,kit)
  guardArt(rails,kit,false)
  round(x,.345,z,b.w,b.h,b.d,0x657279)
  round(x,.11,z,15.39,.185,15.39,0x303f46)
  round(x,.59,z,15.53,.215,15.53,0xb8b8a7)
  round(x,.658,z,14.36,.088,14.36,0x123e53)
  // Coplanar radial bands share vertices at their edges. Keep the sheet
  // at the world-water shader's exact elevation, above the tiled basin.
  const rim=(r,i)=>[x+r*sin(i*turn/12),.717,z+r*cos(i*turn/12)]
  let inner=0
  for(const [outer,tint] of [[2.1,0x2e8992],[4.61,0x207686],[6.31,0x277e92],[7.04,0x165774]]){
    for(let j=0;j<12;j++){
      kit.tri?.(rim(inner,j),rim(outer,j),rim(outer,j+1),tint)
      if(inner)kit.tri?.(rim(inner,j),rim(outer,j+1),rim(inner,j+1),tint)
    }
    inner=outer
  }
  round(x,.747,z,1.22,.12,1.22,0x5caab4)
  for(let i=0;i<24;i++){
    const a=turn*i/24,u=sin(a),v=cos(a)
    for(let j=0;j<3;j++){
      const r=1.8+j*2.11+.29*sin(i*7+j)
      arc(x+r*u,.74,z+r*v,.14+.41*Math.abs(sin(i+j)),.02,.054,j===1?0x6ec0c2:0x58a7b3,a+.14*sin(i))
    }
    round(x+5.8*u,.737,z+5.8*v,.5,.039,.46,0x9cdce0)
    arc(x+7.46*u,.706,z+7.46*v,.042,.018,.58,0x68747c,a)
    trackBox(x+7.51*u,.427,z+7.51*v,1.88,.069,.25,i%2?0x77dce7:ivory,0,a,true)
  }
  const m=new T.Matrix4(),size=new T.Vector3()
  movingBatch(kit,'pulse-fountain',148,kit.shared.glow,x,z,7.1,
    i=>i>=111?0x63bbca:i>=37?0xc1edeb:i===36?ivory:i<24?0x77deeb:i%2?0xff9eb9:gold,(mesh,t)=>{
      const phase=fountainPhase(t)
      for(let i=0;i<37;i++){
        const a=i*turn/(i<24?24:12),r=i===36?0:i<24?5.8:3.2
        const h=i===36?4.58+1.3*cos(phase):.75+(i<24?1.56:2.83)*(.5+.5*sin(phase-3*a))**2
        const d=(i===36?.38:.071)*(1+.1*sin(t*14+i))
        const wave=.5+.5*sin(t*5+i),offset=.15+wave*.39
        const u=x+r*sin(a),v=z+r*cos(a)
        mesh.setMatrixAt(i,m.makeScale(d,h,d).setPosition(u,.71+h/2,v))
        mesh.setMatrixAt(111+i,m.makeRotationY(a).scale(size.set(.25+.29*wave,.017,.047))
          .setPosition(u+sin(a)*offset,.754+.009*wave,v+cos(a)*offset))
        for(let j=0;j<2;j++){
          const p=(t*1.6+i*.618+j*.5)%1,q=a+i*2.4+j*PI,radius=.04+p*.44
          mesh.setMatrixAt(37*(j+1)+i,m.makeScale(.052,.074+.13*p,.052)
            .setPosition(u+radius*sin(q),.79+h*(1-p*p)+.34*p,v+radius*cos(q)))
        }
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

// Cast-in-place expansion panels and paint on the two sides of each
// factory block. The service road crosses the middle of the apron.
function yard(x,z,{quad,tri,ribbon}){
  const cx=Math.round((x-48)/96)*96+48
  const cz=z<300?240:z<432?384:480
  const s=Math.sign(x-cx),u=cx+s*19.4
  quad(u,cz,38.8,77.6,-.049,0x595955)
  for(let k=-4;k<=4;k++){
    const v=cz+k*8.6
    quad(u,v,38.68,8.54,-.044,[0x777671,0x77736a,0x706f6b,0x727374][(k+4+(s>0?1:0))%4])
    if(k%2)quad(cx+s*36.3,v,.13,5.7,-.037,0xcbb672)
  }
  for(let j=1;j<5;j++)quad(cx+s*7.6*j,cz,.054,77.33,-.04,0x47494a)
  const at=cx+s*34.9
  for(const side of sides){
    quad(at,cz+side*14.8,.14,19,-.034,0xe7b549)
    quad(cx+s*30.6,cz+side*5.36,8.7,.15,-.033,0xf1bf56)
    // Weathered tire marks and partial chevrons at the loading threshold.
    for(let i=0;i<3;i++)quad(cx+s*30+i*.17,cz+side*2.56,.081,3.69-i*.43,-.028,0x57534e)
    for(let i=0;i<6;i++)ribbon(cx+s*(26.6+i*1.18),cz+side*4.95,
      cx+s*(27.26+i*1.18),cz+side*4.1,.12,-.025,0xd5a74b)
    const a=cx+s*33,b=cz+side*2
    const rim=i=>{
      const t=i*turn/10,r=1.29+.4*sin(3*t+cx+z)
      return [a+r*cos(t),-.026,b+.51*r*sin(t)]
    }
    for(let i=0;i<10;i++)tri([a,-.026,b],rim(i+1),rim(i),i%3?0x4d4a44:0x504c46)
  }
}
function contact(x,z,w,d,quad){
  quad(x+.13,z+.12,w+.93,d+.72,-.016,0x454546)
  quad(x+.056,z+.05,w+.44,d+.36,-.009,0x2f3134)
  quad(x,z,w+.138,d+.17,-.002,0x202531)
}

// Recessed white stencils over the corrugated skin. A seven-segment
// stamp keeps every container ID distinct without 88 extra atlas slots.
const digits=[0x3f,6,0x5b,0x4f,0x66,0x6d,0x7d,7,0x7f,0x6f]
function freightMark(a,{detail,panel,box}){
  const {b,x,z,serial,side}=a,y=b.base+1.91,v=z+side*(b.d/2+.063)
  box(x-side*2.127,y,v,2.55,.574,.056,ink)
  panel(x-side*2.578,y,v+side*.032,1.45,.473,print.cargo,side>0?0:PI)
  for(let i=0;i<2;i++){
    const code=digits[i?serial%10:Math.floor(serial/10)],u=x+side*(i*.38-1.578)
    for(let k=0;k<7;k++)if(code&(1<<k)){
      const sx=[0,1,1,0,-1,-1,0][k],sy=[2,1,-1,-2,-1,1,0][k]
      detail(u+side*sx*.115,y+sy*.104,v+side*.041,sx?.042:.242,sx?.19:.044,.018,ivory)
    }
  }
  for(let i=1;i<4;i++){
    const u=x+((serial*11+i*23)%61-30)*.11
    detail(u,b.base+.192+.067*i,v-side*.049,.04+i*.021,.17+i*.087,.056,0x713f2c)
  }
}
function forklift({x,z,side:s,rig},kit){
  const {box,detail,light,round,quad}=kit
  const safety=0xde922f,tire=0x24262b
  box(x,.612,z,1.39,.677,2.16,safety)
  box(x,.964,z-.626*s,1.39,.565,.897,0xd17927)
  box(x,1.27,z-.824*s,1.22,.095,.369,ink)
  for(const k of sides){
    const u=x+k*.686
    for(const j of sides){
      const v=z+j*.78
      round(u,.361,v,.247,.722,.722,tire,true)
      round(u+k*.109,.361,v,.083,.394,.394,steel,true)
      detail(u+k*.16,.361,v,.058,.153,.153,metal)
      box(x+k*.614,1.675,z+j*.764,.092,1.36,.116,ink)
    }
    box(x+k*.516,1.393,z+s*1.23,.174,2.786,.26,steel)
    light(x+k*.57,2.206,z+s*.884,.174,.127,.056,ivory)
    detail(u,.94,z,.083,.127,1.89,ink)
  }
  box(x,2.327,z,1.38,.146,1.74,ink)
  box(x,1.091,z-.065*s,.662,.19,.648,tire)
  box(x,1.36,z-.391*s,.662,.681,.139,tire)
  box(x,1.226,z+.483*s,.088,.68,.113,steel)
  round(x,1.542,z+.483*s,.412,.078,.412,ink)
  box(x,2.697,z+s*1.23,1.19,.19,.26,ink)
  box(x,.512,z+s*1.23,1.17,.67,.231,steel)
  for(const p of rig.slice(2)){
    box(p.x,.099,p.z,p.w,.142,p.d,steel)
    box(p.x,.383,z+s*1.365,p.w,.702,.1,ink)
    quad(p.x,p.z,.198,p.d+.085,-.004,0x343438)
  }
  beacon(x,2.55,z-.586*s,kit)
}

function plant(a,kit){
  const {part,b,x,z,text,feet}=a,{box,round,beam,detail,panel,light,quad}=kit
  const {w,h,d,base}=b,y=base+h/2,top=base+h
  if(part==='mast')yard(x,z,kit)
  if(!base&&part!=='mast'&&part!=='container'&&!a.shell)contact(x,z,w,d,quad)
  if(part==='forklift')return forklift(a,kit)
  if(part==='container'){
    if(!base)contact(x,z,w,d,quad)
    freightMark(a,kit)
    box(x,y,z,w,h,d,paints[a.color])
    for(const s of sides){
      const v=z+s*d/2,u=x+s*w/2
      for(let j=-6;j<=6;j++)detail(x+j*.574,y,v,.101,h-.2,.098,0x41505d)
      for(const k of sides){
        box(x,y+k*(h/2-.07),v,w,.14,.16,steel)
        detail(u,y,z+k*.72,.12,2.34,.085,metal)
        detail(u+s*.072,base+.68,z+k*.58,.093,.088,.44,0xc4b89c)
        detail(x+k*3.65,top-.27,v,.29,.19,.059,0xe3a538)
        detail(u,y,z+k*1.44,.14,2.34,.085,metal)
        detail(x+k*3.45,base+.34,v,.31,.133,.12,ivory)
      }
    }
    return
  }
  if(part==='gantry'||part==='pipe'){
    const pipe=part==='pipe',paint=pipe?steel:0xef9d29
    for(const p of feet){
      contact(p.x,z,p.w,p.d,quad)
      box(p.x,p.h/2,z,p.w,p.h,p.d,paint)
      detail(p.x,.136,z,p.w+.1,.27,p.d+.1,0x525052)
      for(let i=0;i<4;i++)detail(p.x,.32+i*.34,z,p.w+.04,.13,p.d+.04,i%2?ink:gold)
    }
    if(pipe){
      for(const s of sides){
        round(x,y,z+.5*s,w,.63,.63,s>0?metal:0x3a8996,true)
        for(const k of [-2,-1,0,1,2])round(x+k*5.52,y,z+s*.5,.138,.789,.789,steel,true)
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
      box(x,y,z+1.691,3.56,.79,.103,steel)
      panel(x,y,z+1.75,3.47,.702,print.loading)
      box(x,base-1.425,z,2.53,.25,.75,0xcd6133)
      beacon(x+3.72,top+.16,z,kit)
    }
    return
  }
  if(a.shell){
    round(x,y,z,w,h,d,steel)
    const gas=part==='gasTank'
    // Dark concrete footing, anchor ring and a maintenance hatch.
    round(x+.07,-.017,z+.11,8.23,.015,8.23,0x494944)
    round(x,-.007,z,7.49,.014,7.49,0x25292c)
    round(x,.066,z,7.21,.132,7.21,ink)
    round(x,.759,z,7.14,.116,7.14,0x939495)
    for(let j=0;j<12;j++){
      const t=j*turn/12
      detail(x+3.28*sin(t),.893,z+3.28*cos(t),.118,.105,.118,metal)
    }
    if(gas){
      for(const j of [3,5,7]){
        const diameter=2*3.28*Math.sqrt(1-((j-5)/5)**2)+.23
        round(x,1.47+j*.656,z,diameter,.109,diameter,0x486376)
      }
    }else{
      // Service ladder, chalked fill gauge and welded seams.
      for(const s of sides)detail(x+s*.27,4.53,z+3.136,.068,7.32,.079,0xc6a157)
      for(let i=0;i<18;i++)detail(x,1.11+i*.39,z+3.131,.53,.042,.059,0xcab984)
      for(const u of [2.83,6.34])round(x,u,z,6.055,.063,6.055,0x425967)
      box(x,4.92,z-3,.26,5.18,.11,ink)
      for(let i=0;i<12;i++)detail(x,2.62+i*.411,z-3.073,i%3?.14:.25,.046,.041,ivory)
      // Rain streaks start at welds, flush against each flat tank face.
      for(let i=0;i<12;i++){
        const angle=(i+.5)*PI/6,r=3*cos(PI/12)+.009
        const y=i%2?6.34:2.83,len=.25+.62*Math.abs(sin(x+z+i*3.7))
        const u=x+r*sin(angle),v=z+r*cos(angle)
        kit.arc(u,y-len/2,v,.105,len,.025,0x795448,angle)
        kit.arc(u+.112*cos(angle),y-len*.321,v-.112*sin(angle),.056,len*.642,.024,0x936e50,angle)
      }
    }
    for(const [i,p] of a.shell.entries()){
      round(x,p.base+p.h/2,z,p.w,p.h,p.d,gas?(i===5||i===6?0x327e96:0xaac3c5):0x738c98)
    }
    if(!gas)for(const u of [1.03,4.63,7.92])round(x,u,z,6.13,.21,6.13,u>7?gold:steel)
    box(x,.654,z+3.804,1.72,.531,.088,ink)
    panel(x,.654,z+3.857,1.65,.474,gas?print.gas:print.fuel)
    for(const f of a.rails){
      for(const u of [.35,.97])box(x,u,f.z,f.w,.09,f.d,0xe6a93c)
      for(let i=-2;i<=2;i++)detail(x+i*1.84,.54,f.z,.09,1.08,.11,0xb0782e)
    }
    for(const s of sides){
      round(x+s*3.42,2.525,z,.24,3.35,.24,steel)
      light(x+s*3.42,2.525,z+.117,.077,3.27,.04,0x78d8dd)
      for(const y of [1.21,1.49,3.79])round(x+s*3.42,y,z,.365,.09,.365,0xc68c3d)
      const u=x+s*3.42
      detail(u,1.96,z+.219,.159,.159,.32,0x9eabb6)
      for(let i=0;i<8;i++){
        const angle=i*PI/4
        kit.brace(u+.236*cos(angle),1.96+.236*sin(angle),z+.34,.212,.047,.068,0xc7482e,angle+PI/2)
        if(i%2===0)kit.brace(u+.111*cos(angle),1.96+.111*sin(angle),z+.34,.188,.035,.04,0x842b22,angle)
      }
      round(x+s*3.12,4.2,z,.82,.25,.25,metal,true)
    }
    round(x,a.rig[2].base+.205,z,1.41,.41,1.41,steel)
    beacon(x,8.58,z,kit)
    return
  }
  if(part==='mast'){
    contact(x,z,.45,.45,quad)
    round(x,.414,z,.44,.828,.44,ink)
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
  if(server){
    // Twin axial cooler grilles and a front service trunk below the racks.
    for(const k of sides){
      const u=x+k*1.82
      round(u,top+.043,z,2.53,.086,2.53,steel)
      round(u,top+.086,z,2.28,.044,2.28,0x151d29)
      for(let i=0;i<5;i++)kit.arc(u,top+.115,z,2.18,.04,.127,metal,PI*i/5)
      round(u,top+.141,z,.526,.068,.526,steel)
      for(let i=0;i<3;i++)light(x+k*(2.23+i*.296),.856,z+d/2+.093,.123,.088,.054,i===0?gold:green)
    }
    box(x,.858,z+d/2,6.24,.496,.104,0x39455a)
    box(x,.436,z+d/2,7.33,.174,.152,metal)
    panel(x,.875,z+d/2+.076,1.74,.486,print.power)
  }
  for(const s of sides){
    const v=z+s*d/2
    box(x,2.08,v,w-.24,1.72,.09,server?steel:0x284961)
    if(server){
      const end=x+s*w/2
      box(end,1.99,z,.086,3.56,d-.24,steel)
      for(const t of sides){
        box(end+s*.06,1.87,z+t*.89,.07,3.12,1.64,ink)
        detail(end+s*.12,1.73,z+t*.2,.12,.39,.057,ivory)
        for(let k=0;k<8;k++)detail(end+s*.114,2.19+k*.126,z+t*.89,.06,.078,1.34,steel)
      }
      light(end+s*.11,3.55,z,.05,.069,3.39,cyan)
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
  // The ends of the star walk are 20 cm from each kiosk. Clip the
  // apron at its expansion joint to avoid a coplanar strip on the tiles.
  if(ticket){
    kit.quad(x,z,w+.3,d+.52,-.013,0x454546)
    kit.quad(x,z,w+.18,d+.32,-.008,0x2f3134)
    kit.quad(x,z,w+.08,d+.11,-.002,0x202531)
  }else contact(x,z,w,d,kit.quad)
  box(x,.55,z,w,1.1,d,frame)
  // Warm light reflected on the front paving and slatted counter face.
  kit.quad(x,z+d/2+.56,w-.42,.83,-.012,0x988069)
  kit.quad(x,z+d/2+.36,w-.84,.41,-.006,0xc2a277)
  box(x,.181,z,w+.025,.17,d+.029,0x202736)
  for(let j=-8;j<=8;j++)detail(x+j*w/18,.536,z+d/2,.193,.58,.061,
    ticket?0x4f767c:j%2?0xa76242:0x9b5234)
  box(x,.99,z+d/2,w,.074,.106,0xab8961)
  light(x,h-.951,z+.59,w-.4,.043,.281,0xffdeb4)
  for(const s of sides){
    box(x+s*w*.38,1.23,z+1.21,.52,.105,.31,ink)
    detail(x+s*w*.38,1.365,z+1.21,.361,.22,.096,steel)
    light(x+s*w*.38,1.382,z+1.268,.308,.156,.031,0x8fdae6)
    for(let j=0;j<3;j++)detail(x+s*1.49,1.375+.4*j,z-.717,.73,.063,.477,0x976041)
  }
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
  for(let j=-4;j<=4;j++){
    const u=x+j*w/9,c=j%2?tone:ivory
    box(u,h,z,w/9,.158,d,c)
    kit.incline(u,h+.05,z+d/2,w/9,.15,.69,c,.321)
    box(u,h-.102,z+d/2+.284,w/9-.014,.18,.11,c)
    light(u,h-.216,z+d/2+.336,.067,.087,.067,0xffdea3)
  }
  // Booth windows, a balloon rack and distinct counters for the foods.
  if(ticket){
    for(const s of sides){
      box(x+s*1.12,1.98,z+1.44,2.12,1.25,.09,0x2f5564)
      light(x+s*1.12,1.4,z+1.5,.83,.19,.15,gold)
      round(x+s*1.12,1.86,z+1.51,.36,.35,.09,steel)
    }
  }else if(i>=6){
    // Two kiosks frame a lantern arcade. Keep the low point above the signs.
    if(i%2===0){
      const span=i===8?20.4:12.4,step=span/16
      const top=j=>5.7-1.33*sin(j*PI/16)
      for(const u of [x+1.8,x+1.8+span]){
        box(u,4.61,z+1.21,.113,2.13,.113,steel)
        light(u,5.77,z+1.21,.27,.29,.27,gold)
      }
      for(let j=0;j<16;j++){
        const y=top(j),dy=top(j+1)-y,u=x+1.8+(j+.5)*step
        kit.brace(u,y+dy/2,z+1.21,Math.hypot(step,dy),.058,.059,steel,Math.atan2(dy,step))
        const v=y+dy/2-.29
        light(u,v,z+1.21,.344,.467,.35,pearls[(i+j)%4])
        for(const k of sides)detail(u,v+.25*k,z+1.21,.294,.044,.291,ink)
      }
    }
    // Alternate charcoal counters and shaved-ice / drink stands.
    const icy=i%2===1
    // Square cartons and skewers in the east lane share the tower's box batch.
    const food=i>=14?box:round
    box(x,1.24,z+.77,2.32,.12,1.08,icy?steel:ink)
    for(let j=-2;j<=2;j++){
      const u=x+j*.432,c=pearls[(j+2+i)%4]
      if(icy){
        food(u,1.51,z+.83,.33,.45,.33,c)
        food(u,1.76,z+.83,.34,.17,.34,ivory)
        detail(u+.065,1.93,z+.83,.035,.31,.035,tone)
        food(u-.064,1.89,z+.83,.13,.15,.13,0xff565e)
      }else{
        light(u,1.32,z+.67,.29,.05,.72,j%2?0xff7333:gold)
        detail(u,1.47,z+.81,.054,.052,1.12,ivory)
        for(let k=0;k<3;k++)food(u,1.46,z+.44+k*.23,.25,.21,.22,i===6?gold:0xd47841)
      }
    }
    for(const s of sides){
      const u=x+s*1.68
      light(u,2.25,z+1.08,.32,.51,.32,icy?cyan:0xff6942)
      for(const k of sides)box(u,2.25+k*.28,z+1.08,.29,.06,.28,ink)
    }
  }else if(i===2||i===1||i===5){
    for(let j=-2;j<=2;j++){
      const u=x+j*.63,m=2.25+.17*(j%2)
      detail(u,(m+1.19)/2,z,.043,m-1.19,.043,ivory)
      const c=pearls[(j+i+4)%4]
      round(u,m,z,.59,.45,.59,c)
      round(u,m,z,.473,.662,.473,c)
      round(u,m-.37,z,.16,.161,.16,c)
      light(u-.109,m+.13,z+.27,.074,.12,.04,ivory)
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

// All service points are part of the same indexed sector as their
// supports. Leave each central travel lane and queue entrance open.
function servicePoint({x,z,b,part,text,rails,feet},{box,detail,panel,light,quad,round,incline}){
  if(part==='queue'){
    for(const rail of [b,...rails]){
      const u=rail.x
      for(const k of [-1,0,1]){
        const v=z+k*1.78
        round(u,.523,v,.112,1.046,.112,steel)
        round(u,.065,v,.287,.13,.287,ink)
        light(u,.991,v,.124,.092,.124,gold)
      }
      box(u,.812,z,.055,.12,3.56,0xb63253)
      box(u,.305,z,.048,.082,3.56,metal)
    }
    for(const k of sides){
      const u=x+k*.92
      quad(u,z,1.49,3.54,-.027,0x575268)
      for(const i of [-1,0,1]){
        quad(u,z+i*1.18,1.35,.071,-.021,0xdba958)
        for(const s of sides)quad(u+s*.104,z+i*1.18+.222,.109,.227,-.016,0xe1d1a2)
      }
      // Facing the incoming visitor from the front of the ticket kiosk.
      box(u,2.82,z-2.517,1.79,.439,.151,ink)
      panel(u,2.82,z-2.43,1.61,.346,text)
    }
  }else if(part==='guideMap'){
    contact(x,z,b.w,b.d,quad)
    box(x,1.44,z,b.w,b.h,b.d,ink)
    box(x,1.45,z+.21,3.297,2.535,.048,0x325e60)
    panel(x,2.451,z+.24,2.1,.403,text)
    panel(x,2.352,z-.2,2.582,.521,text,PI)
    // North is at the top, looking in from the south gate. The two
    // directories have different "you are here" markers.
    const u=v=>x+(v-50)*.011,v=t=>1.22-(t+819)*.0064
    for(const [dx,dz,w,d] of [[53,-811,185,9],[85,-847,7,72],[51,-799,7,31],[-12,-740,9,104],[40,-779,112,8]]){
      box(u(dx),v(dz),z+.239,w*.011,d*.0064,.014,0x99aaa1)
    }
    for(const [a,c,label,offset] of [[42,-841,print.wheel,-.63],[126,-841,print.tower,.31],
      [83,-853,print.carousel,.15],[54,-789,print.train,.62]]){
      const h=v(c)+(label===print.carousel?.422:label===print.train?-.193:.14)
      light(u(a),v(c),z+.25,.084,.084,.018,ivory)
      panel(u(a)+offset,h,z+.266,.87,.202,label)
    }
    light(u(x),v(z),z+.25,.103,.103,.025,0xff7956)
    panel(u(x),v(z)+(z<-800?.286:-.135),z+.268,.673,.159,print.you)
  }else if(part==='heightSign'){
    contact(x,z,b.w,b.d,quad)
    box(x,1.13,z,b.w,b.h,b.d,frame)
    panel(x,1.96,z+.128,1.315,.349,text)
    panel(x,1.96,z-.128,1.315,.349,text,PI)
    const limit=text===print.min140?1.4:text===print.min120?1.2:0
    box(x-.305,.91,z+.119,.11,1.7,.034,ivory)
    for(let i=1;i<=17;i++){
      detail(x-.181,i*.1,z+.14,i%5?.129:.239,.021,.029,ivory)
    }
    if(limit)light(x,limit,z+.162,1.272,.055,.035,gold)
    else{
      for(const k of sides){
        const u=x+.241+k*.168,y=k>0?.83:1.22
        box(u,y*.53,z+.135,.184,y*.77,.054,ivory)
        box(u,y+.093,z+.135,.166,.167,.054,ivory)
      }
    }
  }else if(part==='shelter'){
    for(const p of feet){
      box(p.x,p.base+p.h/2,p.z,p.w,p.h,p.d,steel)
      incline(p.x,2.74,z,.143,.148,2.24,metal,-.388)
    }
    box(x,b.base+b.h/2,z,b.w,b.h,b.d,frame)
    for(let i=-8;i<=8;i++)box(x+i*.53,3.425,z,.479,.093,b.d,i%2?0x63858a:0x527375)
    light(x,3.157,z+.49,8.77,.047,.16,ivory)
    box(x,3.104,z+1.81,3.24,.51,.107,ink)
    panel(x,3.104,z+1.872,3.16,.48,text)
  }
}

export function drawParkIndustry(a,kit){
  if(a.zone==='industry')return plant(a,kit)
  const {x,z,part,b,i}=a,{box,quad,detail,light,tri,round}=kit
  if(['queue','guideMap','heightSign','shelter'].includes(part))return servicePoint(a,kit)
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
  if(part==='walkway')return walkway(quad,x,z,a.w,a.d)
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
    round(x,.029,z,1.25,.01,1.25,0x675b50)
    round(x,.042,z,.83,.02,.83,0xb99861)
    round(x,.94,z,.46,1.88,.46,ink)
    for(const y of [.19,1.31,1.62])light(x,y,z,.423,.1,.423,pearls[i%4])
  }else if(part==='fence'){
    contact(x,z,b.w,.11,quad)
    for(let k=-3;k<=3;k++)box(x+1.48*k,.6,z,.12,1.2,.18,frame)
    for(let j=-11;j<=11;j++)detail(x+j*.373,.65,z,.037,.87,.043,0x6b7685)
    for(const y of [.23,1.13])light(x,y,z,b.w,.093,.15,y<1?pink:cyan)
  }else if(part==='bench'){
    contact(x,z,3.51,.71,quad)
    for(const s of sides){
      box(x+s*1.47,.216,z,.18,.43,.7,steel)
      detail(x+s*1.47,.633,z,.082,.32,.085,steel)
      detail(x+s*1.47,.789,z,.13,.063,.68,steel)
    }
    for(const v of [-.21,0,.21])box(x,.48,z+v,3.6,.11,.19,0xad7252)
    for(const h of [.64,.869])box(x,h,z-.32,3.6,.202,.094,0xb37248)
    light(x,.39,z+.32,3.46,.052,.07,gold)
  }else if(part==='garden'){
    contact(x,z,b.w,b.d,quad)
    box(x,.315,z,b.w,b.h,b.d,0x70564a)
    box(x,.579,z,b.w+.06,.11,b.d+.06,0xa7957a)
    box(x,.64,z,b.w-.13,.058,.99,0x253722)
    for(let j=-3;j<=3;j++){
      const u=x+j*.309,v=z+.122*sin(j*4+x),h=.82+.131*cos(x+z+j*.93)
      kit.arc(u,h-.099,v,.521,.36,.745,j%2?0x335f49:0x53804a,j*.293)
      for(const s of sides){
        const a=u+s*.117,q=v+.237*s
        kit.brace(a,h+.08,q,.124,.37,.25,j%2?0x6c994a:0x42684b,s*.6)
        detail(a,h+.253,q,.109,.115,.137,j%2?0xf4ac8e:0xe087c2)
      }
    }
  }
}
