import {byId} from './exploration.js'
import * as T from 'three'
import {wallArt,prepareWall} from './research-walls.js'
import {structureWalls} from './site-layout.js'
import {trainingGates,craneBaseX,labRows} from './eclipse.js'

// Reuse the slab rectangles, including all cutouts. The entry lobby and
// loading apron are at grade and have no separate structural floor.
export function deckPatches(a){
  if(a.id==='bay')return [[1628,-1470,54,28],[1628,-1418,54,28],[1608.5,-1444,15,24],[1647.5,-1444,15,24],[1616.5,-1489,17,10]]
  if(byId[a.id]&&a.y===byId[a.id].base&&!byId[a.id].sea)return [[a.x,a.z,a.w,a.d]]
  return a.pieces.filter(p=>Math.abs(p[1]+p[4]*.5-a.y)<.001).map(p=>[p[0],p[2],p[3],p[5]])
}
function finish({id,y,z,label}){
  if(byId[id]&&id!=='lab'){
    if(label.includes('車庫')||label.includes('停車'))return 'apron'
    if(id==='inn'||id==='home'&&y>0||id==='casino')return 'wood'
    if(id==='medical'||id==='terminal'||id==='atc')return 'static'
    if(id==='west'||id==='east'||id==='mall'||id==='tower')return 'tile'
    if(id==='aquarium'||id==='sky')return 'ceramic'
    if(id==='power'||id==='ship'||id==='rig'||id==='command')return 'steel'
    return 'stained'
  }
  if(id==='abyss')return y>0?'salt':z===126?'grate':label.includes('宿舍')?'wood':label.includes('故障')?'stained':y===-43?'steel':'rubber'
  if(id==='bay'||y===22)return 'apron'
  if(id==='drain')return 'stained'
  if(id==='mine')return 'ballast'
  if(id==='lab')return ({0:'resin',7:'static',14:'steel','-8':'range','-16':'tile','-26':'ceramic'})[y]||'titanium'
  return 'titanium'
}
const palette={
  salt:'#597684',grate:'#405765',wood:'#81644e',stained:'#426775',steel:'#334457',
  rubber:'#355665',apron:'#787879',ballast:'#514738',resin:'#596773',static:'#8b9799',
  range:'#494e58',tile:'#82939c',ceramic:'#414568',titanium:'#292c41'
}
const stock=new Map()
function surface(name){
  if(stock.has(name))return stock.get(name)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=384
  const g=canvas.getContext('2d')
  let seed=1179
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const paint=(c,x,z,w,h)=>{g.fillStyle=c;g.fillRect(x,z,w,h)}
  const metal=['salt','steel','grate','titanium','ceramic'].includes(name)
  const rough=['ballast','apron','salt','stained'].includes(name)
  paint(palette[name],0,0,384,384)
  const w=name==='wood'?24:name==='apron'?384:metal?192:96
  const h=name==='wood'?192:name==='apron'?384:metal?128:96
  for(let x=0;x<384;x+=w)for(let z=name==='wood'&&x%48?-96:0;z<384;z+=h){
    paint('rgba(0,8,17,'+rand()*.13+')',x,z,w,h)
    if(name==='ballast')continue
    paint('#02091699',x,z,w,2);paint('#02091699',x,z,2,h)
    paint('#f4ffff42',x+2,z+2,w-2,1);paint('#f4ffff42',x+2,z+2,1,h-2)
    if(metal){
      for(const u of [x+7,x+w-6])for(const v of [z+7,z+h-6]){
        paint('#92a7b7',u-2,v-1,5,5);paint('#0d1a29',u-2,v-2,5,4)
      }
      for(let i=0;i<4;i++)paint('#132134',x+76+i*11,z+10,7,3)
      paint('#899aab47',x+17,z+6,w-34,1)
    }
    if(name==='wood')for(let j=0;j<16;j++)paint('#ffd39a13',x+rand()*w,z+rand()*h,1,rand()*82)
    if(name==='static')paint('#bb8763',x+3,z,1,h)
  }
  if(name==='grate'||name==='rubber'||name==='salt'){
    for(let v=0;v<384;v+=12)for(let u=0;u<384;u+=12){
      const x=u+(v%24?5:0)
      paint(name==='grate'?'#0c1824':'#10253957',x,v,8,name==='grate'?8:3)
      paint('#bce6ec46',x,v-1,8,1)
    }
  }
  if(rough)for(let i=0;i<1100;i++){
    paint(i%3?'#25323f26':'#dbb98b39',rand()*384,rand()*384,rand()*5,rand()*4)
  }
  for(let i=0;i<74;i++)paint('#c9ddea13',rand()*384,rand()*384,rand()*23,.8)
  const img=g.getImageData(0,0,384,384)
  for(let i=0;i<img.data.length;i+=4){
    const d=(rand()-.5)*(rough?35:13)
    for(let k=0;k<3;k++)img.data[i+k]+=d
  }
  g.putImageData(img,0,0)
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const mat=new T.MeshPhongMaterial({map,specular:rough?0x111820:0x38435a,shininess:name==='stained'?46:24,
    polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-1})
  stock.set(name,mat)
  return mat
}

// One single-channel occlusion map per deck, reused on return visits.
// The footprint, not the number of texels, determines the triangle count.
const shaded=new WeakMap()
export function deckShading(a){
  const patches=deckPatches(a),{id,y}=a
  const left=Math.min(...patches.map(([x,,w])=>x-w/2))
  const top=Math.min(...patches.map(([,z,,d])=>z-d/2))
  const w=Math.max(...patches.map(([x,,w])=>x+w/2))-left
  const d=Math.max(...patches.map(([,z,,d])=>z+d/2))-top
  const width=Math.ceil(w*3),height=Math.ceil(d*3),dx=w/width,dz=d/height
  const pixels=new Uint8Array(width*height).fill(247)
  for(const b of structureWalls){
    if(b.site!==id||b.base>y+.15||b.base+b.h<=y+.15)continue
    const first=Math.max(0,Math.floor((b.x-b.w/2-left-1.4)/dx))
    const last=Math.min(width-1,(b.x+b.w/2-left+1.4)/dx)
    if(first>last)continue
    for(let j=Math.max(0,Math.floor((b.z-b.d/2-top-1.4)/dz));j<=Math.min(height-1,(b.z+b.d/2-top+1.4)/dz);j++){
      const depth=Math.max(0,Math.abs(top+(j+.5)*dz-b.z)-b.d/2)
      for(let i=first;i<=last;i++){
        const u=Math.max(0,Math.abs(left+(i+.5)*dx-b.x)-b.w/2),n=i+width*j
        pixels[n]=Math.min(pixels[n],33+160*Math.sqrt(u*u+depth*depth))
      }
    }
  }
  const ao=new T.DataTexture(pixels,width,height,T.RedFormat)
  ao.channel=1;ao.magFilter=ao.minFilter=T.LinearFilter;ao.needsUpdate=true
  return {left,top,w,d,ao}
}
export function deckGeometry(a,shade){
  const {left,top,w,d}=shade
  const pos=[],uv=[],uv1=[],indices=[]
  for(const [x,z,width,depth] of deckPatches(a)){
    const base=pos.length/3
    for(const dz of [-.5,.5])for(const dx of [-.5,.5]){
      const u=x+dx*width,v=z+dz*depth
      pos.push(u,a.y+.009,v);uv.push((u-a.x)/4,(a.z-v)/4)
      uv1.push((u-left)/w,(v-top)/d)
    }
    indices.push(base,base+2,base+1,base+1,base+2,base+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}
function deckMaterial(a){
  let shade=shaded.get(a)
  if(!shade){
    shade=deckShading(a)
    shade.material=surface(finish(a)).clone()
    shade.material.aoMap=shade.ao
    shaded.set(a,shade)
  }
  return shade
}
// Use the lobby iterator's CPU budget; compile the shared variant once and
// spread texture creation over idle slices, without constructing any rooms.
export function* prepareDecks(renderer,camera,scene,decor){
  const uploaded=new Set()
  for(const a of decor){
    if(a.kind!=='explore'||!hasDeck(a))continue
    const shade=deckMaterial(a),{map}=shade.material
    if(!uploaded.size){
      const sample=new T.Mesh(deckGeometry(a,shade),shade.material)
      yield renderer.compileAsync(sample,camera,scene).finally(()=>sample.geometry.dispose())
    }
    if(!uploaded.has(map)){
      renderer.initTexture(map)
      uploaded.add(map)
    }
    const board=deckIds.has(a.id)&&prepareWall(a)
    if(board&&!uploaded.has(board.map)){
      renderer.initTexture(board.map)
      uploaded.add(board.map)
      yield
    }
    renderer.initTexture(shade.ao)
    yield
  }
}
const deckIds=new Set(['lab','mine','drain','bay','vault','prototype','tube','abyss'])
const hasDeck=a=>deckIds.has(a.id)||byId[a.id]&&a.id!=='ruins'&&deckPatches(a).length
export function researchDeck(a,k){
  if(!hasDeck(a)||typeof document==='undefined'||!k.group)return
  const {x,y,z,id,label}=a
  const shade=deckMaterial(a)
  if(deckIds.has(id))wallArt(a,k)
  const mesh=new T.Mesh(deckGeometry(a,shade),shade.material)
  if(!deckIds.has(id))mesh.name='venue-floor'
  k.group.add(mesh)
  if(!deckIds.has(id))return
  const mark=(u,v,w,d,c=0x222b34)=>k.detail(u,y+.017,v,w,.009,d,c)
  const wear=(u,v,r)=>{for(let j=0;j<9;j++)mark(u+r*.7*Math.sin(j*3.67),v+r*.59*Math.cos(j*2.3),r*(.12+.07*(j%4)),r*.13,0x222733)}
  const drain=(u,v)=>{mark(u,v,.46,12);for(let j=0;j<46;j++)k.detail(u,y+.025,v-5.8+j*.258,.39,.008,.09,0x657c87)}
  if(id==='bay'||id==='lab'&&y===0){
    const u=id==='bay'?1616.5:x,start=id==='bay'?-1493:-1480
    for(const s of [-1,1]){
      for(let j=0;j<39;j++){
        mark(u+s*.91+Math.sin(j*.164)*.24,start+j*.64,.21,.57,j%4?0x404850:0x505965)
        if(!(j%3))mark(u+s*3,start+j*.64,.13,1.32,0xcab275)
      }
      mark(u+s*1.4,start+11,2.72,1.94)
    }
    wear(u+2,start+7,1.35)
  }else if(id==='lab'&&y===-8){
    const [lane,row]=labRows[1]
    for(let j=0;j<6;j++){
      mark(lane-4,row+2+j*2.5,9,.09,0xaea697)
      wear(lane-6+j%3,row+2.7+j*2.5,.91)
    }
  }else if(id==='lab'&&y===-16){
    const [tank,row]=labRows[0]
    drain(tank-8,row+8)
    // Skirt the quarantine shutter and cross the open half of the doorway.
    for(let j=0;j<23;j++){
      const v=row+1.28+Math.min(j,7)*.45+.27*(j%2)+(j===0?.185:j>=12?-.24:0)
      mark(tank+3+j*.49,v,.28,.145,0x446a71)
    }
  }else if(id==='lab'&&y===-26){
    for(const [i,b] of trainingGates.entries())for(const s of [-1,1]){
      for(let j=0;j<10;j++)mark(b.x+(i?-.9:.9)+s*.26,b.z+.3+j*.63,.054,.55,0x8391a3)
    }
  }else if(id==='vault'||id==='tube'||id==='prototype'){
    for(const side of [-1,1]){
      mark(x+side*4,z,.42,a.d-.4,0x111422)
      k.detail(x+side*4,y+.026,z,.12,.007,a.d-.4,0x737a87)
      if(id==='vault')for(let j=0;j<3;j++)wear(craneBaseX(side,j),z-11+j*11,2.8)
    }
  }else if(id==='mine'){
    for(let j=0;j<23;j++)mark(x,z-14+j*1.26,3.13,.36,0x493327)
  }else if(id==='drain'){
    for(const s of [-1,1])mark(x,z+s*3.14,35,.64,0x173839)
  }else if(id==='abyss'&&label.includes('故障')){
    for(const s of [-1,1]){drain(x+s*11,z-9);wear(x+s*13,z-4,2.6)}
  }else if(id==='abyss'&&z===126){
    for(const s of [-1,1])for(let i=-8;i<=8;i++){
      mark(x+10*s,z+i,.53,.61,0xc69848)
      mark(x+11*s,z+i,.2,.2)
      if(i%2===0)mark(x+s*(2.5+i*.23),z+i,.34,2.3,0x293542)
    }
  }
}
