// Local frame: +Z forward, Y at contact plane or waterline. Flight and seat
// solvers, the server and the cockpit meshes consume the same definitions.
const pair=(x,y,z)=>[[-x,y,z],[x,y,z]]
function craft(name,w,d,height,seatOffsets,hp,speed,mass,price,tint,ability,extra={}){
  const [x,seatY,seatZ]=seatOffsets[0]
  return {name,w,d,height,seatOffsets,seatX:Math.abs(x),seatY,seatZ,seats:seatOffsets.length,
    hp,speed,mass,price,tint,ability,...extra}
}
// Model-space dimensions relative to the original authoring rig.
export const classifiedScale={voidwalker:[1.15,1.15,1.15],kraken:[1.1,1,1]}
export const newCraft={
  lumen:craft('光能軌道機車',.86,2.78,1.38,[[0,.66,-.19]],245,55,342,187000,0x26e6e8,
    'E 切換光牆 · 升起 4 公尺 · 保留 6 秒'),
  kraken:craft('深淵級機械章魚・克拉肯',10.45,9.5,7.5,pair(.528,1.08,3.21),2400,29.166667,38000,318000,0x226279,
    '右鍵抓取 · Q 墨霧 · V 震盪波 · 五武器',{marine:true,facility:'深淵計畫'}),
  invert:craft('重力反轉飛碟',7.2,7.2,3.5,[[0,.77,0]],550,51,3400,350000,0x7655ee,
    'Q 反重力場 · 半徑 17.5 公尺 · 有效距離 180 公尺'),
  frigate:craft('雷霆級重型護衛艦',9,36,11.9,[...pair(.82,4.32,3.42),...pair(.82,4.32,2.2)],
    1960,28,145000,465000,0x394967,'外海雙砲塔 · 主砲／防空機砲',{marine:true}),
  hive:craft('母艦級 UFO',30,30,8.7,[[0,4.875,2.1]],1390,150/3.6,22400,435000,0x33315c,'電漿砲／原力炮 · Q 四架子機'),
  mirage:craft('幻影戰機',9.8,8.6,2.34,[[0,.329,2.33]],214,527/3.6,4000,338000,0xe3eaf6,'雙引擎攔截 · Q 幻影分身',{runway:true}),
  b2:craft('B-2 轟炸機',17.6,9.44,2.15,[[0,.39,1.6]],380,62,6700,380000,0x353b4a,
    '飛翼轟炸機 · 滾輪切換投彈與爆裂機槍',{runway:true}),
  stealth:craft('隱形戰機',9.8,8.6,2.34,[[0,.329,1.59]],250,534/3.6,3980,332000,0x373b48,
    '飛翼巡航，縮短敵方鎖定距離',{runway:true}),
  gunship:craft('武裝直升機',4.6,9.2,3.34,[[0,1.3,.52],[0,.76,2.33]],417,225.5/3.6,3310,235000,0x555930,
    '串列雙座，副駕可接手雙側 360° 旋轉機砲'),
  bizjet:craft('私人噴射機',11.2,13.6,4.28,[...pair(.43,1.02,3.38),...pair(.53,1,.64),...pair(.53,1,-1.12)],
    420,65,6930,262000,0xf4f5f7,'六座長程巡航，停妥可開艙門',{runway:true}),
  tandem:craft('運輸直升機',3.64,11.8,4.35,[...pair(.55,1.02,3.88),...pair(.88,.87,1.1),...pair(.88,.87,-.4),...pair(.88,.87,-1.9)],
    610,26,8910,193000,0x5a5e45,'雙旋翼，後艙門裝卸貨物'),
  vtol:craft('雙涵道戰機',7.6,6.96,2.81,[[0,.377,.84]],270,429/3.6,2200,296000,0xf7f5ec,
    '跑道起飛，切換巡航模式',{runway:true}),
  skycar:craft('飛行超跑',2.25,4.9,1.38,pair(.378,.19,-.06),200,78,1690,317000,0xe45308,
    '展翼垂直起飛 · 滾輪切換輕型導彈',{span:6.5}),
  jetpack:craft('噴射背包',1.02,1.12,1.85,[[0,.018,.078]],105,120/3.6,136,49000,0xd8dde7,
    '穿戴飛行，著陸回充，耗盡自動緩降'),
  maglev:craft('磁浮機車',.86,2.78,1.38,[[0,.66,-.19]],175,49,293,78000,0xd0d8e4,
    '無輪轂磁環貼地滑行，煞車側漂'),
  jetski:craft('水上摩托車',1.23,3.2,1.4,[[0,.69,-.16]],165,40,316,24000,0xcbfa15,
    '噴流急彎，高速跳浪',{marine:true}),
  yacht:craft('豪華遊艇',5.4,17.6,6.9,[...pair(.6,3.87,.88),...pair(1.45,1.58,.36),...pair(1.45,1.58,-1.56),...pair(1.5,1.58,-5.46)],
    820,22,37600,376000,0xfafafa,'三層甲板，八座遠航',{marine:true}),
  catamaran:craft('競速快艇',3.68,8.2,1.435,pair(.375,.245,-.708),235,62,1530,108000,0x1041ae,
    '雙體滑航與高速跳浪',{marine:true}),
  voidwalker:craft('虛空級蟲洞穿梭艦',13.225,10.925,5.52,pair(.552,.8855,3.6915),1500,66.6667,6800,490000,0x444568,
    '空間撕裂彈 · 雙向蟲洞 · Q 躍遷',{facility:'UFO 研究中心'}),
  seawolf:craft('海狼級武裝水翼突擊艇',3.68,8.2,2.95,pair(.375,.245,-.708),720,45.8333,2850,195000,0x385770,
    '水翼滑航 · 30 mm 機砲與雙聯火箭',{marine:true}),
  sub:craft('深淵級攻擊潛艇',3.62,5.48,2.64,pair(.4,.41,1),930,20.833333333333332,3670,146000,0xffb019,
    '重魚雷 · 水面飛彈 · 主動聲納',{marine:true})
}

// The glass triangles are shared by renderer, bullet sweeps and shards.
const {sin,cos,PI}=Math
const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
const domes={
  kraken:[1.41,1.48,1.33,1.34,4.73],
  invert:[1.46,.95,1.66,-1.65,1.65],
  mirage:[.59,.97,1.04,-.49,3.56],
  hive:[5.55,5.115,3.405,-5.79,5.79],
  b2:[.815,1.066,.82,-.46,3.41],
  stealth:[.568,1.044,.735,-.46,3.39],
  vtol:[.58,1.02,.815,-1.16,2.66],
  skycar:[.941,.749,.616,-1.684,1.534],
  voidwalker:[1.3,1.18,1.15,1.34,4.73],
  seawolf:[.869,.837,.583,-2.525,1.054],
  catamaran:[.869,.837,.583,-2.525,1.054]
}
// [half width, sill, height, rear edge, front edge, rake, bow]
export const cabins={
  frigate:[[3.03,4.93,1.23,1.01,5.28,.31,.09]],
  gunship:[[.557,1.26,.937,1.16,3.573,.806,.203],[.558,1.83,.912,-.58,1.56,.558,.156]],
  bizjet:[[1.018,1.829,.729,2.623,4.917,.951,.303]],
  tandem:[[1.38,1.32,1.317,2.697,5.417,.68,.346]],
  yacht:[[2.22,1.94,1.499,-4.79,3.901,.802,.73],[1.826,4.25,1.407,-3.932,2.39,.601,.647]]
}
export const portLayout={
  bizjet:{count:10,x:1.084,y:1.965,ry:.17,rz:.116,z:1.344,spacing:.446},
  tandem:{count:4,x:1.474,y:1.961,ry:.25,rz:.241,z:1.127,spacing:1.284}
}
export function fleetPanes(kind,pane){
  const panes=[]
  if(domes[kind]){
    const scale=classifiedScale[kind]
    const [w,y,height,tail,nose]=scale?domes[kind].map((v,i)=>v*scale[i===0?0:i<3?1:2]):domes[kind]
    // Side-by-side buckets need a broad roof at the outer head positions.
    const wide=['skycar','seawolf','kraken','voidwalker','catamaran'].includes(kind)
    panes.push(pane(sweep(22,t=>sweep(16,k=>{
      const f=PI*(k-.5),r=sin(t*PI)
      // A windscreen's rake must be independent of its plan-view width.
      // Retain outboard headroom with flat central glass, then roll the
      // shoulders down into a narrow leading edge and a longer trailing deck.
      const width=r**(wide?.52:.627)
      const crown=wide?r**.93*(1.017-.131*(2*t-1)):r**.67
      const side=wide?Math.max(0,1-sin(f)**(kind==='catamaran'||kind==='seawolf'?6:4))**.317:cos(f)**.832
      return [w*sin(f)*width,y+height*crown*side,tail+t*(nose-tail)]
    }))))
  }else if(kind==='sub'){
    panes.push(pane(sweep(12,t=>sweep(28,k=>{
      const a=t*PI*.5,r=1.088*cos(a)
      return [r*sin(k*PI*2),1.02+r*cos(k*PI*2),1.641+1.086*sin(a)]
    }))))
  }else if(cabins[kind]){
    for(const [w,y,height,back,z,rake,bow] of cabins[kind]){
      const passage=kind==='yacht'&&y<2
      for(const side of passage?[-1,1]:[0]){
        panes.push(pane(sweep(5,t=>sweep(12,k=>{
          const half=w*(1-.2*t)
          const x=side?side*(.617+k*(half-.617)):half*(2*k-1)
          return [x,y+height*t,z-rake*t+bow*(1-(x/half)**2)]
        }))))
      }
      for(const s of [-1,1])panes.push(pane(sweep(5,t=>[
        [s*w*(1-.2*t),y+height*t,back+.166*t],
        [s*w*(1-.2*t),y+height*t,z-rake*t]
      ])))
    }
    if(kind==='bizjet'||kind==='tandem'){
      const {count,x,y,ry,rz,z,spacing}=portLayout[kind]
      for(const s of [-1,1])for(let j=0;j<count;j++){
        const at=z-spacing*j
        panes.push(pane([sweep(15,t=>[s*x,y+ry*sin(2*t*PI),at+rz*cos(2*t*PI)])],true))
      }
    }
  }
  return panes
}

// Convex approximations leave the pilot and each pane exposed. Thin flight
// surfaces are tested separately so a missed wing is not a hit on the cabin.
export function bomberTail(x){
  return x<1.8?-3.66+x*.7:x<3.4?-2.4-(x-1.8)*.83:x<5.3?-3.728+(x-3.4)*.75:-2.303-(x-5.3)*.638
}
export function fleetHull(kind,box,oval,deploy=0){
  if(classifiedScale[kind]){
    const [a,b,c]=classifiedScale[kind],emit=oval
    oval=(x,y,z,w,h,d)=>emit(a*x,b*y,c*z,a*w,b*h,c*d)
  }
  switch(kind){
    case 'b2':
      box(1.74,.275,1.084,-3.68,3.1)
      oval(0,.759,3.04,.817,.285,1.54)
      for(const side of [-1,1])for(let j=0;j<24;j++){
        const x=(j+.5)*8.8/24
        box(8.8/24,.63,.98,bomberTail(x),4.55-x*.94,side*x)
      }
      break
    case 'frigate':
      box(8.9,-.55,2.18,-17.94,9)
      for(let i=0;i<9;i++)box(8.8-i*.96,-.45,2.25,9+i,10+i)
      box(6.9,2.18,4.93,-6,5.5)
      box(5.7,4.93,6.42,-5.7,1)
      box(4.58,6.42,9.2,-3,0)
      box(1.4,9,11.86,-2.5,-1)
      for(const z of [11,-9])oval(0,3,z,2.25,1.18,2.25)
      break
    case 'hive':
      oval(0,3,0,15,2.445,15)
      break
    case 'mirage':
    case 'stealth':
      box(1.49,.256,1.043,-3.85,2.97)
      box(1.045,.14,.36,.38,2.459)
      oval(0,.748,2.97,.736,.279,1.31)
      for(let j=0;j<12;j++)box(1.7+j*.73,.62,.92,-3.85+.04*j,2.85-.453*j)
      for(const s of [-1,1])box(.15,1,2.3,-4.26,-2.12,s*1.55)
      break
    case 'gunship':
      oval(0,1,2,.548,.34,2.57)
      box(1.26,.63,1.82,-1.991,1.21)
      oval(0,1.8,-1.18,.715,1.095,1.22)
      box(4.57,1.24,1.42,-1.56,-.04)
      box(.357,1.47,1.8,-4.461,-1.73)
      break
    case 'bizjet':
      oval(0,1.15,.85,1.1,.57,5.92)
      box(1.9,2.6,2.81,-2.71,4.12)
      for(const x of [-1.702,1.702])oval(x,2.19,-3.99,.497,.497,1.27)
      for(let j=0;j<8;j++)box(1.9+1.33*j,.68,.837,-2.18-.227*j,.985-.492*j)
      box(.18,2.1,4.205,-6.56,-4.73)
      break
    case 'tandem':
      box(3.61,.42,1.26,-4.985,4.78)
      box(2.71,2.65,3.03,-5.113,4.932)
      box(2.74,.85,2.61,-5.76,-4.67)
      break
    case 'vtol':{
      oval(0,.727,0,1.05,.44,3.147)
      // The bearings slide up as the duct rotates clear of the tarmac.
      const q=sin(deploy*PI*.5)**2
      for(const x of [-2.447,2.447])oval(x,1.109+.32*q,-.491,1.35,
        Math.sqrt(.177+1.646*q),Math.sqrt(1.823-1.646*q))
      break
    }
    case 'skycar':
      box(2.12,.122,.748,-2.336,1.705)
      box(2.13,.124,.538,1.705,2.166)
      box(1.65,.119,.412,2.166,2.431)
      for(const s of [-1,1]){
        for(const z of [-1.526,1.539])oval(s*.949,.354,z,.17,.356,.356)
        // The folded wing nests in the rear fender. Sample local chords
        // after rotation, preserving the empty area behind each leading edge.
        if(deploy>.04)for(let j=0;j<6;j++){
          const a=(1-deploy)*PI*.5,f=(j+.5)/6
          const x=2.396*f,z=(-.15-.986*f)*(.118+.882*deploy)
          const u=.862+cos(a)*x+sin(a)*z
          const d=-.093-sin(a)*x+cos(a)*z
          if(u<.94)continue
          const chord=.359-.231*f+.16*sin(a)
          box(.413,.71+.296*f*deploy,.887+.322*f*deploy,d-chord,d+chord,s*u)
        }
      }
      break
    case 'jetpack':
      box(.57,.2,1.63,-.479,-.161)
      for(const x of [-.379,.379])oval(x,.95,-.111,.13,.624,.159)
      break
    case 'lumen':
    case 'maglev':
      box(.49,.321,.651,-.817,.72)
      for(const z of [-.963,.963])oval(0,.417,z,.139,.421,.421)
      break
    case 'jetski':
      oval(0,.177,0,.608,.274,1.592)
      box(.451,.31,.697,-1.206,.352)
      break
    case 'yacht':
      box(5.32,-.592,1.451,-8.53,4.312)
      oval(0,.491,4.213,2.616,.901,4.572)
      box(4.64,3.393,3.962,-5.816,3.692)
      box(3.87,5.56,5.897,-4.542,2.391)
      box(1,5.842,6.87,-2.131,-1.629)
      break
    case 'voidwalker':
      // Pressure tub stops at the sill. The pilot and glazing above it
      // are traced separately and do not scale in height with the ship.
      oval(0,.79,2.88,1.47,.51,1.66)
      oval(0,1.035,4.09,.68,.164,.65)
      for(const side of [-1,1])oval(side*4.7,1.75,0,1.05,1.2,3.48)
      for(let n=0;n<24;n++){
        const a=n*PI/12
        oval(3.83*sin(a),3.39,3.73*cos(a),.84,.77,.82)
      }
      oval(0,2.78,0,1.6,1.6,1.6)
      break
    case 'seawolf':
      box(.76,.88,2.31,1.7,2.64)
    case 'catamaran':
      for(const x of [-1.273,1.273])oval(x,.165,0,.568,.508,4.09)
      box(2.24,.116,.834,-3.741,1.911)
      break
    case 'invert':
      oval(0,.47,0,3.6,.48,3.6)
      break
    case 'kraken':
      oval(0,3.79,-.95,4.15,3.71,3.68)
      oval(0,1.06,3.05,1.41,.91,1.7)
      oval(0,.48,0,4.75,.48,4.75)
      break
    case 'sub':
      oval(0,1.02,-.729,1.093,1.093,1.994)
      box(1.63,-.223,.319,-2.29,1.834)
      for(const x of [-1.528,1.528])oval(x,.431,-.568,.279,.279,1.53)
      break
  }
}
