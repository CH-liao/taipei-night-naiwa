import {inSump} from './public/exploration.js'
import {inDrainWater} from './public/lab-passages.js'
import {moveBody} from './public/rules.js'
import {refillArmory} from './supply-system.js'
import {beacon,interact,trialTarget,marineDeck,floors,weightless,leakZone} from './public/abyss.js'
import {parkedCraft} from './public/flight.js'
import {enterWater} from './recovery.js'

const {hypot,abs,min,max}=Math
const pos=(x,y,z)=>({x,y,z})
const platform=pos(-1530,.4,45)
const terminal=pos(-1530,-19,75)
const core=pos(-1530,-31,96)
const lab=pos(1568,-26,-1434)
const quay=pos(-1450,-43,109)
function safeSpot(w,p,to){
  for(const [dx,dz] of [[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]){
    const q=pos(to.x+dx,to.y,to.z+dz)
    if(moveBody({...q},0,0,.48,1.75,undefined,true)&&w.free(p,q))return q
  }
}
function arrive(w,p,to){
  const q=safeSpot(w,p,to)
  if(!q){w.notice(p.id,'出口受阻，請稍後重試');return false}
  Object.assign(p,q,{warpSeq:(p.warpSeq||0)+1,airborne:false,swimming:false,speed:0,walkX:0,walkZ:0,vy:0,action:'idle'})
  p._.jump=p._.press=null
  p.abyss=true
  return true
}
function transit(w,p,type,to,seconds,via){
  if(type==='escape'?!w.free(p,{...to},undefined,1.52,true):!safeSpot(w,p,to))return w.notice(p.id,'出口使用中')
  p.transit={type,to,via,from:pos(p.x,p.y,p.z),start:w.time,end:w.time+seconds}
  if(type==='dive'||type==='tube'){
    p._.guideRope={leg:0,offset:0,wet:p.swimming}
    p._.input.z=0
  }
  p.swimming=p.airborne=false
  p.speed=p.vy=0
}
export function abyssUse(w,p){
  const action=interact(p)
  if(!action)return false
  if(p._.nextDive>w.time){
    if(!p.transit&&p._.ropeExitUntil>w.time&&['dive','gear','tube'].includes(action[0]))
      w.notice(p.id,'剛離開導索，稍候再按 E')
    return true
  }
  if(p.transit?.type==='podReady'){
    transit(w,p,'escape',pos(-1520,-.22,16.8),4,[pos(-1450,-19,56),pos(-1450,8,56),pos(-1520,8,16.8)])
    return true
  }
  if(p.transit?.type==='afloat'){
    p._.nextDive=w.time+.65
    landPod(w,p)
    return true
  }
  if(p.transit||p.bail||p.airborne||p.transfer)return true
  p._.nextDive=w.time+.65
  const [op,label]=action
  w.notice(p.id,label)
  switch(op){
    case 'relay':arrive(w,p,core);break
    case 'back':arrive(w,p,lab);break
    case 'ladder':arrive(w,p,pos(-1530,.4,24));break
    case 'swim':Object.assign(p,pos(-1530,-1,14));enterWater(w,p);break
    case 'lift':transit(w,p,op,terminal,6,[platform,pos(-1530,-19,45)]);break
    case 'top':transit(w,p,op,platform,6,[pos(-1530,-19,105),pos(-1530,-19,45)]);break
    case 'gear':case 'dive':transit(w,p,'dive',pos(-1610,-43,78),8,
      [...op==='gear'?[platform,pos(-1530,-5,45)]:[],pos(-1610,-5,53),pos(-1610,-43,53)]);break
    case 'tube':transit(w,p,'tube',platform,7,[pos(-1610,-43,53),pos(-1610,-5,53),pos(-1530,-5,45)]);break
    case 'floor':{
      const i=floors.findIndex(h=>abs(h-p.y)<2.2)
      transit(w,p,'floor',pos(-1530,floors[(i+1)%3],105),i===2?3.8:2.4,pos(-1530,floors[i],105))
      break
    }
    case 'train':{
      const target=p.x< -1550?-1490:-1610
      transit(w,p,'train',pos(target,-19,78),7,[pos(p.x,-19,99),pos(target,-19,99)])
      break
    }
    case 'escape':
      transit(w,p,'podReady',pos(p.x,p.y,p.z),15)
      break
    case 'kit':
      if(p._.supplyAt>w.time){w.notice(p.id,'補給尚未就緒');break}
      p.hp=100;p.armor=100;p.helmet=50;p._.supplyAt=w.time+40
      refillArmory(p,w)
      break
    case 'sonar':{
      const yaw=p.yaw
      w.scan={x:p.x,z:p.z,yaw,end:w.time+4}
      const angle=Math.acos(Math.cos(yaw-Math.atan2(beacon.x-p.x,beacon.z-p.z)))
      if(angle<.18){
        p.echoFound=true
        soundEcho(w,p)
        w.notice(p.id,'第九道回聲 · 八台機械之外還有活體，跟著紅色信標前往 B3')
      }else w.notice(p.id,'回聲偏離 '+Math.round(angle*180/Math.PI)+'° · 轉向北窗紅色信標')
      break
    }
    case 'valve':
      if(w.repairAt>w.time){
        w.valves=(w.valves||0)|action[2]
        if(w.valves===3){
          w.repairAt=min(w.repairAt,w.time+2)
          w.notice(p.id,'兩側已隔離 · 排水啟動')
        }
      }
      break
    case 'test':{
      if(p.trial?.end>w.time)break
      const yaw=p.yaw
      if(Math.cos(yaw)>-.92){w.notice(p.id,'面向北側橘色移動靶 · 需預判 1.2 秒');break}
      const x=-1610-22*Math.tan(yaw)
      p.trial={x,end:w.time+1.2}
      break
    }
    case 'release':{
      const a=w.craft.find(v=>v.id==='cabyss')
      if(!a?.hp||a.seats.every(Boolean)||hypot(a.x+1455,a.z-125)>3||abs(a.y+43)>2){
        w.notice(p.id,'機庫載具使用中或重建中');break
      }
      if(!w.abyssUnlock){
        w.abyssUnlock=w.time+7
        a.waking=w.abyssUnlock
      }
      p.clearance=a.generation
      if(!p.echoFound){
        p.echoFound=true
        w.notice(p.id,'八座固定鎖，卻有第九道回聲 · 出閘時留意後方')
      }
      w.notice(p.id,a.waking>w.time?'機庫認證完成 · 等八臂解鎖後沿金線前往船塢':'已解鎖 · 沿金線到船塢按 F 登乘')
      break
    }
    case 'sub':
    case 'gate':
      w.gateEnd=w.time+14
      break
    case 'dock':{
      const a=w.craft.find(v=>v.id===p.vehicle)
      if(!a||abs(a.speed)>1.5||!safeSpot(w,p,quay))return w.notice(p.id,'請停穩並保持艙內出口暢通')
      a._.drain=w.time+3;a.drain=a._.drain
      w.gateEnd=w.time
      break
    }
  }
  return true
}
// Squeeze through the damaged conduit on a reversible guide rope. Only
// the server advances the swimmer. Leg boundaries are real shaft bends.
function swimRope(w,p,path){
  const m=p._,r=m.guideRope,axis=m.input.z
  const nodes=[path.from,...path.via,path.to]
  p.action='swim';p.speed=0
  if(!axis)return true
  const a=nodes[r.leg],b=nodes[r.leg+1],len=hypot(b.x-a.x,b.y-a.y,b.z-a.z)
  const next=min(len,max(0,r.offset+axis*.32))
  const q={}
  for(const k of ['x','y','z'])q[k]=a[k]+(b[k]-a[k])*next/max(.0001,len)
  if(!moveBody({...q},0,0,.48,1.75,undefined,true)){
    if(!(m.nextDive>w.time)){w.notice(p.id,'導管受阻 · 反向退回');m.nextDive=w.time+1}
    return true
  }
  const returning=axis<0&&!next&&!r.leg
  const leaving=axis>0&&next>=len&&r.leg===nodes.length-2
  if((leaving||returning)&&!w.free(p,{...q},undefined,.48,returning&&r.wet)){
    if(!(m.nextDive>w.time)){w.notice(p.id,'出口有人 · 稍候或折返');m.nextDive=w.time+1}
    return true
  }
  r.offset=next
  p.speed=9.6
  Object.assign(p,q)
  if(axis>0&&next>=len&&r.leg<nodes.length-2){r.leg++;r.offset=0;return true}
  if(axis<0&&!next&&r.leg){
    const before=nodes[--r.leg]
    r.offset=hypot(a.x-before.x,a.y-before.y,a.z-before.z)
    return true
  }
  if(axis>0?next<len:next>0)return true
  if(axis<0&&r.wet)enterWater(w,p)
  else if(!arrive(w,p,axis>0?path.to:path.from))return true
  p.transit=null;m.guideRope=null;m.ropeExitUntil=m.nextDive=w.time+.65
  return true
}
function landPod(w,p){
  const dest=safeSpot(w,p,pos(p.x,.4,21))
  if(!dest){
    w.notice(p.id,'平台出口暫時受阻，留在艙內，按 E 重試')
    p.transit.end=w.time+4
    return
  }
  transit(w,p,'gangway',dest,.8,pos(p.x,.65,p.z))
}
export function diveStep(w,p){
  const path=p.transit
  if(!path){
    if(!p._.inCabinWater)return false
    const m=p._,i=m.input
    const speed=i.sprint?3.8:2.6
    moveBody(p,i.x*speed/30,i.z*speed/30,.48,1.75,undefined,true)
    p.action='swim';p.yaw=i.yaw;p.speed=hypot(i.x,i.z)*speed
    m.jump=m.press=m.grip=null
    return true
  }
  if(!p.hp){p.transit=null;return false}
  if(path.type==='dive'||path.type==='tube')return swimRope(w,p,path)
  const {from,to,via,start,end}=path
  if(path.type==='afloat'){
    p.y=to.y+.12*Math.sin((w.time-start)*2.4)
    if(w.time>=end)landPod(w,p)
    return true
  }
  if(w.time>=end){
    if(path.type==='escape'){
      const berth=[0,4,-4,-8,-12,-16,-20].map(dx=>pos(to.x+dx,to.y,to.z)).find(q=>w.free(p,{...q},undefined,1.52,true))
      if(!berth){
        if(arrive(w,p,from))p.transit=null
        w.notice(p.id,'海面遭阻擋 · 已返回發射室')
        return true
      }
      Object.assign(to,berth)
      Object.assign(p,to)
      p.transit={type:'afloat',to,start:w.time,end:w.time+18}
      return true
    }
    if(path.type==='gangway'&&!safeSpot(w,p,to)){
      Object.assign(p,from)
      p.transit={type:'afloat',to:from,start:w.time,end:w.time+4}
      return true
    }
    if(arrive(w,p,to)||arrive(w,p,from))p.transit=null
    return true
  }
  const points=[from,...(via?[].concat(via):[]),to]
  const f=(w.time-start)/(end-start)*(points.length-1)
  const i=Math.floor(f),a=points[i],b=points[i+1],t=(f-i)**2*(3-2*(f-i))
  for(const key of ['x','y','z'])p[key]=a[key]+(b[key]-a[key])*t
  p.action='idle'
  return true
}
export function breach(w,q){
  if(abs(q.x+1490)<19.8&&abs(abs(q.z-65)-.09)<.015&&q.y> -29.8&&q.y< -24&&!(w.repairAt>w.time)){w.repairAt=w.time+22;w.valves=0}
}
function soundEcho(w,p){
  w.southEcho=p.kind==='kraken'&&p.z>141
  w.echoUntil=w.time+9
  w.events.push({type:'deepEcho',x:p.x,y:p.y,z:p.z})
}
export function abyssStep(w){
  let nearby=false
  for(const p of w.players.values()){
    const inside=p.hp&&leakZone(p)&&w.repairAt>w.time
    const flood=inside?Math.ceil(w.repairAt-w.time):0
    if(flood||p.flood){p.flood=flood;p.valves=inside?w.valves:0}
    const wet=p.hp&&(flood>2&&flood<17||inDrainWater(p)||inSump(p))&&!p.vehicle&&!p.transit&&!p.airborne&&!p.transfer
    if(wet){
      if(!p._.inCabinWater)w.events.push({type:'splash',id:p.id,x:p.x,y:p.y+1.1,z:p.z,force:.9})
      p._.inCabinWater=true;p.swimming=true;p.vy=p.walkX=p.walkZ=0
    }else if(p._.inCabinWater){
      p._.inCabinWater=false;p.swimming=false;p.speed=0
    }
    if(!p.hp||p.x> -1250||abs(p.z-90)>320){
      if(!p.hp)p.transit=null
      if(p.flood)p.flood=0
      if(p.trial)p.trial=null
      if(p.echo)p.echo=0
      if(p.scan)p.scan=null
      continue
    }

    nearby=true
    if(p.trial&&p.trial.end<=w.time){
      const {x,end}=p.trial
      const hit=abs(x-trialTarget(end))<1.65
      if(hit)p.trialHits=(p.trialHits||0)+1
      w.events.push({type:'splash',id:p.id,x,y:-41.5,z:69,force:hit?1.5:.45})
      w.notice(p.id,hit?'水下移動靶命中 · '+p.trialHits:'偏離靶心 '+abs(x-trialTarget(end)).toFixed(1)+' m · E 重試')
      p.trial=null
    }
    if(marineDeck(p.x,p.z,p.y)!=null)p.abyss=true
    if(p.kind==='sub'){
      const distance=hypot(p.x+1450,p.y+43,p.z-141)
      if(distance<270&&!(p._.report>w.time)){
        w.notice(p.id,'聲納 · 未知船塢　深度 43 m　距離 '+Math.round(distance)+' m')
        p._.report=w.time+6
      }
    }
    if(!p.vehicle&&!p.transit&&weightless(p)&&p.airborne)p.vy=min(5,p.vy+.34)
    if(p.echoFound&&p.kind==='kraken'&&p.z>141&&!p.echoOut){
      p.echoOut=true;soundEcho(w,p)
      w.notice(p.id,'深淵計畫 · 第九道回聲正在你後方')
    }
    if(!p.transit&&p.y< -16&&w.time%91<.035&&!(w.echoUntil>w.time))soundEcho(w,p)
    const echo=w.echoUntil>w.time?w.echoUntil:0
    if(echo||p.echo){p.echo=echo;p.southEcho=w.southEcho}
    if(w.scan?.end>w.time)p.scan=w.scan
    else if(p.scan)p.scan=null

  }
  if(!w.abyssActive){
    if(!nearby)return
    w.abyssActive=true
    for(const [kind,x,id]of [['kraken',-1455,'abyss'],['sub',-1444,'deep']]){
      const a=parkedCraft({kind,x,z:125,y:-43,yaw:0},id)
      if(kind==='kraken')a.generation=1
      a.berth=true;w.craft.push(a)
    }
  }
  let blocked=false
  for(const a of w.craft)if(abs(a.z-137)<5&&abs(a.x+1450)<10&&abs(a.y+43)<6)blocked=true
  if(blocked&&w.gateEnd>0)w.gateEnd=max(w.gateEnd,w.time+.6)
  for(const a of w.craft){
    if(a.berth){
      if(a.waking&&a.waking<=w.time)a.waking=0
      if(a.kind==='kraken')a.released=!!w.abyssUnlock&&!a.waking&&a.hp>0
      if(a.seats[0]&&a.hp&&abs(a.x+1450)<12&&abs(a.z-125)<4&&abs(a.y+43)<3&&!a.drain)w.gateEnd=w.time+16
      a.hatch=w.gateEnd||0
      a.repairAt=w.repairAt||0
      a.valves=w.valves||0
    }
    if(!a.hp||!a._.drain||w.time<a._.drain)continue
    let pending=false
    for(const id of [...a.seats]){
      const p=w.players.get(id)
      if(!p)continue
      const q=safeSpot(w,p,quay)
      if(!q){pending=true;continue}
      w.leave(p,q,true,true)
      arrive(w,p,q)
    }
    if(!pending)a.drain=a._.drain=0
  }
}
