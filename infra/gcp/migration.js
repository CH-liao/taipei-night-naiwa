import {gate,owner,dirty,prepared,dataKey,countKey,run} from './store.js'
import {check,covers,randomKey,seal,snapshot,unseal,validKey} from './records.js'

const tag='nightline/snapshot/v2'
const quiet=`
  if redis.call('EXISTS',KEYS[2],KEYS[3])~=0 then return redis.error_reply('Writer or unconfirmed saves') end
  if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return redis.error_reply('Wrong source state') end
`
const controls=[gate,owner,dirty,prepared]
const frozen=(from,to)=>'frozen:'+from+':'+to
const current=epoch=>epoch==='legacy'?'':'live:'+epoch

export function archive({secret,key,sha,from,to=null,rows}){
  check(typeof sha==='string'&&/^[a-f0-9]{40}$/.test(sha)&&validKey(key)&&secret!==key)
  check((from==='legacy'||validKey(from))&&(to===null||validKey(to)&&from!==to))
  const body=snapshot(secret,rows)
  const created=new Date().toISOString()
  return seal(key,tag,{sha,from,to,created,...body})
}
export function verify({secret,key,blob}){
  check(secret!==key)
  const a=unseal(key,tag,blob)
  const b=snapshot(secret,a.rows)
  for(const field of ['count','low','high','hash'])check(a[field]===b[field])
  return a
}

// The drill database is never used by a game server and cannot be promoted.
export async function drill(options){
  const a=verify(options)
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(':memory:')
  try{
    db.exec('CREATE TABLE profiles(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
    const put=db.prepare('INSERT INTO profiles VALUES (?,?)')
    for(const [id,value] of a.rows)put.run(id,value)
    const rows=db.prepare('SELECT id,value FROM profiles').all().map(({id,value})=>[id,value])
    const restored=snapshot(options.secret,rows)
    check(a.hash===restored.hash&&a.count===restored.count)
    return restored.count
  }finally{db.close()}
}

// A destination generates a never-reused challenge before a final export.
// It cannot select one from an old archive, or overwrite a live epoch.
export async function prepare(db){
  const before=await db.get(gate)??''
  if(!before){
    check(!(await legacyRows(db)).length,'Unmanaged destination refused')
    for await(const batch of db.scanIterator({MATCH:'tnm:*',COUNT:128}))
      check(!batch.length,'Orphaned migration keys')
  }
  check(!before||/^frozen:(legacy|[a-f0-9]{64}):[a-f0-9]{64}$/.test(before))
  const to=randomKey()
  check(await run(db,quiet+`
    if redis.call('EXISTS',KEYS[5],KEYS[6])~=0 then return 0 end
    return redis.call('SET',KEYS[4],ARGV[2],'NX') and 1 or 0`,
    [...controls,dataKey(to),countKey(to)],before,to)===1,'Destination already prepared')
  return to
}

async function legacyRows(db){
  const ids=new Set()
  for await(const batch of db.scanIterator({MATCH:'tn:*',COUNT:128})){
    for(const key of batch){
      const match=/^(tn:[a-f0-9]{64})(?::(?:arsenal|watermark|writer))?$/.exec(key)
      check(match,'Unexpected profile key')
      ids.add(match[1])
    }
  }
  const rows=[]
  for(const id of ids){
    const [main,copy,stamp,writer]=await db.mGet([id,id+':arsenal',id+':watermark',id+':writer'])
    check(writer===null||writer==='v3.closed','Active or unconfirmed legacy writer')
    check(main!==null||copy!==null||stamp!==null,'Orphan lease')
    rows.push([id,copy===null&&stamp===null?main:JSON.stringify([main,copy,stamp])])
  }
  return rows
}
async function rowsFor(db,epoch){
  if(epoch==='legacy')return legacyRows(db)
  check(validKey(epoch))
  const rows=Object.entries(await db.hGetAll(dataKey(epoch)))
  check(rows.length>0&&String(rows.length)===await db.get(countKey(epoch)),'Count mismatch')
  return rows
}

// Initial legacy code ignores the new gate. Its service must already be
// drained, retired and denied write access before issuing this operation.
export async function freeze(db,{from,to,legacyOffline=false}){
  check(validKey(to)&&from!==to&&(validKey(from)||from==='legacy'&&legacyOffline))
  const final=frozen(from,to)
  if(await db.get(gate)===final)return
  check(await run(db,quiet+`
    if redis.call('EXISTS',KEYS[4])==1 then return 0 end
    redis.call('SET',KEYS[1],ARGV[2])
    return 1`,controls,current(from),final)===1,'Freeze refused')
}

export async function capture(db,{secret,key,sha,from,to=null}){
  const state=to?frozen(from,to):current(from)
  const checkState=async()=>{
    if(to)check(await run(db,quiet+'return 1',controls,state)===1)
    else check((await db.get(gate)??'')===state)
  }
  await checkState()
  const rows=await rowsFor(db,from)
  const blob=archive({secret,key,sha,from,to,rows})
  const verified=verify({secret,key,blob})
  if(to||from==='legacy')check(snapshot(secret,await rowsFor(db,from)).hash===verified.hash,'Unstable capture')
  await checkState()
  return blob
}

// The operator keeps this prior, independently verified snapshot off host.
// A stable but truncated legacy scan must not pass merely by matching itself.
export function reconcile({secret,key,blob,baseline}){
  const older=verify({secret,key,blob:baseline})
  const newer=verify({secret,key,blob})
  check(older.from===newer.from&&!older.to&&older.created<=newer.created,
    'Wrong baseline generation')
  covers(secret,newer,older)
}

async function target(db,options){
  const a=verify(options)
  check(validKey(a.to)&&a.to===await db.get(prepared)&&a.sha===options.sha,'Archive is not for this deployment')
  const before=await db.get(gate)??''
  if(before){
    check(/^frozen:(legacy|[a-f0-9]{64}):[a-f0-9]{64}$/.test(before))
    const [,previous,peer]=before.split(':')
    check(a.from===peer,'Source lineage mismatch')
    // Keep an immutable copy of the previous generation for reverse checks.
    const previousRows=previous==='legacy'?Object.entries(await db.hGetAll('tnm:legacy-copy')):await rowsFor(db,previous)
    const prior=snapshot(options.secret,previousRows)
    check(prior.hash===await db.get('tnm:baseline:'+previous),'Previous generation damaged')
    covers(options.secret,a,prior)
  }else{
    // A clean destination must not hide old, unmanaged player keys.
    check(!(await legacyRows(db)).length,'Unmanaged destination refused')
  }
  return {a,before}
}

// Save the frozen generation's digest independently of the target. For the
// legacy store, preserve even receipts whose original TTL later expires.
export async function pin(db,options){
  const a=verify(options)
  check(validKey(a.to)&&await db.get(gate)===frozen(a.from,a.to))
  check(snapshot(options.secret,await rowsFor(db,a.from)).hash===a.hash)
  if(a.from==='legacy'){
    for(const [id,value] of a.rows)await db.hSetNX('tnm:legacy-copy',id,value)
    check(snapshot(options.secret,Object.entries(await db.hGetAll('tnm:legacy-copy'))).hash===a.hash)
  }
  const marker='tnm:baseline:'+a.from
  await db.set(marker,a.hash,{NX:true})
  check(await db.get(marker)===a.hash,'Baseline mismatch')
}

export async function stage(db,options){
  const {a,before}=await target(db,options)
  const keys=[...controls,dataKey(a.to),countKey(a.to)]
  for(let i=0;i<a.count;i+=100){
    check(await run(db,quiet+`
      if redis.call('GET',KEYS[4])~=ARGV[2] then return 0 end
      for i=3,#ARGV,2 do
        local old=redis.call('HGET',KEYS[5],ARGV[i])
        if old and old~=ARGV[i+1] then return 0 end
        redis.call('HSETNX',KEYS[5],ARGV[i],ARGV[i+1])
      end
      redis.call('SET',KEYS[6],redis.call('HLEN',KEYS[5]))
      return 1`,keys,before,a.to,...a.rows.slice(i,i+100).flat())===1,'Staging collision')
  }
  check(snapshot(options.secret,await rowsFor(db,a.to)).hash===a.hash,'Restore differs')
}

export async function activate(db,options){
  const {a,before}=await target(db,options)
  const keys=[...controls,dataKey(a.to),countKey(a.to)]
  await db.watch(keys)
  try{
    check((await db.get(gate)??'')===before&&await db.get(prepared)===a.to&&
      !await db.exists([owner,dirty])&&snapshot(options.secret,await rowsFor(db,a.to)).hash===a.hash,
      'Destination not ready')
    const result=await db.multi().set(gate,current(a.to)).del(prepared).exec()
    check(result&&result[1]===1,'Promotion raced')
  }finally{await db.unwatch()}
}
