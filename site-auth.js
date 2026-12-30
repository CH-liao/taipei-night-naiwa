import {createPublicKey,verify} from 'node:crypto'
import {readFileSync,statSync} from 'node:fs'
import {hash,opaque} from './site-stats.js'

const second=1000
const fromJWT=part=>JSON.parse(Buffer.from(part,'base64url').toString())
export function googleIdentity(jwt,client,nonce,keys,now){
  if(!client||!nonce||typeof jwt!=='string'||jwt.length>8192||
    !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt))throw Error('credential')
  const [h,p,s]=jwt.split('.'),header=fromJWT(h)
  if(header.alg!=='RS256'||!header.kid)throw Error('algorithm')
  const jwk=keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&k.alg==='RS256'&&k.use==='sig')
  if(!jwk||!verify('RSA-SHA256',Buffer.from(h+'.'+p),createPublicKey({key:jwk,format:'jwk'}),Buffer.from(s,'base64url')))throw Error('signature')
  const v=fromJWT(p)
  if(!['https://accounts.google.com','accounts.google.com'].includes(v.iss)||
     v.aud!==client||v.azp!==undefined&&v.azp!==client||v.nonce!==nonce||
     !Number.isSafeInteger(v.exp)||v.exp<=now/second||!Number.isSafeInteger(v.iat)||
     v.iat>now/second+60||v.iat<now/second-600||v.exp<=v.iat||
     v.nbf!==undefined&&(!Number.isSafeInteger(v.nbf)||v.nbf>now/second)||
     typeof v.sub!=='string'||!v.sub||v.sub.length>255||v.email_verified!==true||
     typeof v.email!=='string'||v.email.length>254||!/^\S+@\S+$/.test(v.email))throw Error('claims')
  return {id:'g'+hash(v.sub),email:v.email.toLowerCase()}
}

// A separate host job refreshes Google's public JWKS. The game has no internet egress.
export function readKeys(path){
  const age=Date.now()-statSync(path).mtimeMs
  if(age<0||age>6*3600000)throw Error('stale keys')
  return JSON.parse(readFileSync(path,'utf8')).keys
}
const file=name=>readFileSync(new URL('./public/'+name,import.meta.url))
const assets=new Map(['portal.css','login.html','login.js','admin.html','admin.js'].map(n=>[n,file(n)]))
function cookie(req,key){
  const prefix='__Host-tn-'+key+'='
  const value=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(prefix))?.slice(prefix.length)
  return value&&/^[\w-]{43}$/.test(value)?value:null
}
function set(res,key,value,ttl){
  res.appendHeader('Set-Cookie','__Host-tn-'+key+'='+value+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age='+ttl)
}
function put(map,key,value){
  if(map.size>=4096)map.delete(map.keys().next().value)
  map.set(key,value)
}
export function portal({stats,client,owner,ownerId,keys,origin,clock=Date.now}){
  const sessions=new Map(),challenges=new Map(),limits=new Map(),erasures=new Map()
  const enabled=!!(client&&owner&&keys)
  const prune=()=>{
    for(const map of [sessions,challenges,limits,erasures])for(const [k,v] of map)if(v.expires<=clock())map.delete(k)
  }
  async function handle(req,res,path,query){
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Robots-Tag','noindex, nofollow')
    res.setHeader('X-Content-Type-Options','nosniff')
    const json=(status,data={})=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data))
    const asset=(name,status=200)=>res.writeHead(status,{'Content-Type':(name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html')+'; charset=utf-8'}).end(assets.get(name))
    const now=clock(),sid=cookie(req,'session'),session=sessions.get(sid)
    const user=session&&session.expires>now?session.user:null
    const admin=!!user&&session.admin
    if(req.method==='GET'){
      if(path==='/admin'&&!user)return res.writeHead(302,{Location:'/auth/login?admin=1'}).end()
      if(path==='/admin'||path==='/auth/admin.js'||path==='/auth/report'){
        if(!admin)return json(403)
        if(path==='/admin')return asset('admin.html')
        if(path==='/auth/admin.js')return asset('admin.js')
        const page=Number(new URLSearchParams(query).get('page'))
        if(!Number.isSafeInteger(page)||page<0||page>100000)return json(400)
        return json(200,await stats.report(page))
      }
      if(path==='/auth/portal.css')return asset('portal.css')
      if(path==='/auth/login.js')return asset('login.js')
      if(path==='/auth/login'){
        res.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups')
        res.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
        res.setHeader('Content-Security-Policy',[
          "default-src 'none'","base-uri 'none'","form-action 'none'","frame-ancestors 'none'",
          "script-src 'self' https://accounts.google.com/gsi/client",
          "style-src 'self' https://accounts.google.com/gsi/style","style-src-attr 'unsafe-inline'",
          "connect-src 'self' https://accounts.google.com/gsi/","frame-src https://accounts.google.com/gsi/",
          "img-src 'self' data: https://*.googleusercontent.com"].join('; '))
        return asset('login.html')
      }
      return json(404)
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json'||
      req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return json(403)
    const addr=req.headers['x-forwarded-for']?.split(',').at(-1).trim()||req.socket.remoteAddress
    let rate=limits.get(addr)
    if(!rate||rate.expires<=now){
      rate={expires:now+60000,count:0}
      put(limits,addr,rate)
    }
    if(++rate.count>180)return json(429)
    if(!/^\d+$/.test(req.headers['content-length'])||+req.headers['content-length']>9000||req.headers['transfer-encoding'])return json(413)
    let raw=''
    for await(const chunk of req)raw+=chunk
    const visitor=cookie(req,'visitor')
    if(path==='/auth/logout'){
      let intent
      try{intent=JSON.parse(raw||'{}')}catch{return json(400)}
      if(intent?.action==='erase-statistics'){
        const proof=erasures.get(intent.confirm)
        erasures.delete(intent.confirm)
        if(!proof||proof.expires<=now||proof.sid!==sid||proof.visitor!==visitor||
           proof.id!==user?.id||(!user&&!visitor))return json(403)
        if(!await stats.erase(visitor?hash(visitor):null,user?.id))return json(409)
        if(user)for(const [key,s] of sessions)if(s.user.id===user.id)sessions.delete(key)
        set(res,'visitor','',0)
      }
      sessions.delete(sid)
      challenges.delete(cookie(req,'challenge'))
      for(const k of ['session','challenge'])set(res,k,'',0)
      return json(200)
    }
    if(path==='/auth/status'){
      const confirm=user||visitor?opaque():null
      if(confirm)put(erasures,confirm,{sid,visitor,id:user?.id,expires:now+300000})
      return json(200,{enabled,admin,signedIn:!!user,confirm})
    }
    if(path==='/auth/visit'||path==='/auth/ticket'){
      let browser=visitor
      if(!browser){
        browser=opaque()
        set(res,'visitor',browser,31536000)
      }
      return json(200,{enabled,admin,signedIn:!!user,ticket:await stats.visit(hash(browser),user)})
    }
    if(!enabled)return json(503)
    if(path==='/auth/challenge'){
      const nonce=opaque(),key=opaque()
      put(challenges,key,{nonce,expires:now+300000})
      set(res,'challenge',key,300)
      return json(200,{client,nonce})
    }
    if(path==='/auth/google'){
      const key=cookie(req,'challenge'),challenge=challenges.get(key)
      challenges.delete(key)
      set(res,'challenge','',0)
      if(!challenge||challenge.expires<=now)return json(401)
      let account
      try{account=googleIdentity(JSON.parse(raw).credential,client,challenge.nonce,keys(),now)}
      catch{return json(401)}
      // Bootstrap from the configured verified owner once. Future logins
      // must match both the allowlist and the persisted Google subject.
      const isOwner=account.email===owner&&(ownerId?account.id===ownerId:await stats.bindOwner(account.id))
      const token=opaque(),ttl=3600
      sessions.delete(sid)
      put(sessions,token,{user:{id:account.id},admin:isOwner,expires:now+ttl*second})
      set(res,'session',token,ttl)
      return json(200,{admin:isOwner})
    }
    return json(404)
  }
  return {handle,prune}
}
