// Loopback comparison of a prior Git revision and the working tree with the same server.
import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {relative} from 'node:path'
import {multiplayer} from '../network.js'
import {spawn} from '../public/map.js'

Object.assign(spawn,{x:7.8,z:-57.3,yaw:Math.PI/2})
const port=Number(process.env.WALK_PORT||3051)
const pages={}
for(const name of ['before','after','ride-before','ride-after']){
  const ride=name.startsWith('ride-'),ref=ride?'1dd748be':'9f6efc9e'
  const read=path=>name.endsWith('before')?execFileSync('git',['show',ref+':'+path],{encoding:'utf8'}):readFileSync(path,'utf8')
  pages['/'+name]=read('public/index.html').replace('/game.js','/'+name+'.js')
  const script=await build({entryPoints:[ride?'tools/ride.js':'public/game.js'],bundle:true,minify:true,format:'esm',write:false,
    plugins:[{name:'course',setup(b){
      b.onLoad({filter:/[\\/]public[\\/].*\.js$/},({path})=>{
        const file=relative(process.cwd(),path).replaceAll('\\','/')
        let contents=read(file)
        if(file==='public/game.js'){
          contents=contents.replace('function controls(){','function controls(){if(me)return course();')
            .replace('scene.render(ms/1000,dt,state,me,view)','scene.render(ms/1000,dt,state,me,view);if(me)sample(ms)')
            .replace('frame(performance.now())','requestAnimationFrame(frame)')
          contents+='\n'+readFileSync('tools/course.js','utf8')
        }
        if(file==='public/view.js'){
          if(ride)contents=contents.replace('animateCity(t,camera)','view.record(camera.position,models.get(me.id).m.position);animateCity(t,camera)')
          else contents=contents.replace('m.visible=!(self','if(self)view.leg=m.children[0].children[1];m.visible=!(self')
        }
        return {contents,loader:'js'}
      })
    }}]})
  pages['/'+name+'.js']=script.outputFiles[0].contents
}
pages['/style.css']=readFileSync('public/style.css')
pages['/healthz']='{"ok":true}'
const server=createServer((req,res)=>{
  if(!Object.hasOwn(pages,req.url)){res.writeHead(404);res.end();return}
  res.setHeader('Content-Type',req.url.endsWith('js')?'text/javascript':req.url.endsWith('css')?'text/css':'text/html;charset=utf-8')
  res.end(pages[req.url])
})
const wss=multiplayer(server)
// Impose 50 ms transit in each direction, preserving message order.
wss.prependListener('connection',ws=>{
  const send=ws.send.bind(ws),emit=ws.emit.bind(ws)
  ws.send=(...args)=>setTimeout(()=>{if(ws.readyState===1)send(...args)},50)
  ws.emit=(type,...args)=>{
    if(type!=='message')return emit(type,...args)
    setTimeout(()=>emit(type,...args),50)
    return true
  }
})
server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/before and /after, /ride-before and /ride-after'))
