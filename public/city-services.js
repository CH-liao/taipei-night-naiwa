import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {cityTime} from './urban.js'
import {menus} from './market.js'
import {booths,onDuty,marketOpen} from './market-sites.js'
export {vendorKit,menus,orders} from './market.js'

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

// Fixed-size glyph cells keep the clock and dynamic notices in one call.
// A change in one digit touches only that UV range, with no canvas upload,
// mipmap generation or hidden synchronous GPU readback during play.
export function facilities(seconds){
  const {label,hour,weather,rain}=cityTime(seconds)
  const open=hour>=10&&hour<22,wet=rain>.1
  return [
    '信義 '+label+' '+(open?'商場營業中':'商場休息'),
    '西門 '+label+' '+(hour<9?'早場 09:00':hour<21?'日間放映':'午夜場'),
    '港區 '+label+' '+(wet?'防滑裝卸':hour<8?'早班進港':hour<16?'集貨中':'晚班出港'),
    '北投 '+weather+' '+(wet?'坡道濕滑':'溫泉街'),
    '松庭 '+label+' '+(hour<6?'夜間靜音':hour<17?'社區配送':'晚間取件'),
    '轉乘 '+label+' '+(wet?'雨天慢行':'自行車道'),
    '河濱 '+label+' '+(wet?'注意濕滑':'觀景步道')
  ]
}
const cellsPerBoard=[18,13,13,16,13,13,13,11,16,14,15,14,15,18,15,13,15,15,15]
const alphabet=[...new Set('0123456789:PA?  　←↓市區線再分進站中首班轉運夜間停駛客艙參觀空橋域架剩餘位河岸小心濕滑步道開放環西雨天減速車流密集保持距離夜食街晨間備料日間市集機坪接駁注意落石慢行早班裝卸日分揀晚出貨多雲陣雨細薄霧雷晴朗信義商場營業休息門映午港防北投坡溫泉松庭靜音社配送取件乘自濱景')]
const glyphIndex=new Map(alphabet.map((c,i)=>[c,i]))
const columns=16,maxChars=18
const corners=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]
export function cityDisplays(){
  const rows=Math.ceil(alphabet.length/columns)
  const canvas=document.createElement('canvas')
  canvas.width=columns*64;canvas.height=rows*64
  const c=canvas.getContext('2d')
  c.fillStyle='#091d26';c.fillRect(0,0,canvas.width,canvas.height)
  c.font='bold 46px "Microsoft JhengHei",sans-serif';c.textBaseline='middle';c.textAlign='center'
  c.fillStyle='white'
  for(const [i,ch] of alphabet.entries()){
    const y=Math.floor(i/columns)*64+34
    c.setTransform?.(1,0,0,.776,0,y*.224)
    c.fillText(ch,(i%columns)*64+32,y,50)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map,vertexColors:true})
  const g=new T.BufferGeometry(),batches=new Map(),length=512*maxChars*6
  const xyz=new T.BufferAttribute(new Float32Array(length*3),3),tex=new T.BufferAttribute(new Float32Array(length*2),2)
  const rgb=new T.BufferAttribute(new Float32Array(length*3),3)
  const inks=[0x78eee1,0xffd88a,0xc6e6ff,0x93e3bb].map(v=>new T.Color(v))
  for(const attr of [xyz,tex,rgb])attr.setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',xyz);g.setAttribute('uv',tex);g.setAttribute('color',rgb);g.setDrawRange(0,0)
  const mesh=new T.Mesh(g,material)
  freezeTransform(mesh)
  mesh.name='local-information';mesh.frustumCulled=false
  let changed=false,labels=[],step=-1
  const visible=cellsPerBoard.map(()=>[])
  function add(group,faces){batches.set(group,faces);changed=true}
  function remove(group){if(batches.delete(group))changed=true}
  function write(face,text,all){
    const {start,cells}=face
    const title=text.replace(/ +/g,' ')
    const padded=(' '.repeat(Math.max(0,Math.floor((cells-title.length)/2)))+title).padEnd(cells)
    let dirty=false
    for(let k=0;k<cells;k++){
      if(!all&&face.label?.[k]===padded[k])continue
      const id=glyphIndex.get(padded[k])??glyphIndex.get('?'),base=start+k*6
      for(let l=0;l<6;l++){
        const [i,j]=corners[l]
        tex.setXY(base+l,(id%columns+.047+i*.906)/columns,1-(Math.floor(id/columns)+.953-j*.906)/rows)
      }
      if(!all)tex.addUpdateRange(base*2,12)
      dirty=true
    }
    face.label=padded
    return dirty
  }
  function flush(){
    if(!changed)return
    let n=0
    for(const list of visible)list.length=0
    for(const attr of [xyz,tex,rgb])attr.clearUpdateRanges()
    for(const faces of batches.values())for(const face of faces){
      const {index,points,cells}=face,ink=inks[index%4]
      visible[index].push(face)
      xyz.array.set(points,n*3)
      face.start=n
      write(face,labels[index],true)
      for(let k=0;k<cells*6;k++)rgb.setXYZ(n++,ink.r,ink.g,ink.b)
    }
    if(n)for(const attr of [xyz,tex,rgb]){
      attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true
    }
    g.setDrawRange(0,n);changed=false
  }
  function update(tick=0,cars,craft){
    const seconds=Math.max(0,tick/30||0),period=Math.floor(seconds*2)
    if(step===period)return
    step=period
    const next=displays(seconds,cars,craft).concat(facilities(seconds))
    let dirty=false
    for(let i=0;i<next.length;i++)if(labels[i]!==next[i]){
      for(const face of visible[i])if(write(face,next[i],false))dirty=true
    }
    if(dirty)tex.needsUpdate=true
    labels=next
  }
  update()
  return {mesh,update,add,remove,flush,missing:text=>[...text].filter(ch=>!glyphIndex.has(ch))}
}
export function sectorDisplays(group,shared,box,light){
  const faces=[]
  function board(x,y,z,w,index,side=1,bow=0){
    const h=w/8,cells=cellsPerBoard[index]
    const points=[],arc=t=>z+side*bow*(1-4*t*t)
    if(!bow)box(x,y,z,w+.14,h+.12,.162,0x283035)
    for(let k=0;k<cells;k++){
      const center=(k+.5)/cells-.5
      if(bow){
        box(x+w*center,y,arc(center)-side*.18,w/cells+.014,h+.13,.273,0x233543)
        light(x+w*center,y-h/2-.033,arc(center),w/cells-.003,.048,.17,0x74e9e2)
      }
      for(const [i,j] of corners){
        const t=(k+i)/cells-.5
        points.push(x+w*side*t,y+(j-.5)*h,arc(t)+side*.086)
      }
    }
    if(!bow)light(x,y-h*.5-.039,z,w*.74,.018,.182,0x6eafa9)
    faces.push({index,cells,points})
  }
  function finish(){
    if(faces.length)shared.services.add(group,faces)
  }
  return {board,finish}
}

// One text atlas and one draw for the service lamps of both banks.
function serviceLamps(scene){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 47px sans-serif'
  for(const [i,label] of ['●　營 業 中','暫 停 接 單','休 息 至 16:00','●　取 餐 口'].entries()){
    ctx.fillStyle=['#044136','#612f1c','#262a31','#074258'][i]
    ctx.fillRect(0,i*64,512,64)
    ctx.fillStyle=['#b9fff0','#ffcd88','#d1d1ca','#c4f7ff'][i]
    ctx.fillText(label,256,i*64+34)
    ctx.fillRect(0,i*64+60,512,4)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const g=new T.BufferGeometry(),pos=[],uv=[],index=[]
  for(const {x,z,front} of booths){
    const start=pos.length/3
    for(const dy of [-1,1])for(const side of [-1,1]){
      pos.push(x+front*2.24,2.32+.12*dy,z-front*side*.83)
      uv.push((1+side)/2,0)
    }
    index.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  const tex=new T.Float32BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',tex);g.setIndex(index)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,toneMapped:false}))
  const last=new Int8Array(booths.length).fill(-1),corners=[0,1,2,2,1,3]
  mesh.visible=false;scene.add(mesh)
  return {mesh,update(p,npcs,opened,limit){
    let count=0,dirty=false,changed=false
    for(let i=0;i<booths.length;i++){
      const b=booths[i]
      if((p.x-b.x)**2+(p.z-b.z)**2>limit*limit)continue
      const n=npcs.get(b.id)
      const status=!opened?2:!onDuty(b,n)?1:n.intent==='trade'?3:0
      if(status!==last[i]){
        last[i]=status;dirty=true
        for(let k=0;k<4;k++)tex.setY(i*4+k,1-(status+(k<2?.986:.014))/4)
      }
      const offset=i*4
      if(g.index.array[count]!==offset){
        for(let k=0;k<6;k++)g.index.array[count+k]=offset+corners[k]
        changed=true
      }
      count+=6
    }
    g.setDrawRange(0,count)
    if(changed)g.index.needsUpdate=true
    if(dirty)tex.needsUpdate=true
    mesh.visible=count>0
  }}
}

export function foodSteam(scene){
  const vents=booths.filter(b=>b.type!==3)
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
  const lamps=serviceLamps(scene)
  function hide(){cloud.visible=lamps.mesh.visible=false}
  function prime(){
    // Warm the sprite shader, its radial texture and the reusable position
    // buffer in a normal scene pass. The point stays under the terrain.
    xyz.setXYZ(0,0,-120,0);xyz.needsUpdate=true
    g.setDrawRange(0,1);cloud.visible=true
  }
  function update(p,t,npcs,tick,limit=84){
    if(p.x> -381+limit||p.x< -907-limit||p.z> -312+limit||p.z< -552-limit||p.y>limit){hide();return}
    const opened=marketOpen(cityTime((tick??0)/30).hour)
    if(npcs)lamps.update(p,npcs,opened,limit)
    if(!opened||p.y>44){cloud.visible=false;return}
    let i=0
    for(const b of vents){
      const {x,z,seed}=b
      if((p.x-x)**2+(p.z-z)**2>38**2)continue
      if(npcs&&!onDuty(b,npcs.get(b.id)))continue
      for(let k=0;k<3;k++){
        const u=(t*(.51+seed%5*.037)+k/3+seed*.17)%1
        xyz.setXYZ(i++,b.counter.x+Math.sin(seed+t*2+k)*.115,1.14+u*.96,z+(seed%2?1:-1)*1.61+u*.187+.076*k)
      }
    }
    g.setDrawRange(0,i);cloud.visible=i>0
    if(i)xyz.needsUpdate=true
  }
  return {hide,update,prime}
}

export function marketRoof(kit,x,z,cloth,pale,{box,detail,light,brace,round,sign}){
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
  // Side-on signs, folding awnings and sprung counter carts interrupt
  // the long lines of vendors. The wings open above the customer path.
  const run=(seed*29+Math.floor(seed/7))%11
  if(run<4){
    const pos=x+front*2.98,shade=height-.025
    for(let i=-3;i<=3;i++){
      const v=z+i*.64,c=i%2?cloth:pale
      brace(pos,shade,v,1.63,.102,.635,c,-front*.22)
      detail(pos+front*.771,shade-.23,v,.06,.153,.634,c)
    }
    for(const s of [-1,1])brace(pos-.16*front,shade-.383,z+s*2.149,1.76,.06,.067,frame,.314*front)
  }else if(run<8&&sign){
    const a=x+front*2.428,b=z+(seed%2?1:-1)*1.566
    const y=height+.891
    box(a,y,b,1.66,1.372,.239,frame)
    sign(a,y,b+.126,1.56,.53,menus[kit.menu],1)
    sign(a,y,b-.126,1.56,.53,menus[kit.menu],-1)
    for(const s of [-1,1]){
      box(a+s*.655,height+.169,b,.087,.473,.079,frame)
      light(a,y+s*.574,b,1.486,.047,.261,pale)
    }
  }else if(round&&kit.type!==0){
    const edge=x+front*2.094
    for(const side of [-1,1]){
      const v=z+side*1.649
      round(edge,.341,v,.646,.138,.646,0x343237,true)
      round(edge+front*.062,.341,v,.386,.102,.386,0xb69976,true)
    }
    box(edge-front*.044,.698,z,.104,.113,3.81,0xdbc791)
  }
  // Condenser, hood, pan handles, napkin bin and a separate pickup screen.
  const rear=x-front*1.17
  if(kit.type!==3){
    box(rear,height+.42,z+1.38,.54,1.47,.54,0x808481)
    box(rear,height+1.21,z+1.38,.737,.12,.74,0x45464b)
    detail(rear,2.253,z+1.38,1.27,.22,1.136,0xb1a59a)
  }
  detail(x+front*1.42,1.102,z-2.111,.128,.686,.336,frame)
  detail(x+front*1.495,1.262,z-2.111,.044,.278,.273,0x4d8b89)
  detail(x+front*1.314,.899,z+2.094,.32,.28,.33,0xe2dac9)
  for(let k=0;k<3;k++)detail(x+front*1.202,.878,z-.57+.24*k,.135,.148,.13,[0xe29144,0x914838,0xb3aa62][(seed+k)%3])
}
