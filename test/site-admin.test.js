import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {generateKeyPairSync,sign} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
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
  assert.equal(report.recent[0].email,'other@example.test')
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
  assert.equal(report.connections[0].email,owner)
  stats.leave(1,player)
  stats.join(1,ticket,false,'sample','003')
  assert.equal(stats.report().connections[0].email,null)
  stats.leave(1,player)
  stats.close()
  const next=statistics(path,()=>now)
  t.after(()=>{next.close();rmSync(dir,{recursive:true})})
  assert.equal(next.report().online,0)
  assert.equal(next.report().peak,1)
  assert.equal(next.report().players,2)
  assert.equal(next.report().average,2500)
})
