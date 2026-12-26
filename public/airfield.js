import * as T from 'three'
import {airport,bounds,docks,marinas,venues,water} from './map.js'
import {vendors} from './urban.js'
import {buildHalls} from './districts.js'

const {PI,sin,cos}=Math,half=PI/2
const paint=0x6b716f,iron=0x343d3f,dark=0x262d31,red=0xc4543d,led=0xfff1d3
const font=' "Microsoft JhengHei", "Noto Sans TC", sans-serif'
const apron={x:0,z:134.5,w:214,d:57}

function context(width,height){
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  return c.getContext('2d')
}
function map(ctx,name,anisotropy){
  const t=new T.CanvasTexture(ctx.canvas)
  t.name=name;t.anisotropy=anisotropy;t.colorSpace=T.SRGBColorSpace
  return t
}

// Draw at world scale, including labels seen from the initial approach
// heading. The centreline and both targeting blocks use the simulator's strip.
function markings(random,anisotropy){
  const c=context(3072,832),r=airport.runway
  c.scale(c.canvas.width/apron.w,c.canvas.height/apron.d)
  c.translate(apron.w/2,-106)
  const white='#d2d1c2',ochre='#d9a739'
  const rect=(x,z,w,d,color)=>{c.fillStyle=color;c.fillRect(x-w/2,z-d/2,w,d)}
  const text=(x,z,h,s,color)=>{
    c.font='bold '+h+'px'+font;c.fillStyle=color
    c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,z)
  }
  const ring=(x,z,r,color,width)=>{
    c.strokeStyle=color;c.lineWidth=width
    c.beginPath();c.arc(x,z,r,0,PI*2);c.stroke()
  }
  rect(0,134.5,214,57,'#555855')
  for(let j=0;j<10;j++)for(let k=0;k<36;k++){
    const x=-104+6*k,z=109+6*j
    rect(x,z,5.936,5.93,['#77776f','#6f716e','#686c6d','#74756f'][Math.floor(random()*4)])
    rect(x,z-2.94,5.92,.056,'#93958e')
    rect(x-2.8,z-2.79,.148,.148,'#444742')
  }
  rect(0,129,214,6.4,'#434a4c')
  rect(0,129,214,.135,ochre)
  for(const s of [-1,1]){
    rect(96*s,134.5,13,57,'#353938')
    for(const offset of [-1,1]){
      rect(s*96+offset*.115,134.5,.095,57,ochre)
      rect(s*96+offset*6.14,134.5,.143,57,white)
    }
  }
  rect(0,r.z,214,r.d+2,'#515553')
  rect(0,r.z,r.w,r.d,'#2b3033')
  for(const dir of [-1,1]){
    rect(0,r.z+dir*8.56,r.w-.32,.15,white)
    const line=c.createLinearGradient(0,r.z+dir*1.1,0,r.z+dir*3.2)
    line.addColorStop(0,'#191e2200');line.addColorStop(.5,'#0c11165c');line.addColorStop(1,'#191e2200')
    rect(0,r.z+dir*2.15,r.w-9,2.1,line)
    for(let j=-8;j<=8;j++)rect(j*9,r.z+dir*1.28,7,.019,'#8b939329')
    c.save();c.translate(dir*91,r.z);c.rotate(-dir*half)
    rect(0,-.12,17,.24,white)
    for(const side of [-1,1]){
      for(let i=0;i<5;i++)rect(side*(1.68+i*1.31),-3.74,.78,5.23,white)
      rect(side*5.2,-18,1.5,6.1,white)
      rect(side*6.69,-32,.7,3.1,white)
      rect(side*5.49,-32,.7,3.1,white)
    }
    text(0,-10.8,5.1,dir<0?'09':'27',white)
    c.restore()
  }
  for(let x=-72;x<=72;x+=8)rect(x,r.z,4.14,.21,white)
  for(const x of [-78,0,61]){
    rect(x,125.6,.14,12.8,ochre)
    for(let k=0;k<4;k++){
      if(k<2)rect(x,131.1+k*.36,7.3,.19,ochre)
      else for(let j=-3;j<=3;j++)rect(x+j,131.1+k*.36,.62,.19,ochre)
    }
  }
  for(const p of docks){
    if(p.kind!=='heli'&&p.kind!=='hoverbike')continue
    const heli=p.kind==='heli',r=heli?6.3:3.75
    c.save();c.translate(p.x,p.z);c.rotate(PI)
    rect(0,0,r*2.11,r*2.11,'#384b49')
    ring(0,0,r,ochre,.19);ring(0,0,r-.58,white,.14)
    if(heli){
      for(const s of [-1,1])rect(s*1.42,0,.69,5.39,white)
      rect(0,0,3.21,.67,white)
    }else{
      for(const a of [-.52,.52]){
        c.save();c.rotate(a);rect(0,0,.46,4.56,white);c.restore()
      }
      rect(0,0,2.51,.28,ochre)
    }
    text(0,r-.98,.65,heli?'H   0 1':'V T   0 2',white)
    rect(0,r+1.18,heli?7.52:6.24,1.72,'#262f31')
    text(0,r+1.18,1.12,heli?'直升機坪':'飛行機車',ochre)
    c.restore()
  }
  for(let i=0;i<22500;i++){
    const x=random()*214-107,z=random()*57+106
    rect(x,z,.09+random()*.15,.035+random()*.066,i%3?'#13161932':'#e8debf12')
  }
  return map(c,'airfield-apron',anisotropy)
}

function airfieldLabels(anisotropy){
  const c=context(2048,2048)
  c.textAlign='center';c.textBaseline='middle'
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  rect(0,0,2048,1024,'#202627')
  // Three banks of fluted hangar doors with their own glazing and weathering.
  for(let i=0;i<12;i++){
    const x=8+i*169
    rect(x,8,166,497,'#60686a')
    for(let j=0;j<18;j++){
      rect(x+2+j*9,8,4,496,'#75817f')
      rect(x+6+j*9,8,1.6,496,'#454d4f')
    }
    rect(x,61,166,76,'#20272a')
    rect(x+5,68,156,62,'#55676f')
    rect(x+5,98,156,32,'#303e41')
    rect(x+81,66,5,67,'#252a29')
    rect(x,353,166,25,'#a84938')
    for(let j=0;j<24;j++)rect(x+j*139%166,421+j*33%72,3+j%5,10+j%22,'#32281542')
    if(i%4===0)rect(x,8,8,496,'#1e2727')
  }
  const g=c.createLinearGradient(0,0,0,512)
  for(const [p,color] of [[0,'#0d1721cd'],[.52,'#03081a14'],[1,'#07141f8c']])g.addColorStop(p,color)
  rect(0,0,2048,512,g)
  const signs=[
    ['夜線機場','NIGHTLINE  AIRFIELD'],['第一機棚','HANGAR    01'],['第二機棚','HANGAR    02'],['管制塔','TOWER'],
    ['河岸碼頭','RIVER  PIER'],['飛行機車','FLIGHT  BIKE'],['直升機坪','HELIPAD'],['跑道   09','RUNWAY'],
    ['航廈','TERMINAL'],['09  —  27','AIRFIELD'],['  01   /   登船','BOARDING'],['河濱公路','RIVERSIDE'],
    ['第一機棚','HANGAR  01'],['第二機棚','HANGAR  02'],['場務中心','OPERATIONS'],['夜線機場','NIGHTLINE  AIRFIELD'],
    ...venues.map((v,i)=>[v.name,['NORTH  STATION','EAST  DEPOT','HARBOUR   03','SONG  STUDIO'][i]]),
    ...vendors.map((v,i)=>[v.name,['GRILL','TEA','COFFEE','HOT  SOUP'][i]+'   '+String(v.open).padStart(2,'0')+'–'+String(v.close).padStart(2,'0')]),
    ...marinas.map((m,i)=>[m.name,'RIVER   /   PIER   0'+(i+1)]),
    ['北門　往淡水','01   NORTHBOUND'],['機具檢修區','MAINTENANCE   02'],['裝卸月台','BAY   03'],['版畫工作室','PRINTMAKING'],
    ['出口　↑','EXIT   /   TICKETS'],['注意轉動','KEEP   CLEAR'],['燈港　貨運','PORT   EXPRESS'],['松菸　特展','CITY   IN   PRINT']
  ]
  for(const [i,[label,english]] of signs.entries()){
    const x=(i%4)*512,y=512+Math.floor(i/4)*128,blue=i%4<2
    rect(x,y,512,128,blue?'#173442':'#302f2c')
    rect(x+8,y+8,9,112,blue?'#72beba':'#dbaa60')
    c.fillStyle='#fff2d8';c.font='bold 55px'+font;c.fillText(label,x+261,y+49,472)
    c.fillStyle=blue?'#aecbc7':'#e7bf82';c.font='bold 23px'+font;c.fillText(english,x+261,y+98,473)
  }
  // Four wall graphics on the remaining atlas strip, shared by the
  // concourse, machine shop, freight shed and printmaking studio.
  for(let i=0;i<4;i++){
    c.save()
    c.translate(i*512,1664)
    rect(0,0,512,384,['#1d2c31','#244051','#6f5141','#d7c89f'][i])
    if(i===0){
      rect(15,12,482,74,'#2e5b59')
      c.font='bold 40px'+font;c.fillStyle='#f1eacd';c.fillText('北門驛　列車時刻',252,50)
      c.font='bold 32px'+font
      for(let j=0;j<5;j++){
        const y=115+j*56
        rect(15,y+26,482,2,'#50757a')
        c.fillStyle=j===0?'#edaa63':'#b2d1bb'
        c.fillText(['06:10　　淡水　　　01','07:45　　西門　　　02','10:05　　南港　　　02','14:28　　信義　　　03','18:30　　燈港　　　01'][j],252,y)
      }
    }else if(i===1){
      for(let k=8;k<510;k+=20)rect(k,0,1,384,'#375d6b')
      for(let k=8;k<384;k+=20)rect(0,k,512,1,'#375d6b')
      c.strokeStyle='#afccd3';c.lineWidth=3
      for(const [x,y,r] of [[164,179,111],[349,216,66],[335,94,43]]){
        for(const s of [.21,.38,.83,1]){
          c.beginPath();c.arc(x,y,r*s,0,2*PI);c.stroke()
        }
        for(let j=0;j<14;j++){
          c.save();c.translate(x,y);c.rotate(j*PI/7);c.strokeRect(-r*.12,r*.89,r*.24,r*.19);c.restore()
        }
      }
      c.font='bold 24px'+font;c.fillStyle='#c8d8dc';c.fillText('傳動齒輪組　/　圖號 NG-041',256,344)
    }else if(i===2){
      for(let j=0;j<6;j++){
        const y=13+j*61
        rect(14,y,484,55,j%2?'#ad8c5a':'#977449')
        rect(24,y+7,116,41,'#eee1cb')
        for(let k=0;k<18;k++)rect(30+k*6,y+11,1+k*(j+3)%4,32,'#302825')
        rect(155,y,15,55,'#5f5642')
        rect(456,y,15,55,'#5f5642')
        c.font='bold 25px'+font;c.fillStyle='#382c23';c.fillText('TP  •  406'+j+'     ↑↑',311,y+28)
      }
    }else{
      c.fillStyle='#cd6546';c.beginPath();c.arc(374,90,53,0,2*PI);c.fill()
      for(let j=0;j<4;j++){
        c.fillStyle=['#89a090','#568686','#306870','#213d4c'][j]
        c.beginPath();c.moveTo(0,384)
        for(let x=0;x<=512;x+=4)c.lineTo(x,171+j*58+36*sin(x*.014+j*2)+14*sin(x*.052+j))
        c.lineTo(512,384);c.fill()
      }
      c.fillStyle='#312d26';c.font='bold 35px'+font;c.fillText('山　水',112,57)
      rect(61,94,33,33,'#9f3c2c')
    }
    c.restore()
  }
  return map(c,'airfield-panels',anisotropy)
}

export function buildAirfield(scene,{box,bulb,disk,pool,bloom,surface,anisotropy,noise,random,weather}){
  const ground=new T.Mesh(new T.PlaneGeometry(apron.w,apron.d),
    weather(new T.MeshPhongMaterial({map:markings(random,anisotropy),bumpMap:noise,bumpScale:.011,specular:0x404746,shininess:47}),'pavement'))
  ground.name='airfield-apron'
  ground.position.set(0,-.006,apron.z);ground.rotation.x=-half
  scene.add(ground)
  const xyz=[],uv=[]
  function sign(i,x,y,z,w,h,a=0){
    const u=i<0?0:i%4*512,v=i<0?0:512+Math.floor(i/4)*128
    for(const [p,q] of [[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]){
      xyz.push(x+cos(a)*(p-.5)*w,y+(.5-q)*h,z-sin(a)*(p-.5)*w)
      uv.push((u+3+p*(i<0?2042:506))/2048,1-(v+3+q*(i<0?506:i>=36?378:122))/2048)
    }
  }
  const solid=(b,tint)=>box(tint,b.x,b.base+b.h/2,b.z,b.w,b.h,b.d)
  for(const [i,b] of airport.hangars.entries()){
    const {x,z,w,d,h}=b
    solid(b,paint)
    for(const a of [0,PI]){
      const face=z+cos(a)*(d/2+.05)
      sign(-1,x,3.8,face,w-.83,7.36,a)
      sign(i+1,x,8.15,face,5.95,1.27,a)
      box(iron,x,7.51,face,w+.26,.18,.85)
      bulb(led,x,7.34,face+cos(a)*.34,w-.9,.087,.129)
      for(const dir of [-1,1]){
        box(dark,x+dir*(w/2-.19),3.82,face,.38,7.63,.22)
        box(red,x+dir*(w/2-.19),1.72,face,.386,.26,.24)
      }
    }
    for(const s of [-1,1]){
      box(0x5a6062,x,9.28,z+s*3.42,w+.58,.27,7.18,0,s*.12)
      surface(11,x+s*(w/2+.027),3.13,z,d-.12,6.21,s*half)
    }
    for(let j=-4;j<=4;j++)box(0x3b4243,x+j*w*.118,9.12,z,.096,.18,13.75)
    pool(0x9fa5a1,x,z+8,w,8)
  }
  function windows(b,n){
    const {x,z,w,d,h,base}=b
    for(let i=0;i<4;i++){
      const a=i*half,offset=(i%2?w:d)/2+.04,width=i%2?d:w
      for(let j=0;j<n;j++)surface(j%2+4,x+sin(a)*offset,base+.5+(j+.5)*(h-1)/n,
        z+cos(a)*offset,width-.16,(h-1)/n-.09,a)
    }
  }
  const t=airport.terminal
  solid(t,iron);windows(t,2)
  for(const dir of [-1,1]){
    const z=t.z+dir*6.11
    for(let j=-4;j<=4;j++)box(0x778184,t.x+j*2.77,3.58,z,.16,7.16,.29)
    box(iron,t.x,3.71,z,t.w+.39,.44,2.19)
    bulb(led,t.x,3.46,z+dir*.79,t.w-.4,.052,.14)
    box(dark,t.x,5.48,z+dir*.22,9.51,2.13,.34)
    sign(0,t.x,5.48,z+dir*.42,9.18,1.98,dir>0?0:PI)
    pool(0xb3a58d,t.x,z+dir*2,23,7.55)
  }
  box(0x32393d,t.x,7.47,t.z,24.14,.26,13.11)
  const [shaft,cab,antenna]=airport.tower
  solid(shaft,paint);solid(cab,dark);solid(antenna,iron)
  windows(cab,1)
  const {x,z}=shaft
  box(iron,x,13.04,z,7.51,.37,7.51)
  box(iron,x,17.13,z,7.86,.28,7.86)
  bulb(0xbad2ce,x,13.33,z,7.19,.084,7.19)
  for(let i=0;i<4;i++){
    const a=i*half
    for(const j of [-1,1])box(iron,x+j*1.78*cos(a)+2.43*sin(a),6.49,z-j*1.78*sin(a)+2.43*cos(a),.31,12.86,.19,a)
    sign(3,x+sin(a)*2.42,9.21,z+cos(a)*2.42,3.44,.97,a)
    box(red,x,18.12+i*.94,z,.34,.46,.34)
  }
  bulb(0xff4327,x,22.5,z,.32,.42,.32)
  bloom(0xf55535,x,22.5,z+.16,3.21,3.21,1)
  // Runway edge lights, taxiway studs and flush marker lights on both pads.
  for(const side of [-1,1]){
    for(let x=-90;x<=90;x+=9){
      const z=airport.runway.z+side*8.82
      bulb(led,x,.037,z,.29,.09,.19)
      pool(0xffd5a8,x,z,2.68,2.23)
      bulb(0x589ee5,x,.019,129+side*3.03,.19,.055,.17)
    }
    for(let j=-4;j<=4;j++){
      bulb(side<0?0x93f3b0:0xff5532,side*91.58,.022,144+j*1.75,.24,.062,.24)
      pool(side<0?0x5fa77a:0xb04827,side*91.58,144+j*1.75,2.21,2.18)
    }
  }
  for(const p of docks){
    if(p.kind!=='heli'&&p.kind!=='hoverbike')continue
    const radius=p.kind==='heli'?6.55:4.05
    for(let j=0;j<12;j++){
      const x=p.x+radius*sin(j*PI/6),z=p.z+radius*cos(j*PI/6)
      bulb(0xffb65d,x,.022,z,.176,.058,.176)
      pool(0xbd7e46,x,z,2.58,2.17)
    }
  }

  // Fixed quay. The deck starts on the navigable sidewalk, and extends
  // to the boat's gunwale without putting posts in the boarding path.
  for(const [i,{z:pier}] of marinas.entries()){
    box(0x413b35,-105.41,-.16,pier,3.91,.311,9.64)
    for(let j=-14;j<=14;j++)box(j%2?0x836449:0x8d735a,-105.41,-.018,pier+.33*j,3.89,.055,.318)
    for(const d of [-1,1]){
      box(iron,-107.11,.28,pier+4.29*d,.42,1.67,.42)
      bulb(led,-107.11,1.125,pier+4.29*d,.31,.144,.31)
      pool(0xe0b57c,-105.73,pier+4.29*d,4.87,4.81)
      box(0x3d4a4b,-106.32,1.71,pier+d*3.72,.12,3.42,.12)
    }
    box(iron,-106.32,3.36,pier,.18,.24,7.85)
    box(dark,-106.32,3.21,pier,.27,1.22,4.87)
    sign(24+i,-106.165,3.21,pier,4.71,1.118,half)
    sign(24+i,-106.475,3.21,pier,4.71,1.118,-half)
    bulb(led,-106.32,2.559,pier,.15,.066,4.65)
  }
  const channel=water[0]
  for(const s of [-1,1])for(let i=-7;i<=7;i++){
    const x=channel.x+6.6*i,z=channel.z+s*(channel.d/2-.8)
    box(red,x,-.39,z,.38,.62,.38)
    bulb(0xf2be71,x,-.055,z,.25,.11,.25)
  }
  buildHalls({box,bulb,disk,pool,bloom,surface,sign})
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const panels=new T.Mesh(geo,new T.MeshBasicMaterial({map:airfieldLabels(anisotropy)}))
  panels.name='airfield-signs'
  scene.add(panels)
}

export function cityEdges(box,bulb){
  function edge(x0,z0,x1,z1){
    const length=Math.hypot(x1-x0,z1-z0),x=(x0+x1)*.5,z=(z0+z1)*.5
    const a=Math.atan2(z0-z1,x1-x0)
    box(0x545652,x,.37,z,length,.75,.42,a)
    box(0x878479,x,.76,z,length,.08,.42,a)
    for(let j=4-length/2;j<length/2;j+=9){
      box(0x373d3a,x+cos(a)*j,.43,z-sin(a)*j,.048,.75,.47,a)
      bulb(0xd3a269,x+cos(a)*j-.24*sin(a),.61,z-sin(a)*j-.24*cos(a),.21,.055,.035,a)
    }
  }
  const l=bounds.minX-.42,r=bounds.maxX+.42,n=bounds.minZ-.42,s=bounds.maxZ+.42
  edge(l,s,r,s);edge(r,s,r,n);edge(r,n,l,n)
  let last=n
  for(const {z} of marinas){
    edge(l,last,l,z-4.8)
    last=z+4.8
  }
  edge(l,last,l,s)
}
