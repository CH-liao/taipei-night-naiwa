import {inBounds} from './public/world-coast.js'
import {validKit,quote} from './public/sport-package.js'
import {acceptsFleetStop} from './public/fleet-contracts.js'
import {roadSpecs,carPrices,fleetSpecs,marine} from './public/rules.js'
import {bounds,airBounds} from './public/map.js'
import {allContracts as contracts,bonusJob,modPrices,nearbyBays,gap} from './public/contracts.js'

export function command(room,id,op,value,now=Date.now()){
  const w=room.world,p=w.players.get(id)
  if(!p)return
  const say=text=>w.notice(id,text)
  if(op==='lockRoom'){
    if(room.private&&room.host===id&&typeof value==='boolean')room.locked=value
    return
  }
  if(op==='transfer'){
    if(room.host===id&&w.players.has(value)&&!w.players.get(value).bot)room.host=value
    return
  }
  if(op==='squad'){
    if(typeof value!=='boolean'||!!p.team===value)return
    if(p.job)return say('請先完成或取消委託')
    p.team=value?'crew':null
    p.pin=null
    return w.notice(null,p.name+(value?' 加入車隊':' 離開車隊'))
  }
  if(op==='pin'){
    if(!p.team)return
    if(value===null){p.pin=null;return}
    const {x,y,z}=value??{}
    if(!Number.isFinite(x)||!Number.isFinite(z)||!inBounds({x,z}))return
    // Preserve legacy two-coordinate markers. Never copy client labels,
    // ownership or delivery metadata into the crew's shared destination.
    if(y==null)p.pin={x:Math.round(x),z:Math.round(z)}
    else if(Number.isFinite(y)&&y>=-6&&y<=airBounds.maxY){
      const cm=n=>Math.round(n*100)/100
      p.pin={x:cm(x),y:cm(y),z:cm(z)}
    }
    return
  }
  if(op==='cancelJob'){
    if(p.job){p.job=null;say('已取消委託，可按 J 重接')}
    return
  }
  if(!p.hp||p.bail)return
  if(p.transfer||p.arcade||p.attraction)return w.act(id,op,value)
  if(op==='job'){
    if(p.job||!Number.isInteger(value)||!contracts[value])return
    const other=p.team&&[...w.players.values()].find(q=>q.team===p.team&&q.job)?.job
    if(other&&other.kind!==value)return say('請先加入車隊進行中的委託')
    const spec=contracts[value]
    p.job={kind:value,index:0,until:other?.until??now+spec.seconds*1000,
      bonus:other?.bonus??(bonusJob(w.time)===value)}
    return say('已接單 · '+spec.name+'　'+spec.steps[0].name)
  }
  if(op==='favorite'){
    const {kind,on}=value??{}
    if(typeof kind!=='string'||typeof on!=='boolean'||!p.garage.includes(kind))return
    const favorites=p.favorites??[]
    if(favorites.includes(kind)===on)return
    p.favorites=on?[kind,...favorites]:favorites.filter(k=>k!==kind)
    return say(on?'已加入最愛':'已取消最愛')
  }
  const busy=v=>v.owner===id&&(v.seats.some(Boolean)||Math.hypot(v.speed,v.lateral||0,v.vy||0)>=1)
  if(op==='kit'){
    const {kind,prior,kit}=value??{}
    if(typeof kind!=='string'||!Object.hasOwn(fleetSpecs,kind)||!p.garage.includes(kind)||p.vehicle||
      !validKit(kit,kind)||prior!==(p.kits?.[kind]??0)||prior===kit)return
    if(w.vehicles.some(busy)||w.craft.some(busy))return say('請先停妥並等乘客下車')
    const cost=quote(prior,kit)
    if(p.money<cost)return say('餘額不足')
    p.money-=cost
    p.kits={...p.kits,[kind]:kit}
    w.applyMods(p,kind)
    return say('套件已更新　−＄'+cost)
  }
  if(op==='style'){
    const {kind,style}=value??{}
    if(!p.hp||p.vehicle||!p.garage.includes(kind)||typeof kind!=='string'||!Number.isInteger(style)||style<0||!Object.hasOwn(fleetSpecs,kind)||style>=(Object.hasOwn(carPrices,kind)?48:6))return
    if(style===(p.styles?.[kind]??0))return
    if(p.money<75)return say('餘額不足')
    if(w.vehicles.some(busy)||w.craft.some(busy))return say('請等乘客下車')
    p.money-=75
    p.styles={...p.styles,[kind]:style}
    w.applyMods(p,kind)
    return say('外觀已更新　−＄75')
  }
  if(op==='summon'||op==='tune'){
    const kind=op==='tune'?value?.kind:value
    if(!p.garage.includes(kind)||p.vehicle||!Object.hasOwn(op==='tune'?fleetSpecs:roadSpecs,kind))return say('需先購車並下車')
    if(op==='summon'){
      if(w.time<p._.nextCall)return say('叫車冷卻中')
      const car=w.callCar(p,kind,nearbyBays(p))
      if(car){
        p._.nextCall=w.time+25
        w.events.push({type:'delivery',id,vehicle:car.id,kind,price:0,x:car.x,y:car.y,z:car.z})
        say('已停靠路邊，請看白色菱形')
      }else say('無法交車，請靠近空曠路邊並確認原車已停妥且無人')
      return
    }
    const level=(p.mods?.[kind]??0)+1
    if(value.level!==level||!modPrices[level])return
    if((p.completed??0)<level)return say('請先完成 '+level+' 份委託')
    if(p.money<modPrices[level])return say('餘額不足')
    if(w.vehicles.some(busy)||w.craft.some(busy))return say('請等乘客下車')
    p.money-=modPrices[level]
    p.mods={...p.mods,[kind]:level}
    w.applyMods(p,kind)
    return say('改裝完成 · 第 '+level+' 階')
  }
  w.act(id,op,value)
}

function reached(w,p,goal){
  if(goal.fleet)return acceptsFleetStop(w,p,goal)
  const v=p.vehicle&&w.craft.find(a=>a.id===p.vehicle)
  const radius={walk:2.2,drive:9,boat:13,air:78}[goal.mode]
  if(gap(p,goal)>radius)return false
  switch(goal.mode){
    case 'drive':return p.vehicle&&!v&&!p.seat
    case 'boat':return v&&marine(v.kind)&&!p.seat
    case 'air':return v&&!marine(v.kind)&&!p.seat&&v.y>=12
    case 'walk':return !p.vehicle&&!p.airborne&&p.y<1.2
  }
}
export function runJobs(room,now=Date.now()){
  const w=room.world
  for(const p of w.players.values()){
    const job=p.job
    if(!job)continue
    if(!p.hp||now>=job.until){
      p.job=null
      w.notice(p.id,'委託'+(!p.hp?'中斷':'超時')+' · 按 J 重試')
      continue
    }
    const spec=contracts[job.kind],goal=spec.steps[job.index]
    if(!goal||!reached(w,p,goal))continue
    p.job={...job,index:job.index+1}
    w.notice(p.id,spec.steps[p.job.index]?.name??'已抵達終點')
  }
  for(const p of w.players.values()){
    const job=p.job
    if(!job||job.index!==contracts[job.kind].steps.length)continue
    // Only opted-in partners share the deadline. Reserve their place through brief outages.
    const same=q=>q?.team===p.team&&q?.job?.kind===job.kind&&q.job.until===job.until
    if(p.team&&[...room.members.values()].some(m=>same(m.saved)))continue
    const crew=p.team?[...w.players.values()].filter(same):[p]
    if(crew.some(q=>q.job.index!==job.index))continue
    const value=Math.round(contracts[job.kind].reward*(1+(job.bonus?.25:0)+(crew.length>1?.2:0)))
    for(const q of crew){
      q.job=null
      q.completed=(q.completed??0)+1
      q.money+=value
      w.events.push({type:'reward',id:q.id,value,people:crew.length})
      w.notice(q.id,contracts[job.kind].name+' 完成 · '+crew.length+' 人　每人 +＄'+value)
    }
  }
}
