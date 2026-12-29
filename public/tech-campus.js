// Metres in the game's Keelung Road grid. These are gameplay footprints
// adapted from the design brief. Destinations are walkable approach points,
// deliberately distinct from the centres used for walls and map shading.
export const techNames={
  ntust:'國立臺灣科技大學 NTUST',back:'臺科大後門',fountain:'校門噴水池',
  ib:'國際大樓 IB',rb:'綜合研究大樓 RB',tr:'研揚大樓 TR',ia:'醫揚大樓 IA',
  t1:'第一教學大樓 T1',t2:'第二教學大樓 T2',t3:'第三教學大樓 T3',t4:'第四教學大樓 T4',
  ad:'行政大樓 AD',lib:'圖書館 LIB',au:'視聽館 AU',e1:'工程一館 E1',e2:'工程二館 E2',
  ma:'管理大樓 MA',ee:'電資館 EE',btc:'臺灣建築科技中心 BTC',s:'學生活動中心 S',
  gym:'體育館 GYM',guest:'國際會館',d1:'第一學生宿舍',d2:'第二學生宿舍',d3:'第三學生宿舍',
  field:'台科操場',rostrum:'司令台',basketball:'室外籃球場',tennis:'室外網球場',
  volleyball:'室外排球場',pool:'室外游泳池',ai:'CSIE · AI 運算實驗室',cs:'資訊工程系 CSIE',
  canteen:'第一學生餐廳 · 一餐',third:'第三學生餐廳 · 三餐',post:'臺灣科大郵局',
  waffle:'小木屋鬆餅',coffee:'路易莎咖啡',store:'台科超商 · 萊爾富',tea:'手搖飲'
}
export const underpassSign='橋下限高 2.0 m'
export const techNotices=[
  '消防栓','緊急出口 EXIT','校園公告','收寄 · 掛號','包裹 · 領件','郵務窗口',
  '一餐 · 現炒飯麵','三餐 · 定食','拿鐵 · 美式','茶飲 · 鮮奶','蜂蜜 · 巧克力','冷藏飲品'
]
const S=techNames
export const track={x:189,z:667,r:17,straight:34}
export const techHalls=[
  // id, centre, dimensions, height, face (+Z or –Z), door waypoint, palette
  ['ib',-52,652,42,32,42,-1,-52,632,'glass'],
  ['rb',106,647,44,24,34,-1,106,632,'terrace'],
  ['t1',144,648,28,20,22,-1,144,633,'gallery'],
  ['au',114,667,20,14,12,-1,92,666,'theatre'],
  ['t4',112,687,36,24,24,1,112,703,'gallery'],
  ['ad',16,687,30,24,22,-1,16,670,'civic'],
  ['lib',39,691,16,20,20,-1,39,677,'glass'],
  ['e2',-54,722,34,24,24,-1,-54,707,'engine'],
  ['e1',104,746,38,24,24,1,104,763,'engine'],
  ['ma',-24,760,32,24,26,-1,-24,743,'fins'],
  ['t2',-72,762,26,22,20,-1,-72,747,'gallery'],
  ['third',-52,756,12,18,6,-1,-52,743,'diner'],
  ['ee',-54,804,36,24,26,-1,-54,787,'engine'],
  ['btc',-20,816,26,20,24,-1,-20,801,'green'],
  ['tr',258,656,34,38,44,-1,258,632,'tower'],
  ['ia',256,712,30,26,30,1,256,729,'glass'],
  ['s',166,748,46,28,16,-1,166,729,'forum'],
  ['t3',154,780,28,20,20,-1,154,766,'gallery'],
  ['gym',224,754,40,28,16,-1,224,735,'vault'],
  ['guest',184,796,26,20,26,-1,184,781,'fins'],
  ['d1',104,816,32,22,23,-1,104,800,'dorm'],
  ['d2',20,812,32,22,23,-1,20,796,'dorm'],
  ['d3',62,816,32,22,23,-1,62,800,'dorm']
].map(([id,x,z,w,d,h,side,u,v,design])=>({id,x,z,w,d,h,side,u,v,design,label:S[id]}))
export const techCourts=[
  ['tennis',149,686,11.5,24],['tennis',162,686,11.5,24],
  ['basketball',215,684,14,27],['basketball',230,684,14,27],
  ['volleyball',180,719,18,9],['volleyball',201,719,18,9],['volleyball',222,719,18,9]
].map(([id,x,z,w,d])=>({id,x,z,w,d,label:S[id]}))
export const techPlazas=[
  ['ntust',24,636,29,4],['fountain',20,648,14,14],['back',-38,829,12,2],
  ['pool',224,788,25,15],['rostrum',166,661,6,16],['field',189,667,34,68],
  ['waffle',150,725,6,4]
].map(([id,x,z,w,d])=>({id,x,z,w,d,label:S[id]}))

export const techPOIs=[
  ['ntust',24,636],['fountain',24,640],['back',-38,827],
  ...techHalls.map(({id,u,v})=>[id,u,v]),
  ['field',189,667],['rostrum',170,661],['tennis',155,701],['basketball',223,701],
  ['volleyball',201,726],['pool',239,788],['waffle',150,729],['post',181,730],
  ['canteen',155,730],['coffee',246,632],['store',53,800],['tea',71,800]
].map(([id,x,z])=>({id,name:S[id],x,z}))

// The same centrelines drive the paving and the unblocked walking corridors.
// Keep the eastern courts and the pool linked to the teaching halls.
export const promenades=[
  [-42,685,90,8],[-15,654,39,5],[-22,670,5,62],[-50,675,5,16],[-47,698,5,9],
  [42,672,15,5],[43,664,4,12],[-1,688,4,26],
  [15,712,72,5],[6,739,77,6],[18,744,5,62],[-24,728,4,18],
  [-60,742,57,6],[-56,736,5,5],[-45,761,4,27],[-49,788,69,4],[-20,798,4,16],
  [95,769,63,6],[73,729,6,92],[90,683,4,36],[86,733,22,4],
  [184,708,103,5],[137,702,4,56],[211,655,4,30],[236,649,4,39],
  [234,702,3,50],[255,686,41,5],[263,693,4,10],[187,727,109,5],[195,752,5,44],
  [214,776,115,5],[165,811,5,42],[254,783,6,93],[239,788,22,4],[183,782,4,7],
  [159,766,64,4],[3,828,64,4],[-64,824,48,5],[-38,807,4,37],
  [61,793,130,5],[20,793,5,16],[62,799,5,10],[104,799,5,10],[83,812,4,32]
]

// Keep the principal paths through plazas, sports fields and arcade entries
// unobstructed when the citywide planting and furniture pass runs.
export const campusReserves=[
  ...techCourts,...techPlazas,
  ...promenades,
  [189,667,39,72],[224,788,30,19],[20,653,29,44],[43,649,12,19],
  [166,729,48,10],[72,624,9,116],[96,732,6,4],[-38,822,4,15],
  [-16,831,43,1.8],[155,701,29,4],[221,701,31,4],[202,726,65,4],
  [156,709,47,6],[189,635,4,24],[170,646,2,34],[241,788,80,4],
  [167,766,65,3],[179,781,90,3],[101,662,43,3],[80,646,3,47],
  [38,677,38,3],[43,655,26,3],[166,731,75,3],[55,730,30,3],
  [-62,827,54,2],[92,685,2,42],[165,644,2,27],[18,670,81,3],
  [-61,744,68,3],[-85,747,26,3],[-24,726,3,44],[-20,790,2,22],[104,768,2,23],
  [20,789,3,22],[71,789,3,22],[62,789,3,22],[104,789,3,22],[89,800,80,2],[194,756,3,54],
  [138,729,18,3],[137,703,22,4],[223,714,2,29],[-55,788,4,16],
  ...techHalls.map(({x,z,w,d,side})=>[x,z+side*(d/2+2.5),w,5]),
  ...techPOIs.map(p=>[p.x,p.z,3,3])
].map(row=>Array.isArray(row)?{x:row[0],z:row[1],w:row[2],d:row[3]}:row)

// Every new solid is also its render source. Hidden slabs have a dedicated
// surface pass (nets, glazing, circular stonework and folded roof profiles).
export function installTech({build,feature:emit,blocks}){
  const feature=(part,x,z,data)=>emit(part,x,z,{tech:true,...data})
  const slate=0x344754,stone=0xd2bf9f,metal=0x748787,cream=0xe3deca
  const both=[-1,1]
  const model=(...args)=>Object.assign(build(...args),{hidden:true})
  const heights={terrace:[14,11,9],tower:[17,15,12],forum:[8,8],civic:[15,7]}
  const tones={gallery:0xbdb6a2,terrace:cream,civic:stone,green:0x566f55,dorm:0xa5826a,diner:0xaf6834,forum:0x9b684b}
  for(const hall of techHalls){
    const {x,z,w,d,h,side,id,design}=hall
    const volumes=[],paint=tones[design]??slate
    let base=0
    for(const [i,rise] of (heights[design]??[h]).entries()){
      const step=i*(design==='tower'?5:3)
      // The solid encloses the entire finished wall, including fixtures.
      // drawTech supplies the inset core and the layers in front of it.
      const b=model(x,z+step*.18,w-step,d-step,rise,base,paint)
      if(!i)blocks.push(b)
      volumes.push(b)
      base+=b.h
    }
    const b=volumes[0],roof=volumes.at(-1)
    const entryZ=z+side*d/2
    const depth=id==='e2'?1.1:id==='t4'?1.45:id==='rb'?2.3:3.2
    const awning=id==='au'?null:build(x,entryZ+side*depth/2,Math.min(w-.6,id==='s'?42:17),depth,.38,
      design==='diner'?3.6:id==='s'||design==='dorm'?4.1:5.5,slate)
    const posts=[]
    if(awning)for(const s of both){
      posts.push((id==='ad'?model:build)(x+s*(awning.w/2-.5),entryZ+side*(depth-.44),.48,.48,awning.base,0,cream))
    }
    if(id==='ib'||id==='ad'){
      for(let i=0;i<4;i++)build(x,entryZ-2.8+.8*i,11,.8,.16*(i+1),0,stone,'step')
    }
    if(id==='gym'||id==='au'){
      // Consecutive narrow ribs match the curved / raked cap.
      const n=id==='gym'?20:8
      const profile=t=>id==='gym'?4.2*Math.sin(Math.PI*t):3.2*t
      for(let i=0;i<n;i++){
        const u=x-w/2+(i+.5)*w/n
        const a=profile(i/n),c=profile((i+1)/n)
        const rib=model(u,z,w/n,d,.3+(a+c)/2,h)
        feature('roofRib',u,z,{b:rib,a,c,end:i===n-1})
      }
    }else if(id!=='third'){
      const plant=model(x,roof.z+1,Math.min(roof.w*.4,9),4,1.8,h,metal)
      feature('plant',x,plant.z,{b:plant,solar:id==='btc'})
      if(['glass','engine','dorm','tower','civic'].includes(design)){
        const exit=model(x-3.55,roof.z-4.8,3.8,3,3.15,h,paint)
        feature('roofExit',exit.x,exit.z,{b:exit})
        const tank=model(x+3.4,roof.z-4.8,2.6,2.6,2.96,h,metal)
        tank.rim=Array.from({length:12},(_,i)=>
          [tank.x+1.3*Math.cos(i*Math.PI/6),tank.z+1.3*Math.sin(i*Math.PI/6)])
        tank.cuts=Array.from({length:12},(_,i)=>{
          const a=(i+.5)*Math.PI/6,nx=Math.cos(a),nz=Math.sin(a)
          return {nx,nz,k:tank.x*nx+tank.z*nz+1.3*Math.cos(Math.PI/12)}
        })
        feature('roofTank',tank.x,tank.z,{b:tank})
      }
    }
    if(id==='tr')build(x,roof.z+1,.55,.55,8,h+1.8,slate)
    if(id==='e2'){
      const stair=model(x+w/2+1.7,z,3.4,11,h-1,0,metal)
      feature('flight',stair.x,z,{b:stair})
    }
    if(id==='ib'){
      for(const t of both)build(-78+t*3.4,z,.28,24,1.1,0,metal)
      feature('parking',-78,z,{b:model(-78,z+12.25,7,.5,3.5,0,slate)})
    }
    feature('techHall',x,z,{...hall,b,volumes,awning,posts})
  }
  for(const [x,z,w,d] of [[129,647,2,4],[111,716.5,4,35]]){
    const b=model(x,z,w,d,3.6,6.6)
    feature('skyLink',x,z,{b})
  }
  for(const s of both){
    build(24+s*12,636,2.5,4,9.4,0,slate)
    const booth=model(24+s*8.8,636,3.3,4,3.1,0,stone)
    build(booth.x,636,3.65,4.5,.32,3.1,slate)
    build(24+s*6.6,635,.34,.42,1.12,0,metal)
    build(24+s*5.2,635,2.46,.14,.16,.96,cream)
    build(-38+s*5,829,1,1.5,4.6,0,slate)
  }
  feature('gates',24,636,{b:build(24,636,29,4,2.6,9.4,slate)})
  feature('rearGate',-38,829,{b:build(-38,829,12,2,1.3,4.6,slate)})
  // Only the seat is solid at rim height. In the basin the water covers
  // the ankles and shins. The pedestal and the rim have separate contacts.
  const basin=model(20,648,14,14,.19,0,stone)
  basin.cuts=[];basin.rim=[]
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,nx=Math.cos(a+Math.PI/24),nz=Math.sin(a+Math.PI/24)
    basin.rim.push([20+7*Math.cos(a),648+7*Math.sin(a)])
    basin.cuts.push({nx,nz,k:20*nx+648*nz+7*Math.cos(Math.PI/24)})
  }
  for(let i=0;i<24;i++){
    const a=basin.rim[i],b=basin.rim[(i+1)%24]
    const inner=([x,z])=>[20+(x-20)*.89,648+(z-648)*.89]
    const rim=[a,b,inner(b),inner(a)]
    // The radial midpoint keeps the bounding box centred on the actual
    // seat. Exact cut planes below still define both sides of each lip.
    const cx=20+((a[0]+b[0])/2-20)*.945,cz=648+((a[1]+b[1])/2-648)*.945
    const w=2*Math.max(...rim.map(([x])=>Math.abs(x-cx)))
    const d=2*Math.max(...rim.map(([,z])=>Math.abs(z-cz)))
    const ledge=model(cx,cz,w,d,.47,.19,stone)
    ledge.rim=rim
    ledge.cuts=rim.map(([x,z],j)=>{
      const [u,v]=rim[(j+1)%4],length=Math.hypot(u-x,v-z)
      const nx=(v-z)/length,nz=(x-u)/length
      return {nx,nz,k:nx*x+nz*z}
    })
  }
  model(20,648,2,2,2.05,.19)
  feature('fountain',20,648,{b:basin})
  feature('kiosk',150,725,{b:model(150,725,6,4,3,0,0x9d5f38),label:S.waffle})
  build(150,725,6.5,4.5,.8,3,slate)
  for(const [x,z] of [[-48,739],[-42,739],[144,721],[157,724],[163,724],[54,795],[68,795]]){
    const table=build(x,z,1.8,.9,.8,0,0x945838)
    for(const t of both)build(x,z+t*1.03,1.8,.48,.46,0,stone)
    build(x,z,.09,.09,1.6,.8,metal)
    model(x,z,3.3,3.3,.43,2.4)
    feature('parasol',x,z,{b:table})
  }

  feature('track',track.x,track.z)
  for(const x of [170,208])for(const z of [637,699,711]){
    build(x,z,.55,.55,15,0,slate)
    const b=build(x,z,5,.74,2.2,15,metal)
    feature('flood',x,z,{b,side:z<667||z===711?1:-1})
  }
  for(let i=0;i<6;i++)build(168.5-i,661,1,16,(i+1)*.2,0,stone,'step')
  for(const s of both)build(163.5,661+s*7.5,.4,.4,4.5,1.2,metal)
  const roof=build(166,661,7,17,.37,5.7,slate)
  build(163.5,651,.22,.22,11,0,slate)
  feature('rostrum',166,661,{b:roof})
  function fence(x,z,w,d,h,tint=metal,base=0){
    const b=model(x,z,w,d,h-base,base)
    if(base)for(const s of both)model(x,z+s*(d/2-.055),w,.11,base)
    feature('net',x,z,{b,tint})
    return b
  }
  for(const court of techCourts){
    const {x,z,w,d,id}=court
    let b
    if(id==='basketball'){
      for(const s of both){
        const v=z+s*(d/2-.3)
        b=build(x,v,.24,.24,3.55,0,slate)
        build(x,v-s*.64,.16,1.04,.8,2.68,slate)
        build(x,v-s*1.24,1.84,.16,1.1,2.83,cream)
        feature('hoop',x,v-s*1.24,{b,side:s})
      }
    }else if(id==='tennis'){
      b=fence(x,z,w-.5,.09,1.05)
      for(const s of both){
        fence(x+s*(w/2-.06),z,.12,d,3)
        for(const t of both)fence(x+t*(w/4+.54),z+s*(d/2-.06),w/2-1.32,.12,3)
      }
    }else b=fence(x,z,.1,d+.5,2.42,metal,1.46)
    feature('court',x,z,{...court,b})
  }
  const pool=techPlazas.find(p=>p.id==='pool')
  // A shallow training pool. A landing reaches the tiled floor, never an
  // invisible solid water plane. Both ladder openings remain usable.
  const water=model(pool.x,pool.z,pool.w,pool.d,.008)
  for(const s of both){
    model(224+s*12.4,788,.2,15,.54,.008)
    model(224,788+s*7.4,24.6,.2,.54,.008)
  }
  for(const s of both){
    fence(224,788+s*9,28,.1,1.12)
    for(const t of both)fence(224+s*14,788+t*5,.1,7.9,1.12)
  }
  for(let i=-2;i<=2;i++)build(211,788+i*3,.75,.78,.78,0,cream)
  feature('pool',224,788,{...pool,b:water})
  // Split at the renderer's 128 m cell boundaries. The asphalt, sidewalks
  // and shallow paths are all drawn over this low turf, using one material.
  for(const [x0,x1] of [[-88,0],[0,128],[128,256],[256,280]]){
    for(const [z0,z1] of [[631,640],[640,768],[768,830]]){
      feature('lawn',(x0+x1)/2,(z0+z1)/2,{w:x1-x0,d:z1-z0})
    }
  }
  feature('plaza',20,661)
  for(const [x,z,w,d] of promenades){
    feature('promenade',x,z,{w,d})
  }
}
