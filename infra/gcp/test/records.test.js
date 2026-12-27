import {decodePayload} from '../../../profile-payload.js'
import {deflateRawSync} from 'node:zlib'
import {rowInfo} from '../records.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import {accounts} from '../../../profiles.js'
import {World} from '../../../sim.js'
import {compare,covers,snapshot,identity,randomKey} from '../records.js'
import {archive,verify,reconcile} from '../migration.js'

const secret=randomKey(),key=randomKey(),sha=randomBytes(20).toString('hex')
const id=identity('fixture'),other=identity('unrelated')
const raw={rev:4,starterClaimed:true,inventory:[{ammo:0,reserve:0},null,{ammo:2,reserve:1}],
  money:12,armor:8,helmet:3,weapon:2,garage:['apex'],mods:{apex:2},styles:{apex:12},completed:4,
  job:{kind:0,index:1,bonus:true,until:Date.now()+60000}}
function sign(id,data){
  const body=Buffer.from(JSON.stringify(data)).toString('base64url')
  return body+'.'+createHmac('sha256',secret).update(id+'.'+body).digest('base64url')
}
const value=sign(id,raw)
test('plain, z1, z2 with twin receipts and independent revision proof, no silent downgrade',()=>{
  for(const prefix of ['', 'z1_', 'z2_']){
    const json=Buffer.from(JSON.stringify(prefix==='z2_'?[raw,{}]:raw))
    const body=prefix+(prefix?deflateRawSync(json):json).toString('base64url')
    const tag=createHmac('sha256',secret).update(id+'.'+body).digest('base64url')
    const receipt=body+'.'+tag,stamp=raw.rev+'.'+tag
    const packed=JSON.stringify([receipt,receipt,stamp])
    assert.deepEqual(rowInfo(secret,id,packed).rows,[receipt,receipt,stamp])
    for(const broken of [[receipt,null,stamp],[null,receipt,stamp],[receipt,receipt,'99.'+tag],
      [receipt,receipt,null],[null,null,stamp],[receipt,sign(id,{...raw,rev:5}),stamp]])
      assert.throws(()=>rowInfo(secret,id,JSON.stringify(broken)))
  }
})
test('first activation is bound to the original id, cannot replace a paid balance',()=>{
  const pending=JSON.stringify([null,null,'pending.'+createHmac('sha256',secret).update(id+'.first-activation').digest('base64url')])
  assert.equal(rowInfo(secret,id,pending).rev,0)
  assert.throws(()=>rowInfo(secret,other,pending))
  assert.throws(()=>covers(secret,snapshot(secret,[[id,pending]]),snapshot(secret,[[id,value]])))
})
test('encrypted export round trips exact bytes, refuses tampering, wrong keys and duplicate identities',()=>{
  const rows=[[id,value],[other,sign(other,{...raw,rev:15})]]
  const options={secret,key,sha,from:'legacy',to:randomKey(),rows}
  const blob=archive(options)
  assert.ok(!blob.includes(id)&&!blob.includes(value))
  const a=verify({secret,key,blob})
  assert.equal(a.count,2)
  assert.deepEqual([a.low,a.high],[4,15])
  assert.deepEqual(new Map(a.rows),new Map(rows))
  for(const invalid of [{key:randomKey()},{secret:randomKey()},{blob:blob.slice(1)},{blob:blob+'!'}])
    assert.throws(()=>verify({secret,key,blob,...invalid}))
  for(const bad of [[],[...rows,rows[0]],[[other,value]],[[id,sign(id,{...raw,garage:['future']})]],
    [[id,sign(id,{...raw,inventory:Array(99).fill(null)})]]])
    assert.throws(()=>archive({...options,rows:bad}))
})
test('no missing identity, replay of higher revision, or equal-version divergence',()=>{
  const prev=snapshot(secret,[[id,value]])
  for(const [k,d] of [[other,raw],[id,{...raw,money:5}],[id,{...raw,rev:3}]]){
    assert.throws(()=>covers(secret,snapshot(secret,[[k,sign(k,d)]]),prev))
  }
  covers(secret,snapshot(secret,[[id,sign(id,{...raw,rev:5,money:2})]]),prev)
})
test('an incomplete but internally consistent legacy copy fails independent baseline reconciliation',()=>{
  const meta={key,secret,sha,from:'legacy'}
  const rows=[[id,value],[other,sign(other,raw)]]
  const baseline=archive({...meta,rows})
  const final=rows=>archive({...meta,rows,to:randomKey()})
  assert.throws(()=>reconcile({secret,key,baseline,blob:final(rows.slice(1))}))
  reconcile({secret,key,baseline,blob:final(rows)})
})
test('managed profile refuses missing prior, preserves extension data, ignores stale backups, never regrants',async()=>{
  let record=value
  const store={read:()=>[record],validate:(...args)=>compare(secret,...args),
    write:(id,lease,v)=>{if(v)record=v;return 1},close(){}}
  const db=await accounts({store,secret})
  await assert.rejects(db.open(id,sign(id,{...raw,rev:5})))
  await assert.rejects(db.open(id,undefined,true))
  const first=await db.open(id,sign(id,{...raw,rev:3,money:1000}))
  const p=new World().add('p','fixture')
  first.restore(p)
  assert.equal(first.starterGrant,false)
  assert.equal(p.money,12)
  assert.equal(p.inventory[1],null)
  p.money=1
  await first.save(p,true)
  const saved=decodePayload(record.split('.')[0])
  assert.throws(()=>snapshot(secret,[[id,sign(id,{...raw,unknownField:true})]]))
  assert.equal(saved.inventory.length,24)
  for(const name of ['job','helmet','armor','mods','styles','completed','garage','starterClaimed'])
    assert.deepEqual(saved[name],raw[name])
  const second=await db.open(id,value)
  second.restore(p)
  assert.equal(p.money,1)
  assert.equal(second.starterGrant,false)
  record=''
  await assert.rejects(db.open(id,value))
  assert.equal(record,'')
})
