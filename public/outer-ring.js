import {elevations} from './hillside.js'
import {basins,reserve} from './exploration.js'
import {placementIndex} from './placement-index.js'
import {wetAt} from './world-coast.js'

export const trips=[
  ['北投溫泉湯街',-832,-1696,'溫泉'],['地熱谷步道',-704,-1840,'山林'],
  ['雲海觀星台',1376,1824,'山岳'],['南濱親水戲水場',192,1704,'戲水'],
  ['北岸風車草原',768,-1712,'風場'],['東岸彩棚市集',1736,256,'市集'],
  ['星光樂園停車場',124,-1000,'遊樂場'],['樂園北館花園',56,-1088,'遊樂場']
].map(([name,x,z,use])=>({name,x,z,use,tag:true}))
export const parkBays=Array.from({length:24},(_,i)=>({x:110+i%12*4.4,z:i<12?-1010:-990,yaw:i<12?Math.PI:0}))
export {basins}
export function resort(x,z){
  if(z< -1500)return x< -572?['hills','北投溫泉山麓']:['park','北岸風車草原']
  if(z>1500)return x>576?['mountain','雲海山稜']:['beach','南濱親水公園']
  if(x>1500)return x>576&&z>528?['mountain','東峰林場']:['market','東岸彩棚市集']
  if(x> -91&&x<187&&z> -1112&&z< -960)return ['parkland','夜線未來樂園']
}
export function buildRing({road,solid,decor,terrain,solids,crossesRoad,regionRoads}){
  const near=placementIndex(solids)
  const lane=(x,z,u,v,w=14)=>road(x,z,u,v,w,'artery')
  const art=(part,x,z,label,extra={})=>decor.push({kind:'ring',x,z,y:terrain(x,z),part,label,...extra})
  function block(x,z,w,d,h,paint){
    const base=Math.min(...[-1,1].flatMap(i=>[-1,1].map(j=>terrain(x+i*w/2,z+j*d/2))))
    const b=solid(x,z,w,d,h+terrain(x,z)-base,base,'outer')
    b.paint=paint
    return b
  }
  for(const x of [-1070,-960,-832,-704,-576,-448,-256])lane(x,x===-1070?-1456:-1408,x,-1920)
  for(const z of [-1552,-1840,-1920])lane(-1070,z,-256,z)
  for(const x of [0,192,480,768,1088,1440,1744,1920])lane(x,x<240?-1440:x<1500?-1504:-1320,x,-1920)
  for(const z of [-1504,-1712,-1920])lane(0,z,1920,z)
  for(const x of [0,192,384,576,634,1008,1376,1632,1888])lane(x,x<600?1408:x<=1376?1456:-112,x,1920)
  for(const z of [1552,1824,1920])lane(0,z,1888,z)
  for(const z of [-96,0,256,528])lane(1440,z,1888,z)
  for(const z of [768,1088,1376])lane(1376,z,1888,z)
  function house(x,z,w,d,h,paint,label){
    const facade=elevations(x,z,w,d,h,terrain,regionRoads,w===9)
    solid(x,z,w,d,facade.top-facade.base,facade.base,'outer').paint=paint
    art('house',x,z,label,{w,d,h,facade})
  }
  for(const [x,z] of basins){
    const hot=z<0
    art(hot?'spa':'splash',x,z,hot?'北投  露天風呂':x===150?(z===1704?'彩虹滑水道':'高台跳水'):(z===1704?'漂漂河':'浪花池'))
    for(const s of [-1,1]){
      const a=x+s*18
      house(a,z-16,9,6,4,hot?0x754631:0x3386ae,hot?'石泉湯屋':'更衣室')
    }
  }
  for(const [x,z] of [[-745,-1858],[1412,1856],[1134,1608],[1840,1208],[-521,-1644]]){
    block(x,z,8,8,18,0x705846)
    art('lookout',x,z,'山嵐觀景臺')
  }
  for(let i=0;i<11;i++){
    const x=44+i*169,z=-1788-(i%3)*28
    block(x,z,3,3,32,0xd2dbd7)
    art('wind',x,z)
  }
  for(let i=0;i<10;i++)for(const z of [214,234,278,298]){
    const x=1662+16*i
    house(x,z,7,5,3,0xac553f,['海味食堂','山城茶屋','花市','風鈴舖'][i%4])
  }
  for(const [x0,z0,n,m] of [[-1018,-1908,8,6],[49,-1652,16,2],[38,1592,5,1],[692,1512,12,4],[1500,-55,4,14]]){
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const x=x0+i*110,z=z0+j*66
      if(reserve(x,z,17)||crossesRoad(x,z,20)||basins.some(([a,b])=>Math.hypot(a-x,b-z)<64)||near(x,z,17,13,b=>Math.abs(b.x-x)<b.w/2+17&&Math.abs(b.z-z)<b.d/2+13))continue
      const h=5+((i+4*j)%4)*2
      house(x,z,22,14,h,0x997461,z<0?'山麓別館':x<620?'海風旅舍':'山林驛站')
    }
  }
  for(let z=-1980;z<1980;z+=29)for(let x=-1090;x<1980;x+=32){
    if(Math.max(Math.abs(z),x)<1500||x>1490&&z>=-1226&&z< -162)continue
    const a=x+12*Math.sin(z+x),b=z+11*Math.cos(x-z)
    if(reserve(a,b,4)||wetAt(a,b)||crossesRoad(a,b,4)||basins.some(([u,v])=>Math.hypot(a-u,b-v)<36))continue
    const scale=1.6+Math.sin(x)*.61,r=.16*scale
    if(near(a,b,2,2,o=>Math.abs(o.x-a)<o.w/2+2&&Math.abs(o.z-b)<o.d/2+2))continue
    const y=Math.min(terrain(a,b),terrain(a-r,b-r),terrain(a-r,b+r),terrain(a+r,b-r),terrain(a+r,b+r))
    const backing=solid(a,b,2*r,2*r,2.5*scale,y,'treeTrunk')
    decor.push({kind:'tree',x:a,z:b,y,scale,backing,planted:true,outer:true})
  }
  // Gate gaps follow street widths, with a second plaza beyond the old north road.
  lane(94,-1000,192,-1000,9)
  art('parking',134,-1000,'樂園  P  停車場')
  for(const x of [-48,48,76])for(const z of [-1080,-1030])art('garden',x,z,'星光花園')
  const prior=placementIndex(solids.slice())
  function fence(x,z,w,d){
    if(crossesRoad(x,z,3.15)||prior(x,z,w/2+.12,d/2+.12,b=>b.base<3&&b.base+b.h>0&&Math.abs(x-b.x)<(w+b.w)/2&&Math.abs(z-b.z)<(d+b.d)/2))return
    block(x,z,w,d,2.575,0x215467).parkRail=true
    art('fence',x,z,null,{w,d})
  }
  for(let x=-81;x<180;x+=6)for(const z of [-1106,-683]){
    if(z===-683&&Math.abs(x+12)<7)continue
    fence(x,z,6,.44)
  }
  for(let z=-1103;z< -683;z+=6)for(const x of [-84,180])fence(x,z===-1103?z+.11:z,.44,z===-1103?5.78:6)
  for(const x of [-84,180])fence(x,-684.61,.44,2.78)
}
