// IDs are persistent in the inventory and the wire format. Wheel order is independent.
export const WEAPON=Object.freeze({
  FIST:0,BATON:1,PISTOL:2,SMG:3,
  SHOTGUN:4,RIFLE:5,SNIPER:6,STUN:7,
  GRENADE:8,BAT:9,KNIFE:10,HEAVY_PISTOL:11,
  SILENCED_PISTOL:12,TACTICAL_SMG:13,AUTO_SHOTGUN:14,CARBINE:15,
  HEAVY_RIFLE:16,HEAVY_SNIPER:17,MARKSMAN:18,GATLING:19,
  ROCKET:20,GRENADE_LAUNCHER:21,SMOKE:22,MOLOTOV:23
})
export const groups=[
  [WEAPON.FIST,WEAPON.BATON,WEAPON.BAT,WEAPON.KNIFE],
  [WEAPON.PISTOL,WEAPON.HEAVY_PISTOL,WEAPON.SILENCED_PISTOL],
  [WEAPON.SMG,WEAPON.TACTICAL_SMG],
  [WEAPON.SHOTGUN,WEAPON.AUTO_SHOTGUN],
  [WEAPON.RIFLE,WEAPON.CARBINE,WEAPON.HEAVY_RIFLE],
  [WEAPON.SNIPER,WEAPON.HEAVY_SNIPER,WEAPON.MARKSMAN],
  [WEAPON.GATLING,WEAPON.ROCKET,WEAPON.GRENADE_LAUNCHER],
  [WEAPON.GRENADE,WEAPON.STUN,WEAPON.SMOKE,WEAPON.MOLOTOV]
]
export const groupNames=['近戰','手槍','衝鋒槍','霰彈槍','突擊步槍','狙擊槍','重型武器','投擲物']
export const defaultSlots=groups.map(g=>g[0])
// Delay only auto-repeat. Releasing and clicking again uses the regular cooldown.
export const fistHoldDelay=.2
const base=[
  WEAPON.FIST,WEAPON.BATON,WEAPON.PISTOL,WEAPON.SMG,
  WEAPON.SHOTGUN,WEAPON.RIFLE,WEAPON.SNIPER,WEAPON.STUN,
  WEAPON.GRENADE,WEAPON.BATON,WEAPON.BATON,WEAPON.PISTOL,
  WEAPON.PISTOL,WEAPON.SMG,WEAPON.SHOTGUN,WEAPON.RIFLE,
  WEAPON.RIFLE,WEAPON.SNIPER,WEAPON.SNIPER,WEAPON.RIFLE,
  WEAPON.RIFLE,WEAPON.SHOTGUN,WEAPON.STUN,WEAPON.GRENADE
]
export const weapons = [
  {name:'徒手',damage:19,range:1.7,rate:.36,heavyRate:.576,clip:0,reload:0,spread:0,price:0},
  {name:'短棍',damage:34,range:2.2,rate:.52,heavyRate:.832,clip:0,reload:0,spread:0,price:120},
  {name:'手槍',damage:35,range:128,rate:.12,clip:12,reload:13/15,spread:.009,price:260},
  {name:'衝鋒槍',damage:18,range:108,rate:.045,clip:30,reload:17/15,spread:.037,price:520},
  {name:'霰彈槍',damage:14,range:60,rate:.4,clip:6,reload:23/15,individual:true,spread:.085,price:650},
  {name:'步槍',damage:30,range:180,rate:7/60,clip:25,reload:4/3,spread:.017,price:800},
  {name:'精準步槍',damage:104,range:1720,rate:.65,clip:5,reload:26/15,spread:0,price:1100},
  {name:'震爆球',damage:115,range:110,rate:.55,clip:1,reload:0,spread:0,price:300,
    throwable:true,max:30,pack:3,fuse:1.5,radius:6,speed:17,boost:4,bounce:.29,stun:.4},
  {name:'手榴彈',damage:135,range:130,rate:.65,clip:1,reload:0,spread:0,price:360,
    throwable:true,max:30,pack:3,fuse:2,radius:7,speed:16,boost:6,bounce:.38,stun:0},
  {name:'棒球棒',damage:48,range:2.48,rate:.72,heavyRate:1.152,clip:0,reload:0,spread:0,price:190},
  {name:'戰術小刀',damage:26,range:1.68,rate:.32,heavyRate:.512,clip:0,reload:0,spread:0,price:180},
  {name:'重型手槍',damage:53,range:148,rate:.215,clip:8,reload:1.1,spread:.012,price:490},
  {name:'消音手槍',damage:29,range:104,rate:.11,clip:15,reload:31/30,spread:.007,price:430,silent:true},
  {name:'戰術衝鋒槍',damage:23,range:126,rate:.06,clip:32,reload:193/150,spread:.022,price:680},
  {name:'半自動霰彈槍',damage:11,range:52,rate:.23,clip:8,reload:1.8,spread:.104,price:890,pellets:7},
  {name:'卡賓步槍',damage:27,range:164,rate:.09,clip:30,reload:1.22,spread:.02,price:950},
  {name:'重型步槍',damage:43,range:218,rate:.16,clip:20,reload:49/30,spread:.023,price:1240},
  {name:'重型狙擊槍',damage:132,range:2080,rate:.975,clip:4,reload:71/30,spread:0,price:1650},
  {name:'半自動狙擊槍',damage:64,range:1450,rate:.295,clip:10,reload:118/75,spread:0,price:1320},
  {name:'加特林',damage:12,range:168,rate:1/36,clip:300,reserve:6000,reload:49/15,spread:.045,price:4200,spinUp:.45,heatPerShot:1/360},
  {name:'火箭筒',damage:250,blast:150,range:340,rate:16/15,clip:1,reserve:12,reload:32/15,spread:.003,price:3650,
    launcher:true,radius:7,speed:42,fuse:8,bounce:0},
  {name:'榴彈發射器',damage:112,blast:112,range:112,rate:.34,clip:6,reserve:36,reload:2,individual:true,spread:.012,price:3100,
    launcher:true,radius:5.5,speed:23,fuse:1.85,bounce:.44},
  {name:'煙霧彈',damage:0,range:120,rate:.6,clip:1,reload:0,spread:0,price:210,
    throwable:true,max:30,pack:3,fuse:1.25,radius:5.8,speed:16,boost:5,bounce:.32,stun:0},
  {name:'燃燒瓶',damage:22,range:105,rate:.725,clip:1,reload:0,spread:0,price:270,
    throwable:true,max:30,pack:3,fuse:2.7,radius:4.2,speed:15,boost:4,bounce:0,stun:0}
]
for(const [i,g] of groups.entries())for(const k of g){
  Object.assign(weapons[k],{category:i,base:base[k]})
}
// Trigger recovery and a full rocket reload are separate clocks.
export const fireInterval=(k,heavy=false)=>heavy?weapons[k].heavyRate??weapons[k].rate:weapons[k].rate
export const repeatInterval=k=>k===WEAPON.ROCKET?weapons[k].reload:weapons[k].rate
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
export const throwLoft=.24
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
    const r=weapons[WEAPON.SMOKE].radius*Math.min(1,g.fuse,Math.max(.15,(9-g.fuse)*1.5))
    if((dx-x*q)**2+(dy-y*q)**2+(dz-z*q)**2<r*r)return true
  }
  return false
}
export function dispersion(p,k,aimed,extra=false){
  const w=weapons[k]
  if(aimed&&!extra)return 0
  const movement=Math.min(1,(p.speed||0)/7.5)
  const travel=p.airborne?.38:movement*.29
  // Keep the shotgun pellet fan and launcher preview independent of hip accuracy.
  // Movement adds to the cone, so scale the two widths separately.
  const width=extra||isLauncher(k)?1+travel:.30+.35*travel
  return w.spread*width*(p.crouch?.82:1)
}
