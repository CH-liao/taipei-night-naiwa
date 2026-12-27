import {createClient} from '@redis/client'
import {setTimeout as wait} from 'node:timers/promises'
import {check,compare,inspect,randomKey,validKey,snapshot} from './records.js'

export const gate='tnm:gate',owner='tnm:owner',dirty='tnm:busy',prepared='tnm:prepared'
export const dataKey=e=>'tnm:data:'+e
export const countKey=e=>'tnm:count:'+e
export const run=(client,script,keys,...args)=>client.eval(script,{keys,arguments:args})

export async function connect(url,{quiet=false}={}){
  const address=new URL(url)
  check(address.protocol==='rediss:'||address.protocol==='redis:'&&
    (['127.0.0.1','[::1]'].includes(address.hostname)||address.hostname.endsWith('.internal')||
     process.env.RENDER==='true'&&/^red-[a-z0-9]+$/.test(address.hostname)),'Untrusted Redis route')
  const db=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:3500,reconnectStrategy:false}})
  db.on('error',()=>{if(!quiet)console.warn('Save storage unavailable')})
  await db.connect()
  return db
}

const healthy=`
  if redis.call('GET',KEYS[1])~=ARGV[1] or
     tonumber(redis.call('GET',KEYS[4]))~=redis.call('HLEN',KEYS[3]) or
     redis.call('HLEN',KEYS[3])==0 then return redis.error_reply('Storage fenced') end
`
const owned=healthy+`
  if redis.call('GET',KEYS[2])~=ARGV[2] then return redis.error_reply('Writer fenced') end
`

// One live process per storage epoch. A dirty session survives an unexpected
// process death. A subsequent writer cannot promote that state automatically.
export async function managedStore(db,epoch,secret){
  check(validKey(epoch)&&typeof secret==='string'&&secret.length>=32)
  const token=randomKey(),state='live:'+epoch
  const keys=[gate,owner,dataKey(epoch),countKey(epoch),dirty]
  const exec=(script,...args)=>run(db,script,keys,state,token,...args)
  const acquired=await exec(healthy+`
    if redis.call('EXISTS',KEYS[5])==1 then return 0 end
    return redis.call('SET',KEYS[2],ARGV[2],'NX','EX',20) and 1 or 0`)
  check(acquired===1,'Unclean shutdown or overlapping writer')
  try{
    // Check all receipts against the installed signing key before admitting
    // even one new registration. A wrong key would create mixed signatures.
    snapshot(secret,Object.entries(await db.hGetAll(dataKey(epoch))))
    check(await exec(owned+"return redis.call('EXPIRE',KEYS[2],20)")===1)
  }catch(error){
    await exec(owned+"return redis.call('DEL',KEYS[2])").catch(()=>{})
    throw error
  }
  let draining=false,failed=false,pending=0
  const active=new Set()
  const beat=()=>exec(owned+"return redis.call('EXPIRE',KEYS[2],20)")
  const heartbeat=setInterval(()=>beat().catch(()=>{failed=true}),4000)
  heartbeat.unref()
  return {
    validate:(id,receipt,backup)=>compare(secret,id,receipt,backup),
    async healthy(){
      if(failed||draining)return false
      try{return await beat()===1}catch{return false}
    },
    async read(id,lease){
      check(!draining&&!failed&&/^tn:[a-f0-9]{64}$/.test(id),'Not admitting players')
      pending++
      try{
        const value=await exec(owned+`
          if redis.call('HSETNX',KEYS[5],ARGV[3],ARGV[4])==0 then return 0 end
          return redis.call('HGET',KEYS[3],ARGV[3]) or ''`,id,lease)
        if(value!==0)active.add(lease)
        return value
      }finally{pending--}
    },
    async write(id,lease,value,release){
      if(value)inspect(secret,id,value)
      const ok=await exec(owned+`
        if redis.call('HGET',KEYS[5],ARGV[3])~=ARGV[4] then return 0 end
        if ARGV[5]~='' then
          if redis.call('HSET',KEYS[3],ARGV[3],ARGV[5])==1 then redis.call('INCR',KEYS[4]) end
        end
        if ARGV[6]=='1' then redis.call('HDEL',KEYS[5],ARGV[3]) end
        return 1`,id,lease,value,release?'1':'0')
      if(ok&&release)active.delete(lease)
      return ok
    },
    async accept(id,backup,nonce,create=false){
      check(!failed&&!draining&&validKey(nonce))
      const value=await exec(owned+"return redis.call('HGET',KEYS[3],ARGV[3])",id)
      if(create)check(value==null&&!backup)
      else compare(secret,id,value,backup)
      check(await run(db,owned+`
        if (redis.call('HGET',KEYS[3],ARGV[3]) or '')~=ARGV[4] then return 0 end
        return redis.call('SET',KEYS[6],'used','NX','EX',300) and 1 or 0`,
        [...keys,'tnm:spent:'+nonce],state,token,id,value??'')===1,'Expired handoff')
    },
    async close(timeout=14500){
      draining=true
      const stop=Date.now()+timeout
      try{
        while((pending||active.size)&&Date.now()<stop)await wait(25)
        check(!pending&&!active.size&&!failed,'Drain unconfirmed')
        check(await exec(owned+`
          if redis.call('EXISTS',KEYS[5])==1 then return 0 end
          return redis.call('DEL',KEYS[2])`)===1,'Unconfirmed writes')
      }finally{
        clearInterval(heartbeat)
        if(db.isOpen)db.destroy()
      }
    }
  }
}
