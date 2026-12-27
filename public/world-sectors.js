import * as T from 'three'
import {terrain,basement,parking,regionRoads,bridgeY,expressY,decor,solids} from './world-regions.js'
import {marinas} from './map.js'
import {cityTime} from './urban.js'

const {abs,max,min,ceil,floor,hypot}=Math
const palette={
  roofTile:0x71443d,roofSlate:0x424e56,roofRed:0xa44230,limestone:0xab8b69,
  canopy:0x394c57,bench:0xefa136,pole:0x739197,crane:0xc98541,gate:0xb0322e,blueGate:0x245467,
  station:0x8c6758,glass:0x294758,home:0xaf9173,hills:0x907261,market:0x866656,
  cinema:0x6a4852,hospital:0xdddac5,factory:0x627377,crate:0xad4427,hangar:0x4d5c65,
  pylon:0xe04a3b,rail:0x969789,acoustic:0x5d7778,awning:0xd02238,stall:0xb78256,
  table:0x925242,tile:0x817b64,concrete:0x616265,deck:0x4f565d,step:0x9b8d77,tower:0x9a9fa6
}
const textRows=['北投溫泉','信義百貨','新光咖啡','西門映街','夜線影城','奶蛙茶鋪','南港機廠','鹽酥雞','麵線','甜不辣','急診　＋','台北商港','松庭會館','快車道　↑','Ｈ','０９　→','環西快速　↑　商港','公車　市府轉運站','機車停放區','北投雜貨舖','西門便利店','自動售票','高鐵　台鐵　捷運','往北門　↑','往淡水　↑','轉乘公車　↑','服務臺','０１ 月台','０２ 月台']
const labels=[...new Set([...textRows,...decor.filter(o=>o.label).map(o=>o.label),...marinas.map(m=>m.name)])]
function atlas(){
  const canvas=document.createElement('canvas')
  canvas.width=1024;canvas.height=1024
  const c=canvas.getContext('2d')
  c.textAlign='center';c.textBaseline='middle'
  for(const [i,label] of labels.entries()){
    const x=i%4*256,y=floor(i/4)*64
    c.fillStyle=['#106863','#ab333c','#254764','#794571'][i%4];c.fillRect(x,y,256,64)
    c.fillStyle=i%2?'#fff0bb':'#dafffd';c.font='bold 37px "Microsoft JhengHei",sans-serif'
    c.fillText(label,x+128,y+32,238)
    c.fillRect(x+6,y+58,244,1)
  }
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace
  return t
}

// Share materials and source geometries. A sector keeps one instanced batch
// per material and one continuous triangle surface for roads and markings.
function makeSector(spec,shared){
  const group=new T.Group(),batch=[],lit=[],leaves=[],xyz=[],rgb=[],index=[],panels=[],uv=[]
  const tint=new T.Color(),transform=new T.Object3D()
  function box(x,y,z,w,h,d,color,store=batch){store.push([x,y,z,w,h,d,color])}
  function light(x,y,z,w,h,d,color){box(x,y,z,w,h,d,color,lit)}
  function sign(x,y,z,w,h,label,side=0){
    if(!side){
      sign(x,y,z,w,h,label,1)
      sign(x,y,z,w,h,label==='環西快速　↑　北投'?'環西快速　↑　商港':label,-1)
      return
    }
    const i=labels.indexOf(label),u=i%4/4,v=1-floor(i/4)/16
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      panels.push(x+(a-.5)*w*side,y+(b-.5)*h,z)
      uv.push(u+.003+a*.244,v-.06+b*.057)
    }
  }
  function quad(x,z,w,d,f,color){
    const i=xyz.length/3
    tint.setHex(color)
    for(const [u,v] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
      const a=x+w*u/2,b=z+d*v/2
      xyz.push(a,typeof f==='number'?f:f(a,b),b);rgb.push(tint.r,tint.g,tint.b)
    }
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  function concourse(x,z){
    // Lamps and ticket windows are attached to the hall and its two solid counters.
    for(let i=-5;i<=5;i++){
      box(x+i*4,7.7,z,.19,.59,38,0x655650)
      light(x+i*4,7.32,z,.36,.14,29,0xffe6bb)
      if(i%2)for(const s of [-1,1]){
        box(x+i*4,3.5,z+s*19.51,2.9,4.25,.18,0x2c434c)
        for(const y of [2.9,4.2])light(x+i*4,y,z+s*19.63,2.7,.16,.11,0xffca7c)
      }
    }
    for(const s of [-1,1]){
      sign(x,5.3,z+s*10,10.2,1.75,s<0?'轉乘公車　↑':'高鐵　台鐵　捷運')
      for(const k of [-1,1]){
        box(x+k*4,6.86,z+s*10,.06,1.93,.06,0x635644)
        const u=x+7*k
        box(u,1.64,z+s*3.02,4.78,1.82,.06,0x244456)
        for(let i=-1;i<=1;i++){
          light(u+i*1.51,1.44,z+s*3.07,.96,.79,.05,0x7ec0cb)
          box(u+i*1.51,1,z+s*3.12,.93,.16,.25,0x1c363d)
        }
        sign(u,2.39,z+s*3.14,4.76,.78,k<0?'自動售票':'服務臺',s)
        light(x+k*1.69,.018,z+s*10,.22,.02,18,0xdbac42)
        for(let j=-3;j<=3;j++){
          light(x+k*24.29,3.09,z+j*5,.08,1.46,.22,0xffd083)
        }
      }
    }
    for(let k=-4;k<=4;k++)quad(x,z+k*4,48,.08,.008,0x464748)
  }
  function tree({x,y,z,scale:s}){
    box(x,y+1.2*s,z,.29*s,2.5*s,.29*s,0x533d32)
    for(const k of [-1,1])box(x+k*.65*s,y+(3.8+k*.45)*s,z,1.63*s,2*s,1.48*s,k<0?0x345537:0x436f48,leaves)
  }
  for(const [x,z,w,d,tint] of spec.land){
    const ramp=basement(x,z)
    if(ramp==null)quad(x,z,w,d,(x,z)=>terrain(x,z)-.054,tint)
    else quad(x,z,w,d,(x,z)=>(basement(x,z)??ramp)-.054,0x595f64)
  }
  for(const r of spec.roads){
    const {x,z,w,type,across,length,phase}=r,runway=type==='runway',express=type==='express'
    const base=(a,b)=>type==='parking'?(basement(a,b)??0):type==='bridge'?bridgeY(a):express?expressY(b):
      across&&z===-480&&abs(a-96)<11?0:terrain(a,b)
    function band(offset,width,h,color,len=length,advance=0){
      const a=x+(across?advance:offset),b=z+(across?offset:advance)
      quad(a,b,across?len:width,across?width:len,(a,b)=>base(a,b)+h,color)
    }
    const y=base(x,z),top=across?.016:.006
    if(!runway&&type!=='bridge'&&!express&&type!=='hill'&&type!=='tunnel'&&type!=='parking'){
      band(0,w+4,-.023,0x878278)
    }
    band(0,w,top,runway?0x484b52:type==='trail'?0x806952:0x33383f)
    if(type!=='trail'){
      if(phase>6||express||runway){
        band(0,runway?.52:.16,top+.025,runway?0xf0ecdc:0xdda349,length*.57)
        if(express||type==='boulevard')for(const s of [-1,1])band(s*w/4,.15,top+.022,0xfff1de,length*.49)
      }
      for(const s of [-1,1]){
        band(s*(w/2-.52),.11,top+.019,0xbabbb6)
        if(runway)light(x,y+.1,z+s*(w/2-.3),.22,.15,.22,0xffeca9)
      }
      if(phase%4===2&&!express&&!runway&&type==='road'&&abs(x+448)>16){
        const a=x+(across?0:w/2+.44),b=z+(across?w/2+.44:0),h=terrain(a,b)
        box(a,h+2.8,b,.13,5.6,.13,0x575b58)
        light(a,h+5.64,b,.52,.16,.52,0xffdfa0)
      }
    }
    if(type==='bridge'||express){
      // Slab edges on the ramps, including their underside silhouette.
      const h=express?.91:.76
      for(const sign of [-1,1]){
        const a=x+(across?0:sign*(w/2-.21)),b=z+(across?sign*(w/2-.21):0)
        box(a,y-h*.6,b,across?length:.42,h,across?.42:length,0x535861)
        light(a,y+.44,b,.33,.13,.33,0xffb559)
      }
    }
  }
  for(const b of spec.boxes){
    const {x,z,w,h,d,base,style}=b,y=base+h
    box(x,base+h/2,z,w,h,d,palette[style]??0x756759)
    if(style==='stall'){
      const tint=[0xe83739,0xf7bc49,0xf07847][abs(Math.round(z/8))%3]
      light(x,y+.2,z,2.63,.28,.9,0xffac4e)
      for(const s of [-1,1]){
        box(x+s*1.4,2.17,z-2.2,.04,1,.04,0x4c443a)
        light(x+s*1.4,1.83,z-2.2,.48,.65,.48,tint)
        for(let j=-1;j<=1;j++)box(x+s*2,1.06,z+j*1.43,.35,.17,1.24,0xd9ba81)
      }
      for(const s of [-1,1])box(x+s*1.8,y+.85,z,.076,1.7,.076,0x605c4e)
      sign(x,2,z+2.55,3.8,.76,textRows[7+abs(Math.round(z/8))%3])
    }
    if(style==='table')for(const s of [-1,1])box(x+s*1.6,.26,z,.55,.52,.55,0xab4040)
    if(style==='crate'||style==='hangar'||style==='factory'){
      for(let q=-w/2+.32;q<w/2;q+=1.8)box(x+q,y-h/2,z,.11,h,d+.1,0x444e53)
      box(x,y+.1,z,w+.3,.21,d+.3,0x989c96)
    }
    if(style==='tower')light(x,y+8,z,.51,.56,.51,0xff3419)
    if(w<5||d<4||h<4||['deck','hangar','factory','crate','tile'].includes(style))continue
    const glass=style==='glass',floors=max(1,floor(h/3.75)),level=h/floors
    const hue=abs(floor(x*17+z*5))%4
    box(x,y+.18,z,w+.32,.36,d+.32,0x565651)
    box(x+.8,y+1,z,w*.53,1.85,d*.46,0x696e6a)
    const wall=glass?[0x162d42,0x1e3847,0x224454,0x193543][hue]:0x34373b
    if(style==='home'||style==='hills'){
      for(const s of [-1,1]){
        const p=z+s*(d/2+.19),g=terrain(x,p)
        box(x,g+1.14,p,1.5,2.3,.26,0x684837)
        light(x+.52,g+1,p+s*.145,.13,.14,.02,0xffca69)
        box(x,g+2.58,p,4.1,.21,1.53,0xb6936a)
        for(const k of [-1,1]){
          const u=x+k*w*.29
          box(u,g+.36,p,2.8,.71,.85,0x614938)
          box(u,g+.94,p,2.88,.78,.91,0x365f44)
        }
      }
    }
    for(let i=0;i<floors;i++){
      const wy=base+level*(i+.55),seed=(hue+i*3)%7
      box(x,wy,z,w+.052,level*(glass?.83:.51),d+.052,wall)
      if(seed<5){
        const c=glass?[0x518098,0x659ca9,0xc79a6b,0x678999][hue]:[0xc3976b,0x718b87,0xc8af86,0x86776d][hue]
        for(const s of [-1,1]){
          light(x+((i%3)-1)*w*.25,wy,z+s*(d/2+.04),w*.27,1.24,.05,c)
          if(i%2===0)light(x+s*(w/2+.04),wy,z+((i%3)-1)*d*.2,.05,1.33,d*.32,c)
        }
      }
    }
    for(let k=-w/2+.25;k<w/2;k+=glass?3.3:4.6)box(x+k,y-h/2,z,.22,h,d+.18,0x6b7170)
    for(let k=-d/2+.25;k<d/2;k+=4.2)box(x,y-h/2,z+k,w+.18,h,.21,0x646969)
    if(style==='cinema'||glass||style==='hospital'||style==='market'||style==='hills'&&hue===0){
      const label=style==='hills'?19:style==='hospital'?10:glass?1:style==='cinema'?(hue===0?20:2+hue):7+hue%3
      for(const s of [-1,1]){
        box(x,base+3,z+s*(d/2+.57),w, .27,1.24,0x312f35)
        sign(x,base+3.99,z+s*(d/2+.2),min(w*.86,9),1.54,textRows[label],s)
      }
    }
    // Low, inset contact band shadows the foot of the building.
    box(x,base+.056,z,w+.72,.14,d+.72,0x36383a)
  }
  for(const a of spec.features){
    const {kind,x,y,z}=a
    if(kind==='tree')tree(a)
    if(kind==='sign'){
      const station=a.label==='臺北車站　南出口'
      const gate=a.label.startsWith('士林')||a.label.startsWith('西門')
      if(station)concourse(x,z-20)
      if(gate){
        const red=a.label.startsWith('士林')
        for(const s of [-1,1]){
          light(x+s*6.15,3.19,z+.24,.13,3.45,.06,red?0xffa03a:0x4ee7ef)
        }
        box(x,y+1.32,z,13.65,.2,.72,0x383134)
        for(let j=-6;j<=6;j++)light(x+j,y+1.41,z,.23,.21,.86,j%2?0xffeb96:0xf83f60)
      }
      if(a.label==='象山　觀景臺')for(const k of [-1,1])box(x+k*4,78.6,z,.24,3.2,.22,0x674632)
      if(a.label==='地下道　↓　車站'){
        box(x,y+1.31,z,16.4,.31,.4,0x343d46)
        for(const s of [-1,1])box(x+s*8.1,1.93,z,.27,3.9,.32,0x343d46)
      }
      sign(x,y,z,12,2.42,a.label)
      if(a.label==='環西快速　↑　北投'){
        for(const s of [-1,1])box(x+s*9.7,10.63,z,.22,5.8,.22,0x67756f)
        box(x,14.34,z,19.5,.23,.36,0x67756f)
        for(const s of [-1,1])light(x+s*4,14.19,z,2.5,.1,.55,0xfff5db)
      }
    }
    if(kind==='bus'){
      light(x,y+2.91,z,12,.07,.14,0xffffe5)
      sign(x,y+3.58,z,9,.95,'公車　市府轉運站')
      for(let j=-5;j<=5;j++)quad(x-4,z+10+j,3.9,.42,.042,0xf3edde)
      for(const s of [-1,1])box(x+s*6.7,y+.047,z+5,.13,.034,6,0xfdd452)
    }
    if(kind==='stand'){
      for(let i=-5;i<=5;i++)box(x+i*3,y+.032,z,.12,.052,4,0xc6dbe1)
      for(const s of [-1,1])box(x+s*4,y+1.26,z-2,.11,2.55,.11,0x383d42)
      sign(x,y+2.54,z-2,8,1.34,'機車停放區')
    }
    if(kind==='taxi'){
      box(x,y+.04,z,5,.08,10,0x8f7841)
      for(const s of [-1,1])box(x+s*2.38,y+.09,z,.1,.1,10,0xffdc74)
    }
    if(kind==='carpark'){
      sign(x,2.4,z+35,8,1.35,a.label)
      for(const s of [-1,1]){
        box(x+s*4.5,1.3,z+35,.18,2.6,.18,0x282c32)
        light(x+s*3.91,1.75,z+35,.62,.13,.24,0x6affbd)
        for(let i=0;i<7;i++){
          box(x-18+i*6,y+.014,z-9+s*9,.14,.03,8,0xefeacf)
          light(x-18+i*6,-.63,z-9+s*7,2.2,.13,.23,0xffedbd)
        }
        for(const m of [-18,0])for(let j=0;j<4;j++)
          box(x+s*9,y+.47+j*.38,z+m,.68,.2,.68,0xf2ab2f)
      }
    }
    if(kind==='pad'){
      for(const s of [-1,1])box(x+s*2,.085,z,.96,.1,7,0xf9ecba)
      box(x,.084,z,4,.1,.9,0xf9ecba)
      for(let i=0;i<48;i++)light(x+6*Math.sin(i*Math.PI/24),.16,z+6*Math.cos(i*Math.PI/24),.32,.16,.32,0x61ffb3)
    }
    if(kind==='pier'){
      box(x,-.22,z,4,.4,11,0x725746)
      for(const s of [-1,1]){box(x,1.52,z+s*4.4,.19,3,.19,0x393e3d);light(x,3.1,z+s*4.4,.37,.4,.37,0xffce84)}
      sign(x+1,3,z,6,1.46,a.label)
    }
    if(kind==='crane'){
      for(const k of [-1,1]){
        box(x,8,z+k*3,.74,16,.84,0x9f5f26)
        box(x,16,z,2,.56,7,0xc98541)
      }
      box(x+27,22,z,.11,14,.11,0x232322);box(x+27,15,z,.7,.82,.55,0xc34230)
      light(x,31,z,.62,.63,.62,0xff4932)
    }
  }
  function instances(rows,geometry,material){
    if(!rows.length)return
    const mesh=new T.InstancedMesh(geometry,material,rows.length)
    for(let i=0;i<rows.length;i++){
      const [x,y,z,w,h,d,color]=rows[i]
      transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix);mesh.setColorAt(i,tint.setHex(color))
    }
    mesh.computeBoundingSphere();group.add(mesh)
  }
  instances(batch,shared.cube,shared.wall)
  instances(lit,shared.cube,shared.glow)
  instances(leaves,shared.leaf,shared.wall)
  if(xyz.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere()
    group.add(new T.Mesh(g,shared.street))
  }
  if(panels.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(panels,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    group.add(new T.Mesh(g,shared.text))
  }
  return group
}

// The source tables are small and immutable. GPU instances are created in
// distance order, with hysteresis so turning around does not thrash buffers.
export function sectorLayout(){
  const cells=new Map()
  function cell(x,z){
    const a=floor(x/128),b=floor(z/128),id=a+b*128
    if(!cells.has(id))cells.set(id,{x:a*128+64,z:b*128+64,land:[],roads:[],boxes:[],features:[]})
    return cells.get(id)
  }
  // Split at both banks, at the cut-and-cover trench, and on grade changes.
  const step=(a,b,n=32)=>Array.from({length:ceil((b-a)/n)},(_,i)=>a+n*i)
  const xs=[...new Set([...step(-1000,1000),-204,-107.5,86,88,104,106,576,-576,1000,...parking.flatMap(({x})=>[x-24,x-4.5,x+4.5,x+24])])].sort((a,b)=>a-b)
  const zs=[...new Set([...step(-1000,1000),-567,-519,-480,-441,-393,528,1000,...parking.flatMap(({z})=>[z-24,z+6,z+36])])].sort((a,b)=>a-b)
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const x=(xs[i-1]+xs[i])/2,z=(zs[j-1]+zs[j])/2
    if(x> -204&&x< -107.5)continue
    const hills=x>=576&&z>=528||x<=-576&&z<=-480
    const tint=hills?0x405c42:x<-204&&x>-336?0x506b51:0x666864
    const w=xs[i]-xs[i-1],d=zs[j]-zs[j-1]
    const n=hills?4:1
    for(let a=0;a<n;a++)for(let b=0;b<n;b++){
      const u=x-w*.5+(a+.5)*w/n,v=z-d*.5+(b+.5)*d/n
      cell(u,v).land.push([u,v,w/n,d/n,tint])
    }
  }
  for(const {x1,z1,x2,z2,w,type} of regionRoads){
    const across=z1===z2,len=across?x2-x1:z2-z1
    const cuts=type==='bridge'?[0,72,264,336]:type==='express'?[0,87,1449,1536]:type==='parking'?[0,15,45,57]:[0,len]
    for(let j=1;j<cuts.length;j++){
      const n=ceil((cuts[j]-cuts[j-1])/(type==='hill'||type==='tunnel'?3:9))
      const length=(cuts[j]-cuts[j-1])/n
      for(let i=0;i<n;i++){
        const advance=cuts[j-1]+length*(i+.5),x=x1+(across?advance:0),z=z1+(across?0:advance)
        cell(x,z).roads.push({x,z,w,type,length,phase:i,across})
      }
    }
  }
  for(const b of solids)cell(b.x,b.z).boxes.push(b)
  for(const a of decor)cell(a.x,a.z).features.push(a)
  for(const a of marinas.slice(4))cell(a.x,a.z).features.push({...a,y:0,kind:'pier',label:a.name})
  for(const s of cells.values())s.span=s.boxes.some(b=>b.w>128||b.d>128)
  return [...cells.values()]
}
export function createSectors(parent){
  const specs=sectorLayout(),shared={
    cube:new T.BoxGeometry(),leaf:new T.IcosahedronGeometry(1,1),
    wall:new T.MeshLambertMaterial(),glow:new T.MeshBasicMaterial(),
    text:new T.MeshBasicMaterial({map:atlas(),side:T.FrontSide}),
    street:new T.MeshPhongMaterial({vertexColors:true,specular:0x393b3d,shininess:25})
  }
  const queue=[]
  const stats={pending:0,buildMs:0,update}
  let litAt=-Infinity
  let lastX=Infinity,lastZ=Infinity,lastHeight=0,lastSpeed=0
  function update(camera,v,tick=0){
    if(Math.abs(tick-litAt)>5){
      const {night,rain}=cityTime(tick/30)
      shared.glow.color.setScalar(.63+.55*night+.095*rain)
      shared.text.color.setScalar(.84+.27*night)
      shared.street.shininess=25+42*rain
      shared.street.specular.setScalar(.041+.094*rain)
      litAt=tick
    }
    const {x,y,z}=camera.position
    const speed=abs(v?.speed??0)
    const distance=330+max(0,y-45)*1.76
    if(abs(camera.far-distance)>4){camera.far=distance;camera.updateProjectionMatrix()}
    if(abs(x-lastX)+abs(z-lastZ)>14||abs(y-lastHeight)>7||abs(speed-lastSpeed)>8){
      queue.length=0
      lastX=x;lastZ=z;lastHeight=y;lastSpeed=speed
      const lead=min(235,speed*4),yaw=v?.yaw??0,dx=lead*Math.sin(yaw),dz=lead*Math.cos(yaw)
      for(const s of specs){
        const near=hypot(x-s.x,z-s.z)
        const priority=min(near,hypot(x+dx-s.x,z+dz-s.z)+45)
        // At 55 m/s the lead disk extends 378 m beyond the far plane.
        // A tile in the outer 18 m used to be built and discarded repeatedly.
        const preload=priority<distance+203||s.span
        if(s.mesh){
          s.mesh.visible=near<distance+156||s.span
          if(near>distance+360&&!preload){
            parent.remove(s.mesh)
            for(const m of s.mesh.children){
              if(m.isInstancedMesh)m.dispose()
              else m.geometry.dispose()
            }
            s.mesh=null
          }
        }else if(preload){
          s.priority=priority;queue.push(s)
        }
      }
      queue.sort((a,b)=>b.priority-a.priority)
    }
    const start=performance.now()
    while(queue.length){
      const s=queue.pop()
      s.mesh=makeSector(s,shared)
      parent.add(s.mesh)
      if(performance.now()-start>1.6)break
    }
    stats.pending=queue.length;stats.buildMs=performance.now()-start
  }
  return stats
}
