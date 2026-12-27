// Isolated WebSocket guest and production game bundle with a camera fixture.
// No profile adapter, saved browser settings, outbound host or production route.
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {kitMask} from '../public/sport-package.js'
import {command} from '../missions.js'
import {multiplayer} from '../network.js'
import {garage,water} from '../public/map.js'
import {fleetSpecs,craftSpecs,marine} from '../public/rules.js'
const port=Number(process.argv[2]||46291),host='127.0.0.1:'+port,origin='http://'+host
const dir='evidence/vehicle-overhaul/run-'+port
await mkdir(dir,{recursive:true})
const token=randomUUID()
const rooms=new Map()
const bundle=await build({entryPoints:['public/game.js'],write:false,format:'esm',bundle:true,plugins:[{
  name:'guest-camera',setup(api){
    api.onLoad({filter:/[\\/](game|hud|view)\.js$/},async({path})=>{
      let source=await readFile(path,'utf8')
      if(path.endsWith('view.js'))source=source.replace('let fov=rig.fov','let fov=view.photo?.fov??rig.fov')
      if(path.endsWith('game.js')){
        source=source.replace("const guest=params.get('guest')==='1'",'const guest=true')
          .replace('scene=createView(canvas,options)',"if(params.has('photos')||params.has('convoy'))options.recordSize=[1280,720];scene=createView(canvas,options)")
          .replace('enterFullscreen(),scene.waitForAssets()','scene.waitForAssets()')
          .replace('scene.render(ms/1000,dt,state,me,view)','scene.render(ms/1000,dt,state,me,view);if(me)capture?.frame(ms)')
        source='let capture;\n'+source+'\n'+await readFile('tools/fleet-camera.js','utf8')+'\n'+await readFile('tools/fleet-convoy.js','utf8')
      }
      // Freeze only the scene clock, leaving network ticks monotonically increasing.
      if(path.endsWith('game.js'))source=source.replace('scene.render(ms/1000,dt,state,me,view);if(me)capture?.frame(ms)',
        'const liveTick=view.tick;if(capture?.clock!=null)view.tick=capture.clock*30;scene.render(ms/1000,dt,state,me,view);view.tick=liveTick;if(me)capture?.frame(ms)')
      return {contents:'const localStorage={getItem(){return null},setItem(){}};\n'+source,loader:'js'}
    })
  }
}]})
const html=(await readFile('public/index.html','utf8')).replace('<head>','<head><meta name="capture" content="'+token+'">')
const routes={'/':['text/html',html],'/game.js':['text/javascript',bundle.outputFiles[0].contents],'/style.css':['text/css',await readFile('public/style.css')],'/healthz':['application/json','{"ok":true}']}
const server=createServer(async(req,res)=>{
 try{
  if(req.headers.host!==host)throw Error('host')
  const url=new URL(req.url,origin),path=url.pathname
  if(req.method==='GET'&&Object.hasOwn(routes,path)){
    const [mime,data]=routes[path]
    res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',mime+'; charset=utf-8');return res.end(data)
  }
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-capture']!==token)throw Error('local capture only')
  const socket=rooms.get(url.searchParams.get('code'))
  if(!socket?.room?.private||socket.member.profile)throw Error('private guest only')
  const w=socket.room.world,p=w.players.get(socket.member.id),kind=url.searchParams.get('kind')
  if(!Object.hasOwn(fleetSpecs,kind))throw Error('kind')
  if(path==='/stage'||path==='/setup'){
    if(p.vehicle)w.leave(p,null,true)
    for(const actor of w.npcs)if(actor._.photoSeat){
      if(actor.vehicle)w.leave(actor,null,true)
      Object.assign(actor,actor._.photoSeat)
      delete actor._.photoSeat
    }
    Object.assign(p,{x:garage.x,z:garage.z+2,y:0,money:1000000,hp:100})
    Object.assign(p,{swimming:false,parachute:false,bail:null,rescue:0,callCooldown:0,waitingSpawn:false})
    p._.lock=0;p._.stun=0
    p._.deliveryAt=0;p._.fleet={ready:0,stock:{}}
    for(const list of [w.vehicles,w.craft])for(let i=list.length-1;i>=0;i--)if(list[i].owner===p.id)list.splice(i,1)
    w.deliver(p,w.npcs.find(n=>n.garageShop),kind,!p.garage.includes(kind))
    const v=(craftSpecs[kind]?w.craft:w.vehicles).find(u=>u.owner===p.id)
    if(!v)throw Error('no handover '+kind)
    // Clear staging marks off taxi lanes, not a replacement model or renderer.
    Object.assign(v,marine(kind)?{x:water[0].x,z:188,y:water[0].y,yaw:0}:{x:490,z:-805,y:0,yaw:0})
    if(path==='/setup'||url.searchParams.get('package')==='1'){
      command(socket.room,p.id,'style',{kind,style:2})
      const kit=(kitMask(kind)&32)?(kind==='viper'?510:509):kitMask(kind)&(2|128|2048|8192)
      command(socket.room,p.id,'kit',{kind,prior:0,kit})
      if(!v.kit||v.style!==2)throw Error('kit not applied '+kind)
    }
    if(path==='/setup'){
      const actor=[...w.players.values()].find(a=>a.name==='旁觀驗收')
      if(!actor)throw Error('需要第二個訪客')
      const s=fleetSpecs[kind],dist=s.w/2+.63
      Object.assign(p,{x:v.x+dist,z:v.z,y:v.y,yaw:-Math.PI/2,swimming:marine(kind)})
      Object.assign(actor,{x:v.x-(marine(kind)?6:10),y:v.y,z:v.z+6,yaw:Math.PI*.61,hp:100,swimming:marine(kind)})
      return res.end(v.id)
    }
    if(kind==='skycar'){v.mode=1;v.deploy=1}
    if(kind==='sub'){v.y-=5;v.grounded=false}
    w.board(p,v,url.searchParams.has('passenger')?1:0)
    if(p.vehicle!==v.id)throw Error('no seat')
    const withCrew=url.searchParams.get('crew')==='1'
    if(withCrew||['sedan','taxi','suv','patrol'].includes(kind)){
      const people=w.npcs.filter(n=>n.hp&&n.role==='ped'&&!n.vehicle&&!n._.asleep)
      for(let index=withCrew?1:2;index<v.seats.length;index++){
        const passenger=people.pop()
        if(passenger){
          passenger._.photoSeat={x:passenger.x,y:passenger.y,z:passenger.z,role:passenger.role}
          if(index===1)passenger.role='driver'
          w.board(passenger,v,index)
        }
      }
    }
    return res.end(v.id)
  }
  if(path==='/doors'){
    const v=w.vehicles.find(u=>u.id===p.vehicle)
    if(!v||!fleetSpecs[kind].cab)throw Error('no hinged cab')
    w.openDoor(v,1,false,0)
    if(fleetSpecs[kind].cab.count===4)w.openDoor(v,1,false,2)
    if(!v.door1)throw Error('door closed')
    return res.end('ok')
  }
  if(path==='/scrape'){
    const v=w.vehicles.find(u=>u.id===p.vehicle),s=fleetSpecs[kind]
    if(!v)throw Error('no road vehicle')
    w.dent(v,s.hp*.36,null,{x:v.x+s.w*.49,y:v.y+.5,z:v.z+.01})
    return res.end('ok')
  }
  if(path==='/dent'){
    const v=(craftSpecs[kind]?w.craft:w.vehicles).find(u=>u.id===p.vehicle)
    if(v){w.dent(v,fleetSpecs[kind].hp*.31,null,{x:v.x+.5,y:v.y+.42,z:v.z+fleetSpecs[kind].d*.46});v.broken|=1}
    return res.end('ok')
  }
  const metrics=path==='/'+kind+'-drive.json'||path==='/'+kind+'-peer.json'
  if(!metrics&&!/^\/[a-z0-9-]{1,48}\.jpg$/.test(path))throw Error('name')
  const chunks=[];let size=0
  for await(const chunk of req){if((size+=chunk.length)>6000000)throw Error('size');chunks.push(chunk)}
  const body=Buffer.concat(chunks)
  if(metrics)JSON.parse(body.toString())
  else if(body.readUInt16BE(0)!==0xffd8)throw Error('jpeg')
  await writeFile(dir+path,body,{flag:'wx'})
  res.end('saved')
 }catch(err){res.writeHead(400);res.end(err.message);console.error(err.message)}
})
const wss=multiplayer(server)
wss.on('connection',(ws,req)=>{
 if(req.headers.host!==host||req.headers.origin!==origin){ws.close(1008);return}
 ws.on('message',()=>{
   const r=ws.room
   if(!r||ws.staged||ws.member.profile||!r.private)return
   ws.staged=true
   const p=r.world.players.get(ws.member.id)
   if(p.name==='對照攝影'||p.name==='駕駛驗收'){
     r.frame=505*30;r.world.time=505
     rooms.set(r.code,ws);ws.once('close',()=>rooms.delete(r.code))
   }else if(p.name==='車行測試'){
     Object.assign(p,{x:garage.x,z:garage.z+2,y:0,yaw:Math.PI})
   }else if(p.name==='乘客測試'){
     Object.assign(p,{x:garage.x+1,z:garage.z+2,y:0,yaw:Math.PI})
   }
 })
})
server.listen(port,'127.0.0.1',()=>console.log(origin,dir))
