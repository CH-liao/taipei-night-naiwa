import {nearSigns,recordSign} from './near-signs.js'
import {harborLife} from './harbor-life.js'
import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {frontage} from './frontage.js'
import { signalPosts, taipei101, podium101, roads, district, buildings, shops, interiors, flyoverX, bridgeHeight, piers, arcades, skywalk, benches, warehouse, outskirts, venues, riversideTrees } from './map.js'
import {signalLocation} from './road-fixtures.js'
import { cityTime, signalAt, businessOpen } from './urban.js'
import { buildRoads, shopLights, statusLamps } from './districts.js'
import { climate, visibility, beacons, sheltered } from './weather.js'
import { transportSigns, signalDisplay, updateDisplays, streetFurniture, roadSpray } from './streetscape.js'
import {skyline101} from './skyline101.js'
import { frontages } from './frontages.js'
import { streetlights } from './streetlights.js'
import { showroom, showroomLabels } from './showroom.js'
import { buildAirfield, cityEdges } from './airfield.js'
import { diveLighting } from './fleet-craft-depths.js'
import { nightSky, streetShade, streetLighting, wetNoise, rainReflections, riverside } from './atmosphere.js'

const { PI, sin, cos } = Math
const quarter = PI / 2
const coral = 0xcd5543, aqua = 0x529995, gold = 0xeab16e, pearl = 0xfcecd2
const shopSigns = [
  ['蛙 好 便 利 店', 'WA!   24H   MART', aqua], ['夜 線 軍 需', 'NIGHT   SUPPLY', 0xbb7a4b],
  ['西 門 夜 市', 'XIMEN   MARKET', coral], ['長 樂 戲 院', 'CHANG LE    CINEMA', 0xebbb7e],
  ['福 星 牛 肉 麵', 'FU XING    NOODLES', gold], ['茶 山', 'MOUNTAIN   TEA', aqua],
  ['華 美 旅 店', 'HUA MEI   HOTEL', 0xd59286], ['街 角 唱 片', 'CORNER    RECORDS', 0x9cbac3],
  ['永 樂 布 行', 'YONG LE    FABRICS', 0xff9966], ['南 北 乾 貨', 'DADAOCHENG', gold],
  ['迪 化 茶 莊', 'DIHUA    TEA', 0xffb258], ['萬 華 樂 器', 'MUSIC   HOUSE', 0xff7d48],
  ['信 義 百 貨', 'XINYI    CENTRAL', 0xb5bbb9], ['銀 河 大 廈', 'GALAXY    TOWER', 0xbda8a6],
  ['光 點 影 城', 'CINEMA    88', 0x95adba], ['都 市 捷 運', 'METRO', 0x88a79b],
  ['迪 化 茶 貨 棧', 'DADAOCHENG    WHARF', gold], ['信 義 廣 場', 'XINYI    PLAZA', 0xbabfb5],
  ['河 濱 公 路', 'RIVERSIDE    EXPRESS', 0x66dcff], ['公 車 站', 'CITY    BUS', 0x58eeab],
  ['P   停 車 場', 'PARKING', 0x69bfff]
]
const signY = i => Math.floor(i/4)*128 + (i>=16 ? 1024 : 0)
function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d',{willReadFrequently:true})
}
function texture(ctx) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Storefronts, hanging signs, shop decals and rolling shutters share a single atlas.
function* signAtlas() {
  const c = canvas(2048, 2048)
  const font = ' "Microsoft JhengHei", "Noto Sans TC", sans-serif'
  const brush = ' "DFKai-SB", "KaiTi", "Noto Serif TC", serif'
  // Enamel, wood letterpress, translucent acrylic and painted steel. The
  // palette is shared between each fascia and its perpendicular blade.
  const palettes=[
    ['#ecdcae','#fff8df','#11645c'],['#171a19','#353930','#efd4a0'],
    ['#641e1b','#a53629','#ffe09a'],['#1b201f','#363130','#ffda94'],
    ['#9c291a','#c4492f','#fff4c9'],['#17342b','#2e4e39','#eddfc7'],
    ['#c9b997','#f7e9cc','#992c27'],['#1b323a','#354754','#ece9d4'],
    ['#142934','#344952','#e3d0aa'],['#9a341b','#b34525','#f6d79c'],
    ['#472018','#6b3727','#efc47b'],['#b8a988','#ddceac','#5e3320'],
    ['#292928','#403d38','#f5ebd3'],['#33383e','#43494c','#dadcdb'],
    ['#0d1c26','#172634','#eae8df'],['#114d48','#276d67','#f3f1e5'],
    ['#2d1a16','#522922','#e3bc87'],['#181d21','#282e33','#f1e8d4'],
    ['#0f483b','#166452','#eceee3'],['#153744','#2a5761','#e8efe9'],
    ['#163671','#254f89','#f3f5ea']
  ]
  function paintShop(c,i,vertical){
    c.save()
    c.textAlign='center';c.textBaseline='middle'
    const [label, english, color] = shopSigns[i]
    const accent = '#' + color.toString(16).padStart(6, '0')
    const [top,mid,ink]=palettes[i]
    const classic=[2,4,5,8,9,10,11,16].includes(i),plain=[5,8,9,10,11,16].includes(i)
    const lightbox=[0,4,6,11,18,19,20].includes(i)
    const face=classic?brush:font
    if(vertical){
      const blade=c.createLinearGradient(0,0,128,0)
      blade.addColorStop(0,top);blade.addColorStop(.49,mid);blade.addColorStop(1,top)
      c.fillStyle = blade
      c.fillRect(0, 0, 128, 512)
      c.shadowBlur = lightbox?0:3
      c.shadowColor = c.strokeStyle = ink
      c.lineWidth = i===0?7:2
      c.strokeRect(10, 10, 108, 492)
      c.font = '900 86px' + face
      c.fillStyle = ink
      const chars = [...(i === 0 ? '便利商店' : i === 1 ? '武器商店' : label.replaceAll(' ', ''))]
      chars.forEach((v, j) => c.fillText(v, 64, 30 + (j + .5) * 452 / chars.length, 94))
    }else{
      const g=c.createLinearGradient(0,0,0,128)
      g.addColorStop(0,top);g.addColorStop(.46,mid);g.addColorStop(1,top)
      c.fillStyle=g;c.fillRect(0, 0, 512, 128)
      if(classic){
        c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(9,9,494,110)
        for(let j=0;j<80;j++){
          c.fillStyle=j%2?'#100a0909':'#fce4cd0b';c.fillRect(j*151%512,j*63%128,100,1.3)
        }
      }else if(i===0){
        for(const [y,h,col] of [[2,11,ink],[115,11,ink],[104,8,'#c35f36']]){
          c.fillStyle=col;c.fillRect(0,y,512,h)
        }
      }else if(i===1||i===3){
        for(let j=0;j<33;j++)for(const y of [8,116]){
          c.fillStyle=accent;c.fillRect(14+j*15,y,5,4)
        }
      }
      c.shadowColor=classic?'#1e1211':accent
      c.shadowBlur=lightbox?0:classic?4:2
      c.shadowOffsetY=classic?3:0
      c.fillStyle=ink;c.font=(plain?'900 82px':classic?'900 68px':'bold 63px')+face
      c.fillText(label,256,plain?68:i===0?50:54,439)
      if(!plain){
        c.fillStyle=lightbox?ink:accent;c.font='bold 19px'+font
        c.fillText(english,256,i===0?91:99)
      }
      for(const x of [6,502])for(const y of [5,119]){
        c.fillStyle=lightbox?'#5e5752':'#99918b';c.fillRect(x,y,3,3)
      }
    }
    c.restore()
  }
  c.canvas.paintShop=paintShop
  c.textAlign='center';c.textBaseline='middle'
  for(let i=0;i<shopSigns.length;i++){
    if(i%4===0)yield
    c.save()
    c.translate((i%4)*512,signY(i))
    paintShop(c,i,false)
    c.restore()
    if(i>=12)continue
    c.save()
    c.translate(i*128,512)
    paintShop(c,i,true)
    c.restore()
  }
  yield
  const ads = [
    ['冷泡茶', 'COLD BREW', '#25483d', '#9fbd79'],
    ['鮪魚飯糰', 'FRESH DAILY', '#813632', '#f5bd66'],
    ['防護裝備', 'ARMOR', '#273133', '#a7b2a3'],
    ['彈藥補給', 'AMMO', '#44342b', '#d1844e']
  ]
  ads.forEach(([title, brand, bg, accent], i) => {
    c.save()
    c.translate(192 + i*384, 1024)
    c.fillStyle = bg
    c.fillRect(-192,0,384,512)
    for(let j=0;j<14;j++){
      c.fillStyle='#fff2d10e'
      c.fillRect(-180,88+j*20,360,9)
    }
    c.strokeStyle = c.fillStyle = accent
    c.lineWidth = 6
    c.strokeRect(-174,18,348,476)
    c.font = '900 34px' + font
    c.fillText(brand,0,66)
    c.fillStyle = '#fff3db'
    c.font = '900 73px' + font
    c.fillText(title,0,418)
    c.translate(0,231)
    c.rotate(-.12)
    c.beginPath()
    c.arc(0,0,117,0,2*PI)
    c.fillStyle = accent
    c.fill()
    c.fillStyle = '#fff4df'
    if (i === 0) {
      c.fillRect(-20,-140,14,76)
      c.fillRect(-74,-76,148,14)
      c.fillStyle='#dcbd84'
      c.beginPath();c.moveTo(-63,-61);c.lineTo(63,-61);c.lineTo(49,97);c.lineTo(-49,97);c.fill()
      c.fillStyle='#ac6937';c.fillRect(-52,-29,104,109)
      for(let j=0;j<6;j++){
        c.fillStyle='#fff6de74';c.fillRect(-44+j*15,-46+j%3*26,22,25)
      }
      c.fillStyle = bg
      c.fillRect(-61,2,122,54)
      c.fillStyle='#fbe6b9';c.font='bold 26px'+font;c.fillText('WA!',0,31)
    } else if (i === 1) {
      c.beginPath()
      c.moveTo(0,-81)
      c.lineTo(82,47)
      c.lineTo(-82,47)
      c.closePath()
      c.lineJoin = 'round'
      c.lineWidth = 32
      c.strokeStyle = c.fillStyle
      c.stroke()
      c.fill()
      c.fillStyle = '#142733'
      c.fillRect(-30,-4,60,67)
    } else if (i === 2) {
      c.fillStyle = bg
      c.beginPath()
      c.moveTo(0,-94)
      c.lineTo(80,-59)
      c.lineTo(67,42)
      c.lineTo(0,97)
      c.lineTo(-67,42)
      c.lineTo(-80,-59)
      c.fill()
      c.fillStyle = '#fff4df'
      c.fillRect(-12,-44,24,82)
      c.fillRect(-41,-15,82,24)
    } else {
      for (const dx of [-65,0,65]) {
        c.fillStyle = bg
        c.fillRect(dx-23,-64,46,113)
        c.fillRect(dx-24,55,48,13)
        c.fillStyle = '#fff4df'
        c.fillRect(dx-16,-80,32,24)
      }
    }
    c.restore()
  })
  c.fillStyle = '#222729'
  c.fillRect(1536,1024,512,512)
  for (let y=1024; y<1536; y+=20) {
    c.fillStyle = '#595c5a'
    c.fillRect(1536,y,512,16)
    c.fillStyle = '#85887e'
    c.fillRect(1536,y,512,3)
  }
  const grime=c.createLinearGradient(0,1024,0,1536)
  for(const [k,col] of [[0,'#121619c7'],[.38,'#1c242a2a'],[.83,'#14181b44'],[1,'#121619ca']])grime.addColorStop(k,col)
  c.fillStyle=grime;c.fillRect(1536,1024,512,512)
  c.font='bold 36px'+font
  c.fillStyle='#23232591';c.fillText('出 入 口   請 勿 停 車',1792,1335)
  for(let j=0;j<180;j++){
    c.fillStyle=j%2?'#28191127':'#3228201a'
    c.fillRect(1536+j*97%509,1024+j*43%445,1+j%3,9+j%52)
  }
  for(const [i,title] of ['鮮乳','綠茶','紅茶','咖啡','豆漿','果汁'].entries()){
    const base=['#42618e','#17604b','#93372d','#5d382a','#c8ac67','#b9712f'][i]
    c.save();c.translate(512+i*128,1664)
    c.fillStyle=base;c.fillRect(0,0,128,128)
    c.fillStyle='#f2dfb9';c.fillRect(0,5,128,6);c.fillRect(0,107,128,7)
    c.fillStyle='#f3ead7';c.font='bold 13px'+font;c.fillText('蛙 好 嚴 選',64,24)
    c.font='bold 43px'+brush;c.fillText(title,64,58)
    c.font='13px'+font;c.fillText('・ 低溫冷藏 ・',64,91)
    const g=c.createLinearGradient(0,0,128,0)
    g.addColorStop(0,'#11192396');g.addColorStop(.21,'#fcf2dc48');g.addColorStop(.6,'#e3dec410');g.addColorStop(1,'#0a0e19a3')
    c.fillStyle=g;c.fillRect(0,0,128,128);c.restore()
  }
  c.fillStyle='#86867d';c.fillRect(1280,1664,128,128)
  c.fillStyle='#262729';c.beginPath();c.arc(1332,1728,47,0,2*PI);c.fill()
  c.strokeStyle='#838784';c.lineWidth=2
  for(let j=7;j<46;j+=5){c.beginPath();c.arc(1332,1728,j,0,2*PI);c.stroke()}
  for(let j=0;j<6;j++){c.fillStyle='#42474b';c.fillRect(1383,1691+5*j,18,2)}
  c.fillStyle='#80463d';c.fillRect(1383,1746,16,5)
  for(const [i,label] of ['成都路','迪化街','信義路','環河北路'].entries()){
    const x=1408+i*160
    c.fillStyle='#175540';c.fillRect(x,1664,160,58)
    c.strokeStyle='#d6ded2';c.strokeRect(x+5,1669,150,48)
    c.fillStyle='#e8efdb';c.font='bold 29px'+font;c.fillText(label,x+80,1695,141)
    c.fillStyle='#c7ae78';c.fillRect(x,1722,160,70)
    for(let j=0;j<4;j++){
      c.fillStyle=j%2?'#a6472c':'#e8d6a5';c.fillRect(x+j*40,1722,40,70)
      c.fillStyle='#20131245';c.fillRect(x+j*40,1722,2,70)
    }
  }
  showroomLabels(c)
  transportSigns(c,font)
  return texture(c)
}

function paper() {
  const c=canvas(256,128)
  const g=c.createLinearGradient(0,0,0,128)
  for(const [t,color] of [[0,'#391510'],[.21,'#b53f22'],[.5,'#ff9541'],[.79,'#c94724'],[1,'#501910']])g.addColorStop(t,color)
  c.fillStyle=g;c.fillRect(0,0,256,128)
  for(let i=0;i<16;i++){
    c.fillStyle='#5e120e63';c.fillRect(0,8*i,256,1.5)
    c.fillStyle='#fac4734d';c.fillRect(0,8*i+2,256,1)
    c.fillStyle='#ffd99524';c.fillRect(16*i,0,1,128)
  }
  c.font='bold 43px "DFKai-SB", "KaiTi", serif'
  c.fillStyle='#541a0e';c.textAlign='center'
  for(const x of [64,192])c.fillText('福',x,80)
  return texture(c)
}

function* streetTiles(random) {
  const road = canvas(384, 1024)
  const slab = canvas(256, 256)
  function* grain(ctx, color) {
    const {width, height} = ctx.canvas
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width, height)
    for (let j = 0; j < width * height / 9; j++) {
      if(j&&!(j%3072))yield
      ctx.fillStyle = j % 2 ? '#d4c7f414' : '#0307144d'
      ctx.fillRect(random() * width, random() * height, 1 + random() * 4, 1 + random())
    }
  }
  yield* grain(slab, '#15192e')
  const pavers = ['#565a5f', '#5d6061', '#585859', '#5c605d', '#595c5d']
  for (let row=0; row<8; row++) {
    for (let x=(row%2)*32-64; x<256; x+=64) {
      const y = row*32
      slab.fillStyle = pavers[Math.floor(random()*pavers.length)] + 'c1'
      slab.fillRect(x,y,63,31)
      slab.fillStyle = '#a6c4e545'
      slab.fillRect(x,y,62,1)
      slab.fillRect(x,y,1,30)
    }
  }
  yield* grain(road, '#292d30')
  // Saw cuts and a narrow utility trench. Keep a separate deterministic
  // stream so repainting a street doesn't change building variations.
  let repairSeed=71
  const wear=()=>((repairSeed=Math.imul(1664525,repairSeed)+1013904223>>>0)/4294967296)
  for(const [x,y,w,h] of [[136,374,19,227],[36,547,107,32],[228,624,79,103],[301,182,42,81]]){
    road.beginPath()
    for(const s of [0,1])for(let i=0;i<=14;i++){
      const py=y+(s?14-i:i)*h/14+wear()*2.4
      if(!i&&!s)road.moveTo(x,py)
      else road.lineTo(x+s*w+wear()*3.6-1.8,py)
    }
    road.closePath()
    road.fillStyle='#1012176a';road.fill()
    road.lineWidth=1.73;road.strokeStyle='#100f13af';road.stroke()
    for(let i=0;i<470;i++){
      road.fillStyle=wear()>.5?'#9990801b':'#0b0a0c66'
      road.fillRect(x+wear()*w,y+wear()*h,wear()*2.5,.7)
    }
  }
  for (const x of [66,124,237,295]) {
    const rubber = road.createLinearGradient(x-18,0,x+18,0)
    rubber.addColorStop(0,'#07091300')
    rubber.addColorStop(.5,'#07091370')
    rubber.addColorStop(1,'#07091300')
    road.fillStyle = rubber
    road.fillRect(x-18,0,36,1024)
  }
  for (const inverted of [false, true]) {
    road.save()
    if (inverted) {
      road.translate(384, 1024)
      road.rotate(PI)
    }
    road.fillStyle = '#b94339'
    road.fillRect(1, 0, 4, 1024)
    road.fillStyle = '#dba54b'
    road.fillRect(185, 114, 4, 796)
    road.fillStyle = '#b8b7ae'
    for (let x = 13; x < 375; x += 30) road.fillRect(x, 7, 16, 78)
    road.fillRect(6, 103, 176, 7)
    // Two-wheeler waiting area between the stop line and the through lane.
    road.strokeStyle='#b6b9ad';road.lineWidth=3;road.strokeRect(21,112,158,56)
    for(const x of [82,116]){
      road.beginPath();road.arc(x,149,7,0,2*PI);road.stroke()
    }
    road.lineWidth=5;road.beginPath();road.moveTo(82,149)
    for(const [x,y] of [[90,136],[108,136],[116,149],[108,128],[102,128]] )road.lineTo(x,y)
    road.stroke();road.fillRect(79,132,15,7)
    for (let y = 187; y < 849; y += 96) road.fillRect(66, y, 3, 42)
    road.fillRect(108, 213, 8, 53)
    road.beginPath()
    road.moveTo(112, 187)
    road.lineTo(94, 229)
    road.lineTo(112, 221)
    road.lineTo(130, 229)
    road.fill()
    road.restore()
  }
  // Iron inspection covers, street drains and paint wear break up bare lanes.
  for(const [x,y] of [[145,389],[253,703]]){
    for(const r of [17,15,13,11]){
      road.beginPath();road.arc(x,y,r,0,2*PI)
      road.fillStyle=r===15||r===11?'#59564c':'#141616';road.fill()
    }
    road.save();road.translate(x,y)
    for(let i=0;i<12;i++){
      road.rotate(PI/6)
      road.fillStyle='#1e2325';road.fillRect(-.91,5,2,6)
      road.fillStyle='#ada391';road.fillRect(-1.3,6,.56,4)
      if(i%3===0){
        road.fillStyle='#12100f';road.fillRect(-1.3,13,2.6,2)
      }
    }
    road.restore()
    road.fillStyle='#141210';road.font='bold 7px sans-serif';road.fillText('污',x-3.5,y+2.5)
  }
  for(let y=106;y<979;y+=226)for(const x of [6,367]){
    road.fillStyle='#0b0e13';road.fillRect(x-1,y-1,13,35)
    road.fillStyle='#646359';road.fillRect(x,y,11,33)
    for(let i=1;i<32;i+=3){road.fillStyle='#090b0e';road.fillRect(x+1,y+i,9,2)}
    road.fillStyle='#6d6b63';road.fillRect(x+5,y,1,33)
  }
  for(let i=0;i<3800;i++){
    const x=wear()*384,y=(i%2?0:1024)+(i%2?1:-1)*wear()*184
    road.fillStyle=i%3?'#2121238a':'#393536c2'
    road.fillRect(x,y,.64+wear()*2.1,.69+wear()*3)
  }
  for(let i=0;i<16000;i++){
    if(i%3072===0)yield
    road.fillStyle=i%5?'#1016273b':'#badcff11'
    road.fillRect(random()*384,random()*1024,.75+random()*1.45,.75+random()*2.2)
  }
  const junction=canvas(512,512),deck=canvas(384,896)
  yield* grain(junction,'#292d30')
  yield* grain(deck,'#32373b')
  for(let side=0;side<4;side++){
    yield
    junction.save()
    junction.translate(256,256);junction.rotate(side*quarter);junction.translate(-256,-256)
    // Wheel paths continue through the intersection and curve around each corner.
    for(const r of [85,162]){
      const track=junction.createLinearGradient(r-32,0,r+32,0)
      track.addColorStop(0,'#06091400');track.addColorStop(.5,'#06091456');track.addColorStop(1,'#06091400')
      junction.fillStyle=track;junction.fillRect(r-32,0,64,512)
      for(let k=0;k<6;k++){
        junction.strokeStyle='#07081221';junction.lineWidth=3+random()*5
        junction.beginPath();junction.arc(0,0,r+random()*21-10,0,quarter);junction.stroke()
      }
    }
    junction.fillStyle='#d9d9ef7a'
    for(let k=0;k<4;k++)junction.fillRect(13+k*61,83,23,2.7)
    // Two-stage left turn pocket, distinct from the straight-ahead scooter
    // box on the approach. The curved arrow points into the cross street.
    junction.strokeStyle=junction.fillStyle='#c8c7b2c1'
    junction.lineWidth=3.3;junction.strokeRect(12,10,119,64)
    for(const x of [36,71]){
      junction.beginPath();junction.arc(x,51,7.3,0,2*PI);junction.stroke()
    }
    junction.lineWidth=4.8
    junction.beginPath();junction.moveTo(36,51)
    for(const [x,y] of [[43,41],[61,41],[67,34],[71,51],[65,27],[59,27]])junction.lineTo(x,y)
    junction.stroke();junction.fillRect(31,33,17,5)
    junction.beginPath();junction.moveTo(116,60);junction.lineTo(116,46)
    junction.arc(103,46,13,0,-quarter,true);junction.lineTo(93,33);junction.stroke()
    junction.beginPath();junction.moveTo(84,33);junction.lineTo(99,23);junction.lineTo(99,43);junction.fill()
    for(let i=0;i<155;i++){
      junction.fillStyle='#201f1e85';junction.fillRect(11+wear()*120,10+wear()*66,2.9,1.8)
    }
    for(const r of [14,54,94]){
      junction.fillStyle='#6d5b42';junction.fillRect(251,r,8,5)
      junction.fillStyle='#ecd178';junction.fillRect(252,r,6,2)
    }
    junction.restore()
  }
  yield
  for(const [x,y] of [[169,289],[428,148]]){
    junction.save()
    junction.translate(x,y)
    for(const [r,color] of [[17,'#090f1c'],[15,'#535163'],[13,'#151932'],[11,'#363a53']]){
      junction.beginPath();junction.arc(0,0,r,0,PI*2);junction.fillStyle=color;junction.fill()
    }
    for(let k=0;k<12;k++){
      junction.rotate(PI/6);junction.fillStyle='#12172e';junction.fillRect(-1,3,2,7)
    }
    junction.restore()
  }
  for(let j=0;j<7;j++){
    let x=512*random(),y=512*random()
    junction.beginPath();junction.moveTo(x,y)
    for(let i=0;i<10;i++){
      x+=random()*11;y+=random()*14-8
      junction.lineTo(x,y)
    }
    junction.strokeStyle='#0d112589';junction.lineWidth=1.4;junction.stroke()
  }
  for(let j=0;j<4;j++){
    const x=61+86*j,track=deck.createLinearGradient(x-26,0,x+26,0)
    track.addColorStop(0,'#04081a00');track.addColorStop(.5,'#04081899');track.addColorStop(1,'#04081a00')
    deck.fillStyle=track;deck.fillRect(x-26,0,52,896)
  }
  for(const y of [0,447]){
    deck.fillStyle='#101227';deck.fillRect(0,y,384,5)
    deck.fillStyle='#64667d';deck.fillRect(0,y+1,384,1.2)
    for(const x of [20,42,342,364])deck.fillRect(x,y+8,4,5)
  }
  for(let j=0;j<2;j++){
    deck.save()
    if(j){deck.translate(384,896);deck.rotate(PI)}
    deck.fillStyle='#dedee2c7';deck.fillRect(93,172,7,63)
    deck.beginPath();deck.moveTo(96,143);deck.lineTo(78,193);deck.lineTo(96,183);deck.lineTo(114,193);deck.fill()
    deck.restore()
  }
  yield
  const pavement = texture(slab)
  pavement.wrapS = pavement.wrapT = T.RepeatWrapping
  pavement.repeat.set(54, 54)
  return [texture(road),pavement,texture(junction),texture(deck)]
}

export function buildCity(scene,renderer){
  const steps=assembleCity(scene,renderer)
  let step
  do{step=steps.next()}while(!step.done)
  return step.value
}

// The same deterministic builder is also used by offline tools and tests.
// Yield only between complete construction units, without changing RNG order.
export function* assembleCity(scene, renderer) {
  // Query before recording the large canvas atlases, so a synchronous
  // capability lookup cannot wait on those drawing commands.
  const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  yield
  let seed = 101
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  scene.background = new T.Color(0x1b2934)
  scene.fog = new T.FogExp2(0x3b4853, .0072)
  const key = new T.DirectionalLight(0xffefd8, 1.99)
  key.position.set(6, 10, 5)
  const rim = new T.DirectionalLight(0xa9d1f0, 1.38)
  rim.position.set(-4, 3, -7)
  const ambient=new T.HemisphereLight(0xe3eeff, 0x90867f, 1.34)
  scene.add(key, rim, ambient)
  // Two real light sources follow the nearest open shop. Intensity reaches
  // zero before we can switch stores, preventing any visible light jumps.
  const inside=new T.PointLight(0xfff4da,0,9)
  const outside=new T.PointLight(0xffe3ba,0,10)
  scene.add(inside,outside)
  function shopLighting({position},seconds) {
    let nearest=20,dealer=false
    for(const {x,z} of venues){
      const d=Math.hypot(position.x-x,position.z-z,position.y-2)
      if(d>=nearest)continue
      nearest=d
      inside.position.set(x-4.1,4.37,z)
      outside.position.set(x+4.1,4.37,z)
      inside.color.setHex(0xfff1d7)
    }
    for(const shop of shops){
      if(!businessOpen(shop.id,seconds))continue
      const d=Math.hypot(position.x-shop.x,position.z-shop.z,position.y-2)
      if(d>=nearest)continue
      nearest=d
      dealer=shop.type==='garage'
      if(dealer){
        const z=T.MathUtils.clamp(position.z,-79.2,-67.8)
        inside.position.set(16,3.98,z)
        outside.position.set(32,3.98,z)
        inside.color.setHex(0xfff9e8)
        continue
      }
      inside.position.set(shop.x,3.19,shop.z-1.1)
      outside.position.set(shop.x,2.78,shop.z+4.02)
      inside.color.setHex(shop.type==='food'?0xfff5dc:0xfcc48e)
    }
    const fade=1-T.MathUtils.smoothstep(nearest,11,20)
    outside.color.setHex(dealer?0xeaf4ff:0xffe3ba)
    inside.intensity=fade*(dealer?22:13)
    outside.intensity=fade*(dealer?22:9.5)
  }
  yield
  const sky=nightSky(random)
  const shadows=freezeTransform(streetShade())
  scene.add(sky,shadows)
  yield
  const architecture=yield* frontages(random)
  const surface=architecture.panel

  // Instance static parts by material. A street of windows costs one draw.
  const batches = []
  const dummy = new T.Object3D()
  const unitBox = new T.BoxGeometry()
  const quad = new T.PlaneGeometry()
  let fixture
  function batch(geometry, material) {
    const entries = []
    batches.push({ geometry, material, entries })
    return (color, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) => {
      dummy.position.set(x, y, z)
      dummy.scale.set(w, h, d)
      dummy.rotation.set(pitch, yaw, roll, 'YXZ')
      dummy.updateMatrix()
      entries.push([dummy.matrix.clone(), color, fixture])
    }
  }
  const diffuse = new T.MeshLambertMaterial()
  const lit = new T.MeshBasicMaterial()
  const box = batch(unitBox, diffuse)
  const bulb = batch(unitBox, lit)
  const disk = batch(new T.CylinderGeometry(.5, .5, 1, 10), diffuse)
  const lantern = batch(new T.SphereGeometry(.5, 8, 6), new T.MeshBasicMaterial({map:paper()}))
  const foliage=canvas(256,256)
  for(let i=0;i<4400;i++){
    const a=random()*2*PI,r=Math.sqrt(random())*(96+12*sin(7*a)+7*cos(11*a))
    const x=128+r*cos(a),y=128+r*sin(a)
    foliage.fillStyle=['#132e3d','#184043','#225c53','#34765e','#5b9974'][Math.min(4,Math.max(0,Math.floor(random()*3+(256-y-x*.4)/84)))]
    foliage.beginPath()
    foliage.ellipse(x,y,3+random()*5,1.4+random()*3,a+random(),0,2*PI)
    foliage.fill()
  }
  const leaf=batch(quad,new T.MeshBasicMaterial({map:texture(foliage),alphaTest:.41,side:T.DoubleSide}))
  yield
  const [roadMap,floorMap,junctionMap,deckMap] = yield* streetTiles(random)
  yield
  const waterNoise=wetNoise(random)
  const weather=streetLighting(waterNoise)
  weather(diffuse,'walls')
  const paverNoise=waterNoise.clone()
  paverNoise.repeat.set(25,25)
  waterNoise.repeat.set(1.5,4)
  for (const map of [roadMap,floorMap,junctionMap,deckMap]) map.anisotropy = anisotropy
  function asphaltSurface(map,name) {
    map.name=name
    return batch(quad,weather(new T.MeshPhongMaterial({map,bumpMap:waterNoise,bumpScale:.012,specular:0x626465,shininess:41}),'pavement'))
  }
  const asphalt=asphaltSurface(roadMap,'streets')
  const junction=asphaltSurface(junctionMap,'intersections')
  const deck=asphaltSurface(deckMap,'flyover')
  const pavement = batch(quad,weather(new T.MeshPhongMaterial({ map: floorMap, bumpMap:paverNoise, bumpScale:.009, specular:0x444948, shininess:30 }),'pavement'))
  pavement(0xffffff, 0, -.014, 0, 214, 214, 1, 0, -quarter)
  const halo = canvas(128, 128)
  const gradient = halo.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, a] of [[0, .39], [.23, .19], [.52, .065], [1, 0]]) gradient.addColorStop(p, 'rgba(255,255,255,' + a + ')')
  halo.fillStyle = gradient
  halo.fillRect(0, 0, 128, 128)
  const haloMap=texture(halo)
  yield
  const animatePoles=streetlights(scene,haloMap)
  animatePoles(0)
  const bloom = batch(quad, new T.MeshBasicMaterial({
    map: haloMap, transparent: true, depthWrite: false, blending: T.AdditiveBlending
  }))
  const pool = (color, x, z, w, d, yaw = 0) => bloom(color, x, .008, z, w, d, 1, yaw, -quarter)
  const positions = [], uvs = [], reflectionPos=[], reflectionUV=[]
  const storefronts=[],typeDetail=nearSigns(scene)
  function panel(x,y,z,w,h,yaw,u,v,du,dv) {
    for (const [a, b] of [[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]) {
      positions.push(x + cos(yaw) * (a - .5) * w, y + (.5 - b) * h, z - sin(yaw) * (a - .5) * w)
      uvs.push((u + 2 + a * (du-4))/2048, 1 - (v + 2 + b * (dv-4))/2048)
    }
  }
  function sign(i, x, y, z, w, h, yaw, vertical = false) {
    if(shopSigns[i])storefronts.push({i,x,y,z,w,h,yaw,vertical})
    if (vertical) panel(x,y,z,w,h,yaw,i*128,512,128,512)
    else panel(x,y,z,w,h,yaw,(i%4)*512,signY(i),512,128)
    if(y>2.28){
      for(let k=positions.length-18;k<positions.length;k+=3){
        reflectionPos.push(positions[k],Math.max(.28,y+(positions[k+1]-y)*(vertical?1.25:1.95)),positions[k+2])
      }
      reflectionUV.push(...uvs.slice(-12))
    }
    if([0,2,3,4,6,14].includes(i))bloom(0x806f5d,x+.04*sin(yaw),y,z+.04*cos(yaw),w*1.54,h*1.62,1,yaw)
  }

  const bank=[]
  function skyline(x, z, w, d, h, tint) {
    const quay=x===-218,lot=(z+300)/25
    if(quay)bank.push({z,h})
    const variant=Math.floor(h*1.3)%5
    if(quay)tint=[0x815944,0x5b6262,0x314652,0x886654,0x766450,0x475958][lot%6]
    box(tint, x, h/2, z, w, h, d)
    const accent = [0xc0cece,0xa14840,0xbd9266,0x517580][Math.floor(h)%4]
    if (h > 20) {
      const front = Math.abs(z)>Math.abs(x)
      const px = x - (front ? 0 : Math.sign(x)*w/2)
      const pz = z - (front ? Math.sign(z)*d/2 : 0)
      if(variant===0||variant===2)bulb(accent, x, h, z, w+.2, .11, d+.2)
      const ledge=variant%2?.62:.85
      box(tint, x, h+1.35, z, w*ledge, 2.7, d*ledge)
      if(variant===3||variant===1){
        box(0x263341,x-1,h+3.51,z,w*.43,2,d*.51)
        bulb(0x839493,x-1,h+3.7,z,w*.45,.14,d*.52)
      }else if(variant===2){
        for (const a of [-.41,.41]) {
          bulb(accent, px+(front ? w*a : 0), h*.73, pz+(front ? 0 : d*a), .15, h*.54, .15)
        }
      }
      if (h>32) {
        box(0x454461,x,h+5,z,.17,5,.17)
        bulb(coral,x,h+7.5,z,.21,.32,.21)
      }
    }
    const low=quay?h<18:h<18&&(x<0||variant<2)
    const rows=low?Math.max(2,Math.round(h/3.6)):Math.ceil(h/13),size=h/rows
    for(let side=0;side<4;side++){
      const yaw=side*quarter
      const depth=(side%2?w:d)/2+.045
      const width=side%2?d:w
      const px=x+sin(yaw)*depth,pz=z+cos(yaw)*depth
      for(let row=0;row<rows;row++){
        const tile=quay?(low?row?[2,1,0,2,1][lot%5]:[8,9,11,10][lot%4]:
          lot%3===1?4:6+(row+side)%2):low?row?x<0?2:1:11:6+(row+side)%2
        surface(tile,px,(row+.5)*size,pz,width-.37,size-(low?.15:.39),yaw)
      }
      if(quay&&side===1){
        const trim=[0xb38556,0x476966,0xb59674,0x784a43][lot%4]
        if(low){
          // Low warehouse cornices, stepped pediments and street canopies.
          box(trim,px+.36,size-.1,z,1.04,.2,width*.96)
          for(const s of [-1,1])box(trim,px+.056,h/2,z+s*(width/2-.22),.22,h,.4)
          box(trim,px,h-.12,z,.58,.28,width+.15)
          if(lot%3===0)for(let k=0;k<3;k++)
            box(trim,px-.21,h+.16+.34*k,z,.81,.36,width*(.75-k*.19))
          if(lot%3===1)disk(0x6f746f,x,h+.84,z-2,2.34,1.68,2.34)
          if(lot%3===2)for(let k=1;k<rows;k++)box(0x555957,px+.21,k*size,z,.7,.16,width*.79)
        }else{
          for(const k of [-1,1])box(tint,px,h/2,z+k*width*.37,.54,h,.38)
          if(lot%2)for(let r=1;r<rows;r++)box(trim,px+.1,r*size,z,.61,.38,width)
          bulb(0xeec07b,px+.16,3.31,z,.14,.092,width*.7)
        }
      }else if((side%2===0?z*cos(yaw):x*sin(yaw))<0){
        if(!low&&variant===1) {
          const a=width*.351
          box(0x323e44,px+a*cos(yaw),h*.5,pz-a*sin(yaw),width*.124,h,.38,yaw)
          box(0x31414c,px,h*.276,pz,width,.51,.39,yaw)
        }else if(low){
          box(0x453b34,px,h-.36,pz,width+.24,.43,.72,yaw)
          box(0x363531,px,size,pz,width,.21,1.42,yaw)
        }else if(variant===4){
          for(const a of [-.33,0,.33])box(0x50585c,px+a*width*cos(yaw),h*.5,pz-a*width*sin(yaw),.62,h,.43,yaw)
        }
      }
    }
  }
  yield
  for(const {x,z,w,d,h} of outskirts)skyline(x,z,w,d,h,z< -130?0x453f3b:x>150?0x394146:h>20?0x233549:0x313b42)
  // Eight flared, illuminated sections with a stepped crown.
  const {x:tx,z:tz,base:podium,module:bay,roof,tip,width:span101}=taipei101
  const wide101=span101/12.52
  const distant=skyline101(scene.fog.color),near101=[]
  scene.add(distant.mesh)
  const glass101=new T.MeshBasicMaterial({fog:false}),light101=new T.MeshBasicMaterial({fog:false})
  const tower=batch(new T.CylinderGeometry(8.8,7.15,bay,4),glass101)
  const band=batch(unitBox,light101)
  // Keep structural trim on the perimeter. A filled horizontal band
  // would cross the lobby at eye height and occlude the occupied decks.
  function cornice(tint,y,w,h){
    for(const side of [-1,1]){
      band(tint,tx+side*(w-.17)/2,y,tz,.17,h,w)
      band(tint,tx,y,tz+side*(w-.17)/2,w-.34,h,.17)
    }
  }
  const beacon=new T.Sprite(new T.SpriteMaterial({map:haloMap,color:0xff5579,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,fog:false}))
  beacon.name='101-beacon'
  scene.add(beacon)
  // Recess the curtain wall between continuous corner piers and light bands.
  const towerWindow=architecture.landmark
  const plinth=batch(unitBox,glass101)
  for(const {x,z,w,h,base} of podium101){
    const y=base+h/2
    plinth(0x124967,x,y,z,w-.12,h,w-.12)
    for(let side=0;side<4;side++){
      const yaw=quarter*side,s=sin(yaw),c=cos(yaw),r=w/2-.05
      towerWindow(6,x+s*r,y,z+c*r,w-.52,h-.4,yaw)
      for(let j=-2;j<=2;j++){
        const u=j*(w-.58)/6
        plinth(0x77a6aa,x+s*r+c*u,y,z+c*r-s*u,.105,h,.105,yaw)
      }
    }
    for(const dx of [-1,1])for(const dz of [-1,1])
      band(0x74fcea,x+dx*(w-.36)/2,y,z+dz*(w-.36)/2,.36,h,.36)
    cornice(0x548e92,y,w,.13)
    cornice(0x7de0cd,base+h-.15,w,.3)
    if(base>0)box(0x21445b,x,base+.14,z,w,.28,w)
    else cornice(0x21445b,.14,w,.28)
  }
  for(let j=0;j<8;j++){
    const y=podium+(j+.5)*bay
    tower(0x156386,tx,y,tz,wide101,1,wide101,PI/4)
    const trim=[0x7de0cd,0x9cd9cf,0xb1ced6,0xe0c798][Math.floor(j/2)]
    for(let side=0;side<4;side++){
      const yaw=quarter*side
      towerWindow(6+j%2,tx+sin(yaw)*5.665*wide101,y,tz+cos(yaw)*5.665*wide101,10.98*wide101,bay-.16,yaw,1.04,1.7)
      for(const edge of [-1,1]){
        const x=tx+sin(yaw)*5.69*wide101+edge*4.86*wide101*cos(yaw)
        const z=tz+cos(yaw)*5.69*wide101-edge*4.86*wide101*sin(yaw)
        plinth(0x7eaaa8,x,y,z,.19,bay,.19)
        band(trim,x,y+bay*.42,z,.28,.3,.28)
      }
    }
    for(let level=1;level<8;level++){
      const width=(10.18+2.32*level/8)*wide101
      cornice(0x548e92,y-bay/2+level*bay/8,width+.09,.13)
    }
    cornice(trim,y+bay/2-.37,span101+.14,.48)
    for(const x of [-1,1])for(const z of [-1,1])
      band(0x74fcea,tx+5.64*wide101*x,y,tz+5.64*wide101*z,.37,bay,.37)
    plinth(0x133856,tx,y+bay/2-.07,tz,span101,.14,span101)
  }
  for(let j=0;j<3;j++){
    if(j)plinth(0x437492,tx,roof+1.5+j*3,tz,(8-2*j)*wide101,3,(8-2*j)*wide101)
    else for(const a of [-1,1])for(const b of [-1,1])
      plinth(0x437492,tx+a*3.84*wide101,roof+1.5,tz+b*3.84*wide101,.55,3,.55)
    band(pearl,tx,roof+2.9+j*3,tz,(8-2*j)*wide101+.14,.33,(8-2*j)*wide101+.14)
  }
  band(0x68a6c9,tx,roof+11,tz,1.6,4,1.6)
  band(aqua,tx,tip-4.5,tz,.4,9,.4)
  for(const y of [9.42,10.32,11.22,12.12])band(pearl,tx,roof+y,tz,1.66,.18,1.66)
  band(coral,tx,tip-.33,tz,.82,.66,.82)
  bloom(aqua,tx,(roof+podium)/2,tz+span101/2+.5,28*wide101,roof-podium,1)
  bloom(0xff5c7c,5,tip,-115.5,4.3,4.3,1)
  function paperLantern(x,y,z,s=1){
    lantern(0xffffff,x,y,z,.45*s,.6*s,.45*s)
    for(const side of [-1,1]){
      box(0x602924,x,y+side*.284*s,z,.23*s,.083*s,.23*s)
      bulb(0xffcb6a,x,y+side*.234*s,z,.24*s,.025*s,.24*s)
    }
    box(0xb22224,x,y-.39*s,z,.043*s,.15*s,.043*s)
  }

  // Projecting masonry arches over the old tea shops. The arch profiles
  // terminate above head height so the lane's walkable width is unchanged.
  const arcadeShape=new T.Shape()
  arcadeShape.moveTo(-.5,1);arcadeShape.lineTo(-.5,0)
  for(let i=0;i<3;i++){
    const start=i/3-.5
    arcadeShape.lineTo(start+.013,0)
    arcadeShape.bezierCurveTo(start+.02,.99,start+.313,.99,start+.32,0)
  }
  arcadeShape.lineTo(.5,0);arcadeShape.lineTo(.5,1);arcadeShape.closePath()
  const archTrim=batch(new T.ExtrudeGeometry(arcadeShape,{curveSegments:10,depth:1,bevelEnabled:false}),diffuse)
  
  function facade(b, side, index, base = 0) {
    const { x, z, w, d, h } = b
    const yaw = side * quarter
    const u = sin(yaw), v = cos(yaw)
    const width = side % 2 ? d : w
    const X = x + u * (side % 2 ? w : d) / 2
    const Z = z + v * (side % 2 ? w : d) / 2
    const region = district(x, z)
    const old = region === '大稻埕', modern = region === '信義街區'
    function detail(create, color, a, y, depth, sx, sy, sz) {
      create(color, X + a*v + depth*u, y, Z - a*u + depth*v, sx, sy, sz, yaw)
    }
    const signId = old ? 8 + index % 4 : modern ? 12 + index % 4 : 2 + index % 6
    const color = shopSigns[signId][2]
    const variant=(index+side+Math.floor(h))%4
    if (!base) {
      surface(old?9:modern?10:8,X+.032*u,1.57,Z+.032*v,width-.08,3.14,yaw)
      for(let j=-2;j<=2;j++){
        const px=width*j*.195
        if(!old&&!modern&&((variant===2&&j===1)||(variant===3&&j<0))){
          panel(X+px*v+.048*u,1.36,Z-px*u+.048*v,width*.194,2.72,yaw,1536,1024,512,512)
        }
        if(old&&j%2===0){
          const col=width*j/6
          paperLantern(X+col*v+.74*u,2.41,Z-col*u+.74*v,.93)
          detail(box,0x5a3132,col,2.84,.74,.034,.36,.034)
        }
      }
      if(old){
        detail(archTrim,variant%2?0xa06b50:0xc39a73,0,2.14,.03,width,1.1,.51)
        for(const j of [-1,1]){
          detail(box,0x723426,j*width/6,1.07,.115,.23,2.14,.184)
          detail(box,0xd3ab7c,j*width/6,2.18,.27,.49,.17,.43)
        }
      }
      for(const side of [-1,1]){
        detail(box,old?0x6c3931:0x282f33,side*width*.484,1.56,.108,.21,3.12,.215)
        detail(box,0xbdb6ad,side*.102,1.15,.092,.044,.63,.071)
      }
      detail(box,old?0x492326:0x242b2e,0,.096,.069,width,.19,.14)
      detail(bulb,old?gold:0xb3a688,0,2.86,.076,width-.13,.044,.052)
      detail(box, old?0x462e23:modern?0x363f42:0x363735, 0, 3.28, .48, width, .28, 1.06)
      detail(bulb, old?0xa47a4d:0x8b8c7e, 0, 3.17, 1.02, width, .035, .09)
      const arcade=side===2&&Z===11&&Math.abs(x)<38
      const signWidth=width*(arcade?.54:modern?.41+variant*.045:old?.43+variant*.032:.58+.09*variant)
      const depth=arcade?4.13:1.06,height=arcade?3.83:3.81
      const signH=modern?.81:old?1.07:1.09+variant*.075
      sign(signId,X+depth*u,height,Z+depth*v,signWidth,signH,yaw)
      detail(box,old?0x4c302b:0x242925,0,height,depth-.12,signWidth+.12,signH+.105,.19)
      if(arcade){
        for(const dir of [-1,1])detail(box,0x30364a,dir*2.46,3.61,2.53,.097,.096,3.01)
      }
      if(!old&&!modern&&variant!==2&&!arcade){
        const awning=[0x83432c,0x4f625b,0x794435,0x434848][variant]
        box(awning,X+1.08*u,2.94,Z+1.08*v,width-.13,.055,1.33,yaw,.27)
        detail(box,awning,0,2.68,1.703,width-.13,.24,.049)
        if(variant===0)panel(X+1.73*u,2.68,Z+1.73*v,width-.19,.235,yaw,1408,1722,640,70)
      }
      if (width > 8 && !modern && side % 2) {
        const a = width * .35
        const cy=5.14+variant*.33,length=old?3.18:3.53+variant*.45
        detail(box, 0x282626, a, cy, .9, .2, length+.12, 1.35)
        for(const s of [-1,1])detail(box,0x625d51,a,cy+length*.35*s,.16,.114,.076,.42)
        for (const dir of [-1, 1]) {
          sign(signId, X + (a + dir * .11)*v + .9*u, cy, Z - (a + dir*.11)*u + .9*v, 1.32, length, yaw + dir*quarter, true)
        }
      }
      pool(color, X + 2.8*u, Z + 2.8*v, width, 7, yaw)
    }
    const level=base||4.27
    const floors=Math.max(1,Math.round((h+base-level)/3.1))
    const size=(h+base-level)/floors
    for (let row=0; row<floors; row++) {
      const y=level+(row+.5)*size
      surface((old?2:modern?4:0)+(row+index)%2,X+.03*u,y,Z+.03*v,width-.045,size-.04,yaw)
      if (modern) {
        if((row+index)%5===2){
          detail(box,0x253438,0,y,.064,width-.23,size*.71,.107)
          for(let l=-3;l<=3;l++)detail(box,0x637177,0,y+l*.239,.159,width-.31,.061,.14)
          detail(bulb,variant%2?0x73929e:0xac8155,0,y-1.04,.216,width-.24,.036,.076)
        }
        if((row+variant)%4===0)detail(box,variant%2?0x6e7573:0x232c2f,0,y-size*.48,.143,width,.39,.286)
        if(variant===2&&row%5===1)detail(bulb,0xa29d87,0,y-size*.47,.298,width,.053,.05)
      } else {
        if(old&&(row+variant)%2===0){
          for(const unit of [-1,0,1]){
            const a=width*unit/3
            detail(box,0x552e22,a,y-.83,.27,2.37,.16,.49)
            for(const d of [-1,1])detail(box,0x5a4130,a+d*.99,y,.127,.19,1.74,.16)
            if((unit+variant+row)%2===0){
              detail(box,0x956145,a,y-.63,.34,.98,.28,.26)
              detail(box,0x38533d,a,y-.391,.36,1.2,.26,.31)
            }
          }
        }
        if(!old&&random()<.64){
          const px=width*(random()<.5?-.28:.28)
          detail(box,0x858481,px,y-.63,.27,.97,.57,.47)
          panel(X+px*v+.51*u,y-.63,Z-px*u+.51*v,.954,.554,yaw,1280,1664,128,128)
          detail(box,0x43463f,px,y-.96,.247,.88,.064,.47)
          // Branch and drain elbow meet the service riser at the column.
          const riser=width*Math.sign(px)*.458
          detail(box,0x90897c,(riser+px)/2,y-.91,.126,Math.abs(px-riser),.051,.056)
          detail(box,0x736e63,px,y-.85,.17,.061,.204,.17)
          detail(box,0x4a4844,riser,y-.91,.113,.155,.136,.18)
        }
        const railing=!old&&side%2===0&&(row+variant)%3!==1
        detail(box,old?0xc48d6f:0x858077,0,y-size*.45,.26,width,.14,old?.36:railing?.83:.46)
        if (railing) {
          detail(box,variant%2?0x6d6964:0x4c5452,0,y-size*.45+.22,.65,width,.33,.081)
          detail(box,0x929690,0,y-size*.45+.72,.65,width,.055,.08)
          for(const x of [-.43,0,.43])detail(box,0x666961,width*x,y-size*.45+.51,.65,.054,.46,.08)
          const a=width*((row+index)%2?.286:-.286)
          if((row+index)%3===0){
            // Clothes line in front of the windows. Vary the hanging length
            // and the washed cotton colours while keeping the line level.
            detail(box,0x524c41,a,y+.58,.52,2.47,.027,.027)
            for(const s of [-1,1])detail(box,0x544f44,a+s*1.19,y+.56,.26,.043,.08,.52)
            for(let j=0;j<4;j++){
              const px=a+(j-1.5)*.534
              const tone=[0x8b5040,0xd1bc98,0x57707a,0x40566d,0x748371][(index+row+j)%5]
              const height=.49+.145*((j+row)%4)
              detail(box,tone,px,y+.57-height/2,.535,.391,height,.054)
              detail(box,j%2?tone:0xada393,px,y+.476,.551,j%2?.541:.401,.16,.069)
            }
          }else if(row<3){
            for(let j=-3;j<=3;j++)detail(box,0x474c4b,a+j*.274,y+.05,.35,.028,1.69,.045)
            for(const dy of [-.76,.02,.86])detail(box,0x676962,a,y+dy,.345,1.76,.047,.052)
            detail(box,0x6f7169,a,y+.91,.19,1.83,.079,.396)
          }
        }
      }
    }
    if (modern) {
      const columns=[3,5,7,4][variant]
      for(let j=0;j<columns;j++){
        const x=(j/(columns-1)-.5)*width*.956
        detail(box, [0x333b3f,0x757671,0x414a4c,0x535352][variant], x, h/2+base, .18, variant===3?.56:.17, h, .32)
      }
      if(variant===1)detail(bulb, 0x758d8d, .49*width, h/2+base, .21, .075, h, .12)
    }else if(!old){
      detail(box,0x5d5d56,width*.458,h*.5+base,.069,.083,h,.104)
      detail(box,0x74796f,-width*.458,h*.5+base,.069,.12,h,.104)
    }
  }
  buildings.forEach((b, i) => {
    const { x, z, w, d, h } = b
    const old = district(x, z) === '大稻埕'
    const modern = district(x,z) === '信義街區'
    const color = old ? [0x904a36, 0x874531][i%2] : h > 20 ? 0x212b32 : [0x5c584f, 0x555962, 0x696254][i%3]
    box(color, x, h/2, z, w, h, d)
    const sx = x - 48 * Math.round(x/48)
    const sz = z - 48 * Math.round(z/48)
    const normal=sz<0?1:-1
    frontage(b,old?'brick':modern||h>20?'tower':'residential',(a,y,w2,h2,d2,color,offset)=>{
      box(color,x+normal*a,y,z+normal*(d*.5+offset),w2,h2,d2)
    })
    facade(b, sz < 0 ? 0 : 2, i)
    facade(b, sx < 0 ? 1 : 3, i + 2)
    for (const yaw of [sz < 0 ? PI : 0, sx < 0 ? -quarter : quarter]) {
      const u=sin(yaw),v=cos(yaw)
      const X = x+u*(w/2+.024), Z = z+v*(d/2+.024)
      const width=Math.abs(u)>.5?d:w
      // Side streets mix arcaded shops, glazed lobbies and service bays.
      const bay=(i+Math.round(Math.abs(yaw)*2)+Math.round(w))%5
      surface(bay===0?11:old?9:modern?10:8,X,1.72,Z,width-.08,3.44,yaw)
      if(bay){
        const trim=old?0x763b27:modern?0x263e4e:0x434c46
        box(trim,X+u*.113,3.08,Z+v*.113,width,.43,.24,yaw)
        const id=old?8+i%4:modern?12+i%4:2+i%6
        sign(id,X+u*.245,3.09,Z+v*.245,3.15,.56,yaw)
        for(const d of [-1,1]){
          const a=d*.109
          box(0xc4ad85,X+v*a+.055*u,1.13,Z-u*a+.055*v,.027,.57,.079,yaw)
          const outer=d*width*.47
          box(trim,X+v*outer+.073*u,1.56,Z-u*outer+.073*v,.17,3.12,.154,yaw)
        }
      }
      const n=Math.max(1,Math.round((h-3.44)/3.25)),size=(h-3.44)/n
      for(let j=0;j<n;j++)surface((old?2:modern?4:0)+(i+j)%2,X,3.44+size*(j+.5),Z,width-.08,size-.028,yaw)
      if(!bay)panel(X+u*.028,1.29,Z+v*.028,3.83,2.58,yaw,1536,1024,512,512)
      bulb(old ? gold : 0xabcaff,X,2.75,Z,2.9,.077,.22,yaw)
      pool(old ? gold : 0x7f9cd5,X+u,Z+v,4.5,4.5)
    }
    box(old ? 0x553029 : 0x353936, x, h + .13, z, w + .35, .28, d + .35)
    if (old) {
      for (const s of [-1,1]) box(0x784442, x, h + .8, z + s*d*.25, w + .8, .29, d*.58, 0, s*.25)
      box(0xd59764, x, h + 1.54, z, w + 1, .21, .45)
      const front=z+(sz<0?1:-1)*(d/2+.09)
      for(let j=0;j<3;j++){
        box(0x803d3a,x,h+.21+j*.43,front,w-2.16*j,.49,.38)
        box(0xcb9a6d,x,h+.45+j*.43,front,w-2.16*j+.11,.09,.48)
      }
      disk(0xd0a77e,x,h+1.19,front,1.42,.35,1.42,0,quarter)
      disk(0x844633,x,h+1.19,front,1.13,.4,1.13,0,quarter)
      for(const s of [-1,1])box(0xd09668,x+s*w*.38,h+.87,front,.36,1.33,.42)
    } else if(modern) {
      const accent=[0x96adac,0xa4927a,0x516865][i%3]
      box(0x323a3f,x,h+1,z,w*.8,1.87,d*.78)
      bulb(accent,x,h+.32,z,w+.22,.068,d+.23)
      if(i%3===0){
        box(0x454c4e,x,h+3.12,z,w*.65,2.65,d*.59)
        box(0x2b3439,x,h+4.59,z,w*.69,.31,d*.63)
        for(let j=0;j<4;j++)bulb(0x485d60,x,h+2.38+.47*j,z,w*.67,.21,d*.61)
      }else if(i%3===1){
        box(0x2a363c,x,h+2.32,z,w*.79,.22,d*.88,0,0,.069)
        for(let j=-1;j<=1;j++)box(0x565e61,x+2.75*j,h+2.08,z,.12,.84+j*.38,d*.76)
      }else for(let j=-1;j<=1;j++)box(0x535b61,x+2.75*j,h+2.34,z,2,1.15,d*.43)
      if(h>32){
        disk(0x8b8eab,x+1.5,h+4.3,z,.13,7.6,.13)
        bulb(0xf03a42,x+1.5,h+8.1,z,.24,.31,.24)
      }
    } else {
      disk(0x626584, x + 1, h + 1.29, z, 1.5, 2.3, 1.5)
      for(const y of [.4,1.04,1.58,2.22])disk(0x8b8dab,x+1,h+y,z,1.57,.057,1.57)
      box(0x626584,x-2,h+.36,z-2,.13,.18,.13)
      bulb(0xff5544, x - 2, h + .95, z - 2, .13, 1, .13)
    }
  })

  const glass = batch(unitBox, new T.MeshPhongMaterial({ color:0x7795ab,transparent:true,opacity:.18,depthWrite:false,
    specular:0xdef6ff,shininess:78 }))
  yield
  const tiles=canvas(512,512)
  tiles.fillStyle='#6d6c64';tiles.fillRect(0,0,512,512)
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    tiles.fillStyle=(i+j)%2?'#aea99d':'#b9b4a8'
    tiles.fillRect(i*32,j*32,31,31)
  }
  for(const x of [124,388]){
    const g=tiles.createLinearGradient(x-105,0,x+105,0)
    for(const [stop,alpha] of [[0,0],[.39,.12],[.5,.58],[.61,.12],[1,0]])g.addColorStop(stop,'rgba(219,255,255,'+alpha+')')
    tiles.fillStyle=g;tiles.fillRect(x-105,0,210,512)
  }
  const tileMap=texture(tiles)
  tileMap.anisotropy=anisotropy
  const indoor=batch(quad,weather(new T.MeshPhongMaterial({map:tileMap,specular:0x554c41,shininess:36}),'walls'))
  const showCars=showroom(scene,{box,bulb,glass,panel,surface,indoor,pool})
  for (const { x, z, type, id, name } of shops) {
    yield
    if(type==='garage')continue
    const food = type === 'food', i = food ? 0 : 1
    const color = shopSigns[i][2]
    const h = food ? 10 : 14
    box(0x484846, x, h/2 + 4, z-1, 10, h, 9)
    facade({x, z:z-1, w:10, d:9, h}, 0, i, 4)
    facade({x, z:z-1, w:10, d:9, h}, food ? 3 : 1, i+1, 4)
    surface(11,x,1.95,z-5.53,9.9,3.9,PI)
    for(let j=0;j<4;j++){
      surface(j%2,x,4+(j+.5)*h/4,z-5.53,9.95,h/4-.025,PI)
      surface(j%2,x+(food?5.03:-5.03),4+(j+.5)*h/4,z-1,8.98,h/4-.025,food?quarter:-quarter)
    }
    indoor(food?0xc2c4b9:0x716e64,x,0,z-1,10,9,1,0,-quarter)
    indoor(food?0x959ab2:0x494e65,x,3.97,z-1,10,9,1,0,quarter)
    box(0x1b2542,x,.004,z+3.45,3.72,.008,1.16)
    for(let j=0;j<9;j++)box(0x33435c,x,.011,z+2.98+j*.107,3.42,.004,.033)
    bulb(color,x,.012,z+3.89,3.4,.006,.038)
    interiors[id].forEach(({ x, z, w, h, d }, j) => {
      if (j === 3 || j === 4) glass(0xffffff, x, h/2, z, w, h, d)
      else box(j === 5 ? food?0x54493f:0x30312d : food ? 0x85857a : 0x353a35, x, h/2, z, w, h, d)
    })
    box(food?0xb3a48b:0x5c5b55,x,.794,z+.85,3.6,.055,.63)
    box(0x252635,x,.757,z+1.122,3.52,.051,.073)
    for(const side of [-1,1]){
      box(0x555852,x+side*1.34,.377,z+1.14,.7,.39,.025)
      for(let j=0;j<7;j++)box(0x222625,x+side*1.34,.225+j*.049,z+1.157,.61,.023,.018)
    }
    box(color, x, .63, z+1.135, 3.5, .064, .03)
    box(color, x, .095, z+1.135, 3.5, .035, .03)
    sign(i,x,.362,z+1.14,1.83,.41,0)
    for (let k=0; k<3; k++) {
      const px = x-1.5+k*.22
      if (food) {
        disk([0x8a3f2f,0xa97443,0x2b5643][k],px,.949,z+.86,.15,.24,.15)
        disk(0xcebc92,px,.95,z+.86,.153,.088,.153)
        panel(px,.949,z+.937,.098,.112,0,512+[2,3,1][k]*128,1664,128,128)
        disk(0xa1adb6,px,.836,z+.86,.157,.019,.157)
        disk(pearl,px,1.08,z+.86,.16,.024,.16)
      } else {
        box(0x625b3b,px,.925,z+.86,.195,.18,.26)
        box(0x898057,px,1.01,z+.86,.197,.036,.267)
        box(0xe2ca87,px,.933,z+.993,.127,.066,.013)
      }
    }
    box(0x162238,x+.7,.873,z+.955,.315,.13,.15)
    box(0x1c2439,x+.7,1.019,z+.955,.49,.255,.125,0,-.15)
    bulb(0x19322e,x+.7,1.02,z+1.023,.421,.179,.011,0,-.15)
    for(let j=0;j<3;j++)bulb(0xb4c99b,x+.625+j*.015,.966+j*.048,z+1.038-j*.007,.172+j*.03,.016,.006,0,-.15)
    bulb(gold,x+.822,.992,z+1.039,.067,.059,.013)
    box(0x1b2436, x+.48, .845, z+.69, .43,.05,.22)
    for (let j=0; j<3; j++) bulb(0x8fb7b8,x+.48,.874,z+.632+j*.058,.34,.008,.029)
    surface(14+i,x,1.97,z-5.172,5.85,1.65)
    box(0x172841,x,1.97,z-5.2,6,1.77,.026)
    surface(12+i,x,.665,z-5.161,5.91,.86)
    box(0x182139,x,2.94,z-5.04,9.3,.143,.4)
    bulb(color,x,2.856,z-4.983,8.95,.036,.199)
    for(const dx of [-3.6,0,3.6])for(const dz of [-2.7,.86]){
      box(0x344862,x+dx,3.91,z+dz,1.83,.099,.66)
      bulb(0xeaffff,x+dx,3.855,z+dz,1.67,.035,.48)
    }
    for (const y of [.29,3.37]) box(color,x,y,z-5.16,9.5,.055,.04)
    for (const side of [-1,1]) {
      const poster = 2*i+(side>0 ? 1 : 0)
      panel(x+side*3.86,1.87,z+3.53,.95,1.27,0,384*poster,1024,384,512)
      panel(x+side*3.77,1.97,z-5.16,1.23,1.64,0,384*poster,1024,384,512)
      box(0x283331, x+side*2, 1.6, z+3.44, .115, 3.2, .17)
      box(0x343d3a, x+side*3.5, .267, z+3.48, 3, .534, .042)
      box(0x45514e, x+side*4.84, 1.5, z+3.52, .32, 3, .09)
      box(color,x+side*4.84,1.57,z+3.58,.045,2.59,.025)
      bulb(food ? gold : pearl,x+side*3.5,1.008,z+3.513,3,.038,.029)
      for (const y of [.71,1.74]) box(pearl, x+side*2, y, z+3.54,.086,.1,.052)
      for (const y of [.19, 1.12, 2.75]) bulb(y < 2 ? color : pearl, x+side*3.5, y, z+3.51, 3, .085, .03)
      bulb(pearl, x+side*2.2, 3.87, z-1, .44, .14, 7)
      pool(color, x+side*2.3, z+3.15, 4, 5)
      surface(12+i,x+side*3.885,1.196,z-1.5,5.99,1.633,-side*quarter)
      box(0x1d2437,x+side*3.93,2.055,z-1.5,.285,.116,6.2)
      bulb(color,x+side*3.81,2.026,z-1.5,.082,.038,6.09)
      for(const dz of [-4.52,-2.52,-.52,1.48])box(0x283346,x+side*3.83,1.177,z+dz,.11,1.73,.067)
      surface(11,x+side*4.685,2.94,z-1,8.26,1.88,-side*quarter)
      box(0x1e2236,x+side*4.432,2.22,z-1.51,.56,.19,6.48)
      bulb(food?0xd7ebff:gold,x+side*4.12,2.17,z-1.51,.061,.037,6.29)
      pool(food?aqua:gold,x+side*3.56,z-1.49,2.53,6.38)
      surface(11,x+side*5.011,2.4,z-1,8.94,3.17,side*quarter)
      box(0x45514e,x+side*5.015,.76,z-1,.03,1.52,9)
      for(let j=0;j<8;j++)box(0x303a37,x+side*5.036,.76,z-4.5+j,.016,1.43,.017)
      box(color,x+side*5.039,1.46,z-1,.028,.073,9)
      box(food ? gold : pearl,x+side*5.039,.25,z-1,.028,.044,9)
      for (const dz of [-4.62,2.67]) {
        panel(x+side*5.04,1.98,z+dz,.95,1.27,side*quarter,384*poster,1024,384,512)
      }
      if (food) {
        for(let row=0;row<4;row++){
          const y=.387+row*.538
          box(0xd0c8bd,x+side*3.979,y,z-1.5,.355,.047,6)
          if(row===3)break
          for(let j=0;j<12;j++){
            const sku=(row*29+j*13+(side+1)*17+(id==='wharf'?37:0))%43
            const pz=z-4.25+j*.5+.033*sin(sku)
            const flavor=(row*2+Math.floor(j/2)+(side===1?1:0)+(id==='wharf'?3:0))%6
            const label=[0x405c80,0x205642,0x853229,0x634331,0xb99653,0xb56926][flavor]
            const height=[.335,.29,.27,.24,.312,.269][flavor]*(.82+.205*(sku%6)/5)
            const width=row===2?.186:.23
            if(sku%3===1){
              disk(label,x+side*3.874,y+.027+height/2,pz,.184,height,.184)
              disk(pearl,x+side*3.874,y+.042+height,pz,.18,.018,.18)
            }else{
              box(label,x+side*3.874,y+.027+height/2,pz,.184,height,width)
              if(sku%4===2)box(0xf5e7c2,x+side*3.874,y+.052+height,pz,.091,.05,width-.01)
            }
            if(sku%4===0)disk(label,x+side*3.911,y+.127,pz+.18,.124,.2,.124)
            panel(x+side*3.777,y+.027+height/2,pz,width,height,-side*quarter,512+flavor*128,1664,128,128)
            if(row||flavor%2)box(pearl,x+side*3.862,y+.047+height,pz,.08,.045,.091)
            if(j%2===1)box(0xeed990,x+side*3.797,y,pz-.2,.017,.053,.152)
          }
        }
      } else {
        for (let k=0; k<3; k++) {
          for (let j=0; j<3; j++) {
            const y=.742+k*.529,pz=z-3.44+j*1.95
            if((j+k+(side===1?1:0))%3===0){
              for(let i=-1;i<=1;i++){
                box(0x616741,x+side*3.81,y,pz+.41*i,.135,.27,.34)
                box(0xa7a17a,x+side*3.81,y+.098,pz+.41*i,.146,.041,.35)
                box(0xe6ca82,x+side*3.73,y,pz+.41*i,.012,.077,.19)
              }
              continue
            }
            box(0x11172c,x+side*3.819,y,pz,.12,.154,.736)
            box(0x67433c,x+side*3.816,y-.124,pz-.18,.11,.218,.133,0,.31)
            box(0x1d2838,x+side*3.815,y-.125,pz+.119,.092,.201,.092,0,-.13)
            box(0x334355,x+side*3.818,y+.015,pz+.499,.068,.058,.318)
            box(0x9c6239,x+side*3.815,y-.02,pz-.46,.124,.143,.241)
            bulb(color,x+side*3.742,y+.027,pz+.172,.021,.029,.312)
          }
        }
      }
    }
    box(0x293633, x, 3.52, z+3.81, 10.1, 1.29, 1)
    bulb(pearl, x, 2.85, z+3.95, 9.7, .055, .36)
    // The two district fascias use the streamed district lettering atlas.
    if(!name)sign(i, x, 3.52, z+4.33, 10, 1.24, 0)
    const bladeX = x + (food ? -4.6 : 4.6)
    box(0x162436, bladeX, 4.82, z+4.57, 1.08, 4.44, .36)
    sign(i, bladeX, 4.82, z+4.76, 1.07, 4.4, 0, true)
    sign(i, x+(food ? -5.02 : 5.02), 2.4, z-.08, 5.8, 1.45, food ? -quarter : quarter)
    pool(color, x, z + 5.6, 11, 6.5)
    pool(color,bladeX,z+6.32,5.1,5.2)
    pool(food ? coral : gold,x-6.1,z+2.83,4.8,4.1)
    bloom(color,x,3.45,z+4.48,13.4,3.11,1)
  }

  // Each signal keeps its original slot in the static visibility cell.
  yield
  const signals = [], displays=[]
  const fixtures=new Map(signalPosts.map(p=>[p.x+','+p.z,{...p,parts:[]}]))
  for (const x of roads) for (const z of roads) {
    junction(0xffffff,x,-.009,z,13,13,1,0,-quarter)
    for (const side of [1,-1]) {
      const {px,pz,qz}=signalLocation(x,z,side)
      const a=fixture=fixtures.get(px+','+pz)
      a.start=positions.length
      // Leave the waterfront ramp entries open.
      disk(0x646760, px, 2.52, pz, .13, 5.04, .13)
      box(0x636765, px-1.65*side, 4.94, pz, 3.3, .1, .1)
      box(0x545953, px-.39*side, 4.68, pz, .96, .056, .073,0,0,-side*.59)
      const area=district(px,pz),address=['西門街區','大稻埕','信義街區','河濱公路'].indexOf(area)
      const offset=px-1.48*side
      box(0x505951,offset,4.57,pz,1.79,.609,.084)
      for(const dir of [-1,1])panel(offset,4.57,pz+dir*.046,1.75,.581,dir>0?0:PI,1408+address*160,1664,160,58)
      box(0x191c2a, px-3.2*side, 4.85, pz, 1.12, .43, .37)
      box(0x3a4140,px-3.2*side,4.935,pz-side*.191,.84,.063,.032)
      const b=fixture=fixtures.get(px+','+qz)
      disk(0x646760,px,2.52,qz,.13,5.04,.13)
      box(0x636765,px,4.94,qz+1.65*side,.1,.1,3.3)
      box(0x191c2a,px,4.85,qz+3.2*side,.37,.43,1.12)
      fixture=a
      box(0x191c2a,px,2.6,pz,.4,.58,.4)
      signalDisplay(displays,panel,box,uvs,x,z,px,pz,side)
      // One red/amber/green head per incoming lane, plus a pedestrian
      // indicator at eye level for the all-red interval.
      a.end=positions.length
      fixture=null
      signals.push({x,z,side,px,pz,qz,a,b})
    }
    if (z < 96) asphalt(0xffffff, x, -.009, z+24, 13, 35, 1, 0, -quarter)
    if (x < 96) asphalt(0xffffff, x+24, -.009, z, 13, 35, 1, quarter, -quarter)
  }
  const lamps = new T.InstancedMesh(new T.SphereGeometry(.5, 6, 5), lit, signals.length*3+statusLamps.length)
  lamps.name='crossing-lights'
  scene.add(freezeTransform(lamps))
  for (const {x,y,z} of benches) {
    for (const side of [-1,1]) {
      box(0x1c2334,x+side*.77,.182,z,.105,.364,.54)
      box(0x1c2334,x+side*.77,.59,z-.29,.105,.47,.06)
    }
    for (let j=0; j<4; j++) box(0xb16b47,x,y-.039,z-.24+j*.16,2,.078,.14)
    for (let j=0; j<2; j++) box(0xc88659,x,y+.174+j*.17,z-.28,2,.142,.065)
  }
  yield
  const crate=canvas(256,256)
  for(let j=0;j<8;j++){
    crate.fillStyle=['#946042','#9e6e4a','#8c5734'][j%3]
    crate.fillRect(j*32,0,32,256)
    crate.fillStyle='#412330';crate.fillRect(j*32,0,2,256)
  }
  for(let j=0;j<460;j++){
    crate.fillStyle=j%2?'#401c2922':'#ffc68033'
    crate.fillRect(random()*256,random()*256,1+random()*2,random()*95)
  }
  crate.lineWidth=4;crate.fillStyle=crate.strokeStyle='#542f27'
  crate.beginPath();crate.arc(95,78,37,0,2*PI);crate.stroke()
  crate.font='bold 48px "Microsoft JhengHei", sans-serif'
  crate.fillText('茶',71,95)
  const crateMap=texture(crate)
  const packing=batch(unitBox,weather(new T.MeshLambertMaterial({map:crateMap}),'walls'))
  for(const b of warehouse.shell)box(0x985142,b.x,b.base+b.h/2,b.z,b.w,b.h,b.d)
  for (const b of warehouse.crates) {
    packing(0xffffff,b.x,b.h/2,b.z,b.w,b.h,b.d)
    for(const i of [-1,1])box(0x68422d,b.x,b.h/2+i*(b.h/2-.068),b.z,2.023,.112,2.023)
    for (const s of [-1,1]) {
      box(0x66442c,b.x+s*.68,b.h/2,b.z,.09,b.h+.01,2.03)
      box(0x66442c,b.x,b.h/2,b.z+s*.68,2.03,b.h+.01,.09)
      box(0x865734,b.x+s*1.018,b.h/2,b.z,.052,.105,Math.hypot(1.86,b.h*.87),0,s*Math.atan2(b.h*.87,1.86))
      box(0x84523a,b.x,b.h/2,b.z+s*1.018,Math.hypot(1.86,b.h*.87),.094,.054,0,0,s*Math.atan2(b.h*.87,1.86))
    }
  }
  for (const side of [-1,1]) {
    const {x,z} = warehouse
    box(0x47322d,x,5.18,z+side*2.65,11.6,.28,5.9,0,side*.27)
    surface(3,x,2.13,z+side*5.523,10.98,4.22,side>0?0:PI)
    surface(9,x,1.4,z+side*5.185,10.93,2.77,side>0?PI:0)
    for(let j=-2;j<=2;j++){
      box(0x4a2426,x+j*2.3,3.83,z+side*2.62,.15,.2,5.24)
      box(0x60332a,x+j*2.3,3.34,z+side*4.38,.15,.21,1.95,0,side*.56)
    }
    for(let j=0;j<5;j++){
      box(0x633223,x,3.92,z+side*(.46+j*.83),10.48,.085,.13)
      box(0x663b27,x+j*2.1-4.2,2.65,z+side*5.06,.119,2.86,.16)
    }
    for(let j=0;j<6;j++)box(0x5d3223,x,2.84+j*.135,z+side*5.044,10.42,.08,.068)
    box(0x513024,x,3.46,z+side*4.42,10.93,.16,.18)
    for(const dz of [-3.45,3.45])surface(3,x+side*5.181,2.05,z+dz,3.301,4.1,side>0?-quarter:quarter)
    pool(0xffbf83,x+3.1*side,z,6.7,5.85)
    paperLantern(x+side*2.3,3.23,z,.91)
    box(0x302327,x+side*2.3,3.61,z,.041,.36,.041)
    bulb(gold,x+side*3.3,4.13,z,.21,.08,7.8)
    sign(16,x+side*5.59,4.13,z,6.8,1.36,side*quarter)
    box(0x4d2b26,x+side*5.52,4.13,z,.12,1.44,6.9)
    for (const s of [-1,1]) {
      paperLantern(x+side*5.67,3.03,z+s*2.42,1.25)
      box(0x3f2b25,x+side*5.67,3.47,z+s*2.42,.03,.25,.03)
      pool(gold,x+side*5.67,z+s*2.42,4.2,4.2)
    }
  }
  // Roadside bus stops, striped parking stalls, an open-air market and colonnades.
  streetFurniture({box,bulb,pool,sign,panel,disk})
  for (let x = 60; x <= 68; x+=4) box(0xb0b0cc,x,-.015,-33,.08,.04,5.5)
  box(0xa8afc9, 64, -.015, -35.75, 8, .04, .08)
  yield
  for (const {canopy, pillars} of arcades) {
    const {x, z, w, d, h, base} = canopy
    box(0x343331,x,base+h/2,z,w,h,d)
    bulb(0x9a835d,x,base,z-1.95,w,.045,.14)
    const old=x<0
    box(old?0x80452c:0x424e4b,x,base+.14,z-2.09,w,.37,.22)
    for(const dy of [.012,.274])box(0x756e63,x,base+dy,z-2.2,w,.025,.052)
    for(let j=-5;j<=5;j++){
      const px=x+j*2.45
      box(0x282b28,px,base-.044,z,.142,.091,d)
      box(0x393c36,px,base+.14,z-2.20,.033,.24,.046)
      bulb(old?0xf7ba73:0xe1f7ff,px+.2,base-.035,z,.083,.033,2.71)
      if(j%2===0){
        pool(old?gold:0x98ddfc,px+.27,z,4.9,4.2)
        box(0x3c2d38,px,base-.31,z-1.97,.031,.67,.031)
        paperLantern(px,base-.66,z-1.97,.79)
      }
    }
    for (const p of pillars) {
      box(old?0x844331:0x79766d,p.x,p.h/2,p.z,p.w,p.h,p.d)
      box(0x42323a,p.x,.174,p.z,.4,.349,.4)
      box(old?0xb07452:0x687590,p.x,base-.12,p.z,.61,.21,.42)
      for(const s of [-1,1])box(old?0x8e583d:0x424b62,p.x+s*.42,base-.32,p.z,.84,.1,.15,0,0,s*.65)
      box(old?0x996342:0x444b44,p.x,1.54,p.z-.17,.032,2.11,.027)
      for(const y of [.47,2.28])box(0x625a47,p.x,y,p.z,.349,.053,.36)
    }
    for (let i = 0; i < 3; i++) {
      const z = 14 + i * 8
      box(0x27213e,x,4.35,z,4.8,.06,.06)
      for (let j=-2; j<=2; j++) {
        paperLantern(x+j*.78,3.96,z,1.15)
        bloom(0xff441f,x+j*.78,3.97,z+.27,1.6,1.6,1)
      }
    }
    sign(old?16:2,x,5.35,11,5.2,1.25,PI)
    box(0x8e4142,x,5.33,11.15,5.5,1.44,.25)
    for (const col of [-2.5,2.5]) box(0x8e4142,x+col,2.62,11.15,.25,5.3,.25)
    for(const side of [-1,1]){
      box(old?0x564135:0x7c2836,x,6.32,11.18,6.84,.16,1.33,0,side*.31)
      box(0xd39959,x+side*3.62,6.33,11.18,1.12,.14,1.66,0,0,side*.44)
      bulb(gold,x+side*3.65,6.25,10.31,1.12,.049,.052,0,0,side*.44)
    }
  }

  // Skywalk across the Xinyi boulevard.
  sign(17,62.5,8.46,-29.47,9.8,1.74,0)
  sign(20,70.74,2.32,-32.85,4.4,.92,-quarter)
  for (let i=0; i<4; i++) {
    const size = 5.2+i*.87
    for (const side of [-1,1]) {
      bulb(i%2 ? 0x317b9c : 0x495a82,65+side*size/2,-.005,-21,.06,.01,size)
      bulb(i%2 ? 0x317b9c : 0x495a82,65,-.005,-21+side*size/2,size,.01,.06)
    }
  }
  box(0x18213a,skywalk.x,7,-31,skywalk.w,.52,3)
  box(0x263656,skywalk.x,9.78,-31,skywalk.w,.32,3.4)
  for (const z of [-32.35,-29.65]) {
    glass(0xbbe6ff,skywalk.x,8.42,z,skywalk.w,2.45,.12)
    bulb(0x8f9a94,skywalk.x,6.95,z,skywalk.w,.057,.42)
    box(0x6f7979,skywalk.x,8.06,z,skywalk.w,.087,.316)
    for (let x=37; x<=71; x+=2) box(0x35536f,x,8.42,z,.1,2.53,.19)
    for(let i=0;i<11;i++){
      box(0x7d96aa,38.49+i*3.1,8.41,z,3.912,.123,.14,0,0,i%2?.65:-.65)
      bulb(0xd9fbff,38.49+i*3.1,9.49,z,2.54,.063,.25)
    }
  }
  for(const x of [38,47,57,67])pool(0x6bd2ff,x,-31,9.6,8.6)

  for (const {x,z,w,d,h} of piers) {
    box(0x6a665f,x,h/2,z,w,h,d)
    box(0x484943,x,4.62,z,8,.62,d+.1)
    box(0xcf9d49,x,1.15,z,w+.04,.13,d+.05)
    for(let y=.39;y<4.12;y+=.83)box(0x51524b,x,y,z,w+.024,.042,d+.024)
    for(const side of [-1,1]){
      box(0x595952,x+side*1.94,3.65,z,2.7,.56,d,0,0,side*.68)
      for(const y of [.49,.77,1.01])box(0x2b293f,x+side*1.271,y,z,.062,.12,d+.03)
    }
  }
  for (const side of [-1,0,1]) {
    const z = 75*side
    const y = bridgeHeight(z)
    const pitch = Math.atan(side*.2)
    const length = side ? Math.hypot(28,5.6) : 122
    box(0x272a41,flyoverX,y-.32,z,11.4,.64,length,0,pitch)
    const sections=side?1:4
    for(let j=0;j<sections;j++){
      const center=z+(j-(sections-1)/2)*length/sections
      deck(0xffffff,flyoverX,y+.011,center,11.4,length/sections,1,0,pitch-quarter)
    }
    for (const a of [-1,1]) {
      box(0x696965,flyoverX+a*5.58,y+.31,z,.33,1.04,length,0,pitch)
      box(0x9a9a8d,flyoverX+a*5.58,y+.88,z,.34,.08,length,0,pitch)
      box(0xfdb855,flyoverX+a*.16,y+.019,z,.09,.02,length,0,pitch)
      box(0xd7ddf3,flyoverX+a*5.09,y+.017,z,.125,.024,length,0,pitch)
      box(0x33324a,flyoverX+a*3.43,y-.67,z,.46,.29,length,0,pitch)
      if(!side)for(let j=-55;j<=55;j+=5)bulb(gold,flyoverX+a*5.39,y+.58,j,.058,.114,.288)
    }
  }
  for (const z of [-48,0,48]) {
    sign(18,flyoverX+5.76,5.66,z,6.2,1.15,quarter)
    sign(18,flyoverX-5.76,5.66,z,6.2,1.15,-quarter)
  }
  for (let z=-84; z<92; z+=14) {
    const y = bridgeHeight(z)
    disk(0x555571,flyoverX-5.58,y+2.55,z,.11,5.1,.11)
    bulb(gold,flyoverX-5.58,y+5.1,z,1.35,.1,.35)
    bloom(gold,flyoverX-5.58,y+5.1,z,4,4,1)
    const treeRow=riversideTrees.get(z)
    for (const {x,z} of treeRow) {
      disk(0x442b36,x,1.4,z,.38,2.8,.38)
      const height=3.55+random()*1.35
      for(let k=0;k<4;k++){
        const a=k*1.55+random()*.31
        disk(0x563338,x+sin(a)*.44,2.44,z+cos(a)*.44,.11,1.86,.123,a,.65)
        leaf(k%2?0x92b0b9:0xb0d9c4,x+sin(a)*.78,height-.56+random()*.48,z+cos(a)*.78,
          3.3+random()*.88,3.89,1,a+.46,.15)
        leaf(0xcbdfbb,x,height+.61,z,3.96,3.05,1,a+.21,.52)
      }
    }
  }
  yield
  cityEdges(box,bulb)
  beacons({box,bulb,bloom})
  yield
  buildRoads({asphalt,junction,pavement,box,bulb,pool})
  yield
  buildAirfield(scene,{box,bulb,disk,pool,bloom,surface,anisotropy,noise:waterNoise,random,weather})
  // A tied arch on the opposite bank, beyond the walkable boundary.
  const archCurve=new T.CatmullRomCurve3(Array.from({length:17},(_,i)=>
    new T.Vector3(98*i/16,10*sin(i*PI/16),0)))
  const arch=batch(new T.TubeGeometry(archCurve,40,.29,8,false),diffuse)
  const archLight=batch(new T.TubeGeometry(archCurve,40,.068,6,false),lit)
  box(0x3d4346,-157,12.68,-22,101.5,.96,6.3)
  box(0x4b4b42,-206.1,-.345,13,2.25,1.33,696)
  box(0x929287,-205.76,.352,13,1.77,.13,696)
  for(let z=-332;z<=360;z+=9){
    box(0x2e3534,-205.05,.22,z,.25,1.87,.32)
    bulb(0xcfaf79,-204.94,1.18,z,.28,.113,.33)
  }
  for(const s of [-1,1]){
    const z=-22+3*s
    arch(0xc54735,-206,13.2,z,1,1,1)
    archLight(0xe59069,-206,13.49,z,1,1,1)
    box(0x8a3e33,-157,13.37,z,101.6,.4,.25)
    box(0x65645b,-157,13.93,z,101.6,.089,.096)
    bulb(0xd8a469,-157,13.53,z,101.6,.048,.32)
    const px=-157+48.714*s
    box(0x5b5951,px,5.74,-22,3.83,13.46,6.28)
    box(0x747065,px,12.02,-22,4.31,.51,6.65)
    for(const y of [.11,.88,1.65,2.42])box(0x42413e,px,y,-22,3.88,.055,6.34)
    for(let i=0;i<=34;i++){
      box(0x806c5d,-207+i*2.94,13.726,z,.056,.42,.09)
      if(i%2===0)box(0x282d2c,-207+i*2.94,12.59,z,.13,.73,.49)
    }
    for(let i=1;i<16;i++){
      const x=-206+98*i/16,h=10*sin(i*PI/16)
      box(0xbb5760,x,13.2+h/2,z,.109,h,.109)
      if(s>0&&i%2)box(0xc85042,x,13.2+h,-22,.239,.24,6.1)
      bulb(gold,x,13.73,z,.288,.18,.35)
      bloom(0xff843b,x,13.72,z+s*.13,1.97,1.93,1,s>0?0:PI)
    }
  }
  yield
  const animateHarbor=harborLife(scene)
  const water=riverside(bank,waterNoise,random)
  scene.add(water)
  const belowSurface=diveLighting(scene,sky,water,waterNoise)
  
  const signsGeo = new T.BufferGeometry()
  signsGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  signsGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  yield
  const labels = yield* signAtlas()
  labels.anisotropy = anisotropy
  const clearText=[]
  for(const {i,x,y,z,w,h,yaw,vertical}of storefronts){
    const paint=labels.image.paintShop
    recordSign(clearText,x,y,z,w,h,yaw,{
      key:'shop'+i+':'+vertical,w:vertical?128:512,h:vertical?512:128,inset:2,
      paint:ctx=>paint(ctx,i,vertical)
    })
  }
  const lettering=new T.Mesh(signsGeo,new T.MeshBasicMaterial({map:labels}))
  lettering.name='city-labels'
  lettering.userData.displays=displays
  signsGeo.attributes.uv.setUsage(T.DynamicDrawUsage)
  scene.add(freezeTransform(lettering))
  yield
  near101.push(architecture.finish(scene,anisotropy,weather))
  yield
  const reflections=rainReflections(reflectionPos,reflectionUV,labels,waterNoise)
  reflections.material.uniforms.rainfall=weather.rain
  reflections.material.uniforms.skyLight=weather.ambient
  reflections.material.uniforms.clock=water.material.uniforms.clock
  weather.clock=water.material.uniforms.clock
  const splash=roadSpray(scene)
  scene.add(freezeTransform(reflections))
  const color = new T.Color()
  const select=[]
  let crateWalls
  for (const {geometry, material, entries} of batches) {
    yield
    const instances = new T.InstancedMesh(geometry, material, entries.length)
    const movable=new Map()
    entries.forEach(([mat, tint, post], i) => {
      if(post){
        const slot={instances,i,mat}
        post.parts.push(slot)
        movable.set(i,slot)
      }
      instances.setMatrixAt(i, mat)
      instances.setColorAt(i, color.setHex(tint))
    })
    if(material===glass101||material===light101)near101.push(instances)
    if(material.map===crateMap)crateWalls=instances
    scene.add(freezeTransform(instances))
    // Smaller batches of detailed lanterns, arcade trim and bridge trusses
    // also benefit from the cell pass. Keep the full matrices for rear view.
    const faces=(geometry.index?.count??geometry.attributes.position.count)/3
    if((entries.length>170||faces*entries.length>=900)&&(geometry!==quad||material.transparent))
      select.push(visibility(instances,movable))
  }
  yield
  const updateWeather=climate(scene,{sky,water,weather,key,rim,ambient,random})
  const clip=new T.Matrix4(),frustum=new T.Frustum()
  let index=0
  function light(x,y,z,w,h,d,tint){
    dummy.position.set(x,y,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(0,0,0)
    dummy.updateMatrix()
    lamps.setMatrixAt(index,dummy.matrix)
    lamps.setColorAt(index++,color.setHex(tint))
  }
  const tints={green:0x46ffa8,yellow:0xffbd36,red:0xff4332}
  const shifts={green:.33,yellow:0,red:-.33}
  const hinge=new T.Matrix4(),originShift=new T.Matrix4(),transformed=new T.Matrix4()
  const axis=new T.Vector3(),vertex=new T.Vector3()
  let last=-1,until=0,fallen=false
  function tipSignals(changes){
    if(!fallen&&!changes?.size)return
    fallen=false
    const attr=signsGeo.attributes.position
    for(const p of fixtures.values()){
      const snap=changes?.get(p.id)
      const tilt=snap?.tilt??0,yaw=snap?.fallYaw??0
      if(snap)fallen=true
      if(tilt===(p.tilt??0)&&yaw===(p.yaw??0))continue
      if(!tilt||!p.tilt)until=0
      p.tilt=tilt;p.yaw=yaw
      // Roll the crossarm parallel to the pavement during the fall.
      const roll=Math.atan2(Math.sin(2*(yaw+(p.start==null?Math.PI/2:0))),Math.cos(2*(yaw+(p.start==null?Math.PI/2:0))))/2
      hinge.makeRotationAxis(axis.set(Math.cos(yaw),0,-Math.sin(yaw)),tilt)
        .multiply(originShift.makeRotationY(roll*sin(tilt)))
        .setPosition(p.x,.28*sin(tilt),p.z)
        .multiply(originShift.makeTranslation(-p.x,0,-p.z))
      for(const {instances,i,mat,cell,slot} of p.parts){
        transformed.multiplyMatrices(hinge,mat)
        if(cell){
          transformed.toArray(cell.matrices,slot*16)
          if(tilt)cell.extent.expandByPoint(vertex.setFromMatrixPosition(transformed)).expandByPoint(axis.set(p.x,0,p.z))
          cell.changed=true
        }else{
          instances.setMatrixAt(i,transformed)
          instances.instanceMatrix.needsUpdate=true
        }
      }
      if(p.start==null)continue
      for(let j=p.start;j<p.end;j+=3){
        vertex.fromArray(positions,j).applyMatrix4(hinge)
        attr.setXYZ(j/3,vertex.x,vertex.y,vertex.z)
      }
      attr.addUpdateRange(p.start,p.end-p.start)
      attr.needsUpdate=true
    }
  }
  function animateCity(time,camera,state,seconds=time,rear,sharedFrustum,detail=0){
    typeDetail.start(camera);typeDetail.scan(camera,clearText);typeDetail.finish()
    animateHarbor(seconds,camera.position,state)
    animatePoles(time,state)
    tipSignals(state?.poles)
    showCars(camera,state)
    // Keep the light count stable so switching presets never invalidates
    // the program cache. The sign itself always stays readable.
    if(detail<2)shopLighting(camera,seconds)
    else inside.intensity=outside.intensity=0
    shadows.visible=detail<3
    weather.detail.value=detail
    sky.position.copy(camera.position)
    water.material.uniforms.clock.value=time
    updateWeather(time,camera,cityTime(seconds),detail,state,seconds)
    const night=1-weather.ambient.value
    const dist101=Math.hypot(camera.position.x-taipei101.x,camera.position.z-taipei101.z,
      Math.max(0,camera.position.y-tip))
    // Hysteresis keeps small movements and zoom from swapping the two meshes.
    const far101=dist101>(distant.mesh.visible?205:223)
    if(far101!==distant.mesh.visible){
      distant.mesh.visible=far101
      for(const obj of near101)obj.visible=!far101
    }
    distant.night.value=night
    glass101.color.setScalar(.94-.49*night)
    light101.color.setScalar(.46+1.32*night)
    // A camera-facing halo, pinned to the same bearing even at the map edge.
    const span=beacon.position.set(tx,tip,tz).sub(camera.position).length()
    const scale=Math.min(1,(camera.far-5)/Math.max(span,1))
    beacon.position.multiplyScalar(scale).add(camera.position)
    beacon.scale.setScalar(scale*Math.max(9,span*.024))
    beacon.material.opacity=night*(.84+.16*Math.cos(time*3))
    reflections.visible=detail<2
    belowSurface(camera,state,seconds)
    splash(time,camera.position,state,detail>=2?0:weather.rain.value,sheltered)
    lettering.material.color.setScalar(1.05-.32*weather.ambient.value+.04*weather.rain.value)
    if(!sharedFrustum){
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    }
    for(const cull of select)cull(sharedFrustum??frustum,camera.position,rear)
    if(seconds>=last&&seconds<until)return
    last=seconds
    until=updateDisplays(displays,signsGeo.attributes.uv,seconds,(Math.floor(seconds/30)+1)*30)
    index=0
    for(const {x,z,px,pz,qz,side,a,b} of signals){
      const phase=signalAt(seconds,x,z)
      const green=phase.x==='green'||phase.z==='green'
      until=Math.min(until,seconds+phase.remaining-(green?1.6:0))
      if(!a.tilt)light(px-3.2*side+side*shifts[phase.z],4.85,pz+side*.22,.31,.31,.2,tints[phase.z])
      if(!b.tilt)light(px+side*.22,4.85,qz+3.2*side-side*shifts[phase.x],.2,.31,.31,tints[phase.x])
      if(!a.tilt)light(px,phase.walk?2.49:2.71,pz,.51,.195,.51,phase.walk?tints.green:tints.red)
    }
    shopLights(seconds,light)
    lamps.count=index
    lamps.instanceMatrix.needsUpdate = lamps.instanceColor.needsUpdate = true
  }
  animateCity.prepare=belowSurface.prepare
  animateCity.exhibits=showCars.prepare
  animateCity.crateWalls=crateWalls
  return animateCity
}
