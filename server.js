import {portal,readKeys} from './site-auth.js'
import {backgroundStats} from './site-worker.js'
import {visitorOrigin} from './transport.js'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import {join} from 'node:path'
import { gzipSync,brotliCompressSync,constants } from 'node:zlib'
import { accounts } from './profiles.js'
import { multiplayer } from './network.js'
import { securityHeaders,visitorRequest } from './transport.js'
import {protocol,format,sourceVersion,digest,distribution} from './release.js'

const manifest=JSON.parse(readFileSync(join(distribution,'manifest.json')))
const {release,intro}=sourceVersion(),recovery=process.env.NIGHTLINE_RECOVERY==='1'
if(manifest.release!==release||manifest.protocol!==protocol||manifest.format!==format)throw Error('Run npm run build before starting this revision')
const version={release,protocol,format,recovery,revision:process.env.RENDER_GIT_COMMIT?.slice(0,8)||'local'}
let draining=false
const files = new Map()
for (const [file, type] of Object.entries({
  'index.html':'text/html', 'credits.txt':'text/plain','game.js':'text/javascript','style.css':'text/css',
  'intro.js':'text/javascript',[intro]:'video/mp4'
})) {
  let data = readFileSync(join(distribution,file))
  const hash=digest(data)
  if(hash!==manifest.files[file]||(file===intro&&file!=='intro.'+hash+'.mp4'))throw Error('Stale build asset '+file)
  if(file==='index.html'&&recovery)data=Buffer.from(data.toString().replace('name="tn-recovery" content="0"','name="tn-recovery" content="1"'))
  // Compress once at startup, never on the simulation clock or on a cache miss.
  const br=file===intro?null:brotliCompressSync(data,{params:{
    [constants.BROTLI_PARAM_MODE]:constants.BROTLI_MODE_TEXT,
    [constants.BROTLI_PARAM_QUALITY]:6
  }})
  files.set('/'+file, {type,data,etag:'"'+hash+'"',br,gzip:file===intro?null:gzipSync(data)})
}

function encoding(header=''){
  let br=0,gzip=0
  for(const part of header.split(',')){
    const [name,q='1']=part.trim().toLowerCase().split(/\s*;\s*q\s*=\s*/)
    if(name==='br')br=Number(q)
    if(name==='gzip')gzip=Number(q)
  }
  return br>0&&br>=gzip?'br':gzip>0?'gzip':null
}

function unchanged(req,res,etag){
  res.setHeader('ETag',etag)
  return req.headers['if-none-match']?.split(',').some(value=>{
    const tag=value.trim()
    return tag==='*'||tag.replace(/^W\//,'')===etag.replace(/^W\//,'')
  })
}

// A single identity representation supports byte offsets and a strong
// validator. Browser seeks read directly from the verified startup buffer.
function sendIntro(req,res,{type,data,etag}){
  const size=data.length
  res.setHeader('Content-Type',type)
  res.setHeader('Accept-Ranges','bytes')
  res.setHeader('Cache-Control','public, max-age=31536000, immutable, no-transform')
  if(unchanged(req,res,etag))return res.writeHead(304).end()
  const range=req.headers.range,validator=req.headers['if-range']
  // Only GET can be ranged. Unsupported units, multipart requests and
  // stale If-Range validators fall back to the complete representation.
  if(req.method==='GET'&&/^bytes=/i.test(range)&&!range.includes(',')&&(!validator||validator===etag)){
    const match=/^bytes=(\d*)-(\d*)$/i.exec(range)
    if(match&&(match[1]||match[2])){
      const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]))
      const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1
      if(start<=end){
        res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':end-start+1})
        return res.end(data.subarray(start,end+1))
      }
    }
    return res.writeHead(416,{'Content-Range':'bytes */'+size,'Content-Length':0,'Cache-Control':'no-store'}).end()
  }
  res.setHeader('Content-Length',size)
  res.end(req.method==='HEAD'?undefined:data)
}

if(process.env.RENDER==='true'&&(!process.env.PLAYER_REDIS_URL||!process.env.PLAYER_SAVE_KEY)){
  throw Error('Persistent progress configuration is required for deployment')
}
const guestOnly=process.env.NIGHTLINE_GUEST_ONLY==='1'
if(guestOnly&&(process.env.GAME_HOST!=='127.0.0.1'||process.env.PLAYER_REDIS_URL||process.env.PLAYER_SAVE_KEY))
  throw Error('Guest mode requires isolated loopback and no save credentials')
const profiles=guestOnly?null:await accounts({url:process.env.PLAYER_REDIS_URL,secret:process.env.PLAYER_SAVE_KEY,file:process.env.PLAYER_DB})
const statsPath=process.env.NIGHTLINE_STATS
const preview=!guestOnly&&process.env.GAME_HOST==='127.0.0.1'&&process.env.PLAYER_DB===':memory:'&&statsPath===':memory:'
const db=statsPath&&(guestOnly||preview)?backgroundStats(statsPath):null
const site=db&&portal({stats:db,origin:guestOnly?visitorOrigin:'http://127.0.0.1:'+process.env.PORT,
  owner:process.env.NIGHTLINE_OWNER?.trim().toLowerCase(),client:process.env.NIGHTLINE_CLIENT,
  ownerId:process.env.NIGHTLINE_OWNER_ID?.trim(),
  keys:process.env.NIGHTLINE_KEYS&&(()=>readKeys(process.env.NIGHTLINE_KEYS))})
if(site)setInterval(()=>{site.prune();db.flush()},10000).unref()
const server = createServer({headersTimeout:10000,requestTimeout:15000,maxHeaderSize:16384},async(req,res)=>{
  securityHeaders(res,guestOnly)
  if(guestOnly&&!visitorRequest(req)&&req.url!=='/healthz'&&req.url!=='/version')return res.writeHead(403).end()
  const [path,query]=req.url.split('?',2), params=new URLSearchParams(query)
  if(site&&(path==='/admin'||path.startsWith('/auth/'))){
    try{return await site.handle(req,res,path,query)}
    catch{return res.writeHead(503).end()}
  }
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405,{Allow:'GET, HEAD'}).end()
  if(req.headers['transfer-encoding']||Number(req.headers['content-length']))return res.writeHead(400,{Connection:'close'}).end()
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-cache')
  if (path === '/healthz'||path==='/version') {
    res.writeHead(draining?503:200, {'Content-Type':'application/json','Cache-Control':'no-store'})
    return res.end(JSON.stringify({ok:!draining,...version}))
  }
  const file = files.get(path==='/'?'/index.html':path)
  if (!file) { res.writeHead(404); return res.end() }
  if(file.type==='video/mp4')return sendIntro(req,res,file)
  if(file.type==='text/html'){
    res.setHeader('Cache-Control','private, no-store')
    if(guestOnly){
      const room=params.get('room')
      const target='/?guest=1'+(/^\d{3}$/.test(room)?'&room='+room:'')
      if(req.url!==target)return res.writeHead(302,{Location:target}).end()
    }
    if(params.get('guest')!=='1'&&req.method==='GET'&&!draining){
      try{await profiles.prepare(req,res)}catch{console.warn('Unable to prepare profile')}
      if(res.destroyed)return
    }
  }else if(params.has('v')&&params.get('v')!==release){
    // During a rolling deploy an old HTML page may fetch its module from
    // the other instance. Do not execute a mixture of incompatible assets.
    res.writeHead(200,{'Content-Type':file.type,'Cache-Control':'no-store'})
    return res.end(path==='/game.js'?staleModule:'')
  }
  const zip=encoding(req.headers['accept-encoding'])
  res.setHeader('Content-Type',file.type+'; charset=utf-8')
  res.setHeader('Vary','Accept-Encoding')
  // Only exact release URLs are immutable. HTML, status, version and stale
  // module recovery must always reach the origin.
  if(file.type!=='text/html'&&query==='v='+release)
    res.setHeader('Cache-Control','public, max-age=31536000, immutable')
  if(file.type!=='text/html'&&unchanged(req,res,'W/'+file.etag))return res.writeHead(304).end()
  if(zip) res.setHeader('Content-Encoding',zip)
  const body=zip?file[zip]:file.data
  res.setHeader('Content-Length',body.length)
  res.end(req.method==='HEAD'?undefined:body)
})
const staleModule=`try{
  const key='tn-asset-refresh',last=+sessionStorage.getItem(key)
  if(Date.now()-last>30000){
    sessionStorage.setItem(key,String(Date.now()))
    location.replace(location.href)
  }else document.body.textContent='版本同步中，請稍後重新整理。你的進度已保留。'
}catch{document.body.textContent='請重新整理以取得最新遊戲版本。'}`
const game=multiplayer(server,profiles,{...version,guestOnly,stats:db})
async function shutdown(){
  if(draining)return
  draining=true
  server.close()
  const timeout=setTimeout(()=>{console.error('Shutdown timed out before save confirmation');process.exit(1)},25000)
  try{
    await game.drain()
    await profiles?.close()
    await db?.close()
    console.log('Shutdown completed')
  }catch{
    console.error('Shutdown with unconfirmed progress')
    process.exitCode=1
    for(const ws of game.clients)ws.terminate()
    await profiles?.close()
    await db?.close()
  }finally{clearTimeout(timeout)}
}
process.once('SIGTERM',shutdown)
process.once('SIGINT',shutdown)
server.listen(Number(process.env.PORT||3030),process.env.GAME_HOST||'0.0.0.0',()=>console.log('Listening',server.address().port))
