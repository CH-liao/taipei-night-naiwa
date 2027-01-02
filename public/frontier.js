import {terrace} from './exploration.js'
import {districts} from './district-upgrade.js'
import {nearScenic,layScenic} from './scenic-roads.js'
import {airportGates,secureAirfield,baseGates,secureBase} from './songshan-perimeter.js'
import {west,wetAt,island,limit,mouth,left} from './world-coast.js'

const {sin,cos,abs,min,max}=Math
const fade=n=>max(0,min(1,n))
export const baseApron=[410,580,820,980,1160,1340].map((x,i)=>({x,z:-1285,yaw:Math.PI,name:'空軍基地 A'+(i+1)+' 戰機坪'}))
export const viaductY=x=>8*fade(min(x-960,1440-x)/96)
export const spurY=z=>8*fade((96-abs(z))/85)
export const spurs=[{x:1140,side:1},{x:1260,side:-1}]
export const cutY=z=>-8*fade(min(z-96,432-z)/80)
export const inCut=(x,z)=>abs(x-1200)<10&&z>96&&z<432
// The 16 m freight road and its shoulders are level. Blend back into
// the existing ridge before the switchbacks, without lifting the road mesh.
export function ridgeHeight(x,z){
  const flat=fade((x-800)/160)
  return Math.min((x-576)*.22,(z-528)*.21,77)*(1-flat*(1-fade((z-542)/88)))
}
export function extensionHeight(x,z){
  const h=naturalHeight(x,z)
  return z>1520&&x>1100||x< -800&&z< -1540?terrace(x,z,h):h
}
function naturalHeight(x,z){

  if(x>576&&z>528){
    const a=fade(max(x-1000,z-1000)/220)*fade((x-576)/110)*fade((z-542)/96)
    return ridgeHeight(x,z)+fade((z-1456)/440)*fade((x-602)/440)*(78+28*sin(x/130))+a*(9*sin(x/86)+7*cos(z/60)+4*cos(x/48+z/65))
  }
  if(x< -576&&z< -480){
    const spa=fade((-z-1500)/132)*fade((-x-640)/112)*fade((x+982)/70)
    return 36*spa+(1-spa)*min((-x-576)*.135,(-z-480)*.11,36)*(1+.08*sin(x/54)*cos(z/60))*fade((x+1080)/80)
  }
  return 0
}
export const waypoints=[
  ...[...airportGates,...baseGates].map(p=>[p.name,p.x,p.z,'車行入口']),
  ['海軍港區',-1070,650,'軍港'],['西岸觀潮台',-1070,-240,'海岸'],['南堤沙灘',-704,1096,'海岸'],
  ['北嶺溫泉街',-832,-1120,'山城'],['雲杉林道',-704,-1408,'山城'],
  ['北環物流園',0,-1120,'工業'],['夜線空軍基地',720,-1104,'航空'],
  ['飛行訓練跑道',1220,-1360,'航空'],['軍用機堡',1300,-1104,'航空'],
  ['松山東航廈',1080,-736,'航空'],['東環交流道',1440,0,'交通'],
  ['雙層隧道北口',1200,96,'交通'],['雙層隧道南口',1200,432,'交通'],
  ['南港重工東廠',1320,336,'工業'],['象山雲海台',1376,1248,'山城'],
  ['象山折返彎',1310,645,'山城'],['北投湯屋巷',-927,-1246,'山城'],
  ['南郊運動公園',192,1248,'公園'],['南濱林蔭道',0,1408,'海岸']
].map(([name,x,z,use])=>({name,x,z,use,tag:true}))
export function frontierRegion(x,z){
  let tag='home',name='南郊新城'
  if(wetAt(x,z)){tag='sea';name='夜線外海'}
  else if(x<west){tag='islet';name='白塔島'}
  else if(x< -1000){tag='naval';name=z>350?'海軍港區':'西岸公路'}
  else if(x>576&&z>528){tag='mountain';name='象山高地'}
  else if(x< -576&&z< -480){tag='hills';name='北投山城'}
  else if(z< -1000){tag='base';name=x>280?'夜線空軍基地':'北環物流園'}
  else if(z<=-710&&z>=-982&&x<=1464){tag='airport';name='松山東航廈'}
  else if(x>1000){tag='industry';name=z<120?'東環交流道':'南港重工東廠'}
  else if(x< -200){tag='beach';name='南堤沙灘'}
  return {tag,name,x,z}
}

// Install after legacy allocations so the seed stream, supply keys and
// existing placement constraints on the original four square km stay stable.
export function buildFrontier({road,solid,terrain,decor,crossesRoad,solids,regionRoads},extend){
  const add=(x,z,w,d,h,base,paint,style='outer')=>{
    const b=solid(x,z,w,d,h,base,style)
    b.paint=paint
    return b
  }
  const art=(part,x,z,y=terrain(x,z),extra={})=>decor.push({kind:'frontier',part,x,z,y,...extra})
  const line=(x,z,u,v,w=15,t='artery')=>road(x,z,u,v,w,t)
  const street=(z,a,b,w)=>line(a,z,b,z,w)
  const avenue=(x,a,b,w)=>line(x,a,x,b,w)
  avenue(-1070,-1456,1120,18)
  for(const z of [-1408,-1120,-960,-672,-480,-240,0,336,528,720,840,960,1096])
    street(z,-1070,z< -1000?-256:z===1096?-256:-960,15)
  for(const x of [-960,-832,-704,-576,-448,-256])avenue(x,-1408,-960)
  for(const x of [-960,-704,-448,-256])avenue(x,960,1096)
  // Eastern highway has both a flyover and surface routes around the ramps.
  // Separate the airside service lanes from the roads around the fence.
  for(const x of [1080,1200,1320,1440]){
    avenue(x,-960,-736,18)
    avenue(x,-624,x===1200?96:528,18)
  }
  avenue(950,-960,-940,15)
  street(-1008,192,1480,16)
  avenue(1480,-1008,-624,16)
  street(-624,960,1480,16)
  // Three former west-side through streets now terminate at the public
  // service strip. Keep the original approach to the supply lockers.
  for(const r of regionRoads)if(r.x1===192&&r.x2===288&&[-960,-864,-768].includes(r.z1)){
    r.x2=240
    art('deadEnd',247,r.z1,0,{label:'機場圍界　請走南門'})
  }
  secureAirfield(add,art)
  secureBase(add,art)
  avenue(1200,432,528,18)
  for(const z of [-960,-736,-576,-384,-192,-96,96,192,336,432,528])
    street(z,z< -672?950:960,1440,16)
  line(960,0,1440,0,22,'flyover')
  for(const {x,side} of spurs){
    line(x,0,x,96*side,14,'slip')
    for(let i=16;i<86;i+=10)for(const s of [-1,1])
      add(x+6.91*s,i*side,.33,10,1.62,spurY(i)-.54,0x6b7f88)
  }
  line(1200,96,1200,432,19,'underpass')
  for(const x of [1104,1200,1296])add(x,0,96,22,.91,7.09,0x506275,'deck')
  for(let x=978;x<1429;x+=12){
    const y=viaductY(x)
    for(const s of [-1,1])if(!spurs.some(k=>k.side===s&&abs(x-k.x)<12))add(x,s*10.83,12,.34,1.56,y-.52,0x596874)
    if(x>1060&&x<1340&&!spurs.some(k=>abs(x-k.x)<12)&&abs(x-1200)%120>22&&abs(x-1200)%120<98&&x%36===30)
      add(x,0,3,9,7.09,0,0x73808a)
  }
  for(const s of [-1,1]){
    for(const z of [152,264,376])add(1200+s*10.3,z,.6,112,8,-8,0x576575)
  }
  for(const z of [216,312]){
    add(1200,z,20,88,.86,-.86,0x43495a,'deck')
    art('bore',1200,z,-8)
  }
  for(const z of [-96,96,432])art('gantry',1200,z,0,{label:z===96?'↓  東環隧道  SOUTH':z===432?'↑  松山空港  NORTH':'東環快速  E1'})
  // Northern apron and its own runway, away from the working civilian gates.
  for(const z of [-1440,-1120])street(z,-96,192,18)
  for(const x of [-96,0,192])avenue(x,-1440,-960)
  for(const x of [288,720,1080,1440])avenue(x,-1360,x===288||x===720?-1104:-1008,18)
  street(-1104,288,1440,18)
  line(192,-1120,288,-1120,18)
  line(288,-1360,1440,-1360,30,'airstrip')
  line(288,-1248,1440,-1248,18,'taxiway')
  for(const x of [0,192,384,576])avenue(x,960,1408)
  for(const z of [1088,1248,1408])street(z,-60,576)
  // A grade-continuous ridge loop. Each landing links into the next
  // switchback and the original overlook trail at x=634.
  for(const z of [1008,1120,1248,1376,1456])line(634,z,1376,z,12,'ridge')
  for(const x of [634,1008,1376])line(x,x===634?960:528,x,1456,12,'ridge')
  for(const z of [648,788,928])line(950,z,1008,z,12,'ridge')
  for(const z of [578,718,858])line(1008,z,1376,z,12,'ridge')
  line(576,1248,634,1248,12,'ridge')
  // Old dead ends now cross the expansion. Relocate their lamps, keeping
  // the same signal IDs for saved world changes and the rendering index.
  for(const b of solids)if(b.style==='streetPole'&&(b.x>947||b.z>950)&&crossesRoad(b.x,b.z,.32)){
    const east=b.x>960
    for(const delta of [-14,14,-22,22,-30,30]){
      const x=b.x+(east?0:delta),z=b.z+(east?delta:0)
      if(crossesRoad(x,z,.32)||solids.some(k=>abs(x-k.x)<k.w/2+.4&&abs(z-k.z)<k.d/2+.4))continue
      Object.assign(b,{x,z,base:terrain(x,z)})
      break
    }
  }
  const site=(part,x,z,w,d,h,paint,label,base=terrain(x,z))=>{
    const doorY=part==='lodge'?terrain(x,z+d/2+.2):base
    const pad=part==='lodge'?Math.min(base,doorY,...[-1,1].flatMap(i=>[-1,1].map(j=>terrain(x+i*w/2,z+j*d/2)))):base
    add(x,z,w,d,h+(base-pad),pad,paint)
    art(part,x,z,base,{w,d,h,paint,label,doorY})
    if(part==='mill')for(const s of [-1,1]){
      add(x+s*18,z,4.25,4.25,18.5,base+h,0xb76c52).hidden=true
      for(const k of [-1,1]){
        const u=x+s*23,v=z+k*33
        if(crossesRoad(u,v,4))continue
        add(u,v,6.4,6.4,8,0,0x969b9d).hidden=true
        art('silo',u,v,0)
      }
    }
    if(part==='tower')add(x,z,w*1.14,d*1.14,3.4,base+h,0x225267).hidden=true
    if(part==='lodge'){
      const beds=[],face=z+d/2
      for(const s of [-1,1]){
        const u=x+w*.35*s,v=face+2,y=terrain(u,v)
        const bed=add(u,v,w*.25,2.3,1.95,y,0x674134,'flowerBox')
        bed.hidden=true
        beds.push({x:u,y,z:v,w:bed.w})
        for(let j=0;j<4;j++){
          const px=x+s*(4+3*j),pz=face+4
          if(crossesRoad(px,pz,.4))continue
          const pole=add(px,pz,.16,.16,2.92,terrain(px,pz),0x442923,'streetPole')
          pole.signal=pole.post='garden-'+x+'-'+z+'-'+s+'-'+j
          pole.garden=true
        }
      }
      art('garden',x,z,base,{w,d,beds})
    }
    if(part==='depot'&&z< -1000)art('loading',x,z,base,{w,d})
  }
  // Four pairs of open aircraft shelters. Keep the central bay navigable.
  function hangar(x,z,label){
    for(const s of [-1,1])add(x+28*s,z,1.2,48,16,0,0x445763)
    add(x,z+23,56,1.3,16,0,0x425361)
    add(x,z,58,49,1,16,0x586875)
    art('hangar',x,z,0,{label})
  }
  for(const [i,x] of [388,496,604,816,924,1032,1190,1310].entries())hangar(x,-1176,'H · 0'+(i+1))
  for(const {x,z} of baseApron)art('hardstand',x,z,0)
  for(const x of [368,648,898,1138,1390]){
    for(const s of [-1,1])art('threshold',x,-1360+s*17,0,{s})
  }
  for(const x of [1080,1200,1320,1440])art('taxi',x,-944,0)
  for(const x of [310,695,1260,1400])for(const s of [-1,1]){
    const z=-1044+s*13
    if(crossesRoad(x,z,6))continue
    add(x,z,8,8,10,0,0x969b9d).hidden=true
    art('silo',x,z,0)
  }
  for(const x of [468,862,1247])site('tower',x,-1048,14,14,31,0x596570,'空軍基地')
  for(const x of [360,544,928,1160,1352])site('depot',x,-1445,88,46,12,0x59655f,'航材庫')
  for(const [i,x] of [1020,1140,1260,1380,1020].entries())art('liner',x,i===4?-880:i===1?-766:-776,0,{index:i})
  site('terminal',1140,-840,70,122,14,0x375465,'松山  EAST')
  for(const x of [1260,1380])hangar(x,-837,'EAST')
  for(const z of [-672,-464,-300,-144,240,388,480]){
    for(const x of [1020,1140,1260,1380]){
      if(z===-672&&x===1020)continue
      const heavy=z>128
      site(heavy?'mill':z< -400?'depot':'tower',x,z,heavy?65:z< -400?40:52,heavy?52:44,heavy?17:z< -400?14:42+(x/4)%32,
        heavy?0x5c6263:0x395366,heavy?'南港鋼業':z< -400?'航空貨站':'EAST')
    }
  }
  // Navy yards, container lanes, crane pylons, floodlights and shoreline.
  for(const z of [390,478,600,674,780,905]){
    add(-1094,z,4,5,23,0,0xba572f)
    add(-1097,z,33,2,2,22,0xe87c32)
    art('crane',-1094,z,0)
    site('depot',-1018,z,58,42,12,0x395765,'海軍船塢')
  }
  for(const z of [536,816,-240]){
    art('quay',-1102,z,0,{label:z<0?'望海渡口':'海軍港區'})
  }
  for(const z of [-360,-148,74,220])site('depot',-1018,z,50,62,12,0x506577,'西岸貨棧')
  for(let i=0;i<24;i++){
    const length=(mouth+limit)/24
    art('seaWall',west,-limit+length*(i+.5),0,{length})
  }
  for(let i=0;i<15;i++)art('sandbank',west+(i+.5)*(left-west)/15,mouth-12,0,{shoreZ:mouth})
  art('islet',island.x,island.z,0,island)
  site('beacon',island.x,island.z,9,9,33,0xe7d9c4,'白塔島')
  for(const x of [-944,-832,-624,-512,-352])art('beach',x,1135,0)
  for(const x of [-882,-570,-350])site('lodge',x,1042,56,22,8,0xa66a49,'南堤會館')
  // Dense but deterministic C-shaped blocks leave courtyard space.
  for(const z of [-1330,-1216,-1040]){
    for(const x of [-896,-770,-646,-512,-364,-38,82]){
      if(z===-1040&&x> -96)continue
    const inn=x< -576
      site(inn?'lodge':'depot',x,z,inn?36:55,inn?24:40,inn?9:16,inn?0x9d6e52:0x4b5f78,inn?'雲湯別館':'北環倉儲')
    }
  }
  for(let i=0;i<24;i++){
    const x=36+i%3*192+(i%2)*88,z=1028+Math.floor(i/6)*115
    if(!crossesRoad(x,z,27))site('loft',x,z,34,32,16+i%5*5,0x786959,'南濱社區')
  }
  for(const [x,z] of [[1052,655],[1270,938],[744,1308],[1104,1185],[1440,1320]])
    site('lodge',x,z,30,20,8,0x864d33,'山林小屋')
  art('lookout',1320,1278,terrain(1320,1278))
  for(const x of [1314,1326])for(const z of [1275,1281])
    add(x,z,.5,.5,7.2,terrain(1320,1278)-2.6,0x815638)
  for(let i=0;i<16;i++){
    const x=1320+i%2*13,z=1267+Math.floor(i/2)*4
    if(!crossesRoad(x,z,1))art('trail',x,z,terrain(x,z))
  }
  for(const z of [443,568,739,871]){
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const x=-1038+i*19,v=z+4*j
      if(crossesRoad(x,v,6)||solids.some(b=>abs(b.x-x)<b.w/2+6&&abs(b.z-v)<b.d/2+1.6))continue
      const count=1+(i+j+z)%3
      for(let k=0;k<count;k++){
        add(x,v,11.9,2.55,2.65,k*2.65,[0x7d3532,0x336f72,0xc19148,0x435978][(k+j+z)%4])
        art('cargo',x,v,k*2.65)
      }
    }
  }
  for(const z of [367,509,642,765,886,952]){
    add(-1084,z,.38,.38,17,0,0x505e68)
    art('floodlight',-1084,z,0)
  }
  for(let i=0;i<32;i++){
    const x=-1090+i*27
    art('walk',x,1118,0)
  }
  // Yard stacks break long sight lines while preserving two truck lanes.
  for(const z of [413,455,573,695,758,932]){
    for(const [i,x] of [-1089,-1042,-1022,-1002].entries()){
      const v=z+(x===-1089?0:z===413||z===695||z===932?6:-6)
      // Keep the marked truck lanes, leaving the earlier stack in an occupied bay.
      if(solids.some(b=>b.w===11.9&&b.d===2.55&&abs(x-b.x)<b.w&&abs(v-b.z)<b.d))continue
      const count=1+(i+z)%3
      for(let j=0;j<count;j++){
        add(x,v,11.9,2.55,2.65,j*2.65,[0xc45b37,0x476981,0x956632,0x347068][(i+j+z)%4])
        art('cargo',x,v,j*2.65)
      }
    }
  }
  for(const x of [636,976,1370])art('radar',x,-1444,0)
  for(const z of [-1160,-862,-530,-264,90,480,876,1032,1350]){
    const x=z>1160?-94:-221
    art('greenway',x,z,0)
  }
  art('court',278,1310,0)
  for(const x of [235,321])for(const z of [1285,1335])add(x,z,.23,.23,12,0,0x455464).hidden=true
  art('spire',528,-131,214,{w:23.6,h:24})
  for(const z of [-1104,-736,192,528,1088,1408])for(let x=z>1000?24:1000;x<(z>1000?565:1440);x+=48){
    const v=z+11
    if(!crossesRoad(x,v,1)&&!solids.some(b=>abs(x-b.x)<b.w/2+1&&abs(v-b.z)<b.d/2+1)){
      art('lamp',x,v,terrain(x,v))
      add(x,v,.18,.18,6.2,terrain(x,v),0x4d5f68)
    }
  }
  // Keep tiered and offset roofs attached to their actual building plans.
  art('library',241,516,19.2)
  for(const b of [...solids]){
    if(b.style==='factory'&&b.base===8&&b.h>=4&&b.w>=14&&b.d>=14)art('plant',b.x,b.z,b.base+b.h,{w:b.w,d:b.d})
  }
  for(const a of [...decor])if(a.kind==='campus'&&a.w>=10&&a.d>=9&&a.h>=6)
    art('solar',a.x,a.z,(a.y||0)+a.h,{w:a.w,d:a.d})
  for(const a of decor)if(a.kind==='frontier'&&a.part==='liner'){
    const n=1
    // The main wheels are visible under both parked aircraft models.
    for(const side of [-1,1])add(a.x,a.z+side*2*n,1.27*n,.52*n,2.25*n,0,0x25292d).hidden=true
    for(const [w,d,h,base] of [[32,3,3,1.4],[6,20,.65,2.2]])
      add(a.x,a.z,w*n,d*n,h*n,base*n,0xd0d6d7).hidden=true
  }
  layScenic(art,terrain,add,crossesRoad)
  districts({add,art,terrain,site,island,solids,crossesRoad,decor})
  let seed=3927
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const lookout=(x,z)=>abs(x-1320)<16&&abs(z-1278)<15
  const lots=solids.filter(b=>b.style==='outer')
  extend?.()
  // Low-poly forest patches share the existing terrain buffer. Keep each
  // trunk in the wall index, outside road shoulders and occupied lots.
  const cedars=[]
  for(let i=0;i<370;i++){
    const north=i%4===0
    const u=north?-969+352*random():623+850*random()
    const v=north?-1470+409*random():579+879*random()
    for(let j=0;j<7;j++){
      const x=u+(random()-.5)*36,z=v+(random()-.5)*36
      if(lookout(x,z)||nearScenic(x,z)||abs(x)<1010&&abs(z)<1010||crossesRoad(x,z,7)||
        lots.some(b=>abs(x-b.x)<b.w/2+6&&abs(z-b.z)<b.d/2+6))continue
      const y=terrain(x,z),h=5+9*random()
      if(cedars.some(b=>abs(x-b.x)<.42&&abs(z-b.z)<.42))continue
      art('cedar',x,z,y,{h,seed:i+j})
      cedars.push(add(x,z,.42,.42,h*.65,y,0x493c2e))
    }
  }
  for(let i=0;i<3300;i++){
    const x=-1095+2580*random(),z=-1488+2976*random()
    if(lookout(x,z)||nearScenic(x,z)||abs(x-278)<49&&abs(z-1310)<34||abs(x)<1006&&abs(z)<1006||wetAt(x,z)||x>200&&z< -560||x>980&&z<528||x< -995&&z>340||crossesRoad(x,z,4))continue
    if(lots.some(b=>abs(x-b.x)<b.w/2+3&&abs(z-b.z)<b.d/2+3))continue
    const y=terrain(x,z),scale=.85+random()*.62
    const r=.16*scale
    const base=min(y,terrain(x-r,z-r),terrain(x-r,z+r),terrain(x+r,z-r),terrain(x+r,z+r))
    const backing=solid(x,z,2*r,2*r,2.5*scale,base,'treeTrunk')
    decor.push({kind:'tree',x,z,y:base,scale,backing,planted:true,outer:true})
  }
}
