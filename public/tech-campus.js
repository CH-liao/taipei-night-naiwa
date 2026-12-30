// Metres in the game's Keelung Road grid. These are gameplay footprints
// adapted from the design brief. Destinations are walkable approach points,
// deliberately distinct from the centres used for walls and map shading.
export const techNames={
  ntust:'國立臺灣科技大學 NTUST',back:'臺科大後門',fountain:'精誠 · 校門噴水池',
  ib:'國際大樓 IB',rb:'綜合研究大樓 RB',tr:'研揚大樓 TR',ia:'醫揚大樓 IA',
  t1:'第一教學大樓 T1',t2:'第二教學大樓 T2',t3:'第三教學大樓 T3',t4:'第四教學大樓 T4',
  ad:'行政大樓 AD',lib:'圖書館 LIB',au:'視聽館 AU',e1:'工程一館 E1',e2:'工程二館 E2',
  ma:'管理大樓 MA',ee:'電資館 EE',btc:'浩揚實驗大樓 BTC',s:'學生活動中心 S',
  gym:'體育館 GYM',guest:'國際會館二館',guest1:'國際會館一館',eastGate:'臺科大後門 · 41巷68弄',d1:'第一學生宿舍',d2:'第二學生宿舍',d3:'第三學生宿舍',
  field:'台科操場',rostrum:'司令台',basketball:'室外籃球場',tennis:'室外網球場',
  volleyball:'室外排球場',pool:'室外游泳池',ai:'CSIE · AI 運算實驗室',cs:'資訊工程系 CSIE',
  canteen:'第一學生餐廳 · 一餐',third:'第三學生餐廳 · 三餐',post:'臺灣科大郵局',
  waffle:'小木屋鬆餅',coffee:'路易莎咖啡',store:'台科超商 · 萊爾富',tea:'手搖飲'
}
export const underpassSign='橋下限高 2.0 m'
export const techNotices=[
  '消防栓','緊急出口 EXIT','校園公告','收寄 · 掛號','包裹 · 領件','郵務窗口',
  '一餐 · 現炒飯麵','三餐 · 定食','拿鐵 · 美式','茶飲 · 鮮奶','蜂蜜 · 巧克力','冷藏飲品','精誠'
]
const S=techNames
// The oval and the grandstand are scaled to the playable campus grid.
export const track={x:187,z:653,r:20,straight:60}
// The base plan is rotated so Keelung Road runs along the top and
// Gongguan is on the left. X doors open onto the corresponding courtyard.
const crossDoors={ma:-1,t2:1,t1:-1,au:-1}
export const techHalls=[
  // id, centre, dimensions, height, face (+Z or –Z), door waypoint, palette
  ['ib',-52,652,42,32,42,-1,-52,632,'glass'],
  ['rb',103,644,46,17,34,-1,103,632,'terrace'],
  ['t1',132,655,10,40,22,-1,124,655,'gallery'],
  ['au',109,669,22,14,12,-1,96,669,'theatre'],
  ['t4',107,691,54,13,24,1,107,701,'gallery'],
  ['ad',24,688,30,20,22,-1,24,674,'civic'],
  ['lib',86,663,16,14,20,1,86,674,'glass'],
  ['e2',-47,721,75,16,24,-1,-47,709,'engine'],
  ['e1',94,721,60,16,24,1,94,733,'engine'],
  ['ma',-24,754,20,40,26,-1,-37,754,'fins'],
  ['t2',-74,754,19,40,20,-1,-61,754,'gallery'],
  ['third',-52,756,12,18,6,-1,-52,743,'diner'],
  ['ee',-54,804,36,24,26,-1,-54,787,'engine'],
  ['btc',-20,816,26,20,24,-1,-20,801,'green'],
  ['tr',258,666,24,62,44,-1,258,632,'tower'],
  ['ia',258,712,21,24,30,1,258,728,'glass'],
  ['s',166,748,46,28,16,-1,166,729,'forum'],
  ['t3',154,780,28,20,20,-1,154,766,'gallery'],
  ['gym',224,754,40,28,16,-1,224,735,'vault'],
  ['guest',184,796,26,20,26,-1,184,781,'fins'],
  ['guest1',89,816,15,22,22,-1,89,800,'fins'],
  ['d1',113,816,27,22,23,-1,113,800,'dorm'],
  ['d2',20,812,32,22,23,-1,20,796,'dorm'],
  ['d3',62,816,32,22,23,-1,62,800,'dorm']
].map(([id,x,z,w,d,h,side,u,v,design])=>({id,x,z,w,d,h,side,u,v,design,label:S[id],cross:crossDoors[id]??0}))
export const techWings=[
  {id:'ib',x:-66,z:680,w:14,d:24,h:28},
  ...[-1,1].map(s=>({id:'e1',x:94+s*25,z:748,w:10,d:38,h:20}))
]
export const techCourts=[
  ['tennis',150,695,11.5,24],['tennis',166,695,11.5,24],
  ['basketball',202,695,14,27],['basketball',224,695,14,27],
  ['volleyball',180,719,18,9],['volleyball',201,719,18,9],['volleyball',222,719,18,9]
].map(([id,x,z,w,d])=>({id,x,z,w,d,label:S[id]}))
export const techPlazas=[
  ['ntust',24,636,29,4],['fountain',24,662,20,14],['eastGate',166,829,12,2],['back',-38,829,12,2],
  ['pool',234,793,50,20],['rostrum',187,676,16,4],
  ['field',track.x,track.z,track.straight+2*track.r,2*track.r],
  ['waffle',150,725,6,4]
].map(([id,x,z,w,d])=>({id,x,z,w,d,label:S[id]}))

export const techPOIs=[
  ['ntust',24,636],['fountain',24,653],['eastGate',166,827],['back',-38,827],
  ...techHalls.map(({id,u,v})=>[id,u,v]),
  ['field',track.x,track.z],['rostrum',187,673],['tennis',158,711],['basketball',213,711],
  ['volleyball',201,726],['pool',262,793],['waffle',150,729],['post',181,730],
  ['canteen',155,730],['coffee',251,632],['store',53,800],['tea',71,800]
].map(([id,x,z])=>({id,name:S[id],x,z}))

// The same centrelines drive the paving and the unblocked walking corridors.
// Keep the eastern courts and the pool linked to the teaching halls.
export const promenades=[
  [-42,694,90,6],[-9,654,28,5],[-6,666,5,55],[-50,671,5,6],[-55,691,6,28],
  [43,673,13,5],[44,663,4,15],[36,689,4,26],
  [24,672,14,6],[24,735,30,52],[-37,754,6,47],[124,666,4,24],[64,655,5,12],[124,655,6,4],[4,742,5,66],[45,742,5,66],[24,739,40,5],[-45,730.2,87,2.2],[-87,719,3.5,26],[-5,719,5,26],[-43,752,4,42],[-61,752,4,42],
  [-49,788,69,4],[-20,798,4,16],[95,772,63,5],[79,751,4,41],[109,751,4,41],[94,736,30,4],
  [85,674,16,4],[96,679,40,4],[96,669,2,31],[166,814,6,46],[151,795,29,4],[149,827,34,3],
  [187,711.5,106,4],[138,701.5,4,53],[187,695.5,6,33],[187,680,103,2],
  [239,681,4,92],[187,727,109,5],[195,752,5,44],
  [214,776,115,5],[266,782,6,70],[183,782,4,7],
  [204,794,4,36],[234,812,66,10],[205,793,5,2],[270.5,793,20,2],
  [159,766,64,4],[3,828,64,4],[-64,824,48,5],[-38,807,4,37],
  [61,793,130,5],[20,793,5,16],[62,799,5,10],[104,799,5,10],[89,799,4,10],[113,799,4,10]
]

// Keep the principal paths through plazas, sports fields and arcade entries
// unobstructed when the citywide planting and furniture pass runs.
export const campusReserves=[
  ...techCourts,...techPlazas,
  ...promenades,
  [187,653,102,42],[234,793,56,25],[24,657,32,44],[94,750,39,37],[166,829,9,19],[43,649,12,19],
  [256,631.5,24,2],[86,636,12,12],[166,729,48,10],[72,624,9,116],[96,732,6,4],[-38,822,4,15],
  [-16,831,43,1.8],[158,709,30,4],[213,709,39,4],[202,726,65,4],
  [187,676,24,6],[158,681,30,4],[213,681,39,4],[241,793,80,4],
  [167,766,65,3],[179,781,90,3],[101,662,43,3],[80,646,3,47],
  [38,677,38,3],[43,655,26,3],[166,731,75,3],[55,730,30,3],
  [-62,827,54,2],[92,685,2,42],[18,670,81,3],[24,703,30,5],
  [-61,744,68,3],[-85,747,26,3],[-24,726,3,44],[-20,790,2,22],[104,768,2,23],
  [20,789,3,22],[71,789,3,22],[62,789,3,22],[104,789,3,22],[89,800,80,2],[194,756,3,54],
  [138,729,18,3],[137,703,22,4],[213,696,4,35],[-55,788,4,16],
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
    const awning=hall.cross?build(x+hall.cross*(w/2+1),z,2,11,.38,5.25,metal):build(x,entryZ+side*depth/2,Math.min(w-.6,id==='s'?42:id==='tr'?9.2:17),depth,.38,
      design==='diner'?3.6:id==='s'||design==='dorm'?4.1:5.5,slate)
    const posts=[]
    if(!hall.cross)for(const s of both){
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
    if(id==='btc'){
      // The sloping roof and projecting sail share the same section samples.
      const sails=Array.from({length:18},(_,i)=>{
        const t=i/17,u=x+(t-.5)*w*17/18,v=entryZ,base=11.5
        const top=24.3+9.6*Math.pow(t,2.6),depth=.55+2.14*Math.sin(t*Math.PI)
        const skin=model(u,v-depth/2,w/18,depth,top-base,base,metal)
        const cap=model(u,v+1.35,w/18,2.7,top-h,h,metal)
        return {skin,cap,top,depth}
      })
      feature('sail',x,z,{sails})
    }
    if(id==='ib'){
      for(const t of both)build(-78+t*3.4,z,.28,24,1.1,0,metal)
      feature('parking',-78,z,{b:model(-78,z+12.25,7,.5,3.5,0,slate)})
    }
    feature('techHall',x,z,{...hall,b,volumes,awning,posts})
  }
  // Glazed links over the public aisles, with clearance for pedestrians.
  for(const [x,z,w,d] of [[-49,739,31,3.8],[-69,783,8,18],[109,657.25,7,9.5]]){
    const b=model(x,z,w,d,3,6,metal)
    feature('galleryLink',x,z,{b})
  }
  for(const {x,z,w,d,h,id} of techWings){
    const b=model(x,z,w,d,h)
    blocks.push(b)
    feature('returnWing',x,z,{id,b})
  }
  // Shallow courtyard rill, with raised stone seats along the banks.
  for(const s of both)build(94+s*8,751,.65,14,.47,0,stone)
  feature('garden',94,751)
  for(const [x,z,w,d] of [[126.5,647,1,4],[111,705.25,4,15.5]]){
    const b=model(x,z,w,d,3.6,6.6)
    feature('skyLink',x,z,{b})
  }
  for(const s of both){
    build(24+s*12,636,2.5,4,9.4,0,slate)
    const booth=model(24+s*8.8,636,3.3,4,3.1,0,stone)
    build(booth.x,636,3.65,4.5,.32,3.1,slate)
    build(24+s*6.6,635,.34,.42,1.12,0,metal)
    build(24+s*5.2,635,2.46,.14,.16,.96,cream)
    build(166+s*5,829,1,1.5,4.6,0,slate)
    build(-38+s*5,829,1,1.5,4.6,0,slate)
  }
  feature('gates',24,636,{b:build(24,636,29,4,2.6,9.4,slate)})
  feature('rearGate',166,829,{b:build(166,829,12,2,1.3,4.6,slate)})
  feature('rearGate',-38,829,{b:build(-38,829,12,2,1.3,4.6,slate)})
  // Only the seat is solid at rim height. In the basin the water covers
  // the ankles and shins. The pedestal and the rim have separate contacts.
  const basin=model(24,662,20,14,.19,0,stone)
  basin.cuts=[];basin.rim=[]
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,t=a+Math.PI/24
    const len=Math.hypot(Math.cos(t)/10,Math.sin(t)/7)
    const nx=Math.cos(t)/10/len,nz=Math.sin(t)/7/len
    basin.rim.push([24+10*Math.cos(a),662+7*Math.sin(a)])
    basin.cuts.push({nx,nz,k:24*nx+662*nz+Math.cos(Math.PI/24)/len})
  }
  for(let i=0;i<24;i++){
    const a=basin.rim[i],b=basin.rim[(i+1)%24]
    const inner=([x,z])=>[24+(x-24)*.89,662+(z-662)*.89]
    const rim=[a,b,inner(b),inner(a)]
    // The radial midpoint keeps the bounding box centred on the actual
    // seat. Exact cut planes below still define both sides of each lip.
    const cx=24+((a[0]+b[0])/2-24)*.945,cz=662+((a[1]+b[1])/2-662)*.945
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
  model(24,662,2,2,5.85,.19)
  feature('fountain',24,662,{b:basin})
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
  for(const [x,z,side] of [[144,635,1],[230,635,1],[144,671,-1],[230,671,-1],[176,682,1],[234,682,1]]){
    build(x,z,.55,.55,15,0,slate)
    const b=build(x,z,5,.74,2.2,15,metal)
    feature('flood',x,z,{b,side})
  }
  const stage=techPlazas.find(p=>p.id==='rostrum')
  for(let i=0;i<5;i++)build(stage.x,stage.z-1.75+i*.5,stage.w,.5,(i+1)*.2,0,stone,'step')
  build(stage.x,stage.z+1.25,stage.w,1.5,1.2,0,stone,'step')
  for(const s of both)build(stage.x+s*7.5,stage.z+1.5,.4,.4,4.5,1.2,metal)
  const roof=build(stage.x,stage.z,17,5,.37,5.7,slate)
  build(stage.x-10,stage.z+1.5,.22,.22,11,0,slate)
  feature('rostrum',stage.x,stage.z,{b:roof})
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
  // Keep all 50 metres inside the coping. A shallow floor lets players
  // wade and jump back onto either deck. Depth and lanes are gameplay choices.
  const {x:px,z:pz,w:pw,d:pd}=pool
  const water=model(px,pz,pw,pd,.008)
  const surface=.449,lanes=8,rail=.55,gate=2.2,span=pd/2+1.45-gate/2
  for(const s of both){
    model(px+s*(pw/2+.1),pz,.2,pd+.4,.548)
    model(px,pz+s*(pd/2+.1),pw,.2,.548)
    fence(px,pz+s*(pd/2+1.5),pw+3,.1,1.12)
    for(const t of both){
      fence(px+s*(pw/2+1.5),pz+t*(gate+span)/2,.1,span,1.12)
      // Separate handrails leave the full centre of each gate open.
      model(px+s*(pw/2+.38),pz+t*rail,.35,.08,1.24)
    }
  }
  for(let i=0;i<lanes;i++)build(px-pw/2-.65,pz+pd*((i+.5)/lanes-.5),.72,.7,.78,0,cream)
  feature('pool',px,pz,{...pool,b:water,surface,lanes,rail})
  // Split at the renderer's 128 m cell boundaries. The asphalt, sidewalks
  // and shallow paths are all drawn over this low turf, using one material.
  for(const [x0,x1] of [[-88,0],[0,128],[128,256],[256,280]]){
    for(const [z0,z1] of [[631,640],[640,768],[768,830]]){
      feature('lawn',(x0+x1)/2,(z0+z1)/2,{w:x1-x0,d:z1-z0})
    }
  }
  feature('plaza',24,657)
  for(const [x,z,w,d] of promenades){
    feature('promenade',x,z,{w,d})
  }
}
