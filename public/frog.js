import {fallRig} from './ragdoll.js'
import * as T from 'three'
const slopeQuat=new T.Quaternion()
import {lowSeat} from './seat-posture.js'
import {busStand} from './utility-bus.js'
import { frogPose, frogBuild } from './shape.js'
import { uniformDye, dressCrew } from './frog-uniforms.js'
import { flyoverX, bridgeHeight } from './map.js'

const { PI, sin, cos, abs, min, max } = Math
const { smoothstep } = T.MathUtils
const gold = 0xffcb48, cream = 0xffecaf, palm = 0x946037, ink = 0x211a25
const navy = 0x203569, mint = 0x0fa491, armor = 0x30334a, steel = 0x182235
const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .76, side: T.FrontSide })
const cache = new Map()
const both = [-1, 1]
const names = ['torso', 'belly', 'head', 'lip', 'jaw', 'teeth', 'tongue', 'tool', 'parcel', 'drink', 'bag', 'umbrella', 'pennant', 'earL','earR','tail','rod','line','float']
const digits = ['thumb', 'index', 'middle', 'ring']
const pair = ['eye', 'pupil', 'lid', 'arm', 'elbow', 'wrist', 'hand', ...digits, 'hip', 'knee', 'ankle', 'foot']
for (const d of both) for (const part of pair) names.push(part + d)
const index = Object.fromEntries(names.map((k, i) => [k, i]))

// One indexed, vertex-coloured mesh per costume and detail level. All poses share these buffers.
function model(costume, near, form='') {
  const key = costume + near + form
  const pink=form==='pink',mouse=form==='mouse',egg=form==='egg'
  if (cache.has(key)) return cache.get(key)
  const police = costume === 'cop' || costume === 'swat'
  const job=Object.hasOwn(uniformDye,costume)
  const clerk = costume === 'clerk', dealer = costume === 'dealer'||costume==='garageClerk'
  const office = costume === 'office', vendor = costume === 'vendor'
  const passenger = costume === 'passenger', driver = costume === 'driver'
  const runner = costume === 'runner', tea = costume === 'tea'
  const courier = costume === 'courier'
  const apron = costume === 'airport', industrial = costume === 'port', crew = apron || industrial
  const uniform = job || crew || police || clerk || dealer || office || vendor || passenger || driver || runner || tea || courier
  const cloth = job ? uniformDye[costume] : apron ? 0xd2e938 : industrial ? 0xf18433 : office ? 0xbddaf3 : clerk ? mint : dealer || costume === 'swat' ? armor :
    courier ? 0x0f978d : vendor ? 0xbd4735 : tea ? 0x24504d : passenger ? 0x8e629b : driver ? 0x23658f : runner ? 0xef6650 : navy
  const pos = [], col = [], joints = [], weights = [], indices = []
  const dye = new T.Color()
  function vertex(x, y, z, color, a, b = a, w = 0) {
    pos.push(x, y, z)
    dye.set(pink&&color===gold?0xf790ad:pink&&color===0xbf8237?0xc76281:color)
    col.push(Math.round(65535*dye.r),Math.round(65535*dye.g),Math.round(65535*dye.b))
    joints.push(index[a], index[b], 0, 0)
    const blend=Math.round(w*65535)
    weights.push(65535-blend,blend,0,0)
  }
  function rings(rows, n, point) {
    const base = pos.length / 3
    rows.forEach((row, j) => {
      for (let i = 0; i < n; i++) {
        const u = i * 2 * PI / n
        point(row, sin(u), cos(u))
        const a = base + j * n + i, b = base + j * n + (i + 1) % n
        if (j) indices.push(a - n, b - n, b, a - n, b, a)
      }
    })
  }
  function stamp(g, bone, c, x, y, z, w, h, l, tilt = 0, yaw = 0) {
    g.scale(w, h, l).rotateZ(tilt).rotateY(yaw).translate(x, y, z)
    const offset = pos.length / 3, p = g.attributes.position
    for (let i = 0; i < p.count; i++) vertex(p.getX(i), p.getY(i), p.getZ(i), c, bone)
    for (const i of g.index.array) indices.push(offset + i)
  }
  function orb(bone, c, x, y, z, w, h, l, tilt, yaw) {
    const small = max(w,h,l) < .05
    const g = new T.SphereGeometry(1, near ? small ? 9 : 12 : 7, near ? small ? 6 : 8 : 4)
    stamp(g, bone, c, x, y, z, w, h, l, tilt, yaw)
  }
  const box = (...args) => stamp(new T.BoxGeometry(), ...args)
  const disc = (bone, c, y, z, top, bottom, h) =>
    stamp(new T.CylinderGeometry(top, bottom, h, near ? 30 : 12), bone, c, 0, y, z, 1, 1, 1)

  // Continuous pear profile: altitude, half-width, half-depth, forward offset.
  const body = egg ? [
    [.039,.002,.002,.035],[.059,.19,.17,.035],[.135,.315,.277,.035],
    [.32,.399,.37,.04],[.55,.445,.408,.04],[.74,.441,.4,.04],
    [.96,.4,.366,.035],[1.15,.34,.303,.033],[1.28,.277,.24,.031],
    [1.392,.221,.191,.034],[1.481,.148,.125,.035],[1.533,.077,.068,.035],[1.55,.002,.002,.035]
  ] : [
    [.298,.002,.002,.04], [.31,.103,.108,.04], [.339,.195,.18,.04],
    [.387,.276,.257,.04], [.45,.341,.322,.04], [.506,.378,.356,.04],
    [.518,.384,.363,.04], [.59,.41,.386,.042], [.601,.413,.388,.042],
    [.68,.422,.395,.042], [.75,.416,.391,.042], [.835,.393,.369,.04],
    [.9,.361,.338,.035], [.973,.32,.299,.029], [1.028,.291,.274,.023],
    [1.086,.261,.252,.021], [1.103,.254,.247,.021], [1.14,.241,.236,.027],
    [1.18,.231,.228,.037], [1.23,.223,.223,.047], [1.29,.219,.22,.054],
    [1.334,.216,.218,.055], [1.38,.209,.207,.054], [1.428,.193,.19,.05],
    [1.47,.165,.164,.05], [1.504,.129,.13,.05], [1.529,.091,.092,.05],
    [1.544,.05,.05,.05], [1.55,.002,.002,.05]
  ]
  // Equal arc spacing keeps the normals smooth around the belly and shoulder curves.
  const curve = new T.CatmullRomCurve3(body.map(([y,w,h]) => new T.Vector3(y,w,h)))
  let k = 1
  const rows = near ? curve.getSpacedPoints(54).map(({ x:y, y:w, z:h }) => {
    while (k < body.length - 1 && y > body[k][0]) k++
    const a = body[k-1], b = body[k]
    return [y,w,h,T.MathUtils.lerp(a[3], b[3], (y-a[0])/(b[0]-a[0]))]
  }) : body.filter((_, i) => i % 2 === 0)
  const bright = new T.Color(pink?0xffb1c8:0xffdd65), skin = new T.Color(), patch = new T.Color(cream)
  rings(rows, near ? 52 : 16, ([y,w,h,o], u, v) => {
    const x = w * u, z = h * v + o
    const oval = (x / .307) ** 2 + ((y - .69) / .271) ** 2
    skin.set(pink?0xe87396:0xf9b339).lerp(bright, smoothstep(y, .32, 1.42))
    if (v > 0&&!mouse&&!egg) skin.lerp(patch, 1 - smoothstep(oval, .46, 1.34))
    if (uniform && y > .51 && y < 1.1) {
      // Follow a meridian so the jacket edge stays continuous as the belly widens.
      const open = v > 0 && abs(u) < (dealer ? .436 : .608)
      if (!open || clerk || office || vendor || tea) skin.set(clerk && y > .92 && abs(u) < .43 ? 0xfff1d7 : cloth)
      if (vendor && v > 0 && abs(u) < .74 && y < .94) skin.set(0xffe5ae)
      if (runner && abs(u) > .86 && y < .87) skin.set(0x71eee2)
      if (driver && !open && y > .87 && y < .95) skin.set(0xffdd8e)
      if (job&&!open){
        if(costume==='sailor'&&y>.595&&y<1&&Math.floor(y*17)%2)skin.set(0xf7f1eb)
        if(costume==='cabDriver'&&y>.85&&y<.931)skin.set(0xffb527)
        if(costume==='medic'&&y<.688)skin.set(0x06aa9c)
        if((costume==='firefighter'||costume==='engineer')&&y>.627&&y<.716)
          skin.set(y>.659&&y<.694?0xffffdb:0xf4c02f)
      }
      if (passenger && !open && y < .66) skin.set(0x4c315c)
      if (clerk && y < .598) skin.set(0x087567)
      if ((police || office) && y < .598) skin.set(steel)
    }
    const head = smoothstep(y, .966, 1.215)
    const belly = smoothstep(v, -.25, .76) * smoothstep(y, .29, .565) * (1 - smoothstep(y, .78, .966))
    if (head) vertex(x, y, z, skin, 'torso', 'head', head)
    else vertex(x, y, z, skin, 'torso', 'belly', belly)
  })

  if(mouse){
    for(const d of both){
      const ear=d<0?'earL':'earR'
      orb(ear,gold,0,0,0,.205,.217,.081,0,d*.24)
      orb(ear,0xffb378,0,0,.032,.16,.172,.057,0,d*.24)
    }
    const path=new T.CatmullRomCurve3([[0,0,0],[.13,-.15,-.18],[.39,-.26,-.31],[.61,-.13,-.32],[.71,-.15,-.24]].map(p=>new T.Vector3(...p)))
    stamp(new T.TubeGeometry(path,near?19:10,.025,near?8:5,false),'tail',0xffbe61,0,0,0,1,1,1)
  }
  if (office) {
    let previous
    for (const [y, , h, o] of rows) {
      if (y < .619 || y >= 1.087) continue
      const v = pos.length / 3
      const width = min(.044, (y - .61) * .9, .048 - .061 * (y - .7))
      const head = smoothstep(y, .966, 1.215)
      for (const d of both) vertex(d * width, y, h + o + .011, 0x974357, 'torso',
        head ? 'head' : 'belly', head || 1 - smoothstep(y, .78, .966))
      if (previous != null) indices.push(previous,previous+1,v,previous+1,v+1,v)
      previous = v
    }
    box('torso', 0x912f4c, 0, 1.047, .304, .058, .058, .018, PI/4)
    for (const d of both) box('torso', 0xe9f5fb, .079*d, 1.066, .286, .093, .075, .023, d*.49, d*.27)
  }

  // Mouth follows the curvature of the snout. Edge weights keep the corners anchored when laughing.
  const n = near ? 24 : 10
  const start = pos.length / 3
  for (let i = 0; i <= n; i++) {
    const u = 2 * i / n - 1, arc = max(0, 1 - u * u) ** .72
    const x = .128 * u, z = -x * x * 2.27, y = .02 * u * u
    vertex(x, y, z, 0x28151b, 'lip')
    vertex(x, y - .016 * arc, z, 0x4a1b21, 'lip', 'jaw', arc)
    const k = start + i * 2
    if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
  }
  if (near) {
    for (let i = -4; i <= 4; i++) {
      const x = i * .021
      orb('teeth', 0xfff3d8, x, .012 * (i / 4) ** 2, -x * x * 2.35, .012, .013, .008)
    }
    orb('tongue', 0xb24751, 0, 0, 0, .068, .025, .008)
  }

  for (const d of both) {
    orb('eye' + d, 0xb7d875, 0, 0, 0, .051, .052, .023)
    orb('pupil' + d, 0x100f11, 0, 0, .019, .028, .03, .011)
    if (near) {
      orb('eye' + d, 0x8fad51, 0, 0, .012, .041, .042, .014)
      for (let i = -3; i <= 3; i++) {
        orb('lid' + d, ink, i * .012, .016 - .00155 * i * i, .017 - i * i * .0005,
          .011, .0064, .006, -.235 * i)
      }
    } else orb('lid' + d, ink, 0, .012, .016, .04, .007, .007)
    if(egg)continue
    const arm = [
      [-.476,.004],[-.455,.043],[-.422,.066],[-.34,.087],[-.255,.095],
      [-.22,.096],[-.158,.103],[-.134,.105],[-.12,.106],[-.05,.112],[0,.099],[.055,.063],[.079,.004]
    ]
    const leg = [
      [-.451,.01],[-.439,.048],[-.36,.063],[-.282,.091],[-.22,.109],
      [-.153,.126],[-.079,.134],[0,.131],[.079,.083],[.101,.002]
    ]
    for (const isArm of [true, false]) {
      const parts = isArm ? ['arm','elbow','wrist'] : ['hip','knee','ankle']
      rings(isArm ? arm : leg, near ? 13 : 7, ([y, r], u, v) => {
        const f = min(2, max(0, -y / .22)), i = f < 1 ? 0 : 1
        const c = isArm && uniform && y > -.129 ? cloth : y < -.42 ? 0xbf8237 : gold
        vertex(u * r, y, v * r, c, parts[i] + d, parts[i + 1] + d, f - i)
      })
    }
    orb('hand' + d, palm, 0, 0, .016, .072, .049, .074)
    orb('foot' + d, palm, 0, 0, .038, .086, .045, .135)
    if (near) {
      orb('thumb' + d, 0x996136, -.059 * d, .024, .04, .024, .027, .047, 0, -.52 * d)
      for (let i = -1; i <= 1; i++) {
        orb(digits[i+2] + d, 0x885333, i * .038 * d, .002, .074, .022, .029, .045)
        orb('foot' + d, 0x87542f, i * .045, -.013, .143 - .008 * abs(i), .028, .029, .048)
      }
    }
  }

  if(costume==='sailor'){
    box('rod',0x56321e,0,0,.16,.043,.042,.52)
    box('rod',0x384856,0,0,1.83,.026,.028,3.25)
    orb('rod',0xc6904c,.04,-.074,.28,.046,.087,.085)
    box('line',0xc4dbe0,0,-.5,0,.009,1,.009)
    orb('float',0xff7639,0,0,0,.067,.112,.067)
  }
  if(job)dressCrew(costume,{orb,box,disc},near,egg)
  if (crew) {
    // High visibility vests, hard hats and ground crew hearing protection.
    for(const d of both){
      box('torso',cream,d*.18,.935,.275,.046,.246,.023,-d*.29,d*.56)
      box('torso',cream,d*.135,.886,-.28,.051,.288,.018,-d*.81,-d*.47)
      if(apron)orb('head',steel,d*.234,1.305,-.032,.046,.081,.062)
    }
    if(industrial){
      orb('head',gold,0,1.458,-.02,.236,.109,.22)
      disc('head',0xefad32,1.46,.035,.246,.256,.027)
    }
    box('torso',navy,-.147,.912,.318,.078,.089,.014,0,-.39)
    box('torso',cream,-.147,.925,.327,.053,.027,.013,0,-.39)
  }
  if (courier) {
    disc('head',cloth,1.499,.044,.157,.206,.088)
    orb('head',0x234243,0,1.474,.214,.165,.014,.111)
    for (const d of both) box('torso',0xf1e6a3,d*.187,.971,.269,.041,.235,.026,-d*.32,d*.62)
    // The courier stows the insulated box before reclining in a bucket.
    box('parcel',0x183c42,0,.859,-.369,.484,.47,.274)
    box('parcel',cloth,0,.874,-.392,.447,.402,.27)
    box('parcel',cream,0,.88,-.533,.247,.047,.014)
  }
  if (!egg&&(costume==='ped' || runner || office || tea || courier || crew || job&&!dealer)) {
    // These accessories use the existing draw call. Separate bones keep the
    // straw and umbrella upright as the wrist grips and the fingers curl.
    const color = tea?0x9a3d51:office?0x2663a3:courier?0x067773:runner?0xeb5944:0xe16a91
    const cylinder=(bone,c,x,y,z,top,bottom,h)=>stamp(new T.CylinderGeometry(top,bottom,h,near?12:6),bone,c,x,y,z,1,1,1)
    cylinder('drink',0xcb813d,0,.018,.057,.061,.049,.176)
    cylinder('drink',0xf9d29b,0,.039,.057,.059,.054,.052)
    cylinder('drink',cream,0,.109,.057,.066,.066,.014)
    cylinder('drink',color,.014,.169,.072,.007,.007,.11)
    if (near) for(let i=-1;i<=1;i++)orb('drink',ink,i*.026,-.042,.101-.007*abs(i),.011,.01,.012)
    for (const d of both) box('bag',0xa76731,d*.042,-.08,.026,.015,.18,.016,d*.459)
    if(industrial){
      box('bag',0xb57843,0,-.264,.067,.337,.289,.302)
      box('bag',0xeac392,0,-.264,.067,.068,.294,.307)
      box('bag',cream,.084,-.242,.222,.114,.078,.007)
      if(near)for(let i=0;i<4;i++)box('bag',ink,.058+i*.016,-.242,.227,.008,.047,.005)
    }else{
      box('bag',0xf5c369,0,-.244,.026,.245,.218,.162)
      box('bag',color,0,-.244,.026,.249,.056,.166)
    }
    rings([[-.092,0],[.176,0],[.955,1],[1.018,1]],near?10:6,([y,f],u,v)=>
      vertex(.012*u+.174*f,y,.012*v+.035-.192*f,steel,'umbrella'))
    cylinder('umbrella',ink,0,-.044,.035,.021,.021,.14)
    const steps=near?40:16
    const canopy = [[.776,.565],[.887,.387],[.958,.19],[.989,.004]]
    for(const rows of [canopy,[...canopy].reverse()]) {
      let i=0
      rings(rows,steps,([y,r],u,v)=>{
        const rib = i++%(steps/8)===0
        vertex(r*u+.174,y+(rib?.004:0),r*v-.157,rib?cream:color,'umbrella')
      })
    }
    for(const d of both)box('umbrella',steel,.039*d,.755,.015,.012,.275,.012,d*.27)
  }
  if (vendor) {
    // Folded work kerchief with knotted tails behind the crown.
    disc('head', 0xfff1ce, 1.512, .047, .145, .192, .071)
    disc('head', 0xb43f35, 1.496, .047, .191, .192, .018)
    for (const d of both) {
      orb('head', 0xffe3bf, .042*d, 1.483, -.16, .033, .087, .028, -.78*d)
      box('torso',0xffe5ae,.16*d,.974,.287,.044,.156,.024,-d*.26,d*.39)
    }
  }
  if (runner) {
    disc('head',0x14a0a6,1.487,.046,.166,.19,.041)
    orb('head',0xe6f5ce,0,1.488,.221,.035,.013,.01)
    if(!egg)for (const d of both) orb('foot'+d,0x1c6578,0,.009,.021,.093,.039,.105)
  }
  if (driver) {
    orb('head',0x1a405e,0,1.495,.035,.204,.086,.198)
    orb('head',0x357ea2,0,1.473,.202,.179,.013,.124)
    box('head',0xffd884,0,1.525,.222,.076,.028,.01)
  }
  if (passenger) {
    for (const d of both) {
      orb('head',0x463053,.211*d,1.358,.032,.041,.071,.071)
      orb('head',0xe2a3ab,.244*d,1.358,.032,.019,.05,.05)
    }
    for (let i=-4;i<=4;i++) {
      const a = i*PI/8
      box('head',0x463053,.223*sin(a),1.358+.205*cos(a),.029,.1,.021,.053,-a)
    }
  }
  if (tea) {
    disc('torso',0xd8ab6c,1.073,.026,.268,.282,.033)
    for (const [y,z] of [[1.023,.306],[.951,.348],[.87,.403]]) {
      box('torso',0xd49e59,0,y,z,.098,.016,.014)
      orb('torso',0xffda8b,0,y,z+.009,.018,.018,.015)
    }
  }
  if (police || clerk) {
    disc('head', cloth, 1.534, .046, .204, .186, .109)
    disc('head', police ? gold : 0xfff3dd, 1.499, .046, .196, .196, .017)
    orb('head', police ? steel : mint, 0, 1.477, .196, .18, .017, .159)
    box('head', police ? gold : cream, 0, 1.549, .248, .051, .051, .012, PI / 4)
    if (costume === 'swat') {
      box('head', 0x4ad8ff, 0, 1.549, .262, .092, .015, .012)
      for (const d of both) orb('head', steel, d * .214, 1.35, .026, .039, .074, .062)
    }
  }
  if (costume === 'rider') {
    orb('head', 0xe34c34, 0, 1.433, -.026, .247, .202, .25)
    orb('head', 0xeee8e1, 0, 1.437, -.025, .041, .202, .25)
    for (const d of both) orb('head', steel, d * .211, 1.31, .047, .048, .103, .086)
  }
  if (police || clerk || dealer || vendor) {
    box('torso', police ? gold : 0xffefcd, -.202, .987, .259, .105, .063, .023, 0, -.52)
    box('torso', ink, -.202, .987, .274, .06, .011, .01, 0, -.52)
    if (!clerk && !vendor) for (const d of both) {
      box('torso', steel, .298 * d, .642, .304, .118, .143, .066, 0, d * .756)
      box('torso', police ? gold : 0xff7338, .322 * d, .666, .327, .09, .022, .009, 0, d * .756)
    }
    if (!egg&&police) {
      box('tool', steel, 0, .077, .096, .074, .077, .287)
      box('tool', 0x414c57, 0, -.005, 0, .057, .099, .073)
      box('tool', 0xff884b, 0, .077, .233, .076, .078, .025)
    } else if(!egg) {
      box('parcel', clerk || vendor ? 0xff804a : armor, 0, .095, .02, .167, .141, .139)
      box('parcel', cream, 0, .095, .02, .025, .143, .14)
    }
  }
  const geo = new T.BufferGeometry()
  // Preserve the full position stream for collision correspondence.
  // The rig has 42 joints and no vertex has more than two influences.
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Uint16BufferAttribute(col, 3,true))
  geo.setAttribute('skinIndex', new T.Uint8BufferAttribute(joints, 4))
  geo.setAttribute('skinWeight', new T.Uint16BufferAttribute(weights, 4,true))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const normals=geo.attributes.normal.array,packed=new Int16Array(normals.length)
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(32767*normals[i])
  geo.setAttribute('normal',new T.BufferAttribute(packed,3,true))
  cache.set(key, geo)
  return geo
}

const down = new T.Vector3(0, -1, 0), upper = new T.Vector3(), lower = new T.Vector3()
function limb(first, mid, end, a, b, c) {
  first.position.fromArray(a)
  mid.position.fromArray(b)
  end.position.fromArray(c)
  upper.subVectors(mid.position, first.position).normalize()
  lower.subVectors(end.position, mid.position).normalize()
  first.quaternion.setFromUnitVectors(down, upper)
  end.quaternion.setFromUnitVectors(upper, lower).multiply(first.quaternion)
  mid.quaternion.slerpQuaternions(first.quaternion, end.quaternion, .5)
}

function pivot(bone, y, pitch, tilt, yaw = 0) {
  bone.rotation.set(pitch, yaw, tilt, 'XZY')
  bone.position.set(0, -y, 0).applyQuaternion(bone.quaternion)
  bone.position.y += y
}

function blendPose(p, last, dt) {
  if (!last || dt <= 0) return
  const w = Math.exp(-dt * (p.hit || p.fall ? 35 : 19))
  for (const k in p) {
    if (k !== 'sides') p[k] += (last[k] - p[k]) * w
  }
  p.sides.forEach((limb, i) => {
    const prev = last.sides[i]
    for (const k of ['ankle', 'pitch', 'yaw']) limb[k] += (prev[k] - limb[k]) * w
    for (const k of ['hip','knee','foot','elbow','palm']) {
      for (let j = 0; j < 3; j++) limb[k][j] += (prev[k][j] - limb[k][j]) * w
    }
  })
}

export function* warmFrogs() {
  for (const costume of ['office','dealer','rider','swat','cop','ped','clerk','driver','passenger','vendor','runner','tea','courier','airport','port',...Object.keys(uniformDye)]) {
    for (const near of [false,true]) yield model(costume,near)
  }
}

export function frogCostume(role,variant=0,job){
  // Any future job falls back to the same milk-frog rig and proportions.
  return Object.hasOwn(uniformDye,job)?job:role==='ped'&&(job==='airport'||job==='port') ? job : role === 'ped' && variant >= 12 ? variant >= 48 ? 'courier' : variant >= 36 ? 'tea' : variant >= 24 ? 'runner' : 'office' :
    ['cop','swat','rider','clerk','dealer','driver','passenger','vendor'].includes(role) ? role : 'ped'
}
export function makeFrog(role, variant = 0, job) {
  const costume=frogCostume(role,variant,job)
  const root = new T.Group()
  const mesh = new T.SkinnedMesh(model(costume, false), material)
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .69, 0), 1.56)
  mesh.receiveShadow = true
  root.add(mesh)
  const bones = names.map(name => {
    const b = new T.Bone()
    b.name = name
    return b
  })
  const b = Object.fromEntries(bones.map(bone => [bone.name, bone]))
  mesh.add(b.torso)
  b.torso.add(b.belly, b.head, b.tool, b.parcel, b.drink, b.bag, b.umbrella)
  mesh.add(b.rod,b.line,b.float)
  b.torso.add(b.tail)
  b.head.add(b.earL,b.earR,b.lip, b.jaw, b.teeth, b.tongue)
  for (const d of both) {
    b.head.add(b['eye'+d], b['lid'+d])
    b['eye'+d].add(b['pupil'+d])
    b.torso.add(b['arm'+d], b['elbow'+d], b['wrist'+d], b['hand'+d])
    for (const name of digits) b['hand'+d].add(b[name+d])
    mesh.add(b['hip'+d], b['knee'+d], b['ankle'+d], b['foot'+d])
    b['elbow'+d].position.y = b['knee'+d].position.y = -.22
    b['wrist'+d].position.y = b['ankle'+d].position.y = -.44
  }
  b.hand1.add(b.pennant)
  mesh.bind(new T.Skeleton(bones))
  root.userData.dispose = () => mesh.skeleton.dispose()
  let form,canopy, last, stamp = -Infinity, near = false, riding = false, previous
  const fall=fallRig(root,{mesh,bones:b})
  root.userData.resetPose = () => {
    fall.reset()
    form=undefined
    canopy = last = previous = undefined
    stamp = -Infinity
    riding = near = mesh.castShadow = false
    mesh.geometry = model(costume,false)
  }
  root.userData.update = (s, time, dt, distance = 0, entry, clock, cars) => {
    const close = distance < (near ? 20 : 17)
    if (near !== close||form!==s.form) {
      form=s.form
      near = close
      mesh.geometry = model(costume, near,form)
      mesh.castShadow = near
    }
    const elapsed = time - stamp
    const onPole=busStand(s)
    const pulling=s.hp!==0&&!!(s.dragPose??s._?.dragPose)
    if (!pulling && !near && !onPole && elapsed >= 0 && elapsed < (distance > 43 ? .14 : .063) && s.action === previous && !s.hit) return
    stamp = time
    previous = pulling?null:s.action
    // Preview models can carry their role in the rig alone.
    const p = frogPose(!s.role&&s.vehicle&&lowSeat(s.kind)?{...s,role,job:s.job??job}:s), gaze = pulling?p.turn:s.gaze??p.turn
    const build = frogBuild(s)
    if(build) mesh.scale.set(build[0],build[1],build[0])
    else mesh.scale.setScalar(1)
    const seat = s.vehicle != null || s.action === 'chair'
    if (s.form!=='egg' && !pulling && seat===riding && !onPole && !(seat&&lowSeat(s.kind)) && elapsed<.25) blendPose(p,last,near?dt:elapsed)
    riding = seat
    last = p
    mesh.quaternion.identity()
    if (s.hp===0 && !seat && p.fall) {
      const yaw = root.rotation.y
      const turn = (s.impact ?? (yaw-PI))-yaw+PI
      mesh.rotation.y = Math.atan2(sin(turn),cos(turn))*p.fall
      const {x,y,z} = root.position
      if (abs(x-flyoverX)<5.7 && abs(y-bridgeHeight(z))<.05) {
        const slope = Math.atan2(bridgeHeight(z-.75)-bridgeHeight(z+.75),1.5)
        mesh.quaternion.premultiply(slopeQuat.setFromAxisAngle(upper.set(cos(yaw),0,sin(yaw)),slope*p.fall))
      }
    }
    if(s.tumble&&!seat){
      const dir=(s.impact||0)-root.rotation.y
      mesh.rotation.x+=s.tumble*.35*cos(dir)
      mesh.rotation.z+=s.tumble*(.28*sin(s.tumblePhase||0)-.34*sin(dir))
    }
    const offset=s.variant??variant
    const t = time + offset * 1.73 + (Number(s.id?.slice(1)) || 0) * .093
    pivot(b.torso, .66, p.lean, p.tilt)
    b.torso.position.x += p.x
    b.torso.position.y += p.y
    b.torso.position.z += p.z
    pivot(b.head, 1.083, p.nod, p.roll, p.turn)
    if(form==='mouse'){
      const flick=.11*sin(t*6)+.18*p.laugh*sin(t*15)+.43*p.hit
      b.earL.position.set(-.286,1.483,-.014)
      b.earR.position.set(.286,1.483,-.014)
      b.earL.rotation.z=flick
      b.earR.rotation.z=-flick
      b.tail.position.set(0,.51,-.23)
      b.tail.rotation.set(.13*sin(t*4),.32*sin(t*4.5),.17*sin(t*6)+p.scared*.42)
    }
    b.belly.scale.z = p.belly
    const blink = max(0, (cos(t * (1.82 + (offset % 12) * .032) + (offset % 5) * .063 * sin(t*.63)) - .984) / .016)
    const wince = min(1,max(p.hit*1.6,p.fall,p.scared*.65,p.angry))
    const shut = min(1, max(p.laugh, p.hit * 1.8, p.fall * 2, blink, p.yawn*.94))
    for (const { hip, knee, foot, palm, elbow, pitch, yaw, ankle, grip, side: d } of p.sides) {
      limb(b['hip'+d], b['knee'+d], b['ankle'+d], hip, knee, foot)
      limb(b['arm'+d], b['elbow'+d], b['wrist'+d], [d * .282, .959, .039], elbow, palm)
      const hand = b['hand'+d], shoe = b['foot'+d]
      hand.position.fromArray(palm)
      hand.rotation.set(pitch, yaw, 0, 'YXZ')
      b['thumb'+d].rotation.y = d * grip * .42
      for (const name of ['index','middle','ring']) {
        const digit = b[name+d]
        const point = name === 'index' && d < 0 ? p.point : 0
        const flex = (1-point) * grip * (name === 'ring' ? 1.35 : 1.15)
        const length = 1 + 1.09 * point
        digit.rotation.x = flex
        digit.scale.z = length
        digit.position.set(0, .032 * length * sin(flex), .032 * (1 - length * cos(flex)))
      }
      shoe.position.fromArray(foot)
      shoe.rotation.set(ankle, d * .135, 0)
      const eye = b['eye'+d], lid = b['lid'+d], pupil = b['pupil'+d]
      eye.position.set(.105 * d, 1.395, .225)
      eye.rotation.set(-.242, d * .523, .35 * d * p.angry, 'YXZ')
      const size = (1 - shut) * (1 + .112 * p.scared + .158 * p.surprise)
      eye.scale.set(max(.001, size ** .35), max(.001, size - .33 * p.angry), max(.001, size))
      const glance = .003 * sin(t * 2.4) + .003 * Math.tanh(sin(t * .88 + d * .025) * 13)
      pupil.position.set(-.003 * d + gaze * .017 + glance, -.004 + .002 * cos(t * 1.35), .008)
      lid.position.copy(eye.position)
      lid.rotation.copy(eye.rotation)
      lid.rotation.z += d * wince * .64
      lid.scale.setScalar(max(.001, shut))
    }
    const laugh = p.laugh * (.94 + .06 * sin(t * 15))
    const gape = .144 * (laugh+p.yawn) + .088 * p.scared + .024 * p.surprise + .02 * p.angry + .023 * p.hit + .031 * p.trade +
      (s.action==='chat'?.033*(1+sin(t*19)):0)
    const width = .64 + .36 * laugh - .26 * p.scared + .049 * p.smile
    const y = 1.285 + .024 * laugh + .016 * p.scared
    for (const lip of [b.lip, b.jaw]) {
      lip.position.set(0, y, .281)
      lip.scale.set(width, 1 - 2.5 * wince + .36 * p.smile, width * width)
    }
    b.jaw.position.y -= gape + .036 * wince
    b.jaw.position.z -= .009 * laugh
    b.teeth.position.set(0, y - .009, .285)
    b.teeth.scale.setScalar(max(.001, laugh))
    b.tongue.position.set(0, y - gape + .019, .279)
    b.tongue.scale.setScalar(max(.001, laugh, p.yawn*.59))
    if(costume==='campaigner'){
      b.pennant.position.set(0,.434,0)
      b.pennant.rotation.set(.14*sin(t*5),.59*sin(t*7),.17*cos(t*7))
    }
    if(costume==='sailor'){
      const fishing=s.action==='fish'
      const rise=.28+.43*(.5+.5*sin((s.age||0)*1.35))
      b.rod.scale.setScalar(fishing?1:.0001)
      b.float.scale.setScalar(fishing?1:.0001)
      b.rod.position.copy(b.hand1.position).applyQuaternion(b.torso.quaternion).add(b.torso.position)
      b.rod.rotation.x=-rise
      b.line.position.set(0,0,3.45).applyQuaternion(b.rod.quaternion).add(b.rod.position)
      const low=(-.49+.047*sin(t*4))/mesh.scale.y
      b.line.scale.setScalar(fishing?1:.0001)
      if(fishing)b.line.scale.y=b.line.position.y-low
      b.float.position.copy(b.line.position)
      b.float.position.y=low
      if(!fishing)for(const item of [b.line,b.float,b.rod])item.position.set(0,.9,0)
    }
    b.tool.position.copy(b['hand-1'].position)
    b.tool.position.x += .025
    b.tool.scale.setScalar(max(.001, p.arms))
    if(costume==='courier'){
      const stowed=seat&&lowSeat(s.kind)
      b.parcel.position.set(0,stowed?.73:0,0)
      b.parcel.scale.setScalar(stowed?.001:1)
    }else{
      b.parcel.position.copy(b.hand1.position)
      b.parcel.scale.setScalar(max(.001, p.trade))
    }
    for (const name of ['bag','drink','umbrella']) {
      const object = b[name]
      object.position.copy(name==='umbrella'?b['hand-1'].position:b.hand1.position)
      if(name==='umbrella'){
        if(canopy==null||elapsed<0||elapsed>.5)canopy=p[name]
        else canopy+=Math.sign(p[name]-canopy)*min(abs(p[name]-canopy),elapsed/.18)
      }
      object.scale.setScalar(max(.0001,name==='umbrella'?canopy:p[name]))
      object.quaternion.copy(b.torso.quaternion).invert()
      if (name==='bag') object.rotateX(.116*sin(t*7.4))
      if (name==='drink') object.rotateX(-.7*p.sip)
    }
    fall.update(s,near?dt:elapsed,distance,cars)
  }
  root.userData.update({ action: 'idle', variant }, 0, 0, 99)
  root.userData.resetPose()
  return root
}
