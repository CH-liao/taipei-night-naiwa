import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {randomBytes} from 'node:crypto'
import {identity,randomKey} from '../records.js'
import {portal} from '../transfer.js'

const old='https://legacy.example',next='https://current.example'
const key=randomKey(),id=randomBytes(24).toString('hex'),cookie='__Host-tn-player='+id
const token=page=>page.body.match(/name="token" type="hidden" value="([\w-]+)"/)[1]
function pair(){
  let time=10000
  const now=()=>time
  const captured=[]
  const store={accept:async(...args)=>{captured.push(args)}}
  const current=portal({role:'active',origin:next,peer:old,key,store,now})
  const legacy=portal({role:'bridge',origin:old,peer:next,key,now})
  async function post(target,path,source,token='',cookie='',backup=''){
    const req=Readable.from([new URLSearchParams({token,backup}).toString()])
    req.headers={host:new URL(target).host,origin:source,cookie,'content-type':'application/x-www-form-urlencoded'}
    req.url='/transfer/'+path
    req.method='POST'
    const res={setHeader(name,value){this[name]=value},end(body){this.body=body},writeHead(n){this.status=n}}
    await (target===old?legacy:current)(req,res)
    return res
  }
  return {post,captured,advance:()=>{time+=180001}}
}
test('transfer is origin-bound, expires, and refuses a missing original Cookie or wrong browser',async()=>{
  const {post,captured,advance}=pair()
  const start=await post(next,'start',next)
  const bind=start['Set-Cookie'].split(';')[0]
  const proof=token(start)
  await assert.rejects(post(old,'request',old,proof))
  await assert.rejects(post(old,'request',next,proof.slice(1)))
  await assert.rejects(post(old,'issue',old,proof,'','fake-receipt'))
  const sent=await post(old,'issue',old,proof,cookie)
  assert.ok(!sent.body.includes(id))
  const t=token(sent)
  await assert.rejects(post(next,'claim',old,t,bind))
  await assert.rejects(post(next,'claim',next,t,bind+'1'))
  await assert.rejects(post(next,'claim',next,t.slice(1),bind))
  advance()
  await assert.rejects(post(next,'claim',next,t,bind))
  assert.equal(captured.length,0)
})
test('explicit signup with existing old identity recovers without creating another account',async()=>{
  const {post,captured}=pair()
  const start=await post(next,'new',next)
  const proof=token(start)
  const bind=start['Set-Cookie'].split(';')[0]
  await assert.rejects(post(old,'issue',old,proof,'','backup'))
  const sent=await post(old,'issue',old,proof,cookie)
  const claim=await post(next,'claim',next,token(sent),bind)
  assert.equal(claim.status,303)
  assert.ok(captured[0][0]===identity(id)&&!captured[0][3])
  assert.ok(claim['Set-Cookie'][0].startsWith(cookie+';'))
})
