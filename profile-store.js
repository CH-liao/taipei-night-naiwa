import {randomBytes} from 'node:crypto'

// Keep the watermark independent of both expiring payload copies. A writer
// must still own the lease when it commits. A released writer can only
// confirm its own exact, already committed final receipt, never write again.
const leaseSeconds=15,retention=365*86400
// During a rolling deploy, 944aca48 takes the same key with SET NX and
// cannot read the new watermark. Keep its NX check closed after release
// or a crash. A current client can take over immediately on release, or
// after exactly the normal lease interval if the previous process died.
const overlapMs=180_000
export async function profileStore({url,secret,file}){
  if(url){
    if(!secret||secret.length<32)throw Error('Save signing key missing')
    const {createClient}=await import('@redis/client')
    const client=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:3500}})
    client.on('error',()=>console.warn('Progress storage unavailable'))
    await client.connect()
    const keys=k=>[k,k+':writer',k+':arsenal',k+':watermark']
    const reserve=(key,proof)=>client.eval(`
      if redis.call('EXISTS',KEYS[1],KEYS[2],KEYS[3],KEYS[4])~=0 then return 0 end
      redis.call('SET',KEYS[4],ARGV[1],'EX',ARGV[2])
      return 1`,{keys:keys(key),arguments:[proof,String(retention)]})
    const leaseMs=String(overlapMs+leaseSeconds*1000)
    const leaseState=`
      local owner=redis.call('GET',KEYS[2])
      if owner and string.sub(owner,1,3)=='v3.' then
        local ttl=redis.call('PTTL',KEYS[2])
        if ttl>=0 and ttl<=tonumber(ARGV[#ARGV]) then owner=nil end
      end
    `
    const read=(key,token)=>client.eval(leaseState+`
      if owner and owner~=ARGV[1] then return 0 end
      redis.call('SET',KEYS[2],ARGV[1],'PX',ARGV[2])
      return redis.call('MGET',KEYS[1],KEYS[3],KEYS[4])`,
      {keys:keys(key),arguments:['v3.'+token,leaseMs,String(overlapMs)]})
    const write=(key,token,value,stamp,release)=>client.eval(leaseState+`
      if not owner and ARGV[4]=='1' and ARGV[2]~='' and
        redis.call('GET',KEYS[4])==ARGV[3] and redis.call('GET',KEYS[1])==ARGV[2] and
        redis.call('GET',KEYS[3])==ARGV[2] then return 1 end
      if owner~=ARGV[1] then return 0 end
      if ARGV[2]~='' then
        redis.call('MSET',KEYS[1],ARGV[2],KEYS[3],ARGV[2],KEYS[4],ARGV[3])
        redis.call('EXPIRE',KEYS[1],ARGV[5])
        redis.call('EXPIRE',KEYS[3],ARGV[5])
      end
      if ARGV[4]=='1' then redis.call('SET',KEYS[2],'v3.closed','PX',ARGV[7])
      else redis.call('PEXPIRE',KEYS[2],ARGV[6]) end
      return 1`,{keys:keys(key),arguments:['v3.'+token,value,stamp,release?'1':'0',String(retention),leaseMs,String(overlapMs)]})
    return {secret,reserve,read,write,close:()=>client.destroy()}
  }

  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(file)
  db.exec('CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  db.exec('CREATE TABLE IF NOT EXISTS profile_writers(id TEXT PRIMARY KEY, token TEXT NOT NULL, expires INTEGER NOT NULL)')
  const get=db.prepare('SELECT value FROM profiles WHERE id=?')
  if(!secret){
    db.prepare('INSERT OR IGNORE INTO profiles VALUES(?,?)').run('key',randomBytes(24).toString('hex'))
    secret=get.get('key').value
  }
  const save=db.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?),(?,?),(?,?)')
  const acquire=db.prepare('INSERT OR REPLACE INTO profile_writers(token,expires,id) VALUES(?,?,?)')
  const drop=db.prepare('DELETE FROM profile_writers WHERE token=? AND id=?')
  const owner=db.prepare('SELECT token,expires FROM profile_writers WHERE id=?')
  const pending=db.prepare('INSERT OR IGNORE INTO profiles VALUES(?,?)')
  const local=new Map()
  const records=k=>[get.get(k)?.value,get.get(k+':arsenal')?.value,get.get(k+':watermark')?.value]
  function transaction(action){
    db.exec('BEGIN IMMEDIATE')
    try{
      const result=action()
      db.exec('COMMIT')
      return result
    }catch(error){
      if(db.isTransaction)db.exec('ROLLBACK')
      throw error
    }
  }
  const reserve=(key,proof)=>transaction(()=>{
    if(owner.get(key)||records(key).some(v=>v!=null))return 0
    return pending.run(key+':watermark',proof).changes
  })
  const read=(key,token)=>transaction(()=>{
    const held=owner.get(key),now=Date.now()
    if(held&&held.token!==token&&held.expires>now)return 0
    acquire.run(token,now+leaseSeconds*1000,key)
    local.set(key,token)
    return records(key)
  })
  const write=(key,token,value,stamp,release)=>transaction(()=>{
    const held=owner.get(key),now=Date.now()
    if(!held&&release&&value){
      const [main,copy,mark]=records(key)
      return +(main===value&&copy===value&&mark===stamp)
    }
    if(held?.token!==token||held.expires<=now)return 0
    if(value)save.run(key,value,key+':arsenal',value,key+':watermark',stamp)
    if(release){
      drop.run(token,key)
      local.delete(key)
    }else acquire.run(token,now+leaseSeconds*1000,key)
    return 1
  })
  const close=()=>{
    for(const [key,token] of local)drop.run(token,key)
    db.close()
  }
  return {secret,reserve,read,write,close}
}
