// Offline operator command. No values, identities or receipts in output.
import {open,readFile,realpath} from 'node:fs/promises'
import {dirname,isAbsolute,relative,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {connect} from './store.js'
import {check,validKey} from './records.js'
import {freeze,prepare,verify,stage,capture,pin,activate,drill,reconcile} from './migration.js'

async function outside(path){
  check(path&&isAbsolute(path))
  const repo=await realpath(fileURLToPath(new URL('../../',import.meta.url)))
  const rel=relative(repo,await realpath(dirname(path)))
  check(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep),'Use a protected path outside the repository')
  return resolve(path)
}
async function write(path,value){
  const f=await open(await outside(path),'wx',0o600)
  try{await f.writeFile(value);await f.sync()}finally{await f.close()}
}
async function main(){
  const [command,path]=process.argv.slice(2)
  const {PLAYER_REDIS_URL:url,PLAYER_SAVE_KEY:secret,ARCHIVE_KEY:key,SAVE_EPOCH:from,
    NEXT_EPOCH:to,RENDER_GIT_COMMIT:sha,MIGRATION_ACK:ack}=process.env
  check(['prepare','freeze','backup','export','verify','drill','stage','activate'].includes(command))
  await outside(path)
  if(!['verify','drill','backup'].includes(command))check(ack===command,'Explicit operation required')
  if(['verify','drill','stage','activate'].includes(command)){
    const blob=await readFile(path,'utf8')
    const opts={secret,key,sha,blob}
    const a=verify(opts)
    if(command==='drill')await drill(opts)
    if(command==='stage'||command==='activate'){
      check(validKey(to)&&a.to===to)
      const db=await connect(url)
      try{await (command==='stage'?stage:activate)(db,opts)}finally{db.destroy()}
    }
    return {command,count:a.count,minRevision:a.low,maxRevision:a.high,sha:a.sha,created:a.created,transfer:!!a.to}
  }
  const baseline=['freeze','export'].includes(command)?
    await readFile(await outside(process.env.MIGRATION_BASELINE),'utf8'):null
  const db=await connect(url)
  try{
    if(command==='prepare'){
      const pending=await db.get('tnm:prepared')
      const epoch=pending??await prepare(db)
      check(validKey(epoch))
      await write(path,epoch)
      return {command}
    }
    check(secret?.length>=32&&validKey(key)&&secret!==key&&/^[a-f0-9]{40}$/.test(sha))
    if(command==='freeze'){
      check(validKey(to)&&(await readFile(path,'utf8'))===to)
      const prior=await capture(db,{secret,key,sha,from})
      reconcile({secret,key,blob:prior,baseline})
      await freeze(db,{from,to,legacyOffline:process.env.LEGACY_RETIRED==='yes'})
      return {command}
    }
    const final=command==='export'
    if(final)check(validKey(to))
    const blob=await capture(db,{secret,key,sha,from,to:final?to:null})
    if(final){
      reconcile({secret,key,blob,baseline})
      await drill({secret,key,blob})
      await pin(db,{secret,key,blob})
    }
    await write(path,blob)
    const a=verify({secret,key,blob:await readFile(path,'utf8')})
    return {command,count:a.count,minRevision:a.low,maxRevision:a.high,sha:a.sha,created:a.created}
  }finally{db.destroy()}
}
try{console.log(JSON.stringify(await main()))}
catch{console.error('Operation refused or incomplete. Keep both sites fenced and inspect offline.');process.exitCode=1}
