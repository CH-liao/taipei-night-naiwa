import {decor,blocks} from '../public/world-regions.js'
import {techHalls,techPlazas,techCourts,techPOIs} from '../public/tech-campus.js'

// Inclusive design rectangles, independent of the broader gameplay district
// tags. Compare one installation per feature, never its draw primitives.
const within=(l,r,n,s)=>decor.filter(a=>a.x>=l&&a.x<=r&&a.z>=n&&a.z<=s)
const tech=within(-96,288,624,840),ntu=within(-96,288,384,608)
const cinema=within(-832,-448,-192,288),office=within(384,864,-288,144)
const beiping=within(96,288,-576,-384),industry=within(480,960,144,528)
const park=within(-96,192,-960,-672)
const count=(list,kind,part)=>list.filter(a=>a.kind===kind&&(!part||a.part===part)).length
const street=(list,part)=>count(list,'street',part)
const bikes=list=>list.filter(a=>a.kind==='street'&&a.part==='rack').reduce((sum,a)=>sum+a.bikes,0)
const signs=cinema.filter(a=>a.kind==='plaza'&&['blade','marquee','poster'].includes(a.part))
const flags=beiping.filter(a=>a.kind==='plaza'&&['flag','tent','van'].includes(a.part))
const yards=industry.filter(a=>a.kind==='parkIndustry'&&a.part!=='mast')
const originalBillboards=rows=>count(rows,'campaign')
const oldCinema=originalBillboards(cinema)+count(cinema,'sign')
const palms=count(ntu,'campus','palm')
const trees=rows=>count(rows,'tree')
const courts=id=>tech.filter(a=>a.part==='court'&&a.id===id).length
const yard=part=>count(park,'parkIndustry',part)

// Baseline counts are from the same inclusive coordinate filters on 00be799.
// New feature families have no records in that revision. Older props that
// belong to another system (e.g. city bus stops) are excluded from both.
export const metrics=[
  ['台科大一般住宅',6,blocks.filter(b=>b.style==='home'&&b.x>=-96&&b.x<=288&&b.z>=624&&b.z<=840).length,0],
  ['台科大獨立館舍量體',10,count(tech,'campus','techHall'),24],
  ['台科大球場 · 網球',0,courts('tennis'),2],
  ['台科大球場 · 籃球',0,courts('basketball'),2],
  ['台科大籃架',0,count(tech,'campus','hoop'),4],
  ['台科大球場 · 排球',0,courts('volleyball'),3],
  ['台科大操場',1,count(tech,'campus','track'),1],
  ['台科大運動照明塔',4,count(tech,'campus','flood'),4],
  ...[['司令台','rostrum'],['校門噴水池','fountain'],['泳池','pool']].map(([n,k])=>['台科大'+n,0,count(tech,'campus',k),1]),
  ['台科大喬木',0,trees(tech),80],
  ['台科大車棚',0,street(tech,'rack'),6],
  ['台科大棚內自行車',0,bikes(tech),50],
  ...[['路燈','lamp',28],['長椅與垃圾桶組','rest',20],['販賣機','vending',12],['導覽牌','guide',8],['公佈欄','board',6],['花台','flowers',1]].map(([n,k,m])=>['台科大'+n,0,street(tech,k),m]),
  ['台大新增喬木',0,trees(ntu),40],['台大椰樹',32,palms,58],
  ['台大棚內自行車',0,bikes(ntu),40],
  ['全圖一般樹木',594,trees(decor),1200],
  ['全圖含椰樹',626,trees(decor)+palms,1200],
  ...[['YouBike 站','station',18],['候車亭','shelter',20],['販賣機','vending',30],['變電箱','power',35],
    ['長椅與垃圾桶組','rest',60],['機車排','scooters',1],['反光柱組','bollards',1]].map(([n,k,m])=>['全圖街具模組 · '+n,0,street(decor,k),m]),
  ['西門喬木',10,trees(cinema),50],
  ['西門招牌與看板',5,oldCinema+signs.length,80],
  ['西門立體燈牌',0,new Set(signs.map(a=>a.backing)).size,80],
  ...[['西門紅樓','redHouse',1],['西門街頭舞台','busker',1],['西門推車','cart',1]].map(([n,k,m])=>[n,0,count(cinema,'plaza',k),m]),
  ['信義喬木',29,trees(office),90],['信義裝飾總筆數',32,office.length,120],
  ['信義廣場及空橋設施',0,count(office,'plaza'),120],
  ['信義跨街空橋',0,count(office,'plaza','skywalk'),4],
  ['信義空橋階梯',0,count(office,'plaza','stairs'),8],
  ['北平喬木',0,trees(beiping),30],
  ['北平區內競選物件',19,originalBillboards(beiping)+flags.length,45],
  ['北平區內旗幟',0,count(beiping,'plaza','flag'),24],
  ['北平帳篷',0,count(beiping,'plaza','tent'),2],
  ['北平宣傳車',0,count(beiping,'plaza','van'),1],
  ['南港喬木',0,trees(industry),50],['南港裝飾總筆數',15,industry.length,150],
  ['南港新增工業設施（不計燈）',0,new Set(yards.map(a=>a.b)).size,150],
  ...[['管線','pipe'],['貨櫃','container'],['吊架','gantry'],['球形儲槽','gasTank'],['油槽','oilTank'],['機房','server'],['哨亭','guard'],['充電車棚','charger']].map(([n,k])=>['南港'+n,0,count(industry,'parkIndustry',k),1]),
  ['樂園喬木',24,trees(park),70],
  ...[['光環拱門','arch',1],['售票亭','ticket',1],['節奏噴泉','fountain',1],['旋轉木馬','carousel',1],['攤亭','stall',6]].map(([n,k,m])=>['樂園'+n,0,yard(k),m])
]

if(import.meta.main){
  console.log('# 台北夜線地圖驗收\n')
  console.log('## 台科大館舍與運動設施\n')
  console.log('座標以遊戲公尺為單位，+Z 從基隆路往校內。中心點用於建模，導航採用可步行的入口。球場共用場邊的導航點。\n')
  console.log('| 設施 | 中心 X, Z | 寬 × 深 | 導航 X, Z |\n|---|---:|---:|---:|')
  for(const p of [...techHalls,...techCourts,...techPlazas]){
    const q=techPOIs.find(a=>a.id===p.id)
    console.log('| '+[p.label,p.x+', '+p.z,p.w+' × '+p.d,q.x+', '+q.z].join(' | ')+' |')
  }
  console.log('\n校內餐飲、郵局與店面共用所在館舍的一樓。\n')
  for(const {id,name,x,z} of techPOIs)if(['post','canteen','coffee','store','tea'].includes(id))
    console.log('- '+name+'（'+x+', '+z+'）')
  console.log('\n## 同一範圍的密度對照\n')
  console.log('全圖樹木統計採共用世界的樹木和台大椰樹，兩版均排除市中心另繪的 39 棵。街具模組與新增設施按各自類別計數，舊市區獨立設施不列入這些欄位。裝飾總筆數包括植栽。立體燈牌按背板計數，雙面不重複。車棚數量排除 YouBike，工業設施排除燈柱。\n')
  console.log('| 項目 | 00be799 | 整合版 | 驗收值 |\n|---|---:|---:|---:|')
  for(const [name,before,now,target] of metrics)console.log('| '+[name,before,now,target?'≥ '+target:'= 0'].join(' | ')+' |')
}
