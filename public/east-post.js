export const post={west:1500,east:1980,north:-1216,south:-192,gates:[-1008,-624]}
export const insidePost=(x,z)=>x>=post.west&&x<=post.east&&z>=post.north&&z<=post.south
export const vaults=['軍械庫','地下研究庫','戰史收藏庫','動力研發室']
export const exhibits=[
  ['切換配裝展示','展示破障護甲','展示偵察套件'],
  ['掃描樣本','偵測到雙螺旋','已標記活性節點'],
  ['推演戰役','車隊突破河谷','側翼包抄完成'],
  ['測試引擎','渦輪升速','推力校準完成']
].map(([label,first,second],i)=>({activity:'bunker',i,label,first,second,x:1595+50*i,y:-6,z:-763.6}))
// Ordered south-west, south-east, north-west, north-east in each room.
const records=[
  [
    ['分層護甲','橘色外板與內襯分離，北牆可看合攏後的配裝'],
    ['受損剖面','外板已破，亮色內襯仍完整，對照北牆的破障護甲'],
    ['鏡組拆件','三片鏡片共用一條光軸，北牆可看裝配位置'],
    ['偵察模組','雙鏡頭取代兩肩護板，北牆再按一次可切換展示']
  ],[
    ['深海採樣','三支採樣筒中只有中間有光，北牆可掃描這份樣本'],
    ['分離培養','同一株分出高低兩枝，北牆可查發光位置'],
    ['雙鏈觀測','青白兩鏈在交會處前後錯開，北牆可逐點掃描'],
    ['活性節點','琥珀色標出活性節點，北牆再掃一次可追蹤另一鏈']
  ],[
    ['河谷受阻','山口的紅色斷點標出原路中斷處，北牆可看改道'],
    ['補給轉運','物資沿支線轉運，北牆沙盤會標出車隊出發端'],
    ['河谷突圍','沿橘色信標穿過低谷，北牆可重播車隊路線'],
    ['側翼包抄','側翼從對岸折返，北牆再按一次可反向推演']
  ],[
    ['進氣截面','冷流經三段逐漸收窄的管道，北牆可測試升速'],
    ['壓縮機組','葉盤間距往出口縮短，北牆轉速隨測試時間上升'],
    ['正轉葉輪','順著青色葉尖觀察扇葉傾角，北牆可啟動渦輪'],
    ['反轉葉片','橘色葉尖朝相反方向，北牆再測一次可切換反轉']
  ]
]
export const galleryRecord=(room,side,z)=>records[room][(z< -744.5?2:0)+(side>0?1:0)]
export function exhibitAt(p){
  if(p.z< -760.75&&p.z> -766.5&&Math.abs(p.y+6)<1.1)
    return exhibits.find(s=>Math.hypot(s.x-p.x,s.z-p.z)<2.85)
}
export function exhibitHint(p,t){
  if(p.y> -4||p.z> -714||p.z< -770||p.x<1570||p.x>=1770)return
  const s=exhibits[Math.floor((p.x-1570)/50)]
  const v=p.visit,d=Math.hypot(p.x-s.x,p.z-s.z)
  const done=(v?.bunker||0)&(1<<s.i)
  if(Math.abs(Math.abs(p.x-s.x)-12)<1.6&&Math.min(Math.abs(p.z+736),Math.abs(p.z+753))<3.4){
    const [name,note]=galleryRecord(s.i,p.x-s.x,p.z)
    return '展品筆記 · '+name+'　'+note
  }
  if(d>=2.85)return vaults[s.i]+' · 北牆 '+s.label+' '+Math.ceil(d)+' m'+(done?' · 已操作':'')
  if(!done)return 'E '+s.label
  const active=v.rig===s.i
  if(active&&s.i&&t-v.activated<3)return ['','樣本掃描中','沙盤推演中','渦輪升速中'][s.i]
  const result=active&&v.alternate?s.second:s.first
  const next=exhibits.find(q=>!(v.bunker&(1<<q.i)))
  return (active?result:'已操作')+' · E '+(s.i?'再試':'切換展示')+' · '+(next?'出門往'+(next.i<s.i?'西':'東')+'到'+vaults[next.i]:'四室完成')
}
export const postMap=[
  ...post.gates.map((z,i)=>({x:1506,z,name:i?'東衛基地 · 南門':'東衛基地 · 北門'})),
  {x:1670,z:-650,name:'地下地堡入口',use:vaults.join(' · ')},
  {x:1600,z:-884,name:'裝甲車庫'},{x:1805,z:-981,name:'戰機停機坪'},
  {x:1908,z:-719,name:'東衛基地跑道'},{x:1648,z:-403,name:'雷達指揮所'},
  {x:1730,z:-317,name:'航空支援坪'}
]
export function postFloor(x,z){
  if(x<1570||x>1770)return
  if(z>=-770&&z<=-682)return -6
  if(Math.abs(x-1670)<=7&&z> -682&&z<=-646)return (z+646)/6
}
export const armouredBay=['tank','apc','railtank','military','salvo','mammoth','tank','apc']
  .map((kind,i)=>({kind,x:1574+i*15,z:-887,yaw:0}))
export const flightLine=[-1060,-988,-916,-844,-772].map((z,i)=>({x:1814,z,yaw:Math.PI/2,stand:'E'+(i+1)}))
export const supportLine=['gunship','heli','tandem','gunship'].map((kind,i)=>({kind,x:1640+i*45,z:-318,yaw:Math.PI}))
export const sentries=[
  ...post.gates.flatMap(z=>[[-12,1511],[12,1511],[19,1542],[-19,1542]].map(([dz,x])=>[x,z+dz])),
  ...flightLine.map(({z})=>[1788,z+16]),...[1565,1610,1655,1700].map(x=>[x,-860]),
  ...[1550,1620,1690,1760,1830].flatMap(x=>[[x,-1100],[x,-530],[x,-278]]),
  [1598,-696],[1750,-696],[1660,-662],[1680,-662],[1548,-456],[1725,-456],[1796,-570]
]
export function buildPost({road,solid,decor}){
  const olive=0x566154,steel=0x47525b,cement=0x828786,blue=0x243646
  function block(x,z,w,d,h,c=cement,y=0){
    const b=solid(x,z,w,d,h,y,'outer')
    b.paint=c
    return b
  }
  function art(part,x,z,label,y=0,extra={}){
    decor.push({kind:'outpost',part,x,z,y,label,...extra})
  }
  function wall(x,z,w,d){
    block(x,z,w,d,7.4,0x687269)
    art('wall',x,z,null,0,{w,d})
  }
  for(let x=1520;x<1980;x+=40)for(const z of [-1214,-194])wall(x,z,40,4)
  for(let z=-1200;z< -192;z+=32){
    const trim=z===-1200?2:z===-208?-2:0, length=trim?28:32
    wall(1978,z+trim,4,length)
    if(!post.gates.includes(z))wall(1503,z+trim,5,length)
  }
  for(const z of post.gates){
    road(1440,z,z===-1008?1770:1858,z,18,'artery')
    block(1503,z,6,34,2.5,blue,7.5)
    for(const d of [-1,1]){
      block(1503,z+d*13,6,6,7.5,steel)
      block(1517,z+d*14,7,6,3.7,olive)
      block(1527,z+d*10.5,6,2,1.3)
    }
    art('gate',1503,z,z===-624?'東衛基地  南門  02':'東衛基地  北門  01')
  }
  for(const x of [1540,1858])road(x,-1140,x,-248,16,'artery')
  for(const z of [-1130,-812,-506,-257])road(1540,z,z===-812?1770:1858,z,16,'artery')
  road(1908,-1160,1908,-244,36,'airstrip')
  for(const z of [-1120,-710,-296])road(1858,z,1908,z,16,'taxiway')
  for(const x of [1516,1955])for(const z of [-1180,-946,-705,-420,-225]){
    block(x,z,6,6,16,steel)
    block(x,z,10,10,4.5,blue,16)
    art('tower',x,z)
  }
  for(const [i,{x,z,stand}] of flightLine.entries()){
    road(x,z,1858,z,26,'taxiway')
    block(x-24,z,1,53,16,olive)
    for(const d of [-1,1])block(x,z+d*27,49,1,16,steel)
    block(x,z,51,56,1.1,0x647879,16)
    art('hangar',x,z,'機務棚  '+stand)
  }
  for(const {x,z} of supportLine)art('pad',x,z)
  for(const {x,z} of armouredBay){
    block(x,z-9,15,1,8,olive)
    block(x-7,z+.25,1,17.5,8,steel)
    block(x,z,15,19,.7,steel,8)
    art('garage',x,z,'裝甲旅  07')
  }
  for(const [x,z,name,h] of [[1615,-1077,'聯合指揮部',29],[1699,-1077,'情報通信站',16],
    [1618,-953,'戰術訓練中心',16],[1705,-949,'車輛維修庫',12],[1648,-428,'雷達指揮所',23],
    [1770,-432,'飛行員宿舍',15],[1598,-565,'戰備醫療站',11],[1740,-573,'後勤補給庫',9],
    [1594,-321,'救援分隊',10],[1785,-687,'機務管制站',21]]){
    block(x,z,58,38,h,olive)
    art('command',x,z,name,0,{h})
  }
  // Roof, earth retaining walls and a 14 m wide open ramp. The stair-free
  // route also accommodates a vehicle all the way into the main gallery.
  block(1670,-726,200,88,1,olive,-1)
  for(const x of [1570,1770])block(x,-726,1,88,6,steel,-6)
  block(1670,-770,200,1,6,steel,-6)
  for(const d of [-1,1]){
    block(1670+53.5*d,-682,93,1,6,steel,-6)
    block(1670+7.5*d,-664,1,36,6.64,cement,-6)
  }
  art('portal',1670,-650,'地堡入口  B1')
  for(const [i,name] of vaults.entries()){
    const {x,label}=exhibits[i]
    block(x,-767.7,8,2.4,4.55,steel,-6).hidden=true
    art('console',x,-767.7,label,-6,{i})
    if(i)block(x-25,-742,.8,56,5,steel,-6)
    for(const d of [-1,1])block(x+15*d,-714,20,1,5,steel,-6)
    for(const dx of [-16,16])for(const z of [-753,-736]){
      block(x+dx,z,5,10,1.15,blue,-6)
      art('rack',x+dx,z,galleryRecord(i,dx,z)[0],-6,{i,side:Math.sign(dx)})
    }
    art('vault',x,-714,name,-6,{i})
  }
  for(const x of [1560,1718,1750])for(const z of [-840,-462,-380]){
    block(x,z,12,5,3.5,olive)
    art('supply',x,z)
  }
}
