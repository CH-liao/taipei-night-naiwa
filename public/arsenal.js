// IDs are persistent in the inventory and the wire format. Wheel order is independent.
export const groups=[[0,1,9,10],[2,11,12],[3,13],[4,14],[5,15,16],[6,17,18],[19,20,21],[8,7,22,23]]
export const groupNames=['近戰','手槍','衝鋒槍','霰彈槍','突擊步槍','狙擊槍','重型武器','投擲物']
export const defaultSlots=groups.map(g=>g[0])
export const reloadSpeed=1.5
// Scale the interval once at the shared source. Reload, thermal budget,
// spool, tracking and the NPC decision clock are independent of this.
export const cooldownScale=.5
export const meleeScale=k=>k===0?.5:.2
// Delay only auto-repeat. Releasing and clicking again uses the regular cooldown.
export const fistHoldDelay=.2
const base=[0,1,2,3,4,5,6,7,8,1,1,2,2,3,4,5,5,6,6,5,5,4,7,8]
export const weapons = [
  {name:'徒手',damage:19,range:1.7,rate:.36,clip:0,reload:0,spread:0,price:0},
  {name:'短棍',damage:34,range:2.2,rate:.52,clip:0,reload:0,spread:0,price:120},
  {name:'手槍',damage:35,range:64,rate:.24,clip:12,reload:1.3,spread:.009,price:260},
  {name:'衝鋒槍',damage:18,range:54,rate:.09,clip:30,reload:1.7,spread:.037,price:520},
  {name:'霰彈槍',damage:14,range:30,rate:.8,clip:6,reload:2.3,individual:true,spread:.085,price:650},
  {name:'步槍',damage:30,range:90,rate:7/30,clip:25,reload:2,spread:.017,price:800},
  {name:'精準步槍',damage:104,range:860,rate:1.3,clip:5,reload:2.6,spread:.002,price:1100},
  {name:'震爆球',damage:115,range:22,rate:1.1,clip:1,reload:0,spread:0,price:300,
    throwable:true,max:30,pack:3,fuse:1.5,radius:6,speed:17,boost:4,bounce:.29,stun:.4},
  {name:'手榴彈',damage:135,range:26,rate:1.3,clip:1,reload:0,spread:0,price:360,
    throwable:true,max:30,pack:3,fuse:2,radius:7,speed:16,boost:6,bounce:.38,stun:0},
  {name:'棒球棒',damage:48,range:2.48,rate:.72,clip:0,reload:0,spread:0,price:190},
  {name:'戰術小刀',damage:26,range:1.68,rate:.32,clip:0,reload:0,spread:0,price:180},
  {name:'重型手槍',damage:53,range:74,rate:.43,clip:8,reload:1.65,spread:.012,price:490},
  {name:'消音手槍',damage:29,range:52,rate:.22,clip:15,reload:1.55,spread:.007,price:430,silent:true},
  {name:'戰術衝鋒槍',damage:23,range:63,rate:.12,clip:32,reload:1.93,spread:.022,price:680},
  {name:'半自動霰彈槍',damage:11,range:26,rate:.46,clip:8,reload:2.7,spread:.104,price:890,pellets:7},
  {name:'卡賓步槍',damage:27,range:82,rate:.18,clip:30,reload:1.83,spread:.02,price:950},
  {name:'重型步槍',damage:43,range:109,rate:.32,clip:20,reload:2.45,spread:.023,price:1240},
  {name:'重型狙擊槍',damage:132,range:1040,rate:1.95,clip:4,reload:3.55,spread:.0015,price:1650},
  {name:'半自動狙擊槍',damage:64,range:725,rate:.59,clip:10,reload:2.36,spread:.004,price:1320},
  {name:'加特林',damage:12,range:84,rate:1/18,clip:300,reserve:6000,reload:4.9,spread:.045,price:4200,spinUp:.45,heatPerShot:1/360,vehicleMultiplier:1.3225},
  {name:'火箭筒',damage:250,blast:150,vehicleMultiplier:1.4,range:170,rate:3.2,clip:1,reserve:12,reload:3.2,spread:.003,price:3650,
    launcher:true,radius:7,speed:42,fuse:4,bounce:0},
  {name:'榴彈發射器',damage:112,blast:112,range:56,rate:.68,clip:6,reserve:36,reload:3,individual:true,spread:.012,price:3100,
    launcher:true,radius:5.5,speed:23,fuse:1.85,bounce:.44},
  {name:'煙霧彈',damage:0,range:24,rate:1.2,clip:1,reload:0,spread:0,price:210,
    throwable:true,max:30,pack:3,fuse:1.25,radius:5.8,speed:16,boost:5,bounce:.32,stun:0},
  {name:'燃燒瓶',damage:22,range:21,rate:1.45,clip:1,reload:0,spread:0,price:270,
    throwable:true,max:30,pack:3,fuse:2.7,radius:4.2,speed:15,boost:4,bounce:0,stun:0}
]
for(const [i,g] of groups.entries())for(const k of g){
  Object.assign(weapons[k],{category:i,base:base[k]})
  weapons[k].reload/=reloadSpeed
  weapons[k].rate*=cooldownScale
  if(i===0)weapons[k].rate*=meleeScale(k)
}
// The old rocket cooldown was the duration of the breech cycle. The shot
// lock now expires earlier but a repeat still needs a loaded rocket.
export const fireInterval=(k,heavy=false)=>k===20?weapons[k].reload*cooldownScale:
  weapons[k].rate*(heavy?1.6:1)
export const repeatInterval=k=>k===20?weapons[k].reload:fireInterval(k)
export function reloadDuration(k,mag){
  if(!mag)return 0
  const w=weapons[k],count=Math.min(w.clip-mag.ammo,mag.reserve)
  if(!(count>0))return 0
  return w.individual?w.reload*(count/w.clip):w.reload
}
// Keep the whole remaining time on the wire. Tick overshoot carries across
// shells, so a six-round reload still takes exactly one magazine interval.
export function pendingLoads(k,remaining){
  const w=weapons[k]
  return w.individual?Math.ceil(remaining*w.clip/w.reload-1e-8):Number(remaining>0)
}
export function reloadPhase(k,remaining,duration=weapons[k]?.reload){
  if(!remaining||!duration)return 1
  const period=duration/(weapons[k].individual?weapons[k].clip:1)
  // Packet values are rounded to 1 ms, including the start of each insert.
  const cycle=weapons[k].individual?Math.ceil((remaining-.00051)/period):1
  return Math.max(0,Math.min(1,Math.max(1,cycle)-remaining/period))
}
export function insertedRound(k,previous,remaining,spentReserve=false){
  if(!(previous>remaining&&(remaining>0||spentReserve)))return false
  const w=weapons[k],period=w.reload/(w.individual?w.clip:1)
  return Math.ceil(previous/period-.23)>Math.ceil(remaining/period-.23)
}
export const categoryOf=k=>weapons[k]?.category??-1
export const riderWeapon=k=>categoryOf(k)===1||categoryOf(k)===2
export const isMelee=k=>categoryOf(k)===0
export const isGun=k=>categoryOf(k)>0&&categoryOf(k)<7
export const isThrowable=k=>categoryOf(k)===7
export const isSniper=k=>categoryOf(k)===5
export const scopedRifle=(me,view)=>!!(me?.hp&&!me.vehicle&&view?.aim&&!view.photo&&isSniper(me.weapon))
export const scopePower=view=>view.scopeZoom||2
export const isLauncher=k=>weapons[k]?.launcher===true
export const baseOf=k=>base[k]??0
export const reserveLimit=k=>weapons[k]?.reserve??weapons[k]?.max??(weapons[k]?.clip??0)*60
// One thermal budget follows the player, including time spent stowing the gun.
export function spool(p,held,dt){
  const driving=held&&!p.overheat
  p.spin=Math.min(1,Math.max(0,(p.spin||0)+dt*(driving?1/.45:-1/.62)))
  if(!driving)p.heat=Math.max(0,(p.heat||0)-dt*.24)
  if(p.heat<=.25)p.overheat=false
}
export function smokeBetween(list,a,b){
  if(!list)return false
  for(const g of list){
    if(g.kind!=='smoke')continue
    const x=b.x-a.x,y=(b.y-a.y)*1.7,z=b.z-a.z
    const dx=g.x-a.x,dy=(g.y+1.1-a.y)*1.7,dz=g.z-a.z
    const q=Math.max(0,Math.min(1,(dx*x+dy*y+dz*z)/(x*x+y*y+z*z||1)))
    const r=weapons[22].radius*Math.min(1,g.fuse,Math.max(.15,(9-g.fuse)*1.5))
    if((dx-x*q)**2+(dy-y*q)**2+(dz-z*q)**2<r*r)return true
  }
  return false
}
export function dispersion(p,k,aimed,extra=false){
  const w=weapons[k]
  if(aimed&&!extra)return 0
  const movement=Math.min(1,(p.speed||0)/7.5)
  return w.spread*(p.airborne?1.38:1+movement*.29)*(p.crouch?.82:1)
}
