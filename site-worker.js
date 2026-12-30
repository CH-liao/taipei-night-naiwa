import {Worker,parentPort,workerData} from 'node:worker_threads'
import {statistics} from './site-stats.js'

// Only tiny observations cross this boundary. Never clone a socket, player or world.
function equipment(ws){
  const p=ws.room.world.players.get(ws.member.id)
  if(p)return {vehicle:!!p.vehicle,kind:p.kind,weapon:p.weapon}
}
export function backgroundStats(path){
  const worker=new Worker(new URL(import.meta.url),{workerData:{path}})
  const active=new Map(),pending=new Map()
  let sequence=0,closed=false
  function finish(){
    closed=true
    for(const {reject} of pending.values())reject(Error('Statistics unavailable'))
    pending.clear()
  }
  worker.on('error',()=>{finish();console.warn('Statistics worker unavailable')})
  worker.on('exit',finish)
  worker.on('message',({id,ok,value})=>{
    const task=pending.get(id)
    if(!task)return
    pending.delete(id)
    if(ok)task.resolve(value)
    else task.reject(Error('Statistics unavailable'))
  })
  function request(method,...args){
    return new Promise((resolve,reject)=>{
      if(closed||pending.size>=512)return reject(Error('Statistics unavailable'))
      const id=++sequence
      pending.set(id,{resolve,reject})
      worker.postMessage({method,args,id})
    })
  }
  function notify(method,...args){
    if(!closed)worker.postMessage({method,args})
  }
  return {
    visit:(...args)=>request('visit',...args),
    bindOwner:id=>request('bindOwner',id),
    erase:(browser,id)=>request('erase',browser,id),
    report:page=>request('report',page),
    join(ws,ticket,resume){
      const key=++sequence
      active.set(ws,key)
      notify('join',key,typeof ticket==='string'?ticket:null,resume,ws.member.name,ws.room.code)
    },
    leave(ws){
      const key=active.get(ws)
      active.delete(ws)
      if(key)notify('leave',key,equipment(ws))
    },
    kills(room,events){
      for(const e of events)if(e.type==='kill'&&e.pvp&&!e.practice){
        for(const m of room.members.values())if(m.id===e.by&&active.has(m.ws))notify('kill',active.get(m.ws))
      }
    },
    flush(){notify('flush',Array.from(active,([ws,key])=>[key,equipment(ws)]))},
    async close(){
      try{if(!closed)await request('close')}
      finally{finish();await worker.terminate()}
    }
  }
}
if(parentPort&&workerData?.path){
  const store=statistics(workerData.path)
  parentPort.on('message',({method,args,id})=>{
    try{
      const value=store[method](...args)
      if(id)parentPort.postMessage({id,ok:true,value})
    }catch{
      if(id)parentPort.postMessage({id,ok:false})
      else console.warn('Statistics write skipped')
    }
  })
}
