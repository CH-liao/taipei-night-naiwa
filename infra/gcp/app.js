import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {once} from 'node:events'
import {accounts} from '../../profiles.js'
import {multiplayer} from '../../network.js'
import {portal} from './transfer.js'
import {check} from './records.js'

export async function application({role,origin,peer,key,store,secret,revision}){
  const active=role==='active'
  check(/^[a-f0-9]{40}$/.test(revision)&&active===!!store&&key!==secret)
  const profiles=active?await accounts({store,secret}):null
  const handle=portal({role,origin,peer,key,store,profiles})
  const files=new Map()
  if(active)for(const [path,type] of Object.entries({
    '/index.html':'text/html','/credits.txt':'text/plain','/game.js':'text/javascript','/style.css':'text/css'
  })){
    const data=readFileSync(new URL('../../dist'+path,import.meta.url))
    files.set(path,{data,type,zip:gzipSync(data)})
  }
  let stopping=false
  const server=createServer({requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
    try{
      if(req.url==='/healthz'&&req.method==='GET'){
        const ok=!stopping&&(!active||await store.healthy())
        res.writeHead(ok?200:503,{'Content-Type':'application/json'})
        return res.end(JSON.stringify({ok,revision,role}))
      }
      check(!stopping)
      if(await handle(req,res))return
      const path=req.url.split('?')[0]
      const file=files.get(path==='/'?'/index.html':path)
      if(!file||req.method!=='GET'){res.writeHead(404);return res.end()}
      const zip=/\bgzip\b/.test(req.headers['accept-encoding'])
      res.setHeader('Vary','Accept-Encoding')
      res.setHeader('Content-Type',file.type+'; charset=utf-8')
      if(file.type!=='text/html')res.setHeader('Cache-Control','no-cache')
      if(zip)res.setHeader('Content-Encoding','gzip')
      res.end(zip?file.zip:file.data)
    }catch{
      if(res.headersSent)return res.destroy()
      res.writeHead(409,{'Content-Type':'text/plain; charset=utf-8'})
      res.end('暫時無法核對個人進度。請保留原瀏覽器資料，回遊戲站首頁重新接續。請勿另建新檔。')
    }
  })
  const sockets=active?multiplayer(server,profiles,{
    requireIdentity:true,
    verifyClient:({req})=>!stopping&&req.headers.origin===origin&&
      req.headers.host===new URL(origin).host&&req.url==='/play'
  }):null
  if(!active)server.on('upgrade',(_,socket)=>socket.destroy())
  return {server,async stop(){
    if(stopping)return
    stopping=true
    const closed=once(server,'close')
    server.close()
    sockets?.drain()
    server.closeAllConnections()
    await closed
    if(active)await profiles.close()
  }}
}
