import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {portal,googleIdentity} from '../site-auth.js'
import {backgroundStats} from '../site-worker.js'
import {statistics} from '../site-stats.js'

const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const keys=[{...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'}]
const owner='admin@example.test',client='test.apps.googleusercontent.com'
const start=Date.parse('2026-12-10T15:59:58Z')
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
function token(nonce,patch={}){
  const data=encode({alg:'RS256',kid:'test'})+'.'+encode({aud:client,iss:'https://accounts.google.com',sub:'123',
    email:owner,email_verified:true,exp:start/1000+3600,iat:start/1000,nonce,...patch})
  return data+'.'+sign('RSA-SHA256',Buffer.from(data),privateKey).toString('base64url')
}
test('Google credentials require correct signature, audience, issuer, timestamps, nonce and verified email',()=>{
  const check=jwt=>googleIdentity(jwt,client,'nonce',keys,start)
  assert.equal(check(token('nonce')).email,owner)
  for(const change of [{aud:'other'},{azp:'other'},{nonce:'other'},{iss:'other'},{sub:''},{iat:0},{exp:start/1000},
    {email_verified:false},{email_verified:'true'},{nbf:start/1000+50}])assert.throws(()=>check(token('nonce',change)))
  assert.throws(()=>check(token('nonce').slice(0,-10)+'0123456789'))
})
test('admin page, assets, reports, replay prevention, logout, expiry and guest isolation',async t=>{
  let now=start
  const clock=()=>now,stats=backgroundStats(':memory:')
  let api
  const server=createServer((req,res)=>api.handle(req,res,...req.url.split('?')))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{server.close();await stats.close()})
  const origin='http://127.0.0.1:'+server.address().port
  api=portal({origin,keys:()=>keys,owner,client,stats,clock})
  const get=(path,cookie='')=>fetch(origin+path,{headers:{cookie},redirect:'manual'})
  const post=(name,cookie='',body={},from=origin)=>fetch(origin+'/auth/'+name,{method:'POST',
    headers:{origin:from,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
  const cookieOf=(r,key)=>{
    const c=r.headers.getSetCookie().find(v=>v.startsWith('__Host-tn-'+key+'='))
    assert.match(c,/Secure; HttpOnly; Path=\/; SameSite=Lax/)
    return c.split(';')[0]
  }
  async function login(patch){
    const response=await post('challenge'),cookie=cookieOf(response,'challenge')
    const {nonce}=await response.json()
    const data={credential:token(nonce,patch)}
    assert.equal((await post('google','',data)).status,401)
    const result=await post('google',cookie,data)
    assert.equal(result.status,200)
    assert.equal((await post('google',cookie,data)).status,401)
    return cookieOf(result,'session')
  }
  assert.equal((await get('/admin')).status,302)
  // The edge uses no-referrer by default. GIS needs the login document's
  // origin for its button and style, never the path or query.
  const loginPage=await get('/auth/login')
  assert.match(await loginPage.text(),/<meta name="referrer" content="strict-origin-when-cross-origin">/)
  assert.match(await (await get('/auth/portal.css')).text(),/#chart svg\{min-width:/)
  assert.equal((await post('challenge','',{},'https://other.example')).status,403)
  const other=await login({email:'other@example.test',sub:'other'})
  for(const path of ['/admin','/auth/report','/auth/admin.js'])assert.equal((await get(path,other)).status,403)
  assert.equal((await get('/auth/report')).status,403)
  const user=await login({})
  for(const path of ['/admin','/auth/admin.js','/auth/report']){
    const r=await get(path,user)
    assert.equal(r.status,200)
    assert.match(r.headers.get('cache-control'),/no-store/)
  }
  const visit=await post('visit',other)
  const browser=cookieOf(visit,'visitor')
  const result=await visit.json()
  assert.equal(JSON.stringify(result).includes('example.test'),false)
  assert.equal(result.admin,false)
  await post('visit',browser)
  const report=await (await get('/auth/report',user)).json()
  assert.equal(report.visitors,1)
  assert.equal(report.players,0)
  assert.match(report.recent[0].account,/^Google · [a-f0-9]{10}$/)
  assert.equal(JSON.stringify(report).includes('example.test'),false)
  const changed=await login({sub:'different'})
  assert.equal((await get('/auth/report',changed)).status,403)
  const session=other+'; '+browser
  const confirmErase=async()=>({action:'erase-statistics',confirm:(await (await post('status',session)).json()).confirm})
  const stale=await confirmErase()
  assert.equal((await post('logout',browser,stale)).status,403)
  assert.equal((await post('logout',session,stale)).status,403)
  const proof=await confirmErase()
  assert.equal((await post('logout',session,proof,'https://other.example')).status,403)
  const erased=await post('logout',session,proof)
  assert.equal(erased.status,200)
  assert.ok(erased.headers.getSetCookie().some(v=>v.includes('visitor=;')&&v.includes('Max-Age=0')))
  assert.equal((await (await post('status',session)).json()).signedIn,false)
  assert.equal((await post('logout',session,proof)).status,403)
  assert.equal((await (await get('/auth/report',user)).json()).total,0)
  await post('logout',user)
  assert.equal((await get('/auth/report',user)).status,403)
  const expired=await login({})
  now+=3600000
  assert.equal((await get('/auth/report',expired)).status,403)
})
test('visitor deduplication, Taipei midnight, player totals, one-time attribution, crash-safe reopening',t=>{
  let now=start
  const dir=mkdtempSync(join(tmpdir(),'nightline-test-'))
  const path=join(dir,'test.sqlite')
  const stats=statistics(path,()=>now)
  const player={weapon:2}
  const ticket=stats.visit('browser',{id:'g1',email:owner})
  stats.join(1,ticket,false,'sample','003')
  stats.kill(1)
  now+=5000
  stats.flush([[1,player]])
  const report=stats.report()
  assert.equal(report.online,1)
  assert.equal(report.rooms,1)
  assert.equal(report.trend.at(-2).players,1)
  assert.equal(report.trend.at(-1).players,1)
  assert.equal(report.weekly,1)
  assert.equal(report.usage[0].ms,5000)
  assert.equal(report.leaders[0].kills,1)
  assert.equal(report.connections[0].account,report.recent[0].account)
  assert.ok(report.connections[0].account)
  assert.equal(JSON.stringify(report).includes(owner),false)
  stats.leave(1,player)
  stats.join(1,ticket,false,'sample','003')
  assert.equal(stats.report().connections[0].account,null)
  stats.leave(1,player)
  stats.close()
  const next=statistics(path,()=>now)
  t.after(()=>{next.close();rmSync(dir,{recursive:true})})
  assert.equal(next.report().online,0)
  assert.equal(next.report().peak,1)
  assert.equal(next.report().players,2)
  assert.equal(next.report().average,2500)
})

test('an existing statistics file loses legacy emails, keeps activity and pins the owner across restarts',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nightline-migrate-'))
  t.after(()=>rmSync(dir,{recursive:true}))
  const path=join(dir,'stats.sqlite'),id='g'+'a'.repeat(64)
  const first=statistics(path,()=>start)
  assert.ok(first.bindOwner(id))
  first.visit('browser',{id})
  first.close()
  const legacy=new DatabaseSync(path)
  legacy.prepare('UPDATE people SET email=?,kills=7').run(owner)
  legacy.close()
  const next=statistics(path,()=>start)
  const migrated=new DatabaseSync(path,{readOnly:true})
  assert.equal(migrated.prepare('SELECT count(email) AS n FROM people').get().n,0)
  migrated.close()
  assert.equal(next.report().recent[0].kills,7)
  assert.equal(next.report().accounts,1)
  assert.ok(next.erase('browser',id))
  assert.equal(next.bindOwner('g'+'b'.repeat(64)),false)
  assert.ok(next.bindOwner(id))
  next.visit('browser',{id,email:owner})
  next.close()
  const check=new DatabaseSync(path)
  assert.equal(check.prepare('SELECT count(email) AS n FROM people').get().n,0)
  check.close()
  const saves=join(dir,'separate.sqlite')
  const db=new DatabaseSync(saves)
  db.exec("CREATE TABLE profiles(id TEXT); INSERT INTO profiles VALUES('unmodified')")
  assert.throws(()=>statistics(saves),/dedicated/)
  assert.equal(db.prepare('SELECT id FROM profiles').get().id,'unmodified')
  db.close()
})

test('erasure checks active rooms, removes attribution and daily data, and leaves other players alone',t=>{
  const s=statistics(':memory:',()=>start)
  t.after(()=>s.close())
  const ticket=s.visit('one'),unused=s.visit('one')
  s.join(1,ticket,false,'First','001')
  s.visit('two',{id:'g2'})
  assert.equal(s.erase('one'),false)
  s.leave(1,{weapon:2})
  assert.ok(s.erase('one'))
  const r=s.report()
  assert.equal(r.visitors,1)
  assert.equal(r.trend.at(-1).visitors,1)
  assert.equal(r.weekly,0)
  assert.equal(r.total,1)
  assert.equal(r.accounts,1)
  s.join(2,unused,false,'Anonymous','002')
  assert.ok(s.erase('one'))
  assert.equal(s.report().players,1)
})

test('90 days of inactivity expire only stale statistics',t=>{
  let now=start
  const s=statistics(':memory:',()=>now)
  t.after(()=>s.close())
  for(const name of ['one','two']){
    s.join(1,s.visit(name),false,name,'001')
    s.leave(1,{weapon:2})
    now+=86400000
  }
  now=start+90*86400000
  s.flush()
  const r=s.report()
  assert.equal(r.visitors,1)
  assert.deepEqual(r.recent.map(p=>p.nick),['two'])
  assert.equal(r.peak,1)
})
