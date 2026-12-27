import {randomBytes} from 'node:crypto'
import {check,digest,identity,randomKey,validKey,seal,unseal} from './records.js'

const player='__Host-tn-player',enrollment='__Host-tn-enroll',link='__Host-tn-link'
const validId=s=>typeof s==='string'&&/^[a-f0-9]{48}$/.test(s)
const cookie=(name,value,ttl)=>name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+ttl
function read(req,name){
  const matches=(req.headers.cookie??'').split(/;\s*/).filter(s=>s.startsWith(name+'='))
  check(matches.length<=1)
  return matches[0]?.slice(name.length+1)
}
function host(value){
  const url=new URL(value)
  check(url.origin===value&&url.protocol==='https:'&&!url.port&&/^[a-z0-9.-]+$/.test(url.hostname))
  return url.host
}
async function body(req){
  check(req.headers['content-type']?.split(';')[0]==='application/x-www-form-urlencoded')
  let data=''
  for await(const chunk of req){
    data+=chunk
    check(data.length<=6144)
  }
  const form=new URLSearchParams(data)
  const token=form.get('token')??''
  check(/^[\w-]{0,5000}$/.test(token))
  return {token,backup:form.get('backup')||undefined}
}
function form(action,token,label){
  return '<form method="post" action="'+action+'"><input name="token" type="hidden" value="'+token+'"><button>'+label+'</button></form>'
}
// Prefer v2 even when corrupt. Do not create a new account on a storage error.
const readBackup="let b='invalid';try{const raw=localStorage.getItem('tn-save-v2');if(raw===null)b=localStorage.getItem('tn-save');else{const v=JSON.parse(raw);if(Number.isSafeInteger(v.rev)&&v.rev>=0&&typeof v.receipt==='string'&&v.receipt)b=v.receipt}}catch{}"
const attach=readBackup+";if(b!==null){const i=document.createElement('input');i.type='hidden';i.name='backup';i.value=b||'invalid';document.forms[0].append(i)}"
const auto='document.forms[0].submit()'

// Only top-level form POSTs transport encrypted payloads. Each receiver
// renders a same-origin second hop so Lax cookies are available to that hop.
// The landing GET never creates a player or overwrites an existing identity.
export function portal({role,origin,peer,key,store,profiles,now=Date.now}){
  check(['active','bridge'].includes(role)&&validKey(key)&&origin!==peer)
  const hostname=host(origin)
  host(peer)
  const active=role==='active'
  const context='nightline/link/v1/'+(active?origin+'|'+peer:peer+'|'+origin)
  const challenge=context+'/challenge',ticket=context+'/ticket'
  function open(purpose,token){
    const payload=unseal(key,purpose,token)
    check(validKey(payload.nonce)&&Number.isSafeInteger(payload.expires)&&
      now()<payload.expires&&payload.expires<=now()+180000)
    return payload
  }
  return async (req,res)=>{
    const path=req.url
    const id=read(req,player)
    check(req.headers.host===hostname&&(!id||validId(id)))
    const page=(html,script='')=>{
      const nonce=randomKey()
      res.setHeader('Content-Type','text/html; charset=utf-8')
      res.setHeader('Referrer-Policy','strict-origin')
      res.setHeader('Cache-Control','private, no-store')
      res.setHeader('Content-Security-Policy',"default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' "+peer+"; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'")
      res.end('<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>台北夜線｜個人進度</title><style nonce="'+nonce+'">body{background:#10182b;color:#fafafa;font:18px/1.7 system-ui;margin:12vh auto;padding:1em;max-width:31em}button,a{display:inline-block;background:#86f2d0;color:#10273b;border:0;border-radius:8px;font:inherit;padding:.5em 1em;margin:.45em 0;cursor:pointer}form+form button{background:#ced7f2}</style><main><h1>台北夜線</h1>'+html+'</main><script nonce="'+nonce+'">'+script+'</script></html>')
      return true
    }
    const done=(value,start)=>{
      res.setHeader('Set-Cookie',[cookie(player,value,31536000),cookie(link,'',0),...(start?[cookie(player+'-start',start,31536000)]:[])])
      res.writeHead(303,{Location:'/', 'Cache-Control':'no-store'})
      res.end()
      return true
    }
    if(req.method==='GET'&&(path==='/'||path==='/index.html'||path.startsWith('/?'))){
      if(!active)return page('<p>此站保留身分轉接，遊戲與存檔已暫停。請用原本遊玩的瀏覽器前往目前的遊戲站。</p><a href="'+peer+'/">前往遊戲站</a>')
      if(id||path==='/?guest=1'){
        if(id)res.setHeader('Set-Cookie',cookie(player,id,31536000))
        return false
      }
      return page('<p>舊玩家請使用原來的瀏覽器接續進度。若曾在本站遊玩卻遺失登入身分，請保留瀏覽器資料並暫停建立新檔。</p>'+
        form('/transfer/start','','接續原站進度')+form('/transfer/new','','我是新玩家，建立新檔')+
        '<a href="/?guest=1">以訪客試玩，不存檔</a>',
        readBackup+";if(b!==null)document.forms[1].remove()")
    }
    if(!path.startsWith('/transfer/'))return false
    check(req.method==='POST')
    const external=path==='/transfer/request'||path==='/transfer/receive'
    check(req.headers.origin===(external?peer:origin))
    const {token,backup}=await body(req)
    // On return to Render a retired trial host must not be required to sign up.
    // While away from Render, establish both host cookies before first play.
    if(active&&path==='/transfer/new'&&origin==='https://taipei-night-naiwa.onrender.com'){
      check(!id&&!token&&!backup)
      const value=randomBytes(24).toString('hex')
      await profiles.enroll(identity(value))
      return done(value)
    }
    if(active&&(path==='/transfer/start'||path==='/transfer/new')){
      check(!id&&!token&&!backup)
      const binding=randomKey()
      res.setHeader('Set-Cookie',cookie(link,binding,180))
      const proof=seal(key,challenge,{nonce:digest(binding),expires:now()+180000,
        enroll:path==='/transfer/new'})
      return page(form(peer+'/transfer/request',proof,'回原站核對身分'),auto)
    }
    if(!active&&path==='/transfer/request'){
      if(open(challenge,token).enroll)return page('<p>兩站都會保留登入身分，方便日後回到原站。若已有存檔，會優先接續。</p>'+
        form('/transfer/issue',token,'確認並繼續'),attach)
      return page('<p>確認要將此瀏覽器的個人進度接續到 '+peer+' 嗎？原站資料會保留。</p>'+
        form('/transfer/issue',token,'確認接續'),attach)
    }
    if(!active&&path==='/transfer/issue'){
      const state=open(challenge,token)
      const pending=read(req,enrollment)
      let retry=false
      if(pending&&id&&!backup){
        try{
          const p=unseal(key,context+'/enroll',pending)
          retry=p.id===id&&now()<p.until
        }catch{}
      }
      const create=state.enroll&&!id&&!backup
      check((create||validId(id))&&(!backup||backup.length<=1700))
      const value=create?randomBytes(24).toString('hex'):id
      const primary=cookie(player,value,31536000)
      res.setHeader('Set-Cookie',create?[primary,cookie(enrollment,
        seal(key,context+'/enroll',{id:value,until:now()+86400000}),86400)]:primary)
      const start=read(req,player+'-start')
      check(!start||(!create&&/^\d{10}\.[\w-]{43}$/.test(start)))
      const proof=seal(key,ticket,{...state,id:value,backup,start,create:!!create,retry})
      return page(form(peer+'/transfer/receive',proof,'交給遊戲站核對'),auto)
    }
    if(active&&path==='/transfer/receive'){
      open(ticket,token)
      return page(form('/transfer/claim',token,'完成接續'),auto)
    }
    if(active&&path==='/transfer/claim'){
      const payload=open(ticket,token)
      const binding=read(req,link)
      check(validKey(binding)&&digest(binding)===payload.nonce&&validId(payload.id)&&(!id||id===payload.id))
      const account=identity(payload.id)
      const enroll=await store.accept(account,payload.backup,payload.nonce,payload.create,payload.retry)
      if(enroll)await profiles.enroll(account)
      return done(payload.id,payload.start)
    }
    throw Error('Unavailable transfer route')
  }
}
