// Street-level landmarks. Coordinates in metres, shared by the walk solver,
// projectile index and streamed sector artwork.
import {placementIndex} from './placement-index.js'
const {abs,ceil,PI,cos,sin}=Math
// Independent shop names and products. The hanging blade, fascia, window
// dressing and poster art of one storefront all point to the same trade.
const blades=[
  '西門映畫 夜光戲院 寶石劇場 彩虹影廳 月台劇院 星港電影 新世界劇場 百樂映畫',
  '流星唱片 樂宅音響 金弦樂器 藍調樂園 巷尾音樂 東風吉他 電波錄音 黑膠市場 海浪琴行 山海現場',
  '街角書房 一格相館 寶島畫室 星河書店 青年文具 轉角古書 光圈相機 日日寫真 紙上旅行 小島漫畫',
  '深夜食堂 奶蛙茶舖 阿春麵線 長樂冰店 漁火小館 金龍餅家 好運燒臘 暮色咖啡 城南滷味 圓月甜品',
  '夜光球鞋 西街古著 森林皮件 環島帽舖 巷弄選物 紅石銀飾 日常洋服 曙光眼鏡 小路背包 黑貓裁縫'
].map(line=>line.split(' '))
export const movies='星際快車 雨巷追光 霓虹末班車 海岸回聲 天台上的夏天 月球來信 日落公路 深海電波 北風過境 落日飛行 地平線之外 八月浪花 花火列車 青春換乘 夜行者的夢 午夜流星 城市的另一端 遠山約定 離島假期 漫遊銀河'.split(' ')
const trades=[
  movies,
  '二手黑膠 真空管擴大機 弦樂維修 爵士專區 樂團排練室 木吉他出租 現場錄音 獨立唱片 電子琴專賣 小型演唱會 進口唱盤 耳機試聽 古典樂譜 即興之夜 數位混音 手工琴弦 卡帶轉錄 老歌精選 鋼琴調音 樂手招募',
  '新書特展 底片沖印 插畫聯展 詩集選書 鋼筆試寫 絕版書收購 鏡頭維修 即拍即印 城市地圖 原創畫集 二樓閱覽室 證件快照 油畫體驗 旅行書展 紙品工房 舊書交換 暗房器材 復古棚拍 手繪明信片 獨立刊物',
  '炙燒定食 烏龍鮮奶 蚵仔大腸 芒果刨冰 現流海味 綠豆椪 雙拼便當 手沖單品 麻辣鴨血 花生湯圓 串燒小酌 仙草凍飲 手工肉羹 黑糖剉冰 海鮮丼 鳳梨酥 脆皮燒肉 自家烘焙 冷滷拼盤 紅豆紫米',
  '限定鞋款 丹寧專門 手作皮革 棒球帽訂製 生活雜貨 純銀工房 襯衫訂做 驗光配鏡 輕旅專區 修改衣服 跑鞋試穿 復古外套 手縫短夾 刺繡服務 設計小物 戒指刻字 亞麻夏裝 手工鏡框 登山裝備 西裝量身'
].map(line=>typeof line==='string'?line.split(' '):line)
const upstairs='天台唱片 萬華書店 日落咖啡 虹光百貨 影像工作室 小樹書屋 桌遊小聚 攝影棚出租 夜間畫坊 音樂教室 造型沙龍 打字印刷 模型工場 舞蹈教室 美甲工坊 台北風景展 復古玩具 皮鞋保養 刺青工房 手機維修 茶香雅座 包廂歡唱 日語教室 黑白暗房 咖啡講座 藝術空間 劇團排練場'.split(' ')
const snacks='現榨金桔 冰糖蓮藕 阿婆雞蛋糕 胡椒餅 鮮果茶 香酥地瓜'.split(' ')
export const shopLabels=[...trades.slice(1).flat(),...upstairs,...snacks,...blades.flat().map(name=>'橫｜'+name),
  '精品選物','香氛專櫃','城市旅行','四季百貨','都會時裝','星光名店']
const flags=['縱｜台北順起來','縱｜台北大洋流','縱｜你的市長 沈伯洋']
export const verticalText=key=>key.replace(/^縱｜/,'').replaceAll(' ','')
export const verticalLabels=[...blades.flat(),...flags]
export const brickPanels=['紅磚｜基座','紅磚｜窗間','紅磚｜簷下']
export const fixturePanels=['外機風扇','鐵捲門']
export const plazaLabels=[...shopLabels,...movies,...brickPanels,...fixturePanels,'西門紅樓','街頭現場','香堤步道','信義廣場','信義藝廊','大洋流服務站']

// Each road crossing has its own pair of stairways. The three linking
// balconies run along the shopfronts, clear of the lower patrol circuit.
const crossings=[480,576,672,768]
const y=6.8,deckZ=-112,depth=4,span=36,soffit=6.32
const stairs={offset:15.5,w:3.4,count:40,tread:.7}
const landing=deckZ-depth/2,foot=landing-stairs.count*stairs.tread
export function plazaSurface(x,z,previous=0){
  if(z<foot||z>deckZ+depth/2||x<crossings[0]-span/2||x>crossings.at(-1)+span/2)return
  if(z>=landing)return previous>=y-.35?y:undefined
  for(const u of crossings)if(abs(abs(x-u)-stairs.offset)<=stairs.w/2){
    const level=ceil((z-foot)/stairs.tread)*y/stairs.count
    if(previous>=level-.3)return level
  }
}

export function installPlazas({solid,blocks,solids,decor,crossesRoad,supplySites},nearSolid=placementIndex(solids)){
  function shape(x,z,w,d,h,base=0,style='plaza'){
    const b=solid(x,z,w,d,h,base,style)
    b.hidden=true
    return b
  }
  function add(area,part,backing,extra={}){
    const {x,z,base,h}=backing
    decor.push({kind:'plaza',area,part,x,z,y:base+h/2,backing,...extra})
  }
  function walk(x,w,bridge){
    const b=shape(x,deckZ,w,depth,y-soffit,soffit,'deck')
    const rails=[]
    function rail(u,z,width,d){
      rails.push(shape(u,z,width,d,1.18,y))
    }
    rail(x,deckZ+depth/2-.07,w,.14)
    if(bridge)rail(x,landing+.07,2*stairs.offset-stairs.w,.14)
    else{
      // A showcase spans the narrow gap to each actual second-storey
      // glass podium. It takes the place of the rail along that edge.
      let left=x-w/2
      const adjacent=blocks.filter(p=>p.style==='glass'&&abs(p.x-x)<w/2&&p.z===-127.5)
        .sort((a,b)=>a.x-b.x)
      for(const lot of adjacent){
        const front=lot.z+lot.d/2-.07
        const end=lot.x-3.2
        rail((left+end)/2,landing+.07,end-left,.14)
        const display=shape(lot.x,(front+landing)/2,6.4,landing-front,3.28,y)
        add('office','showcase',display,{canopy:shape(lot.x,landing-.11,7.2,2.5,.31,y+3.28)})
        left=lot.x+3.2
      }
      rail((left+x+w/2)/2,landing+.07,x+w/2-left,.14)
    }
    if(bridge)for(const s of [-1,1]){
      const outside=stairs.offset+stairs.w/2
      rail(x+s*(outside+span/2)/2,landing+.07,span/2-outside,.14)
      if(x===crossings.at(s<0?0:-1))rail(x+s*(span/2-.07),deckZ,.14,depth-.28)
      const cx=x+s*stairs.offset
      const post=shape(cx,deckZ,.94,1.45,soffit)
      const steps=[]
      for(let i=0;i<stairs.count;i++){
        const v=foot+(i+.5)*stairs.tread,h=(i+1)*y/stairs.count
        const step=shape(cx,v,stairs.w,stairs.tread,h,0,'step')
        steps.push(step)
        for(const side of [-1,1])shape(cx+side*(stairs.w/2-.065),v,.13,stairs.tread,1.04,h)
      }
      add('office','stairs',post,{steps})
    }
    add('office',bridge?'skywalk':'gallery',b,{rails})
  }
  for(const [i,x] of crossings.entries()){
    walk(x,span,true)
    if(i)walk((x+crossings[i-1])/2,x-crossings[i-1]-span,false)
  }

  // Façade panels grow out of the solid ground-floor cornice. The narrow
  // edge of a blade meets the wall, so both directions can read its faces.
  let signIndex=0,upperIndex=0
  for(const lot of blocks){
    const {x,z,d,w,style}=lot
    if(style!=='cinema'||x< -832||x> -448||z< -192||z>288)continue
    const s=z>Math.floor(z/96)*96+48?1:-1,front=z+s*d/2
    if(decor.some(p=>p.kind==='campaign'&&abs(p.x-x)<w/2&&abs(p.z-front)<1))continue
    const i=signIndex++,offset=i%2?1:-1,trade=i%5,k=Math.floor(i/5)
    const brand=blades[trade][k%blades[trade].length],text=trades[trade][k%20]
    const depth=1.72+i%6*.194,height=Math.min(lot.h-3.81,5.57+i%7*.84)
    const blade=shape(x+offset*(w/2-1.42),front+s*depth/2,.22+.048*(k%4),depth,height,3.68)
    add('cinema','blade',blade,{s,i,text:brand})
    const poster=trade===0,wide=poster?11.9+k%3*.66:10.4+i%7*.733
    const sign=shape(x-offset*.93,front+s*.19,wide,.38,poster?6.22+k%4*.33:1.64+i%6*.176,3.68)
    add('cinema',poster?'poster':'marquee',sign,{s,i,text,brand})
    if(!poster&&i%3===1){
      const top=shape(sign.x,front+s*.14,wide*.884,.28,1.53,sign.base+sign.h)
      add('cinema','marquee',top,{s,i:i+2,text:upstairs[upperIndex++%upstairs.length]})
    }
    const column=x+offset*8.86,acX=x-offset*9.69
    const canopy=shape(x,front+s*1.12,20.9,2.24,.27,3.41)
    const ac=shape(acX,front+s*.295,1.54,.59,1.01,3.68)
    const shutter=shape(x+offset*6.93,front+s*.094,5.29,.188,3.41)
    const legs=[]
    for(const u of [column,x-offset*8.86]){
      const v=front+s*1.96
      if(!nearSolid(u,v,.44,.44,p=>p.base<3.41&&p.base+p.h>0&&abs(p.x-u)<p.w/2+.44&&abs(p.z-v)<p.d/2+.44))
        legs.push(shape(u,v,.26,.33,3.41))
    }
    add('cinema','arcadeBay',canopy,{i,s,trade,brand,text,shutter,ac,legs})
  }

  // Eight true collision planes leave the triangular corner pockets open.
  function octagon(r,h,base){
    const x=-603,z=29,b=shape(x,z,r*2,r*2,h,base,'redHouse')
    b.rim=[];b.cuts=[]
    for(let k=0;k<8;k++){
      const a=k*PI/4,nx=cos(a),nz=sin(a),t=a-PI/8,radius=r/cos(PI/8)
      b.rim.push([x+radius*cos(t),z+radius*sin(t)])
      b.cuts.push({nx,nz,k:x*nx+z*nz+r})
    }
    return b
  }
  const hall=octagon(9.25,8.4,0)
  const jambs=[-1,1].map(s=>shape(hall.x+s*2.48,38.72,.48,.94,3.1))
  const canopy=shape(hall.x,39.21,5.89,1.92,.28,3.1)
  add('cinema','redHouse',hall,{jambs,canopy,roof:[octagon(9.65,.54,8.4),octagon(7.8,1.3,8.94),
    octagon(5.35,1.3,10.24),octagon(2.8,1.86,11.54),octagon(3.1,.42,13.4)]})
  add('cinema','busker',shape(-663,21,10,5,.42),{
    backdrop:shape(-663,18.59,10,.18,3.42,.42)})
  for(const [i,[x,z]] of [[-685,57],[-668,62],[-609,57],[-596,62],
    [-684,62],[-684,67],[-668,57],[-609,62],[-603,62],[-596,57]].entries()){
    const cart=shape(x,z,2.64,1.42,1.12)
    for(const s of [-1,1])shape(x+s*1.21,z,.08,.08,1.19,1.12)
    add('cinema','cart',cart,{i,text:i<4?i%2?'奶蛙茶鋪':'鹽酥雞':snacks[i-4],canopy:shape(x,z,3,1.88,.29,2.31)})
  }

  // Use the setback between a shop's front and its public pavement. Keep
  // the emergency drop-off, garage entry, skywalk and work routes open.
  const reserved=[[685,-205,26,14],[697,79,20,6],[636,-181,29,7],[514,-47,18,48]]
  const clear=(x,z,w,d)=>!crossesRoad(x,z,.8)&&
    !reserved.some(([u,v,a,b])=>abs(u-x)<(a+w)/2+1&&abs(v-z)<(b+d)/2+1)&&
    !supplySites.some(p=>abs(p.x-x)<w/2+3&&abs(p.z-z)<d/2+3)&&
    !nearSolid(x,z,w/2+.36,d/2+.36,b=>b.base<6&&b.base+b.h>0&&abs(b.x-x)<(w+b.w)/2+.36&&abs(b.z-z)<(d+b.d)/2+.36)
  let n=0
  for(const lot of blocks){
    const {x,z,d,w,style}=lot
    if(style!=='glass'||x<384||x>864||z< -288||z>144)continue
    const s=z>Math.floor(z/96)*96+48?1:-1,front=z+s*d/2
    const i=n++,v=front+s*4.2
    if(i%3===1&&abs(z+127.5)>.01){
      const led=shape(x,front+s*.27,w,.54,5.8,4.92)
      const side=i%2?1:-1
      const turn=shape(x+side*(w/2+.27),front-s*4.73,.54,10.54,5.8,4.92)
      add('office','ledCorner',led,{turn,side,s,i})
      const roof=shape(x,front+s*1.05,15.86,2.1,.29,4.63)
      const windows=[-1,1].map(dir=>shape(x+dir*5.35,front+s*.65,4.68,1.3,4.63))
      add('office','boutique',roof,{s,i,windows})
    }
    if(abs(v+112)<4||!clear(x,v,17,4.4))continue
    if(i%4===0){
      add('office','curtain',shape(x,v,14.8,2.8,.53),{s})
    }else if(i%4===1){
      for(const j of [-1,0,1]){
        const u=x+6*j
        const table=shape(u,v,1.35,1.35,.84)
        const seats=[-1,1].map(k=>shape(u+k*1.43,v,.63,.65,.53))
        const mast=shape(u,v,.1,.1,1.4,.84)
        const canopy=shape(u,v,3.74,3.42,.38,2.24)
        add('office','cafe',table,{seats,mast,canopy,i:i+j,s})
      }
    }else{
      const bench=x+(i%2?4:-4)
      const tiers=[0,1,2].map(j=>shape(bench,v+s*(1-j),7.6,1,.4*(j+1)))
      add('office','tierSeat',tiers[0],{tiers,s})
      const u=2*x-bench,b=shape(u,v,3.45,3.45,.53)
      add('office','sculpture',b,{core:shape(u,v,2.73,2.73,4.58,.53),i})
    }
  }

  // The two 15–16 m rows straddle the through lane. Continue beyond the
  // district boundary and around the corner, leaving the busway untouched.
  let index=0
  function flag(x,z){
    const i=index++,pole=shape(x-.46,z,.106,.106,4.51)
    add('beiping','flag',pole,{i,text:flags[i%3],cloth:shape(x+.07,z,.94,.072,2.74,1.64)})
  }
  for(const z of [-488.25,-471.8]){
    for(const x of [109,123,138,153,168,184,200,215,230,246,261,278,295.6,312,328,344])flag(x,z)
  }
  for(const z of [-508,-524,-540,-556,-456,-440,-424,-408])flag(183.6,z)
  for(const x of [126,166]){
    const z=-510.6
    const roof=shape(x,z,5.84,4.12,.76,2.45)
    const posts=[]
    for(const k of [-1,1])for(const j of [-1,1])posts.push(shape(x+k*2.76,z+j*1.85,.085,.085,2.45))
    const desk=shape(x,z+1.24,4.5,.81,.88)
    const board=shape(x,z-1.85,4.92,.08,2.22)
    add('beiping','tent',roof,{posts,desk,board})
  }
  const van=shape(159,-499,6.3,2.32,2.35)
  add('beiping','van',van,{ad:shape(158.14,-499,4.58,2.28,1.24,2.35),horns:shape(158.14,-499,2.3,.76,.78,3.59)})
}
