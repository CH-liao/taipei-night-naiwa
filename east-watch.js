import {armouredBay,flightLine,supportLine,sentries,insidePost} from './public/east-post.js'
import {WEAPON} from './public/arsenal.js'
import {combatWings} from './public/map.js'
import {runwayStand} from './airport-operations.js'
import {action,angle,direction,distance,eyes,nearest,wrap,clamp} from './simulation-common.js'

const {sin,atan2,abs}=Math
export function facilityStrike(w,p,point){
  if(!p?._?.trespass||p.role||!point||point.y<.35||point.y>17.2)return
  const struck=flightLine.some(b=>{
    const u=abs(point.x-b.x),v=abs(point.z-b.z)
    return u<25.6&&v<28.1&&(point.y>=15.9||point.x<b.x-23.4||v>=26.35)
  })
  if(!struck)return
  const m=p._
  if(m.facilityAt>w.time)return
  m.facilityAt=w.time+.32
  m.facilityHits=w.time<(m.facilityUntil||0)?m.facilityHits+1:1
  m.facilityUntil=w.time+7
  if(m.facilityHits>=4){
    m.retaliateUntil=w.time+12
    m.baseHits=Math.max(3,m.baseHits||0)
  }
}

export function watchDistrict(w,npc,car,random){
  let deployed=false,next=0
  const guards=[],fishers=new Map()
  function deploy(){
    deployed=true
    for(const a of armouredBay)car(a.kind,a)
    for(const [i,v] of [...flightLine,...supportLine].entries()){
      const pad=runwayStand({...v,rotation:v.kind?['gunship','heli','tandem']:combatWings},'east'+i,random,v.kind)
      w.runways.push(pad)
      w.craft.push(pad.plane)
    }
    for(const [i,[x,z]] of sentries.entries()){
      const n=npc('swat',{x,z,yaw:-Math.PI/2})
      n.id='nPost-'+i
      n.job='guard'
      n._.sector=i
      guards.push(n)
    }
    const weapons=[WEAPON.RIFLE,WEAPON.GATLING,WEAPON.HEAVY_SNIPER,WEAPON.ROCKET,WEAPON.GRENADE,WEAPON.AUTO_SHOTGUN]
    for(const [i,weapon] of weapons.entries()){
      for(const point of [{x:1582+i*21,z:-873},{x:1595+i*30,z:-699,y:-6},{x:1640+i*20,z:-348}]){
        const item={...point,weapon}
        w.seed.push(item)
        w.spawnItem(item)
      }
    }
  }
  return ()=>{
    const players=w.players.values()
    let active=false
    for(const p of players){
      const m=p._,inside=p.hp&&!p.bot&&insidePost(p.x,p.z)&&p.y<24
      if(inside&&!m.trespass)w.notice(p.id,'東衛外圍 · 通道開放，請留意管制設施')
      if(inside&&!m.trespass)m.inspectAt=w.time+8
      m.trespass=!!inside
      const secure=inside&&p.y>=-1&&(
        p.x>1550&&p.x<1710&&p.z>-919&&p.z< -853 ||
        p.x>1765&&p.z< -925 || p.x>1600&&p.x<1760&&Math.abs(p.z+318)<26)
      if(!secure)m.gateAt=undefined
      else if(!m.gateAt){
        m.gateAt=w.time+12
        w.notice(p.id,'軍事管制區 · 12 秒內離開可解除警戒')
      }
      if(!inside)m.facilityUntil=m.facilityHits=m.baseHits=m.retaliateUntil=0
      m.guarded=!!inside&&(m.retaliateUntil>w.time||m.gateAt<=w.time)
      if(p.x>1310&&p.z> -1400&&p.z<0)active=true
    }
    if(active&&!deployed)deploy()
    if(w.time<next)return
    next=w.time+.42
    const humans=[...w.players.values()]
    for(const n of guards)n._.asleep=n.hp>0&&!n.hit&&!n._.tumble&&!humans.some(p=>distance(n,p)<178)
    for(const p of humans){
      const x=p.x< -620?-1103:p.x< -155?-205:-106.46
      if(abs(p.x-x)>94)continue
      for(let k=Math.round(p.z/84)-1;k<=Math.round(p.z/84)+1;k++){
        const z=k*84+36,id=x+'_'+k
        if(abs(z)>1980||x===-205&&z>1150||fishers.has(id)||[432,840,-480,-864].some(b=>abs(b-z)<14))continue
        const pos={x,z,y:0,yaw:x===-205?Math.PI/2:-Math.PI/2}
        if(!w.free({},pos,null,.54))continue
        const n=npc('ped',pos)
        n.id='nFish-'+id
        if(n.form==='egg')n.form='mouse'
        n.job='sailor'
        n._.angler=true
        fishers.set(id,n)
      }
    }
    for(const n of fishers.values())n._.asleep=n.hp>0&&!n._.fear&&!n._.tumble&&!humans.some(p=>distance(n,p)<164)
  }
}

export function guardDuty(w,n,dt){
  const m=n._
  const p=nearest(n,w.players.values(),69,a=>a.hp&&(m.postSite==='abyss'?a.abyss&&a.y< -38&&(a.z<86||w.repairAt>w.time):m.postSite?.id==='lab'?w.labAlarm>w.time&&a._.lab&&abs(a.y-n.y)<3:m.indoor?a._.lab:a._.guarded)&&abs(a.y-n.y)<13)
  if(!p){
    if(!m.indoor&&!m.postSite&&m.sector%2===0){
      const visitor=nearest(n,w.players.values(),112,a=>a.hp&&a._.trespass&&abs(a.y-n.y)<6&&
        (a._.guarded?a._.baseHits>=3:w.time>=a._.inspectAt&&distance(n,a)<31))
      if(visitor){
        const approach=angle(n,visitor)
        n.yaw=wrap(n.yaw+clamp(wrap(approach-n.yaw),-3*dt,3*dt))
        if(distance(n,visitor)>9&&distance(n,m.home)<92)
          w.moveNpc(n,approach,visitor._.guarded?3.8:1.2,dt,visitor._.guarded?'run':'walk')
        else {n.speed=0;action(n,'survey')}
        return
      }
    }
    if(distance(n,m.home)>1)w.moveNpc(n,angle(n,m.home),1.6,dt,'walk')
    else if(m.indoor){
      const phase=(w.time+m.sector*3.7)%17
      n.speed=0
      n.yaw=m.home.yaw+.71*sin(phase*2*Math.PI/17)
      action(n,phase<2.4?'survey':phase>10&&phase<12?'chat':'idle')
    }else action(n,'idle')
    return
  }
  const yaw=angle(n,p)
  n.yaw=wrap(n.yaw+clamp(wrap(yaw-n.yaw),-5*dt,5*dt))
  if(m.cooldown||abs(wrap(n.yaw-yaw))>.19){
    if(n.action!=='shoot'||n.age>.24)action(n,'aim')
    return
  }
  const dir=direction(yaw+.024*sin(m.sector+w.time*3.71),atan2(p.y+(p.crouch?.63:1)-n.y-1.13,distance(n,p)))
  const origin=eyes(n,1.13),{target,end,part}=w.trace(n,origin,dir,69)
  m.cooldown=1.21+.14*(m.sector%4)
  if(target?.role)return
  action(n,'shoot',true)
  const glass=w.shot(n,WEAPON.PISTOL,origin,end,target)
  // A shared hit interval prevents a line of guards dealing a one-tick kill.
  if(p._.guardHit>w.time)return
  if(target===p&&!p.vehicle)w.hurt(p,6*glass,n,yaw,{weapon:WEAPON.PISTOL,point:end,part})
  else if(target?.seats&&target.id===p.vehicle)w.dent(target,14,n,undefined,'bullet')
  else return
  p._.guardHit=w.time+.78
}

export function angling(w,n,dt){
  const p=n._.home
  if(distance(n,p)>.27)w.moveNpc(n,angle(n,p),1.44,dt,'walk')
  else {
    n.yaw=p.yaw
    action(n,'fish')
  }
}
