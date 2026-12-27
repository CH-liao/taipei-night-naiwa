import {blocks,xs,zs} from './world-regions.js'

// Identity follows the lot, never the order in which a streaming sector loads.
// One painted sign per main frontage. Other elevations face alleys or service yards.
export const tenants={
  home:['松庭會館','青樹居','光合院','榕園','晴川邸','南風寓所','和光里','松庭別墅'],
  hills:['北投溫泉','月泉湯屋','泉溪宿','映山閣','風呂小徑','青石旅店','白煙湯院','山鳥居'],
  glass:['信義商務中心','星港科技','松柏金融','嘉映建築','晨曦設計','信義國際','寰光企業','雲辰資訊'],
  cinema:['西門影城','藍巷唱片','光幕劇場','日映寫真','西街動畫','映街藝廊','夜線電影','巷口劇院'],
  station:['城南旅店','文山書局','北門行旅','站前書城','福安茶行','新城客棧','行李寄放','站前商務中心'],
  market:['好味麵家','春和豆花','老街布莊','山茶小舖','星光百貨','桂花冰店','士林茶屋','永記餅鋪'],
  airport:['松山航務','貨運辦公室','航空服務處','飛行訓練中心','機場旅店','客運服務處','航空郵務','飛航氣象站'],
  factory:['南港機械','長春診所','整備中心','台北港倉儲','機電工場','冷鏈物流','鐵路服務處','旅客服務中心']
}
export const names=Object.values(tenants).flat()
const allocation=new WeakMap(),families=Object.keys(tenants),streets=new Map()
for(const b of blocks){
  const {x,z,style}=b,cx=Math.floor(x/54),cz=Math.floor(z/54)
  const seed=Math.imul(Math.round(x*32),73856093)^Math.imul(Math.round(z*32),19349663)
  const hash=Math.abs((seed^(seed>>>13))*29|0)
  const family=Math.max(0,families.indexOf(style))
  const nearby=[]
  for(let a=cx-1;a<=cx+1;a++)for(let c=cz-1;c<=cz+1;c++){
    for(const n of streets.get(a+c*64)??[])if(Math.hypot(n.x-x,n.z-z)<54)nearby.push(n)
  }
  nearby.sort((a,c)=>Math.hypot(x-a.x,z-a.z)-Math.hypot(x-c.x,z-c.z))
  // Prefer a completely different name. In dense rows reuse the one whose
  // nearest namesake is farthest away. The short plaque is unique locally.
  let name=-1,best=-1
  for(let k=0;k<8;k++){
    const id=family*8+(hash+k)%8
    const index=nearby.findIndex(n=>n.name===id)
    if(index<0){name=id;break}
    if(index>best){best=index;name=id}
  }
  let number=hash%128
  while(nearby.some(n=>n.number===number))number=(number+7)%128
  const id=cx+cz*64
  if(!streets.has(id))streets.set(id,[])
  const east=xs.findIndex(a=>a>x),south=zs.findIndex(a=>a>z)
  const setbacks=[zs[south]-z-b.d/2,xs[east]-x-b.w/2,z-zs[south-1]-b.d/2,x-xs[east-1]-b.w/2]
  const front=setbacks.indexOf(Math.min(...setbacks))
  const plan={x,z,name:style==='hospital'?57:name,number,roof:hash%5,profile:(hash>>>4)%6,front,
    approach:Math.min(18,Math.max(0,setbacks[front]-7.6))}
  streets.get(id).push(plan)
  allocation.set(b,plan)
}
export const identity=b=>allocation.get(b)
