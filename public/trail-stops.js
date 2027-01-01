import {exhibitAt,exhibitHint} from './east-post.js'
// Roadside markers share their footprints with collision, line of sight and the map.
// Leave the 14 m arterials and the gaps between pool benches unobstructed.
export const outings=[
  ['tea',1742,0,241,'山城茶屋 · 領取花茶'],
  ['flower',1758,0,241,'花市 · 送茶換點心'],
  ['glide',782,0,-1726,'北岸試飛 · 紙翼穿環'],
  ['signal',1391,125.42,1838,'雲海星徑 · 點燈'],
  ['stars',1412,122.81,1849,'山嵐觀景臺 · 觀星']
].map(([activity,x,y,z,label])=>({activity,x,y,z,label}))
export function outingAt(p){
  if(p.y< -4)return exhibitAt(p)
  if(p.z< -1700||p.z>1800||p.x>1700&&p.z<260)
    return outings.find(a=>Math.abs(p.x-a.x)<2.25&&Math.abs(p.y-a.y)<1.15&&Math.hypot(p.x-a.x,p.z-a.z)<2.25)
}
export const wingRange=29
export const wingAngle=yaw=>Math.atan2(Math.sin(yaw),-Math.cos(yaw))
export function outingHint(p,t){
  if(p.y< -4)return exhibitHint(p,t)
  const v=p.visit
  if(v?.tea&&Math.abs(p.x-1750)<34&&Math.abs(p.z-241)<22)return '已取花茶 · 送到東側花市 '+Math.ceil(Math.hypot(p.x-1758,p.z-241))+' m'
  if(v?.trail&&Math.abs(p.x-1401)<50&&Math.abs(p.z-1844)<45)return '星徑已點亮 · 沿燈前往觀景臺 '+Math.ceil(Math.hypot(p.x-1412,p.z-1849))+' m'
}
export const wingCrosswind=t=>5.5*Math.sin(.63*t)
export function wingPose(s,u){
  return {x:s.x+s.aim*u+s.drift*u*u,z:s.z-wingRange*u,y:s.y+1.35+2.65*u+2*Math.sin(Math.PI*u)}
}
export const starPath=Array.from({length:11},(_,i)=>({x:1391+2.1*i,z:1838+1.1*i+2.8*Math.sin(i*Math.PI/10)}))
export function buildTrails({decor,solid,terrain}){
  function add(part,x,z,label,w,d,h,more={}){
    const y=terrain(x,z)
    if(w){
      const footing=solid(x,z,w,d,h+.55,y-.55,'outer')
      if(part==='vent'||part==='valley')footing.hidden=true
      footing.paint=part==='cover'?0x555e55:part==='tea'||part==='flower'?0x874b32:0x354858
    }
    decor.push({kind:'trail',part,x,y,z,label,...more})
  }
  for(const [x,z] of [[-866,-1696],[-795,-1696],[-866,-1766],[-795,-1766],[150,1704],[234,1704],[150,1770],[234,1770]]){
    const side=x<(z<0?-832:192)?-1:1,edge=(z<0?-832:192)+side*10
    const label=z<0?'北投湯街 · 露天風呂':z===1704?(side<0?'南濱 · 彩虹滑水道':'南濱 · 漂漂河'):(side<0?'南濱 · 高台跳水':'南濱 · 浪花池')
    for(const sign of [-1,1])solid(edge,z+3.5+sign*1.46,.25,.25,3.05,terrain(edge,z),'outer').hidden=true
    solid(edge,z+3.5,1.25,4.6,1.39,terrain(edge,z)+3.05,'outer').hidden=true
    add('way',edge,z,label,1.1,1.65,2.75,{side,pool:x})
  }
  add('valley',-717,-1853,'地熱谷 · 噴氣步道',2,1.6,2.8)
  for(let i=0;i<5;i++)add('vent',-721-i*4,-1856+(i%2)*5,null,1.35,1.35,.63)
  for(const a of outings){
    const stall=a.activity==='tea'||a.activity==='flower'
    if(stall)solid(a.x,a.z-3.15,2,1.1,.62,terrain(a.x,a.z-3.15),'outer').paint=0x71432a
    add(a.activity,a.x+(stall?0:a.activity==='glide'?-5.5:a.activity==='stars'?5.5:-2.55),a.z-(stall?2:0),a.label,stall?4:1.12,1.2,stall?1:1.12)
  }
  for(const [i,p] of starPath.entries())add('stud',p.x,p.z,null,0,0,0,{i})
  for(const side of [-1,1])add('wind',782+side*3.5,-1726-wingRange,null,.42,.42,6.7,{side})
  for(const z of [241,271])for(const x of [1706,1778]){
    add('festival',x,z,'東岸彩棚市集',.38,.38,5)
    solid(x+12,z,.32,.32,4.88,0,'outer').hidden=true
    solid(x+6,z,13.8,3.6,.38,4.77,'outer').hidden=true
  }
  solid(782,-1755,6.58,.22,.32,1.66,'outer').hidden=true
  solid(782,-1755,6.58,.22,.32,6.04,'outer').hidden=true
  for(const z of [-1008,-624]){
    const north=z===-1008
    add('checkpoint',1517,z,north?'01   裝甲車庫   右轉':'02   地堡坡道   直行')
    for(const x of (north?[1560,1587,1616]:[1555,1593,1631,1652]))
      add('cover',x,north?-864:-638,null,5,2.1,1.46)
    if(north){
      for(const step of [-983,-949,-914,-879])add('cover',1553,step,null,2.1,5,1.46,{turn:true})
      add('route',1553,-866,'裝甲車庫   ←',.66,.66,3.45,{yaw:Math.PI})
    }else add('route',1660,-641,'←   地堡   B1',.66,.66,3.45,{yaw:-Math.PI/2})
  }
}
