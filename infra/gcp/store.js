import {createClient} from '@redis/client'
import {setTimeout as wait} from 'node:timers/promises'
import {check,compare,rowInfo,randomKey,validKey,snapshot} from './records.js'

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
    validate:(id,current,backup)=>compare(secret,id,current,backup),
    async reserve(id,proof){
      check(!draining&&!failed)
      const value=JSON.stringify([null,null,proof])
      rowInfo(secret,id,value)
      return exec(owned+`
        if redis.call('HEXISTS',KEYS[5],ARGV[3])==1 then return 0 end
        if redis.call('HSETNX',KEYS[3],ARGV[3],ARGV[4])==0 then return 0 end
        redis.call('INCR',KEYS[4])
        return 1`,id,value)
    },
    async healthy(){
      if(failed||draining)return false
      try{return await beat()===1}catch{return false}
    },
    async read(id,lease){
      check(!draining&&!failed&&/^tn:[a-f0-9]{64}$/.test(id),'Not admitting players')
      pending++
      try{
        const value=await exec(owned+`
          if redis.call('HEXISTS',KEYS[3],ARGV[3])==0 then return 0 end
          if redis.call('HSETNX',KEYS[5],ARGV[3],ARGV[4])==0 then return 0 end
          return redis.call('HGET',KEYS[3],ARGV[3]) or ''`,id,lease)
        if(value!==0)active.add(lease)
        if(!value)return 0
        return rowInfo(secret,id,value).rows
      }finally{pending--}
    },
    async write(id,lease,value,stamp,release){
      const row=value?JSON.stringify([value,value,stamp]):''
      if(value)rowInfo(secret,id,row)
      const ok=await exec(owned+`
        local lease=redis.call('HGET',KEYS[5],ARGV[3])
        if not lease and ARGV[6]=='1' and ARGV[5]~='' and
           redis.call('HGET',KEYS[3],ARGV[3])==ARGV[5] then return 1 end
        if lease~=ARGV[4] then return 0 end
        if ARGV[5]~='' then redis.call('HSET',KEYS[3],ARGV[3],ARGV[5]) end
        if ARGV[6]=='1' then redis.call('HDEL',KEYS[5],ARGV[3]) end
        return 1`,id,lease,row,release?'1':'0')
      if(ok&&release)active.delete(lease)
      return ok
    },
    async accept(id,backup,nonce,create=false,retry=false){
      check(!failed&&!draining&&validKey(nonce))
      const value=await exec(owned+"return redis.call('HGET',KEYS[3],ARGV[3])",id)
      if(retry&&value==null&&!backup)create=true
      if(create)check(value==null&&!backup)
      else {
        const {rows,rev}=rowInfo(secret,id,value)
        if(rev)compare(secret,id,rows[0],backup)
        else check(!backup,'Unused activation cannot have progress')
      }
      check(await run(db,owned+`
        if (redis.call('HGET',KEYS[3],ARGV[3]) or '')~=ARGV[4] then return 0 end
        if not redis.call('SET',KEYS[6],'used','NX','EX',300) then return 0 end
        if ARGV[5]=='1' and not redis.call('SET',KEYS[7],'issued','NX','EX',90000) then return 0 end
        return 1`,
        [...keys,'tnm:spent:'+nonce,'tnm:enrolled:'+id],state,token,id,value??'',create?'1':'0')===1,'Expired handoff')
      return create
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
