// Local +Z forward, +X driver's left. Same contact points and seat anchors
// for gameplay, the driver lens and the animated models. All units in metres.
import {busSlots} from './utility-bus.js'
const pair=(x,y,z)=>[[x,y,z],[-x,y,z]]
const patches=(x,r,t,...stations)=>[-x,x].flatMap(u=>stations.map(z=>[u,r,z,t]))
function road(name,ability,price,[w,d,roof,belt,clearance],seatOffsets,axles,[mass,hp,speed,accel,brake,turn],color,extra){
  const [seatX,seatY,seatZ]=seatOffsets[0]
  return {name,ability,price,w,d,roof,belt,clearance,seatOffsets,seatX,seatY,seatZ,
    seats:seatOffsets.length,axles,mass,hp,speed,accel,brake,turn,color,...extra}
}
const trackDrive={tracks:true,noTyres:true}
const motorcycle={bike:true,performance:true}
export const titanRoad={
  mech:road('巨型戰鬥機甲','雙足突擊 · 電漿短砲',295000,
    [4.2,3.6,6.85,4.2,.45],[[0,3.96,.55]],patches(1.02,.36,.55,1.12,-1.12),
    [12500,1180,23,15,14,1.94],0xb74e28,trackDrive),
  railtank:road('電磁軌道砲坦克','長程穿甲 · 精準單發',390000,
    [3.74,7.2,3.08,1.62,.38],[[0,.69,1.21]],patches(1.45,.39,.72,2.63,-2.63),
    [31500,1150,17,6.1,7.9,1.17],0x274873,trackDrive),
  spider:road('巨型機械蜘蛛','八足攀樓 · 腐蝕濺射',240000,
    [5.8,5.9,3.48,2.21,.42],[[0,1.47,.62]],patches(2.48,.34,.32,2.34,-2.34),
    [7700,1300,32,24,26,3.32],0x6c2447,trackDrive)
}
export const newRoad={
  falcon:road('獵鷹級自走防空砲車','雙管防空砲 · 短程防空導彈',225000,
    [2.15,5.27,3.15,1.43,.36],pair(.504,.802,.27),patches(.904,.465,.332,1.6,-1.64),
    [5340,850,26.389,11.2,10.8,1.51],0x465666),
  tractor:road('重力牽引實驗車','牽引空車或殘骸 · 再次發射推開',240000,
    [2.15,5.27,3.15,1.43,.36],pair(.504,.802,.27),patches(.904,.465,.332,1.6,-1.64),
    [2850,650,37.5,14.8,12.4,1.85],0x432c6b),
  storm:road('暴風級武裝氣墊船','跨灘側滑 · 重機槍與榴彈',185000,
    [3.32,6,3.34,1.45,.22],[...pair(.504,.802,.27),...pair(.448,.802,-.7)],patches(.904,.465,.332,1.6,-1.64),
    [3480,950,26.389,15,10.4,1.87],0x284050,{noTyres:true,waterSpeed:34.722}),

  salvo:road('多管火箭發射車','十二管輪射 · 12 發裝填',198000,
    [2.68,8.28,4.18,1.92,.4],pair(.605,1.29,2.57),patches(1.09,.587,.45,2.72,1.05,-1.36,-3.0),
    [12800,715,23,16,12,1.1],0x72794c),
  fang:road('武裝裝甲超跑','車頂 360° 砲塔 · 機槍／火箭',164000,
    [2.26,4.86,1.65,1.01,.148],pair(.425,.265,.015),patches(.939,.377,.342,1.54,-1.534),
    [1950,884,63.5,30,14.5,2.783],0x85102d,{performance:true}),
  mammoth:road('武裝怪獸卡車','巨輪越野跳躍 · 車頂重機槍',135000,
    [5.34,8.76,5.94,3.6075,1.2705],pair(.822,2.96,.5145),patches(2.076,1.386,1.1715,2.739,-2.7405),
    [4410,614,43,22,25,3.65],0xffb014),
  amphibian:road('水陸兩用車','水密底盤與船尾推進器',72000,
    [2.23,4.68,1.99,1.12,.31],pair(.49,.6,-.16),patches(.944,.449,.342,1.45,-1.51),
    [1890,375,34,12.5,20,1.95],0xff650f),
  hovercar:road('懸浮跑車','定點懸浮與熱追蹤飛彈',159000,
    [2.24,4.82,1.68,.98,.21],pair(.414,.27,.018),patches(.9,.14,.22,1.56,-1.49),
    [1310,240,55,23.6,29,2.1],0x5022a8,{performance:true,noTyres:true}),
  buggy:road('越野巴吉車','長行程獨立懸吊',26000,
    [2.36,3.92,2.11,1.12,.415],pair(.412,.563,-.04),patches(.978,.474,.404,1.33,-1.37),
    [880,225,39,18.3,24,2.7],0xe79108),
  military:road('軍用越野車','高扭力四驅與粗紋越野胎',52000,
    [2.15,5.27,2.5,1.43,.36],[...pair(.504,.802,.27),...pair(.448,.802,-.7)],patches(.904,.465,.332,1.6,-1.64),
    [2640,515,29,11.4,18,1.43],0x62623e),
  // Tracked hulls use four road samples for the suspension solver. They
  // have no tyre pressure. Bogies and belt links move on separate paths.
  tank:road('坦克車','左右履帶差速與旋轉砲塔',360000,
    [3.34,6.72,2.89,1.43,.41],pair(.54,.51,1.56),patches(1.296,.331,.637,2.38,-2.38),
    [38700,1232,16,5.3,11,1.12],0x5a6040,trackDrive),
  armored:road('裝甲運鈔車','厚裝甲與保全運輸',94000,
    [2.43,6.38,2.94,1.852,.32],pair(.574,1.094,.69),patches(1.021,.51,.356,1.99,-1.92),
    [6350,805,27,7.04,14,1.28],0x40434d),
  apc:road('裝甲運兵車','八輪越野與後艙門',216000,
    [2.95,7.23,2.75,1.83,.47],
    [2.028,.89,-.265,-1.45].flatMap(z=>pair(.59,1.026,z)),patches(1.208,.55,.462,2.35,-2.35,.79,-.79),
    [14750,800,23,6.84,13,1.13],0x696844),
  semi:road('貨櫃聯結車','連接、解鎖鉸接貨櫃',130000,
    [2.5,5.8,3.72,2.137,.356],pair(.607,1.436,1.57),patches(1.034,.524,.384,1.73,-1.606),
    [7630,670,31,6.78,12,1.24],0x1649be,{trailer:{pin:-1.45,z:-3.25,d:8.4,w:2.5,axle:-5.86}}),
  bus:road('台北市公車','低底盤雙門與站點載客',88000,
    [2.495,10.84,3.165,1.29,.23],busSlots,patches(1.045,.487,.36,3.08,-3.09),
    [10540,625,24,5.42,13.6,1.45],0xf3f8fc),
  firetruck:road('消防車','伸縮梯與消防水柱',128000,
    [2.49,7.85,3.6,1.904,.316],[...pair(.611,1.225,2.685),...pair(.611,1.225,1.596)],
    patches(1.04,.515,.385,2.314,-2.286),[11300,690,28,7.6,14.6,1.24],0xcc151e),
  ambulance:road('救護車','開啟後門與運送傷患',74500,
    [2.27,5.888,2.91,1.468,.26],[...pair(.547,.77,1.012),[.523,.878,-1.025]],
    patches(.948,.423,.31,1.891,-1.785),[3680,468,36,12.25,19.3,1.66],0xf8f7fa),
  excavator:road('大型挖土機','轉台、大臂、小臂與挖斗',153000,
    [2.885,5.07,3.29,1.734,.31],[[.721,1.439,.383]],patches(1.103,.273,.569,1.6,-1.6),
    [18000,834,14,3.45,8.7,.93],0xffaa03,trackDrive),
  superbike:road('仿賽重機','高轉速與翹孤輪',38600,
    [.895,2.154,1.292,.79,.14],[[0,.738,-.117],[0,.869,-.672]],[[0,.329,.752,.126],[0,.348,-.72,.203]],
    [216,151,52,24.32,32.1,2.49],0xd20d21,motorcycle),
  naked:road('運動街車','寬把手與低轉扭力',24600,
    [.936,2.124,1.313,.827,.164],[[0,.764,-.125],[0,.845,-.681]],[[0,.327,.724,.128],[0,.336,-.72,.19]],
    [203,146,43,21.27,28.46,2.88],0x96e80a,motorcycle),
  dirtbike:road('越野機車','大輪徑與長行程避震',19300,
    [.892,2.333,1.387,.991,.321],[[0,.927,-.126]],[[0,.395,.775,.099],[0,.365,-.758,.132]],
    [139,129,35,19.16,21.7,3.04],0xff6811,motorcycle),
  cruiser:road('美式重機','長軸距與低重心巡航',32500,
    [.976,2.645,1.304,.756,.149],[[0,.615,-.219],[0,.767,-.811]],[[0,.36,.944,.145],[0,.353,-.872,.24]],
    [364,196,41,14.75,22.16,1.93],0x101421,motorcycle),
  motogp:road('專業競速機車','單座競技與光頭胎',93500,
    [.792,2.15,1.231,.816,.143],[[0,.792,-.145]],[[0,.328,.747,.133],[0,.35,-.717,.211]],
    [172,131,61,28.78,37.82,2.67],0x1748ed,motorcycle),
  dragster:road('直線加速賽車','直線衝刺與減速傘',184000,
    [2.186,8.71,2.08,.764,.083],[[0,.151,-1.53]],
    [[-.821,.268,3.451,.112],[-.786,.65,-3.223,.602],[.821,.268,3.451,.112],[.786,.65,-3.223,.602]],
    [970,280,91,47,26.5,1.86],0xffcc07,{performance:true})
}

// Cab side edges [lateral centre, half width, header, back, cowl, upper
// screen station, top/bottom width ratio]. They also delimit the roof hitbox.
export const cabs={
  salvo:[0,1.14,2.963,1.83,3.96,3.67,.93],
  mammoth:[0,1.5795,4.7925,-.801,1.8855,1.3035,.89],
  storm:[0,.952,2.185,-1.28,1.31,1.044,.955],
  tractor:[0,.952,2.185,-1.28,1.31,1.044,.955],
  falcon:[0,.952,2.185,-1.28,1.31,1.044,.955],
  military:[0,.952,2.185,-1.28,1.31,1.044,.955],
  armored:[0,1.101,2.688,.068,1.828,1.314,.923],
  apc:[0,1.228,2.395,1.42,2.912,2.488,.876],
  semi:[0,1.145,3.115,.436,2.823,2.636,.944],
  bus:[0,1.18,2.638,-5.297,5.335,5.266,.98],
  firetruck:[0,1.174,2.922,.951,3.835,3.721,.933],
  ambulance:[0,1.04,2.266,.228,2.328,1.673,.94],
  excavator:[.724,.576,3.113,-.325,1.332,1.116,.911]
}
// Side-door hinges in chassis coordinates. Slots 0/1 are front -X/+X,
// 2/3 are the rear pair. Pane zero stays the stationary windscreen.
function cabDoors(kind,hingeX,base,doorStart,doorEnd,quarter){
  const count=quarter==null?2:4
  newRoad[kind].cab={hingeX,base,doorStart,doorEnd,quarter,count}
}
cabDoors('salvo',1.193,1.16,2.004,3.52)
cabDoors('mammoth',1.635,2.28,-.513,1.212)
for(const k of ['storm','tractor','falcon'])cabDoors(k,1.023,.713,-.093,.934,-1.039)
cabDoors('military',1.023,.713,-.093,.934,-1.039)
cabDoors('armored',1.155,1.083,.226,1.324)
cabDoors('semi',1.194,1.337,1.189,2.584)
cabDoors('firetruck',1.203,1.168,2.421,3.593,1.064)
cabDoors('ambulance',1.079,.883,.338,1.482)
const range=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
export function utilityPanes(kind,pane){
  const s=newRoad[kind],out=[]
  const sweep=(x,r,y0,y1,z0,z1,taper=.88,bow=.097)=>{
    out.push(pane(range(5,t=>range(12,u=>{
      const k=u*2-1
      return [x+r*k*(1-t*(1-taper)),y0+(y1-y0)*t,z0+(z1-z0)*t+bow*(1-k*k)]
    }))))
  }
  if(cabs[kind]){
    const [x,r,h,back,base,top,taper]=cabs[kind]
    sweep(x,r,s.belt,h,base,top,taper,.062)
    const n=kind==='bus'?3:1
    if(s.cab){
      const {quarter,doorStart,doorEnd}=s.cab
      const sidePair=(a,b,c=b)=>{
        for(const side of [-1,1])out.push(pane(range(2,t=>[a,b+(c-b)*t].map(z=>[
          side*r*(1-t*(1-taper)),s.belt+(h-s.belt)*t,z
        ]))))
      }
      sidePair(doorStart,doorEnd)
      if(quarter!=null)sidePair(quarter,doorStart)
      sidePair(doorEnd,base,top)
    }else for(const side of [-1,1])for(let i=0;i<n;i++){
      out.push(pane(range(2,t=>[i,i+1].map(k=>[
        x+side*r*(1-t*(1-taper)),s.belt+(h-s.belt)*t,
        back+(base+(top-base)*t-back)*k/n
      ]))))
    }
    if(kind==='bus'||kind==='excavator')sweep(x,r,s.belt,h,back,back,taper,-.025)
    if(kind==='armored')for(const side of [-1,1])
      out.push(pane([2.087,2.349].map(y=>[-1.011,-.416].map(z=>[side*1.18,y,z]))))
  }else if(kind==='amphibian')sweep(0,.917,s.belt,1.768,1.019,.324,.889,.134)
  else if(kind==='superbike'||kind==='motogp'){
    out.push(pane(range(10,t=>range(18,u=>{
      const k=2*u-1,bow=1-k*k
      return [.208*k*(1-.197*t+.092*Math.sin(t*Math.PI)),1.018+(s.roof-1.018)*t-.059*k*k*t,
        .87-.352*t+bow*(.102+.021*t)]
    }))))
  }
  else if(kind==='tank'){
    for(const side of [-1,1])sweep(side*.54,.31,1.45,1.755,2.26,2.155,.94,.01)
  }else if(kind==='dragster'||kind==='hovercar'||kind==='fang'){
    const drag=kind==='dragster',r=drag?.406:.928
    const y=s.belt-.07,z=s.seatZ
    const canopy=(t,u)=>{
      const a=(u-.5)*Math.PI,l=Math.max(0,Math.sin(t*Math.PI))**(drag?.46:.74)
      if(!drag)return [r*Math.sin(a)*(.394+.606*l),y+(1.635-y)*l*Math.cos(a)**.635,
        z+(t-.482)*3.32+.197*(1-t)*Math.cos(a)]
      return [r*Math.sin(a)*(.697+.303*l),y+(1.473-y)*l*Math.cos(a),z+(t-.362)*1.895]
    }
    for(let j=0;j<2;j++)out.push(pane(range(drag?9:16,t=>range(24,u=>canopy((j+t)*.5,u)))))
  }
  return out
}

// Thin roofs stay separate from the chassis. An open cabin or broken
// windscreen must not give the occupant an invisible shield.
export function utilityHull(kind,box,oval,open=false){
  const s=newRoad[kind],h=s.d/2
  if(!s.noTyres)for(const [x,r,z,t] of s.axles)oval(x,r,z,t*.55,r,r)
  if(s.bike){
    box(.39,s.clearance,s.seatY,-.665,.44)
    oval(0,s.seatY,.285,.218,.198,.304)
    box(.227,s.axles[0][1],s.roof-.126,.58,.837)
    return
  }
  if(s.tracks)for(const side of [-1,1])box(s.axles[0][3],0,s.axles[0][1]*3,-h+.25,h-.25,side*s.axles[0][0])
  if(kind==='dragster'){
    box(.837,.093,.67,-h,-.808)
    box(.524,.082,.371,-.808,h)
    box(.996,.648,1.427,-3.594,-2.247)
  }else if(kind==='fang'){
    box(2.104,.15,.88,-2.35,2.37)
    oval(0,2,-.2,.45,.28,.43)
  }else if(kind==='hovercar'){
    oval(0,.515,0,1.11,.347,2.404)
    box(1.84,.352,.883,-1.88,1.37)
  }else if(kind==='tank'){
    box(3.23,.465,1.425,-3.33,3.18)
    box(2.35,1.426,2.278,-2.266,1.099)
  }else if(kind==='buggy'){
    box(1.52,.418,.686,-1.026,.899)
    box(.86,.411,1.256,-1.867,-.881)
    box(.795,.451,.716,.88,1.942)
  }else if(kind==='amphibian'){
    box(1.872,.314,1.011,-2.197,1.437)
    oval(0,.757,1.416,.95,.32,.916)
  }else{
    const [x,r,top,back,front,end,taper]=cabs[kind]
    if(open&&s.cab){
      const {quarter,doorStart,doorEnd,base}=s.cab
      const rear=quarter??doorStart
      box(s.w*.97,s.clearance,s.belt,-h,rear)
      box(s.w*.97,s.clearance,base,rear,doorEnd)
      box(s.w*.97,s.clearance,s.belt,doorEnd,h)
    }else box(s.w*.97,s.clearance,s.belt,-h,h)
    box(r*taper*2,top,top+.1,back,end,x)
    if(kind!=='bus'&&kind!=='semi'&&kind!=='excavator'&&kind!=='armored'){
      if(kind==='salvo')box(2.31,2.05,3.96,-3.84,.94)
      else if(kind==='mammoth')box(1.575,4.89,5.865,-.84,.795)
      else if(kind==='apc')box(2.35,2.387,2.52,-h,back)
      else if(kind==='ambulance')box(2.175,2.51,2.755,-h,back)
      else box(s.w*.951,s.belt,s.roof-.247,-h,back)
    }
    if(kind==='armored'){
      box(2.342,s.belt,2.858,-h,-1.076)
      box(2.342,2.367,2.858,-1.076,back)
    }
    if(kind==='excavator')box(1.337,1.728,2.294,-2.328,.132,-.683)
    if(kind==='bus')box(2.34,2.636,3.075,-5.241,5.256)
    if(kind==='semi'&&!open)box(2.339,1.063,2.127,back,front)
  }
}
