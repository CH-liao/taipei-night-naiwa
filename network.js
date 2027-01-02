import {releaseSummon} from './summon-system.js'
import { WebSocketServer, WebSocket } from 'ws'
import { randomBytes,randomInt } from 'node:crypto'
import {gzipSync} from 'node:zlib'
import { World } from './sim.js'
import { command,runJobs } from './missions.js'
import { broadcastHz,delta,indexFrame,sendAt,stepSeconds,wireNumber } from './public/sync.js'
import { LatencyProbe, ShotHistory } from './lag.js'
import {protocol,format} from './release.js'
import {admission,packetShape} from './transport.js'
import {unpackInput,readControl} from './public/input-wire.js'
import {compactDelta} from './public/world-wire.js'

const id=()=>randomBytes(16).toString('hex')
const send=(socket,packet)=>socket.send(JSON.stringify(packet))
const reject=(ws,message)=>{send(ws,{type:'error',message});ws.close(1008)}
const cleanName=s=>typeof s==='string'?Array.from(s.replace(/[\p{Cc}\p{Cf}<>]/gu,'').trim()).slice(0,12).join(''):''

// Each active protocol shares one encoding across all its sockets. Legacy
// clients retain their 15 Hz cadence, even when joining an upgraded room.
const textFrame={binary:false}
const encodeFrame=packet=>Buffer.from(JSON.stringify(packet,wireNumber))
// Copy before handing bytes to ws. Its write may finish in a later tick.
const scratch=new Uint8Array(560),encoder=new TextEncoder()
const quickZip={level:1,chunkSize:2048}
function stream(hz,packed){
  return {hz,packed,clients:new Set(),events:[],previous:null,tick:0}
}

function sameLobby(a,b){
  return a&&a.host===b.host&&a.locked===b.locked&&a.online.length===b.online.length&&
    a.online.every((id,i)=>id===b.online[i])
}

function broadcast(room,now,stats){
  const tick=room.frame
  if(!room.streams.some(s=>s.clients.size&&sendAt(tick,s.hz)))return
  const state=room.world.snapshot()
  stats?.kills(room,state.events)
  // Preserve mutable slots even if different streams hold different baselines.
  for(const p of state.players){
    p.inventory=p.inventory.map(slot=>slot&&{...slot})
    if(p.slots)p.slots=p.slots.slice()
    if(p.garage)p.garage=[...p.garage]
  }
  for(const fleet of [state.vehicles,state.craft])for(const v of fleet){
    v.seats=[...v.seats]
    if(v.pressure)v.pressure=[...v.pressure]
  }
  room.world.lag.record(room.world.time,state)
  const current=indexFrame(state)
  const lobby={host:room.host,locked:!!room.locked,online:[]}
  for(const m of room.members.values())if(m.ws)lobby.online.push(m.id)
  for(const s of room.streams){
    if(!s.clients.size)continue
    if(!sendAt(tick,s.hz)){
      // snapshot() drains events once. Keep them for this slower stream only.
      s.events.push(...state.events)
      continue
    }
    const steps=s.previous?tick-s.tick:1
    const events=s.events.length?s.events.concat(state.events):state.events
    s.events.length=0
    const meta={type:'frame',now,tick,events}
    if(!s.packed||!s.previous||!sameLobby(s.lobby,lobby))Object.assign(meta,lobby)
    if(s.packed){
      meta.steps=steps
      meta.syncHz=s.hz
    }
    // A mixed v2/v3 stream uses the v2 representation until its last v2
    // peer leaves. Both representations build on the exact same baseline.
    let compactKit=s.packed
    for(const ws of s.clients)if(ws.sync!==3){compactKit=false;break}
    // Compress only public world snapshots. Never mix credentials, chat
    // commands, receipts or resume tokens into the compression stream.
    let full,patch,update,smallFull,smallUpdate,compact
    for(const ws of s.clients){
      if(ws.readyState!==WebSocket.OPEN)continue
      if(ws.bufferedAmount>256*1024){ws.ready=false;continue}
      if(!ws.ready){
        full??=encodeFrame({...state,...meta,...lobby,full:true})
        if(ws.frameZip)ws.send(smallFull??=gzipSync(full,{level:1}))
        else ws.send(full,textFrame)
        ws.ready=true
      }else{
        patch??={...delta(state,s.previous,steps,s.packed,current,compactKit),...meta}
        if(ws.quickFrame){
          if(compact===undefined){
            const bytes=compactDelta(patch,scratch,encoder)
            compact=bytes?Buffer.from(bytes):null
          }
          if(compact){ws.send(compact);continue}
        }
        update??=encodeFrame(patch)
        if(ws.frameZip&&update.length>=640)ws.send(smallUpdate??=gzipSync(update,quickZip))
        else ws.send(update,textFrame)
      }
    }
    s.previous=current
    s.lobby=lobby
    s.tick=tick
  }
}

// Count late timer callbacks, never the number of catch-up steps inside one
// callback. This is server scheduling debt, independent of any client's ping.
export class SnapshotPressure {
  last=-Infinity
  until=-Infinity
  observe(now,lateMs){
    if(lateMs<2000*stepSeconds)return false
    const sustained=now-this.last<=2500
    this.last=now
    if(!sustained&&lateMs<5000*stepSeconds)return false
    this.until=now+15000
    return true
  }
}

const atCapacity=room=>room.members.size+room.pending>=8
export function quickRoom(rooms){
  let best,score=-1
  for(const room of rooms){
    if(room.private||room.locked||atCapacity(room))continue
    let online=0
    for(const member of room.members.values())if(member.ws)online++
    // A reserved reconnect slot counts towards capacity, not live population.
    if(online>score){best=room;score=online}
  }
  return best
}

export function multiplayer(server,profiles,{airportRandom,syncHz,pressure=new SnapshotPressure(),release,recovery=false,revision='local',guestOnly=false,stats}={}){
  const version={release,protocol,format,recovery,revision}
  const pending=new Set(),retryable=new Set()
  let draining=false,shutdown
  function track(task){
    pending.add(task)
    const done=()=>pending.delete(task)
    task.then(done,done)
    return task
  }
  let rate=syncHz??broadcastHz,recoverAt=0
  if(![15,20,30].includes(rate))throw Error('Invalid snapshot rate')
  const accept=admission(guestOnly)
  const wss=new WebSocketServer({server,path:'/play',maxPayload:2048,perMessageDeflate:false,
    verifyClient:({req})=>!draining&&accept(req,wss.clients.size)})
  const rooms=new Map()
  // Count live worlds only. Do not lose the stream baseline, pending events
  // or the shooter's join time when changing the broadcast cadence.
  function updateRate(now){
    if(syncHz!==undefined)return
    let active=0
    for(const r of rooms.values())if(r.host)active++
    if(!active){
      pressure.last=pressure.until=-Infinity
      recoverAt=0
    }else if(active>=3)recoverAt=0
    else if(rate!==broadcastHz || now<pressure.until){
      recoverAt=Math.max(pressure.until,recoverAt||now+5000)
      if(now>=recoverAt){
        recoverAt=0
      }
    }
    rate=(active>=3||recoverAt)?15:broadcastHz
    for(const r of rooms.values())applyRate(r)
  }
  function applyRate(room){
    const stream=room.streams[1]
    if(stream.hz===rate)return
    // Worlds may run on opposite tick parity. Finish the pending two-step
    // packet in each room before changing that stream's tick interval.
    if(rate===broadcastHz&&room.host&&stream.clients.size&&stream.previous&&stream.tick!==room.frame)return
    stream.hz=rate
    for(const ws of stream.clients)room.world.lag.setRate(room.world.players.get(ws.member.id),rate)
  }
  function roomFor(mode,code){
    if(mode==='join') return rooms.get(code)
    if(mode==='quick'){
      const existing=quickRoom(rooms.values())
      if(existing)return existing
    }
    if(!['quick','create'].includes(mode)||rooms.size>=32) return
    do {code=String(randomInt(1000)).padStart(3,'0')} while(rooms.has(code))
    const room={code,private:mode==='create',members:new Map(),pending:0,world:new World(airportRandom),frame:0}
    room.world.recovery=recovery
    room.streams=[stream(15,false),stream(rate,true)]
    room.world.lag=new ShotHistory()
    rooms.set(code,room)
    return room
  }
  function save(ws,player,release=false){
    const profile=ws.member.profile
    const pending=profile?.save(player,release)
    if(!pending)return
    return pending.then(receipt=>{
      if(receipt&&ws.readyState===WebSocket.OPEN)send(ws,{type:'receipt',receipt,rev:profile.rev})
    })
  }
  function leave(ws,quit=false){
    const {room,member}=ws
    if(!member||member.ws!==ws||ws.exiting)return
    stats?.leave(ws)
    member.ws=null
    ws.stream.clients.delete(ws)
    if(!ws.stream.clients.size){
      ws.stream.previous=null
      ws.stream.events.length=0
    }
    const saved=room.world.disconnect(member.id)
    // Reserve the room slot for 15s, with no actor or vehicle seat left in play.
    if(quit){room.members.delete(member.token);releaseSummon(room.world,member.id)}
    else Object.assign(member,{saved,expires:Date.now()+15000})
    if(room.host===member.id)room.host=Array.from(room.members.values()).find(m=>m.ws)?.id
    room.world.notice(null,member.name+(quit?' 離開城市':' 連線中斷'))
    if(!room.host){
      room.emptySince=Date.now()
      updateRate(room.emptySince)
    }
    ws.exiting=true
    ws.departure=saved
    return finish(ws,quit)
  }
  function finish(ws,quit){
    if(ws.flushing||ws.finished)return ws.flushing
    retryable.delete(ws)
    const flush=async()=>{
      for(let attempt=0;attempt<4;attempt++){
        try{
          await save(ws,ws.departure,true)
          ws.finished=true
          if((quit||draining)&&ws.readyState===WebSocket.OPEN){
            send(ws,{type:'left',...(draining&&{update:true})})
            ws.close(1000)
          }
          return
        }catch(error){
          if(error?.code==='LEASE_LOST'||attempt===3){
            if(ws.readyState===WebSocket.OPEN)reject(ws,'未能確認最後進度，請保留網站資料並稍後重新登入。')
            console.warn('Progress commit not confirmed')
            if(draining)throw error
            return
          }
          if(!draining&&ws.readyState===WebSocket.OPEN){
            retryable.add(ws)
            send(ws,{type:'save-error'})
            return
          }
          await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)))
        }
      }
    }
    ws.flushing=track(flush().finally(()=>{ws.flushing=null}))
    return ws.flushing
  }
  wss.on('connection',(ws,req)=>{
    if(draining)return ws.close(1012)
    ws.probe=new LatencyProbe()
    ws.on('error',()=>ws.terminate())
    const profileId=guestOnly?null:profiles?.cookie(req)
    ws.on('pong',data=>ws.probe.pong(data))
    ws.ping(ws.probe.ping())
    let since=Date.now(),count=0,acts=0
    const welcomeTimer=setTimeout(()=>{if(!ws.member) ws.terminate()},10000)
    ws.on('close',()=>{
      clearTimeout(welcomeTimer)
      if(retryable.has(ws))finish(ws,false)
      else leave(ws)
    })
    ws.on('message',(raw,binary)=>handle(raw,binary).catch(()=>{
      console.warn('Game message rejected')
      ws.terminate()
    }))
    async function handle(raw,binary){
      if(ws.readyState!==WebSocket.OPEN||draining)return
      if(Date.now()-since>=1000){count=acts=0;since=Date.now()}
      if(binary||++count>100)return ws.close(1008)
      let msg
      try{msg=JSON.parse(raw.toString())}catch{return ws.close(1007)}
      if(!msg||typeof msg!=='object'||Array.isArray(msg)||!packetShape(msg))return ws.close(1008)
      if(ws.exiting){
        if(msg.type==='quit')finish(ws,true)
        return
      }
      if(!ws.member){
        if(ws.loading)return
        const name=cleanName(msg.name)
        if(msg.type!=='join'||!name)return reject(ws,'請輸入暱稱')
        if(guestOnly&&(msg.profile||msg.receipt))return reject(ws,'此站僅提供訪客遊玩')
        if(release&&(msg.sync!==protocol||msg.release!==release||msg.recovery!==recovery)){
          if(!msg.release)return reject(ws,'遊戲已更新，請重新整理這個分頁再加入，無須清除任何資料。')
          send(ws,{type:'update',...version})
          return ws.close(1008)
        }
        if(release&&msg.profile===true&&!profileId)return reject(ws,'無法確認原本的瀏覽器身分，請保留網站資料並重新開啟遊戲。')
        const resume=msg.resume!==undefined
        if(resume&&msg.mode!=='join')return reject(ws,'請重新加入原房間')
        ws.loading=true
        // Reject impossible joins before opening a save. A reservation is
        // invisible to the simulation while the first durable write is pending.
        const room=roomFor(msg.mode,msg.code)
        if(!room)return reject(ws,msg.mode==='join'?'房間不存在或已關閉':'城市已滿，請稍後再試')
        let member=room.members.get(msg.resume)
        if(resume){
          if(member?.ws)return reject(ws,'這個連線仍在使用中')
          if(!member||Date.now()>=member.expires)return reject(ws,'重連已失效，請重新加入')
          if(member.profile&&(msg.profile!==true||member.profile.key!==profileId))return reject(ws,'個人進度已變動，請從主選單重新加入')
        }else{
          if(room.locked)return reject(ws,'房主已暫停加入')
          if(atCapacity(room))return reject(ws,'房間已滿，最多 8 人')
          room.pending++
        }
        let profile,failed
        try{
          if(profileId&&msg.profile===true&&(!resume||member.profile)){
            profile=await track(profiles.open(profileId,msg.receipt,release?{allowNew:profiles.canStart(req,profileId)}:undefined))
          }
        }catch(error){
          failed=error?.code||true
        }finally{
          if(!resume)room.pending--
        }
        const abort=message=>{
          if(!room.pending&&!room.members.size&&!room.emptySince)rooms.delete(room.code)
          if(profile)track(profile.release())
          if(ws.readyState===WebSocket.OPEN)reject(ws,message)
        }
        if(ws.readyState!==WebSocket.OPEN||draining)return abort('更新中，請稍後重新進入')
        if(failed==='SAVE_RESCUE')return abort('無法驗證既有進度，已停止寫入。請保留原瀏覽器與網站資料，稍後再試或聯絡管理員。')
        if(failed)return abort('存檔服務暫時無法連線，請稍後重試')
        if(release&&msg.profile===true&&!profile)return abort('進度仍在另一分頁使用或同步中，請稍後再連線。')
        if(resume){
          if(member?.ws)return abort('這個連線仍在使用中')
          if(!member||Date.now()>=member.expires)return abort('重連已失效，請重新加入')
          if(member.profile?.key!==profile?.key||member.profile?.rev!==profile?.rev)return abort('個人進度已變動，請從主選單重新加入')
          if(!room.world.restore(member.saved))return abort('原位置附近沒有空間，請稍後再試')
          delete member.saved
          delete member.expires
        }else{
          member={name,id:'p'+id().slice(0,12),token:id()}
          room.members.set(member.token,member)
          room.world.add(member.id,name)
          const p=room.world.players.get(member.id)
          const used=new Set([...room.members.values()].map(m=>m.number))
          member.number=p.number=[1,2,3,4,5,6,7,8].find(n=>!used.has(n))
          p.look=Number.isInteger(msg.look)&&msg.look>=0&&msg.look<24?msg.look:p.number-1+([1,2].includes(msg.outfit)?8*msg.outfit:0)
          if(profile)profile.restore(p)
          else room.world.markGuestKit(p)
        }
        member.profile=profile
        member.ws=ws
        ws.member=member
        ws.room=room
        ws.frameZip=msg.frameZip===1&&msg.sync===3&&!profile
        ws.quickFrame=ws.frameZip&&msg.quickFrame===1
        ws.inputPack=msg.inputPack===1&&msg.sync===3&&!profile
        ws.repeatInput=ws.inputPack&&msg.repeatInput===1
        stats?.join(ws,msg.siteTicket,resume)
        ws.sync=msg.sync===3?3:msg.sync===2?2:1
        ws.stream=room.streams[ws.sync>1?1:0]
        ws.stream.clients.add(ws)
        if(!room.host){
          room.host=member.id
          updateRate(Date.now())
        }
        room.world.lag.join(room.world.players.get(member.id),ws.probe,room.world.time,ws.stream.hz)
        room.emptySince=null
        room.world.notice(null,member.name+' 進入城市')
        send(ws,{type:'welcome',...version,profile:!!profile,code:room.code,private:room.private,id:member.id,resume:member.token,syncHz:ws.stream.hz,sync:ws.sync,
          ...(ws.inputPack&&{inputPack:1}),
          ...(ws.repeatInput&&{repeatInput:1}),
          ...(ws.quickFrame&&{quickFrame:1}),
          ...(!resume&&profile?.arsenalGrant&&{arsenalGrant:true}),
          ...(!resume&&profile?.starterGrant&&{starterGrant:true})})
        if(profile?.initialReceipt)send(ws,{type:'receipt',receipt:profile.initialReceipt,rev:profile.rev})
        return
      }
      const {member,room}=ws
      if(member.ws!==ws)return
      if(ws.repeatInput&&(msg.type==='i'||msg.type==='r'||msg.type==='input')){
        msg=readControl(ws,msg)
        if(!msg)return ws.close(1008)
      }else if(msg.type==='i'){
        if(!ws.inputPack||!(msg=unpackInput(msg.v)))return ws.close(1008)
      }
      if(msg.type==='ping'&&Number.isFinite(msg.stamp)) send(ws,{type:'pong',stamp:msg.stamp})
      if(msg.type==='input'){
        if(msg.seq!==undefined){
          if(!Number.isSafeInteger(msg.seq)||msg.seq<=(member.inputSeq??0))return
          member.inputSeq=msg.seq
        }
        room.world.input(member.id,msg)
        if(msg.seq!==undefined)room.world.players.get(member.id).ack=msg.seq
      }
      if(msg.type==='act'&&++acts<=16){
        if(recovery&&['order','style','tune','kit','favorite','trial','deliver','summon'].includes(msg.action)){
          room.world.notice(member.id,'維護模式 · 暫停車行交易與改裝，持有車輛已保留')
          return
        }
        if((msg.action==='buy'||msg.action==='order')&&msg.order!==undefined){
          if(!Number.isSafeInteger(msg.order)||msg.order<=(member.lastOrder??0))return
          member.lastOrder=msg.order
          room.world.players.get(member.id).order=msg.order
        }
        command(room,member.id,msg.action,msg.value)
      }
      if(msg.type==='quit')leave(ws,true)
    }
  })
  const heartbeat=setInterval(()=>{
    const now=performance.now()
    for(const ws of wss.clients){
      if(ws.readyState!==WebSocket.OPEN||!ws.probe)continue
      if(now-ws.probe.lastReply>15000){ws.terminate();continue}
      if(!ws.probe.challenge)ws.ping(ws.probe.ping(now))
    }
  },1500)
  function tick(){
    const now=Date.now()
    if(recoverAt&&now>=recoverAt)updateRate(now)
    for(const r of rooms.values()){
      for(const [key,m] of r.members){
        if(!m.ws&&now>=m.expires){r.members.delete(key);releaseSummon(r.world,m.id)}
      }
      if(!r.host){
        if(!r.pending&&now-r.emptySince>20000)rooms.delete(r.code)
        else if(r.world.projectiles.length){
          // Keep live fuses on the room clock, without replaying effects to a later visitor.
          r.world.step(stepSeconds)
          r.frame++
          r.world.events.length=0
        }
        continue
      }
      r.world.step(stepSeconds)
      runJobs(r,now)
      for(const m of r.members.values())if(m.ws&&m.profile){
        const conn=m.ws
        save(conn,r.world.players.get(m.id))?.catch(()=>{
          if(conn.readyState===WebSocket.OPEN&&!conn.exiting)reject(conn,'無法寫入個人進度，請稍後重連')
        })
      }
      r.frame++
      broadcast(r,now,stats)
      if(r.streams[1].hz!==rate)applyRate(r)
    }
  }
  // Aim at the original 30 Hz deadlines rather than checking from a 10 ms
  // polling timer (which alternated 30/40 ms deliveries even on an idle host).
  // Subtract simulation work so its cost never accumulates as clock drift.
  let next=performance.now(),timer=setTimeout(pump,1)
  function pump(){
    if(draining)return
    const now=performance.now()
    if(syncHz===undefined && rooms.size && pressure.observe(Date.now(),now-next))updateRate(Date.now())
    next=Math.max(next,now-100)
    while(next<=now){tick();next+=1000*stepSeconds}
    if(!draining)timer=setTimeout(pump,Math.max(1,Math.ceil(next-performance.now())))
  }
  server.on('close',()=>{clearTimeout(timer);clearInterval(heartbeat);wss.close()})
  // Stop the simulation first. Never tell a tab it can reload until its
  // final signed balance and release of the writer lease are acknowledged.
  wss.drain=()=>{
    if(shutdown)return shutdown
    draining=true
    clearTimeout(timer)
    clearInterval(heartbeat)
    for(const ws of wss.clients){
      if(ws.readyState===WebSocket.OPEN)send(ws,{type:'draining'})
      if(retryable.has(ws))finish(ws,true)
      else if(!ws.member)ws.close(1012)
      else if(!ws.exiting)leave(ws,true)
    }
    shutdown=(async()=>{
      let failed=false
      while(pending.size){
        const results=await Promise.allSettled([...pending])
        if(results.some(r=>r.status==='rejected'))failed=true
      }
      if(failed)throw Error('Final progress not confirmed')
    })()
    return shutdown
  }
  return wss
}
