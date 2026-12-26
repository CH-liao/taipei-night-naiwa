import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { multiplayer } from './network.js'

const files = new Map()
for (const [file, type] of Object.entries({
  'index.html':'text/html', 'credits.txt':'text/plain','game.js':'text/javascript','style.css':'text/css'
})) {
  const data = readFileSync(new URL('./dist/'+file,import.meta.url))
  files.set('/'+file, {type,data,gzip:gzipSync(data)})
}

const server = createServer((req,res)=>{
  const path = req.url.split('?')[0]
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-cache')
  if (path === '/healthz') {
    res.writeHead(200, {'Content-Type':'application/json'})
    return res.end(JSON.stringify({ok:true,revision:process.env.RENDER_GIT_COMMIT?.slice(0,8)||'local'}))
  }
  const file = files.get(path==='/'?'/index.html':path)
  if (!file) { res.writeHead(404); return res.end() }
  const zip = /\bgzip\b/.test(req.headers['accept-encoding'])
  res.setHeader('Content-Type',file.type+'; charset=utf-8')
  res.setHeader('Vary','Accept-Encoding')
  if(zip) res.setHeader('Content-Encoding','gzip')
  res.end(zip?file.gzip:file.data)
})
multiplayer(server)
server.listen(Number(process.env.PORT||3030),'0.0.0.0',()=>console.log('Listening',server.address().port))
