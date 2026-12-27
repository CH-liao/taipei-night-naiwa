import {fleetContracts} from './fleet-contracts.js'
import {regionRoads} from './world-regions.js'
import {venues,marinas,roads,expressRoads} from './map.js'

const stop=(name,x,z,mode='walk')=>({name,x,z,mode})
export const contracts=[
  {name:'西門快遞',reward:440,seconds:110,steps:[
    stop('西門取件',16,-9.8),stop('軍需店外簽收',31,-9.4),stop('送到大稻埕',-32,38.3)]},
  {name:'機場環線',reward:980,seconds:150,steps:[
    stop('西門出發',16,-2,'drive'),stop('信義路口',93,48,'drive'),stop('機場大道',96,183,'drive'),
    stop('南港折返',192,0,'drive'),stop('車行終點',24,-48,'drive')]},
  {name:'夜班轉運',reward:1280,seconds:245,steps:[
    stop('車行門口取貨',24,-61),...venues.slice(0,2).map(v=>stop(v.name+' 室內交接',v.x,v.z)),
    stop('航廈南側卸貨',-30,124)]},
  {name:'水上急送',reward:1290,seconds:215,steps:[
    ...[1,0,2,3].map(i=>stop(marinas[i].name,-117,marinas[i].z,'boat'))]},
  {name:'空中巡檢',reward:1520,seconds:230,steps:[
    stop('機場起飛',0,121,'air'),stop('燈港上空',78,242,'air'),stop('東區上空',231,-24,'air'),
    stop('北門上空',-28,-213,'air'),stop('返回機場',0,144,'air')]}
]
export const allContracts=[...contracts,...fleetContracts]
export const modPrices=[0,1250,2850]
export const bonusJob=seconds=>Math.floor(seconds/180)%allContracts.length
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const modes={walk:'徒步',drive:'駕車',air:'航空',boat:'水上'}
export const streets=[...expressRoads,...regionRoads,{x1:0,z1:96,x2:0,z2:162,w:12},
  ...roads.flatMap(i=>[{x1:i,z1:-96,x2:i,z2:96,w:12},{x1:-96,z1:i,x2:96,z2:i,w:12}])]
export function project(p,r){
  return {x:Math.min(r.x2,Math.max(r.x1,p.x)),z:Math.min(r.z2,Math.max(r.z1,p.z))}
}
export function nearbyBays(p){
  const bays=[]
  for(const r of streets){
    const near=project(p,r)
    if(gap(p,near)>40)continue
    const horizontal=r.z1===r.z2
    for(const offset of [0,-7,7,-14,14])for(const side of [1,-1]){
      const curb=side*(r.w/2-.85)
      const bay={x:near.x+(horizontal?offset:curb),z:near.z+(horizontal?curb:offset),
        yaw:horizontal?side*Math.PI/2:side===1?Math.PI:0}
      if(gap(bay,project(bay,r))>Math.abs(curb)+.01)continue
      if(gap(bay,p)<3||streets.some(other=>other!==r&&gap(bay,project(bay,other))<other.w/2+2.5))continue
      bays.push(bay)
    }
  }
  return bays.sort((a,b)=>gap(a,p)-gap(b,p))
}
