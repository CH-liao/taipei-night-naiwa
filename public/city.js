import * as T from 'three'
import { roads, district, buildings, shops, interiors, flyoverX, bridgeHeight, piers, arcades, skywalk, benches, warehouse } from './map.js'
import { frontages } from './frontages.js'
import { nightSky, streetShade, wetNoise, rainReflections, riverside } from './atmosphere.js'

const { PI, sin, cos } = Math
const quarter = PI / 2
const coral = 0xff4473, aqua = 0x24f7ef, gold = 0xffad56, pearl = 0xfff5db
const shopSigns = [
  ['蛙 好 便 利 店', 'WA!   24H   MART', aqua], ['夜 線 軍 需', 'NIGHT   SUPPLY', 0xff7649],
  ['西 門 夜 市', 'XIMEN   MARKET', coral], ['長 樂 戲 院', 'CHANG LE    CINEMA', 0xab7dff],
  ['福 星 牛 肉 麵', 'FU XING    NOODLES', gold], ['茶 山', 'MOUNTAIN   TEA', aqua],
  ['霓 虹 旅 店', 'NEON   INN', 0xff6bad], ['街 角 唱 片', 'CORNER    RECORDS', 0x7dbbff],
  ['永 樂 布 行', 'YONG LE    FABRICS', 0xff9966], ['南 北 乾 貨', 'DADAOCHENG', gold],
  ['迪 化 茶 莊', 'DIHUA    TEA', 0xffb258], ['萬 華 樂 器', 'MUSIC   HOUSE', 0xff7d48],
  ['信 義 百 貨', 'XINYI    CENTRAL', 0x95e6ff], ['銀 河 大 廈', 'GALAXY    TOWER', 0xd4adff],
  ['光 點 影 城', 'CINEMA    88', 0x6ad7ff], ['都 市 捷 運', 'METRO', 0x3effc4],
  ['迪 化 茶 貨 棧', 'DADAOCHENG    WHARF', gold], ['信 義 廣 場', 'XINYI    PLAZA', aqua],
  ['河 濱 公 路', 'RIVERSIDE    EXPRESS', 0x66dcff], ['公 車 站', 'CITY    BUS', 0x58eeab],
  ['P   停 車 場', 'PARKING', 0x69bfff]
]
const signY = i => Math.floor(i/4)*128 + (i>=16 ? 1024 : 0)
function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')
}
function texture(ctx) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Storefronts, hanging signs, shop decals and rolling shutters share a single atlas.
function signAtlas() {
  const c = canvas(2048, 1792)
  const font = ' "Microsoft JhengHei", "Noto Sans TC", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let i = 0; i < shopSigns.length; i++) {
    const [label, english, color] = shopSigns[i]
    const accent = '#' + color.toString(16).padStart(6, '0')
    c.save()
    c.translate((i % 4) * 512, signY(i))
    const g=c.createLinearGradient(0,0,0,128)
    g.addColorStop(0,i===0?'#0b7580':'#111028')
    g.addColorStop(.55,i===0?'#123d55':i===1?'#572839':'#2b2140')
    g.addColorStop(1,'#0d192d')
    c.fillStyle=g
    c.fillRect(0, 0, 512, 128)
    for(const x of [6,502])for(const y of [5,119]){
      c.fillStyle='#c7c4d6';c.fillRect(x,y,3,3)
    }
    c.fillStyle = c.shadowColor = accent
    c.shadowBlur = 8
    for (const y of [7, 117]) c.fillRect(15, y, 482, 3)
    c.fillStyle = '#fffcf6'
    c.font = '900 68px' + font
    c.fillText(label, 256, 55, 464)
    c.fillStyle = accent
    c.font = 'bold 21px' + font
    c.fillText(english, 256, 101)
    c.restore()
    if (i>=16) continue
    c.save()
    c.translate(128 * i, 512)
    c.fillStyle = '#141529'
    c.fillRect(0, 0, 128, 512)
    c.shadowBlur = 12
    c.shadowColor = c.strokeStyle = accent
    c.lineWidth = 6
    c.strokeRect(10, 10, 108, 492)
    c.font = '900 86px' + font
    c.fillStyle = i % 2 ? '#ffffff' : accent
    const chars = [...(i === 0 ? '便利商店' : i === 1 ? '武器商店' : label.replaceAll(' ', ''))]
    chars.forEach((v, j) => c.fillText(v, 64, 30 + (j + .5) * 452 / chars.length, 94))
    c.restore()
  }
  const ads = [
    ['冷泡茶', 'COLD BREW', '#14555d', '#5cffe1'],
    ['鮪魚飯糰', 'FRESH DAILY', '#98364b', '#ffda72'],
    ['防護裝備', 'ARMOR', '#283154', '#99e9ff'],
    ['彈藥補給', 'AMMO', '#4e3140', '#ff995c']
  ]
  ads.forEach(([title, brand, bg, accent], i) => {
    c.save()
    c.translate(192 + i*384, 1024)
    c.fillStyle = bg
    c.fillRect(-192,0,384,512)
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
      c.fillRect(-20,-126,16,60)
      c.fillRect(-71,-76,142,14)
      c.fillRect(-57,-55,114,133)
      c.fillStyle = bg
      c.fillRect(-57,-18,114,55)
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
  c.fillStyle = '#292c46'
  c.fillRect(1536,1024,512,512)
  for (let y=1024; y<1536; y+=20) {
    c.fillStyle = '#3b415d'
    c.fillRect(1536,y,512,16)
    c.fillStyle = '#576481'
    c.fillRect(1536,y,512,3)
  }
  return texture(c)
}

function streetTiles(random) {
  const road = canvas(384, 1024)
  const slab = canvas(256, 256)
  function grain(ctx, color) {
    const {width, height} = ctx.canvas
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width, height)
    for (let j = 0; j < width * height / 9; j++) {
      ctx.fillStyle = j % 2 ? '#d4c7f414' : '#0307144d'
      ctx.fillRect(random() * width, random() * height, 1 + random() * 4, 1 + random())
    }
  }
  grain(slab, '#15192e')
  const pavers = ['#333955', '#394059', '#3d3c56', '#353952', '#34435c']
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
  grain(road, '#191e34')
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
    road.fillStyle = '#ec4c54'
    road.fillRect(1, 0, 4, 1024)
    road.fillStyle = '#fcbc49'
    road.fillRect(185, 114, 4, 796)
    road.fillStyle = '#b8bdd4'
    for (let x = 13; x < 375; x += 30) road.fillRect(x, 7, 16, 78)
    road.fillRect(6, 103, 176, 7)
    for (let y = 160; y < 900; y += 96) road.fillRect(66, y, 3, 42)
    road.fillRect(108, 185, 8, 53)
    road.beginPath()
    road.moveTo(112, 159)
    road.lineTo(94, 201)
    road.lineTo(112, 193)
    road.lineTo(130, 201)
    road.fill()
    road.restore()
  }
  // Iron inspection covers, street drains and paint wear break up bare lanes.
  for(const [x,y] of [[145,389],[253,703]]){
    for(const r of [17,15,13,11]){
      road.beginPath();road.arc(x,y,r,0,2*PI)
      road.fillStyle=r===15||r===11?'#3f4054':'#101425';road.fill()
    }
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      if(i*i+j*j>6)continue
      road.fillStyle='#1a1e33';road.fillRect(x+i*4,y+j*4,2,2)
    }
  }
  for(let y=106;y<979;y+=226)for(const x of [6,367]){
    road.fillStyle='#252838';road.fillRect(x,y,11,33)
    for(let i=1;i<32;i+=3){road.fillStyle='#0b1321';road.fillRect(x+1,y+i,9,2)}
  }
  for(let i=0;i<16000;i++){
    road.fillStyle=i%5?'#1016273b':'#badcff11'
    road.fillRect(random()*384,random()*1024,.75+random()*1.45,.75+random()*2.2)
  }
  const junction=canvas(512,512),deck=canvas(384,896)
  grain(junction,'#191e34')
  grain(deck,'#1e2437')
  for(let side=0;side<4;side++){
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
    for(const r of [14,54,94]){
      junction.fillStyle='#6d5b42';junction.fillRect(251,r,8,5)
      junction.fillStyle='#ecd178';junction.fillRect(252,r,6,2)
    }
    junction.restore()
  }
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
  const pavement = texture(slab)
  pavement.wrapS = pavement.wrapT = T.RepeatWrapping
  pavement.repeat.set(54, 54)
  return [texture(road),pavement,texture(junction),texture(deck)]
}

export function buildCity(scene, renderer) {
  let seed = 101
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  scene.background = new T.Color(0x242e53)
  scene.fog = new T.FogExp2(0x3f4067, .00645)
  const key = new T.DirectionalLight(0xffefd4, 2.1)
  key.position.set(6, 10, 5)
  const rim = new T.DirectionalLight(0x72dfff, 1.4)
  rim.position.set(-4, 3, -7)
  scene.add(key, rim, new T.HemisphereLight(0xfffaff, 0x8775ab, 1.48))
  for (const shop of shops.slice(0,2)) {
    const light = new T.PointLight(shopSigns[shop.type === 'food' ? 0 : 1][2], 8, 9)
    light.position.set(shop.x, 2.74, shop.z + 4.02)
    scene.add(light)
  }
  const sky=nightSky(random)
  scene.add(sky,streetShade())
  const architecture=frontages(random)
  const surface=architecture.panel

  // Instance static parts by material. A street of windows costs one draw.
  const batches = []
  const dummy = new T.Object3D()
  const unitBox = new T.BoxGeometry()
  const quad = new T.PlaneGeometry()
  function batch(geometry, material) {
    const entries = []
    batches.push({ geometry, material, entries })
    return (color, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) => {
      dummy.position.set(x, y, z)
      dummy.scale.set(w, h, d)
      dummy.rotation.set(pitch, yaw, roll, 'YXZ')
      dummy.updateMatrix()
      entries.push([dummy.matrix.clone(), color])
    }
  }
  const diffuse = new T.MeshLambertMaterial()
  const lit = new T.MeshBasicMaterial()
  const box = batch(unitBox, diffuse)
  const bulb = batch(unitBox, lit)
  const disk = batch(new T.CylinderGeometry(.5, .5, 1, 10), diffuse)
  const lantern = batch(new T.SphereGeometry(.5, 8, 6), lit)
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
  const [roadMap,floorMap,junctionMap,deckMap] = streetTiles(random)
  const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  const waterNoise=wetNoise(random)
  const paverNoise=waterNoise.clone()
  paverNoise.repeat.set(25,25)
  waterNoise.repeat.set(1.5,4)
  for (const map of [roadMap,floorMap,junctionMap,deckMap]) map.anisotropy = anisotropy
  function asphaltSurface(map,name) {
    map.name=name
    return batch(quad,new T.MeshPhongMaterial({map,bumpMap:waterNoise,bumpScale:.016,specular:0x665d78,shininess:34}))
  }
  const asphalt=asphaltSurface(roadMap,'streets')
  const junction=asphaltSurface(junctionMap,'intersections')
  const deck=asphaltSurface(deckMap,'flyover')
  const pavement = batch(quad, new T.MeshPhongMaterial({ map: floorMap, bumpMap:paverNoise, bumpScale:.009, specular:0x555880, shininess:30 }))
  pavement(0xffffff, 0, -.014, 0, 214, 214, 1, 0, -quarter)
  const halo = canvas(128, 128)
  const gradient = halo.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, a] of [[0, .39], [.23, .19], [.52, .065], [1, 0]]) gradient.addColorStop(p, 'rgba(255,255,255,' + a + ')')
  halo.fillStyle = gradient
  halo.fillRect(0, 0, 128, 128)
  const bloom = batch(quad, new T.MeshBasicMaterial({
    map: texture(halo), transparent: true, depthWrite: false, blending: T.AdditiveBlending
  }))
  const pool = (color, x, z, w, d, yaw = 0) => bloom(color, x, .008, z, w, d, 1, yaw, -quarter)
  // Break long neon highlights into short strokes like ripples in rainwater.
  const sheen = canvas(128, 512)
  for (let i=0; i<1100; i++) {
    const y = random()*512, dx = (random()-.5)*58
    const intensity = Math.sin(y*PI/512)**2 * (1 - Math.abs(dx)/29)
    const w = 1+random()**2*59
    sheen.fillStyle = 'rgba(255,255,255,' + intensity * .29 + ')'
    sheen.fillRect(64+dx-w/2,y,w,1+random()*3)
  }
  const shimmer = batch(quad,new T.MeshBasicMaterial({
    map:texture(sheen), transparent:true, depthWrite:false, blending:T.AdditiveBlending
  }))
  const glint = (color,x,z,w,d,yaw=0) => shimmer(color,x,.01,z,w,d,1,yaw,-quarter)
  const positions = [], uvs = [], reflectionPos=[], reflectionUV=[]
  function panel(x,y,z,w,h,yaw,u,v,du,dv) {
    for (const [a, b] of [[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]) {
      positions.push(x + cos(yaw) * (a - .5) * w, y + (.5 - b) * h, z - sin(yaw) * (a - .5) * w)
      uvs.push((u + 2 + a * (du-4))/2048, 1 - (v + 2 + b * (dv-4))/1792)
    }
  }
  function sign(i, x, y, z, w, h, yaw, vertical = false) {
    if (vertical) panel(x,y,z,w,h,yaw,i*128,512,128,512)
    else panel(x,y,z,w,h,yaw,(i%4)*512,signY(i),512,128)
    if(y>2.28){
      for(let k=positions.length-18;k<positions.length;k+=3){
        reflectionPos.push(positions[k],Math.max(.28,y+(positions[k+1]-y)*(vertical?1.25:1.95)),positions[k+2])
      }
      reflectionUV.push(...uvs.slice(-12))
    }
    bloom(shopSigns[i][2], x + .04 * sin(yaw), y, z + .04 * cos(yaw), w * 1.75, h * 1.9, 1, yaw)
  }

  const bank=[]
  function skyline(x, z, w, d, h, tint) {
    if(x===-158)bank.push({z,h})
    box(tint, x, h/2, z, w, h, d)
    const accent = [0x70cffb,coral,0xfeba75,0x917cff][Math.floor(h)%4]
    if (h > 20) {
      const front = Math.abs(z) === 120
      const px = x - (front ? 0 : Math.sign(x)*w/2)
      const pz = z - (front ? Math.sign(z)*d/2 : 0)
      bulb(accent, x, h, z, w+.2, .19, d+.2)
      box(tint, x, h+1.35, z, w*.74, 2.7, d*.74)
      for (const a of [-.4,.4]) {
        bulb(accent, px+(front ? w*a : 0), h*.65, pz+(front ? 0 : d*a), .29, h*.7, .29)
      }
      if (h>32) {
        box(0x454461,x,h+5,z,.17,5,.17)
        lantern(coral,x,h+7.5,z,.49,.49,.49)
      }
    }
    const rows=Math.ceil(h/13),size=h/rows
    for(let side=0;side<4;side++){
      const yaw=side*quarter
      const depth=(side%2?w:d)/2+.045
      for(let row=0;row<rows;row++){
        surface(6+(row+side)%2,x+sin(yaw)*depth,(row+.5)*size,z+cos(yaw)*depth,
          (side%2?d:w)-.37,size-.39,yaw)
      }
    }
  }
  for (let i = -9; i <= 9; i++) {
    for (const side of [-1, 1]) {
      if (side === 1 || Math.abs(i) > 1) skyline(i * 13, 120 * side, 12, 13, 8 + random() * 30, 0x252746)
      skyline(side === -1 ? -158 : 119, i * 13, 13, 12, 7 + random() * (side === 1 ? 47 : 16), 0x1d2542)
    }
  }
  // Eight flared, illuminated sections with a stepped crown.
  const tower = batch(new T.CylinderGeometry(8.7, 7.2, 5, 4), diffuse)
  skyline(5, -116, 15, 15, 13, 0x124461)
  for (let j = 0; j < 8; j++) {
    const y = 15.5 + j * 5
    tower(0x156386, 5, y, -116, 1, 1, 1, PI / 4)
    const trim=[0x47fff9,0x5fdcff,0x9890ff,0xff81ba][Math.floor(j/2)]
    for(let side=0;side<4;side++){
      const yaw=quarter*side
      surface(6+j%2,5+sin(yaw)*5.665,y,-116+cos(yaw)*5.665,10.98,4.89,yaw,1.04,1.04)
    }
    bulb(trim,5,y+2.29,-116,12.48,.19,12.48)
    box(0x133856,5,y+2.45,-116,12.51,.11,12.51)
    for (const dy of [-1.6,-.48,.69]) bulb(0x63b6da, 5, y+dy, -116, 11.55+dy*.43, .08, 11.55+dy*.43)
    for (const side of [-1,1]) {
      bulb(0xffc769, 5 + 4.5 * side, y, -110.2, .24, 4.9, 1)
      bulb(0x9acbff, 5 + 5.8 * side, y, -116, .95, 4.9, .27)
    }
  }
  for (let j = 0; j < 3; j++) {
    box(0x437492, 5, 54+j*2, -116, 8-2*j, 2, 8-2*j)
    bulb(pearl, 5, 55+j*2, -116, 8.1-2*j, .22, 8.1-2*j)
  }
  disk(0x3b5f79,5,60.5,-116,1.18,3.7,1.18)
  bulb(aqua, 5, 63, -116, .3, 9, .3)
  for(const y of [59.42,60.22,61.02,61.82])bulb(pearl,5,y,-116,1.52,.12,1.52)
  lantern(coral, 5, 67.5, -116, .8, .8, .8)
  bloom(aqua, 5, 38, -107, 28, 72, 1)
  bloom(0xff5c7c,5,67.5,-115.5,4.3,4.3,1)
  function paperLantern(x,y,z,s=1){
    lantern(0xff532d,x,y,z,.45*s,.6*s,.45*s)
    for(const side of [-1,1]){
      box(0x602924,x,y+side*.284*s,z,.23*s,.083*s,.23*s)
      bulb(0xffcb6a,x,y+side*.234*s,z,.24*s,.025*s,.24*s)
    }
    box(0xb22224,x,y-.39*s,z,.043*s,.15*s,.043*s)
  }
  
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
    if (!base) {
      surface(old?9:modern?10:8,X+.032*u,1.57,Z+.032*v,width-.08,3.14,yaw)
      for(let j=-2;j<=2;j++){
        const px=width*j*.195
        if(index%4===2&&j===1&&!modern){
          panel(X+px*v+.048*u,1.36,Z-px*u+.048*v,width*.194,2.72,yaw,1536,1024,512,512)
        }
        if(old&&j%2===0){
          paperLantern(X+px*v+.65*u,2.53,Z-px*u+.65*v,.93)
          detail(box,0x5a3132,px,2.98,.65,.034,.36,.034)
        }
      }
      for(const side of [-1,1]){
        detail(box,old?0x6c3931:0x292d4b,side*width*.484,1.56,.108,.21,3.12,.215)
        detail(box,0xbdb6ad,side*.102,1.15,.092,.044,.63,.071)
      }
      detail(box,old?0x492326:0x1e2845,0,.096,.069,width,.19,.14)
      detail(bulb,color,0,2.86,.076,width-.13,.044,.052)
      detail(box, 0x27283e, 0, 3.28, .48, width, .28, 1.06)
      detail(bulb, color, 0, 3.17, 1.02, width, .055, .09)
      const arcade=side===2&&Z===11&&Math.abs(x)<38
      const signWidth=width*(arcade?.59:modern?.69:old?.54:.74+.03*(index%4))
      const depth=arcade?4.13:1.06,height=arcade?3.83:3.95
      sign(signId,X+depth*u,height,Z+depth*v,signWidth,1.24,yaw)
      detail(box,old?0x4c302b:0x191c34,0,height,depth-.12,signWidth+.22,1.35,.19)
      if(arcade){
        for(const dir of [-1,1])detail(box,0x30364a,dir*2.46,3.61,2.53,.097,.096,3.01)
      }
      if(!modern&&index%4!==2){
        const awning=old?0xa63b35:index%3===1?0x29616c:0x983c5c
        for(let j=-2;j<=2;j++){
          detail(box,j%2===0?awning:0xc2b49d,j*width*.19,2.94,1.02,width*.189,.31,.052)
        }
      }
      if (width > 8 && !modern && side % 2) {
        const a = width * .35
        detail(box, 0x222039, a, 5.4, .9, .2, 4.6, 1.35)
        for (const dir of [-1, 1]) {
          sign(signId, X + (a + dir * .11)*v + .9*u, 5.4, Z - (a + dir*.11)*u + .9*v, 1.32, 4.55, yaw + dir*quarter, true)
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
        if(row%3===0)detail(bulb,color,0,y-size*.48,.066,width,.056,.1)
      } else {
        if(!old&&random()<.64){
          const px=width*(random()<.5?-.28:.28)
          detail(box,0x9598b1,px,y-.63,.27,.97,.57,.47)
          detail(box,0x393f5a,px-.1,y-.63,.515,.61,.42,.023)
          for(const dy of [-.1,0,.1])detail(box,0xbab3be,px-.1,y-.63+dy,.535,.62,.022,.02)
        }
        detail(box,old?0xc48d6f:0x777593,0,y-size*.45,.26,width,.14,old?.36:.7)
        if (!old && side % 2 === 0 && row%2===0) {
          detail(box,0x45425b,0,y-size*.45+.22,.65,width,.33,.081)
          detail(box,0x8f98b7,0,y-size*.45+.72,.65,width,.055,.08)
          for(const x of [-.43,0,.43])detail(box,0x64667c,width*x,y-size*.45+.51,.65,.054,.46,.08)
        }
      }
    }
    if (modern) {
      for (let j = -2; j <= 2; j++) detail(box, 0x2a3459, j*width*.21, h/2+base, .18, .23, h, .32)
      detail(bulb, color, .49*width, h/2+base, .21, .12, h, .12)
    }
  }
  buildings.forEach((b, i) => {
    const { x, z, w, d, h } = b
    const old = district(x, z) === '大稻埕'
    const modern = district(x,z) === '信義街區'
    const color = old ? [0xa35b4d, 0x884b4c][i%2] : h > 20 ? 0x1d2b48 : [0x55465f, 0x4a5069, 0x5b5069][i%3]
    box(color, x, h/2, z, w, h, d)
    const sx = x - 48 * Math.round(x/48)
    const sz = z - 48 * Math.round(z/48)
    facade(b, sz < 0 ? 0 : 2, i)
    facade(b, sx < 0 ? 1 : 3, i + 2)
    for (const yaw of [sz < 0 ? PI : 0, sx < 0 ? -quarter : quarter]) {
      const u=sin(yaw),v=cos(yaw)
      const X = x+u*(w/2+.024), Z = z+v*(d/2+.024)
      const width=Math.abs(u)>.5?d:w
      surface(11,X,1.72,Z,width-.08,3.44,yaw)
      const n=Math.max(1,Math.round((h-3.44)/3.25)),size=(h-3.44)/n
      for(let j=0;j<n;j++)surface((old?2:modern?4:0)+(i+j)%2,X,3.44+size*(j+.5),Z,width-.08,size-.028,yaw)
      panel(X+u*.028,1.29,Z+v*.028,3.83,2.58,yaw,1536,1024,512,512)
      bulb(old ? gold : 0xabcaff,X,2.75,Z,2.9,.077,.22,yaw)
      pool(old ? gold : 0x7f9cd5,X+u,Z+v,4.5,4.5)
    }
    box(old ? 0x553040 : 0x2a2c48, x, h + .13, z, w + .35, .28, d + .35)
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
      const accent=[0x7de5ff,0x9682fa,0x40d9ca][i%3]
      box(0x263955,x,h+1,z,w*.8,1.87,d*.78)
      bulb(accent,x,h+.32,z,w+.22,.068,d+.23)
      for(let j=-1;j<=1;j++)box(0x535b79,x+2.75*j,h+2.34,z,2,1.15,d*.43)
      if(h>32){
        disk(0x8b8eab,x+1.5,h+4.3,z,.13,7.6,.13)
        bulb(0xf03a42,x+1.5,h+8.1,z,.24,.31,.24)
      }
    } else {
      disk(0x626584, x + 1, h + 1.29, z, 1.5, 2.3, 1.5)
      for(const y of [.4,1.04,1.58,2.22])disk(0x8b8dab,x+1,h+y,z,1.57,.057,1.57)
      bulb(0xff5544, x - 2, h + .95, z - 2, .13, 1, .13)
    }
  })

  const glass = batch(unitBox, new T.MeshPhongMaterial({ color:0x7795ab,transparent:true,opacity:.18,depthWrite:false,
    specular:0xdef6ff,shininess:78 }))
  const tiles=canvas(512,512)
  tiles.fillStyle='#555471';tiles.fillRect(0,0,512,512)
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    tiles.fillStyle=(i+j)%2?'#a9acbc':'#b9bec8'
    tiles.fillRect(i*32,j*32,31,31)
  }
  for(const x of [124,388]){
    const g=tiles.createLinearGradient(x-105,0,x+105,0)
    for(const [stop,alpha] of [[0,0],[.39,.12],[.5,.58],[.61,.12],[1,0]])g.addColorStop(stop,'rgba(219,255,255,'+alpha+')')
    tiles.fillStyle=g;tiles.fillRect(x-105,0,210,512)
  }
  const tileMap=texture(tiles)
  tileMap.anisotropy=anisotropy
  const indoor=batch(quad,new T.MeshPhongMaterial({map:tileMap,specular:0x827c93,shininess:27}))
  for (const { x, z, type, id } of shops) {
    const food = type === 'food', i = food ? 0 : 1
    const color = shopSigns[i][2]
    const h = food ? 10 : 14
    box(0x373954, x, h/2 + 4, z-1, 10, h, 9)
    facade({x, z:z-1, w:10, d:9, h}, 0, i, 4)
    facade({x, z:z-1, w:10, d:9, h}, food ? 3 : 1, i+1, 4)
    surface(11,x,1.95,z-5.53,9.9,3.9,PI)
    for(let j=0;j<4;j++){
      surface(j%2,x,4+(j+.5)*h/4,z-5.53,9.95,h/4-.025,PI)
      surface(j%2,x+(food?5.03:-5.03),4+(j+.5)*h/4,z-1,8.98,h/4-.025,food?quarter:-quarter)
    }
    indoor(food?0xb1c3d8:0x6c7086,x,0,z-1,10,9,1,0,-quarter)
    indoor(food?0x959ab2:0x494e65,x,3.97,z-1,10,9,1,0,quarter)
    box(0x1b2542,x,.004,z+3.45,3.72,.008,1.16)
    for(let j=0;j<9;j++)box(0x33435c,x,.011,z+2.98+j*.107,3.42,.004,.033)
    bulb(color,x,.012,z+3.89,3.4,.006,.038)
    interiors[id].forEach(({ x, z, w, h, d }, j) => {
      if (j === 3 || j === 4) glass(0xffffff, x, h/2, z, w, h, d)
      else box(j === 5 ? 0x28334a : food ? 0x686b83 : 0x2b3144, x, h/2, z, w, h, d)
    })
    box(food?0xddcdb3:0x5b6474,x,.794,z+.85,3.6,.055,.63)
    box(0x252635,x,.757,z+1.122,3.52,.051,.073)
    for(const side of [-1,1]){
      box(0x46607f,x+side*1.34,.377,z+1.14,.7,.39,.025)
      for(let j=0;j<7;j++)box(0x273046,x+side*1.34,.225+j*.049,z+1.157,.61,.023,.018)
    }
    bulb(color, x, .63, z+1.135, 3.5, .09, .03)
    bulb(color, x, .095, z+1.135, 3.5, .035, .03)
    sign(i,x,.362,z+1.14,1.83,.41,0)
    for (let k=0; k<3; k++) {
      const px = x-1.5+k*.22
      if (food) {
        disk([coral,gold,aqua][k],px,.949,z+.86,.15,.24,.15)
        disk(0xf6ecd4,px,.95,z+.86,.153,.088,.153)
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
    bulb(0x0e5c62,x+.7,1.02,z+1.023,.421,.179,.011,0,-.15)
    for(let j=0;j<3;j++)bulb(0x98edda,x+.625+j*.015,.966+j*.048,z+1.038-j*.007,.172+j*.03,.016,.006,0,-.15)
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
    for (const y of [.29,3.37]) bulb(color,x,y,z-5.16,9.5,.055,.04)
    for (const side of [-1,1]) {
      const poster = 2*i+(side>0 ? 1 : 0)
      panel(x+side*3.86,1.87,z+3.53,.95,1.27,0,384*poster,1024,384,512)
      panel(x+side*3.77,1.97,z-5.16,1.23,1.64,0,384*poster,1024,384,512)
      box(0x16314d, x+side*2, 1.6, z+3.44, .115, 3.2, .17)
      box(0x192b46, x+side*3.5, .267, z+3.48, 3, .534, .042)
      box(0x283956, x+side*4.84, 1.5, z+3.52, .32, 3, .09)
      bulb(color,x+side*4.84,1.57,z+3.58,.045,2.59,.025)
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
      box(0x233454,x+side*5.015,.76,z-1,.03,1.52,9)
      bulb(color,x+side*5.039,1.46,z-1,.028,.073,9)
      bulb(food ? gold : pearl,x+side*5.039,.25,z-1,.028,.044,9)
      for (const dz of [-4.62,2.67]) {
        panel(x+side*5.04,1.98,z+dz,.95,1.27,side*quarter,384*poster,1024,384,512)
      }
      if (food) {
        for(let row=0;row<4;row++){
          const y=.387+row*.538
          box(0xd0c8bd,x+side*3.979,y,z-1.5,.355,.047,6)
          if(row===3)break
          for(let j=0;j<12;j++){
            const pz=z-4.25+j*.5
            const label=[0xd84d5b,0x239e98,0xeca642,0x9582b7][(row+Math.floor(j/3))%4]
            box(label,x+side*3.874,y+.204,pz,.183,.34,.292)
            box(0xffe8c8,x+side*3.779,y+.2,pz,.014,.13,.281)
            box(label,x+side*3.766,y+.208,pz,.017,.052,.184)
            if(row===1)box(pearl,x+side*3.862,y+.393,pz,.101,.047,.101)
          }
        }
      } else {
        for (let k=0; k<3; k++) {
          for (let j=0; j<3; j++) {
            const y=.742+k*.529,pz=z-3.44+j*1.95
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
    box(0x16314d, x, 3.52, z+3.81, 10.1, 1.29, 1)
    bulb(pearl, x, 2.85, z+3.95, 9.7, .055, .36)
    sign(i, x, 3.52, z+4.33, 10, 1.24, 0)
    const bladeX = x + (food ? -4.6 : 4.6)
    box(0x162436, bladeX, 4.82, z+4.57, 1.08, 4.44, .36)
    sign(i, bladeX, 4.82, z+4.76, 1.07, 4.4, 0, true)
    sign(i, x+(food ? -5.02 : 5.02), 2.4, z-.08, 5.8, 1.45, food ? -quarter : quarter)
    pool(color, x, z + 5.6, 11, 6.5)
    pool(color,bladeX,z+6.32,5.1,5.2)
    pool(food ? coral : gold,x-6.1,z+2.83,4.8,4.1)
    bloom(color,x,3.45,z+4.48,13.4,3.11,1)
  }

  const signals = []
  for (const x of roads) for (const z of roads) {
    junction(0xffffff,x,-.009,z,13,13,1,0,-quarter)
    for (const side of [1,-1]) {
      const px = x+side*6.85, pz = z+side*6.85
      // Leave the waterfront ramp entries open.
      disk(0x434762, px, 2.52, pz, .13, 5.04, .13)
      box(0x434762, px-1.65*side, 4.94, pz, 3.3, .1, .1)
      box(0x191c2a, px-3.2*side, 4.85, pz, 1.12, .43, .37)
      for (const dir of [1,-1]) {
        const color = dir > 0 ? 0x40ffb0 : coral
        const sx = px - 3.2*side + dir*.31
        signals.push({x:sx,z:pz+side*.22,dir})
        disk(0x20293d,sx,4.85,pz+side*.17,.35,.182,.35,0,quarter)
        bloom(color, sx, 4.85, pz+.25*side, 1.8, 1.7, 1, side === 1 ? 0 : PI)
      }
    }
    if (z < 96) asphalt(0xffffff, x, -.009, z+24, 13, 35, 1, 0, -quarter)
    if (x < 96) asphalt(0xffffff, x+24, -.009, z, 13, 35, 1, quarter, -quarter)
    for (const [dx, dz] of [[6.86,24], [24,6.86]]) {
      if ((x === 96 && dx === 24) || (z === 96 && dz === 24)) continue
      const px = x+dx, pz = z+dz
      if(Math.abs(px-flyoverX)<5.7&&bridgeHeight(pz)>0)continue
      disk(0x34374d, px, 2.8, pz, .12, 5.6, .12)
      const across=dx===24,a=across?quarter:0
      const lx=px-(across?0:1.26),lz=pz-(across?1.26:0)
      const warm=px<46&&pz>-48,light=warm?gold:0x8ed6ed
      disk(0x45475f,px,.294,pz,.24,.58,.24)
      box(0x465168,(lx+px)/2,5.47,(lz+pz)/2,.11,.11,1.37,across?0:quarter)
      box(0x24283a,lx,5.48,lz,.96,.18,.47,a)
      bulb(warm?pearl:0xe1f9ff,lx,5.375,lz,.79,.078,.39,a)
      for(const yaw of [0,quarter,PI,-quarter])bloom(light,lx,5.28,lz,3.6,3.6,1,yaw)
      pool(light,lx,lz,8,10)
      glint(light,lx,lz,1.62,9.7,a)
    }
  }
  const lamps = new T.InstancedMesh(new T.SphereGeometry(.5, 6, 5), lit, signals.length / 2)
  lamps.name='crossing-lights'
  scene.add(lamps)
  for (const {x,y,z} of benches) {
    for (const side of [-1,1]) {
      box(0x1c2334,x+side*.77,.182,z,.105,.364,.54)
      box(0x1c2334,x+side*.77,.59,z-.29,.105,.47,.06)
    }
    for (let j=0; j<4; j++) box(0xb16b47,x,y-.039,z-.24+j*.16,2,.078,.14)
    for (let j=0; j<2; j++) box(0xc88659,x,y+.174+j*.17,z-.28,2,.142,.065)
  }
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
  const packing=batch(unitBox,new T.MeshLambertMaterial({map:texture(crate)}))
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
    box(0x483446,x,5.18,z+side*2.65,11.6,.28,5.9,0,side*.27)
    surface(3,x,2.13,z+side*5.523,10.98,4.22,side>0?0:PI)
    surface(9,x,1.4,z+side*5.185,10.93,2.77,side>0?PI:0)
    for(let j=-2;j<=2;j++){
      box(0x4a2426,x+j*2.3,3.83,z,.15,.2,10.49)
      box(0x60332a,x+j*2.3,3.34,z+side*4.38,.15,.21,1.95,0,side*.56)
    }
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
  for (const [x,z] of [[-10,-24],[38,24],[58,72],[-10,78]]) {
    box(0x28445a, x, 2.77, z, 1.65,.19,5.4)
    for (const side of [-1,1]) box(0x203946,x,1.38,z+side*2.5,.13,2.76,.13)
    sign(19, x-0.84, 2.51, z, 4, .65, -quarter)
    sign(19, x+0.84, 2.51, z, 4, .65, quarter)
    bulb(aqua,x-.81,2.06,z,.05,.07,5.4)
  }
  for (let x = 60; x <= 68; x+=4) box(0xb0b0cc,x,-.015,-33,.08,.04,5.5)
  box(0xa8afc9, 64, -.015, -35.75, 8, .04, .08)
  for (let x = 22.5; x < 31; x+=3) box(0xa5abc7,x,-.014,-5.3,.065,.03,2)
  box(0xabb1cc,26,-.014,-4.3,9,.03,.06)
  for (const {canopy, pillars} of arcades) {
    const {x, z, w, d, h, base} = canopy
    box(0x39314c,x,base+h/2,z,w,h,d)
    bulb(gold,x,base,z-1.95,w,.07,.14)
    const old=x<0
    box(old?0x80452c:0x405c74,x,base+.14,z-2.09,w,.37,.22)
    for(let j=-5;j<=5;j++){
      const px=x+j*2.45
      box(0x2c2d41,px,base-.044,z,.142,.091,d)
      bulb(old?0xf7ba73:0xe1f7ff,px+.2,base-.035,z,.083,.033,2.71)
      if(j%2===0){
        pool(old?gold:0x98ddfc,px+.27,z,4.9,4.2)
        box(0x3c2d38,px,2.44,z-1.97,.031,.67,.031)
        paperLantern(px,2.23,z-1.97,.79)
      }
    }
    for (const p of pillars) {
      box(old?0x844331:0x62627a,p.x,p.h/2,p.z,p.w,p.h,p.d)
      box(0x42323a,p.x,.174,p.z,.4,.349,.4)
      box(old?0xb07452:0x687590,p.x,2.77,p.z,.61,.21,.42)
      for(const s of [-1,1])box(old?0x8e583d:0x424b62,p.x+s*.42,2.57,p.z,.84,.1,.15,0,0,s*.65)
      bulb(old?gold:coral,p.x,1.54,p.z-.17,.032,2.11,.027)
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
    bulb(aqua,skywalk.x,6.95,z,skywalk.w,.11,.42)
    for (let x=37; x<=71; x+=2) box(0x35536f,x,8.42,z,.1,2.53,.19)
    for(let i=0;i<11;i++){
      box(0x7d96aa,38.49+i*3.1,8.41,z,3.912,.123,.14,0,0,i%2?.65:-.65)
      bulb(0xd9fbff,38.49+i*3.1,9.49,z,2.54,.063,.25)
    }
  }
  for(const x of [38,47,57,67])pool(0x6bd2ff,x,-31,9.6,8.6)

  for (const {x,z,w,d,h} of piers) {
    box(0x5a5370,x,h/2,z,w,h,d)
    box(0x37354c,x,4.62,z,8,.62,d+.1)
    bulb(0xffbd62,x,1.15,z,w+.04,.13,d+.05)
    for(const side of [-1,1]){
      box(0x605470,x+side*1.94,3.65,z,2.7,.56,d,0,0,side*.68)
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
      box(0x574f68,flyoverX+a*5.58,y+.31,z,.33,1.04,length,0,pitch)
      bulb(0x7bd2f9,flyoverX+a*5.58,y+.88,z,.34,.08,length,0,pitch)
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
    for (const x of [-103,-86,-66.5]) {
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
  for (let side=0; side<4; side++) {
    const a = side * quarter
    const x = sin(a)*106.42, z = cos(a)*106.42
    box(0x53556f,x,.37,z,213,.75,.42,a)
    bulb(0xff9955,x,.76,z,213,.08,.42,a)
  }
  // A tied arch on the opposite bank, beyond the walkable boundary.
  const archCurve=new T.CatmullRomCurve3(Array.from({length:17},(_,i)=>
    new T.Vector3(46*i/16,10*sin(i*PI/16),0)))
  const arch=batch(new T.TubeGeometry(archCurve,40,.29,8,false),diffuse)
  const archLight=batch(new T.TubeGeometry(archCurve,40,.068,6,false),lit)
  box(0x332f48,-131,3.68,-22,50,.96,6.3)
  for(const s of [-1,1]){
    const z=-22+3*s
    arch(0xdf3c39,-154,4.2,z,1,1,1)
    archLight(0xff895c,-154,4.49,z,1,1,1)
    box(0xa64645,-131,4.37,z,49.6,.4,.25)
    bulb(0xff9a54,-131,4.53,z,49.6,.083,.32)
    disk(0x343b55,-131+19.7*s,1.5,-22,2.8,4,5.37)
    for(let i=1;i<16;i++){
      const x=-154+46*i/16,h=10*sin(i*PI/16)
      box(0xbb5760,x,4.2+h/2,z,.109,h,.109)
      if(s>0&&i%2)box(0xc85042,x,4.2+h,-22,.239,.24,6.1)
      bulb(gold,x,4.73,z,.288,.18,.35)
      bloom(0xff843b,x,4.72,z+s*.13,1.97,1.93,1,s>0?0:PI)
    }
  }
  const water=riverside(bank,waterNoise,random)
  scene.add(water)
  
  const signsGeo = new T.BufferGeometry()
  signsGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  signsGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  const labels = signAtlas()
  labels.anisotropy = anisotropy
  scene.add(new T.Mesh(signsGeo, new T.MeshBasicMaterial({map: labels})))
  architecture.finish(scene,anisotropy)
  scene.add(rainReflections(reflectionPos,reflectionUV,labels,waterNoise))
  const color = new T.Color()
  for (const {geometry, material, entries} of batches) {
    const instances = new T.InstancedMesh(geometry, material, entries.length)
    entries.forEach(([mat, tint], i) => {
      instances.setMatrixAt(i, mat)
      instances.setColorAt(i, color.setHex(tint))
    })
    scene.add(instances)
  }
  let phase
  return (time, camera) => {
    sky.position.copy(camera.position)
    water.material.uniforms.clock.value=time
    const next = Math.floor(time/8)%2
    if (phase === next) return
    phase = next
    for (let i=0; i<lamps.count; i++) {
      const s = signals[2*i+phase]
      dummy.position.set(s.x, 4.85, s.z)
      dummy.scale.set(.315,.315,.26)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      lamps.setMatrixAt(i, dummy.matrix)
      lamps.setColorAt(i, color.setHex(phase === 0 ? 0x46ffa8 : coral))
    }
    lamps.instanceMatrix.needsUpdate = lamps.instanceColor.needsUpdate = true
  }
}
