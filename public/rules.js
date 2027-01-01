import {bayStop} from './fracture.js'
import {inDiveBerth,lockGate,hatchLine,transferHatches} from './abyss.js'
import {isPressVan} from './beiping.js'
import {gravityRoom,fieldMode,trainingCrossing} from './eclipse.js'
import {wetAt} from './world-coast.js'
import {weightless,seabed} from './abyss.js'
import {siteFloor} from './exploration.js'
import {cornerDistance} from './sky-collision.js'
import {trackTop} from './rides.js'
import {boothAt,onDuty} from './market-sites.js'
import {trailerBody} from './utility-kinematics.js'
import {onPad,padHeight} from './carrier-pad.js'
import {deckPose} from './fleet-craft-deck.js'
import {newCraft,fleetPanes,fleetHull} from './fleet-craft-data.js'
import {newRoad,titanRoad,utilityPanes,utilityHull} from './utility-data.js'
import {titanPanes,bridgeWalls,mechChest} from './titan-shell.js'
import {prototypePanes,tracePrototype} from './sport-shell.js'
import {racers} from './racing-data.js'
import {buildWallTree} from './wall-tree.js'
import {submerged, basement, parking, terrain, expressY, bridgeY, bridgeGrades, riverZ, rampCeiling} from './world-regions.js'
import {arena} from './arena.js'
import {stuntSurface} from './stunts.js'
import {walls,deliveries,bounds,nearbyWalls,bridgeHeight,flyoverX,airBounds,worldDiagonal,ground,water} from './map.js'
import {quayPost} from './water-climb.js'
import {postContact,traceShaft} from './obstacles.js'
import {FROG_RADIUS,frogParts,frogPose,frogTorsoRegion} from './shape.js'
import {wheelHeight,tyreRadius} from './roadside.js'
import {humanVolumes,barrelLengths} from './stance.js'

import {WEAPON,throwLoft,weapons,isThrowable,isGun,isMelee,isSniper} from './arsenal.js'
export {weapons,isThrowable}
export const contactRange=k=>weapons[k].range+(isMelee(k)?.17:0)
export function throwCount(p,k=p?.weapon){
  const slot=p?.inventory?.[k]
  return slot&&isThrowable(k)?slot.ammo+slot.reserve:0
}
export function throwOffer(p,k){
  const w=weapons[k]
  if(!w?.throwable)return {count:0,price:0}
  const count=Math.max(0,Math.min(w.pack,w.max-throwCount(p,k)))
  return {count,price:w.price*count/w.pack}
}
export function launchThrow(p,{weapon=p.weapon,yaw=p.yaw,pitch=p.pitch??0,charge=p.charge??0}={}){
  const w=weapons[weapon]
  if(!w?.throwable&&weapon!==WEAPON.GRENADE_LAUNCHER)return null
  const angle=Math.min(Math.PI/2,pitch+(weapon===WEAPON.GRENADE_LAUNCHER?0:throwLoft)),speed=w.speed+(w.boost??0)*Math.min(1,Math.max(0,charge))
  // Preserve the arc time, fuse and vertical bounce. Pitching steeply down
  // still permits a short toss at the player's feet.
  // Taper the long-throw assist toward the zenith. The same launch
  // vector powers the preview, quick throw and charged release.
  const lob=weapon===WEAPON.GRENADE?Math.max(0,(Math.PI/2-angle)/.55):1
  const arc=Math.min(1,lob,Math.max(0,(pitch+1.3)/.95))
  // Keep close throws and level grenade shots controllable. Full charge or
  // an elevated launcher reaches twice the previous horizontal distance.
  const reach=w.throwable?1+(1.55+2.55*Math.min(1,Math.max(0,charge)))*arc:1+Math.min(1,Math.max(0,pitch/.6))
  const flat=angle===Math.PI/2?0:Math.cos(angle)*speed*reach
  return {kind:'throwable',weapon,by:p.id,x:p.x,y:p.y+eyeHeight(p),z:p.z,yaw,
    vx:Math.sin(yaw)*flat,vy:Math.sin(angle)*speed,vz:Math.cos(yaw)*flat,
    fuse:w.fuse,bounces:0,rest:false}
}
export function throwPreview(p,state,options){
  const g=launchThrow(p,options)
  if(!g)return null
  const {weapon,fuse}=g,points=[],bounces=[]
  const mark=(t,bounce=false)=>{
    const point={x:g.x,y:g.y,z:g.z,t,bounce}
    if(g.warpSeq)point.warpSeq=g.warpSeq
    points.push(point)
    if(bounce)bounces.push(point)
  }
  mark(0)
  for(let i=1;i<=Math.ceil(fuse*30);i++){
    const bounce=stepThrow(g,state,1/30,p.lab,(options?.time??state.time??0)+(i-1)/30)
    mark(i/30,!!bounce)
    if(g.rest)break
  }
  return {points,bounces,end:points.at(-1),fuse,radius:weapons[weapon].radius,weapon}
}
export const supplies={
  food:{name:'鮪魚飯糰',price:35},drink:{name:'冬瓜茶',price:20},med:{name:'急救包',price:90},
  ammo:{name:'彈藥補給',price:70},armor:{name:'防護背心',price:180},helmet:{name:'防護頭盔',price:150}
}
// In-game currency only. Returning players retain their existing balance.
export const carPrices={sport:1100,rally:1550,gt:1800,nova:2350,viper:2750,apex:3150}
// Craft origins are at the landing gear or waterline, nose along local +Z.
export const craftStats={
  heli:{name:'凌雲直升機',rotorRadius:3.38,w:2.4,d:5.4,height:2.7,seatX:.49,seatY:.68,seatZ:.88,seats:2,hp:370,speed:50,mass:1560},
  jet:{name:'飛隼戰機',w:6.6,d:8.2,height:2.3,seatX:0,seatY:.495,seatZ:1.23,seats:1,hp:280,speed:425/3.6,mass:3200},
  boat:{name:'海風快艇',w:2.8,d:6.4,height:2,seatX:.49,seatY:.54,seatZ:.14,seats:2,hp:295,speed:36,mass:910},
  hoverbike:{name:'流螢飛行機車',w:1.3,d:2.8,height:1.3,seatX:0,seatY:.62,seatZ:-.08,seats:1,hp:190,speed:175/3.6,mass:310}
}
// Lengths in metres. Acceleration and braking are m/s², turn is radians/s.
export const vehicleStats={
  bike:{name:'輕型機車',w:.78,d:2.14,seatY:.5,roof:1.35,hp:125,speed:24,accel:9.84,brake:18,turn:2.6},
  sedan:{name:'都會轎車',w:2.14,d:4.5,seatY:.309,belt:1.046,seatZ:-.08,hp:280,speed:26,accel:10.66,brake:21,turn:1.7},
  patrol:{name:'巡邏警車',w:2.14,d:4.6,seatY:.309,belt:1.046,seatZ:-.08,hp:350,speed:32,accel:13.12,brake:24,turn:1.82},
  taxi:{name:'台北小黃',w:2.14,d:4.58,seatY:.309,belt:1.046,seatZ:-.08,hp:290,speed:28,accel:11.5,brake:22,turn:1.88},
  suv:{name:'山岳休旅',w:2.18,d:4.85,seatY:.59,seatZ:-.08,hp:390,speed:30,accel:9.6,brake:20,turn:1.51},
  sport:{name:'疾風跑車',performance:true,w:2.16,d:4.42,seatX:.414,seatY:.148,seatZ:.07,belt:.805,roof:1.29,hp:310,speed:49,accel:21.2,brake:31,turn:2.24},
  apex:{name:'極峰超跑',performance:true,w:2.18,d:4.56,seatX:.414,seatY:.092,seatZ:.21,belt:.737,roof:1.18,hp:310,speed:60,accel:27.84,brake:36,turn:2.12},
  gt:{name:'星馳 GT',performance:true,w:2.16,d:4.88,seatX:.414,seatY:.148,seatZ:-.13,belt:.811,roof:1.29,hp:295,speed:53,accel:20.4,brake:29,turn:1.92},
  rally:{name:'碎石拉力',performance:true,w:2.17,d:4.3,seatY:.289,belt:1.031,seatZ:-.02,hp:310,speed:47,accel:27.4,brake:34,turn:2.73},
  nova:{name:'星芒電跑',performance:true,w:2.18,d:4.73,seatX:.414,seatY:.115,seatZ:.17,belt:.759,roof:1.22,hp:260,speed:57,accel:34,brake:12.76,turn:2.28},
  viper:{name:'赤蛇賽車',performance:true,w:2.18,d:4.68,seatX:.414,seatY:.115,seatZ:.08,belt:.767,roof:1.22,hp:310,speed:56,accel:24.2,brake:41,turn:2.39}
}
// Front top/base and rear top/base, relative to the seat along the local Z axis.
const pillars={
  sport:[.225,1.057,-1.03,-1.718],apex:[.067,.985,-1.033,-1.803],gt:[.18,1.042,-1.116,-1.744],
  rally:[.493,1.333,-1.17,-1.497],nova:[.11,1.118,-1.112,-1.938],viper:[.13,1.053,-1.045,-1.739],
  suv:[.78,1.36,-1.25,-1.49]
}
for(const [kind,spec] of Object.entries(vehicleStats)){
  spec.performance??=false
  const low=spec.performance&&kind!=='rally'
  spec.belt??=kind==='bike'?.65:spec.seatY+(low?.79:.72)
  spec.roof??=spec.seatY+(low?1.43:1.48)
  spec.pillars=pillars[kind]??[.71,1.31,-1.03,-1.46]
  if(!spec.performance&&kind!=='bike'){
    // Private versions of the public two-seat roster use both rows.
    // The near-side door and exit point follow the same seat as the mesh.
    const {seatY:y,seatZ:z}=spec
    if(kind!=='suv')spec.pillars=[.49,1.285,-1.137,-1.649]
    spec.seatOffsets=[[.49,y,z],[-.49,y,z],[.445,y-.054,z-.941],[-.445,y-.054,z-.941]]
  }
}
const fixtures={
  taxi:[{x:0,z:.05,w:.643,d:.262,base:vehicleStats.taxi.roof,h:.21}],
  patrol:[{x:0,z:-.108,w:1.297,d:.32,base:vehicleStats.patrol.roof,h:.172}],
  rally:[{x:0,z:.117,w:.6,d:.716,base:vehicleStats.rally.roof,h:.126},
    {x:0,z:-1.506,w:1.878,d:.289,base:vehicleStats.rally.roof+.04,h:.12}],
  viper:[{x:0,z:-2.141,w:2.055,d:.327,base:vehicleStats.viper.belt+.354,h:.114},
    ...[-1,1].map(s=>({x:s*1.027,z:-2.141,w:.017,d:.38,base:vehicleStats.viper.belt+.299,h:.219}))]
}
for(const [kind,spec] of Object.entries(vehicleStats)){
  spec.height=Math.max(spec.roof,...(fixtures[kind]??[]).map(b=>b.base+b.h))
}
// Original display and public-stand rosters stay stable. Runtime lookups cover the full garage.
// Preserve the saved catalogue order and bodywork of the former road coupe.
const roadModels={...vehicleStats,...racers,...newRoad}
const {hovercar,...groundModels}=roadModels
export const roadSpecs={...groundModels,...titanRoad}
export const craftSpecs={...craftStats,...newCraft,
  hovercar:{...hovercar,height:hovercar.roof},
  ufo:{name:'UFO',w:4.6,d:4.6,height:2.14,seatX:0,seatY:.72,seatZ:0,seats:1,hp:255,speed:255/3.6,mass:1040,price:108000},
  skyfort:{name:'空中航空母艦',ability:'浮空起降甲板 · 雙人分控轟炸',w:10,d:18,height:5.6,seatX:2.6,seatY:3.38,seatZ:-2.35,seatOffsets:[[-2.6,3.38,-2.35],[-2.6,3.38,-3.7]],seats:2,hp:1850,speed:29,mass:27800,price:420000},
  ufo2:{name:'UFO（2）',ability:'重力黑洞彈 · 冷卻 4.5 秒',w:6.4,d:5.8,height:3.38,seatX:0,seatY:1.02,seatZ:.34,seats:1,hp:400,speed:255/3.6,mass:1700,price:190000}
}
export const marine=kind=>kind==='boat'||!!craftSpecs[kind]?.marine
export const twoWheeler=kind=>kind==='bike'||!!roadSpecs[kind]?.bike||kind==='lumen'||kind==='maglev'||kind==='hoverbike'
export const canUseRiderGun=kind=>twoWheeler(kind)&&kind!=='hoverbike'
export const riding=kind=>twoWheeler(kind)||kind==='jetski'
export const riderEye=1.06
// Keep every historical garage index stable. New models are append-only.
const {falcon,tractor,storm,...legacyRoad}=roadModels
const {voidwalker,seawolf,lumen,invert,kraken,...legacyCraft}=craftSpecs
export const fleetSpecs={...legacyRoad,...legacyCraft,...titanRoad,seawolf,falcon,storm,tractor,voidwalker,lumen,kraken,invert}
// Effective straight-line service limits (m/s²) on level, dry tarmac.
// The track cars gain additional downforce at speed in the tyre solver.
const serviceLimit={
  bike:11.9,sedan:9.85,patrol:10.65,taxi:9.6,suv:9.05,sport:11.7,apex:12.8,gt:11.45,
  rally:11.3,nova:12.76,viper:13.15,f1:15.8,gt1:14.6,amphibian:8.4,
  buggy:9.2,military:8.6,tank:7.35,armored:8.25,apc:7.85,semi:9.6,bus:7.6,
  firetruck:8.4,ambulance:9.1,excavator:6.7,superbike:17.75,naked:16.1,dirtbike:14.25,
  cruiser:14.45,motogp:19.25
}
for(const [kind,s] of Object.entries(roadSpecs)){
  s.height??=s.roof
  s.seats??=2
  s.radius=Math.hypot(s.w,s.d)/2
  // Publish the dry-road service brake figure used by both the solver and
  // showroom. A loaded truck still has to decelerate the extra payload.
  s.brake=serviceLimit[kind]??s.brake
}
for(const s of Object.values(craftSpecs))s.radius=Math.hypot(s.w,s.d)/2
export const fleetPrices={...carPrices,sedan:700,bike:480,suv:1300,taxi:1250,patrol:21500,
  heli:68000,jet:152000,boat:11200,hoverbike:96500}
for(const [kind,s] of Object.entries(fleetSpecs))if(s.price)fleetPrices[kind]=s.price

export const eyeHeight=p=>p.crouch?1:1.48
export const safeExitSpeed=6
export const emptyDamage=Object.freeze({front:0,rear:0,left:0,right:0})
export const workshop=v=>deliveries.some(b=>Math.hypot(b.x-v.x,b.z-v.z)<4)
export function tach(v){
  const s=roadSpecs[v.kind]
  if(v.ignition===false||!v.hp)return '熄火'
  if(v.park)return '駐車'
  const speed=Math.abs(v.speed),n=s.performance?7:5
  if(v.motorRpm!=null){
    const gear=v.speed<-.2?'R':speed<.2?'N':v.kind==='bike'?'CVT':['nova','hovercar'].includes(v.kind)?'D':v.gearIndex+' 檔'
    const braking=v.braking>.1?(speed<.1?' · 停穩':v.handbrake?' · 手煞':' · 制動'):''
    return gear+' · '+Math.round(v.motorRpm)+' rpm'+braking+(v.tyreHeat!=null?' · 胎溫 '+Math.round(23+72*v.tyreHeat)+'°':'')
  }
  const load=speed/s.speed*(n-.4)
  const gear=Math.min(n,1+Math.floor(load))
  const rpm=Math.min(7900,800+Math.round((speed<1?0:(load/gear)*56+Math.max(0,v.accel||0)*.44))*100)
  return (v.speed<-.2?'R':speed<.2?'N':gear+' 檔')+' · '+rpm+' rpm'
}
export const vehicleHealth=v=>v.hp
export function setVehicleHealth(v,health){
  v.hp=Math.max(0,health)
  v.depleted=!v.hp
}
export function conditionPercent(hp,capacity){
  if(hp<=0)return 0
  if(hp>=capacity)return 100
  return Math.max(1,Math.min(99,Math.round(hp*100/capacity)))
}
export function repairCost(v){
  const s=fleetSpecs[v?.kind]
  if(!s||!v.hp)return 0
  let glass=v.kind==='kraken'&&v.canopyHits&&!v.broken?1:0
  for(let bits=v.broken|0;bits;bits&=bits-1)glass++
  let parts=0
  for(let n=0;n<Math.max(4,s.axles?.length??0);n++)parts+=((v.punctures>>n)&1)*35+((v.lightsBroken>>n)&1)*12
  const cost=Math.ceil(Math.max(0,s.hp-vehicleHealth(v))*.85)+glass*8+parts
  return workshop(v)?Math.ceil(cost*.75):cost
}
// Damage stays visible on panels, glazing and tyres and still costs money
// to repair. Only tuning and installed parts change the working drivetrain.
export function vehiclePerformance(v){
  const s=roadSpecs[v.kind],level=v.mod===2?2:v.mod===1?1:0
  const kit=v.kit|0
  return {...s,
    speed:s.speed*(1+.04*level)*(kit&2048?1.025:1)*(kit&65536?.964:1),
    accel:s.accel*(1+.07*level)*(kit&2048?1.055:1),
    brake:s.brake*(1+.06*level)*(kit&8192?1.067:1),
    turn:s.turn*(1+.03*level),
    frontGrip:1+.04*level,rearGrip:1+.04*level,pull:0
  }
}
export const maxHealth=a=>a?.role==='swat'?150:a?.role==='cop'?125:100
export const heavyInput=(p,held)=>isMelee(p?.weapon)&&held===true

export const supplyField=key=>key==='armor'||key==='helmet'?key:'hp'
// Firearms count spare rounds separately from the loaded magazine.
// A throwable stack includes the one currently in the player's hand.
export const ammoCapacity=w=>w.reserve??w.max??w.clip*60
export function ammoOffer(p){
  const w=weapons[p.weapon],slot=p.inventory[p.weapon]
  const held=isThrowable(p.weapon)?throwCount(p):slot?.reserve??0
  const cap=ammoCapacity(w),pack=w.max?1:w.clip*2
  const count=Math.max(0,Math.min(pack,cap-held))
  return {held,cap,count,price:count?Math.ceil(supplies.ammo.price*count/pack):0}
}
export function canSupply(p,key){
  if(key==='ammo')return !!ammoOffer(p).count
  return (p[supplyField(key)]??0)<(key==='helmet'?50:100)
}

// Using the whole displacement as the ray direction makes t=1 the target.
function reachable(p,target,from,to){
  const y=p.y+from
  return traceWall({x:p.x,y,z:p.z},{x:target.x-p.x,y:target.y+to-y,z:target.z-p.z})>=1
}

const rows=list=>Array.isArray(list)?list:list?.values?.()??list??[]
export const mobileBodies=(vehicles,craft)=>craft?[...rows(vehicles),...rows(craft)]:rows(vehicles)

export function entrySeat(p,v,players,mode){
  if(!v.seats)return 0
  const driver=players?.has(v.seats[0])
  let seat=mode==='passenger'||driver&&mode!=='steal'?1:0
  // Passengers approaching the open APC ramp board from the aft row.
  // Preserve the owner and driver checks below, even when every seat is full.
  if(seat&&v.kind==='apc'&&v.mode&&v.deploy>.7&&Math.hypot(v.speed||0,v.lateral||0)<=1){
    const x=p.x-v.x,z=p.z-v.z,c=Math.cos(v.yaw||0),s=Math.sin(v.yaw||0)
    if(x*s+z*c< -newRoad.apc.d/2+.72&&Math.abs(x*c-z*s)<1.22){
      const side=x*c-z*s<0?1:0
      for(let i=v.seats.length-2;i>=2;i-=2){
        if(v.seats[i+side]==null){seat=i+side;break}
        if(v.seats[i+(1-side)]==null){seat=i+(1-side);break}
      }
    }
  }
  if(seat&&v.seats.length>2)while(seat<v.seats.length&&v.seats[seat]!=null)seat++
  if(v.summoned && seat && !driver && v.owner!==p.id)return -1
  if(!seat&&v.owner&&v.owner!==p.id||seat>=v.seats.length)return -1
  const occupant=v.seats[seat]
  if(occupant&&(craftSpecs[v.kind]||seat&&players?.has(occupant)))return -1
  return seat
}
export function nearestCar(p,vehicles,craft,players,mode){
  return vehicleActionTarget(p,vehicles,craft,players,mode,false)
}

// Only explicit interaction can right a vehicle. Spawn and boarding probes
// must still reject inverted bodies, even when a free seat is reachable.
export function vehicleActionTarget(p,vehicles,craft,players,mode,allowRighting=true){
  let best,range=Infinity
  for(const v of mobileBodies(vehicles,craft)){
    if(v.roll){
      if(!allowRighting||!v.hp||v.sinking||v.expired||v.destroyed||v.seats.some(Boolean)||
         Math.abs(p.y-v.y)>=1.5||Math.abs(v.x-p.x)>4||Math.abs(v.z-p.z)>4)continue
      const d=Math.hypot(p.x-v.x,p.z-v.z)
      if(d<4&&d<range&&reachable(p,v,1.1,1.1)&&reachable(p,v,.28,.28)){range=d;best=v}
      continue
    }
    const special=craftSpecs[v.kind]
    const radius=special?.price?Math.max(marine(v.kind)?5.5:3.4,special.w/2+2.5,special.d/2+(v.kind==='skyfort'?1.35:.4)):
      special?(v.kind==='boat'||v.kind==='jet'?5.5:v.kind==='heli'?4.5:3.4):Math.max(3.4,(titanRoad[v.kind]?.w||0)/2+1.15,(newRoad[v.kind]?.d||0)/2+.95)
    if(Math.abs(v.x-p.x)>radius||Math.abs(v.z-p.z)>radius||!v.hp||Math.abs(p.y-v.y)>=1.5)continue
    if(special?!v.grounded&&!(inDiveBerth(v))||Math.abs(v.speed)>3:Math.hypot(v.speed,v.lateral||0)>11)continue
    const d=Math.hypot(p.x-v.x,p.z-v.z)
    if(v.sinking||d>radius||p.swimming&&!marine(v.kind)&&v.kind!=='storm'&&v.kind!=='amphibian')continue
    const seat=entrySeat(p,v,players,mode)
    if(seat<0||!reachable(p,v,1.1,1.1)||!special&&!reachable(p,v,.28,.28))continue
    const side=(p.x-v.x)*Math.cos(v.yaw||0)-(p.z-v.z)*Math.sin(v.yaw||0)
    const facing=(Math.sin(p.yaw||0)*(v.x-p.x)+Math.cos(p.yaw||0)*(v.z-p.z))/(d||1)
    const score=d-.39*facing+(side*seatSide(v.kind,seat)<-.5?.18:0)+Math.abs(v.speed||0)*.023
    if(score<range){range=score;best=v}
  }
  return best
}

export function nearestPickup(p,items){
  if(!p.hp||p.vehicle)return
  let best,range=2
  for(const item of items.values()){
    if(item.site||item.bound&&item.bound!==p.id)continue
    const d=Math.hypot(p.x-item.x,p.z-item.z)
    if(d>range||Math.abs(p.y-item.y)>=1.9)continue
    if(item.supply?!canSupply(p,item.supply):isThrowable(item.weapon)?!throwOffer(p,item.weapon).count:p.inventory[item.weapon])continue
    if(!reachable(p,item,1,.3))continue
    best=item
    range=d
  }
  return best
}

// Reuse the physical world, including the two levels of the viaduct. An
// item needs support under its centre, not a shelf just touching a foot.
export function dropSurface(x,z,height){
  const road=ground(x,z,height)
  let y=road
  for(const b of nearbyWalls(x,z)){
    const top=b.base+b.h
    if(top>y&&top<=height+.01&&Math.abs(x-b.x)<=b.w/2&&Math.abs(z-b.z)<=b.d/2&&(!b.cuts||cornerDistance(b,x,z)<=0))y=top
  }
  // An aircraft over a rooftop must not put a gun on an inaccessible roof.
  if(y-road>1.2)return
  const at={x,y,z}
  if(moveBody(at,0,0,.34,1.83))return at
}

// Shelves are inside the solid outer walls and may be browsed from the
// aisle. Distance to a clerk alone would also permit buying through glass.
export function atShelf(p,shop){
  const x=Math.abs(p.x-shop.x),z=p.z-shop.z
  return shop.type!=='garage'&&!p.vehicle&&p.hp>0&&Math.abs(p.y-(shop.y??0))<.45&&x>=2.28&&x<=3.64&&z>=-4.5&&z<=1.49
}
export function useTarget(p,state){
  const item=nearestPickup(p,state.items)
  let shop,range=3.3
  for(const s of state.shops.values()){
    const d=Math.hypot(p.x-s.x,p.z-s.z)
    if(Math.abs(p.y-(s.y??0))<1.9&&(d<=range||atShelf(p,s))){shop=s;range=d}
  }
  const clerk=shop&&state.npcs.get(shop.clerk)
  const open=!!(p.hp&&!p.vehicle&&clerk?.hp&&!shop.paused&&!shop.robber&&reachable(p,clerk,1.1,1.1))
  const booth=boothAt(p)
  return {item,shop,open,shelf:!!shop&&atShelf(p,shop),booth,serving:!!booth&&onDuty(booth,state.npcs.get(booth.id))}
}

const level={pitch:0,lean:0,slopePitch:0,slopeLean:0}
// Applied in YXZ order by the renderer. Seats and ballistic tests use
// the same pose, without adding a second spring to the authoritative forces.
function setPose(out,pitch,lean,slopePitch,slopeLean){
  out.pitch=pitch;out.lean=lean;out.slopePitch=slopePitch;out.slopeLean=slopeLean
  return out
}
export function vehiclePose(v,out){
  if(craftSpecs[v.kind])return setPose(out??{},-(v.pitch||0),v.bank||0,0,0)
  if(v.roll)return setPose(out??{},0,v.roll,0,0)
  const {abs,sin,cos,atan,min,max}=Math
  const bike=riding(v.kind)
  let pitch=0,lean=0
  if(abs(v.x-flyoverX)<5.7&&abs(v.y-bridgeHeight(v.z))<.18){
    const span=bike?.78:1.48
    const slope=(bridgeHeight(v.z+span)-bridgeHeight(v.z-span))/(2*span)
    pitch=-atan(slope*cos(v.yaw))
    lean=-atan(slope*sin(v.yaw)*cos(pitch))
  }else if((v.x< -106||v.x>302||v.z< -302||v.z>310)&&abs(v.y-ground(v.x,v.z,v.y))<.23){
    const dx=ground(v.x+.5,v.z,v.y)-ground(v.x-.5,v.z,v.y)
    const dz=ground(v.x,v.z+.5,v.y)-ground(v.x,v.z-.5,v.y)
    if(abs(dx)<.42&&abs(dz)<.42){
      pitch=-atan(dx*sin(v.yaw)+dz*cos(v.yaw))
      lean=atan((dx*cos(v.yaw)-dz*sin(v.yaw))*cos(pitch))
    }
  }
  const corner=(v.spin||0)*(v.speed||0)
  if(!pitch&&!lean&&!corner&&!v.accel&&!v.pitchRoad&&!v.bankRoad&&!v.flightPitch&&!v.dive&&!v.sway&&!v.recoil)return out?setPose(out,0,0,0,0):level
  const stats=roadSpecs[v.kind],firm=stats?.performance
  const slopePitch=pitch,slopeLean=lean
  const braking=v.braking>.1&&v.accel<0
  const dive=v.dive??max(-.043,min(braking?.077:.062,-(v.accel||0)*(firm?.00135:.002)*(braking?1.25:1)))
  const limit=v.kind==='cruiser'?.44:stats?.bike?.91:.38
  const bank=v.sway??(bike?max(-limit,min(limit,-corner*(stats?.bike?.044:.029))):max(-.069,min(.069,corner*(firm?.0018:.003))))
  // Combined braking and cornering consume the same suspension travel.
  // Allow room for the splitter below the sill and the rally car's mudflaps.
  let travel=1
  if(!bike&&stats&&(dive||bank)){
    const clearance=v.kind==='rally'?.069:(sections[v.kind]?.[4]??stats.clearance??.11)-.04
    travel=min(1,2*clearance/(abs(dive)*stats.d+abs(bank)*stats.w))
  }
  pitch+=dive*travel+(v.pitchRoad||0)+(v.flightPitch||0)
  if(v.kind==='superbike'||v.kind==='dragster')pitch-=max(0,min(.17,((v.accel||0)-15)*.009))
  if((v.kind==='storm'||v.kind==='amphibian'))pitch-=.071*(v.float||0)*min(1,abs(v.speed)/10)
  lean+=bank*travel+(v.bankRoad||0)
  if(v.recoil){
    const kick=v.recoil*(v.kind==='tank'?.013:v.kind==='apc'?.005:.0018)
    pitch-=kick*cos(v.turret||0)
    lean+=kick*sin(v.turret||0)
  }
  return setPose(out??{},pitch,lean,slopePitch,slopeLean)
}
// Vehicles face local +Z. The driver's left is local +X. Door and glass
// indices are physical sides (-X, +X), independent of occupant order.
export function seatSide(kind,seat){
  const offset=fleetSpecs[kind]?.seatOffsets?.[seat]
  if(offset)return Math.sign(offset[0])||1
  return (seat?-1:1)*(craftSpecs[kind]||kind==='bike'?-1:1)
}
// The collision sweep keeps room for the full horizontal chassis during
// a turn. Roll the feet onto the actual face as that footprint rotates.
// Share the hinge with the model, passenger, sight, and hit rays.
export function spiderOrigin(v){
  if(v.kind!=='spider'||!v.cling||!v.pitchRoad)return v
  const {axis,dir,edge}=v.cling
  const gap=(edge-v[axis])*dir
  const turn=Math.cos(v.pitchRoad)
  const shift=Math.max(0,Math.min(3.12,gap)-3.12*turn)
  return {...v,[axis]:v[axis]+dir*shift}
}
export function seatPose(v,seat){
  v=spiderOrigin(v)
  const {seatY,seatZ,seatX=.49,seatOffsets}=roadSpecs[v.kind]??craftSpecs[v.kind]
  const bike=v.kind==='bike'
  let x=bike?0:seatSide(v.kind,seat)*seatX, z=bike?(seat?-.54:.28):seatZ,y=seatY
  if(seatOffsets?.[seat])[x,y,z]=seatOffsets[seat]
  if(isPressVan(v.id)){z=2.06;y=.86}
  const deck=deckPose(v,seat)
  if(deck)[x,y,z]=deck
  if(v.kind==='excavator'&&v.turret){
    const a=Math.cos(v.turret),b=Math.sin(v.turret)
    ;[x,z]=[x*a+z*b,z*a-x*b]
  }
  const {pitch,lean}=vehiclePose(v)
  if(lean){
    const a=Math.cos(lean),b=Math.sin(lean)
    ;[x,y]=[x*a-y*b,x*b+y*a]
  }
  if(pitch){
    const a=Math.cos(pitch),b=Math.sin(pitch)
    ;[y,z]=[y*a-z*b,y*b+z*a]
  }
  const c=Math.cos(v.yaw), s=Math.sin(v.yaw)
  return {x:v.x+c*x+s*z,y:v.y+y,z:v.z+c*z-s*x,yaw:v.yaw+(deck?.[3]||0)+(v.kind==='excavator'?v.turret||0:0)}
}

export function moveBody(a,dx,dz,r,h=1.75,changes,allowWater=false,approach=false){
  const y=a.y??0
  function open(x,z){
    if(x<bounds.minX+r||x>bounds.maxX-r||z<bounds.minZ+r||z>bounds.maxZ-r) return false
    if(y<lockGate.y+lockGate.h&&y+h>lockGate.y&&Math.abs(x-lockGate.x)<lockGate.halfWidth+r&&
       a.z<=lockGate.z&&z>=a.z&&z>lockGate.z-lockGate.d/2-r)return false
    // Only a scripted transfer can cross a pressure hatch. Keep stationary
    // clearance probes valid while the lift, escape pod or dive rope passes.
    if(y< -9&&a.z>=hatchLine&&z<a.z&&z<hatchLine+.2+r){
      for(const hatch of transferHatches)if(y+h>hatch.y&&y<hatch.y+4&&Math.abs(x-hatch.x)<2.5+r)return false
    }
    if(!allowWater&&!a.swimming&&!a.parachute&&submerged(x,z,y))return false
    if(y+h>rampCeiling(x,z,y,r)+1e-8)return false
    if(allowWater&&quayPost(x,y,z,r,h))return false
    if(postContact(x,z,y,h,r,changes))return false
    for(const b of nearbyWalls(x,z,r)){
      if(b.signal&&fallenSignal(changes,b.signal))continue
      if(y>=b.base+b.h-.01||y+h<=b.base||b.style==='deck'&&y>b.base||b.style==='step'&&y>=b.base+b.h-.28) continue
      if(b.track){
        const top=trackTop(b,x,z)
        if(y>=top-.3||y+h<=top-b.track.h)continue
      }
      const u=Math.max(0,Math.abs(b.x-x)-b.w/2),v=Math.max(0,Math.abs(b.z-z)-b.d/2)
      if(u*u+v*v<r*r&&(!b.cuts||cornerDistance(b,x,z)<r)) return false
    }
    return true
  }
  // On an approach a long step and several short steps must finish at
  // the same edge. Never push a stationary body forward into a blocker.
  function edge(axis,d){
    let lo=0,hi=1
    for(let j=0;j<10;j++){
      const f=(lo+hi)/2
      if(open(a.x+(axis==='x'?d*f:0),a.z+(axis==='z'?d*f:0)))lo=f
      else hi=f
    }
    a[axis]+=d*lo
  }
  const ox=open(a.x+dx,a.z)
  if(ox) a.x+=dx
  else if(approach&&dx)edge('x',dx)
  const oz=open(a.x,a.z+dz)
  if(oz) a.z+=dz
  else if(approach&&dz)edge('z',dz)
  return ox&&oz
}

export const bodyRadius = a => a.role ? FROG_RADIUS : .34

// Local contact vector from the vehicle surface to a circular character.
function jetHull(box,oval){
    box(1.54,.25,1.13,-3.91,2.8)
    oval(0,.69,2.8,.77,.44,1.3)
    box(1.52,1.13,1.48,-3.7,-.38)
    box(.18,1.46,2.3,-3.86,-2.6)
    // Swept wing, progressively shorter at its tips.
    for(let i=1;i<=12;i++)box(1.54+5.06*i/12,.60,.86,-2.3,.86-2.16*i/12)
}
// Reuse the weapons' fuselage, swept wings and moving duct geometry for
// walking, wall and vehicle contacts. Cache the small set of local sections.
const airframeCache=new Map()
const airframes=new Set(['jet','mirage','vtol','stealth','b2'])
export function aircraftSections(v){
  const k=v.kind
  if(!airframes.has(k))return null
  const tilt=k==='vtol'?Math.round((v.deploy||0)*16):0,key=k+tilt
  if(airframeCache.has(key))return airframeCache.get(key)
  const boxes=[]
  const box=(w,base,top,back,front,x=0)=>boxes.push({x,z:(back+front)/2,w,d:front-back,base,h:top-base})
  const oval=(x,y,z,rx,ry,rz)=>{
    for(let i=0;i<6;i++){
      const t=(i+.5)/3-1,q=Math.sqrt(1-t*t)
      box(2*rx*q,y-ry*q,y+ry*q,z+rz*(i/3-1),z+rz*((i+1)/3-1),x)
    }
  }
  if(k==='jet')jetHull(box,oval)
  else fleetHull(k,box,oval,tilt/16)
  airframeCache.set(key,boxes)
  return boxes
}
export function vehicleContact(v, a, r) {
  if(v.kind==='skyfort'&&a.y>=v.y+padHeight-.012&&onPad(v,a.x,a.z))return null
  const parts=aircraftSections(v)
  if(parts){
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
    const x=(a.x-v.x)*c-(a.z-v.z)*s,z=(a.x-v.x)*s+(a.z-v.z)*c
    let best=null,depth=0
    for(const b of parts){
      if(a.y>=v.y+b.base+b.h||a.y+playerHeight(a)<=v.y+b.base)continue
      const ox=b.w/2+r-Math.abs(x-b.x),oz=b.d/2+r-Math.abs(z-b.z)
      if(Math.min(ox,oz)<=depth)continue
      depth=Math.min(ox,oz)
      const u=ox<oz?(x<b.x?-ox:ox):0,k=ox>=oz?(z<b.z?-oz:oz):0
      best={x:u*c+k*s,z:k*c-u*s}
    }
    return best
  }
  return boxPush(v,a,r,roadSpecs[v.kind]??craftSpecs[v.kind])
}
function boxPush(v,a,r,{w,d}){
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
  const dx = a.x - v.x, dz = a.z - v.z
  const x = dx * c - dz * s, z = dx * s + dz * c
  const ox = w / 2 + r - Math.abs(x), oz = d / 2 + r - Math.abs(z)
  if (ox <= 1e-9 || oz <= 1e-9) return null
  const u = ox < oz ? (x < 0 ? -ox : ox) : 0
  const k = ox >= oz ? (z < 0 ? -oz : oz) : 0
  return { x: u * c + k * s, z: k * c - u * s }
}

export const playerHeight=a=>a.rollLeft>0?1.39:a.crouch?1.44:1.83

const downRay={x:0,y:-1,z:0}
const pressHornTop=4.35
// Sample the solid hood or roof on a stopped vehicle. A standing player
// can step from an edge onto the hood without an entire-car box at roof height.
export function carTop(v,x,z,margin=0,moving=false){
  if(v.kind==='skyfort'&&v.hp&&onPad(v,x,z))return v.y+padHeight
  const spec=roadSpecs[v.kind]
  if(!spec||spec.bike||v.kind==='bike'||v.roll||v.sinking||!v.hp||!moving&&Math.abs(v.speed)>.75)return -Infinity
  if(Math.abs(x-v.x)>spec.radius+margin||Math.abs(z-v.z)>spec.radius+margin)return -Infinity
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  const u=(x-v.x)*c-(z-v.z)*s,t=(x-v.x)*s+(z-v.z)*c
  const w=spec.w/2,d=spec.d/2
  if(Math.abs(u)>w+margin||Math.abs(t)>d+margin)return -Infinity
  const a=Math.max(-w*.79,Math.min(w*.79,u)),b=Math.max(-d*.94,Math.min(d*.94,t))
  const height=isPressVan(v.id)?pressHornTop:spec.height
  const origin={x:v.x+a*c+b*s,y:v.y+height+1,z:v.z+b*c-a*s}
  return origin.y-traceCar(origin,downRay,v)
}
export function walkBody(a, dx, dz, actors, vehicles, craft, changes, allowWater=false,approach=false,previousY=a.y) {
  const x = a.x, z = a.z, r = bodyRadius(a)
  const height = a.role ? 1.55 : playerHeight(a)
  const ok = moveBody(a, dx, dz, r, height, changes, allowWater,approach)
  const reach = r + Math.max(.34, FROG_RADIUS)
  for (const b of actors) {
    // A previous contact can push us into another body in this same pass.
    // Always read the live centre, and reject distant pairs before pose tests.
    const ax = Math.abs(a.x - b.x)
    if (ax >= reach || Math.abs(a.z - b.z) >= reach || a.id === b.id || !b.hp || b.vehicle || Math.abs(a.y - b.y) > 1.3) continue
    const gap = r + bodyRadius(b)
    if (ax >= gap || Math.abs(a.z - b.z) >= gap) continue
    const d = Math.hypot(a.x - b.x, a.z - b.z)
    if (d >= gap || d >= Math.hypot(x - b.x, z - b.z)) continue
    const yaw = Math.atan2(a.x - b.x, a.z - b.z)
    moveBody(a, Math.sin(yaw) * (gap - d), Math.cos(yaw) * (gap - d), r, height, changes, allowWater)
  }
  for (const v of mobileBodies(vehicles,craft)) {
    if(v.kind==='semi'){
      const q=trailerBody(v)
      if(q&&Math.abs(a.y-q.y)<2){
        const blocked=boxPush(q,a,r,roadSpecs.semi.trailer)
        if(blocked)moveBody(a,blocked.x,blocked.z,r,height,changes,allowWater)
      }
    }
    const limit=craftSpecs[v.kind]?.radius??roadSpecs[v.kind]?.radius??5
    if (Math.abs(a.x - v.x) > limit+1 || Math.abs(a.z - v.z) > limit+1) continue
    if (craftSpecs[v.kind] ? a.y+height<=v.y || a.y>=v.y+craftSpecs[v.kind].height : Math.abs(a.y-v.y)>1.55) continue
    if(!a.role&&roadSpecs[v.kind]&&Math.max(a.y,previousY)>v.y+.27){
      const top=carTop(v,a.x,a.z,r)
      if(Number.isFinite(top)&&Math.max(previousY,a.y)+(a.airborne?.012:.16)>=top)continue
      if(!Number.isFinite(top)&&a.y>v.y+.3&&a.y>=previousY&&
        Math.hypot(a.x-v.x,a.z-v.z)>Math.hypot(x-v.x,z-v.z))continue
      // A step into the taller cabin should stop at its edge, not push
      // the avatar back out through an entire bonnet.
      const start=carTop(v,x,z,r)
      if(Number.isFinite(top)&&start<=previousY+.16&&start>v.y+.2){
        a.x=x;a.z=z
        continue
      }
    }
    const push = vehicleContact(v, a, r)
    if (push) moveBody(a, push.x, push.z, r, height, changes, allowWater)
  }
  return ok && Math.hypot(a.x - x, a.z - z) > Math.hypot(dx, dz) * .25
}

export function rayBox(o,d,b,pad=0){
  let t0=0,t1=Infinity
  function slab(offset,velocity,half){
    half+=pad
    if(Math.abs(velocity)<1e-9) return Math.abs(offset)<=half
    const a=(offset-half)/velocity,c=(offset+half)/velocity
    t0=Math.max(t0,Math.min(a,c))
    t1=Math.min(t1,Math.max(a,c))
    return t1>=t0
  }
  if(!slab(b.x-o.x,d.x,b.w/2)||!slab(b.z-o.z,d.z,b.d/2)||!slab((b.base??0)+b.h/2-o.y,d.y,b.h/2))return Infinity
  const m=b.track??b.rampPlane
  if(m){
    const top=m.y+(o.x-b.x)*m.x+(o.z-b.z)*m.z
    if(!slab(top-m.h/2-o.y,d.y-m.x*d.x-m.z*d.z,m.h/2))return Infinity
  }
  if(b.cuts)for(const {nx,nz,k} of b.cuts){
    const reach=k+pad-o.x*nx-o.z*nz,rate=d.x*nx+d.z*nz
    if(Math.abs(rate)<1e-9){if(reach< -1e-9)return Infinity;continue}
    if(rate>0)t1=Math.min(t1,reach/rate)
    else t0=Math.max(t0,reach/rate)
    if(t0>t1)return Infinity
  }
  return t0
}
const tree=buildWallTree(walls)
const fallenSignal=(changes,id)=>Array.isArray(changes)?changes.some(p=>p.id===id):changes?.has(id)
export function traceWall(o,d,pad=0,contact,changes){
  let t=traceDeck(o,d,pad)
  if(contact){contact.post=undefined;contact.wall=undefined}
  function visit(node){
    if(rayBox(o,d,node,pad+1e-7)>=t)return
    if(!node.leaf){visit(node.a);visit(node.b);return}
    for(const b of node.leaf){
      if(b.signal&&fallenSignal(changes,b.signal))continue
      const hit=rayBox(o,d,b,pad)
      if(hit<t){
        t=hit
        if(contact){contact.post=b.post;contact.wall=b}
      }
    }
  }
  visit(tree)
  return t
}
export function traceDeck(o,d,pad=0){
  let t=Infinity
  // Shear the new approaches as well as the original viaduct.
  for(const side of [-1,1]){
    const spur=1200-side*60,centre=side*53.5,grade=side*8/85
    if(Math.abs(o.x-spur)<=7+pad||d.x*(spur-o.x)>0)
      t=Math.min(t,rayBox({x:o.x,y:o.y+grade*(o.z-centre),z:o.z},{x:d.x,y:d.y+grade*d.z,z:d.z},
        {x:spur,z:centre,w:14,d:85,base:3.09,h:.91},pad))
    const mid=1200+side*192,slope=side/12
    if(Math.abs(o.x-mid)<=48+pad||d.x*(mid-o.x)>0)
      t=Math.min(t,rayBox({x:o.x,y:o.y+slope*(o.x-mid),z:o.z},{x:d.x,y:d.y+slope*d.x,z:d.z},
        {x:mid,z:0,w:96,d:22,base:3.09,h:.91},pad))
    const z=724.5*side,v=side*8/87
    if(Math.abs(o.z-z)<44+pad||d.z*(z-o.z)>0){
      t=Math.min(t,rayBox({x:o.x,y:o.y+v*(o.z-z),z:o.z},{x:d.x,y:d.y+v*d.z,z:d.z},
        {x:-448,z,w:20,d:87,base:expressY(z)-.91,h:.91},pad))
    }
    for(const {center,width,slope} of bridgeGrades){
      const x=-168+side*(168-center),u=side*slope
      if(Math.abs(o.x-x)>width/2+pad&&d.x*(x-o.x)<=0)continue
      for(const k of riverZ)t=Math.min(t,rayBox({x:o.x,y:o.y+u*(o.x-x),z:o.z},{x:d.x,y:d.y+u*d.x,z:d.z},
        {x,z:k,w:width,d:18,base:bridgeY(x)-.76,h:.76},pad))
    }
  }
  // Shear each approach onto the horizontal plane, keeping the underside open.
  if(Math.abs(o.x-flyoverX)<=5.7+pad||d.x*(flyoverX-o.x)>0){
    if(Math.abs(o.z)<=61+pad||o.z*d.z<0)
      t=Math.min(t,rayBox(o,d,{x:flyoverX,z:0,w:11.4,d:122,h:.64,base:4.96},pad))
    for(const side of [-1,1]){
      const slope=side*.2
      const start={x:o.x,y:o.y+slope*o.z,z:o.z}
      const dir={x:d.x,y:d.y+slope*d.z,z:d.z}
      t=Math.min(t,rayBox(start,dir,{x:flyoverX,z:75*side,w:11.4,d:28,h:.64,base:17.16},pad))
    }
  }
  return t
}
function local(o,d,a){
  const c=Math.cos(a.yaw),s=Math.sin(a.yaw),x=o.x-a.x,z=o.z-a.z
  return [{x:x*c-z*s,y:o.y-a.y,z:z*c+x*s},{x:d.x*c-d.z*s,y:d.y,z:d.z*c+d.x*s}]
}
export const frontHeight={sedan:.758,patrol:.783,taxi:.766,suv:.932,
  sport:.521,apex:.351,gt:.554,rally:.684,nova:.478,viper:.448}
// Radius, tyre width, front/rear axle station, ground clearance, roof width
// fraction, nose taper, nose drop, rear kick and alloy pattern.
const sections={
  sedan:[.34,.225,1.48,1.47,.175,.8,.121,.106,.008,'classic'],
  patrol:[.36,.245,1.53,1.49,.18,.8,.091,.087,.038,'forged'],
  taxi:[.346,.224,1.49,1.49,.17,.8,.135,.12,.013,'classic'],
  suv:[.424,.276,1.58,1.56,.265,.835,.063,.083,.008,'offroad'],
  sport:[.374,.269,1.41,1.4,.113,.77,.135,.18,.055,'split'],
  apex:[.38,.292,1.346,1.503,.088,.742,.109,.317,.164,'forged'],
  gt:[.383,.255,1.61,1.53,.135,.79,.159,.097,.049,'classic'],
  rally:[.369,.269,1.435,1.422,.215,.81,.078,.092,.027,'rally'],
  nova:[.385,.273,1.53,1.54,.112,.772,.193,.158,.029,'disc'],
  viper:[.387,.295,1.505,1.53,.091,.754,.124,.187,.102,'turbine']
}

// Axle order is also the puncture mask order. Keep the model and contact
// patches aligned for all tyre widths, including the single-track scooter.
roadSpecs.bike.axles=[[0,.267,.78,.133],[0,.267,-.78,.133]]
for(const [kind,[r,tire,front,rear]] of Object.entries(sections)){
  const s=roadSpecs[kind],x=s.w/2-tire*.55
  s.axles=[[-x,r,front,tire],[-x,r,-rear,tire],[x,r,front,tire],[x,r,-rear,tire]]
}
export function wheelContact(v,point){
  if (!Number.isFinite(point?.y)||v.roll||v.sinking)return -1
  const {axles,w,noTyres}=roadSpecs[v.kind]
  if(noTyres)return -1
  const [p]=local(point,{x:0,y:0,z:0},v)
  const {slopePitch,slopeLean}=vehiclePose(v)
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  for(let i=0;i<axles.length;i++){
    const [x,r,z,t]=axles[i]
    // A slightly inset sidewall lies behind the outer fender plane. The
    // coarse body proxy also covers the scooter's wheel width.
    if(Math.abs(p.x-x)>(x?t/2+.058:w/2+.01)||Math.abs(z-p.z)>r)continue
    const lift=wheelHeight(v.x+c*x+s*z,v.z-s*x+c*z,v.y)
    const y=tyreRadius(v,i,r)+lift-(v.spring||0)+x*slopeLean-z*slopePitch
    if((p.y-y)**2+(p.z-z)**2<=tyreRadius(v,i,r)**2)return i
  }
  return -1
}
const bodies=new Map()
// The renderer and ballistic tests use the same vertices and triangle order.
// 0/1 windscreens, 2/3 and 4/5 left/right quarter panes, 6/7 door glass.
function pane(rows,fan=false){
  const points=rows.flat().map(p=>p.slice(0,3).map(Math.fround))
  const indices=[]
  if(fan){
    for(let i=2;i<points.length;i++)indices.push(0,i-1,i)
  }else{
    const n=rows[0].length
    for(let i=n;i<points.length;i++)if(i%n)indices.push(i-n-1,i-1,i,i-n-1,i,i-n)
  }
  const axis=i=>points.map(p=>p[i])
  const sizes=[]
  for(let i=0;i<3;i++){
    const v=axis(i),lo=Math.min(...v),hi=Math.max(...v)
    sizes.push((hi+lo)*.5,hi-lo)
  }
  const [x,w,y,h,z,d]=sizes
  return {points,indices,box:{x,z,w,d,h,base:y-h*.5}}
}

// Cab faces are shared by the mesh and ray tests in the vehicle's +Z frame.
// The sign and cargo box have no glass, including on their rear faces.
export const pressPanes=[
  pane([1.455,2.305].map(y=>[-1.105,1.105].map(x=>[x,y,3.115]))),
  ...[-1,1].map(s=>pane([1.455,2.305].map(y=>[1.425,3.115].map(z=>[1.105*s,y,z]))))
]
const canopies=new Map()
export function craftPanes(kind){
  if(canopies.has(kind))return canopies.get(kind)
  const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
  const glass=[]
  if(newCraft[kind])glass.push(...fleetPanes(kind,pane))
  else if(newRoad[kind])glass.push(...utilityPanes(kind,pane))
  else if(racers[kind])glass.push(...prototypePanes(kind))
  else if(kind==='mech'||kind==='skyfort'||kind==='ufo2')glass.push(...titanPanes(kind,pane))
  else if(kind==='ufo'){
    // Eight independent glass panels between the radial canopy ribs.
    for(let i=0;i<8;i++)glass.push(pane(sweep(5,t=>sweep(5,u=>{
      const a=(i+u+.5)*Math.PI/4,r=1.15*Math.cos(t*1.44)
      return [r*Math.sin(a),1.07+1.07*Math.sin(t*1.44),r*Math.cos(a)]
    }))))
  }
  else if(kind==='heli'){
    glass.push(pane(sweep(6,t=>sweep(12,k=>{
      const f=2*k-1
      const crown=Math.sin(Math.PI*t)
      return [(1.04-.19*t+.049*crown)*f,1.23+.885*t+.085*(1-f*f)*t,
        2.137-.756*t+.373*(1-f*f)+.197*crown]
    }))))
    for(const s of [-1,1])glass.push(pane(sweep(6,t=>[
      [s*(1.04-.19*t+.049*Math.sin(Math.PI*t)),1.23+.885*t,.3],
      [s*(1.04-.19*t+.049*Math.sin(Math.PI*t)),1.23+.885*t,2.137-.756*t+.197*Math.sin(Math.PI*t)]
    ])))
  }else if(kind==='jet'){
    glass.push(pane(sweep(18,t=>sweep(14,k=>{
      const a=(k-.5)*Math.PI,h=Math.sin(Math.PI*t)**.55
      // A flatter brow above the pilot transitions to the long sloping nose.
      const rise=.831*h*(1-.29*Math.max(0,2*t-1)**2)
      return [.58*h*Math.sin(a),1.13+rise*Math.cos(a),-.38+3.38*t]
    }))))
  }else if(kind==='boat'){
    glass.push(pane(sweep(4,t=>sweep(10,k=>{
      const f=2*k-1
      return [f*(1.14-.07*t),.944+.52*t,1.235-.325*t-.294*f*f]
    }))))
  }
  canopies.set(kind,glass)
  return glass
}

// The local axes of a rail are the columns of the same YX rotation used
// by coach.rail. Keep the actual skew of each post and both trim layers.
function post(a,b,w,h,paint=false){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
  const flat=Math.hypot(dx,dz),length=Math.hypot(flat,dy)
  return {a,b,w,h,paint,x:a[0]+dx*.5,y:a[1]+dy*.5,z:a[2]+dz*.5,
    cy:dz/flat,sy:dx/flat,cp:flat/length,sp:-dy/length,
    box:{x:0,z:0,base:-h/2,w,h,d:length}}
}
function tracePost(o,d,p){
  const x=o.x-p.x,y=o.y-p.y,z=o.z-p.z
  const az=x*p.sy+z*p.cy,bz=d.x*p.sy+d.z*p.cy
  return rayBox({x:x*p.cy-z*p.sy,y:y*p.cp+az*p.sp,z:az*p.cp-y*p.sp},
    {x:d.x*p.cy-d.z*p.sy,y:d.y*p.cp+bz*p.sp,z:bz*p.cp-d.y*p.sp},p.box)
}

export function carShell(kind){
  if(bodies.has(kind))return bodies.get(kind)
  const {PI,sin,abs,max,sqrt}=Math
  const {w,d,belt,roof,seatZ,pillars,performance:fast}=roadSpecs[kind]
  const [r,tire,front,rear,base,cap,taper,drop,kick,rim]=sections[kind]
  const [aTop,aBase,cTop,cBase]=pillars.map(k=>seatZ+k)
  const low=fast&&kind!=='rally',gt=kind==='gt',apex=kind==='apex',nova=kind==='nova'
  const race=kind==='viper',hatch=kind==='rally',coupe=kind==='sport'
  const x=w/2,z=d/2,back=-z+.192,nose=z-.17,rc=r+.045,wingZ=-rear
  const doorStart=seatZ-(low?.751:.55),doorEnd=seatZ+(low?.695:.888)
  const mix=(a,b,t)=>a+(b-a)*t
  const sweep=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
  const across=[-1,-.96,-.83,-.6,-.24,0,.24,.6,.83,.96,1]
  function shape(t){
    const delta=abs(t-(t>0?front:wingZ))
    const arch=delta<=rc+.00001?r+sqrt(max(0,rc*rc-delta*delta)):base
    const f=max(0,(t-aBase)/(nose-aBase)),b=max(0,(cBase-t)/(cBase-back))
    // Each shoulder follows the axle opening up to a different haunch.
    // Keep these samples shared by glass, posts, penetration and artwork.
    const bulge=max(0,1-(delta/(coupe?.8:hatch?.51:.66))**2)
    const waist=max(0,1-abs((t-seatZ)/(apex?1.21:.97)))
    const frontCut=apex?f**1.35:nova?f**1.55:coupe?f**2.8:f*f
    const width=x*(.958-taper*.74*frontCut-(gt?.097:hatch?.031:.071)*b*b+
      (fast?.04*bulge-.054*waist*(apex?1:race?.72:nova?.85:coupe?.46:.21):.036*max(0,1-delta/.67)))
    const sill=base+(.025*max(f,b))
    const ahead=max(0,(t-seatZ)/(nose-seatZ))
    const behind=max(0,(seatZ-t)/(seatZ-back))
    const swell=apex?.107:race?.102:nova?.067:coupe?.127:gt?.087:.047
    const wheelRise=fast?swell*bulge**2:.034*max(0,1-delta/.52)
    const rake=apex?.129:race?.098:nova?.111:gt?.034:.084
    const shoulder=mix(belt+(hatch?.022:.058)*behind-rake*ahead+wheelRise,frontHeight[kind]+.041,
      coupe?f**2.5:apex?f**1.22:hatch?f**2.1:f**1.49)
    // The rim of a low car arcs gently into the nose beyond the tyre.
    // The inside wall of the arch must fit below the outer bonnet too.
    const fender=2*r+.096-(apex?.71:.97)*delta*delta
    const y=max(shoulder-(low?.07:.151)*b*b,arch+(low?.049:.073),low?fender:0)
    const h=mix(belt-.121,frontHeight[kind],f**(1.09+drop))+kick*b
    return {t,u:width,low:max(arch,sill),y,h}
  }
  const samples=new Map()
  function at(t){
    if(!samples.has(t))samples.set(t,shape(t))
    return samples.get(t)
  }
  const inner=(t,sign)=>[sign*at(t).u*.898,at(t).y,t]
  const crest=seatZ-(low?.36:.213)
  const arc=t=>(t-crest)/(t>crest?aTop-crest:crest-cTop)
  const crown=low?(nova?.089:coupe?.112:apex?.074:.091):hatch||kind==='suv'?.089:.141
  const rake=low?(nova?.063:coupe?.074:gt?.071:apex?.053:.055):hatch||kind==='suv'?.05:.071
  const topY=(t,f)=>roof-crown*abs(f)**(low?4.5:4)-rake*abs(arc(t))**(low?2.35:2.2)
  const eave=(t,sign)=>[sign*x*cap,topY(t,1),t]
  function lid(t){
    const {u,y,h}=at(t)
    return across.map(f=>{
      const p=abs(f)
      const ridge=(p===.6||p===.83)?(apex?.023:nova?.006:.018):0
      const outer=low&&p>=.6?1-((1-p)/.4)**2:0
      const rise=low?mix(p**2.58,1,outer*.895):p**3
      return [u*.898*f,mix(h,y,rise)+ridge,t,1.04-.1*p]
    })
  }
  const roofRow=t=>across.map(f=>[x*f*cap,topY(t,f),t])
  function screen(upper,lower){
    const rim=roofRow(upper),lip=lid(lower)
    const row=t=>rim.map(([x,y,z],i)=>{
      const p=lip[i]
      return [mix(x,p[0],t),mix(y-(low?.021:.043),p[1],t)+(low?.031*sin(t*PI)*(1-abs(across[i])**2):0),mix(z,p[2],t)+Math.sign(upper)*.072*(1-abs(across[i])**2)*sin(t*PI)]
    })
    return {rim,lip,row}
  }
  const quarter=doorStart-(low?.295:.557),upperCorner=doorStart-(low?.079:.34)
  const glassTop=(t,side)=>{
    const [x,y]=eave(t,side)
    return [x,y-.042,t]
  }
  const panes=[],posts=[],haunches=[]
  for(const [upper,lower] of [[aTop,aBase],[cTop,cBase]]){
    const {row}=screen(upper,lower)
    panes.push(pane(sweep(5,k=>row(.086+.86*k))))
  }
  for(const s of [-1,1]){
    for(const [top,bottom] of [[aTop,aBase],[cTop,cBase]]){
      const [u,y]=eave(top,s)
      posts.push(post([u,y-.036,top],inner(bottom,s),low?.057:.095,low?.038:.072))
      posts.push(post([u+s*.017,y-.004,top],inner(bottom,s),low?.046:.079,low?.034:.067,true))
    }
    posts.push(post(inner(doorStart,s),eave(doorStart,s),low?.039:.063,low?.044:.082))
    posts.push(post(inner(quarter,s),glassTop(upperCorner,s),.073,.066))
    haunches.push(pane(sweep(7,k=>{
      const tb=mix(cBase,quarter,k),tt=mix(cTop,upperCorner,k)
      const [a,h]=inner(tb,s),[b,y]=eave(tt,s)
      return [[a,h,tb],[a+s*.009,mix(h,y,.2),mix(tb,tt,.2)],
        [mix(a,b,.52),mix(h,y,.66),mix(tb,tt,.66)],[b,y,tt]]
    })))
    panes.push(pane([[inner(quarter,s),glassTop(upperCorner,s),glassTop(doorStart,s),inner(doorStart,s)]],true))
    panes.push(pane([[glassTop(aTop,s),inner(aBase,s),inner(doorEnd,s)]],true))
  }
  for(const s of [-1,1]){
    panes.push(pane(sweep(7,k=>{
      const top=mix(doorStart,aTop,k),bottom=mix(doorStart,doorEnd,k)
      const [x,y]=eave(top,s)
      return [inner(bottom,s),[x,y-.041,top]]
    })))
  }
  // These use exactly the bodywork stations and winding. Keep them cached
  // per kind, and only visit a panel when its bounds can beat the first hit.
  const capRows=sweep(10,k=>roofRow(mix(cTop,aTop,k)))
  const cover=low?[pane(capRows),pane(capRows.map(row=>row.map(([x,y,z])=>[x,y-.038,z]))),
    ...[-1,1].map(s=>pane(capRows.map(row=>{
      const [x,y,z]=row[s<0?0:row.length-1]
      return [[x,y,z],[x,y-.049,z]]
    })))]:null
  const shell={cover,r,tire,front,rear,base,cap,rim,aTop,aBase,cTop,cBase,x,z,back,nose,rc,hingeX:x-.072,
    doorStart,doorEnd,at,inner,topY,eave,lid,roofRow,screen,quarter,upperCorner,glassTop,panes,posts,haunches}
  bodies.set(kind,shell)
  return shell
}

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
export function doorAngle(remaining,seat,v){
  const cap=v?.['limit'+seat]??1.31
  const blocked=v?.['stuck'+seat]
  if(blocked)return (seat&1?-1:1)*Math.min(.095,cap)*Math.sin(blocked*Math.PI/.33)**2
  if(!remaining)return 0
  const age=.49-remaining
  return (seat&1?-cap:cap)*ease((age+.024)/.085)*(1-ease((age-.32)/.17))
}
function doorRay(o,d,shell,seat,angle){
  const x=shell.hingeX*(seat&1?1:-1),z=seat>=2?shell.doorStart:shell.doorEnd
  const [start,dir]=local(o,d,{x,y:0,z,yaw:angle})
  start.x+=x
  start.z+=z
  return [start,dir]
}
// Two slopes from the windscreen base to the nose. The raised wheel arches
// flank the lower central panel. Build the local sections only once per model.
const bonnets={}
for(const [kind,tip] of Object.entries(frontHeight)){
  const {w,d,belt,seatZ,pillars}=roadSpecs[kind],start=seatZ+pillars[1],nose=d/2-.17
  const mid=(start+nose)/2,panels=[]
  for(const side of [0,-1,1]){
    const high=side?belt-.04:belt-.121,low=side?tip+.041:tip
    const half=high+(low-high)*(side?.356:.423)
    for(const [from,to,h,end] of [[start,mid,high,half],[mid,nose,half,low]]){
      const width=w*(from===start?.95:.89)
      panels.push({x:side*width*.415,z:(from+to)/2,w:side?width*.17:width*.66,
        d:to-from,h,from,to,slope:(end-h)/(to-from)})
    }
  }
  bonnets[kind]={start,panels,
    cabin:{x:0,z:(start-d/2)/2,w,d:d/2+start,h:belt},
    bumper:{x:0,z:nose+.085,w:w*.84,d:.17,h:tip-.05}}
}
function traceBody(o,d,kind){
  const {start,panels,cabin,bumper}=bonnets[kind]
  let hit=rayBox(o,d,cabin)
  if(o.z<start&&d.z<=0)return hit
  hit=Math.min(hit,rayBox(o,d,bumper))
  for(const panel of panels){
    const t=rayBox(o,d,panel,1e-8)
    if(t>=hit)continue
    // Clip the box entry against its inclined top plane, keeping ray distance.
    const gap=o.y+d.y*t-panel.h-panel.slope*(o.z+d.z*t-panel.from)
    if(gap<=0){hit=t;continue}
    const rate=d.y-panel.slope*d.z
    if(rate>=0)continue
    const at=t-gap/rate,z=o.z+d.z*at
    if(at<hit&&z>=panel.from-1e-8&&z<=panel.to+1e-8&&Math.abs(o.x+d.x*at-panel.x)<=panel.w/2+1e-8)hit=at
  }
  return hit
}
function untilt(o,d,v){
  const {pitch,lean}=vehiclePose(v)
  if(pitch){
    const c=Math.cos(pitch),s=Math.sin(pitch)
    ;[o.y,o.z]=[c*o.y+s*o.z,c*o.z-s*o.y]
    ;[d.y,d.z]=[c*d.y+s*d.z,c*d.z-s*d.y]
  }
  if(lean){
    const c=Math.cos(lean),s=Math.sin(lean)
    ;[o.x,o.y]=[c*o.x+s*o.y,c*o.y-s*o.x]
    ;[d.x,d.y]=[c*d.x+s*d.y,c*d.y-s*d.x]
  }
}
function vehicleRay(origin,dir,v){
  v=spiderOrigin(v)
  const ray=local(origin,dir,v.kind==='excavator'&&v.turret?{...v,yaw:v.yaw+v.turret}:v)
  if(v.roll)ray[0].y-=rollLift(v)
  untilt(ray[0],ray[1],v)
  return ray
}
function triangleHit(o,d,a,b,c){
  const ex=b[0]-a[0],ey=b[1]-a[1],ez=b[2]-a[2]
  const fx=c[0]-a[0],fy=c[1]-a[1],fz=c[2]-a[2]
  const px=d.y*fz-d.z*fy,py=d.z*fx-d.x*fz,pz=d.x*fy-d.y*fx
  const det=ex*px+ey*py+ez*pz
  if(Math.abs(det)<1e-10)return Infinity
  const x=o.x-a[0],y=o.y-a[1],z=o.z-a[2]
  const u=(x*px+y*py+z*pz)/det
  if(u< -1e-7||u>1.0000001)return Infinity
  const qx=y*ez-z*ey,qy=z*ex-x*ez,qz=x*ey-y*ex
  const v=(d.x*qx+d.y*qy+d.z*qz)/det
  if(v< -1e-7||u+v>1.0000001)return Infinity
  const t=(fx*qx+fy*qy+fz*qz)/det
  return t>1e-6?t:Infinity
}
function panelHit(start,ray,{box,points,indices},limit){
  if(rayBox(start,ray,box,1e-6)>=limit)return Infinity
  let t=Infinity
  for(let i=0;i<indices.length;i+=3){
    t=Math.min(t,triangleHit(start,ray,points[indices[i]],points[indices[i+1]],points[indices[i+2]]))
  }
  return t
}

// Only inspect the segment that actually travelled, ending at the first
// solid surface or actor returned by traceScene. A pane never stops a round.
export function traceGlass(origin,end,vehicles,craft,live,salvo){
  const x=end.x-origin.x,y=end.y-origin.y,z=end.z-origin.z
  const length=Math.hypot(x,y,z),hits=[]
  if(length<.0001)return hits
  const dir={x:x/length,y:y/length,z:z/length}
  for(const car of mobileBodies(vehicles,craft)){
    // Rewinding motion must never restore a pane, or damage a recycled hull.
    const current=live?live.get(car.id):car
    if(!current||car.destroyed||current.destroyed||current.kind!==car.kind||car.kind==='bike')continue
    const broken=current.broken&~(salvo?.get(current)||0)
    if(broken===255&&vehicleStats[car.kind])continue
    const dx=car.x-origin.x,dz=car.z-origin.z
    const radius=Math.max(2.8,fleetSpecs[car.kind].radius)+(newRoad[car.kind]?.cab&&doorsMoving(car)?1.5:0)
    if(Math.abs(dx)>length+radius||Math.abs(dz)>length+radius||Math.abs(dx*dir.z-dz*dir.x)>radius)continue
    const [o,d]=vehicleRay(origin,dir,car)
    if(!vehicleStats[car.kind]){
      const press=isPressVan(car.id)
      const cab=!press&&newRoad[car.kind]?.cab
      for(const [pane,glass] of (press?pressPanes:craftPanes(car.kind)).entries()){
        if(broken&(1<<pane))continue
        const index=pane-1
        const angle=cab&&index>=0&&index<cab.count&&doorsMoving(car)?doorAngle(car['door'+index],index,car):0
        let start=o,ray=d
        if(angle)[start,ray]=doorRay(o,d,cab,index,angle)
        const t=panelHit(start,ray,glass,length)
        if(t<length-1e-5)hits.push({car:current,pane,angle,t,x:origin.x+t*dir.x,y:origin.y+t*dir.y,z:origin.z+t*dir.z,
          dx:dir.x,dy:dir.y,dz:dir.z})
      }
      continue
    }
    const {w,d:depth,seatY,roof}=roadSpecs[car.kind]
    const open=doorsMoving(car)
    if(rayBox(o,d,{x:0,z:0,w:open?w+3:w,d:depth,base:seatY+.3,h:roof-seatY-.3})>=length)continue
    const shell=carShell(car.kind),{panes}=shell
    for(let pane=0;pane<panes.length;pane++){
      if(broken&(1<<pane))continue
      const door=pane>=6?pane-6:pane===2?2:pane===4?3:-1
      const angle=open&&door>=0?doorAngle(car['door'+door],door,car):0
      let start=o,ray=d
      if(angle)[start,ray]=doorRay(o,d,shell,door,angle)
      const t=panelHit(start,ray,panes[pane],length)
      if(t<length-1e-5)hits.push({car:current,pane,angle,t,x:origin.x+t*dir.x,y:origin.y+t*dir.y,z:origin.z+t*dir.z,
        dx:dir.x,dy:dir.y,dz:dir.z})
    }
  }
  return hits.sort((a,b)=>a.t-b.t)
}
// Transparent canopies are separate from the solid fuselage. Primitive hulls
// are measured in the same local frame as the renderer and the seat anchors.
const saucerRibs=Array.from({length:8},(_,i)=>{
  const q=(i+.5)*Math.PI/4
  const at=t=>[1.15*Math.sin(q)*Math.cos(t),1.07+1.07*Math.sin(t),1.15*Math.cos(q)*Math.cos(t)]
  return Array.from({length:9},(_,j)=>post(at(j*.16),at((j+1)*.16),.025,.025))
}).flat()
function traceCraft(o,d,kind,deploy,vehicle){
  let hit=Infinity
  const box=(w,base,top,back,front,x=0)=>{hit=Math.min(hit,rayBox(o,d,{x,w,base,h:top-base,z:(front+back)/2,d:front-back}))}
  const oval=(x,y,z,rx,ry,rz)=>{
    const a=(o.x-x)/rx,b=(o.y-y)/ry,c=(o.z-z)/rz,u=d.x/rx,v=d.y/ry,w=d.z/rz
    const A=u*u+v*v+w*w,B=a*u+b*v+c*w,C=a*a+b*b+c*c-1
    if(C<=0)hit=0
    else if(B<0&&B*B>=A*C)hit=Math.min(hit,(-B-Math.sqrt(B*B-A*C))/A)
  }
  if(kind==='mech'){
    box(2.53,2.42,3.54,-1.15,1.09)
    for(const [x,y,z,w,h,l] of mechChest)box(w,y-h/2,y+h/2,z-l/2,z+l/2,x)
    box(1.3,5.31,6.54,-.64,.77)
    for(const side of [-1,1]){
      box(1.02,3.28,5.51,-.79,1.03,side*1.58)
      box(.93,0,2.75,-.66,.79,side*.98)
      box(1.2,0,.65,-.89,1.23,side*.98)
    }
  }else if(kind==='railtank'){
    box(3.72,.21,1.64,-3.54,3.54)
    box(2.48,1.6,2.63,-1.53,1.21)
  }else if(kind==='spider'){
    oval(0,1.94,0,1.49,1.05,2.15)
    for(const side of [-1,1])for(const z of [-2.4,-.8,.8,2.4]){
      box(.38,.08,2.45,z-.24,z+.24,side*2.62)
      box(1.4,1.9,2.35,z*.78-.23,z*.78+.23,side*1.94)
    }
  }else if(kind==='skyfort'){
    box(7.3,.55,2.78,-8.45,8.61)
    box(9.98,2.55,3.06,-8.98,8.98)
    for(const [x,y,z,w,h,l] of bridgeWalls)box(w,y-h/2,y+h/2,z-l/2,z+l/2,x)
    for(const s of [-1,1])for(const z of [2.4,5.81])box(.45,3.06,3.4,z-1.225,z+1.225,3.65*s)
    for(const s of [-1,1])for(const z of [-5,5])oval(4*s,1.61,z,1,1.37,2.2)
  }else if(kind==='ufo2'){
    oval(0,.84,.2,1.37,.71,1.64)
    box(2.06,1.42,1.55,-.89,1.29)
    for(const side of [-1,1])oval(side*2.34,1.45,0,.84,.55,2.82)
  }else if(newCraft[kind])fleetHull(kind,box,oval,deploy)
  else if(isPressVan(vehicle.id)){
    box(2.04,.3,.86,-2.975,2.975)
    box(2.32,.51,2.35,-3.145,1.425)
    box(2.32,.506,1.454,1.392,3.142)
    box(2.32,2.29,2.37,1.285,3.135)
    box(2.28,2.35,3.59,-3.15,1.43)
    box(.76,3.59,pressHornTop,-2.01,.29)
    box(.054,1.45,2.304,3.085,3.165)
    box(2.126,1.341,1.487,2.829,3.115)
    for(const s of [-1,1]){
      for(const u of [1.51,2.997])box(.091,1.439,2.309,u-.051,u+.051,s*1.158)
      box(.037,1.48,2.288,2.606,2.664,s*1.174)
      box(.69,1.0365,1.6695,1.704,1.874,s*.574)
      for(const z of [-2.01,2.01])oval(s*1.118,.46,z,.138,.46,.46)
    }
  }
  else if(newRoad[kind]){
    const {cab,belt}=newRoad[kind],open=cab&&doorsMoving(vehicle)
    utilityHull(kind,box,oval,!!open)
    if(open)for(let i=0;i<cab.count;i++){
      const angle=doorAngle(vehicle['door'+i],i,vehicle)
      const front=i<2?cab.doorEnd:cab.doorStart,back=i<2?cab.doorStart:cab.quarter
      const [start,ray]=doorRay(o,d,cab,i,angle)
      hit=Math.min(hit,rayBox(start,ray,{x:(i&1?1:-1)*(cab.hingeX-.061),z:(front+back)/2,
        base:cab.base,w:.134,d:front-back,h:belt-cab.base}))
    }
  }
  else if(kind==='ufo'){
    oval(0,.74,0,2.3,.45,2.3)
    oval(0,.47,0,1.1,.46,1.1)
    oval(0,1.07,0,1.15,.04,1.15)
    oval(0,2.128,0,.18,.015,.18)
    if(rayBox(o,d,{x:0,z:0,w:2.34,d:2.34,base:1.05,h:1.1})<hit){
      for(const rib of saucerRibs)hit=Math.min(hit,tracePost(o,d,rib))
    }
  }
  else if(kind==='heli'){
    box(2.16,.25,1.23,-1.08,2.105)
    oval(0,.74,2.105,1.08,.49,.528)
    oval(0,1.295,-.64,1.08,.935,.86)
    for(let i=0;i<=8;i++)oval(0,1.07+.0525*i,-1.05-.17*i,.23,.23,.24)
    oval(0,1.484,-2.147,.135,.548,.548)
    box(1.78,2.12,2.29,.28,1.78)
  }else if(kind==='jet'){
    jetHull(box,oval)
  }else if(kind==='boat'){
    box(2.76,-.52,.89,-3.2,1.82)
    oval(0,.27,1.82,1.38,.62,1.38)
  }else{
    box(.72,.09,.62,-1.4,1.4)
    for(const side of [-1,1])for(const end of [-1,1])oval(side*.49,.35,end*.68,.16,.16,.2)
    box(.6,.55,1.22,.53,1.25)
  }
  return hit
}
function doorsMoving(v){
  return !v.roll&&v.hp!==0&&(v.door0||v.door1||v.stuck0||v.stuck1||v.door2||v.door3||v.stuck2||v.stuck3)
}
export function traceCar(origin,dir,v){
  const [o,d]=vehicleRay(origin,dir,v)
  if(racers[v.kind])return tracePrototype(o,d,v.kind)
  if(craftSpecs[v.kind]||newRoad[v.kind]||titanRoad[v.kind])return traceCraft(o,d,v.kind,v.deploy,v)
  const {w,d:length,belt,roof,seatY,seatZ,pillars}=roadSpecs[v.kind]
  const open=doorsMoving(v)
  if(Math.abs(o.x*d.z-o.z*d.x)>(open?2.85:Math.hypot(w,length)/2))return Infinity
  if(v.kind==='bike')return Math.min(rayBox(o,d,{x:0,z:0,w,d:length,h:belt}),
    rayBox(o,d,{x:0,z:.763,w:.48,d:.27,h:.5,base:.65}))
  let body=traceBody(o,d,v.kind)
  if(fixtures[v.kind])for(const b of fixtures[v.kind])body=Math.min(body,rayBox(o,d,b))
  if(rayBox(o,d,{x:0,z:0,w,d:length,base:belt-.16,h:roof-belt+.16})<body){
    const {posts,haunches}=carShell(v.kind)
    for(const p of posts)body=Math.min(body,tracePost(o,d,p))
    for(const panel of haunches)body=Math.min(body,panelHit(o,d,panel,body))
  }
  if(open){
    const shell=carShell(v.kind),{base,hingeX}=shell
    for(let seat=0;seat<4;seat++){
      const angle=doorAngle(v['door'+seat],seat,v)
      if(!angle)continue
      const doorStart=seat<2?shell.doorStart:shell.quarter
      const doorEnd=seat<2?shell.doorEnd:shell.doorStart
      const [start,ray]=doorRay(o,d,shell,seat,angle)
      body=Math.min(body,rayBox(start,ray,{x:seat&1?hingeX:-hingeX,z:(doorStart+doorEnd)/2,
        base,w:.13,d:doorEnd-doorStart,h:belt-base}))
    }
  }
  // Glass is penetrable, unlike the roof, dashboard, seat backs and window posts.
  const {cover}=carShell(v.kind)
  if(cover){
    for(const panel of cover)body=Math.min(body,panelHit(o,d,panel,body))
    const {seatX}=roadSpecs[v.kind]
    o.z-=seatZ
    body=Math.min(body,rayBox(o,d,{x:0,z:.604,w:1.862,d:.299,h:.136,base:seatY+.345}))
    // The reclined back follows z = -.21 - .76 * height. A shear keeps
    // the ray parameter unchanged and clears the space in front of the headrest.
    const origin={x:o.x,y:o.y-seatY,z:o.z+.76*(o.y-seatY)}
    const dir={x:d.x,y:d.y,z:d.z+.76*d.y}
    for(const side of [-1,1]){
      const x=seatX*side
      body=Math.min(body,rayBox(origin,dir,{x,z:-.215,w:.635,d:.119,h:.56}),
        rayBox(o,d,{x,z:-.658,w:.38,d:.115,h:.257,base:seatY+.56}))
    }
    return body
  }
  o.z-=seatZ
  let hit=Math.min(body,
    rayBox(o,d,{x:0,z:(pillars[0]+pillars[2])/2,w:w*.8,d:pillars[0]-pillars[2],h:.07,base:roof-.07}),
    rayBox(o,d,{x:0,z:.728,w:1.94,d:.38,h:.1,base:seatY+.50}))
  for(const side of [-1,1]){
    hit=Math.min(hit,
      rayBox(o,d,{x:side*.49,z:-.49,w:.74,d:.12,h:.255,base:seatY+.50}),
      rayBox(o,d,{x:side*.49,z:-.53,w:.44,d:.15,h:.296,base:seatY+.636}))
  }
  return hit
}
export function rollLift(v){
  const {w,height}=roadSpecs[v.kind]
  return Math.max(0,-height*Math.cos(v.roll))+w/2*Math.abs(Math.sin(v.roll))
}
export function cameraCar(origin,dir,v){
  if(isPressVan(v.id)){
    const [o,d]=vehicleRay(origin,dir,v)
    return Math.min(rayBox(o,d,{x:0,z:0,base:-.1,w:2.61,d:6.56,h:2.56}),
      rayBox(o,d,{x:0,z:-.86,base:2.25,w:2.46,d:4.76,h:1.43}),
      rayBox(o,d,{x:0,z:-.86,base:3.5,w:.94,d:2.48,h:.94}))
  }
  const [o,d]=local(origin,dir,v),size=roadSpecs[v.kind]??craftSpecs[v.kind]
  return rayBox(o,d,{x:0,z:0,base:-.1,w:size.w+.18,d:size.d+.18,h:size.height+.13})
}

export function cameraLimit(origin,dir,vehicles,own){
  let limit=traceWall(origin,dir)
  for(const v of vehicles)if(v.id!==own)limit=Math.min(limit,cameraCar(origin,dir,v))
  return limit
}

function humanParts(a){
  let gap=a.muzzleGap
  if(!a.vehicle&&(isGun(a.weapon)||a.crouch)&&gap==null){
    const pitch=a.pitch||0,yaw=a.yaw||0,c=Math.cos(pitch)
    gap=traceWall({x:a.x,y:a.y+eyeHeight(a),z:a.z},
      {x:Math.sin(yaw)*c,y:Math.sin(pitch),z:Math.cos(yaw)*c},.045)
  }
  return humanVolumes(a,!a.vehicle&&isThrowable(a.weapon),weapons[a.weapon]?.reload,gap)
}
export function traceActor(origin,dir,actor,vehicle,pad=0){
  const hit={dist:Infinity,part:null}
  if(actor.hp<=0) return hit
  if(!actor.role&&!actor.vehicle&&Number.isFinite(actor.bodyYaw))actor={...actor,yaw:actor.bodyYaw}
  const [o,d]=local(origin,dir,actor)
  if(vehicle)untilt(o,d,vehicle)
  if(Math.abs(o.x*d.z-o.z*d.x)>1+pad || Math.abs(o.y)>2+pad && o.y*d.y>=0) return hit
  // Transform each animated ellipsoid to a unit sphere, preserving world ray distance.
  if(vehicle&&deckPose(vehicle,actor.seat))actor={...actor,vehicle:null,weapon:0,action:'walk',aim:false}
  const pose=actor.role&&frogPose(actor)
  for(const b of pose?frogParts(actor,pose):humanParts(actor)){
    const rx=b.rx+pad,ry=b.ry+pad,rz=b.rz+pad
    const x=(o.x-b.x)/rx,y=(o.y-b.y)/ry,z=(o.z-b.z)/rz
    const u=d.x/rx,v=d.y/ry,w=d.z/rz
    const A=u*u+v*v+w*w,B=x*u+y*v+z*w,C=x*x+y*y+z*z-1
    const disc=B*B-A*C
    if(disc<0||!A) continue
    const t=C<=0?0:(-B-Math.sqrt(disc))/A
    if(t>=0 && t<hit.dist){hit.dist=t;hit.part=b.part}
  }
  if(pose && hit.part==='body'){
    const t=hit.dist
    hit.part=frogTorsoRegion(actor,pose,o.x+d.x*t,o.y+d.y*t,o.z+d.z*t)
  }
  return hit
}

// Weapons measure from the actor, while the renderer culls from the camera.
// Keep the complete target and any intervening vehicle hull inside the same
// budget. Include both the predicted anchor and latest server position.
export function combatDistance(me,pos,camera,quality,aim,mount){
  const base=mount||aim&&isSniper(me.weapon)?216:quality==='low'||quality==='ultraLow'?45:84
  const gun=!me.vehicle&&isGun(me.weapon)
  if(!gun)return base
  const offset=Math.max(Math.hypot(pos.x-camera.x,pos.z-camera.z),Math.hypot(me.x-camera.x,me.z-camera.z))
  return Math.max(base,weapons[me.weapon].range+offset+6)
}

// When crossing the shoreline the ray can continue below the pavement
// plane, but only as far as the water surface or the next bank.
export function terrainHit(o,d,limit){
  // Include the peaks of the outer mountain range.
  // Skip the entire march for long rays crossing the sky.
  if(Math.min(o.y,o.y+d.y*limit)>204)return Infinity
  // Sample only rays whose finite combat segment can reach uneven terrain.
  const x2=o.x+d.x*limit,z2=o.z+d.z*limit
  const diving=o.y<-.52&&wetAt(o.x,o.z)
  if(diving||o.y<0&&siteFloor(o.x,o.z,o.y)!=null||Math.max(o.x,x2)>1570&&Math.min(o.x,x2)<1770&&Math.max(o.z,z2)>-770&&Math.min(o.z,z2)<-646||
     Math.max(o.x,x2)>576&&Math.max(o.z,z2)>528 ||
     Math.max(o.x,x2)>0&&Math.min(o.x,x2)<174&&Math.min(o.z,z2)<-697&&Math.max(o.z,z2)>-765 ||
     Math.min(o.x,x2)<-576&&Math.min(o.z,z2)<-480 ||
     Math.max(o.x,x2)>arena.x-arena.rim&&Math.min(o.x,x2)<arena.x+arena.rim&&
       Math.max(o.z,z2)>arena.z-arena.end&&Math.min(o.z,z2)<arena.z+arena.end ||
     Math.max(o.x,x2)>86&&Math.min(o.x,x2)<106&&Math.min(o.z,z2)<-390&&Math.max(o.z,z2)>-568 ||
     Math.max(o.x,x2)>408&&parking.some(p=>Math.max(o.x,x2)>=p.x-24&&Math.min(o.x,x2)<=p.x+24&&Math.max(o.z,z2)>=p.z-24&&Math.min(o.z,z2)<=p.z+36)){
    const below=t=>{
      const x=o.x+t*d.x,z=o.z+t*d.z
      return o.y+t*d.y<=((o.y<0?siteFloor(x,z,o.y):null)??(diving&&wetAt(x,z)?seabed(x,z):null)??stuntSurface(x,z)??basement(x,z)??terrain(x,z))
    }
    for(let s=0;s<limit;s+=1){
      let a=s,b=Math.min(s+1,limit)
      if(!below(b))continue
      for(let i=0;i<14;i++){const m=(a+b)/2;if(below(m))b=m;else a=m}
      return b
    }
    return Infinity
  }
  if(d.y>=0)return Infinity
  const floor=Math.max(0,-o.y/d.y)
  const x=o.x+floor*d.x,z=o.z+floor*d.z
  for(const r of water){
    if(Math.abs(x-r.x)>r.w/2||Math.abs(z-r.z)>r.d/2)continue
    const bankX=d.x?(r.x+Math.sign(d.x)*r.w/2-o.x)/d.x:Infinity
    const bankZ=d.z?(r.z+Math.sign(d.z)*r.d/2-o.z)/d.z:Infinity
    return Math.max(0,Math.min(bankX,bankZ,(r.y-o.y)/d.y))
  }
  return o.y>0?floor:Infinity
}

// Use the same centre ray for HUD projection and the server's individual pellets.
// Probe along the bumper at parking speed. Exclude our own shell and riders.
export function parkClearance(car,state){
  const {w,d}=roadSpecs[car.kind],s=Math.sin(car.yaw),c=Math.cos(car.yaw)
  const cars=[...state.vehicles.values()].filter(v=>v.id!==car.id&&Math.hypot(v.x-car.x,v.z-car.z)<11)
  const actors=[...state.players.values(),...state.npcs.values()].filter(a=>!a.vehicle&&a.hp&&Math.hypot(a.x-car.x,a.z-car.z)<8)
  return [1,-1].map(sign=>{
    let gap=3
    const dir={x:s*sign,y:0,z:c*sign}
    for(const u of [-.44,-.22,0,.22,.44]){
      const start={x:car.x+s*sign*(d/2-.18)+u*w*c,y:car.y+.49,z:car.z+c*sign*(d/2-.18)-u*w*s}
      const {end}=traceScene(car,start,dir,gap+.18,cars,actors,state.craft,state.poles)
      gap=Math.max(0,Math.min(gap,Math.hypot(end.x-start.x,end.z-start.z)-.18))
    }
    return gap
  })
}

const quarantineDoor={x:1552,z:-1422.8,w:.38,d:2.36,h:3.14,base:-16}
const labBlastDoor={x:1595.5,z:-1440.5,w:.49,d:5,h:5,base:-65}
export function traceScene(source, origin, dir, range, vehicles, actors, craft, changes) {
  const contact={}
  let wall=traceWall(origin,dir,0,contact,changes)
  if(contact.wall&&wall<range+1)wall=bayStop(contact.wall,origin,dir,wall,changes)
  // The camera may clear a low sill while the barrel is still behind it.
  // Only sweep the short path from the shoulder to the muzzle. Keep the
  // original optical centre and full range once the weapon is clear.
  if(source&&!source.vehicle&&!source.role&&isGun(source.weapon)&&
     Math.abs(origin.y-source.y-eyeHeight(source))<.03&&
     Math.hypot(origin.x-source.x,origin.z-source.z)<.06){
    const reach=barrelLengths[source.weapon]+.3,side=source.yaw||0
    const stock={x:origin.x-.14*Math.cos(side),y:origin.y-.16,z:origin.z+.14*Math.sin(side)}
    const block={},stop=traceWall(stock,dir,.024,block,changes)
    if(stop<reach&&stop<wall){
      wall=stop
      contact.post=block.post
    }
  }
  if(source?.lab?.shutter){
    const stop=rayBox(origin,dir,quarantineDoor)
    if(stop<wall){wall=stop;contact.post=undefined}
  }
  if(origin.y< -54&&origin.x>1500&&origin.z< -1300&&!source?.lab?.vaultOpen){
    const stop=rayBox(origin,dir,labBlastDoor)
    if(stop<wall){wall=stop;contact.post=undefined}
  }
  let d = Math.min(range, terrainHit(origin,dir,Math.min(wall,range,worldDiagonal)), wall), target, part, mounted
  const post=traceShaft(origin,dir,d,changes)
  if(post)d=post.time
  for (const v of mobileBodies(vehicles,craft)) {
    if(source?.rideGun&&source.vehicle===v.id)continue
    const extent=Math.max(6,fleetSpecs[v.kind].radius+.5)
    if (Math.abs(v.x-origin.x)>d+extent || Math.abs(v.z-origin.z)>d+extent) continue
    // Both arrays and single-pass Map iterators are used by the HUD and server.
    if(v.accel||v.dive||v.sway||v.spin||v.roll||v.pitch||v.bank||Math.abs(v.x-flyoverX)<5.7||Math.abs(v.y)>.1)(mounted??=new Map()).set(v.id,v)
    const t = traceCar(origin, dir, v)
    if (t < d) {
      target = v
      d = t
    }
  }
  for (const a of actors) {
    if (!a.hp || a === source || source?.rideGun&&a.vehicle===source.vehicle || Math.hypot(origin.x - a.x, origin.z - a.z) > d + 1) continue
    const across = (a.x - origin.x) * dir.z - (a.z - origin.z) * dir.x
    if (Math.abs(across) > 1.1) continue
    const hit = traceActor(origin, dir, a,a.vehicle&&mounted?.get(a.vehicle))
    if (hit.dist < d) {
      d = hit.dist
      part = hit.part
      target = a
    }
  }
  return { target, part, post:target?undefined:post?.id??(d===wall?contact.post:undefined), end: {x:origin.x+dir.x*d, y:origin.y+dir.y*d, z:origin.z+dir.z*d} }
}

export function lockPoint(a){
  const h=a.seats?(a.kind==='hoverbike'?.36:a.kind==='boat'||a.kind==='bike'?.46:.74):a.crouch?.68:.93
  return {x:a.x,y:a.y+h,z:a.z}
}

const shellRadius=.09
function surfaceNormal(o,d,t,b,pad=0){
  const x=o.x+t*d.x-b.x,y=o.y+t*d.y-(b.base??0)-b.h/2,z=o.z+t*d.z-b.z
  const dx=Math.abs(Math.abs(x)-b.w/2-pad),dy=Math.abs(Math.abs(y)-b.h/2-pad),dz=Math.abs(Math.abs(z)-b.d/2-pad)
  if(dy<=dx&&dy<=dz)return {x:0,y:Math.sign(y),z:0}
  if(dx<=dz)return {x:Math.sign(x),y:0,z:0}
  return {x:0,y:0,z:Math.sign(z)}
}

function throwSweep(g,d,travel,state){
  let hit
  const consider=(t,n,material)=>{
    if(!Number.isFinite(t)||t<0||t>travel||t>=hit?.t)return
    const dot=n.x*d.x+n.y*d.y+n.z*d.z
    if(dot>=-1e-8)return
    hit={t,n,material}
  }
  const x=g.x+d.x*travel,z=g.z+d.z*travel
  const lake=water.find(r=>Math.abs(x-r.x)<=r.w/2&&Math.abs(z-r.z)<=r.d/2)
  const y=(lake?.y??ground(x,z,g.y))+shellRadius
  if(d.y<0&&g.y+d.y*travel<=y)consider(Math.max(0,(y-g.y)/d.y),{x:0,y:1,z:0},lake?'water':'road')
  for(const [axis,n] of [['x','X'],['z','Z']]){
    if(!d[axis])continue
    const side=Math.sign(d[axis])
    const edge=airBounds[(side>0?'max':'min')+n]-side*shellRadius
    const t=(edge-g[axis])/d[axis]
    if(t<=travel)consider(t,{x:0,y:0,z:0,[axis]:-side},'stone')
  }
  const post=traceShaft(g,d,travel,state.poles,shellRadius)
  if(post)consider(post.time,post.normal,'metal')
  for(const b of nearbyWalls(g.x,g.z,travel+shellRadius)){
    if(b.signal&&fallenSignal(state.poles,b.signal))continue
    const t=rayBox(g,d,b,shellRadius)
    if(t<=travel)consider(t,surfaceNormal(g,d,t,b,shellRadius),b.post?'metal':'stone')
  }
  for(const fleet of [state.vehicles,state.craft])for(const v of rows(fleet)){
    if(Math.abs(v.x-g.x)>travel+6||Math.abs(v.z-g.z)>travel+6)continue
    const t=traceCar(g,d,v)
    if(t>travel+shellRadius)continue
    const [origin,dir]=local(g,d,v)
    const s=roadSpecs[v.kind]??craftSpecs[v.kind]
    const n=surfaceNormal(origin,dir,t,{x:0,z:0,w:s.w,d:s.d,h:s.height})
    const c=Math.cos(v.yaw),u=Math.sin(v.yaw)
    const normal={x:n.x*c+n.z*u,y:n.y,z:n.z*c-n.x*u}
    if(normal.x*d.x+normal.y*d.y+normal.z*d.z>=0)Object.assign(normal,{x:-d.x,y:-d.y,z:-d.z})
    consider(Math.max(0,t-shellRadius),normal,'metal')
  }
  for(const group of [state.players,state.npcs])for(const a of rows(group)){
    if(!a.hp||a.id===g.by||Math.abs(a.x-g.x)>travel+1||Math.abs(a.z-g.z)>travel+1)continue
    let mount
    if(a.vehicle){
      const fleet=craftSpecs[a.kind]?state.craft:state.vehicles
      mount=fleet?.get?.(a.vehicle)??fleet?.find?.(v=>v.id===a.vehicle)
    }
    // Sweep the ball radius laterally too, including gaps between feet.
    const t=traceActor(g,d,a,mount,shellRadius).dist
    if(t<=travel)consider(t,{x:-d.x,y:-d.y,z:-d.z},'body')
  }
  return hit
}

// Identical fixed-step integration is used for local previews and authoritative
// throws. Sweep each segment to prevent tunnelling through narrow posts.
export function stepThrow(g,state,dt=1/30,lab=state.lab,time=state.time??0){
  g.fuse=g.fuse<=dt+1e-8?0:g.fuse-dt
  if(g.rest)return
  const mode=lab?.gravity&&gravityRoom(g)?fieldMode(lab.gravity,time):0
  const force=mode===2?-16:mode===3?0:mode===1?4:weightless(g)?5:16
  g.vy-=force*dt
  const speed=Math.hypot(g.vx,g.vy,g.vz)
  if(!speed)return
  const dir={x:g.vx/speed,y:g.vy/speed,z:g.vz/speed}
  let travel=dt*speed
  let hit=throwSweep(g,dir,travel,state)
  const gate=g.y< -22&&trainingCrossing(g,dir,hit?.t??travel,shellRadius)
  if(gate){
    const {dist,exit}=gate
    let clear=true
    for(const group of [rows(state.players),rows(state.npcs)])for(const a of group){
      if(a.hp&&exit.y>=a.y-.1&&exit.y<a.y+1.95&&Math.hypot(a.x-exit.x,a.z-exit.z)<.68)clear=false
    }
    if(clear){
      Object.assign(g,exit,{vx:-g.vx,vz:-g.vz,yaw:Math.atan2(-g.vx,-g.vz),warpSeq:(g.warpSeq||0)+1})
      Object.assign(dir,gate.dir)
      travel-=dist
      hit=throwSweep(g,dir,travel,state)
    }else hit={t:Math.max(0,dist-.1),n:{x:0,y:0,z:-Math.sign(dir.z)},material:'metal'}
  }
  const step=hit?.t??travel
  g.x+=dir.x*step
  g.y+=dir.y*step
  g.z+=dir.z*step
  if(!hit)return
  const {n,material}=hit
  g.x+=.002*n.x
  g.y+=.002*n.y
  g.z+=.002*n.z
  if(g.weapon===WEAPON.MOLOTOV){g.fuse=0;g.rest=true;g.vx=g.vy=g.vz=0;return material}
  const normal=g.vx*n.x+g.vy*n.y+g.vz*n.z
  const friction=material==='body'?.3:.58
  const rebound=normal*(friction+weapons[g.weapon].bounce)
  g.vx=g.vx*friction-rebound*n.x
  g.vy=g.vy*friction-rebound*n.y
  g.vz=g.vz*friction-rebound*n.z
  if(material==='water'||n.y>.7&&Math.hypot(g.vx,g.vy,g.vz)<1.25){
    g.vx=g.vy=g.vz=0
    g.rest=true
  }
  if(Math.abs(normal)<1)return
  g.bounces++
  return material
}
