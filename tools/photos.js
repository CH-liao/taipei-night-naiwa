// Local-only camera rehearsal. This server and the simulation are never bundled into dist.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {mkdir,writeFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'

const tour=process.argv.includes('--tour')
const script=await build({entryPoints:[tour?'tools/tour.js':'tools/replay.js'],bundle:true,write:false,format:'esm'})
const port=Number(process.env.PHOTO_PORT||3046)
const origin='http://127.0.0.1:'+port
const token=randomUUID()
const dir='evidence/'+Date.now()
await mkdir(dir,{recursive:true})
const server=createServer(async(req,res)=>{
  if(req.headers.host!=='127.0.0.1:'+port){res.writeHead(400);return res.end()}
  if((req.url==='/'||tour&&['/?video','/?drive','/?flight','/?throw','/?city'].includes(req.url))&&req.method==='GET'){
    res.setHeader('Content-Type','text/html;charset=utf-8')
    return res.end('<title>台北夜線｜本機錄影</title><style>body{margin:0;background:#101828;color:white}canvas{display:block;width:100%}output{position:fixed;bottom:1em;left:1em;background:#14192edd;padding:8px}</style><canvas></canvas><output>本機遊戲鏡頭驗收</output><span id="target" hidden></span><div id="hud" hidden></div><div id="stats" hidden></div><script type="module" src="/replay.js" data-key="'+token+'"></script>')
  }
  if(req.url==='/replay.js'){
    res.setHeader('Content-Type','text/javascript')
    return res.end(script.outputFiles[0].contents)
  }
  if(req.method==='POST'&&req.headers.origin===origin&&req.headers['x-capture']===token&&/^\/[a-z0-9-]{1,22}\.(jpg|webm|pcm|csv)$/.test(req.url)){
    let size=0
    const data=[]
    for await(const chunk of req){
      if((size+=chunk.length)>24000000){res.writeHead(413);return res.end()}
      data.push(chunk)
    }
    try{
      await writeFile(dir+req.url,Buffer.concat(data),{flag:'wx'})
      console.log(req.url,size)
      res.end('saved')
    }catch{res.writeHead(409);res.end()}
    return
  }
  res.writeHead(404);res.end()
})
server.listen(port,'127.0.0.1',()=>console.log(origin,dir))
