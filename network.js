import { WebSocketServer, WebSocket } from 'ws'
import { randomBytes,randomInt } from 'node:crypto'
import { World } from './sim.js'
import { groups,delta,stepSeconds,ticksPerPacket } from './public/sync.js'

const id=()=>randomBytes(16).toString('hex')
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const send=(socket,packet)=>socket.send(JSON.stringify(packet))
const reject=(ws,message)=>{send(ws,{type:'error',message});ws.close(1008)}
const cleanName=s=>typeof s==='string'?Array.from(s.replace(/[\p{Cc}\p{Cf}<>]/gu,'').trim()).slice(0,12).join(''):''

export function multiplayer(server){
  const wss=new WebSocketServer({server,path:'/play',maxPayload:1024})
  const rooms=new Map()
  function roomFor(mode,code){
    if(mode==='join') return rooms.get(code)
    if(mode==='quick'){
      for(const r of rooms.values()) if(!r.private&&r.members.size<8)return r
    }
    if(!['quick','create'].includes(mode)||rooms.size>=32) return
    do {code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')} while(rooms.has(code))
    const room={code,private:mode==='create',members:new Map(),world:new World(),frame:0}
    rooms.set(code,room)
    return room
  }
  function leave(ws,quit=false){
    const {room,member}=ws
    if(!member||member.ws!==ws) return
    member.ws=null
    const saved=room.world.disconnect(member.id)
    // Reserve the room slot for 15s, with no actor or vehicle seat left in play.
    if(quit)room.members.delete(member.token)
    else Object.assign(member,{saved,expires:Date.now()+15000})
    if(room.host===member.id)room.host=Array.from(room.members.values()).find(m=>m.ws)?.id
    room.world.notice(null,member.name+(quit?' 離開城市':' 連線中斷'))
    if(!room.host)room.emptySince=Date.now()
  }
  wss.on('connection',(ws,req)=>{
    const origin=req.headers.origin
    if(origin&&origin!=='https://'+req.headers.host&&origin!=='http://'+req.headers.host) return ws.close(1008)
    ws.alive=true
    ws.on('error',()=>ws.terminate())
    ws.on('pong',()=>ws.alive=true)
    let since=Date.now(),count=0,acts=0
    const welcomeTimer=setTimeout(()=>{if(!ws.member) ws.terminate()},10000)
    ws.on('close',()=>{clearTimeout(welcomeTimer);leave(ws)})
    ws.on('message',(raw,binary)=>{
      if(ws.readyState!==WebSocket.OPEN)return
      if(Date.now()-since>=1000){count=acts=0;since=Date.now()}
      if(binary||++count>100)return ws.close(1008)
      let msg
      try{msg=JSON.parse(raw.toString())}catch{return ws.close(1007)}
      if(!msg||typeof msg!=='object') return
      if(!ws.member){
        const name=cleanName(msg.name)
        if(msg.type!=='join'||!name)return reject(ws,'請輸入暱稱')
        const resume=msg.resume!==undefined
        if(resume&&msg.mode!=='join')return reject(ws,'請重新加入原房間')
        const room=roomFor(msg.mode,msg.code)
        if(!room)return reject(ws,msg.mode==='join'?'房間不存在或已關閉':'城市已滿，請稍後再試')
        let member=room.members.get(msg.resume)
        if(resume){
          if(member?.ws)return reject(ws,'這個連線仍在使用中')
          if(!member||Date.now()>=member.expires)return reject(ws,'重連已失效，請重新加入')
          if(!room.world.restore(member.saved))return reject(ws,'原位置附近沒有空間，請稍後再試')
          delete member.saved
          delete member.expires
        }else{
          if(room.members.size>=8)return reject(ws,'房間已滿，最多 8 人')
          member={name,id:'p'+id().slice(0,12),token:id()}
          room.members.set(member.token,member)
          room.world.add(member.id,name)
        }
        member.ws=ws
        ws.member=member
        ws.room=room
        room.host??=member.id
        room.emptySince=null
        room.world.notice(null,member.name+' 進入城市')
        send(ws,{type:'welcome',code:room.code,private:room.private,id:member.id,resume:member.token})
        return
      }
      const {member,room}=ws
      if(member.ws!==ws)return
      if(msg.type==='ping'&&Number.isFinite(msg.stamp)) send(ws,{type:'pong',stamp:msg.stamp})
      if(msg.type==='input'){
        room.world.input(member.id,msg)
        if(Number.isSafeInteger(msg.seq)&&msg.seq>0)room.world.players.get(member.id).ack=msg.seq
      }
      if(msg.type==='act'&&++acts<=16)room.world.act(member.id,msg.action,msg.value)
      if(msg.type==='quit'){leave(ws,true);ws.close()}
    })
  })
  const heartbeat=setInterval(()=>{
    for(const ws of wss.clients){
      if(!ws.alive){ws.terminate();continue}
      ws.alive=false
      ws.ping()
    }
  },10000)
  function tick(){
    const now=Date.now()
    for(const r of rooms.values()){
      for(const [key,m] of r.members){
        if(!m.ws&&now>=m.expires)r.members.delete(key)
      }
      if(!r.host){
        if(now-r.emptySince>20000)rooms.delete(r.code)
        continue
      }
      r.world.step(stepSeconds)
      if(++r.frame%ticksPerPacket) continue
      const state=r.world.snapshot()
      // Preserve the last sent inventory and seats when the simulation mutates them in place.
      for(const p of state.players){
        p.inventory=p.inventory.map(slot=>slot&&{...slot})
        if(p.garage)p.garage=[...p.garage]
      }
      for(const fleet of [state.vehicles,state.craft])for(const v of fleet)v.seats=[...v.seats]
      const meta={type:'frame',host:r.host,online:Array.from(r.members.values()).filter(m=>m.ws).map(m=>m.id),tick:r.frame}
      const compact=(key,v)=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*1000)/1000:v
      const update=JSON.stringify({...meta,...delta(state,r.previous)},compact)
      let full
      for(const {ws} of r.members.values()){
        if(!ws||ws.readyState!==WebSocket.OPEN)continue
        if(ws.bufferedAmount>256*1024){ws.ready=false;continue}
        if(!ws.ready){
          full??=JSON.stringify({...meta,full:true,...state},compact)
          ws.send(full);ws.ready=true
        }else ws.send(update)
      }
      r.previous={}
      for(const key of groups)r.previous[key]=new Map(state[key].map(a=>[a.id,a]))
    }
  }
  let next=performance.now()
  const timer=setInterval(()=>{
    const now=performance.now()
    next=Math.max(next,now-100)
    while(next<=now){tick();next+=1000*stepSeconds}
  },10)
  server.on('close',()=>{clearInterval(timer);clearInterval(heartbeat);wss.close()})
  return wss
}
