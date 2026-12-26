// Two isolated loopback rooms. Build the baseline client AND server from the same revision.
import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {relative} from 'node:path'
const old=process.argv.includes('--before'),label=old?'before':'after'
const port=Number(process.env.PACE_PORT)||(old?3058:3059),host='127.0.0.1:'+port
const read=file=>old?execFileSync('git',['show','499b3f7c:'+file],{encoding:'utf8'}):readFileSync(file,'utf8')
const plugins=[{name:'course',setup(b){
  b.onResolve({filter:/^ws$/},()=>({path:import.meta.resolve('ws'),external:true}))
  b.onLoad({filter:/\.js$/},({path})=>{
    const file=relative(process.cwd(),path).replaceAll('\\','/')
    if(file.startsWith('node_modules/'))return
    let contents=read(file)
    if(file==='public/game.js'){
      for(const [a,c] of [
        ['function controls(){','$&if(me)return course();'],
        ['function frame(ms){','$&const begin=performance.now();'],
        ['scene.render(ms/1000,dt,state,me,view)','$&;sample(ms,performance.now()-begin)'],
        ['function eventEffect(e){','$&if(e.type==="shot"&&e.id===me.id)shots++'],
        ['scene=createView(canvas,options)','Object.assign(options,{recordSize:[1280,720],quality:"mid",steady:false,stats:false,mute:false});$&'],
        ['frame(performance.now())','requestAnimationFrame(frame)']
      ]){
        if(!contents.includes(a))throw Error(a)
        contents=contents.replace(a,c)
      }
      contents+='\n'+readFileSync('tools/benchmark.js','utf8')
    }
    if(file==='public/view.js'){
      if(!contents.includes('renderer.render(scene,camera)'))throw Error('Renderer hook')
      contents=contents.replace('renderer.render(scene,camera)','$&;view.calls=renderer.info.render.calls;view.faces=renderer.info.render.triangles')
    }
    return {contents}
  })
}}]
const bundle=async(entry,platform)=>(await build({entryPoints:[entry],bundle:true,write:false,format:'esm',minify:true,platform,plugins})).outputFiles[0].contents
const {multiplayer}=await import('data:text/javascript;base64,'+Buffer.from(await bundle('network.js','node')).toString('base64'))
const pages={'/':read('public/index.html'),'/style.css':read('public/style.css'),'/game.js':await bundle('public/game.js','browser'),'/healthz':'{"ok":true}'}
if(process.argv.includes('--check')){console.log('Built '+label);process.exit(0)}
const dir='evidence/review-c'
mkdirSync(dir,{recursive:true})
const server=createServer((req,res)=>{
  if(req.headers.host===host&&req.method==='POST'&&req.headers.origin==='http://'+host&&/^\/run[1-9]$/.test(req.url)){
    let csv=''
    req.on('data',b=>{csv+=b;if(csv.length>1e6)req.destroy()})
    req.on('end',()=>{
      if(!/^phase,[A-Za-z,]+\n[0-9,.\n]+$/.test(csv)){res.writeHead(400);res.end();return}
      writeFileSync(dir+'/'+label+'-'+req.url.slice(1)+'.csv',csv)
      res.end('saved')
    })
    return
  }
  const route=req.url.split('?')[0]
  if(req.headers.host!==host||!Object.hasOwn(pages,route)){res.writeHead(404);res.end();return}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type',route.endsWith('js')?'text/javascript':route.endsWith('css')?'text/css':'text/html;charset=utf-8')
  res.end(pages[route])
})
multiplayer(server)
server.listen(port,'127.0.0.1',()=>console.log(label+' http://'+host+'/'))
