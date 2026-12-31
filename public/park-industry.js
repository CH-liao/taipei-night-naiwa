// Authored yards fit the 96 m blocks between the existing portal factories.
// Use the same volumes for contacts, line of sight and streamed artwork.
const {PI,sin,cos,sqrt}=Math
const ticket='星光售票亭',server='南港 AI 運算中心',guard='南港保全',charger='太陽能充電站'
const menus=['焦糖爆米花','星雲棉花糖','星球氣球車','星光紀念品','海鹽爆米花','彩虹棉花糖','炭烤玉米','星空氣泡飲','夜光章魚燒','芒果雪花冰','烤糰子','星砂奶茶','起司熱狗','草莓霜淇淋','星環串燒','銀河冰沙']
const carousel='賽博旋轉木馬'
// Four bell strikes per cycle. Audio and moving jets use room seconds.
export const fountainBeat=Math.PI/6
export const fountainPhase=t=>t/fountainBeat*Math.PI/2
export const parkPrints={
  queue:'購票排隊  ↓',map:'園區導覽',you:'您在這裡',rest:'休息區  •  REST',
  wheel:'摩天輪',train:'雲霄飛車',tower:'自由落體',carousel,
  family:'幼童需陪同',min120:'身高 ≥ 120 cm',min140:'身高 ≥ 140 cm',
  gas:'高壓氣體',fuel:'嚴禁煙火',power:'高壓電',cargo:'NLG • CY',loading:'裝卸作業區'
}
export const parkIndustryLabels=[ticket,server,guard,...menus,...Object.values(parkPrints),charger]

export function installParkIndustry({solid,decor}){
  const reserve=[]
  // Counter, closed back, fascia and side panels leave the actual window open.
  function booth(style,x,z,w,d,h){
    body(style,x,z,w,d,.92,h-.92)
    body(style,x,z-d/2+.09,w-.28,.18,h-2.11,1.19)
    for(const side of [-1,1])body(style,x+side*(w/2-.07),z,.14,d,h-2.11,1.19)
    return body(style,x,z,w,d,1.19)
  }
  function keep(x,z,w,d){reserve.push({x,z,w,d})}
  function feature(part,x,z,b,extra={}){
    const a={kind:'parkIndustry',zone:z>0?'industry':'parkland',part,x,z,y:b?.base??0,b,...extra}
    decor.push(a)
    return a
  }
  function body(style,x,z,w,d,h,base=0){
    const b=solid(x,z,w,d,h,base,style)
    b.hidden=true
    return b
  }
  // Match the twelve facets of the shared cylinder, including the corner cuts.
  function drum(style,x,z,r,h,base=0){
    const b=body(style,x,z,2*r,2*r,h,base)
    b.rim=[];b.cuts=[]
    for(let i=0;i<12;i++){
      const a=i*PI/6,nx=cos(a+PI/12),nz=sin(a+PI/12)
      b.rim.push([x+r*cos(a),z+r*sin(a)])
      b.cuts.push({nx,nz,k:nx*x+nz*z+r*cos(PI/12)})
    }
    return b
  }

  // Each guard is a closed ring of mitred trapezoids on the same 12
  // facets as the drum. The outer edge covers its lip all the way round:
  // a jump cannot clip onto a narrow ledge and launch again from it.
  function guards(deck,style,height){
    const {x,z}=deck,base=deck.base+deck.h,parts=[]
    const r=deck.w/2,depth=.19,c=cos(PI/12),s=sin(PI/12)
    for(let i=0;i<12;i++){
      const angle=PI*(i+.5)/6,nx=sin(angle),nz=cos(angle)
      const u=x+nx*r*c,v=z+nz*r*c,span=2*r*s
      const rim=[]
      for(const [radius,k] of [[r+depth,1],[r-depth,1],[r-depth,-1],[r+depth,-1]]){
        rim.push([x+radius*(nx*c+k*nz*s),z+radius*(nz*c-k*nx*s)])
      }
      const w=2*Math.max(...rim.map(([a])=>Math.abs(a-u)))
      const d=2*Math.max(...rim.map(([,a])=>Math.abs(a-v)))
      const cuts=[[nx,nz,(r+depth)*c],[-nx,-nz,-(r-depth)*c],
        [nz*c-nx*s,-nx*c-nz*s,0],[-nz*c-nx*s,nx*c-nz*s,0]]
        .map(([nx,nz,offset])=>({nx,nz,k:nx*x+nz*z+offset}))
      parts.push(Object.assign(body(style,u,v,w,d,height,base),{angle,span,rim,cuts}))
    }
    return parts
  }

  // Curbside loading bays face each other in pairs. The centreline of
  // each lot stays open all the way to the factory or through the stacks.
  let serial=0
  function stack(x,z,seed){
    const feet=[-1,1].map(s=>body('hoistLeg',x+s*4.27,z,.42,.56,7.8))
    const rig=[-1,1].map(s=>body('hoistCable',x+s*.83,z,.062,.062,1.3,6.5))
    rig.push(body('spreader',x,z,2.53,.75,.25,6.25))
    feature('gantry',x,z,body('hoist',x,z,9.31,3.2,1.2,7.8),{feet,rig})
    for(let lane=0;lane<2;lane++)for(let tier=0;tier<2;tier++){
      const v=z+(lane-.5)*4.48,b=body('freight',x,v,8,3.48,2.68,tier*2.68)
      feature('container',x,v,b,{color:(seed+lane+2*tier)%4,serial:++serial,side:lane?1:-1})
    }
  }
  function tank(x,z,gas){
    const shell=[]
    if(gas){
      // Each band reproduces the section at its midpoint. A low service
      // collar joins the pressure vessel to its concrete plinth.
      shell.push(drum('vesselNeck',x,z,1.56,.62,.85))
      for(let i=0;i<10;i++){
        const r=3.28*sqrt(1-((i-4.5)/5)**2)
        shell.push(drum('gasShell',x,z,r,.656,1.47+i*.656))
      }
    }else shell.push(drum('oilShell',x,z,3,7.2,.85))
    const rig=[-1,1].map(s=>body('vesselFeed',x+s*3.42,z,.24,.24,3.35,.85))
    rig.push(drum('vesselCap',x,z,.705,.41,gas?8.03:8.05))
    const rails=[-1,1].map(s=>body('tankFence',x,z+s*3.72,7.6,.1,1.1))
    feature(gas?'gasTank':'oilTank',x,z,drum('tankBase',x,z,3.55,.85),{shell,rails,rig})
  }
  function plant(x,z,i){
    switch(i%7){
      case 0:case 1:case 2:tank(x,z,i%7===0);break
      case 3:case 4:feature('server',x,z,body('serverPod',x,z,7.8,4.3,4.2),{text:server});break
      case 5:feature('guard',x,z,body('guardBox',x,z,4.2,3.7,3.68),{text:guard});break
      case 6:{
        const feet=[-1,1].map(s=>body('evCharger',x+s*3.36,z,.56,.71,3.9))
        feature('charger',x,z,body('solarCover',x,z,7.9,5.2,.39,3.9),{feet,text:charger})
      }
    }
  }
  let seed=0
  for(const z of [240,384,480])for(const x of [528,624,720,816,912]){
    if(x===720&&z===240)continue // Both heavy-equipment access lanes.
    for(const s of [-1,1]){
      const u=x+s*30.8
      // Dedicated storage sites alternate with cargo hoists and utility bays.
      if(seed%5===2){
        tank(u,z+s*9.2,true)
        tank(u,z+s*18.2,false)
      }else stack(u,z+s*14.3,seed)
      plant(u,z-s*8,seed++)
      const v=z-s*24
      feature('mast',u,v,body('yardLamp',u,v,.3,.3,8.05),{rig:[body('yardLens',u,v,2.52,.76,.29,8.05)]})
      keep(u,z,9.6,49)
    }
  }
  // Parked forklifts face their loads and leave the main haul aisle open.
  for(const [x,z,side] of [[499.76,235,-1],[652.24,245,1],[883.76,235,-1],
    [556.24,389,1],[783.55,379,-1],[595.76,475,-1],[748.24,485,1],[844.24,485,1]]){
    const rig=[body('forkMast',x,z+side*1.23,1.22,.26,2.79),
      body('forkCab',x,z,1.38,1.74,1.34,1.06)]
    for(const s of [-1,1])rig.push(body('forkTine',x+s*.42,z+side*1.98,.16,1.24,.17))
    feature('forklift',x,z,body('liftTruck',x,z,1.61,2.2,1.06),{side,rig})
  }
  // Road-spanning service galleries. Keep the paired maintenance feet
  // outside the pavements and the lower chord above the high-load route.
  for(const z of [240,384,480])for(const x of [576,672,768,864]){
    if(z===240&&(x===672||x===768))continue
    const v=z+(x%192===0?24:-24)
    const feet=[-1,1].map(s=>body('pipeColumn',x+s*15,v,1.1,1.5,8.4))
    feature('pipe',x,v,body('pipeTruss',x,v,31.6,2.6,2.2,8.4),{feet})
  }

  // Use the original gate's lintel, rather than placing a second set of
  // piers in the access lane. The corona has a stepped collision profile.
  const arch=decor.find(a=>a.kind==='rides'&&a.id==='arch')
  const segments=[],h=t=>10.04+5.8*cos(t*PI/16)
  for(let i=-8;i<8;i++){
    const a=h(i),b=h(i+1),x=arch.x+(i+.5)*1.19
    segments.push(body('parkHalo',x,arch.z,1.19,1.16,Math.abs(a-b)+.69,Math.min(a,b)))
  }
  feature('arch',arch.x,arch.z,segments[0],{segments})
  for(const s of [-1,1]){
    const x=-12+s*12
    feature('ticket',x,-693,booth('ticketBooth',x,-693,4.7,3.2,3.9),{text:ticket})
    for(let i=0;i<10;i++){
      const u=-12+s*7,z=-690-8.6*i
      feature('paving',u,z,null,{i})
      if(i%2===0)feature('guide',u+s*1.92,z,body('parkGuide',u+s*1.92,z,.46,.46,1.88),{i})
    }
  }
  keep(-12,-730,22,90)
  // Grounded stanchions divide each ticket window into two clear queues.
  for(const x of [-24,0]){
    const z=-688.92
    const rails=[-1,1].map(k=>body('ticketRail',x+k*1.84,z,.12,3.68,1.04))
    feature('queue',x,z,body('ticketRail',x,z,.12,3.68,1.04),{rails,text:parkPrints.queue})
  }
  for(const [x,z] of [[-26.8,-702.5],[15,-875]]){
    feature('guideMap',x,z,body('parkMap',x,z,3.54,.38,2.88),{text:parkPrints.map})
  }
  for(const [x,z,text] of [[60.5,-785.5,parkPrints.min120],[117,-836.8,parkPrints.min140],[51,-836.8,parkPrints.family]]){
    feature('heightSign',x,z,body('rideScale',x,z,1.38,.22,2.26),{text})
  }
  // The water jets occupy the basin only. The circular rail around the
  // carousel closes off the sweep of the moving saddles.
  const pool=drum('parkPool',50,-811,7.765,.69)
  feature('fountain',pool.x,pool.z,pool,{rails:guards(pool,'fountainRail',1.36)})
  keep(50,-811,22,22)
  const x=83,z=-853
  const crown=[drum('carouselPost',x,z,1.38,3.74,1.15)]
  for(let i=0;i<5;i++)crown.push(drum('carouselCrown',x,z,7.85-1.52*i,i?.54:.86,i?5.21+i*.54:4.89))
  const deck=drum('carouselDeck',x,z,7.75,1.15)
  feature('carousel',x,z,deck,{crown,rails:guards(deck,'carouselRail',1.43),text:carousel})
  keep(x,z,24,24)
  for(const [i,[x,z]] of [[-48,-744],[-35,-762],[5,-815],[123,-824],[121,-884],[26,-882],
    [12,-745],[28,-745],[-44,-820],[-20,-820],[76,-820],[92,-820],[52,-880],[68,-880],[149,-874],[165,-874]].entries()){
    feature('stall',x,z,booth('parkCart',x,z,4.2,2.86,3.6),{i,text:menus[i]})
    keep(x,z+1,6,7)
  }
  // Link the rides, booths, and north gardens with continuous terrazzo.
  // Keep the band below the boarding aprons and the parkway markings.
  for(const [x,z,w,d] of [[-44,-748,44,12],[-44,-762,14,16],[-30,-758,38,10],
    [54,-811,194,11],[24,-816,9,56],[51,-800,11,35],[106,-814,9,56],
    [85,-832,10,40],[85,-886,10,48],[74,-880,129,11],
    [33,-865,11,39],[126,-860,11,49],[121,-894,10,24],[61,-900,110,9],[20,-741,34,10],[-34,-816,44,9],[147,-829,10,38],[157,-870,27,9],[163,-849,9,40]]){
    feature('walkway',x,z,null,{w,d})
  }
  // Interrupted rail sections keep each of the footpaths permeable.
  for(const [x,z] of [[-64,-760],[-36,-738],[29,-868],[59,-868],[110,-861],[133,-861],
    [15,-902],[43,-902],[71,-902],[99,-902],[8,-803],[103,-792],[20,-751],[36,-738],[-52,-812],[-28,-812],[60,-886],[76,-886],[148,-838],[163,-858],[161,-837]]){
    feature('fence',x,z,body('parkFence',x,z,9,.18,1.2))
    if(x===43||x===59||x===99){
      const feet=[-1,1].map(s=>body('shadePost',x+s*4.38,z,.18,.18,1.97,1.2))
      feature('shelter',x,z+1,body('parkShade',x,z+1,9.22,3.7,.24,3.17),{feet,text:parkPrints.rest})
    }
    feature('bench',x,z+1,body('parkBench',x,z+1,3.6,.76,1))
    for(const s of [-1,1]){
      const u=x+s*3.33
      feature('garden',u,z+1,body('flowerBox',u,z+1,2.48,1.14,.63))
    }
    keep(x,z+1,10,4)
  }
  return reserve
}
