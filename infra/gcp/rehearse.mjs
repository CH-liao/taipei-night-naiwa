import assert from 'node:assert/strict'
import {request} from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,readFile,rmdir,unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import WebSocket from 'ws'
import {World} from '../../sim.js'
import {accounts} from '../../profiles.js'
import {revisionOfSources,protocol} from '../../release.js'
import {fleetPrices} from '../../public/rules.js'
import {application} from './app.js'
import {identity,randomKey} from './records.js'
import {drill,prepare,freeze,capture,pin,stage,activate,verify} from './migration.js'
import {managedStore,dataKey,gate,dirty} from './store.js'
import {sandbox} from './sandbox.mjs'

const sha=randomBytes(20).toString('hex'),secret=randomKey(),key=randomKey(),transfer=randomKey()
const id=randomBytes(24).toString('hex'),profile=identity(id)
const old='https://old.example',next='https://new.example'
const options={sha,secret,key}
const cookie='__Host-tn-player='+id
const readCookie=res=>res.headers['set-cookie'][0].split(';')[0]
const proof=res=>res.text.match(/name="token" type="hidden" value="([\w-]+)"/)?.[1]
async function listen(app,origin){
  const server=app.server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const port=server.address().port
  const query=(path,source,token='',cookie='',backup='')=>new Promise((resolve,reject)=>{
    const headers={host:new URL(origin).host,cookie}
    if(source)Object.assign(headers,{origin:source,'Content-Type':'application/x-www-form-urlencoded'})
    const req=request({host:'127.0.0.1',port,path,method:source?'POST':'GET',headers,agent:false},res=>{
      let text=''
      res.setEncoding('utf8')
      res.on('data',c=>text+=c)
      res.on('end',()=>resolve({status:res.statusCode,text,headers:res.headers}))
    })
    req.on('error',reject)
    req.end(source?new URLSearchParams({token,backup}).toString():'')
  })
  return {query,port}
}
async function sites(store){
  const first=await application({origin:old,peer:next,role:'bridge',key:transfer,revision:sha})
  const second=await application({origin:next,peer:old,role:'active',key:transfer,revision:sha,store,secret})
  const {query:a}=await listen(first,old)
  const {query:b,port}=await listen(second,next)
  return {a,b,port,close:async()=>{await first.stop();await second.stop()}}
}

async function files(client,url,latest){
  const source=await client(3),target=await client(4)
  await source.set(profile,latest)
  const root=await mkdtemp(join(tmpdir(),'nightline-'))
  const output=join(root,'final.enc'),baseline=join(root,'base.enc'),nonce=join(root,'epoch')
  const env={...Object.fromEntries(['SystemRoot','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]])),
    RENDER_GIT_COMMIT:sha,PLAYER_SAVE_KEY:secret,ARCHIVE_KEY:key,SAVE_EPOCH:'legacy',
    LEGACY_RETIRED:'yes',MIGRATION_BASELINE:baseline}
  async function command(db,op,path){
    const result=await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./vault.js',import.meta.url)),op,path],
      {env:{...env,PLAYER_REDIS_URL:url(db),MIGRATION_ACK:op},windowsHide:true})
    assert.equal(JSON.parse(result.stdout).command,op)
    assert.ok(![profile,latest,key,secret,id].some(s=>(result.stdout+result.stderr).includes(s)))
  }
  try{
    await command(3,'backup',baseline)
    await assert.rejects(command(3,'backup',baseline))
    await command(3,'drill',baseline)
    await command(4,'prepare',nonce)
    env.NEXT_EPOCH=await readFile(nonce,'utf8')
    await command(3,'freeze',nonce)
    await command(3,'export',output)
    await command(4,'verify',output)
    await command(4,'stage',output)
    await command(4,'activate',output)
    assert.ok(await target.hGet(dataKey(env.NEXT_EPOCH),profile)===latest)
    console.log('File rehearsal passed: backup, non-overwrite, drill, freeze, export, verify, stage, activate.')
  }finally{
    for(const name of [nonce,output,baseline])await unlink(name).catch(e=>{if(e.code!=='ENOENT')throw e})
    await rmdir(root)
  }
}

async function run(client,url){
  const src=await client(0),dst=await client(1)
  const saved=await accounts({url:url(0),secret})
  const w=new World(),p=w.add('p','fixture')
  const first=await saved.open(profile)
  first.restore(p)
  const stale=first.initialReceipt
  Object.assign(p,{money:7331,armor:33,helmet:8,garage:['apex'],styles:{apex:2},mods:{apex:1},
    completed:7,job:{kind:0,index:1,until:Date.now()+90000,bonus:true}})
  p.inventory[2]={ammo:4,reserve:19}
  p.inventory[7]={ammo:1,reserve:5}
  Object.assign(p,{money:100000,garage:Object.keys(fleetPrices),heat:.62,overheat:true,weapon:22,holster:12,sling:19})
  assert.equal(p.garage.length,47)
  p.slots[7]=22
  p.favorites=[...p.garage].reverse()
  for(const [i,k] of p.garage.entries()){
    p.styles[k]=i%6
    p.mods[k]=i%2+1
    if(i<31)p.kits[k]=1+i%2
  }
  p.inventory[8]={ammo:1,reserve:24}
  p.inventory[20]=null
  p.inventory[22]={ammo:1,reserve:28}
  const latest=await first.save(p,true)
  assert.equal(await src.get(profile),latest)
  assert.equal(await src.get(profile+':arsenal'),latest)
  assert.equal(await src.get(profile+':writer'),'v3.closed')
  console.log('Synthetic source:',latest.startsWith('z2_')?'z2':'z1',latest.length,'bytes, 47 titles, 31 kits, 24 slots')
  for(let i=1;i<8;i++){
    const name=identity(randomKey())
    const lease=await saved.open(name)
    assert.equal(await src.get(name),lease.initialReceipt)
    await lease.release()
  }
  saved.close()
  await assert.rejects(prepare(src))
  const to=await prepare(dst)
  const from='legacy'
  const backup=await capture(src,{...options,from})
  assert.equal(await drill({...options,blob:backup}),8)
  await assert.rejects(stage(dst,{...options,blob:backup}))
  await assert.rejects(freeze(src,{from,to}))
  await freeze(src,{from,to,legacyOffline:true})
  const blob=await capture(src,{...options,from,to})
  const opts={...options,blob}
  await pin(src,opts)
  assert.equal(verify(opts).count,8)
  await assert.rejects(stage(dst,{...opts,sha:'0'.repeat(40)}))
  await stage(dst,opts)
  await stage(dst,opts)
  await assert.rejects(managedStore(dst,to,secret))
  assert.ok(JSON.parse(await dst.hGet(dataKey(to),profile))[0]===latest)
  await activate(dst,opts)
  await assert.rejects(activate(dst,opts))
  await assert.rejects(managedStore(dst,to,randomKey()))
  const store=await managedStore(await client(1),to,secret)
  await assert.rejects(managedStore(dst,to,secret))
  await assert.rejects(freeze(dst,{from:to,to:randomKey()}))
  const {a,b,port,close}=await sites(store)
  try{
    assert.equal((await a('/game.js')).status,404)
    assert.equal(JSON.parse((await b('/healthz')).text).revision,sha)
    const v=JSON.parse((await b('/version')).text)
    assert.equal(v.release,revisionOfSources())
    assert.equal(v.protocol,protocol)
    assert.equal((await b('/game.js?v=old')).status,409)
    assert.equal((await b('/?guest=1')).status,200)
    assert.equal((await b('/transfer/start',old)).status,409)
    const start=await b('/transfer/start',next)
    const binding=readCookie(start)
    const confirm=await a('/transfer/request',next,proof(start))
    assert.equal((await a('/transfer/issue',old,proof(confirm))).status,409)
    const post=await a('/transfer/issue',old,proof(confirm),cookie,stale)
    assert.ok(!post.text.includes(id)&&!post.text.includes(stale)&&!post.text.includes('?'))
    const receive=await b('/transfer/receive',old,proof(post))
    assert.equal(receive.status,200)
    const claim=c=>b('/transfer/claim',next,proof(receive),c)
    assert.equal((await claim('')).status,409)
    assert.equal((await claim(binding+'; __Host-tn-player='+randomBytes(24).toString('hex'))).status,409)
    const transferred=await claim(binding)
    assert.equal(transferred.status,303)
    assert.ok(readCookie(transferred)===cookie)
    assert.equal(transferred.headers.location,'/')
    assert.equal((await claim(binding)).status,409)
    assert.equal((await b('/transfer/new',next,'',cookie)).status,409)
    const registration=await b('/transfer/new',next)
    const approval=await a('/transfer/request',next,proof(registration))
    const pair=await a('/transfer/issue',old,proof(approval))
    // Simulate a tab closing between cookie creation and claim.
    const retry=await b('/transfer/start',next)
    const again=await a('/transfer/request',next,proof(retry))
    const provisional=pair.headers['set-cookie'].map(c=>c.split(';')[0]).join('; ')
    const resumed=await a('/transfer/issue',old,proof(again),provisional)
    const forwarded=await b('/transfer/receive',old,proof(resumed))
    const newcomer=await b('/transfer/claim',next,proof(forwarded),readCookie(retry))
    assert.equal(newcomer.status,303)
    assert.ok(readCookie(pair)===readCookie(newcomer))
    assert.ok(newcomer.headers['set-cookie'][0].includes('Secure; SameSite=Lax'))
    const socket=new WebSocket('ws://127.0.0.1:'+port+'/play',{origin:next,headers:{Host:'new.example',Cookie:cookie}})
    let receipt
    const joined=new Promise((resolve,reject)=>{
      socket.on('error',reject)
      socket.on('message',raw=>{
        const packet=JSON.parse(raw)
        if(packet.type==='error')reject(Error('Join refused'))
        if(packet.type==='receipt'&&!receipt)receipt=packet.receipt
        if(packet.type==='frame')resolve()
      })
    })
    await once(socket,'open')
    socket.send(JSON.stringify({type:'join',mode:'create',sync:protocol,release:revisionOfSources(),recovery:false,name:'fixture',profile:true,receipt:stale}))
    await joined
    assert.ok(receipt===latest)
    assert.ok(await dst.hLen(dirty)===1)
  }finally{await close()}
  assert.equal(await dst.hLen(dirty),0)
  const resumed=await managedStore(await client(1),to,secret)
  const db=await accounts({store:resumed,secret})
  const lease=await db.open(profile,stale)
  assert.equal(await db.open(profile,stale),null)
  const q=w.add('q','fixture')
  lease.restore(q)
  for(const field of ['money','armor','helmet','garage','mods','styles','completed','job','inventory','weapon','kits','slots','favorites','holster','sling'])
    assert.deepEqual(q[field],p[field])
  assert.equal(lease.starterGrant,false)
  assert.equal(q.money,100000)
  assert.equal(q.inventory[8].reserve+q.inventory[8].ammo,25)
  q.inventory[8].reserve--
  q.money=99930
  q.inventory[7].reserve--
  const updated=await lease.save(q,true)
  await db.close()
  const back=await prepare(src)
  await freeze(dst,{from:to,to:back})
  await assert.rejects(managedStore(dst,to,secret))
  const reverse={...options,blob:await capture(dst,{...options,from:to,to:back})}
  await pin(dst,reverse)
  await stage(src,reverse)
  await activate(src,reverse)
  assert.ok(JSON.parse(await src.hGet(dataKey(back),profile))[0]===updated)
  assert.ok(await src.get(profile)===latest)
  assert.equal(await src.hLen(dataKey(back)),9)
  await assert.rejects(stage(src,opts))
  const returned=await managedStore(await client(0),back,secret)
  const again=await accounts({store:returned,secret})
  const final=await again.open(profile,stale)
  final.restore(q)
  assert.equal(q.money,99930)
  assert.equal(q.inventory[8].reserve+q.inventory[8].ammo,24)
  assert.equal(q.inventory[20],null)
  assert.equal(q.inventory[22].reserve+q.inventory[22].ammo,29)
  for(const field of ['garage','mods','styles','favorites','kits','slots','completed','job','weapon','helmet','armor'])
    assert.deepEqual(q[field],p[field])
  assert.equal(q.inventory[7].reserve,4)
  assert.equal(final.starterGrant,false)
  await assert.rejects(returned.close(50))
  assert.equal(await src.hLen(dirty),1)
  await assert.rejects(freeze(src,{from:back,to:randomKey()}))
  assert.ok((await src.get(gate)).startsWith('live:'))
  console.log('Loopback rehearsal passed: 8 initial, 9 returned, exact snapshots, cross-site claim, restart, stale refusal, dirty shutdown fenced.')
  await files(client,url,latest)
}
try{await sandbox(run)}catch(error){
  console.error('Rehearsal failed',error.name,error.code??'',error.stack?.split('\n').filter(line=>line.includes('at ')&&line.includes('.mjs:')).slice(0,4))
  process.exitCode=1
}
