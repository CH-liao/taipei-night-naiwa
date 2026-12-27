import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync,StatementSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {accounts} from '../profiles.js'
import {decodePayload} from '../profile-payload.js'

const strict={allowNew:true},deny={allowNew:false}
async function database(t){
  const file='file:writer-'+randomBytes(12).toString('hex')+'?mode=memory&cache=shared'
  const secret=randomBytes(32).toString('hex')
  const sql=new DatabaseSync(file)
  const first=await accounts({file,secret}),second=await accounts({file,secret})
  t.after(()=>{first.close();second.close();sql.close()})
  const key=await first.prepare({headers:{},socket:{localPort:3021}},{setHeader(){}})
  assert.ok(key)
  return {key,first,second,read:(suffix='')=>sql.prepare('SELECT value FROM profiles WHERE id=?').get(key+suffix)?.value}
}
const restore=lease=>{const p={};lease.restore(p);return p}
const decode=receipt=>decodePayload(receipt.split('.')[0])

test('confirmation gates revisions and snapshots for queued saves and concurrent exit retries',async t=>{
  const {key,first,read}=await database(t),a=await first.open(key,null,strict),p=restore(a)
  p.money=71
  const n=a.save(p)
  p.money=42;p.inventory[20]=null
  const next=a.save(p,true)
  p.money=99
  assert.equal(a.save(p,true),next)
  assert.equal(a.rev,1)
  assert.equal(restore(a).money,1_000_000)
  assert.equal(restore(a).inventory[20].reserve,12)
  const firstCommit=decode(await n)
  assert.deepEqual([a.rev,firstCommit.rev,firstCommit.money],[2,2,71])
  const paid=await next
  assert.equal(a.rev,3)
  assert.equal(restore(a).money,42)
  assert.equal(restore(a).inventory[20],null)
  assert.equal(read(),paid)
  assert.equal(read(':arsenal'),paid)
  assert.equal(await a.save(p,true),paid)
})

test('admission persists one revision even after a lost commit reply; duplicate opening cannot write',async t=>{
  const {key,first,second,read}=await database(t)
  const original=DatabaseSync.prototype.exec,run=StatementSync.prototype.run
  let lose=false
  const versions=[]
  t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]===key){
      versions.push(args[1])
      if(versions.length===1)lose=true
    }
    return run.apply(this,args)
  })
  t.mock.method(DatabaseSync.prototype,'exec',function(statement){
    const result=original.call(this,statement)
    if(lose&&statement==='COMMIT'){lose=false;throw Error('lost grant acknowledgement')}
    return result
  })
  const [a,b]=await Promise.all([first.open(key,null,strict),second.open(key,null,strict)])
  assert.equal(b,null)
  assert.equal(a.rev,1)
  assert.deepEqual(versions,[a.initialReceipt,a.initialReceipt])
  assert.equal(read(),read(':arsenal'))
  await a.release()
})

test('retries write the same signed bytes; a failed ordinary save never exposes an uncommitted revision',async t=>{
  const {key,first,read}=await database(t),a=await first.open(key,null,strict),p=restore(a)
  const original=StatementSync.prototype.run,attempts=[]
  t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]===key){
      attempts.push(args[1])
      if(attempts.length<=3)throw Error('offline')
    }
    return original.apply(this,args)
  })
  p.inventory[19].reserve--
  p.heat=.61
  await assert.rejects(a.save(p),/offline/)
  assert.equal(attempts.length,3)
  assert.equal(a.rev,1)
  assert.equal(read(),a.initialReceipt)
  assert.equal(restore(a).inventory[19].reserve,6000)
  const paid=await a.save(p)
  assert.equal(a.rev,2)
  assert.equal(attempts.length,4)
  assert.ok(attempts.every(receipt=>receipt===paid))
  assert.equal(decode(read()).inventory[19].reserve,5999)
  await a.release()
})

test('lost final acknowledgement is confirmed only for the exact terminal write after lease release',async t=>{
  const {key,first,second,read}=await database(t),a=await first.open(key,null,strict),p=restore(a)
  const original=DatabaseSync.prototype.exec,run=StatementSync.prototype.run
  let lost=false,writes=0
  t.mock.method(StatementSync.prototype,'run',function(...args){
    if(args[0]===key)writes++
    return run.apply(this,args)
  })
  t.mock.method(DatabaseSync.prototype,'exec',function(statement){
    const result=original.call(this,statement)
    if(!lost&&statement==='COMMIT'){lost=true;throw Error('lost release acknowledgement')}
    return result
  })
  p.money=37
  const paid=await a.save(p,true)
  assert.ok(lost)
  assert.equal(writes,1)
  assert.equal(a.rev,2)
  assert.equal(read(),paid)
  const b=await second.open(key,null,deny)
  assert.equal(b.rev,a.rev)
  assert.equal(restore(b).money,37)
  await b.release()
})

test('expired or replaced SQLite writer cannot renew, replace either record or release its successor',async t=>{
  const {key,first,second,read}=await database(t),a=await first.open(key,null,strict),p=restore(a)
  const initial=Date.now()
  t.mock.method(Date,'now',()=>initial+16000)
  p.money=5
  await assert.rejects(a.save(p),{code:'LEASE_LOST'})
  assert.equal(a.rev,1)
  const b=await second.open(key,null,deny),q=restore(b)
  q.money=4
  const latest=await b.save(q)
  const stamp=read(':watermark')
  await assert.rejects(a.save(p,true),{code:'LEASE_LOST'})
  await assert.rejects(a.release(),{code:'LEASE_LOST'})
  assert.equal(read(),latest)
  assert.equal(read(':arsenal'),latest)
  assert.equal(read(':watermark'),stamp)
  q.money=0
  const final=await b.save(q,true)
  await assert.rejects(a.save(p,true),{code:'LEASE_LOST'})
  assert.equal(read(),final)
  assert.equal(restore(b).money,0)
})

test('a replacement writer that commits during a lost exit reply defeats stale release retry',async t=>{
  const {key,first,second,read}=await database(t),a=await first.open(key,null,strict),p=restore(a)
  const original=DatabaseSync.prototype.exec
  let notify
  const committed=new Promise(resolve=>notify=resolve)
  t.mock.method(DatabaseSync.prototype,'exec',function(statement){
    const result=original.call(this,statement)
    if(notify&&statement==='COMMIT'){
      notify();notify=null
      throw Error('ack lost')
    }
    return result
  })
  p.money=34
  const failed=assert.rejects(a.save(p,true),{code:'LEASE_LOST'})
  await committed
  const b=await second.open(key,null,deny),q=restore(b)
  assert.equal(q.money,34)
  q.money=27
  const current=await b.save(q,true)
  await failed
  assert.equal(a.rev,1)
  assert.equal(read(),current)
  assert.equal(read(':arsenal'),current)
  assert.equal(decode(read()).money,27)
})
