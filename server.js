import {portal,readKeys} from './site-auth.js'
import {backgroundStats} from './site-worker.js'
import {visitorOrigin} from './transport.js'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { accounts } from './profiles.js'
import { multiplayer } from './network.js'
import { securityHeaders,visitorRequest } from './transport.js'
import {protocol,format,revisionOfSources,digest} from './release.js'

const manifest=JSON.parse(readFileSync(new URL('./dist/manifest.json',import.meta.url)))
const release=revisionOfSources(),recovery=process.env.NIGHTLINE_RECOVERY==='1'
if(manifest.release!==release||manifest.protocol!==protocol||manifest.format!==format)throw Error('Run npm run build before starting this revision')
const version={release,protocol,format,recovery,revision:process.env.RENDER_GIT_COMMIT?.slice(0,8)||'local'}
let draining=false
const files = new Map()
for (const [file, type] of Object.entries({
  'index.html':'text/html', 'credits.txt':'text/plain','game.js':'text/javascript','style.css':'text/css'
})) {
  let data = readFileSync(new URL('./dist/'+file,import.meta.url))
  if(digest(data)!==manifest.files[file])throw Error('Stale build asset '+file)
  if(file==='index.html'&&recovery)data=Buffer.from(data.toString().replace('name="tn-recovery" content="0"','name="tn-recovery" content="1"'))
  files.set('/'+file, {type,data,gzip:gzipSync(data)})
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
  const zip = /\bgzip\b/.test(req.headers['accept-encoding'])
  res.setHeader('Content-Type',file.type+'; charset=utf-8')
  res.setHeader('Vary','Accept-Encoding')
  if(zip) res.setHeader('Content-Encoding','gzip')
  res.end(zip?file.gzip:file.data)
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
