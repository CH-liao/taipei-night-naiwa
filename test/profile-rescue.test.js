import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync,StatementSync} from 'node:sqlite'
import {createHmac,randomBytes} from 'node:crypto'
import {deflateRawSync} from 'node:zlib'
import {accounts} from '../profiles.js'
import {encodePayload,decodePayload} from '../profile-payload.js'
import {fleetPrices} from '../public/rules.js'
import {starterKit} from '../tools/starter.js'

const secret=randomBytes(32).toString('hex'),key='sample'
const deny={allowNew:false},fresh={allowNew:true},rescue={code:'SAVE_RESCUE'}
const full=()=>starterKit.map(([ammo,reserve])=>({ammo,reserve}))
const legacy=()=>({money:64,rev:7,armor:42,helmet:18,garage:['sport','apex'],mods:{sport:2},styles:{apex:46},
  weapon:2,inventory:[{ammo:0,reserve:0},null,{ammo:2,reserve:59}],completed:23,
  job:{kind:0,index:1,until:Date.now()+50000,bonus:true}})
const modern=()=>({...legacy(),inventory:full(),starterClaimed:true,arsenalVersion:1,slots:[0,2,3,4,16,18,21,23],
  favorites:['apex','sport'],kits:{sport:1},heat:.62,overheat:true,holster:12,sling:18})
const sign=body=>body+'.'+createHmac('sha256',secret).update(key+'.'+body).digest('base64url')
const signed=data=>sign(encodePayload(data))
const restored=lease=>{const p={};lease.restore(p);return p}
async function store(t){
  const file='file:rescue-'+randomBytes(12).toString('hex')+'?mode=memory&cache=shared'
  const db=await accounts({file,secret}),sql=new DatabaseSync(file)
  t.after(()=>{db.close();sql.close()})
  return {db,open:(backup,opts=deny)=>db.open(key,backup,opts),
    read:(suffix='')=>sql.prepare('SELECT value FROM profiles WHERE id=?').get(key+suffix)?.value,
    put:(suffix,value)=>value===null?sql.prepare('DELETE FROM profiles WHERE id=?').run(key+suffix):
      sql.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?)').run(key+suffix,value)}
}

test('only a newly issued, matching, unexpired starter proof permits a blank identity',async t=>{
  const {db}=await store(t)
  const req=cookie=>({headers:{cookie},socket:{encrypted:true}})
  let headers
  const res={setHeader(name,value){assert.equal(name,'Set-Cookie');headers=value}}
  const id=await db.prepare(req(),res)
  assert.equal(headers.length,2)
  for(const h of headers)assert.match(h,/^__Host-tn-player(-start)?=.*; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure$/)
  const [cookie,ticket]=headers.map(h=>h.split(';')[0])
  const both=req(cookie+'; '+ticket)
  assert.equal(db.canStart(both,id),true)
  assert.equal(db.canStart(req(cookie),id),false)
  assert.equal(db.canStart(req(cookie+'; '+ticket+'x'),id),false)
  assert.equal(db.cookie(req(ticket),res),undefined)
  assert.equal(db.cookie(req(cookie+'; '+cookie)),undefined)
  assert.equal(db.cookie(req('__Host-tn-player=broken'),res),undefined)
  assert.equal(db.cookie(req(cookie),res),id)
  assert.equal(typeof headers,'string')
  assert.equal(db.canStart(both,db.cookie(req(),res)),false)
  await assert.rejects(db.open(id,null,deny),rescue)
  await assert.rejects(db.open(id,'broken',fresh),rescue)
  const first=await db.open(id,null,{allowNew:db.canStart(both,id)})
  assert.equal(first.rev,1)
  assert.deepEqual(restored(first).inventory,full())
  await first.release()
  const time=Date.now()
  t.mock.method(Date,'now',()=>time+366*86400000)
  assert.equal(db.canStart(both,id),false)
})

test('the browser proof alone never reopens a blank account after complete store loss',async t=>{
  const {db}=await store(t)
  const req={headers:{},socket:{localPort:3031}}
  const res={setHeader(name,v){this.value=v}}
  const id=await db.prepare(req,res)
  const firstHeaders=res.value
  req.headers.cookie=firstHeaders.map(v=>v.split(';')[0]).join('; ')
  const proof={allowNew:db.canStart(req,id)}
  assert.equal(proof.allowNew,true)
  const first=await db.open(id,null,proof),p=restored(first)
  p.money=11;p.inventory[20]=null
  const latest=await first.save(p,true)
  const wiped=(await store(t)).db
  assert.equal(await wiped.prepare(req,res),id)
  assert.equal(typeof res.value,'string')
  assert.equal(wiped.canStart(req,id),true)
  await assert.rejects(wiped.open(id,null,proof),rescue)
  const restoredOnly=await wiped.open(id,latest,proof)
  assert.equal(restored(restoredOnly).money,11)
  assert.equal(restored(restoredOnly).inventory[20],null)
  await restoredOnly.release()
})

test('a failed first provisioning issues no identity, normal cookie renewal needs no storage access',async t=>{
  const {db}=await store(t),socket={localPort:3031}
  const req={headers:{},socket},res={setHeader(name,value){this.value=value}}
  const issued=await db.prepare(req,res)
  const existing={headers:{cookie:res.value[0].split(';')[0]},socket}
  delete res.value
  let writes=0
  t.mock.method(StatementSync.prototype,'run',()=>{writes++;throw Error('offline')})
  assert.equal(await db.prepare(existing,res),issued)
  assert.equal(writes,0)
  assert.equal(typeof res.value,'string')
  delete res.value
  assert.equal(await db.prepare(req,res),undefined)
  assert.equal(writes,1)
  assert.equal(res.value,undefined)
})

test('newest valid authoritative revision repairs either row, never a conflicting or damaged browser copy',async t=>{
  for(const reverse of [false,true]){
    const s=await store(t)
    const a=modern(),b=modern()
    b.rev++;b.money=15;b.inventory[20]=null
    s.put('',signed(reverse?b:a))
    s.put(':arsenal',signed(reverse?a:b))
    const lease=await s.open(signed({...b,rev:99,money:4444}))
    assert.equal(lease.rev,b.rev)
    assert.equal(restored(lease).inventory[20],null)
    assert.equal(s.read(),signed(b))
    assert.equal(s.read(':arsenal'),signed(b))
    await lease.release()
    s.put(reverse?'':':arsenal','invalid')
    const again=await s.open('corrupted')
    assert.equal(restored(again).money,15)
    assert.equal(s.read(),s.read(':arsenal'))
    await again.release()
  }
  const c=await store(t),a=modern()
  c.put('',signed(a));c.put(':arsenal',signed({...a,money:1}))
  await assert.rejects(c.open(),rescue)
  assert.equal(c.read(),signed(a))
})

test('a damaged row of unknown age blocks writes even with another valid server or browser copy',async t=>{
  const good=signed(modern())
  const backup=signed({...modern(),money:19,rev:6})
  for(const bad of ['', 'damaged',signed({...modern(),rev:10,money:-1})]){
    for(const [one,two] of [[bad,null],[null,bad],[bad,good],[good,bad],[bad,bad]]){
      const s=await store(t)
      s.put('',one);s.put(':arsenal',two)
      await assert.rejects(s.open(backup,fresh),rescue)
      assert.equal(s.read(),one??undefined)
      assert.equal(s.read(':arsenal'),two??undefined)
      assert.equal(s.read(':watermark'),undefined)
    }
  }
  const pending=await store(t)
  pending.put(':watermark','pending.'+createHmac('sha256',secret).update(key+'.first-activation').digest('base64url'))
  pending.put('','unreadable')
  await assert.rejects(pending.open(good,fresh),rescue)
  assert.equal(pending.read(),'unreadable')
})

test('944aca48 inventory migrates once and a later six-title rollback keeps only proven vehicle options',async t=>{
  const s=await store(t)
  const old={...legacy(),inventory:full().slice(0,9),starterClaimed:true}
  old.inventory[2].ammo=4
  old.inventory[4]=null
  old.inventory[8].reserve=7
  s.put('',signed(old))
  const initial=await s.open('malformed')
  const p=restored(initial)
  assert.ok(initial.arsenalGrant&&!initial.starterGrant)
  assert.deepEqual(p.inventory,[...old.inventory,...full().slice(9)])
  assert.equal(p.money,64)
  p.garage.push('sub');p.styles.sub=3;p.mods.sub=2;p.kits.sub=2
  p.inventory[20]=null
  await initial.save(p,true)
  const prior={...old,rev:initial.rev+1,money:12,styles:p.styles,mods:p.mods}
  s.put('',signed(prior))
  const reup=await s.open(signed(old))
  const q=restored(reup)
  assert.ok(!reup.arsenalGrant&&!reup.starterGrant)
  assert.equal(q.money,12)
  assert.equal(q.inventory[20],null)
  assert.deepEqual(q.garage,p.garage)
  assert.deepEqual([q.styles.sub,q.mods.sub,q.kits.sub],[3,2,2])
  await reup.release()
  const empty=await store(t)
  await assert.rejects(empty.open(signed(prior)),rescue)
})

test('a missing pair cannot reissue or accept an older, future, same-rev different, or foreign receipt',async t=>{
  const s=await store(t),lease=await s.db.open(key)
  const p=restored(lease)
  p.money=3;p.inventory[19]=null;p.inventory[22]={ammo:0,reserve:29}
  const last=await lease.save(p,true)
  const body=decodePayload(last.split('.')[0])
  const watermark=s.read(':watermark')
  for(const suffix of ['',':arsenal'])s.put(suffix,null)
  for(const bad of [null,undefined,'',{},'corrupt',lease.initialReceipt,signed({...body,rev:83}),signed({...body,money:6543})]){
    await assert.rejects(s.open(bad,fresh),rescue)
    assert.equal(s.read(),undefined)
    assert.equal(s.read(':watermark'),watermark)
  }
  await assert.rejects(s.db.open('foreign',last,fresh),rescue)
  const recovered=await s.open(last)
  assert.equal(recovered.rev,body.rev)
  assert.equal(restored(recovered).money,3)
  assert.equal(restored(recovered).inventory[19],null)
  assert.deepEqual(restored(recovered).inventory[22],{ammo:1,reserve:28})
  await recovered.release()
  s.put('','invalid');s.put(':arsenal','invalid')
  await assert.rejects(s.open(null,fresh),rescue)
  const repaired=await s.open(last)
  assert.equal(repaired.initialReceipt,last)
  await repaired.release()
  s.put(':watermark','broken')
  await assert.rejects(s.open(last),rescue)
})

test('real legacy field shapes grant once, a rollback retains newer weapon ids and changes to paid options',async t=>{
  for(const claimed of [false,true]){
    const s=await store(t),old=legacy()
    if(claimed)old.starterClaimed=true
    const backup=signed(old)
    const first=await s.open(backup)
    const p=restored(first)
    assert.equal(first.starterGrant,!claimed)
    assert.equal(first.arsenalGrant,claimed)
    assert.equal(p.money,claimed?64:1_000_000)
    assert.equal(p.inventory[1]===null,claimed)
    assert.deepEqual(p.inventory.slice(9),full().slice(9))
    p.favorites=['apex','sport'];p.inventory[20]=null;p.inventory[22]={ammo:1,reserve:28}
    p.garage.push('sub')
    p.styles.sub=2;p.mods.sub=1;p.kits.sub=1
    p.sling=19;p.holster=12;p.weapon=22;p.slots[7]=22
    const used=await first.save(p,true)
    const oldWrite={...old,starterClaimed:true,rev:first.rev+1,money:7,inventory:full().slice(0,9),weapon:0}
    oldWrite.inventory[2].ammo=5
    oldWrite.styles.sport=4
    s.put('',signed(oldWrite))
    const reup=await s.open(backup)
    const q=restored(reup)
    assert.ok(!reup.starterGrant&&!reup.arsenalGrant)
    assert.deepEqual(q.garage,p.garage)
    assert.deepEqual(q.favorites,p.favorites)
    assert.deepEqual(q.inventory.slice(9),p.inventory.slice(9))
    assert.deepEqual([q.money,q.inventory[2].ammo,q.weapon,q.sling,q.holster,q.styles.sport,q.styles.sub,q.kits.sub],[7,5,22,19,12,4,2,1])
    await reup.release()
    s.put('',signed({...oldWrite,rev:reup.rev+1,favorites:[]}))
    const cleared=await s.open(used)
    assert.deepEqual(restored(cleared).favorites,[])
    await cleared.release()
  }
})

test('authenticated but invalid fields, malformed compression, and unverified data never create or replace a profile',async t=>{
  const s=await store(t)
  const changes=[
    a=>a.money=-1,a=>a.money='0',a=>a.armor=101,a=>a.helmet=51,a=>a.rev=0,a=>a.rev=.1,
    a=>a.inventory.length=9,a=>a.inventory[3].ammo=31,a=>a.inventory[9].reserve=1,
    a=>a.inventory[22].reserve=30,a=>a.inventory[20].reserve=13,a=>a.inventory[19].reserve=6001,
    a=>a.inventory[1]={},a=>a.weapon=33,a=>a.slots[1]=5,a=>a.slots=null,
    a=>a.heat=1.1,a=>a.overheat=1,a=>a.holster=19,a=>a.sling=1,
    a=>a.garage.push('unknown'),a=>a.mods.apex=3,a=>a.kits.sport=3,a=>a.styles.apex=48,
    a=>a.favorites.push('sub'),a=>a.job.kind=500,a=>a.job.index=-1,a=>a.job.until='now',
    a=>a.completed=-1,a=>a.arsenalVersion=2,a=>delete a.starterClaimed,a=>delete a.arsenalVersion
  ]
  for(const mutate of changes){
    const bad=modern()
    mutate(bad)
    await assert.rejects(s.open(signed(bad),fresh),rescue,String(mutate))
    assert.equal(s.read(),undefined)
  }
  for(const bad of [sign('z1_bad'),sign('z2_bad'),sign('e30'),sign('z1_'+deflateRawSync(' '.repeat(65537)).toString('base64url'))]){
    await assert.rejects(s.open(bad,fresh),rescue)
  }
  s.put('','bad')
  await assert.rejects(s.open(null,fresh),rescue)
  assert.equal(s.read(),'bad')
})

test('columnar fleet records restore 48 ordered favorites and all three maps with 24 weapons',async t=>{
  const s=await store(t),a=modern()
  a.garage=Object.keys(fleetPrices)
  assert.equal(a.garage.length,48)
  const columns={mods:[],styles:[],kits:[],favorites:[]}
  delete a.mods;delete a.styles;delete a.kits;delete a.favorites
  for(let i=0;i<a.garage.length;i++){
    columns.mods.push(i%2+1);columns.styles.push(i%6);columns.kits.push(i%3);columns.favorites.unshift(i)
  }
  const compressed=()=>sign('z2_'+deflateRawSync(JSON.stringify([a,columns])).toString('base64url'))
  const backup=compressed(),first=await s.open(backup)
  const p=restored(first)
  assert.equal(first.initialReceipt,backup)
  assert.ok(backup.length<=1700)
  assert.deepEqual(p.favorites,[...a.garage].reverse())
  for(const [i,k] of a.garage.entries())assert.deepEqual([p.mods[k],p.styles[k],p.kits[k]],[i%2+1,i%6,i%3])
  const saved=await first.save(p,true)
  assert.ok(saved.length<=1700)
  const second=await (await store(t)).open(saved)
  assert.deepEqual(restored(second),p)
  await second.release()
  columns.favorites.push(47)
  const empty=await store(t)
  await assert.rejects(empty.open(compressed()),rescue)
  columns.favorites.pop()
  columns.kits.pop()
  await assert.rejects(empty.open(compressed()),rescue)
})
