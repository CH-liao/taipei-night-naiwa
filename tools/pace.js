// Two isolated loopback rooms. Build the baseline client AND server from the same revision.
import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {relative} from 'node:path'
import {lookHeader,lookCases} from './look.js'
import {delayedLoopback} from './rtt.js'
const reaction=process.argv.includes('--reaction')
const steering=process.argv.includes('--steering')
const look=process.argv.includes('--look')||steering||reaction
const entry=process.argv.includes('--entry'),preview=process.argv.includes('--preview')
const base=process.env.ROUND_N?'14859421':reaction?'6e6df28c':steering?'c4dd8a71':look?'fb53be8f':entry?'11f35fff':'499b3f7c'
const old=process.argv.includes('--before'),label=old?'before':'after'
const port=Number(process.env.PACE_PORT)||(old?3058:3059),host='127.0.0.1:'+port
const read=file=>old?execFileSync('git',['show',base+':'+file],{encoding:'utf8'}):readFileSync(file,'utf8').replaceAll('\r\n','\n')
function lookHooks(file,text){
  const insert=(key,body)=>{
    if(!text.includes(key))throw Error(file+' missing local hook: '+key)
    text=text.replace(key,body)
  }
  if(file==='network.js'){
    text="import {stageLook} from './tools/look.js'\n"+text
    insert('room.world.add(member.id,name)','stageLook(room.world,$&)')
  }
  if(file==='public/game.js'){
    text="import {watchLook} from '../tools/look.js'\nimport {traceWall as lookWall} from './rules.js'\n"+text
    const dragging=text.includes('const look=lookControl')?'look.drag':'drag'
    const init="const take=view.localTrace=watchLook({canvas,nick,view,traceWall:lookWall,label:'"+label+"',get:()=>({me,state,keys,room,drag:"+dragging+",control:cameraControl,acquiring,panel,wheel})})"
    if(reaction)insert('function eventEffect(e){',"$&if(e.type==='shot'&&e.id===me.id&&e.first!==false)take.signal('confirm')")
    insert('let last=performance.now()',init+'\n$&')
    insert('prediction(view.pos)','prediction(view.pos,()=>view.localTrace)')
    insert('movement.receive(me,state,performance.now(),reset','take.receive(reset);$&')
    insert('function frame(ms){','$&take.before(ms)')
    insert('scene.render(ms/1000,dt,state,me,view)','$&;take.after(ms,dt)')
    if(!text.includes('view.turnSource')&&!text.includes("from './look.js'")){
      insert('if(spawn){view.yaw','if(spawn){view.turnSource=5;view.yaw')
      insert('if(seat){view.yaw','if(seat){view.turnSource=5;view.yaw')
      insert('view.yaw-=e.movementX','view.turnSource=1;$&')
      insert('if(turn){view.yaw','if(turn){view.turnSource=2;view.yaw')
      insert('view.pitch=max(-1.18,min(.97,view.pitch+',"if(held('ArrowUp')||held('ArrowDown'))view.turnSource=2;$&")
      insert('view.yaw+=Math.atan2','view.turnSource=3;$&')
      insert('take.after(ms,dt)','$&;view.turnSource=0')
    }
  }
  if(file==='public/view.js'){
    if(process.env.ROUND_N){
      insert('animateCity(t,camera,me?state:undefined,me&&Number.isFinite(view.tick)?view.tick/30:0', "animateCity(t,camera,me?state:undefined,location.search.includes('case=rain')?54:me&&Number.isFinite(view.tick)?view.tick/30:0")
      if(!old){
        for(const [expression,tag] of [['const rig=follow','rig'],['const combatLimit=combatDistance','models'],['debris(dt,me,view,state)\n    if','city'],['mirror.capture(renderer,scene)\n    renderer.render','rear'],['renderer.render(scene,camera)','main'],['if(overlay)hands.render','arms'],['mirror.draw(renderer)\n    for','glass']]){
          insert(expression,"if(me)view.localTrace?.signal('"+tag+"');"+expression)
        }
        insert("mirror.draw(renderer)\n    for","mirror.draw(renderer);if(me){view.localTrace?.signal('drawn');view.localTrace?.rendered(renderer,true)}\n    for")
      }
    }
    if(reaction){
      if(!text.includes('recoilAge=0;recoilWeapon='))throw Error('Recoil hook')
      text=text.replaceAll('recoilAge=0;recoilWeapon=',"globalThis.qaSignal('recoil');$&")
      insert('const m=streak(muzzle,.045',"if(i===0)globalThis.qaSignal('flash');$&")
    }
    insert('camera.updateMatrixWorld()','$&;view.localTrace?.cameraFrame(camera,pos,rig,rig.range)')
    insert('renderer.render(scene,camera)','$&;view.localTrace?.rendered(renderer)')
  }
  if(reaction&&file==='public/sfx.js')insert("case 'pistol':","$&globalThis.qaSignal('pistol');")
  if(file==='public/motion.js'){
    // Sample actual reconciliation deltas, excluding intentional walking.
    insert('if(dx||dz){','const oldX=pos.x,oldZ=pos.z; $&')
    insert('advance(pos,active?', 'localTrace()?.correction(pos.x-oldX,0,pos.z-oldZ); $&')
    insert('if(vertical&&!jump){','const oldY=pos.y; $&')
    insert('    vertical=null','    localTrace()?.correction(0,pos.y-oldY,0)\n    vertical=null')
    insert('export function prediction(pos){','export function prediction(pos,localTrace){')
    insert('Object.assign(pos,target)','localTrace()?.correction(target.x-pos.x,target.y-pos.y,target.z-pos.z);$&')
  }
  return text
}
const plugins=[{name:'course',setup(b){
  b.onResolve({filter:/^ws$/},()=>({path:import.meta.resolve('ws'),external:true}))
  b.onLoad({filter:/\.js$/},({path})=>{
    const file=relative(process.cwd(),path).replaceAll('\\','/')
    if(file.startsWith('node_modules/')||look&&file==='tools/look.js')return
    let contents=read(file)
    if(look)return {contents:lookHooks(file,contents),loader:'js'}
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
        ['function eventEffect(e){','$&if(e.type==="shot"&&e.id===me.id&&e.weapon===2)shots++;'],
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
const dir=process.env.ROUND_N?'evidence/review-n':reaction?'evidence/review-m':steering?'evidence/review-l':process.env.ROUND_I?'evidence/review-i':look||process.env.ROUND_H?'evidence/review-h':process.env.ROUND_G?'evidence/review-g':process.env.ROUND_E||preview?'evidence/review-e':entry||process.env.ROUND_D?'evidence/review-d':'evidence/review-c'
mkdirSync(dir,{recursive:true})
const server=createServer((req,res)=>{
  const local=req.headers.host===host&&req.method==='POST'&&req.headers.origin==='http://'+host
  const photo=process.env.ROUND_N&&local&&/^\/frame-([a-z]+)-(\d{1,4})$/.exec(req.url)
  if(photo&&lookCases.includes(photo[1])&&req.headers['content-type']==='image/jpeg'){
    const chunks=[]
    let size=0
    req.on('data',c=>{size+=c.length;if(size>4e6)req.destroy();else chunks.push(c)})
    req.on('end',()=>{
      const bytes=Buffer.concat(chunks)
      if(bytes[0]!==255||bytes[1]!==216){res.writeHead(400);res.end();return}
      try{writeFileSync(dir+'/'+label+'-'+photo[1]+'-'+photo[2]+'.jpg',bytes,{flag:'wx'});res.end('saved')}
      catch{res.writeHead(409);res.end()}
    })
    return
  }
  const capture=look&&local&&/^\/look-([a-z]+)-([1-9][0-9]{0,3})$/.exec(req.url)
  if(capture&&lookCases.includes(capture[1])){
    let csv=''
    req.on('data',b=>{csv+=b;if(csv.length>8e6)req.destroy()})
    req.on('end',()=>{
      if(!csv.startsWith(lookHeader+'\n')||!/^[-a-zA-Z0-9_@:|,.\n]+$/.test(csv)||
          csv.trim().split('\n').some(line=>line.split(',').length!==lookHeader.split(',').length)){
        res.writeHead(400);res.end();return
      }
      for(let run=Number(capture[2]);run<=9999;run++){
        const name='look-'+label+'-'+capture[1]+'-'+run+'.csv'
        try{writeFileSync(dir+'/'+name,csv,{flag:'wx'});res.end(name);return}
        catch(error){if(error.code!=='EEXIST'){res.writeHead(500);res.end();return}}
      }
      res.writeHead(409);res.end()
    })
    return
  }
  if(!look&&local&&/^\/run[1-9][0-9]?$/.test(req.url)){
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
const ready=()=>console.log(label+' http://'+host+'/')
if(reaction)delayedLoopback(server,port,ready)
else server.listen(port,'127.0.0.1',ready)
