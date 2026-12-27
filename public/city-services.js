import * as T from 'three'
import {cityTime} from './urban.js'
import {solids} from './world-regions.js'

// Room time, not the user's location or a connection to real transit services.
export function displays(seconds,cars,craft){
  const {label,hour,minute,weather,rain}=cityTime(seconds),m=hour*60+minute
  const departure=(offset,period)=>(period+offset-m%period)%period
  const rail=departure(2,8),bus=departure(4,12),next=departure(14,20)
  const active=hour>=5
  const stands=[new Set(),new Set()]
  let airborne=0,traffic=0
  if(cars)for(const v of cars.values()){
    if(!Number.isFinite(v.y))continue
    if(v.y>4&&Math.abs(v.x+448)<10)traffic++
    if(v.y> -2.6)continue
    const i=v.x<576?1:0,dx=v.x-(i?432:720),dz=v.z-(i?672:-240)
    if(Math.abs(dx)>18||Math.abs(dz+9)>13||Math.abs(dz+9)<5)continue
    stands[i].add((dz< -9?6:0)+Math.min(5,Math.floor((dx+18)/6)))
  }
  if(craft)for(const v of craft.values()){
    if(v.x>235&&v.z< -650&&v.y>5&&!v.grounded)airborne++
  }
  const status=(n)=>n?'再 '+n+' 分':'進站中'
  return [
    label+'  市區線  '+(active?status(rail):'首班 05:02'),
    '轉運 02  '+(active?status(bus):'夜間停駛'),
    'A8  客艙參觀  ←  空橋',
    label+'  '+weather+'  空域 '+airborne+' 架',
    ...stands.map(set=>'P   剩餘 '+String(12-set.size).padStart(2,'0')+' 位  ↓'),
    '河岸  '+weather+'   '+(rain>.1?'小心濕滑':'步道開放'),
    '環西  '+(rain>.1?'雨天減速':traffic>5?'車流密集':'保持車距'),
    '夜食街   '+label+'   '+(hour<5?'晨間備料':hour>=17?'夜間市集':'日間市集'),
    '機坪接駁   '+(active?status(next):'首班 05:14'),
    label+'   '+weather+'   '+(rain>.1?'注意落石':'步道慢行'),
    label+'   '+(hour<8?'早班裝卸':hour<16?'日班分揀':'晚班出貨')
  ]
}

// One shared, low-frequency display atlas. Sector faces use static UVs.
// Do not rebuild sign geometries or allocate one texture per shop.
export function cityDisplays(){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  canvas.width=512;canvas.height=12*64
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map})
  // All loaded sectors share this single draw. Only change the attribute
  // ranges on streaming events, never in the middle of a sign refresh.
  const g=new T.BufferGeometry(),batches=new Map()
  const xyz=new T.BufferAttribute(new Float32Array(256*18),3),tex=new T.BufferAttribute(new Float32Array(256*12),2)
  g.setAttribute('position',xyz);g.setAttribute('uv',tex);g.setDrawRange(0,0)
  const mesh=new T.Mesh(g,material)
  mesh.name='local-information';mesh.frustumCulled=false
  let changed=false
  function add(group,pos,uv){batches.set(group,{pos,uv});changed=true}
  function remove(group){if(batches.delete(group))changed=true}
  function flush(){
    if(!changed)return
    let n=0
    for(const {pos,uv} of batches.values()){
      xyz.array.set(pos,n*3);tex.array.set(uv,n*2)
      n+=pos.length/3
    }
    xyz.needsUpdate=tex.needsUpdate=true
    g.setDrawRange(0,n);changed=false
  }
  let last=[],step=-1
  function update(tick=0,cars,craft){
    const seconds=Math.max(0,tick/30||0),period=Math.floor(seconds*2)
    if(step===period)return
    step=period
    const labels=displays(seconds,cars,craft)
    let dirty=false
    c.font='bold 39px "Microsoft JhengHei",sans-serif';c.textBaseline='middle'
    for(const [i,text] of labels.entries()){
      if(last[i]===text)continue
      const y=64*i
      c.fillStyle='#0c202a';c.fillRect(0,y,512,64)
      c.fillStyle=['#78eee1','#ffd88a','#c6e6ff','#93e3bb'][i%4]
      c.fillRect(6,y+8,5,48);c.fillRect(498,y+8,8,8)
      c.fillText(text,23,y+34,461)
      dirty=true
    }
    if(dirty)map.needsUpdate=true
    last=labels
  }
  update()
  return {mesh,update,add,remove,flush}
}
export function sectorDisplays(group,shared,box,light){
  const pos=[],uv=[]
  function board(x,y,z,w,index,side=1){
    const h=w/8
    box(x,y,z,w+.14,h+.12,.162,0x283035)
    light(x,y-h*.5-.039,z,w*.74,.018,.182,0x6eafa9)
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      pos.push(x+side*(i-.5)*w,y+(j-.5)*h,z+side*.084)
      uv.push(.002+i*.996,1-(index+.977-j*.954)/12)
    }
  }
  function finish(){
    if(!pos.length)return
    shared.services.add(group,pos,uv)
  }
  return {board,finish}
}

// The two banks have different vendor sequences. Vary the section and
// slope of the roof while matching the original 4 x 5 m solid counters.
export function vendorKit(x,z){
  const aisle=x< -440?Math.round(x/128)*128:-392,front=x<aisle?1:-1
  const n=Math.round(z/8),series=Math.round((aisle+896)/32)
  const seed=Math.abs(503+series*23+n*(front===1?5:3)+(front===1?7:24))
  return {front,seed,type:seed%4,roof:Math.floor(seed/4)%4,menu:seed%8,
    depth:5.53+.16*(seed%5),height:2.74+.064*(seed%6)}
}

export function foodSteam(scene){
  const vents=[]
  for(const b of solids){
    if(b.style==='stall'){
      const kit=vendorKit(b.x,b.z)
      if(kit.type!==3)vents.push([b.x+kit.front*1.87,b.z,kit.seed])
    }
  }
  const mist=new Uint8Array(32*32*4)
  for(let i=0;i<1024;i++){
    const u=(i%32-15.5)/16,v=((i>>5)-15.5)/16
    const fade=Math.max(0,1-u*u-v*v)
    mist[4*i]=mist[4*i+1]=mist[4*i+2]=255
    mist[4*i+3]=Math.round(255*fade*fade)
  }
  const map=new T.DataTexture(mist,32,32)
  map.magFilter=T.LinearFilter;map.needsUpdate=true
  const g=new T.BufferGeometry(),xyz=new T.BufferAttribute(new Float32Array(vents.length*9),3)
  xyz.setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',xyz)
  const cloud=new T.Points(g,new T.PointsMaterial({size:.52,map,depthWrite:false,transparent:true,opacity:.16}))
  cloud.visible=false;cloud.frustumCulled=false;scene.add(cloud)
  function hide(){cloud.visible=false}
  function prime(){
    // Warm the sprite shader, its radial texture and the reusable position
    // buffer in a normal scene pass. The point stays under the terrain.
    xyz.setXYZ(0,0,-120,0);xyz.needsUpdate=true
    g.setDrawRange(0,1);cloud.visible=true
  }
  function update(p,t){
    if(p.x> -338||p.z> -285||p.z< -580||p.y>44){hide();return}
    let i=0
    for(const [x,z,seed] of vents){
      if((p.x-x)**2+(p.z-z)**2>38**2)continue
      for(let k=0;k<3;k++){
        const u=(t*(.51+seed%5*.037)+k/3+seed*.17)%1
        xyz.setXYZ(i++,x+Math.sin(seed+t*2+k)*.115,1.38+u*.96,z+u*.187+.076*k)
      }
    }
    g.setDrawRange(0,i);cloud.visible=i>0
    if(i)xyz.needsUpdate=true
  }
  return {hide,update,prime}
}

export const menus=['酥炸杏鮑菇','紅麵線','炙燒魚串','鮮奶茶','鹽酥雞','蚵仔麵線','甜不辣','青梅冰飲']
export const orders=['小份 55　大份 85','外帶取餐 →','現點現烤 65','半糖　少冰　45','線上點餐　取餐口','加辣　加蒜　60','綜合串 70','無糖　微冰　50']

export function marketRoof(kit,x,z,cloth,pale,{box,detail,light,brace}){
  const {front,depth,height,roof,seed}=kit,frame=0x36414b
  box(x,height,z,5.09,.21,depth,cloth)
  if(roof===0){
    for(const side of [-1,1])brace(x+side*1.25,height+.36,z,2.64,.113,depth,pale,-side*.206)
    box(x,height+.65,z,.116,.16,depth+.17,frame)
  }else if(roof===1){
    box(x,height+.29,z,3.76,.6,depth-.39,frame)
    for(let j=-2;j<=2;j++)box(x+front*1.9,height+.315,z+j*.95,.103,.42,.89,cloth)
    light(x+front*1.945,height+.602,z,.147,.056,depth-.51,pale)
  }else if(roof===2){
    brace(x,height+.39,z,5.29,.142,depth,0x476274,front*.11)
    for(let i=-2;i<=2;i++)brace(x,height+.47,z+i*1.01,5.3,.055,.04,0xa5b8b6,front*.11)
  }else{
    for(let i=-3;i<=3;i++)box(x,height+.165,z+i*depth/7,5.12,.13,depth/7,i%2?cloth:pale)
    for(const s of [-1,1])box(x+s*2.21,height+.34,z,.058,.126,depth,frame)
  }
  // Condenser, hood, pan handles, napkin bin and a separate pickup screen.
  const rear=x-front*1.17
  if(kit.type!==3){
    box(rear,height+.42,z+1.38,.54,1.47,.54,0x808481)
    box(rear,height+1.21,z+1.38,.737,.12,.74,0x45464b)
    detail(rear,2.253,z+1.38,1.27,.22,1.136,0xb1a59a)
  }
  detail(x+front*1.67,1.42,z-1.97,.34,.68,.11,frame)
  light(x+front*1.859,1.481,z-1.97,.044,.29,.38,0x7dcac9)
  detail(x+front*1.56,1.21,z+1.97,.32,.28,.33,0xe2dac9)
  for(let k=0;k<3;k++)detail(x-front*.82,1.217,z-1.75+.24*k,.135,.33,.13,[0xe29144,0x914838,0xb3aa62][(seed+k)%3])
}
