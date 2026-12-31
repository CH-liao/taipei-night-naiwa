// The plaza prints share the sector sign sheet. Steel and backing panels are
// indexed with the same dimensions used to hang the printed faces.
export const prints=[
  '你的市長 奶伯洋 ｜ 台北順起來 · FUTURE SOON',
  '台北大洋流 · FUTURE SOON',
  '台北市長候選人 奶伯洋 競選總部 · 北平東路',
  'SOON 順 ｜ 台北順起來 ｜ 你的市長 奶伯洋',
  '台北順起來','你的市長 奶伯洋','北平東路','北平東路｜傳單'
]
export const isPressVan=id=>id==='vPress1'||id==='vPress2'
const steel=0x34454b,green=0x1f5b4f,orange=0xe86f2c
export function installCampaign({solid,decor,blocks,solids,crossesRoad,point}){
  const piece=(x,z,w,d,h,base,paint=steel)=>Object.assign(solid(x,z,w,d,h,base,'campaign'),{paint})
  function poster(x,z,w,h,base,id,side=1,freestanding=false){
    const backing=piece(x,z,w,.18,h,base,green)
    decor.push({kind:'campaign',x,z,y:base+h/2,backing,id,side,freestanding})
  }
  function billboard(x,z,w,h,base,id,side,lot){
    for(const s of [-1,1]){
      const post=piece(x+s*w*.39,z,.38,.46,2.8,base)
      // Individual legs can meet different tiers of a stepped roof. Fit
      // them as soon as the actual facade planes are indexed in map.js.
      if(lot)(lot.signMounts??=[]).push(post)
    }
    poster(x,z,w,h,base+2.8,id,side,true)
  }
  // South-facing arcade with a clear central aisle. The low dais is accessible
  // on foot, and there is no column at the busway or at the crossing.
  piece(146,-542,52,28,17,0,0xd4c8af)
  piece(146,-523,54,10,.6,5.2,green)
  for(const x of [121,132,160,171]){
    piece(x,-519,1.6,1.4,5.2,0,0xe2dbcc)
    poster(x,-518.21,1.53,3.64,.76,3)
  }
  piece(146,-523,24,9,.18,0,0x9e7356)
  poster(146,-527.91,24,3.85,.75,1)
  poster(146,-517.91,54,2.7,5.14,2)
  poster(146,-527.91,44,7.44,9.45,0)
  billboard(146,-530,36,6.6,17,1)
  for(const side of [-1,1]){
    const x=146+side*30
    piece(x,-510,1,1,5.8,0)
    poster(x,-509.41,1.95,4.6,1,3)
    billboard(x,-493,10,2.25,0,side>0?4:5)
  }
  decor.push({kind:'beipingPlaza',x:146,y:0,z:-513})
  point(146,-502,'beiping',{x:146,y:0,z:-480})
  // Continue the prints over the station exit and on existing solid facades.
  // Use the actual wall plane so signs stay attached across procedural lots.
  for(const side of [-1,1])poster(43+side*14,-508.41,15,1.72,4.1,side<0?4:5)
  for(const [cx,cz,id] of [[240,-528,1],[240,-432,0],[144,-432,5],[-48,-432,4],[-384,-240,1],[-512,-144,4],[-640,-48,3]]){
    const facade=blocks.filter(b=>Math.abs(b.x-cx)<52&&Math.abs(b.z-cz)<48&&b.h>7)
      .sort((a,b)=>b.z-a.z||a.x-b.x)[0]
    if(!facade)continue
    const {x,z,w,d,h}=facade,side=cz===-432?-1:1
    if(id===3)poster(x,z+side*(d/2+.09),1.55,3.3,.21,id,side)
    else if(id>=4)poster(x,z+side*(d/2+.09),w*.92,1.5,4,id,side)
    else billboard(x,z,w*.87,Math.min(4,w*.24),h,id,side,facade)
  }
  for(const x of [23,63,121,165,212,252]){
    const z=-470.8
    if(crossesRoad(x,z,.4)||solids.some(b=>b.base<5&&Math.abs(x-b.x)<b.w/2+1.1&&Math.abs(z-b.z)<b.d/2+.3))continue
    piece(x,z,.23,.24,4.55,0)
    poster(x,z-.21,1.62,3.44,1.09,3,-1)
  }
}

export function drawCampaign(a,{panel,light,quad,box,beam}){
  if(a.kind==='beipingPlaza'){
    quad(146,-510,60,36,.013,0x928d82)
    for(let k=-6;k<=6;k++)quad(146+k*4,-507,.09,25,.016,0xc9c3aa)
    for(const x of [116,176])light(x,5.85,-510,1.1,.1,1.1,0xffbd6e)
    for(const x of [121,132,160,171]){
      light(x,4.72,-519,1.7,.12,1.5,0xffdc9e)
      light(x,5.15,-523,.47,.05,7,0xfff5e1)
    }
    for(let i=-5;i<=5;i++)for(const s of [-1,1]){
      const z=-542+s*14.01
      if(s<0)box(146+4.6*i,9.1,z,4.1,13.1,.08,0x416064)
      for(const y of [6,10,14])box(146+4.6*i,y,z,4.12,.39,.14,green)
    }
    for(const s of [-1,1])for(let j=-2;j<=2;j++){
      box(146+s*26.01,9,-542+j*5, .09,13,4.45,0x314d54)
      for(const y of [4,8,12,16])light(146+s*26.07,y,-542+j*5,.05,.1,4.45,0xffbe59)
    }
    light(146,5.16,-517.75,54,.14,.14,0xffdc9e)
    light(146,.18,-518.5,24,.035,.04,orange)
    return
  }
  const {x,y,z,side,id,backing:{w,h}}=a
  panel(x,y,z+side*.104,w,h,prints[id],side>0?0:Math.PI,'green')
  if(a.freestanding)panel(x,y,z-side*.104,w,h,prints[id],side>0?Math.PI:0,'green')
  light(x,y+h/2,z,w,.055,.2,id===1?0xfff5e1:0xffaa54)
  if(id<2&&w!==44&&w!==24){
    const lo=y-h/2
    for(const s of [-1,1])beam(x,lo,x+s*w*.39,lo-2.6,z,.13,steel)
  }
}
