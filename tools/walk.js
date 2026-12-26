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
const stillOnly=process.argv.includes('--still')
const routes=stillOnly?[]:['before','after','ride-before','ride-after']
routes.push('still-before','still-after')
for(const name of routes){
  const ride=name.startsWith('ride-'),still=name.startsWith('still-')
  const ref=still?'254987bf':ride?'1dd748be':'9f6efc9e'
  const read=path=>name.endsWith('before')?execFileSync('git',['show',ref+':'+path],{encoding:'utf8'}):readFileSync(path,'utf8')
  pages['/'+name]=read('public/index.html').replace('/game.js','/'+name+'.js')
  const entry=still?'tools/stability.js':ride?'tools/ride.js':'public/game.js'
  const script=await build({entryPoints:[entry],bundle:true,minify:true,format:'esm',write:false,
    plugins:[{name:'course',setup(b){
      b.onLoad({filter:/[\\/]public[\\/].*\.js$/},({path})=>{
        const file=relative(process.cwd(),path).replaceAll('\\','/')
        let contents=read(file)
        if(file==='public/game.js'){
          contents=contents.replace('function controls(){','function controls(){if(me)return course();')
            .replace('scene.render(ms/1000,dt,state,me,view)','scene.render(ms/1000,dt,state,me,view);if(me)sample(ms)')
            .replace('frame(performance.now())','requestAnimationFrame(frame)')
          // Historical clients only know four vehicle types. Keep their original visuals for this gait test.
          if(name==='before')contents=contents.replace('unpack(msg,state)',`
            for(const v of msg.vehicles??[])if(v.kind&&!['sedan','patrol','sport','bike'].includes(v.kind))v.kind='sedan'
            unpack(msg,state)`)
          contents+='\n'+readFileSync('tools/course.js','utf8')
        }
        if(file==='public/view.js'){
          const anchor=/renderer\.render\(\s*scene\s*,\s*camera\s*\)/g
          if(contents.match(anchor)?.length!==1)throw Error(name+' needs one renderer.render(scene,camera) call')
          // 9f6efc9e has no named joints. Both probes track the left thigh.
          const probe=still?'view.record(camera,renderer.info.render.calls)':
            ride?'view.record(camera.position,models.get(me.id).m.position)':`
              if(me&&view.legRoot!==models.get(me.id).m){
                const m=view.legRoot=models.get(me.id).m
                view.leg=m.getObjectByName('leftKnee')?.parent??m.children[0]?.children[1]
                if(!view.leg?.isGroup||view.leg.position.x>=0)throw Error('Left thigh not found')
              }`
          contents=contents.replace(anchor,'$&;'+probe)
        }
        return {contents,loader:'js'}
      })
    }}]})
  pages['/'+name+'.js']=script.outputFiles[0].contents
}
if(process.argv.includes('--check')){
  console.log('Built in memory: '+routes.join(', '))
  process.exit(0)
}
pages['/style.css']=readFileSync('public/style.css')
pages['/healthz']='{"ok":true}'
const server=createServer((req,res)=>{
  if(!Object.hasOwn(pages,req.url)){res.writeHead(404);res.end();return}
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type',req.url.endsWith('js')?'text/javascript':req.url.endsWith('css')?'text/css':'text/html;charset=utf-8')
  res.end(pages[req.url])
})
const wss=stillOnly?null:multiplayer(server)
// Impose 50 ms transit in each direction, preserving message order.
wss?.prependListener('connection',ws=>{
  const send=ws.send.bind(ws),emit=ws.emit.bind(ws)
  ws.send=(...args)=>setTimeout(()=>{if(ws.readyState===1)send(...args)},50)
  ws.emit=(type,...args)=>{
    if(type!=='message')return emit(type,...args)
    setTimeout(()=>emit(type,...args),50)
    return true
  }
})
server.listen(port,'127.0.0.1',()=>console.log(routes.map(name=>'http://127.0.0.1:'+server.address().port+'/'+name).join('\n')))
