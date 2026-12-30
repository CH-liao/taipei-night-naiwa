import {campusReserves,campusPOIs} from './campus.js'
import {districtPaths,streetPaths} from './resident-paths.js'
import {districtShops} from './arena.js'
import {halls} from './arcade.js'
import {rides} from './rides.js'
import {stallPlan} from './market.js'

export const streetLabels=['YouBike 2.0','市區公車 • BUS','公館 • 基隆路','臺大 • 椰林大道','圖書館 →','校園導覽','校園公告','行人優先','冷飲 • DRINKS',...Array.from({length:10},(_,i)=>'P '+String(i+1).padStart(2,'0'))]
const {abs,floor,min}=Math
// A disposable broad phase during map assembly. Keep clearances for both
// simulation routes and the canopy, without searching every building per tree.
function footprints(){
  const grid=new Map()
  function visit(x,z,w,d,insert){
    const right=floor((x+w/2)/24),bottom=floor((z+d/2)/24)
    for(let j=floor((z-d/2)/24);j<=bottom;j++)for(let i=floor((x-w/2)/24);i<=right;i++){
      const key=j*128+i,cell=grid.get(key)
      if(insert){
        if(cell)cell.push(insert)
        else grid.set(key,[insert])
      }else if(cell)for(const b of cell)
        if(abs(b.x-x)*2<w+b.w&&abs(b.z-z)*2<d+b.d)return true
    }
    return false
  }
  function keep(x,z,w,d){visit(x,z,w,d,{x,z,w,d})}
  function path(a,b,width){
    keep((a.x+b.x)/2,(a.z+b.z)/2,abs(b.x-a.x)+width,abs(b.z-a.z)+width)
  }
  return {keep,path,blocked:visit}
}
const zones={
  ntust:[-89,281,631,833],ntu:[-89,281,391,605],cinema:[-830,-450,-190,286],
  office:[385,863,-287,143],beiping:[99,287,-575,-385],industry:[481,959,145,527],
  park:[-89,185,-953,-679],north:[-958,-456,-478,-198],west:[-958,-340,-189,430],
  station:[-86,380,-662,-303],east:[296,956,-660,-289],home:[302,570,531,957],
  southwest:[-955,-337,438,958],south:[-83,286,847,958],arena:[300,478,150,523]
}
// Deterministic integer ordering. Changing an unrelated lot cannot shift
// every subsequent seed as it would with a sequential random generator.
function rank(x,z){
  let n=Math.imul(Math.round(x*16),73856093)^Math.imul(Math.round(z*16),19349663)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  return (n^(n>>>15))>>>0
}
function inZone({x,z},[l,r,n,s]){return x>=l&&x<=r&&z>=n&&z<=s}
const sizes={
  shelter:[5.4,2.1],station:[6.4,2.1],rack:[8.8,2.6],scooters:[5.6,2.25],
  rest:[3.5,.86],power:[1.7,.92],vending:[1.22,.92],board:[2.5,.35],
  guide:[1.12,.39],lamp:[.42,.42],bollards:[3.35,.3],flowers:[3.6,1.2]
}
export function installStreetDetail(env,reserves){
  const {regionRoads,decor,solids,solid,regionAt,supplySites,regionSpawns,circuits,districts,crossesRoad}=env
  const {keep,path,blocked}=footprints()
  for(const {x,z,w,d,base,h} of solids)if(base<9&&base+h>0)keep(x,z,w+.62,d+.62)
  for(const {x,z,w,d} of [...reserves,...campusReserves])keep(x,z,w,d)
  for(const {x,z} of [...regionSpawns,...districts,...campusPOIs,...rides])keep(x,z,4,4)
  for(const {x,z} of districtShops)keep(x,z+2,14,18)
  for(const {cx,cz} of halls)keep(cx,cz+4,43,44)
  for(const row of [...districtPaths(circuits,decor),...streetPaths(decor,regionAt,stallPlan)]){
    const points=row.path??row.walk
    for(const [i,a] of points.entries())path(a,points[(i+1)%points.length],1.7)
  }
  for(const p of supplySites){
    // The generic grid also emits provisional points inside the two
    // custom campuses. Reserve actual campus access, not discarded slots.
    if(!p.expansion&&p.x>-90&&p.x<282&&p.z>435&&p.z<835)continue
    path(p,p.access??p,4)
  }
  for(const a of decor){
    if(a.kind==='tree'||a.part==='palm')keep(a.x,a.z,4.6,4.6)
    if(a.kind==='taxi')keep(a.x,a.z,5.3,5.3)
    if(a.part==='stairs'&&a.area==='office')keep(a.x,-143,5.5,5.5)
  }
  for(const row of [
    [320,-704,128,128],[48,387,75,72],[-48,387,72,68],[43,516,278,29],[-65,594,79,58],[191,592,166,39],[30,532,16,15],[181,516,20,40],[72,624,11,118],
    [-24,596,94,7],[164,590,86,7],[242,597,60,7],[43,-524,62,74],
    [720,240,50,88],[720,-244,54,52],[432,669,55,52],[432,240,85,86],
    [-603,40,6,9],[-640,47,45,64],[146,-515,46,31],[514,-43,20,55],
    [85,-731,184,75],[42,-841,46,13],[126,-838,19,19],[54,-786,32,10],
    [23,653,10,35],[96,722,3,36]
  ])keep(...row)
  // Road caps are square and overlapping. Test the full orientation of a
  // long rack, then check the widest spread of a tree against the actual road.
  for(const {x1,x2,z1,z2,w} of regionRoads)
    keep((x1+x2)/2,(z1+z2)/2,x2-x1+w+.6,z2-z1+w+.6)
  const curbs=[]
  for(const {x1,x2,z1,z2,w,type} of regionRoads){
    if(!['road','campus','oneway','boulevard','parkway'].includes(type))continue
    const across=z1===z2,length=x2-x1+z2-z1
    for(const side of [-1,1])for(const margin of [6,7.6])for(let i=16;i<=length-16;i+=8){
      const off=side*(w*.5+margin)
      const x=x1+(across?i:off),z=z1+(across?off:i)
      curbs.push({x,z,face:-side*(across?1:2),key:rank(x,z)})
    }
  }
  curbs.sort((a,b)=>a.key-b.key)
  const rows={}
  for(const [name,zone] of Object.entries(zones)){
    rows[name]=curbs.filter(o=>inZone(o,zone))
    if(!['ntu','ntust','park','beiping'].includes(name))continue
    const [l,r,n,s]=zone,garden=[]
    for(let x=l+3;x<r;x+=5)for(let z=n+3;z<s;z+=5){
      const key=rank(x,z)
      garden.push({x,z,face:key%2?1:-1,key})
    }
    garden.sort((a,b)=>a.key-b.key)
    rows[name].push(...garden)
  }

  function install(part,p,zone){
    const {x,z,face,key}=p,swap=abs(face)===2
    if(part==='tree'){
      const scale=.92+(key%40)/100
      if(blocked(x,z,4.5,4.5)||crossesRoad(x,z,3.4*scale))return false
      const width=.32*scale
      const backing=solid(x,z,width,width,2.5*scale,0,'treeTrunk')
      decor.push({kind:'tree',x,y:0,z,scale,backing,planted:true})
      keep(x,z,6.8,6.8)
      return true
    }
    const [w,d]=sizes[part]
    if(blocked(x,z,(swap?d:w)+.72,(swap?w:d)+.72)||crossesRoad(x,z,min(w,d)/2))return false
    const s=Math.sign(face),bodies=[]
    function body(u,v,a,b,h,base=0){
      const X=x+s*(swap?v:u),Z=z+s*(swap?-u:v)
      const box=solid(X,Z,swap?b:a,swap?a:b,h,base,'streetDetail')
      box.hidden=true
      bodies.push(box)
    }
    const bikes=part==='rack'?10:part==='station'?6:0
    switch(part){
      case 'rack':case 'station':
        for(let i=0;i<bikes;i++)body((i-(bikes-1)/2)*.81,0,.62,1.9,1.18)
        if(part==='rack'){
          for(const i of [-1,1])body(i*4.16,-.84,.11,.14,2.49)
          body(0,0,w,d,.18,2.49)
        }else body(-2.91,0,.44,.43,2.05)
        break
      case 'shelter':
        body(0,-.91,5.05,.13,2.72)
        body(-2.43,0,.12,1.69,2.72)
        body(.34,-.36,3.92,.54,.51)
        body(0,0,w,d,.21,2.72)
        break
      case 'scooters':
        for(let i=-2;i<=2;i++)body(i*1.01,0,.79,1.9,1.34)
        break
      case 'rest':body(-.39,0,2.56,.73,.91);body(1.42,0,.56,.56,1.03);break
      case 'bollards':for(const i of [-1,0,1])body(i*1.5,0,.19,.19,.88);break
      case 'lamp':body(0,0,.21,.21,5.12);body(0,0,.86,.86,.21,5.12);break
      case 'board':case 'guide':
        for(const i of [-1,1])body(i*(w/2-.12),0,.09,.11,.67)
        body(0,0,w,d,part==='board'?1.35:1.84,.67);break
      default:body(0,0,w,d,{vending:1.98,power:1.51,flowers:.52}[part])
    }
    decor.push({kind:'street',part,x,y:0,z,face,key,zone,bikes,backing:bodies[0],bodies})
    keep(x,z,(swap?d:w)+1.64,(swap?w:d)+1.64)
    return true
  }
  function near(zone,part,x,z){
    const distance=p=>(x-p.x)**2+(z-p.z)**2
    // Stable order within each disjoint ring is the full distance sort's
    // order. Most anchors succeed without sorting the rest of the district.
    let floor=0
    for(const limit of [24**2,72**2,Infinity]){
      const ring=[]
      for(const p of rows[zone]){
        const d=distance(p)
        if(d>=floor&&d<limit)ring.push(p)
      }
      ring.sort((a,b)=>distance(a)-distance(b))
      const found=ring.find(p=>install(part,p,zone))
      if(found)return found
      floor=limit
    }
  }
  for(const [x,z] of [[181,496],[192,536],[181,536],[192,496]]){
    // Mirror the library steps, preserving the path between both wings.
    install('flowers',{x,z,face:z<516?1:-1,key:rank(x,z)},'ntu')||near('ntu','flowers',x,z)
  }
  function fill(zone,part,count){
    for(const p of rows[zone])if(install(part,p,zone)&&!--count)break
  }
  // Long bicycle shelters are placed first, beside the two ends of the
  // avenue and at the library, teaching halls, food court and dormitories.
  for(const [zone,spots] of [
    ['ntust',[[-62,674],[87,674],[5,667],[143,721],[79,792],[-51,827],[245,739]]],
    ['ntu',[[-45,500],[-15,531],[55,503],[130,532],[163,500]]]
  ])for(const [x,z] of spots)near(zone,'rack',x,z)
  for(const [zone,x,z] of [
    ['ntust',-3,635],['ntust',-51,829],['ntu',-74,532],['park',-30,-688],
    ['beiping',141,-468],['station',78,-465],['arena',413,196],['cinema',-638,84],
    ['office',562,-132],['industry',724,195]
  ]){
    near(zone,'station',x,z)
    near(zone,'shelter',x+9,z)
  }
  // Establish tree rows on either side of the walks before the generic
  // curb pass. Never force an anchor through a shop, patrol or road.
  function row(zone,part,face,points){
    for(const [x,z] of points)install(part,{x,z,face,key:rank(x,z)},zone)
  }
  const along=(start,count,step,at)=>Array.from({length:count},(_,i)=>at(start+i*step))
  for(const side of [-1,1]){
    row('ntust','tree',1,[
      ...along(-78,8,10,x=>[x,685+side*7.2]),
      ...along(714,6,10,z=>[73+side*6.6,z]),
      ...along(638,4,9,z=>[20+side*18.5,z]),
      ...along(211,7,10,x=>[x,776+side*6.2])
    ])
    row('ntust','flowers',side,along(6,5,10,x=>[x,739+side*4.7]))
    row('ntust','lamp',1,along(639,3,13,z=>[20+side*16,z]))
    row('ntust','rest',side*2,along(642,3,11,z=>[20+side*19,z]))
    row('ntust','flowers',side*2,along(644,3,9,z=>[20+side*17,z]))
    row('ntust','tree',1,along(713,5,13,z=>[18+side*6,z]))
    row('ntust','tree',1,along(642,3,10,z=>[222+side*6,z]))
    row('ntust','tree',1,along(740,4,10,z=>[254+side*6.7,z]))
    // Alternate the two curbs on the cinema strip, leaving breaks at
    // intersections and in front of the cinema and pedestrian plaza.
    const x0=side===1?-682:-670,z=-96-side*12.7
    row('cinema','tree',side,along(x0,4,24,x=>[x,z]))
    row('cinema','flowers',side,along(x0+5,4,24,x=>[x,z]))
    row('cinema','rest',side,along(x0+10,4,24,x=>[x,z]))
    row('cinema','scooters',side,[[x0+17,z],[x0+65,z]])
    row('cinema','lamp',side,[[x0+14,z],[x0+62,z]])
  }
  row('ntust','tree',1,along(4,11,11,x=>[x,788]))
  row('ntust','tree',1,along(207,6,12,x=>[x,804]))
  row('ntust','flowers',1,along(208,6,12,x=>[x,800]))
  row('ntust','lamp',1,along(6,6,22,x=>[x,789]))
  row('ntust','rest',1,along(11,6,22,x=>[x,789]))
  // Face the paired reading gardens towards the library steps.
  row('ntu','rest',1,[[188,494]])
  row('ntu','rest',-1,[[188,538]])
  row('ntu','board',1,[[200,498]])
  // Restore shade around the forecourts without planting across an entrance.
  row('ntu','tree',1,[[23,497],[36,499],[48,495],[66,498],[76,495],[57,487],[72,478],
    [54,538],[61,548],[71,541],[81,550],[110,535],[183,483],[180,548],[-83,475],[-82,546],
    [-71,478],[-58,499],[-25,499],[15,501],[107,496],[126,497],[153,499],[167,495],
    [-45,575],[-35,582],[-16,581],[15,590],[24,604],[54,596],[109,580],[112,605]])
  row('ntu','rest',1,[[27,487],[67,487],[51,545],[75,537],[159,499]])
  row('ntu','lamp',1,[[31,498],[64,497],[74,539],[179,488],[182,543]])
  // Interior shade and food stops along the park's north promenade.
  // Keep the axis of each paved walk clear for approach and boarding.
  row('park','tree',1,[20,30,40,50,60,70,80,94,104,120,132,156].map(x=>[x,-912]))
  row('park','tree',1,[20,40,50,60,100,110,130].map(x=>[x,-892]))
  row('park','tree',1,[[60,-853],[100,-853],[110,-853],[70,-820]])
  row('park','rest',1,[[25,-907],[55,-907],[110,-889],[66,-851]])
  row('park','vending',1,[[116,-888],[21,-886]])
  row('park','flowers',1,[[40,-907],[70,-907],[100,-907],[110,-907],[60,-848],[100,-848]])
  for(const side of [-1,1]){
    row('beiping','tree',side,along(104,12,16,x=>[x,-480-side*15]))
    row('beiping','rest',side,along(111,6,32,x=>[x,-480-side*13]))
    row('beiping','flowers',side,along(116,6,32,x=>[x,-480-side*13]))
  }
  // Distribute the remaining campus furniture on both interior and curb sites.
  rows.ntust.sort((a,b)=>a.key-b.key)
  const plannedTrees=decor.filter(o=>o.planted&&inZone(o,zones.ntust)).length
  for(const [zone,counts] of Object.entries({
    ntust:{lamp:32,rest:23,vending:14,guide:10,board:7,flowers:24,tree:Math.max(1,115-plannedTrees)},
    ntu:{rest:12,board:5,flowers:12,lamp:12,tree:56},
    park:{rest:7,vending:4,tree:63},beiping:{lamp:10,rest:7,tree:38},
    cinema:{tree:69},office:{tree:85},industry:{tree:70},arena:{tree:9},
    north:{tree:35},west:{tree:28},station:{tree:36},east:{tree:43},home:{tree:34},
    southwest:{tree:38},south:{tree:18}
  })){
    if(!['ntust','ntu','park'].includes(zone)){
      for(const [part,n] of [['station',1],['shelter',2],['scooters',3],['power',4],
        ['rest',6],['bollards',4],['vending',3],['flowers',3]])fill(zone,part,n)
    }
    for(const [part,n] of Object.entries(counts))fill(zone,part,n)
  }
}
