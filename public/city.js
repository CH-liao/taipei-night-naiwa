import * as T from 'three'
import { roads, district, buildings, shops, interiors, flyoverX, bridgeHeight, piers, arcades, skywalk, benches, warehouse } from './map.js'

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
    c.fillStyle = i === 0 ? '#075264' : '#17132d'
    c.fillRect(0, 0, 512, 128)
    c.fillStyle = c.shadowColor = accent
    c.shadowBlur = 12
    for (const y of [6, 115]) c.fillRect(9, y, 494, 6)
    c.fillStyle = '#fffcf6'
    c.font = '900 68px' + font
    c.fillText(label, 256, 55, 464)
    c.fillStyle = accent
    c.font = 'bold 20px' + font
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
  const pavers = ['#383d5a', '#41445d', '#454160', '#333654', '#334365']
  for (let row=0; row<8; row++) {
    for (let x=(row%2)*32-64; x<256; x+=64) {
      const y = row*32
      slab.fillStyle = pavers[Math.floor(random()*pavers.length)] + 'dd'
      slab.fillRect(x,y,62,30)
      slab.fillStyle = '#9dbfff42'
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
  const pavement = texture(slab)
  pavement.wrapS = pavement.wrapT = T.RepeatWrapping
  pavement.repeat.set(54, 54)
  return [texture(road), pavement]
}

export function buildCity(scene, renderer) {
  let seed = 101
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  scene.background = new T.Color(0x393959)
  scene.fog = new T.FogExp2(0x443766, .0068)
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
  const skyGeo = new T.SphereGeometry(155, 32, 32)
  const skyColors = []
  const skyPos = skyGeo.getAttribute('position')
  for (let i = 0; i < skyPos.count; i++) {
    const t = T.MathUtils.clamp(skyPos.getY(i) / 68, 0, 1)
    skyColors.push(...new T.Color(0x735085).lerp(new T.Color(0x0b1233), Math.sqrt(t)).toArray())
  }
  skyGeo.setAttribute('color', new T.Float32BufferAttribute(skyColors, 3))
  const sky = new T.Mesh(skyGeo, new T.MeshBasicMaterial({
    vertexColors: true, side: T.BackSide, depthWrite: false, fog: false
  }))
  sky.renderOrder = -1
  scene.add(sky)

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
  const leaf = batch(new T.IcosahedronGeometry(.5), diffuse)
  const [roadMap, floorMap] = streetTiles(random)
  for (const map of [roadMap, floorMap]) map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  const asphalt = batch(quad, new T.MeshPhongMaterial({ map: roadMap, specular:0x474b65, shininess:38 }))
  const pavement = batch(quad, new T.MeshPhongMaterial({ map: floorMap, specular:0x3a4366, shininess:24 }))
  pavement(0xffffff, 0, -.014, 0, 214, 214, 1, 0, -quarter)
  const halo = canvas(128, 128)
  const gradient = halo.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [p, a] of [[0, .55], [.23, .24], [.52, .08], [1, 0]]) gradient.addColorStop(p, 'rgba(255,255,255,' + a + ')')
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
    sheen.fillStyle = 'rgba(255,255,255,' + intensity * .74 + ')'
    sheen.fillRect(64+dx-w/2,y,w,1+random()*3)
  }
  const shimmer = batch(quad,new T.MeshBasicMaterial({
    map:texture(sheen), transparent:true, depthWrite:false, blending:T.AdditiveBlending
  }))
  const glint = (color,x,z,w,d,yaw=0) => shimmer(color,x,.01,z,w,d,1,yaw,-quarter)
  const positions = [], uvs = []
  function panel(x,y,z,w,h,yaw,u,v,du,dv) {
    for (const [a, b] of [[0,1],[1,1],[1,0],[0,1],[1,0],[0,0]]) {
      positions.push(x + cos(yaw) * (a - .5) * w, y + (.5 - b) * h, z - sin(yaw) * (a - .5) * w)
      uvs.push((u + 2 + a * (du-4))/2048, 1 - (v + 2 + b * (dv-4))/1792)
    }
  }
  function sign(i, x, y, z, w, h, yaw, vertical = false) {
    if (vertical) panel(x,y,z,w,h,yaw,i*128,512,128,512)
    else panel(x,y,z,w,h,yaw,(i%4)*512,signY(i),512,128)
    bloom(shopSigns[i][2], x + .04 * sin(yaw), y, z + .04 * cos(yaw), w * 1.75, h * 1.9, 1, yaw)
  }

  function skyline(x, z, w, d, h, tint) {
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
    for (let y = 4; y < h; y += 3) {
      const r = random()
      bulb(r < .25 ? 0x81b1dc : r < .4 ? 0xe29f8a : 0x374469, x, y, z, w + .08, .32, d + .08)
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
    bulb([0x47fff9,0x5fdcff,0x9890ff,0xff81ba][Math.floor(j/2)], 5, y + 2.29, -116, 12.4, .34, 12.4)
    for (const dy of [-1.6,-.48,.69]) bulb(0x63b6da, 5, y+dy, -116, 11.4+dy*.43, .12, 11.4+dy*.43)
    for (const side of [-1,1]) {
      bulb(0xffc769, 5 + 4.5 * side, y, -110.2, .24, 4.9, 1)
      bulb(0x9acbff, 5 + 5.8 * side, y, -116, .95, 4.9, .27)
    }
  }
  for (let j = 0; j < 3; j++) {
    box(0x437492, 5, 54+j*2, -116, 8-2*j, 2, 8-2*j)
    bulb(pearl, 5, 55+j*2, -116, 8.1-2*j, .22, 8.1-2*j)
  }
  bulb(aqua, 5, 63, -116, .3, 9, .3)
  lantern(coral, 5, 67.5, -116, .8, .8, .8)
  bloom(aqua, 5, 38, -107, 28, 72, 1)
  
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
      detail(box, old ? 0x27172a : 0x1e2340, 0, 1.6, .08, width, 3.2, .16)
      for (let j = -2; j <= 2; j++) {
        const px = width * j * .19
        detail(bulb, old ? 0xb4754e : modern ? 0x4d84a8 : 0x986681, px, 1.47, .17, width * .17, 2.32, .03)
        if (j === 0 || (!modern && index%3 === j)) {
          panel(X+px*v+.19*u,1.47,Z-px*u+.19*v,width*.17,2.32,yaw,1536,1024,512,512)
        } else if (j === -1 && !old) {
          sign(signId, X+px*v+.21*u, 1.36, Z-px*u+.21*v, .49, 1.61, yaw, true)
        }
        detail(box, 0x191f39, px, 2.13, .2, width * .19, .08, .06)
        detail(bulb, color, px, 2.54, .2, width * .145, .05, .06)
        if (old) {
          detail(box, 0x673a35, px, 1.47, .2, .09, 2.35, .08)
          detail(lantern, 0xff4a3b, px, 2.34, .66, .45, .62, .45)
          detail(box, 0x702111, px, 2.8, .66, .12, .41, .12)
        }
      }
      detail(box, 0x27283e, 0, 3.28, .48, width, .28, 1.06)
      detail(bulb, color, 0, 3.17, 1.02, width, .055, .09)
      sign(signId, X + 1.04*u, 3.95, Z + 1.04*v, width * .88, 1.24, yaw)
      detail(box, 0x191c34, 0, 3.96, .94, width * .9, 1.35, .17)
      if (width > 8 && !modern && side % 2) {
        const a = width * .35
        detail(box, 0x222039, a, 5.4, .9, .2, 4.6, 1.35)
        for (const dir of [-1, 1]) {
          sign(signId, X + (a + dir * .11)*v + .9*u, 5.4, Z - (a + dir*.11)*u + .9*v, 1.32, 4.55, yaw + dir*quarter, true)
        }
      }
      pool(color, X + 2.8*u, Z + 2.8*v, width, 7, yaw)
      if (!modern) {
        for (let j = 0; j < 3; j++) {
          const a = (random() - .5) * width
          glint(color, X + 7.8*u + a*v, Z + 7.8*v - a*u, .64 + random() * 1.6, 5 + random() * 6, yaw)
        }
      }
    }
    for (let y = 5.75; y < h + base - .7; y += 3.1) {
      if (modern) {
        detail(bulb, random() < .68 ? 0x24507b : 0x648fc2, 0, y, .04, width-.4, 1.8, .08)
        detail(bulb, color, 0, y - .95, .04, width, .07, .1)
      } else {
        for (let j = -1; j <= 1; j++) {
          const px = width * .3 * j
          const r = random()
          const window = r < .32 ? 0xfac48a : r < .6 ? 0x8396cb : 0x232035
          detail(bulb, window, px, y, .04, width * .195, 1.5, .08)
          detail(box, 0x27233a, px, y, .11, .09, 1.5, .05)
          if (r > .78 && !old) {
            detail(box, 0xb6b4be, px + .95, y - .65, .27, .94, .51, .46)
            detail(box, 0x49465a, px + .81, y - .65, .51, .48, .4, .015)
          }
        }
        detail(box, old ? 0xc48d6f : 0x777593, 0, y - 1, .37, width, .19, .84)
        if (!old && side % 2 === 0) {
          detail(box, 0x45425b, 0, y - .55, .81, width, .54, .06)
          detail(box, 0x8f98b7, 0, y - .16, .81, width, .065, .08)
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
    const color = old ? [0xa35b4d, 0x884b4c][i%2] : h > 20 ? 0x1d2b48 : [0x55465f, 0x4a5069, 0x5b5069][i%3]
    box(color, x, h/2, z, w, h, d)
    const sx = x - 48 * Math.round(x/48)
    const sz = z - 48 * Math.round(z/48)
    facade(b, sz < 0 ? 0 : 2, i)
    facade(b, sx < 0 ? 1 : 3, i + 2)
    for (const yaw of [sz < 0 ? PI : 0, sx < 0 ? -quarter : quarter]) {
      const X = x+sin(yaw)*(w/2+.02), Z = z+cos(yaw)*(d/2+.02)
      panel(X,1.29,Z,3.83,2.58,yaw,1536,1024,512,512)
      bulb(old ? gold : 0xabcaff,X,2.75,Z,2.9,.077,.22,yaw)
      pool(old ? gold : 0x7f9cd5,X+sin(yaw),Z+cos(yaw),4.5,4.5)
    }
    box(old ? 0x553040 : 0x2a2c48, x, h + .13, z, w + .35, .28, d + .35)
    if (old) {
      for (const s of [-1,1]) box(0x784442, x, h + .8, z + s*d*.25, w + .8, .29, d*.58, 0, s*.25)
      box(0xd59764, x, h + 1.54, z, w + 1, .21, .45)
    } else {
      disk(0x626584, x + 1, h + 1.29, z, 1.5, 2.3, 1.5)
      bulb(0xff5544, x - 2, h + .95, z - 2, .13, 1, .13)
    }
  })

  const glass = batch(unitBox, new T.MeshBasicMaterial({ color: 0x89dfff, transparent:true, opacity:.2, depthWrite:false }))
  for (const { x, z, type, id } of shops) {
    const food = type === 'food', i = food ? 0 : 1
    const color = shopSigns[i][2]
    const h = food ? 10 : 14
    box(0x373954, x, h/2 + 4, z-1, 10, h, 9)
    facade({x, z:z-1, w:10, d:9, h}, 0, i, 4)
    facade({x, z:z-1, w:10, d:9, h}, food ? 3 : 1, i+1, 4)
    box(food ? 0x8e8ca9 : 0x504e6c, x, -.03, z-1, 10, .06, 9)
    box(0x1b2542,x,.004,z+3.45,3.72,.008,1.16)
    bulb(color,x,.012,z+3.89,3.4,.006,.038)
    interiors[id].forEach(({ x, z, w, h, d }, j) => {
      if (j === 3 || j === 4) glass(0xffffff, x, h/2, z, w, h, d)
      else box(j === 5 ? 0x28334a : food ? 0x686b83 : 0x2b3144, x, h/2, z, w, h, d)
    })
    box(0xe1d7c8, x, .794, z+.85, 3.6, .055, .63)
    bulb(color, x, .63, z+1.135, 3.5, .09, .03)
    bulb(color, x, .095, z+1.135, 3.5, .035, .03)
    sign(i,x,.362,z+1.14,1.83,.41,0)
    for (let k=0; k<3; k++) {
      const px = x-1.5+k*.22
      if (food) {
        disk([coral,gold,aqua][k],px,.949,z+.86,.15,.24,.15)
        disk(pearl,px,1.08,z+.86,.16,.024,.16)
      } else box(0x857a4c,px,.925,z+.86,.195,.18,.26)
    }
    box(0x162238, x+.7, .965, z+.955, .52, .32, .18)
    bulb(aqua, x+.7, .995, z+1.053, .39, .13, .02)
    box(0x1b2436, x+.48, .845, z+.69, .43,.05,.22)
    for (let j=0; j<3; j++) bulb(0x8fb7b8,x+.48,.874,z+.632+j*.058,.34,.008,.029)
    sign(i, x, 1.97, z-5.18, 5.85, 1.65, 0)
    box(0x172841,x,1.97,z-5.2,6,1.77,.026)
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
      box(0x233454,x+side*5.015,.76,z-1,.03,1.52,9)
      bulb(color,x+side*5.039,1.46,z-1,.028,.073,9)
      bulb(food ? gold : pearl,x+side*5.039,.25,z-1,.028,.044,9)
      for (const dz of [-4.62,2.67]) {
        panel(x+side*5.04,1.98,z+dz,.95,1.27,side*quarter,384*poster,1024,384,512)
      }
      if (food) {
        for (let row = 0; row < 4; row++) {
          box(0xcec7be, x+side*4.05, .47 + row*.45, z-1.5, .5, .06, 6)
          for (let j=0; j<12; j++) {
            const label = [coral,aqua,gold,0xceb3fa][(row*3 + Math.floor(j/3))%4]
            if (row%2) disk(label,x+side*3.99,.67+row*.45,z-4.18+j*.48,.277,.32,.277)
            else box(label, x+side*3.99, .67 + row*.45, z-4.18+j*.48, .29,.31,.32)
          }
        }
      } else {
        for (let k=0; k<3; k++) {
          for (let j=0; j<3; j++) {
            const y = 1.15+k*.56, pz = z-3.44+j*1.95
            box(0x11172c, x+side*3.84, y, pz, .12, .18, 1.12)
            box(0xa45444, x+side*3.84, y-.14, pz-.3, .12, .26, .17, 0, .38)
            bulb(color, x+side*3.77, y+.01, pz+.48, .05, .06, .42)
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
    for (const offset of [-4.6, -3.8, -.5, 2.7, 4.4]) {
      glint(offset === -3.8 ? gold : color, x+offset, z+8.55, 1.8, 11)
    }
  }

  const signals = []
  for (const x of roads) for (const z of roads) {
    box(0x1c2036, x, -.08, z, 13, .148, 13)
    for (const side of [1,-1]) {
      const px = x+side*6.85, pz = z+side*6.85
      // Leave the waterfront ramp entries open.
      disk(0x434762, px, 2.52, pz, .13, 5.04, .13)
      box(0x434762, px-1.65*side, 4.94, pz, 3.3, .1, .1)
      box(0x191c2a, px-3.2*side, 4.85, pz, 1.12, .43, .37)
      for (const dir of [1,-1]) {
        const color = dir > 0 ? 0x40ffb0 : coral
        const sx = px - 3.2*side + dir*.31
        signals.push({x: sx, z: pz, dir})
        lantern(0x323957, sx, 4.85, pz, .33, .33, .43)
        bloom(color, sx, 4.85, pz+.25*side, 1.8, 1.7, 1, side === 1 ? 0 : PI)
      }
    }
    if (z < 96) asphalt(0xffffff, x, -.009, z+24, 13, 35, 1, 0, -quarter)
    if (x < 96) asphalt(0xffffff, x+24, -.009, z, 13, 35, 1, quarter, -quarter)
    for (const [dx, dz] of [[6.86,24], [24,6.86]]) {
      if ((x === 96 && dx === 24) || (z === 96 && dz === 24)) continue
      const px = x+dx, pz = z+dz
      disk(0x34374d, px, 2.8, pz, .12, 5.6, .12)
      bulb(pearl, px, 5.65, pz, .92, .12, .46)
      bloom(gold, px, 5.61, pz, 3.6, 3.6, 1)
      pool(0xf3aa62, px, pz, 7, 9)
      glint(gold, px-(dx===24 ? 0 : 1.5), pz-(dz===24 ? 0 : 1.5), 2.2, 13, dx===24 ? quarter : 0)
    }
  }
  const lamps = new T.InstancedMesh(new T.SphereGeometry(.5, 6, 5), lit, signals.length / 2)
  scene.add(lamps)
  for (const {x,y,z} of benches) {
    for (const side of [-1,1]) {
      box(0x1c2334,x+side*.77,.182,z,.105,.364,.54)
      box(0x1c2334,x+side*.77,.59,z-.29,.105,.47,.06)
    }
    for (let j=0; j<4; j++) box(0xb16b47,x,y-.039,z-.24+j*.16,2,.078,.14)
    for (let j=0; j<2; j++) box(0xc88659,x,y+.174+j*.17,z-.28,2,.142,.065)
  }
  for (const b of warehouse.shell) box(0x985142,b.x,b.base+b.h/2,b.z,b.w,b.h,b.d)
  for (const b of warehouse.crates) {
    box(0xad7352,b.x,b.h/2,b.z,b.w,b.h,b.d)
    for (const s of [-1,1]) {
      box(0x66442c,b.x+s*.68,b.h/2,b.z,.09,b.h+.01,2.03)
      box(0x66442c,b.x,b.h/2,b.z+s*.68,2.03,b.h+.01,.09)
    }
  }
  for (const side of [-1,1]) {
    const {x,z} = warehouse
    box(0x483446,x,5.18,z+side*2.65,11.6,.28,5.9,0,side*.27)
    bulb(gold,x+side*3.3,4.13,z,.21,.08,7.8)
    sign(16,x+side*5.59,4.13,z,6.8,1.36,side*quarter)
    box(0x4d2b26,x+side*5.52,4.13,z,.12,1.44,6.9)
    for (const s of [-1,1]) {
      lantern(0xff663a,x+side*5.67,3.03,z+s*2.42,.58,.79,.58)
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
    for (const p of pillars) {
      box(0x7b5260,p.x,p.h/2,p.z,p.w,p.h,p.d)
      bulb(coral,p.x,1.54,p.z-.17,.065,2.22,.05)
    }
    for (let i = 0; i < 3; i++) {
      const z = 14 + i * 8
      box(0x27213e,x,4.35,z,4.8,.06,.06)
      for (let j=-2; j<=2; j++) {
        lantern(0xff5533, x+j*.78, 3.96, z, .52, .66, .52)
        box(0x762d32,x+j*.78,4.22,z,.24,.28,.25)
        bloom(0xff441f,x+j*.78,3.97,z+.27,1.6,1.6,1)
      }
    }
    sign(2,x,5.35,11,5.2,1.25,PI)
    box(0x8e4142,x,5.33,11.15,5.5,1.44,.25)
    for (const col of [-2.5,2.5]) box(0x8e4142,x+col,2.62,11.15,.25,5.3,.25)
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
  }

  for (const {x,z,w,d,h} of piers) {
    box(0x5a5370,x,h/2,z,w,h,d)
    box(0x37354c,x,4.62,z,8,.62,d+.1)
    bulb(0xffbd62,x,1.15,z,w+.04,.13,d+.05)
  }
  for (const side of [-1,0,1]) {
    const z = 75*side
    const y = bridgeHeight(z)
    const pitch = Math.atan(side*.2)
    const length = side ? Math.hypot(28,5.6) : 122
    box(0x272a41,flyoverX,y-.32,z,11.4,.64,length,0,pitch)
    for (const a of [-1,1]) {
      box(0x574f68,flyoverX+a*5.58,y+.31,z,.33,1.04,length,0,pitch)
      bulb(0x7bd2f9,flyoverX+a*5.58,y+.88,z,.34,.08,length,0,pitch)
      box(0xfdb855,flyoverX+a*.16,y+.019,z,.09,.02,length,0,pitch)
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
      leaf(0x12544e,x,3.29,z,3.7,3.31,3.8)
      leaf(0x25765c,x+.8,3.07,z+.24,2.8,2.55,2.77)
    }
  }
  for (let side=0; side<4; side++) {
    const a = side * quarter
    const x = sin(a)*106.42, z = cos(a)*106.42
    box(0x53556f,x,.37,z,213,.75,.42,a)
    bulb(0xff9955,x,.76,z,213,.08,.42,a)
  }
  const river = canvas(256,512)
  river.fillStyle = '#19254d'
  river.fillRect(0,0,256,512)
  for (let i=0; i<3000; i++) {
    river.fillStyle = ['#50618c60','#3e7cb055','#cb758849'][i%3]
    river.fillRect(random()*256,random()*512,1+random()*1.5,3+random()*17)
  }
  const water = texture(river)
  water.wrapS = water.wrapT = T.RepeatWrapping
  water.repeat.set(3,11)
  batch(quad, new T.MeshBasicMaterial({map:water}))(0xffffff,-131,-.52,0,49,240,1,0,-quarter)
  for (let j=0; j<40; j++) pool(j%2 ? 0x577bb4 : 0xc3747a, -135, j*5.5-110, 43, .6 + random()*1.8)
  
  const signsGeo = new T.BufferGeometry()
  signsGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  signsGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  const labels = signAtlas()
  labels.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  scene.add(new T.Mesh(signsGeo, new T.MeshBasicMaterial({map: labels})))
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
    water.offset.x = Math.sin(time*.35)*.01
    water.offset.y = time*.016
    const next = Math.floor(time/8)%2
    if (phase === next) return
    phase = next
    for (let i=0; i<lamps.count; i++) {
      const s = signals[2*i+phase]
      dummy.position.set(s.x, 4.85, s.z)
      dummy.scale.set(.31, .31, .5)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      lamps.setMatrixAt(i, dummy.matrix)
      lamps.setColorAt(i, color.setHex(phase === 0 ? 0x46ffa8 : coral))
    }
    lamps.instanceMatrix.needsUpdate = lamps.instanceColor.needsUpdate = true
  }
}
