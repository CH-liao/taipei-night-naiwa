// Two isolated loopback rooms. Build the baseline client AND server from the same revision.
import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {relative} from 'node:path'
const entry=process.argv.includes('--entry'),preview=process.argv.includes('--preview')
const base=entry?'11f35fff':'499b3f7c'
const old=process.argv.includes('--before'),label=old?'before':'after'
const port=Number(process.env.PACE_PORT)||(old?3058:3059),host='127.0.0.1:'+port
const read=file=>old?execFileSync('git',['show',base+':'+file],{encoding:'utf8'}):readFileSync(file,'utf8')
const plugins=[{name:'course',setup(b){
  b.onResolve({filter:/^ws$/},()=>({path:import.meta.resolve('ws'),external:true}))
  b.onLoad({filter:/\.js$/},({path})=>{
    const file=relative(process.cwd(),path).replaceAll('\\','/')
    if(file.startsWith('node_modules/'))return
    let contents=read(file)
    if(preview){
      if(file==='public/game.js')contents+='\n'+readFileSync('tools/wheel-check.js','utf8')
      if(file==='network.js')contents="import {stage} from './tools/scenes.js'\n"+contents.replace('room.world.add(member.id,name)','stage(room.world,room.world.add(member.id,name))')
      return {contents,loader:'js'}
    }
    if(file==='public/game.js'){
      if(entry){
        contents=contents.replace(/^  (?:const ready=)?[^\n]*enterFullscreen\(\).*$/m,line=>
          '  markJoin()\n'+(old?'  const ready=':'')+line.trim().replace('enterFullscreen()', '(skipScreen?undefined:enterFullscreen())')+"\n  mark('fullscreenRequest')")
          .replace("startAudio(options);sound('ui')","if(!skipAudio){startAudio(options);sound('ui')}mark('audio')")
          .replace(/backoff=0;connect\((?:ready)?\)/,'backoff=0;if(!menuOnly)connect(ready)')
          .replace('const msg=JSON.parse(data)','const msg=JSON.parse(data);if(msg.full)mark("full")')
          .replace('    hud(me,state,room)','    hud(me,state,room);if(msg.full)mark("hud")')
          .replace('function frame(ms){','function frame(ms){const begin=performance.now()')
          .replace('scene.render(ms/1000,dt,state,me,view)','scene.render(ms/1000,dt,state,me,view);traceFrame(ms,begin)')
          .replace('scene=createView(canvas,options)','if(!native)options.recordSize=[1280,720];scene=createView(canvas,options)')
        const init=readFileSync('tools/entry.js','utf8')
        contents=contents.replace('let last=performance.now()',init+'\nlet last=performance.now()')
      }else{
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
const dir=process.env.ROUND_G?'evidence/review-g':process.env.ROUND_E||preview?'evidence/review-e':entry||process.env.ROUND_D?'evidence/review-d':'evidence/review-c'
mkdirSync(dir,{recursive:true})
const server=createServer((req,res)=>{
  if(req.headers.host===host&&req.method==='POST'&&req.headers.origin==='http://'+host&&/^\/run[1-9][0-9]?$/.test(req.url)){
    let csv=''
    req.on('data',b=>{csv+=b;if(csv.length>1e6)req.destroy()})
    req.on('end',()=>{
      if(!/^phase,[A-Za-z,]+\n[0-9,.\n-]+$/.test(csv)){res.writeHead(400);res.end();return}
      writeFileSync(dir+'/'+(entry?'entry-':'')+label+'-'+req.url.slice(1)+'.csv',csv)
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
